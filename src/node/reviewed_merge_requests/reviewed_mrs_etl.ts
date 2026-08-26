import type { z } from "zod";
import { MergeRequestETLProcessor, mergeRequestsSchema } from "../merge_request/merge_request_etl";
import { query } from "./reviewed_mrs_fetch";

export const REVIEWED_MRS_FILENAME = "reviewed_merge_requests";
export class ReviewedMRsETLProcessor extends MergeRequestETLProcessor {
    protected getProcessorName(): string {
        return REVIEWED_MRS_FILENAME;
    }

    protected getSchema(): z.ZodObject {
        return mergeRequestsSchema;
    }

    protected get queryType() {
        return {
            query: query,
            property: "reviewRequestedMergeRequests",
            mrType: "Reviewed" as const,
        };
    }
}
