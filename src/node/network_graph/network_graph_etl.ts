import { readFile } from "node:fs/promises";
import PQueue from "p-queue";
import { z } from "zod";
import {
    networkGraphEpicSchema,
    networkGraphIssueSchema,
    networkGraphMRSchema,
    type privateNetWorkGraphMRSchema,
    type privateNetworkGraphEpicSchema,
    type privateNetworkGraphIssueSchema,
    type publicEpicSchemaFields,
    type publicIssueSchemaFields,
    type publicMRSchemaFields,
    type publicNetworkGraphEpicSchema,
    type publicNetworkGraphIssueSchema,
    type publicNetworkGraphMRSchema,
} from "../../shared/GitLabNetworkSchema";
import { ASSIGNED_MRS_FILENAME } from "../assigned_merge_requests/assigned_mrs_etl";
import { AUTHORED_MRS_FILENAME } from "../authored_merge_requests/authored_mrs_etl";
import { type epicsSchema as epicsProcessorSchema, isEpicPrivate } from "../epics/epics_etl";
import { ETLProcessor } from "../etl_processor";
import type { GroupInfo } from "../groups/group_info";
import { isIssuePrivate, type issuesSchema as issuesProcessorSchema } from "../issues/issue_etl";
import { loggableRef } from "../logger";
import {
    isMergeRequestPrivate,
    type mergeRequestsSchema,
    publicMergeRequestSchema,
} from "../merge_request/merge_request_etl";
import { handleProjectGid } from "../projects/project_info";
import { REVIEWED_MRS_FILENAME } from "../reviewed_merge_requests/reviewed_mrs_etl";
import {
    type EpicHierarchyQuery,
    type EpicHierarchyResponse,
    type EpicIssueFields,
    query as epicHierarchyQuery,
} from "./queries/epic_hierarchy";
import type { IssueToMRsResponse } from "./queries/issue_to_mrs";
import { type IssueToMRsQuery, query as issueToMRsQuery } from "./queries/issue_to_mrs";
import {
    type ProjectIssueEpicQuery,
    type ProjectIssueEpicResponse,
    query as projectIssueEpicQueryString,
} from "./queries/project_issue_epic";
import type { GitLabRelatedIssue, GitLabRelatedIssuesAPIResponse } from "./queries/related_issues_fetch";
import { groupRelatedIssuesByProject, issueNodeGid } from "./related_issue_grouping";

export const gitLabNetworkSchema = z.object({
    epics: z.array(networkGraphEpicSchema),
    issues: z.array(networkGraphIssueSchema),
    mergeRequests: z.array(networkGraphMRSchema),
});

type EpicMapItem = z.infer<typeof publicEpicSchemaFields> & { confidential: boolean };
type IssueMapItem = z.infer<typeof publicIssueSchemaFields> & { confidential: boolean };
type MRMapItem = z.infer<typeof publicMRSchemaFields>;
export interface MRRelatedIssues {
    mr: z.infer<typeof publicMergeRequestSchema>;
    mrType: ("Reviewed" | "Authored" | "Assigned")[];
    projectGid: string;
    issues: GitLabRelatedIssue[];
}

type RelatedIssuesInfo = {
    mrsWithRelatedIssues: MRRelatedIssues[];
};

type IssueWithEpic = IssueMapItem & {
    epicGroupFullPath: string;
    epicIid: string;
    groupVisibility: string;
    groupFullPath: string;
};

export class NetworkGraphETLProcessor extends ETLProcessor<
    z.infer<typeof gitLabNetworkSchema>,
    z.infer<typeof gitLabNetworkSchema>
> {
    #epicMap: Map<string, EpicMapItem> = new Map();
    #issueMap: Map<string, IssueMapItem> = new Map();
    #mergeRequestMap: Map<string, MRMapItem> = new Map();

    protected getProcessorName(): string {
        return "network_graph";
    }

    protected getSchema() {
        return gitLabNetworkSchema;
    }

    protected async extract(): Promise<{ error: Error } | { data: z.infer<typeof gitLabNetworkSchema> }> {
        const relatedIssues = await this.#getRelatedIssuesForMRs();
        this.#saveRelatedMRIssues(relatedIssues);
        const issues = await this.#getInitialIssuesAndEpics(relatedIssues);
        const issuesWithEpics = this.#saveInitialIssuesAndEpics(issues);

        // Add epic fetching
        const issuesFromEpics = await this.#getInitialEpicsAndParents(issuesWithEpics);

        await this.#addAuthoredAndAssignedIssuesAndEpics();

        await this.#getMRsForIssues(issuesFromEpics);

        // Add authored/assigned issues and epics

        this.logger.info(`Processed ${this.#epicMap.size} epics`);

        return {
            data: {
                epics: await this.#processEpicitems(Array.from(this.#epicMap.values())),
                issues: await this.#processIssueItems(Array.from(this.#issueMap.values())),
                mergeRequests: await this.#processMRItems(Array.from(this.#mergeRequestMap.values())),
            },
        };
    }

    protected async transform(data: z.infer<typeof gitLabNetworkSchema>): Promise<z.infer<typeof gitLabNetworkSchema>> {
        return data;
    }

    #saveRelatedMRIssues(relatedIssuesInfo: RelatedIssuesInfo) {
        for (const mr of relatedIssuesInfo.mrsWithRelatedIssues) {
            const mrMapItem = this.#mergeRequestMap.get(mr.mr.id);
            if (!mrMapItem) {
                this.#mergeRequestMap.set(mr.mr.id, {
                    isDirectlyRelatedToUser: true,
                    // GID format
                    id: mr.mr.id,
                    title: mr.mr.title,
                    issueIds: mr.issues.map(issueNodeGid),
                    webUrl: mr.mr.webUrl,
                    projectGid: mr.projectGid,
                    projectFullPath: mr.mr.projectFullPath,
                    projectName: mr.mr.projectName,
                    projectGroupId: mr.mr.projectGroupId,
                    projectGroupFullPath: mr.mr.projectGroupFullPath,
                    authorUsername: mr.mr.authorUsername,
                    reviewerUsernames: mr.mr.reviewerUsernames,
                    mrType: mr.mrType,
                } satisfies MRMapItem);
                continue;
            }
            const uniqueIssueIds = new Set(mrMapItem.issueIds);
            for (const issue of mr.issues) {
                uniqueIssueIds.add(issueNodeGid(issue));
            }
            mrMapItem.issueIds = Array.from(uniqueIssueIds);
            this.#mergeRequestMap.set(mr.mr.id, mrMapItem);
        }
    }

    async #getRelatedIssuesForMRs(): Promise<RelatedIssuesInfo> {
        // First read the authored MRs file to get the list of public MRs
        const mrFilePaths = [
            `${this.config.outputPath}/${REVIEWED_MRS_FILENAME}.json`,
            `${this.config.outputPath}/${AUTHORED_MRS_FILENAME}.json`,
            `${this.config.outputPath}/${ASSIGNED_MRS_FILENAME}.json`,
        ];
        const [reviewedMRs, authoredMRs, assignedMRs] = await Promise.all(
            mrFilePaths.map((path) => readFile(path, "utf-8")),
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
            mrType: ("Reviewed" | "Authored" | "Assigned")[];
        };
        const uniqueMRMap = new Map<string, MRMapInfo>();
        for (const mr of [...reviewedMRData, ...authoredMRData, ...assignedMRData]) {
            const mrMapItem = uniqueMRMap.get(mr.id);
            if (!mrMapItem) {
                uniqueMRMap.set(mr.id, { mr, mrType: [mr.mrType] });
                continue;
            }
            if (!mrMapItem.mrType.includes(mr.mrType)) {
                mrMapItem.mrType.push(mr.mrType);
            }
        }

        const queue = new PQueue({ concurrency: 5 });
        const reviewedMRResults: MRRelatedIssues[] = [];
        const authoredMRResults: MRRelatedIssues[] = [];
        const assignedMRResults: MRRelatedIssues[] = [];
        let issueCount = 0;
        const projectCount = new Set<string>();
        const projectGidsToFullPaths = new Map<string, string>();
        // Process each MR
        await Promise.all(
            Array.from(uniqueMRMap.values()).map(({ mr, mrType }) =>
                queue.add(async () => {
                    try {
                        // Extract project ID from the GitLab project ID format "gid://gitlab/Project/123"
                        const [projectGid, projectNumber] = handleProjectGid(mr.projectId);

                        const url = `${this.config.instanceUrl}/api/v4/projects/${projectNumber}/merge_requests/${mr.iid}/related_issues`;
                        // Make REST API call to get related issues
                        const issues = await this.client.fetchRest<GitLabRelatedIssuesAPIResponse>(url);
                        const mrResult = {
                            mr: mr,
                            mrType,
                            projectGid,
                            issues: issues,
                        };
                        if (mrType.includes("Reviewed")) {
                            reviewedMRResults.push(mrResult);
                        }
                        if (mrType.includes("Authored")) {
                            authoredMRResults.push(mrResult);
                        }
                        if (mrType.includes("Assigned")) {
                            assignedMRResults.push(mrResult);
                        }
                        issueCount += issues.length;
                        projectCount.add(projectGid);
                        projectGidsToFullPaths.set(projectGid, mr.projectFullPath);
                        this.logger.info(`Found ${issues.length} related issues for MR ${mr.id}`);
                    } catch (error) {
                        this.logger.error(`Error fetching related issues for MR ${mr.id}: ${error}`);
                    }
                }),
            ),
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

    #saveInitialIssuesAndEpics(projectIssueEpicResults: ProjectIssueEpicResponse[]): IssueWithEpic[] {
        const issuesWithEpics: IssueWithEpic[] = [];
        for (const projectIssueEpicResult of projectIssueEpicResults) {
            for (const issue of projectIssueEpicResult.project.issues?.nodes ?? []) {
                const issueMapItem = this.#issueMap.get(issue.id);
                if (!issueMapItem) {
                    const baseProperties = {
                        id: issue.id,
                        iid: issue.iid,
                        title: issue.title,
                        webUrl: issue.webUrl,
                        projectGid: projectIssueEpicResult.project.id,
                        projectFullPath: projectIssueEpicResult.project.fullPath,
                        projectName: projectIssueEpicResult.project.name,
                        epicId: issue.epic?.id,
                        confidential: issue.confidential,
                        isDirectlyRelatedToUser: true,
                        projectGroupId: projectIssueEpicResult.project.group?.id,
                        projectGroupFullPath: projectIssueEpicResult.project.group?.fullPath,
                        linkedIssueIds: [],
                        issueType: ["NA"],
                    } satisfies IssueMapItem;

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

        const queue = new PQueue({ concurrency: 5 });

        const projectIssueEpicResults: ProjectIssueEpicResponse[] = [];

        let issueCount = 0;

        for (const [projectGID, issues] of projectGIDToIssues) {
            const project = await this.projectInfoClient.getProjectInfoByProjectId(projectGID);
            if (!project || !project.fullPath) {
                this.logger.info(`Skipping project ${projectGID} because it does not exist`);
                continue;
            }
            /**
             * We limit by 100 issues per project to avoid scanning too much data
             */
            const issueBatchSize = 100;
            const chunk = (arr: GitLabRelatedIssue[], size: number) => {
                const chunks = [];
                for (let i = 0; i < arr.length; i += size) {
                    chunks.push(arr.slice(i, i + size));
                }
                return chunks;
            };
            const issueBatches = chunk(issues, issueBatchSize);
            for (const issueBatch of issueBatches) {
                queue.add(async () => {
                    const data = await this.client.fetchGql<ProjectIssueEpicResponse>(projectIssueEpicQueryString, {
                        projectFullPath: project.fullPath,
                        iids: issueBatch.map((issue) => issue.iid.toString()),
                    } satisfies ProjectIssueEpicQuery);
                    this.logger.info(`Fetched ${issueBatch.length} issues for project ${projectGID}`);
                    projectIssueEpicResults.push(data);
                    issueCount += issueBatch.length;
                });
            }
            await queue.onIdle();
        }

        this.logger.info(`Found ${issueCount} issues in ${projectIssueEpicResults.length} projects`);
        return projectIssueEpicResults;
    }

    async #getInitialEpicsAndParents(
        issuesWithEpics: IssueWithEpic[],
    ): Promise<(EpicIssueFields & { epicId: string })[]> {
        const queue = new PQueue({ concurrency: 5 });
        const processedEpics = new Set<string>();
        const epicIssuesMap = new Map<string, EpicIssueFields & { epicId: string }>();

        // Helper function to process an epic and its ancestors
        const processEpicAndAncestors = async (groupPath: string, epicIid: string) => {
            if (processedEpics.has(`${groupPath}/${epicIid}`)) {
                return;
            }

            try {
                const epicData = await this.client.fetchGql<EpicHierarchyResponse>(epicHierarchyQuery, {
                    groupPath,
                    epicIid,
                } satisfies EpicHierarchyQuery);

                const epic = epicData.group.epic;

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
                        groupFullPath: epicNode.group.fullPath,
                        confidential: epicNode.confidential,
                        // If this epic has a parent (next item in ancestors array), set the parentId
                        parentId: allEpics[allEpics.indexOf(epicNode) + 1]?.id,
                        epicType: ["NA"],
                        iid: epicNode.iid,
                    });
                    for (const issue of epicNode.issues.nodes) {
                        epicIssuesMap.set(issue.id, {
                            ...issue,
                            epicId: epicNode.id,
                        });
                    }

                    processedEpics.add(`${epicNode.group.fullPath}/${epicNode.iid}`);
                }
                this.logger.info(`Processed ${epic.id} and ${epic?.ancestors?.nodes?.length ?? 0} epics`);
            } catch (error) {
                this.logger.error(`Error fetching epic ${loggableRef(groupPath)}/${epicIid}: ${error}`);
            }
        };

        // Process all epics from the issue map that have epic IDs
        for (const issue of issuesWithEpics) {
            if (issue.epicId) {
                queue.add(() => processEpicAndAncestors(issue.epicGroupFullPath, issue.epicIid));
            }
        }

        await queue.onIdle();
        return Array.from(epicIssuesMap.values());
    }

    async #getMRsForIssues(issuesFromEpics: (EpicIssueFields & { epicId: string })[]) {
        // find missing any missing projectGids

        const queue = new PQueue({ concurrency: 20 });

        const uniqueIssues = new Map<
            string,
            { iid: string; fullPath: string; projectId: string; epicId: string | undefined }
        >();

        for (const issue of issuesFromEpics) {
            const projectGid = handleProjectGid(issue.projectId)[0];
            const projectInfo = await this.projectInfoClient.getProjectInfoByProjectId(projectGid);
            if (!projectInfo) {
                this.logger.info(`Skipping issue ${issue.id} because it is in a project that does not exist`);
                continue;
            }
            uniqueIssues.set(issue.id, {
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
                iid: issue.iid,
                fullPath: issue.projectFullPath,
                projectId: issue.projectGid,
                epicId: issue.epicId,
            });
        }

        this.logger.info(`Found ${uniqueIssues.size} issues to fetch MRs for`);

        for (const [_, issueInfo] of uniqueIssues) {
            queue.add(async () => {
                const {
                    project: { issue },
                } = await this.client.fetchGql<IssueToMRsResponse>(issueToMRsQuery, {
                    fullPath: issueInfo.fullPath,
                    iid: issueInfo.iid,
                } satisfies IssueToMRsQuery);
                const project = await this.projectInfoClient.getProjectInfoByProjectId(
                    handleProjectGid(issueInfo.projectId)[0],
                );
                if (!project) {
                    this.logger.info(`Skipping issue ${issueInfo.iid} because it is in a project that does not exist`);
                    return;
                }
                let group: GroupInfo | undefined;
                if (project.groupId) {
                    group = await this.groupInfoClient.getGroupInfoByGroupId(project.groupId);
                }
                this.logger.info(`Found ${issue.relatedMergeRequests.nodes.length} MRs for issue ${issueInfo.iid}`);
                const issueMapItem = this.#issueMap.get(issue.id);
                if (!issueMapItem) {
                    this.#issueMap.set(issue.id, {
                        id: issue.id,
                        title: issue.title,
                        webUrl: issue.webUrl,
                        linkedIssueIds: [],
                        projectGroupFullPath: group?.fullPath,
                        projectGroupId: group?.groupId,
                        epicId: issueInfo.epicId,
                        isDirectlyRelatedToUser: false,
                        projectGid: handleProjectGid(issueInfo.projectId)[0],
                        projectFullPath: issueInfo.fullPath,
                        projectName: project.fullPath,
                        confidential: issue.confidential,
                        iid: issueInfo.iid,
                        issueType: ["NA"],
                    });
                }
                for (const mr of issue.relatedMergeRequests.nodes) {
                    const mrMapItem = this.#mergeRequestMap.get(mr.id);
                    if (!mrMapItem) {
                        this.#mergeRequestMap.set(mr.id, {
                            id: mr.id,
                            title: mr.title,
                            webUrl: mr.webUrl,
                            isDirectlyRelatedToUser: false,
                            projectGid: handleProjectGid(mr.project.id)[0],
                            projectFullPath: mr.project.fullPath,
                            projectName: mr.project.name,
                            projectGroupFullPath: mr.project.group?.fullPath,
                            projectGroupId: mr.project.group?.id,
                            issueIds: [issue.id],
                            authorUsername: mr.author.username,
                            reviewerUsernames: mr.reviewers.nodes.map((reviewer) => reviewer.username),
                            mrType: ["Unrelated"],
                        });
                    }
                }
            });
        }
        await queue.onIdle();
    }

    async #addAuthoredAndAssignedIssuesAndEpics() {
        try {
            // Read the issues.json and epics.json files
            const issuesData = JSON.parse(await readFile(`${this.config.outputPath}/issues.json`, "utf-8")) as z.infer<
                typeof issuesProcessorSchema
            >;
            const epicsData = JSON.parse(await readFile(`${this.config.outputPath}/epics.json`, "utf-8")) as z.infer<
                typeof epicsProcessorSchema
            >;

            // Process public issues
            for (const issue of issuesData.publicIssues) {
                if (this.#issueMap.has(issue.id)) {
                    this.logger.info(
                        `Issue assigned/authored by user: ${issue.id} found in network graph, updating issue type`,
                    );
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
                        projectName: issue.projectName,
                        projectGroupId: issue.projectGroupId,
                        projectGroupFullPath: issue.projectGroupFullPath,
                        issueType: issue.issueTypes || ["NA"],
                    });
                }
            }

            // Process public epics
            for (const epic of epicsData.publicEpics) {
                if (this.#epicMap.has(epic.id)) {
                    this.logger.info(
                        `Epic assigned/authored by user: ${epic.id} found in network graph, updating epic type`,
                    );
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
                        groupFullPath: epic.groupFullPath,
                        epicType: epic.epicTypes || ["NA"],
                        confidential: epic.confidential,
                        iid: epic.iid,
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
        } catch (error) {
            this.logger.error(`Error adding authored/assigned issues and epics: ${error}`);
        }
    }

    async #isEpicPrivate(epic: EpicMapItem): Promise<{ isPrivate: boolean; reason: string }> {
        return isEpicPrivate(
            {
                epicGroupId: epic.groupId,
                epicConfidential: epic.confidential,
            },
            this.groupInfoClient,
        );
    }

    async #isIssuePrivate(issue: IssueMapItem): Promise<{ isPrivate: boolean; reason: string }> {
        return isIssuePrivate(
            {
                projectPath: issue.projectFullPath,
                groupPath: issue.projectGroupFullPath,
                confidential: issue.confidential,
            },
            this.projectInfoClient,
            this.groupInfoClient,
        );
    }

    async #isMRPrivate(mr: MRMapItem): Promise<{ isPrivate: boolean; reason: string }> {
        return isMergeRequestPrivate(
            {
                projectFullPath: mr.projectFullPath,
                groupFullPath: mr.projectGroupFullPath,
            },
            this.projectInfoClient,
            this.groupInfoClient,
        );
    }

    async #processEpicitems(epicItems: EpicMapItem[]): Promise<z.infer<typeof networkGraphEpicSchema>[]> {
        const epics: z.infer<typeof networkGraphEpicSchema>[] = [];
        for (const epic of epicItems) {
            const { isPrivate } = await this.#isEpicPrivate(epic);

            if (isPrivate) {
                this.logger.safe(`Epic ${epic.id} is private, adding to private epics`);
                epics.push({
                    id: epic.id,
                    isDirectlyRelatedToUser: epic.isDirectlyRelatedToUser,
                    groupId: epic.groupId,
                    parentId: epic.parentId,
                    isPrivate: true,
                    epicType: ["NA"],
                } satisfies z.infer<typeof privateNetworkGraphEpicSchema>);
            } else {
                epics.push({
                    id: epic.id,
                    isDirectlyRelatedToUser: epic.isDirectlyRelatedToUser,
                    groupId: epic.groupId,
                    parentId: epic.parentId,
                    isPrivate: false,
                    epicType: epic.epicType,
                    title: epic.title,
                    webUrl: epic.webUrl,
                    groupFullPath: epic.groupFullPath,
                    iid: epic.iid,
                } satisfies z.infer<typeof publicNetworkGraphEpicSchema>);
            }
        }
        return epics;
    }

    async #processIssueItems(issueItems: IssueMapItem[]): Promise<z.infer<typeof networkGraphIssueSchema>[]> {
        const issues: z.infer<typeof networkGraphIssueSchema>[] = [];
        for (const issue of issueItems) {
            const { isPrivate } = await this.#isIssuePrivate(issue);
            if (isPrivate) {
                this.logger.safe(`Issue ${issue.projectFullPath}/${issue.iid} is private, adding to private issues`);
                issues.push({
                    id: issue.id,
                    isPrivate: true,
                    isDirectlyRelatedToUser: issue.isDirectlyRelatedToUser,
                    projectGid: issue.projectGid,
                    issueType: issue.issueType,
                    epicId: issue.epicId,
                    projectGroupId: issue.projectGroupId,
                    linkedIssueIds: issue.linkedIssueIds,
                } satisfies z.infer<typeof privateNetworkGraphIssueSchema>);
            } else {
                issues.push({
                    id: issue.id,
                    isPrivate: false,
                    isDirectlyRelatedToUser: issue.isDirectlyRelatedToUser,
                    projectGid: issue.projectGid,
                    issueType: issue.issueType,
                    epicId: issue.epicId,
                    projectGroupId: issue.projectGroupId,
                    linkedIssueIds: issue.linkedIssueIds,
                    title: issue.title,
                    webUrl: issue.webUrl,
                    projectFullPath: issue.projectFullPath,
                    projectName: issue.projectName,
                    projectGroupFullPath: issue.projectGroupFullPath,
                    iid: issue.iid,
                } satisfies z.infer<typeof publicNetworkGraphIssueSchema>);
            }
        }
        return issues;
    }

    async #processMRItems(mrItems: MRMapItem[]): Promise<z.infer<typeof networkGraphMRSchema>[]> {
        const mrs: z.infer<typeof networkGraphMRSchema>[] = [];
        for (const mr of mrItems) {
            const { isPrivate } = await this.#isMRPrivate(mr);
            if (isPrivate) {
                this.logger.safe(`MR ${mr.projectFullPath}/${mr.id} is private, adding to private MRs`);
                mrs.push({
                    id: mr.id,
                    isPrivate: true,
                    isDirectlyRelatedToUser: mr.isDirectlyRelatedToUser,
                    projectGid: mr.projectGid,
                    issueIds: mr.issueIds,
                    authorUsername: mr.authorUsername,
                    reviewerUsernames: mr.reviewerUsernames,
                    mrType: mr.mrType,
                    projectGroupId: mr.projectGroupId,
                } satisfies z.infer<typeof privateNetWorkGraphMRSchema>);
            } else {
                mrs.push({
                    id: mr.id,
                    isPrivate: false,
                    isDirectlyRelatedToUser: mr.isDirectlyRelatedToUser,
                    projectGid: mr.projectGid,
                    issueIds: mr.issueIds,
                    authorUsername: mr.authorUsername,
                    reviewerUsernames: mr.reviewerUsernames,
                    mrType: mr.mrType,
                    projectGroupId: mr.projectGroupId,
                    title: mr.title,
                    webUrl: mr.webUrl,
                    projectFullPath: mr.projectFullPath,
                    projectGroupFullPath: mr.projectGroupFullPath,
                    projectName: mr.projectName,
                } satisfies z.infer<typeof publicNetworkGraphMRSchema>);
            }
        }
        return mrs;
    }
}
