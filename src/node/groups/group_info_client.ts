import type { z } from "zod";
import type { GitLabApiClient } from "../client";
import type { ETLConfig } from "../config";
import { type Logger, loggableRef } from "../logger";
import { GroupInfo, type groupDetailsSchema, handleGroupGid } from "./group_info";

export class GroupInfoClient {
    #groupIdToGroupInfo: Map<string, GroupInfo> = new Map();
    #groupFullPathToGroupInfo: Map<string, GroupInfo> = new Map();

    constructor(
        private readonly client: GitLabApiClient,
        private readonly logger: Logger,
        private readonly config: ETLConfig,
    ) {}

    async getGroupInfoByGroupId(groupId: string | number): Promise<GroupInfo | undefined> {
        const [gid] = handleGroupGid(groupId);

        const groupInfo = this.#groupIdToGroupInfo.get(gid);
        if (groupInfo) {
            return groupInfo;
        }

        this.logger.safe(`Fetching group info for ${gid}`);
        const groupDetails = await this.fetchGroupDetails(gid, "gid");

        if (!groupDetails) {
            this.logger.error(`Group not found: ${loggableRef(gid)}`);
            return undefined;
        }

        const newInfo = new GroupInfo({
            id: groupDetails.id,
            fullPath: groupDetails.full_path,
            name: groupDetails.name,
            visibility: groupDetails.visibility,
            parentId: groupDetails.parent_id ? `gid://gitlab/Group/${groupDetails.parent_id}` : null,
            ipRestrictionRanges: groupDetails.ip_restriction_ranges,
            shareWithGroupLock: groupDetails.share_with_group_lock ?? false,
        });

        this.#setGroupInfo({ groupId: gid, fullPath: groupDetails.full_path, groupInfo: newInfo });

        // If there's a parent, fetch it recursively
        if (groupDetails.parent_id) {
            await this.getGroupInfoByGroupId(groupDetails.parent_id);
        }

        return newInfo;
    }

    async getGroupInfoByFullPath(fullPath: string): Promise<GroupInfo | undefined> {
        const groupInfo = this.#groupFullPathToGroupInfo.get(fullPath);
        if (groupInfo) {
            return groupInfo;
        }

        this.logger.safe(`Fetching group info for ${fullPath}`);
        const groupDetails = await this.fetchGroupDetails(fullPath, "fullPath");

        if (!groupDetails) {
            this.logger.error(`Group not found: ${loggableRef(fullPath)}`);
            return undefined;
        }

        const newInfo = new GroupInfo({
            id: groupDetails.id,
            fullPath: groupDetails.full_path,
            name: groupDetails.name,
            visibility: groupDetails.visibility,
            parentId: groupDetails.parent_id ? `gid://gitlab/Group/${groupDetails.parent_id}` : null,
            ipRestrictionRanges: groupDetails.ip_restriction_ranges,
            shareWithGroupLock: groupDetails.share_with_group_lock ?? false,
        });

        this.#setGroupInfo({
            groupId: `gid://gitlab/Group/${groupDetails.id}`,
            fullPath: groupDetails.full_path,
            groupInfo: newInfo,
        });

        if (groupDetails.parent_id) {
            this.logger.safe(`Fetching parent group info for ${groupDetails.parent_id}`);
            await this.getGroupInfoByGroupId(groupDetails.parent_id);
        }

        return newInfo;
    }

    async fetchGroupDetails(
        input: string,
        type: "fullPath" | "gid",
    ): Promise<z.infer<typeof groupDetailsSchema> | undefined> {
        const urlEncoded = type === "fullPath" ? encodeURIComponent(input) : handleGroupGid(input)[1];
        let groupDetails: z.infer<typeof groupDetailsSchema> | { message: "404 Group Not Found" } | undefined;
        try {
            groupDetails = await this.client.fetchRest<
                z.infer<typeof groupDetailsSchema> | { message: "404 Group Not Found" }
            >(`${this.config.instanceUrl}/api/v4/groups/${urlEncoded}`);
        } catch (error) {
            this.logger.error(`Error fetching group details for ${loggableRef(input)}: ${error}`);
            return undefined;
        }

        if ("message" in groupDetails) {
            this.logger.error(`Group not found: ${loggableRef(input)}`);
            return undefined;
        }

        return groupDetails;
    }

    async isGroupVisible(
        input: string | number,
        type: "fullPath" | "gid",
    ): Promise<{ isVisible: boolean; reason: string }> {
        const groupInfo =
            type === "fullPath" && typeof input === "string"
                ? await this.getGroupInfoByFullPath(input)
                : await this.getGroupInfoByGroupId(input);

        if (!groupInfo) {
            this.logger.error(`Group not found: ${loggableRef(input)}`);
            return { isVisible: false, reason: "Group not found" };
        }

        if (groupInfo.ipRestrictionRanges !== null) {
            return { isVisible: false, reason: "IP restriction ranges are not null" };
        }

        if (groupInfo.shareWithGroupLock) {
            return { isVisible: false, reason: "Share with group lock is true" };
        }

        if (groupInfo.visibility !== "public") {
            return { isVisible: false, reason: "Group is not public" };
        }

        // If there's a parent, check its visibility and IP restrictions recursively
        if (groupInfo.parentId) {
            return this.isGroupVisible(groupInfo.parentId, "gid");
        }

        return { isVisible: true, reason: "Group is public" };
    }

    #setGroupInfo({ groupId, fullPath, groupInfo }: { groupId: string; fullPath: string; groupInfo: GroupInfo }) {
        const [gid] = handleGroupGid(groupId);
        this.#groupIdToGroupInfo.set(gid, groupInfo);
        this.#groupFullPathToGroupInfo.set(fullPath, groupInfo);
    }
}
