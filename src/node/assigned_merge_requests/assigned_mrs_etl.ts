import type { z } from "zod";
import { MergeRequestETLProcessor, mergeRequestsSchema } from "../merge_request/merge_request_etl";
import { query } from "./assigned_mrs_fetch";

export const ASSIGNED_MRS_FILENAME = "assigned_merge_requests";

export class AssignedMRsETLProcessor extends MergeRequestETLProcessor {
    protected getProcessorName(): string {
        return ASSIGNED_MRS_FILENAME;
    }

    protected getSchema(): z.ZodObject {
        return mergeRequestsSchema;
    }

    protected get queryType() {
        return {
            query: query,
            property: "assignedMergeRequests",
            mrType: "Assigned" as const,
        };
    }
}
