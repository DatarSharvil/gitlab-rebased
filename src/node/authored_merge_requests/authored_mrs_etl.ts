import type { z } from "zod";
import { MergeRequestETLProcessor, mergeRequestsSchema } from "../merge_request/merge_request_etl";
import { query } from "./authored_mrs_fetch";

export const AUTHORED_MRS_FILENAME = "authored_merge_requests";

export class AuthoredMRsETLProcessor extends MergeRequestETLProcessor {
    protected getProcessorName(): string {
        return AUTHORED_MRS_FILENAME;
    }

    protected getSchema(): z.ZodObject {
        return mergeRequestsSchema;
    }

    protected get queryType() {
        return {
            query: query,
            property: "authoredMergeRequests",
            mrType: "Authored" as const,
        };
    }
}
