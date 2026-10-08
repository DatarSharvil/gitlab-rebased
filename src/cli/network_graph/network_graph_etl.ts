import { z } from 'zod';
import { listOf } from '~/shared/bounds';
import { networkGraphEpicSchema, networkGraphIssueSchema, networkGraphMRSchema } from '~/shared/networkGraphSchema';
import type { GroupInfo } from '../groups/group_info';
import type { publicMergeRequestSchema } from '../merge_request/merge_request_etl';
import { ASSIGNED_MRS, AUTHORED_MRS, REVIEWED_MRS } from '../merge_request/merge_request_variants';
import { handleProjectGid } from '../projects/project_info';
import type { Bucketing } from '../publishability/buckets';
import { batchedByProject, ISSUE_BATCH, inBatches } from '../run/batching';
import { ETLProcessor, type ETLProcessorOptions } from '../run/etl_processor';
import { singleFlight } from '../run/single_flight';
import {
  bucketGraph,
  EPIC_NODES,
  type EpicRecord,
  type GraphRecords,
  ISSUE_NODES,
  type IssueRecord,
  type MergeRequestRecord,
} from './bucketing';
import { type LinkedIssue, linkedIssuesResponseSchema, linkedIssuesUrl, linkFromWorkItem } from './issue_links';
import {
  type EpicHierarchyQuery,
  type EpicHierarchyResponse,
  type EpicIssueFields,
  type EpicIssuesResponse,
  epicHierarchyQuery,
  epicIssuesQuery,
} from './queries/epic_hierarchy';
import {
  type IssueRelatedMergeRequests,
  type IssueToMRsQuery,
  type IssueToMRsResponse,
  issueToMRsQuery,
  type RelatedMergeRequest,
} from './queries/issue_to_mrs';
import { type LinkedWorkItemsQuery, type LinkedWorkItemsResponse, linkedWorkItemsQuery } from './queries/linked_issues';
import {
  type ProjectIssueEpicProject,
  type ProjectIssueEpicQuery,
  type ProjectIssueEpicResponse,
  projectIssueEpicQuery,
} from './queries/project_issue_epic';
import { groupRelatedIssuesByProject, issueNodeGid, linkedIssueIdsFromLinks } from './related_issue_grouping';
import type { GitLabRelatedIssue } from './related_issues';

export const gitLabNetworkSchema = z
  .object({
    epics: listOf(networkGraphEpicSchema),
    issues: listOf(networkGraphIssueSchema),
    mergeRequests: listOf(networkGraphMRSchema),
  })
  .strict();

interface MRRelatedIssues {
  mr: z.infer<typeof publicMergeRequestSchema>;
  mrType: ('Reviewed' | 'Authored' | 'Assigned')[];
  projectGid: string;
  issues: GitLabRelatedIssue[];
}

/** The largest page the REST API serves; unasked it serves 20. */
const RELATED_ISSUES_PER_PAGE = 100;

type IssueToAsk = {
  id: string;
  iid: string;
  fullPath: string;
  projectId: string;
  epicId: string | undefined;
};

type AnsweredIssue = {
  issue: IssueRelatedMergeRequests;
  mergeRequests: RelatedMergeRequest[];
  group: GroupInfo | undefined;
};

type IssueWithEpic = IssueRecord & {
  epicGroupFullPath: string;
  epicIid: string;
  groupVisibility: string;
};

/** `d3.forceSimulation` places a node that has no position by its index. */
const inIdOrder = <Node extends { id: string }>(nodes: Iterable<Node>): Node[] =>
  [...nodes].sort((one, other) => (one.id < other.id ? -1 : 1));

export class NetworkGraphETLProcessor extends ETLProcessor<GraphRecords, z.infer<typeof gitLabNetworkSchema>> {
  readonly #batchedIssueLinks: () => Promise<boolean>;

  constructor(options: ETLProcessorOptions & { batchedIssueLinks: () => Promise<boolean> }) {
    super(options);
    this.#batchedIssueLinks = options.batchedIssueLinks;
  }

  #epicMap: Map<string, EpicRecord> = new Map();
  #issueMap: Map<string, IssueRecord> = new Map();
  #mergeRequestMap: Map<string, MergeRequestRecord> = new Map();

  readonly takes = [
    'run_capabilities',
    'issues',
    'epics',
    ASSIGNED_MRS.file,
    REVIEWED_MRS.file,
    AUTHORED_MRS.file,
  ] as const;

  readonly gathers = { set: 'network_graph', schema: gitLabNetworkSchema } as const;

  protected async extract(): Promise<GraphRecords> {
    const relatedIssues = await this.#getRelatedIssuesForMRs();
    this.#saveRelatedMRIssues(relatedIssues);
    const issues = await this.#getInitialIssuesAndEpics(relatedIssues);
    const issuesWithEpics = await this.#saveInitialIssuesAndEpics(issues);

    const issuesFromEpics = await this.#getInitialEpicsAndParents(issuesWithEpics);

    this.#addAuthoredAndAssignedIssuesAndEpics();

    await this.#getMRsForIssues(issuesFromEpics);

    await this.#addLinkedIssues();

    this.logger.info(`Processed ${this.#epicMap.size} epics`);

    return {
      epics: inIdOrder(this.#epicMap.values()),
      issues: inIdOrder(this.#issueMap.values()).map((issue) => ({
        ...issue,
        linkedIssueIds: issue.linkedIssueIds?.slice().sort(),
      })),
      mergeRequests: inIdOrder(this.#mergeRequestMap.values()).map((mr) => ({
        ...mr,
        issueIds: [...mr.issueIds].sort(),
      })),
    };
  }

  protected async transform(records: GraphRecords): Promise<z.infer<typeof gitLabNetworkSchema>> {
    const { graph, redactions } = await bucketGraph(records, (kind, facts) => this.verdict(kind, facts), {
      publicOnly: this.config.publicOnly,
      ref: (value) => this.logger.ref(value),
    });
    this.report(redactions);

    return graph;
  }

  async #admits<Raw>(record: Raw, nodes: Bucketing<Raw, unknown, unknown>): Promise<boolean> {
    return !this.config.publicOnly || (await this.buckets([record], nodes)).publicBucket.length > 0;
  }

  #saveRelatedMRIssues(mrsWithRelatedIssues: MRRelatedIssues[]) {
    for (const mr of mrsWithRelatedIssues) {
      const mrMapItem = this.#mergeRequestMap.get(mr.mr.mrId);
      if (!mrMapItem) {
        this.#mergeRequestMap.set(mr.mr.mrId, {
          isDirectlyRelatedToUser: true,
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
    }
  }

  /** `linkedWorkItems` refuses a second merge request per document (2026-09-14). */
  async #getRelatedIssuesForMRs(): Promise<MRRelatedIssues[]> {
    const [reviewedMRData, authoredMRData, assignedMRData] = [REVIEWED_MRS, AUTHORED_MRS, ASSIGNED_MRS].map(
      (variant) => this.take(variant.file).publicMergeRequests,
    );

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
    await Promise.all(
      Array.from(uniqueMRMap.values()).map(async ({ mr, mrType }) => {
        const [projectGid, projectNumber] = handleProjectGid(mr.projectId);

        // Bounded, not walked: the recording's largest is five, and a walk here would re-read page one forever.
        const url = `${this.config.instanceUrl}/api/v4/projects/${projectNumber}/merge_requests/${mr.iid}/related_issues?per_page=${RELATED_ISSUES_PER_PAGE}`;
        const issues = (await this.client.fetchRestIfReachable<GitLabRelatedIssue[]>(url)) ?? [];
        if (issues.length >= RELATED_ISSUES_PER_PAGE) {
          this.client.truncated.record('relatedIssues');
        }
        const mrResult = { mr, mrType, projectGid, issues };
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
        this.logger.info(`Found ${issues.length} related issues for MR ${mr.mrId}`);
      }),
    );

    this.logger.info(
      `RelatedIssues: Found ${issueCount} related issues 
      for ${reviewedMRResults.length} reviewed MRs and ${authoredMRResults.length} authored MRs
      in ${projectCount.size} projects`,
    );

    return [...reviewedMRResults, ...authoredMRResults, ...assignedMRResults];
  }

  async #saveInitialIssuesAndEpics(projects: ProjectIssueEpicProject[]): Promise<IssueWithEpic[]> {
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
          if (!(await this.#admits(baseProperties, ISSUE_NODES))) {
            continue;
          }

          this.#issueMap.set(issue.id, baseProperties);
          if (issue.epic?.group?.fullPath && issue.epic?.iid) {
            issuesWithEpics.push({
              ...baseProperties,
              epicGroupFullPath: issue.epic.group.fullPath,
              epicIid: issue.epic.iid,
              groupVisibility: issue.epic.group.visibility,
            });
          }
        }
      }
    }

    return issuesWithEpics;
  }

  async #getInitialIssuesAndEpics(mrsWithRelatedIssues: MRRelatedIssues[]) {
    const uniqueIssues = new Map<string, GitLabRelatedIssue>();

    for (const mr of mrsWithRelatedIssues) {
      for (const relatedIssue of mr.issues) {
        uniqueIssues.set(relatedIssue.id.toString(), relatedIssue);
      }
    }

    const issues = Array.from(uniqueIssues.values());

    const { byProjectGid, skipped } = groupRelatedIssuesByProject(issues);
    for (const issue of skipped) {
      this.logger.safe(`Skipping related issue ${issue.id}: no project id in the API response`);
    }

    const projects: ProjectIssueEpicProject[] = [];
    let issueCount = 0;

    await this.projectInfoClient.prefetchProjectsByProjectId([...byProjectGid.keys()]);
    const batches: { projectGID: string; projectFullPath: string; issueBatch: GitLabRelatedIssue[] }[] = [];
    for (const [projectGID, issues] of byProjectGid) {
      const project = await this.projectInfoClient.getProjectInfoByProjectId(projectGID);
      if (!project?.fullPath) {
        this.logger.info(`Skipping project ${projectGID} because it does not exist`);
        continue;
      }
      for (const issueBatch of inBatches(issues, ISSUE_BATCH)) {
        batches.push({ projectGID, projectFullPath: project.fullPath, issueBatch });
      }
    }

    await Promise.all(
      batches.map(async ({ projectGID, projectFullPath, issueBatch }) => {
        const parts = await this.client.askInHalves(issueBatch, async (part) => {
          const data = await this.client.fetchGql<ProjectIssueEpicResponse>(
            projectIssueEpicQuery(this.take('run_capabilities')),
            {
              projectFullPath,
              iids: part.map((issue) => issue.iid.toString()),
            } satisfies ProjectIssueEpicQuery,
          );
          return this.reachable(data.project);
        });
        if (parts.some((project) => project === undefined)) {
          this.logger.info(`Skipping ${issueBatch.length} issues: project ${projectGID} answered with no project`);
          return;
        }
        this.logger.info(`Fetched ${issueBatch.length} issues for project ${projectGID}`);
        projects.push(...parts.filter((project) => project !== undefined));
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
    const walking = singleFlight<void>();

    const walkFrom = async (groupPath: string, epicIid: string) => {
      const epicData = await this.client.fetchGql<EpicHierarchyResponse>(epicHierarchyQuery, {
        groupPath,
        epicIid,
      } satisfies EpicHierarchyQuery);

      const epic = this.reachable(epicData.group?.epic);
      if (!epic) {
        this.logger.info(`Skipping epic ${epicIid} in ${this.logger.ref(groupPath)}: the group answered with no epic`);
        return;
      }

      // GitLab lists `ancestors` from the root down, so nearest first is them reversed.
      const allEpics = [epic, ...[...epic.ancestors.nodes].reverse()];
      for (const epicNode of allEpics) {
        if (processedEpics.has(`${epicNode.group.fullPath}/${epicNode.iid}`)) {
          continue;
        }

        const record: EpicRecord = {
          isDirectlyRelatedToUser: true,
          id: epicNode.id,
          title: epicNode.title,
          webUrl: epicNode.webUrl,
          groupId: epicNode.group.id,
          confidential: epicNode.confidential,
          parentId: allEpics[allEpics.indexOf(epicNode) + 1]?.id,
          epicType: ['NA'],
        };
        // GitLab's `ancestors` stops at the first epic the token cannot read.
        if (!(await this.#admits(record, EPIC_NODES))) {
          break;
        }
        this.#epicMap.set(epicNode.id, record);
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
      this.logger.info(`Processed ${epic.id} and ${epic.ancestors.nodes.length} epics`);
    };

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

    await this.projectInfoClient.prefetchProjectsByProjectId(issuesFromEpics.map((issue) => issue.projectId));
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

    const found = await this.#mergeRequestsByIssue(uniqueIssues.values());

    for (const issueInfo of uniqueIssues.values()) {
      const answer = found.get(issueInfo.id);
      if (!answer) {
        continue;
      }
      const { issue, mergeRequests, group } = answer;
      if (!this.#issueMap.has(issue.id)) {
        const record: IssueRecord = {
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
        };
        if (!(await this.#admits(record, ISSUE_NODES))) {
          continue;
        }
        this.#issueMap.set(issue.id, record);
      }
      for (const mr of mergeRequests) {
        const mrMapItem = this.#mergeRequestMap.get(mr.id);
        if (mrMapItem) {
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

  async #mergeRequestsByIssue(issues: Iterable<IssueToAsk>): Promise<Map<string, AnsweredIssue>> {
    const answers = await Promise.all(
      [...issues].map(async (issueInfo) => {
        const response = await this.client.fetchGql<IssueToMRsResponse>(issueToMRsQuery, {
          fullPath: issueInfo.fullPath,
          iid: issueInfo.iid,
        } satisfies IssueToMRsQuery);
        const project = this.reachable(response.project);
        if (!project) {
          this.logger.info(
            `Skipping the merge requests of issue ${issueInfo.iid}: project ${this.logger.ref(issueInfo.fullPath)} answered with no project`,
          );
          return undefined;
        }

        return this.#answerFor(issueInfo, project.issue);
      }),
    );

    return new Map(answers.filter((entry): entry is [string, AnsweredIssue] => entry !== undefined));
  }

  async #answerFor(
    issueInfo: IssueToAsk,
    answered: IssueRelatedMergeRequests | null | undefined,
  ): Promise<[string, AnsweredIssue] | undefined> {
    const issue = this.reachable(answered);
    if (!issue) {
      this.logger.info(
        `Skipping issue ${issueInfo.iid} in ${this.logger.ref(issueInfo.fullPath)}: the project answered with no issue`,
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
    const mergeRequests = await this.client.completeConnection<IssueToMRsResponse, RelatedMergeRequest>(
      issue.relatedMergeRequests,
      issueToMRsQuery,
      { fullPath: issueInfo.fullPath, iid: issueInfo.iid } satisfies IssueToMRsQuery,
      (response) => response.project?.issue?.relatedMergeRequests,
    );
    this.logger.info(`Found ${mergeRequests.length} MRs for issue ${issueInfo.iid}`);

    return [issueInfo.id, { issue, mergeRequests, group }];
  }

  async #addLinkedIssues() {
    const issues = Array.from(this.#issueMap.values());
    this.logger.info(`Fetching linked issues for ${issues.length} issues`);

    const found = (await this.#batchedIssueLinks())
      ? await this.#linksByProject(issues)
      : await this.#linksByIssue(issues);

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

    this.logger.info(`Kept ${linksKept} of ${linksSeen} linked work items as issue-to-issue edges`);
  }

  async #linksByProject(issues: IssueRecord[]): Promise<Map<string, LinkedIssue[]>> {
    const answers = await Promise.all(
      batchedByProject(issues, (issue) => issue.projectFullPath, ISSUE_BATCH).map(
        async ({ projectFullPath, batch }) => {
          const parts = await this.client.askInHalves(batch, async (part) => {
            const response = await this.client.fetchGql<LinkedWorkItemsResponse>(linkedWorkItemsQuery, {
              projectFullPath,
              iids: part.map((issue) => issue.iid),
            } satisfies LinkedWorkItemsQuery);
            const project = this.reachable(response.project);
            return project && (project.issues?.nodes ?? []);
          });
          if (parts.some((nodes) => nodes === undefined)) {
            this.logger.info(
              `Skipping the links of ${batch.length} issues: project ${this.logger.ref(projectFullPath)} answered with no project`,
            );
            return [];
          }
          return parts.flatMap((nodes) => nodes ?? []);
        },
      ),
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

  #addAuthoredAndAssignedIssuesAndEpics() {
    const issuesData = this.take('issues');
    const epicsData = this.take('epics');

    for (const issue of issuesData.publicIssues) {
      const existingIssue = this.#issueMap.get(issue.id);
      if (existingIssue) {
        this.logger.info(`Issue assigned/authored by user: ${issue.id} found in network graph, updating issue type`);
        existingIssue.issueType = issue.issueTypes;
        existingIssue.isDirectlyRelatedToUser = true;
      } else {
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
          issueType: issue.issueTypes,
        });
      }
    }

    for (const epic of epicsData.publicEpics) {
      const existingEpic = this.#epicMap.get(epic.id);
      if (existingEpic) {
        this.logger.info(`Epic assigned/authored by user: ${epic.id} found in network graph, updating epic type`);
        existingEpic.epicType = epic.epicTypes;
        existingEpic.isDirectlyRelatedToUser = true;
      } else {
        this.#epicMap.set(epic.id, {
          isDirectlyRelatedToUser: true,
          id: epic.id,
          title: epic.title,
          webUrl: epic.webUrl,
          parentId: epic.ancestors.at(-1)?.id,
          groupId: epic.groupId,
          epicType: epic.epicTypes,
          confidential: epic.confidential,
        });
      }
    }

    for (const [mrId, mr] of this.#mergeRequestMap) {
      if (!mr.isDirectlyRelatedToUser && mr.issueIds.some((id) => this.#issueMap.get(id)?.isDirectlyRelatedToUser)) {
        this.logger.info(`MR assigned/authored by user: ${mrId} found in network graph, updating MR type`);
        mr.isDirectlyRelatedToUser = true;
      }
    }
  }
}
