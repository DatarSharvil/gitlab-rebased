import { readFile } from 'node:fs/promises';
import { z } from 'zod';
import type { RunCapabilities } from '~/shared/capabilities';
import { networkGraphEpicSchema, networkGraphIssueSchema, networkGraphMRSchema } from '~/shared/networkGraphSchema';
import type { epicsSchema as epicsProcessorSchema } from '../epics/epics_etl';
import { ETLProcessor, type ETLProcessorOptions } from '../etl_processor';
import type { GroupInfo } from '../groups/group_info';
import type { issuesSchema as issuesProcessorSchema } from '../issues/issue_etl';
import { loggableRef } from '../logger';
import { type mergeRequestsSchema, publicMergeRequestSchema } from '../merge_request/merge_request_etl';
import { ASSIGNED_MRS, AUTHORED_MRS, REVIEWED_MRS } from '../merge_request/merge_request_variants';
import { handleProjectGid } from '../projects/project_info';
import { singleFlight } from '../single_flight';
import {
  bucketGraph,
  type EpicRecord,
  type GraphRecords,
  type IssueRecord,
  type MergeRequestRecord,
} from './bucketing';
import {
  type EpicHierarchyQuery,
  type EpicHierarchyResponse,
  type EpicIssueFields,
  type EpicIssuesResponse,
  query as epicHierarchyQuery,
  epicIssuesQuery,
} from './queries/epic_hierarchy';
import {
  type IssueRelatedMergeRequests,
  type IssueToMRsQuery,
  type IssueToMRsResponse,
  query as issueToMRsQuery,
  type RelatedMergeRequest,
  type RelatedMergeRequestsQuery,
  type RelatedMergeRequestsResponse,
  relatedMergeRequestsQuery,
} from './queries/issue_to_mrs';
import {
  type LinkedIssue,
  type LinkedWorkItemsQuery,
  type LinkedWorkItemsResponse,
  linkedIssuesResponseSchema,
  linkedIssuesUrl,
  linkedWorkItemsQuery,
  linkFromWorkItem,
} from './queries/linked_issues';
import {
  ISSUE_BATCH,
  type ProjectIssueEpicProject,
  type ProjectIssueEpicQuery,
  type ProjectIssueEpicResponse,
  query as projectIssueEpicQueryString,
} from './queries/project_issue_epic';
import type { GitLabRelatedIssue, GitLabRelatedIssuesAPIResponse } from './queries/related_issues_fetch';
import { groupRelatedIssuesByProject, issueNodeGid, linkedIssueIdsFromLinks } from './related_issue_grouping';

export const gitLabNetworkSchema = z
  .object({
    epics: z.array(networkGraphEpicSchema),
    issues: z.array(networkGraphIssueSchema),
    mergeRequests: z.array(networkGraphMRSchema),
  })
  .strict();

export interface MRRelatedIssues {
  mr: z.infer<typeof publicMergeRequestSchema>;
  mrType: ('Reviewed' | 'Authored' | 'Assigned')[];
  projectGid: string;
  issues: GitLabRelatedIssue[];
}

type RelatedIssuesInfo = {
  mrsWithRelatedIssues: MRRelatedIssues[];
};

/** The largest page the REST API serves, which is five times the one it serves unasked. */
const RELATED_ISSUES_PER_PAGE = 100;

/**
 * As many of one project's issues as `Project.issues(iids:)` can be asked about at once. Every
 * query that takes an iid list goes through this, so a page that turns out not to hold a hundred
 * moves one constant rather than three loops.
 */
const inBatches = <TRecord>(records: readonly TRecord[]): TRecord[][] => {
  const batches: TRecord[][] = [];
  for (let index = 0; index < records.length; index += ISSUE_BATCH) {
    batches.push(records.slice(index, index + ISSUE_BATCH));
  }
  return batches;
};

/**
 * The requests a set of the graph's issues takes: one project each, and never more issues than the
 * connection answering can hold. Two of the three queries that ask a project about its issues by
 * iid are cut here; the third groups by project id, because it is what resolves the path.
 */
const batchedByProject = <TRecord>(
  records: Iterable<TRecord>,
  projectFullPathOf: (record: TRecord) => string,
): { projectFullPath: string; batch: TRecord[] }[] => {
  const byProject = new Map<string, TRecord[]>();
  for (const record of records) {
    const projectFullPath = projectFullPathOf(record);
    const held = byProject.get(projectFullPath);
    if (held) {
      held.push(record);
    } else {
      byProject.set(projectFullPath, [record]);
    }
  }

  return [...byProject].flatMap(([projectFullPath, projectRecords]) =>
    inBatches(projectRecords).map((batch) => ({ projectFullPath, batch })),
  );
};

/** An issue the graph holds, in the terms the merge request query addresses and writes it back in. */
type IssueToAsk = {
  id: string;
  iid: string;
  fullPath: string;
  projectId: string;
  epicId: string | undefined;
};

/** And what one the batch answered for came back as: the issue, its merge requests, its group. */
type AnsweredIssue = {
  issue: IssueRelatedMergeRequests;
  mergeRequests: RelatedMergeRequest[];
  group: GroupInfo | undefined;
};

type IssueWithEpic = IssueRecord & {
  epicGroupFullPath: string;
  epicIid: string;
  groupVisibility: string;
  groupFullPath: string;
};

export class NetworkGraphETLProcessor extends ETLProcessor<GraphRecords, z.infer<typeof gitLabNetworkSchema>> {
  readonly #capabilities: RunCapabilities;
  readonly #batchedIssueLinks: boolean;

  constructor(options: ETLProcessorOptions & { capabilities: RunCapabilities; batchedIssueLinks: boolean }) {
    super(options);
    this.#capabilities = options.capabilities;
    this.#batchedIssueLinks = options.batchedIssueLinks;
  }

  #epicMap: Map<string, EpicRecord> = new Map();
  #issueMap: Map<string, IssueRecord> = new Map();
  #mergeRequestMap: Map<string, MergeRequestRecord> = new Map();

  protected getProcessorName(): string {
    return 'network_graph';
  }

  protected getSchema() {
    return gitLabNetworkSchema;
  }

  protected async extract(): Promise<GraphRecords> {
    const relatedIssues = await this.#getRelatedIssuesForMRs();
    this.#saveRelatedMRIssues(relatedIssues);
    const issues = await this.#getInitialIssuesAndEpics(relatedIssues);
    const issuesWithEpics = this.#saveInitialIssuesAndEpics(issues);

    // Add epic fetching
    const issuesFromEpics = await this.#getInitialEpicsAndParents(issuesWithEpics);

    await this.#addAuthoredAndAssignedIssuesAndEpics();

    await this.#getMRsForIssues(issuesFromEpics);

    await this.#addLinkedIssues();

    // Add authored/assigned issues and epics

    this.logger.info(`Processed ${this.#epicMap.size} epics`);

    return {
      epics: Array.from(this.#epicMap.values()),
      issues: Array.from(this.#issueMap.values()),
      mergeRequests: Array.from(this.#mergeRequestMap.values()),
    };
  }

  protected async transform(records: GraphRecords): Promise<z.infer<typeof gitLabNetworkSchema>> {
    const { graph, redactions } = await bucketGraph(records, (kind, facts) => this.verdict(kind, facts));
    this.report(redactions);

    return graph;
  }

  #saveRelatedMRIssues(relatedIssuesInfo: RelatedIssuesInfo) {
    for (const mr of relatedIssuesInfo.mrsWithRelatedIssues) {
      const mrMapItem = this.#mergeRequestMap.get(mr.mr.mrId);
      if (!mrMapItem) {
        this.#mergeRequestMap.set(mr.mr.mrId, {
          isDirectlyRelatedToUser: true,
          // GID format
          id: mr.mr.mrId,
          title: mr.mr.title,
          issueIds: mr.issues.map(issueNodeGid),
          webUrl: mr.mr.webUrl,
          projectGid: mr.projectGid,
          projectFullPath: mr.mr.projectFullPath,
          projectGroupFullPath: mr.mr.projectGroupFullPath,
          projectVisibility: mr.mr.projectVisibility,
          mrType: mr.mrType,
        } satisfies MergeRequestRecord);
        continue;
      }
      const uniqueIssueIds = new Set(mrMapItem.issueIds);
      for (const issue of mr.issues) {
        uniqueIssueIds.add(issueNodeGid(issue));
      }
      mrMapItem.issueIds = Array.from(uniqueIssueIds);
      this.#mergeRequestMap.set(mr.mr.mrId, mrMapItem);
    }
  }

  async #getRelatedIssuesForMRs(): Promise<RelatedIssuesInfo> {
    // First read the authored MRs file to get the list of public MRs
    const mrFilePaths = [
      `${this.config.outputPath}/${REVIEWED_MRS.file}.json`,
      `${this.config.outputPath}/${AUTHORED_MRS.file}.json`,
      `${this.config.outputPath}/${ASSIGNED_MRS.file}.json`,
    ];
    const [reviewedMRs, authoredMRs, assignedMRs] = await Promise.all(
      mrFilePaths.map((path) => readFile(path, 'utf-8')),
    );
    const reviewedMRData = z
      .array(publicMergeRequestSchema)
      .parse((JSON.parse(reviewedMRs) as z.infer<typeof mergeRequestsSchema>).publicMergeRequests);
    const authoredMRData = z
      .array(publicMergeRequestSchema)
      .parse((JSON.parse(authoredMRs) as z.infer<typeof mergeRequestsSchema>).publicMergeRequests);
    const assignedMRData = z
      .array(publicMergeRequestSchema)
      .parse((JSON.parse(assignedMRs) as z.infer<typeof mergeRequestsSchema>).publicMergeRequests);

    type MRMapInfo = {
      mr: z.infer<typeof publicMergeRequestSchema>;
      mrType: ('Reviewed' | 'Authored' | 'Assigned')[];
    };
    const uniqueMRMap = new Map<string, MRMapInfo>();
    for (const mr of [...reviewedMRData, ...authoredMRData, ...assignedMRData]) {
      const mrMapItem = uniqueMRMap.get(mr.mrId);
      if (!mrMapItem) {
        uniqueMRMap.set(mr.mrId, { mr, mrType: [mr.mrType] });
        continue;
      }
      if (!mrMapItem.mrType.includes(mr.mrType)) {
        mrMapItem.mrType.push(mr.mrType);
      }
    }

    const reviewedMRResults: MRRelatedIssues[] = [];
    const authoredMRResults: MRRelatedIssues[] = [];
    const assignedMRResults: MRRelatedIssues[] = [];
    let issueCount = 0;
    const projectCount = new Set<string>();
    const projectGidsToFullPaths = new Map<string, string>();
    // Process each MR
    await Promise.all(
      Array.from(uniqueMRMap.values()).map(async ({ mr, mrType }) => {
        // Project ID arrives as "gid://gitlab/Project/123".
        const [projectGid, projectNumber] = handleProjectGid(mr.projectId);

        // The largest page this API gives, rather than the twenty it gives by default. Bounded
        // rather than walked: the most related issues one merge request carried in the recording
        // the world is calibrated from is five, and a walk over a route this run cannot prove
        // paginates would re-read the same page rather than end.
        const url = `${this.config.instanceUrl}/api/v4/projects/${projectNumber}/merge_requests/${mr.iid}/related_issues?per_page=${RELATED_ISSUES_PER_PAGE}`; // prettier-ignore
        const issues = (await this.client.fetchRestIfReachable<GitLabRelatedIssuesAPIResponse>(url)) ?? [];
        // A REST route says how far it got in a header the transport does not keep, so a full page
        // is the only evidence there is. It reports a merge request with exactly a page of them as
        // truncated, which says one page too many rather than one record too few.
        if (issues.length >= RELATED_ISSUES_PER_PAGE) {
          this.client.truncated.record('relatedIssues');
        }
        const mrResult = {
          mr: mr,
          mrType,
          projectGid,
          issues: issues,
        };
        if (mrType.includes('Reviewed')) {
          reviewedMRResults.push(mrResult);
        }
        if (mrType.includes('Authored')) {
          authoredMRResults.push(mrResult);
        }
        if (mrType.includes('Assigned')) {
          assignedMRResults.push(mrResult);
        }
        issueCount += issues.length;
        projectCount.add(projectGid);
        projectGidsToFullPaths.set(projectGid, mr.projectFullPath);
        this.logger.info(`Found ${issues.length} related issues for MR ${mr.mrId}`);
      }),
    );

    this.logger.info(
      `RelatedIssues: Found ${issueCount} related issues 
      for ${reviewedMRResults.length} reviewed MRs and ${authoredMRResults.length} authored MRs
      in ${projectCount.size} projects`,
    );

    return {
      mrsWithRelatedIssues: [...reviewedMRResults, ...authoredMRResults, ...assignedMRResults],
    };
  }

  #saveInitialIssuesAndEpics(projects: ProjectIssueEpicProject[]): IssueWithEpic[] {
    const issuesWithEpics: IssueWithEpic[] = [];
    for (const project of projects) {
      for (const issue of project.issues?.nodes ?? []) {
        const issueMapItem = this.#issueMap.get(issue.id);
        if (!issueMapItem) {
          const baseProperties = {
            id: issue.id,
            iid: issue.iid,
            title: issue.title,
            webUrl: issue.webUrl,
            projectGid: project.id,
            projectFullPath: project.fullPath,
            epicId: issue.epic?.id,
            confidential: issue.confidential,
            isDirectlyRelatedToUser: true,
            projectGroupFullPath: project.group?.fullPath,
            linkedIssueIds: [],
            issueType: ['NA'],
          } satisfies IssueRecord;

          this.#issueMap.set(issue.id, baseProperties);
          if (issue.epic?.group?.fullPath && issue.epic?.iid) {
            issuesWithEpics.push({
              ...baseProperties,
              epicGroupFullPath: issue.epic?.group?.fullPath,
              epicIid: issue.epic?.iid,
              groupVisibility: issue.epic.group.visibility,
              groupFullPath: issue.epic?.group?.fullPath,
            });
          }
        }
      }
    }

    return issuesWithEpics;
  }

  async #getInitialIssuesAndEpics(relatedIssuesInfo: RelatedIssuesInfo) {
    const uniqueIssues = new Map<string, GitLabRelatedIssue>();

    const projectGIDToIssues = new Map<string, GitLabRelatedIssue[]>();

    for (const mr of relatedIssuesInfo.mrsWithRelatedIssues) {
      for (const relatedIssue of mr.issues) {
        uniqueIssues.set(relatedIssue.id.toString(), relatedIssue);
      }
    }

    const issues = Array.from(uniqueIssues.values());

    const { byProjectGid, skipped } = groupRelatedIssuesByProject(issues);
    for (const issue of skipped) {
      this.logger.safe(`Skipping related issue ${issue.id}: no project id in the API response`);
    }
    for (const [projectGid, projectIssues] of byProjectGid) {
      projectGIDToIssues.set(projectGid, projectIssues);
    }

    const projects: ProjectIssueEpicProject[] = [];
    let issueCount = 0;

    // Batched so a project with many related issues does not ask for them all at once, and never
    // for more than the connection answering can hold.
    const batches: { projectGID: string; projectFullPath: string; issueBatch: GitLabRelatedIssue[] }[] = [];
    for (const [projectGID, issues] of projectGIDToIssues) {
      const project = await this.projectInfoClient.getProjectInfoByProjectId(projectGID);
      if (!project?.fullPath) {
        this.logger.info(`Skipping project ${projectGID} because it does not exist`);
        continue;
      }
      for (const issueBatch of inBatches(issues)) {
        batches.push({ projectGID, projectFullPath: project.fullPath, issueBatch });
      }
    }

    await Promise.all(
      batches.map(async ({ projectGID, projectFullPath, issueBatch }) => {
        const data = await this.client.fetchGql<ProjectIssueEpicResponse>(
          projectIssueEpicQueryString(this.#capabilities),
          {
            projectFullPath,
            iids: issueBatch.map((issue) => issue.iid.toString()),
          } satisfies ProjectIssueEpicQuery,
        );
        const project = this.reachable(data.project);
        if (!project) {
          this.logger.info(`Skipping ${issueBatch.length} issues: project ${projectGID} answered with no project`);
          return;
        }
        this.logger.info(`Fetched ${issueBatch.length} issues for project ${projectGID}`);
        projects.push(project);
        issueCount += issueBatch.length;
      }),
    );

    this.logger.info(`Found ${issueCount} issues in ${projects.length} projects`);
    return projects;
  }

  async #getInitialEpicsAndParents(
    issuesWithEpics: IssueWithEpic[],
  ): Promise<(EpicIssueFields & { epicId: string })[]> {
    const processedEpics = new Set<string>();
    const epicIssuesMap = new Map<string, EpicIssueFields & { epicId: string }>();
    // Every issue under an epic reaches this at once, and the set below is written only once the
    // request it guards has come back, so on its own it stops nothing: each of them misses and
    // asks again for the hierarchy the others are already waiting on.
    const walking = singleFlight<void>();

    const walkFrom = async (groupPath: string, epicIid: string) => {
      const epicData = await this.client.fetchGql<EpicHierarchyResponse>(epicHierarchyQuery, {
        groupPath,
        epicIid,
      } satisfies EpicHierarchyQuery);

      const epic = this.reachable(epicData.group?.epic);
      if (!epic) {
        this.logger.info(`Skipping epic ${epicIid} in ${loggableRef(groupPath)}: the group answered with no epic`);
        return;
      }

      // Process the epic and all its ancestors
      const allEpics = [epic, ...epic.ancestors.nodes];
      for (const epicNode of allEpics) {
        if (processedEpics.has(`${epicNode.group.fullPath}/${epicNode.iid}`)) {
          continue;
        }

        // Save the epic
        this.#epicMap.set(epicNode.id, {
          isDirectlyRelatedToUser: true,
          id: epicNode.id,
          title: epicNode.title,
          webUrl: epicNode.webUrl,
          groupId: epicNode.group.id,
          confidential: epicNode.confidential,
          // If this epic has a parent (next item in ancestors array), set the parentId
          parentId: allEpics[allEpics.indexOf(epicNode) + 1]?.id,
          epicType: ['NA'],
        });
        const issues = await this.client.completeConnection<EpicIssuesResponse, EpicIssueFields>(
          epicNode.issues,
          epicIssuesQuery,
          { groupPath: epicNode.group.fullPath, epicIid: epicNode.iid } satisfies EpicHierarchyQuery,
          (response) => response.group?.epic?.issues,
        );
        for (const issue of issues) {
          epicIssuesMap.set(issue.id, {
            ...issue,
            epicId: epicNode.id,
          });
        }

        processedEpics.add(`${epicNode.group.fullPath}/${epicNode.iid}`);
      }
      this.logger.info(`Processed ${epic.id} and ${epic?.ancestors?.nodes?.length ?? 0} epics`);
    };

    // Helper function to process an epic and its ancestors, once between all the issues under it
    const processEpicAndAncestors = async (groupPath: string, epicIid: string) => {
      if (processedEpics.has(`${groupPath}/${epicIid}`)) {
        return;
      }

      await walking(`${groupPath}/${epicIid}`, () => walkFrom(groupPath, epicIid));
    };

    await Promise.all(
      issuesWithEpics
        .filter((issue) => issue.epicId)
        .map((issue) => processEpicAndAncestors(issue.epicGroupFullPath, issue.epicIid)),
    );

    return Array.from(epicIssuesMap.values());
  }

  async #getMRsForIssues(issuesFromEpics: (EpicIssueFields & { epicId: string })[]) {
    const uniqueIssues = new Map<string, IssueToAsk>();

    for (const issue of issuesFromEpics) {
      const projectGid = handleProjectGid(issue.projectId)[0];
      const projectInfo = await this.projectInfoClient.getProjectInfoByProjectId(projectGid);
      if (!projectInfo) {
        this.logger.info(`Skipping issue ${issue.id} because it is in a project that does not exist`);
        continue;
      }
      uniqueIssues.set(issue.id, {
        id: issue.id,
        iid: issue.iid,
        fullPath: projectInfo.fullPath,
        projectId: issue.projectId,
        epicId: issue.epicId,
      });
    }

    for (const issue of this.#issueMap.values()) {
      if (uniqueIssues.has(issue.id)) {
        continue;
      }
      uniqueIssues.set(issue.id, {
        id: issue.id,
        iid: issue.iid,
        fullPath: issue.projectFullPath,
        projectId: issue.projectGid,
        epicId: issue.epicId,
      });
    }

    this.logger.info(`Found ${uniqueIssues.size} issues to fetch MRs for`);

    const found = await this.#mergeRequestsByProject(uniqueIssues.values());

    // Written back once every answer is in, in the order the issues were collected rather than the
    // order the network gave them back. Both maps are published in insertion order, and every
    // request above is in flight at once, so writing as each one lands would draw the same graph in
    // a different order each run.
    for (const issueInfo of uniqueIssues.values()) {
      const answer = found.get(issueInfo.id);
      if (!answer) {
        continue;
      }
      const { issue, mergeRequests, group } = answer;
      if (!this.#issueMap.has(issue.id)) {
        this.#issueMap.set(issue.id, {
          id: issue.id,
          title: issue.title,
          webUrl: issue.webUrl,
          linkedIssueIds: [],
          projectGroupFullPath: group?.fullPath,
          epicId: issueInfo.epicId,
          isDirectlyRelatedToUser: false,
          projectGid: handleProjectGid(issueInfo.projectId)[0],
          projectFullPath: issueInfo.fullPath,
          confidential: issue.confidential,
          iid: issueInfo.iid,
          issueType: ['NA'],
        });
      }
      for (const mr of mergeRequests) {
        const mrMapItem = this.#mergeRequestMap.get(mr.id);
        if (mrMapItem) {
          // The edge belongs to the graph whichever end reached it first. Leaving the existing
          // entry alone dropped it, so a merge request two issues name carried one of them.
          if (!mrMapItem.issueIds.includes(issue.id)) {
            mrMapItem.issueIds.push(issue.id);
          }
          continue;
        }
        this.#mergeRequestMap.set(mr.id, {
          id: mr.id,
          title: mr.title,
          webUrl: mr.webUrl,
          isDirectlyRelatedToUser: false,
          projectGid: handleProjectGid(mr.project.id)[0],
          projectFullPath: mr.project.fullPath,
          projectGroupFullPath: mr.project.group?.fullPath,
          projectVisibility: mr.project.visibility,
          issueIds: [issue.id],
          mrType: ['Unrelated'],
        });
      }
    }
  }

  /**
   * Every issue the graph holds, a project's at a time, and a walk on for the issue whose first
   * page of merge requests promised more.
   *
   * Two ways an issue comes back with nothing, counted once each. A project the token cannot read
   * answers with no project at all, which is one refusal however many issues rode on the request.
   * A project that answers without an issue it was asked about — one the token may not read, or one
   * deleted since the walk that named it — is one refusal for that issue, because a batch is the
   * only place the two can differ and an issue silently drawn no edges is what this count exists
   * to report. Either way the issue is absent from the answer here rather than empty in it, so
   * nothing the graph already holds about it is overwritten with none.
   */
  async #mergeRequestsByProject(issues: Iterable<IssueToAsk>): Promise<Map<string, AnsweredIssue>> {
    const answers = await Promise.all(
      batchedByProject(issues, (issue) => issue.fullPath).map(async ({ projectFullPath, batch }) => {
        const response = await this.client.fetchGql<IssueToMRsResponse>(issueToMRsQuery, {
          fullPath: projectFullPath,
          iids: batch.map((issueInfo) => issueInfo.iid),
        } satisfies IssueToMRsQuery);
        const project = this.reachable(response.project);
        if (!project) {
          this.logger.info(
            `Skipping the merge requests of ${batch.length} issues: project ${loggableRef(projectFullPath)} answered with no project`,
          );
          return [];
        }
        // By the iid the batch named it, which is the only key that cannot disagree: an issue is
        // asked for by iid, so matching the answer on anything else is a second identity to trust.
        const answered = new Map((project.issues?.nodes ?? []).map((node) => [node.iid, node]));

        return Promise.all(batch.map((issueInfo) => this.#answerFor(issueInfo, answered)));
      }),
    );

    return new Map(answers.flat().filter((entry): entry is [string, AnsweredIssue] => entry !== undefined));
  }

  /**
   * One issue of a batch, off the answer that batch came back with. The project and group lookups
   * are per issue and a cache hit after the first of a project, which is what lets the answer carry
   * the group rather than the write-back reaching for it.
   */
  async #answerFor(
    issueInfo: IssueToAsk,
    answered: ReadonlyMap<string, IssueRelatedMergeRequests>,
  ): Promise<[string, AnsweredIssue] | undefined> {
    const issue = this.reachable(answered.get(issueInfo.iid));
    if (!issue) {
      this.logger.info(
        `Skipping issue ${issueInfo.iid} in ${loggableRef(issueInfo.fullPath)}: the project answered with no issue`,
      );
      return undefined;
    }
    const project = await this.projectInfoClient.getProjectInfoByProjectId(handleProjectGid(issueInfo.projectId)[0]);
    if (!project) {
      this.logger.info(`Skipping issue ${issueInfo.iid} because it is in a project that does not exist`);
      return undefined;
    }
    let group: GroupInfo | undefined;
    if (project.groupId) {
      group = await this.groupInfoClient.getGroupInfoByGroupId(project.groupId);
    }
    const mergeRequests = await this.client.completeConnection<RelatedMergeRequestsResponse, RelatedMergeRequest>(
      issue.relatedMergeRequests,
      relatedMergeRequestsQuery,
      { fullPath: issueInfo.fullPath, iid: issueInfo.iid } satisfies RelatedMergeRequestsQuery,
      (response) => response.project?.issue?.relatedMergeRequests,
    );
    this.logger.info(`Found ${mergeRequests.length} MRs for issue ${issueInfo.iid}`);

    return [issueInfo.id, { issue, mergeRequests, group }];
  }

  // Runs once #issueMap is complete: an edge is only drawn to an issue the graph already holds,
  // so a link is resolved against the final map rather than as each issue arrives.
  async #addLinkedIssues() {
    const issues = Array.from(this.#issueMap.values());
    this.logger.info(`Fetching linked issues for ${issues.length} issues`);

    const found = this.#batchedIssueLinks ? await this.#linksByProject(issues) : await this.#linksByIssue(issues);

    let linksSeen = 0;
    let linksKept = 0;

    for (const issueMapItem of issues) {
      const links = found.get(issueMapItem.id);
      if (links === undefined) {
        continue;
      }

      issueMapItem.linkedIssueIds = linkedIssueIdsFromLinks(links, issueMapItem.id, (issueGid) =>
        this.#issueMap.has(issueGid),
      );

      linksSeen += links.length;
      linksKept += issueMapItem.linkedIssueIds.length;
    }

    // A filter that matches nothing looks exactly like an account with no linked issues, which is
    // how this field stayed empty for two seasons. The counts tell the two apart in the job log.
    this.logger.info(`Kept ${linksKept} of ${linksSeen} linked work items as issue-to-issue edges`);
  }

  /**
   * A hundred issues of one project per request, which is what the whole of this ticket buys: the
   * route below asks one thing about one issue the run already holds, and does it once per issue.
   *
   * An issue the batch asked about and the answer left out is absent here rather than empty, which
   * is the same distinction the per-issue route draws with an undefined: an issue whose links were
   * not read keeps whatever the graph already had for it, and does not have them overwritten with
   * none.
   */
  async #linksByProject(issues: IssueRecord[]): Promise<Map<string, LinkedIssue[]>> {
    const answers = await Promise.all(
      batchedByProject(issues, (issue) => issue.projectFullPath).map(async ({ projectFullPath, batch }) => {
        const response = await this.client.fetchGql<LinkedWorkItemsResponse>(linkedWorkItemsQuery, {
          projectFullPath,
          iids: batch.map((issue) => issue.iid),
        } satisfies LinkedWorkItemsQuery);
        const project = this.reachable(response.project);
        if (!project) {
          this.logger.info(
            `Skipping the links of ${batch.length} issues: project ${loggableRef(projectFullPath)} answered with no project`,
          );
          return [];
        }
        return project.issues?.nodes ?? [];
      }),
    );

    const found = new Map<string, LinkedIssue[]>();
    for (const node of answers.flat()) {
      found.set(
        node.id,
        (node.linkedWorkItems?.nodes ?? []).map(linkFromWorkItem).filter((link) => link !== undefined),
      );
    }
    return found;
  }

  /** One request per issue, for a run whose token has every node of the connection above nulled. */
  async #linksByIssue(issues: IssueRecord[]): Promise<Map<string, LinkedIssue[]>> {
    const found = new Map<string, LinkedIssue[]>();

    await Promise.all(
      issues.map(async (issueMapItem) => {
        const [, projectId] = handleProjectGid(issueMapItem.projectGid);
        const response = await this.client.fetchRestIfReachable<unknown>(
          linkedIssuesUrl(this.config.instanceUrl, projectId, issueMapItem.iid),
        );
        if (response === undefined) {
          return;
        }

        found.set(issueMapItem.id, linkedIssuesResponseSchema.parse(response));
      }),
    );

    return found;
  }

  async #addAuthoredAndAssignedIssuesAndEpics() {
    // Read the issues.json and epics.json files
    const issuesData = JSON.parse(await readFile(`${this.config.outputPath}/issues.json`, 'utf-8')) as z.infer<
      typeof issuesProcessorSchema
    >;
    const epicsData = JSON.parse(await readFile(`${this.config.outputPath}/epics.json`, 'utf-8')) as z.infer<
      typeof epicsProcessorSchema
    >;

    // Process public issues
    for (const issue of issuesData.publicIssues) {
      if (this.#issueMap.has(issue.id)) {
        this.logger.info(`Issue assigned/authored by user: ${issue.id} found in network graph, updating issue type`);
        // Update existing issue with type information
        const existingIssue = this.#issueMap.get(issue.id);
        if (existingIssue) {
          existingIssue.issueType = issue.issueTypes;
          existingIssue.isDirectlyRelatedToUser = true;
          this.#issueMap.set(issue.id, existingIssue);
        }
      } else {
        // Add new issue
        this.#issueMap.set(issue.id, {
          isDirectlyRelatedToUser: true,
          id: issue.id,
          iid: issue.iid,
          title: issue.title,
          epicId: issue.epicId ?? undefined,
          webUrl: issue.webUrl,
          confidential: issue.confidential,
          linkedIssueIds: [],
          projectGid: issue.projectId,
          projectFullPath: issue.projectFullPath,
          projectGroupFullPath: issue.projectGroupFullPath,
          issueType: issue.issueTypes || ['NA'],
        });
      }
    }

    // Process public epics
    for (const epic of epicsData.publicEpics) {
      if (this.#epicMap.has(epic.id)) {
        this.logger.info(`Epic assigned/authored by user: ${epic.id} found in network graph, updating epic type`);
        // Update existing epic with type information
        const existingEpic = this.#epicMap.get(epic.id);
        if (existingEpic) {
          existingEpic.epicType = epic.epicTypes;
          existingEpic.isDirectlyRelatedToUser = true;
          this.#epicMap.set(epic.id, existingEpic);
        }
      } else {
        // Add new epic
        this.#epicMap.set(epic.id, {
          isDirectlyRelatedToUser: true,
          id: epic.id,
          title: epic.title,
          webUrl: epic.webUrl,
          parentId: epic.ancestors?.[0]?.id,
          groupId: epic.groupId,
          epicType: epic.epicTypes || ['NA'],
          confidential: epic.confidential,
        });
      }
    }

    // Update MRs that are related to the newly added issues/epics
    for (const [mrId, mr] of this.#mergeRequestMap.entries()) {
      const relatedIssues = mr.issueIds;
      let isDirectlyRelated = mr.isDirectlyRelatedToUser;

      // Check if any of the related issues are authored/assigned by the user
      for (const issueId of relatedIssues) {
        const issue = this.#issueMap.get(issueId);
        if (issue?.isDirectlyRelatedToUser) {
          isDirectlyRelated = true;
          break;
        }
      }

      // Update MR if it's now directly related
      if (isDirectlyRelated && !mr.isDirectlyRelatedToUser) {
        this.logger.info(`MR assigned/authored by user: ${mrId} found in network graph, updating MR type`);
        mr.isDirectlyRelatedToUser = true;
        this.#mergeRequestMap.set(mrId, mr);
      }
    }
  }
}
