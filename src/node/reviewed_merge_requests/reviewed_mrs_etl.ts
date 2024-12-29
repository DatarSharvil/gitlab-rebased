import { query } from "./reviewed_mrs_fetch";
import { MergeRequestETLProcessor, mergeRequestsSchema } from "../merge_request/merge_request_etl";

export const REVIEWED_MRS_FILENAME = "reviewed_merge_requests";
export class ReviewedMRsETLProcessor extends MergeRequestETLProcessor {
	protected getProcessorName(): string {
		return REVIEWED_MRS_FILENAME;
	}

	protected getSchema(): Zod.AnyZodObject {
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
