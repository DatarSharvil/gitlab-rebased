import { z } from "zod";

export interface GroupInfoArgs {
    id: string | number;
    fullPath: string;
    name: string;
    visibility: string;
    parentId: string | null;
    ipRestrictionRanges: string[] | null;
    shareWithGroupLock: boolean;
}

export class GroupInfo {
    #groupId: string;
    #groupIdNumber: number;
    #fullPath: string;
    #name: string;
    #visibility: "private" | "internal" | "public";
    #parentId: string | null;
    #ipRestrictionRanges: string[] | null;
    #shareWithGroupLock: boolean;
    constructor(readonly groupInfo: GroupInfoArgs) {
        const [groupId, groupIdNumber] = this.#handleId(groupInfo.id);
        this.#groupId = groupId;
        this.#groupIdNumber = groupIdNumber;
        this.#fullPath = groupInfo.fullPath;
        this.#name = groupInfo.name;
        this.#visibility = this.#handleVisibility(groupInfo.visibility);
        this.#parentId = this.#validateGroupId(groupInfo.parentId);
        this.#ipRestrictionRanges = groupInfo.ipRestrictionRanges;
        this.#shareWithGroupLock = groupInfo.shareWithGroupLock;
    }

    get groupId(): string {
        return this.#groupId;
    }

    get groupIdNumber(): number {
        return this.#groupIdNumber;
    }

    get fullPath(): string {
        return this.#fullPath;
    }

    get name(): string {
        return this.#name;
    }

    get visibility(): "private" | "internal" | "public" {
        return this.#visibility;
    }

    get parentId(): string | null {
        return this.#parentId;
    }

    /**
     * IP restriction ranges for the group.
     */
    get ipRestrictionRanges(): string[] | null {
        return this.#ipRestrictionRanges;
    }

    /**
     * Prevent sharing a project with another group within this group.
     */
    get shareWithGroupLock(): boolean {
        return this.#shareWithGroupLock;
    }

    #handleVisibility(visibility: string): "private" | "internal" | "public" {
        if (visibility === "private") {
            return "private";
        }
        if (visibility === "internal") {
            return "internal";
        }

        if (!["private", "internal", "public"].includes(visibility)) {
            throw new Error("Invalid visibility");
        }

        return "public";
    }

    #handleId(id: string | number): [string, number] {
        return handleGroupGid(id);
    }

    #validateGroupId(groupId: string | null | undefined): string | null {
        if (groupId) {
            if (!groupId.startsWith("gid://gitlab/Group/")) {
                throw new Error("Invalid Group ID");
            }
            return groupId;
        }

        return null;
    }
}

export const handleGroupGid = (id: string | number): [string, number] => {
    if (typeof id === "number") {
        return [`gid://gitlab/Group/${id}`, id];
    }

    if (typeof id === "string") {
        if (!id.startsWith("gid://gitlab/Group/")) {
            const number = Number(id);
            const isNumber = !Number.isNaN(number);
            if (isNumber) {
                return [`gid://gitlab/Group/${number}`, number];
            }
            throw new Error("Invalid ID type");
        }
        return [id, Number(id.replace("gid://gitlab/Group/", ""))];
    }

    throw new Error("Invalid ID type");
};

export const isGroupGid = (id: string): boolean => {
    const isNumber = !Number.isNaN(Number(id));
    if (isNumber) {
        return true;
    }
    return id.startsWith("gid://gitlab/Group/");
};

export const groupDetailsSchema = z.object({
    id: z.number(),
    name: z.string(),
    path: z.string(),
    description: z.string().nullable(),
    visibility: z.enum(["private", "internal", "public"]),
    share_with_group_lock: z.boolean().nullable(),
    require_two_factor_authentication: z.boolean(),
    two_factor_grace_period: z.number(),
    project_creation_level: z.string(),
    auto_devops_enabled: z.boolean().nullable(),
    subgroup_creation_level: z.string(),
    emails_disabled: z.boolean().nullable(),
    mentions_disabled: z.boolean().nullable(),
    lfs_enabled: z.boolean(),
    default_branch_protection: z.number(),
    avatar_url: z.string().nullable(),
    web_url: z.string(),
    request_access_enabled: z.boolean(),
    full_name: z.string(),
    full_path: z.string(),
    created_at: z.string(),
    parent_id: z.number().nullable(),
    ip_restriction_ranges: z.array(z.string()).nullable(),
});
