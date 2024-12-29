import { GraphQLClient } from "graphql-request";
import type { Logger } from "./logger";

interface RateLimitState {
	requestCount: number;
	windowStart: number;
}

export class GitLabApiClient {
	readonly #token: string;
	readonly #instanceUrl: string;
	readonly #logger: Logger;
	readonly #gqlClient: GraphQLClient;
	readonly #rateLimitState: RateLimitState = {
		requestCount: 0,
		windowStart: Date.now(),
	};

	// Rate limit of 1900 requests per minute for authenticated API traffic
	// Actual rate limit is 2000, but we want to be conservative and avoid hitting the limit
	static readonly RATE_LIMIT = 1500;
	static readonly RATE_LIMIT_WINDOW_MS = 60 * 1000; 

	static readonly MAX_ATTEMPTS = 3;

	constructor(token: string, instanceUrl: string, logger: Logger) {
		this.#token = token;
		this.#instanceUrl = instanceUrl;
		this.#logger = logger;
		this.#gqlClient = new GraphQLClient(`${this.#instanceUrl}/api/graphql`, {
			headers: {
				Authorization: `Bearer ${this.#token}`,
			},
		});
	}

	async #checkRateLimit(): Promise<void> {
		const now = Date.now();

		
		if (now - this.#rateLimitState.windowStart >= GitLabApiClient.RATE_LIMIT_WINDOW_MS) {
			this.#rateLimitState.requestCount = 0;
			this.#rateLimitState.windowStart = now;
			return;
		}

		
		if (this.#rateLimitState.requestCount >= GitLabApiClient.RATE_LIMIT) {
			this.#logger.info(`Rate limit reached. Waiting for ${GitLabApiClient.RATE_LIMIT_WINDOW_MS}ms before retrying.`);
			const waitTime = GitLabApiClient.RATE_LIMIT_WINDOW_MS - (now - this.#rateLimitState.windowStart);
			await new Promise((resolve) => setTimeout(resolve, waitTime));
			this.#rateLimitState.requestCount = 0;
			this.#rateLimitState.windowStart = Date.now();
			return;
		}

		this.#rateLimitState.requestCount++;
	}

	async fetchGql<T>(graphqlQuery: string, variables: Record<string, unknown>): Promise<T> {
		await this.#checkRateLimit();
		let attempts = 0;
		while (attempts < GitLabApiClient.MAX_ATTEMPTS) {
			try {
				return await this.#fetchGql(graphqlQuery, variables);
			} catch (error) {
				this.#logger.error(`Failed to fetch GQL: ${error instanceof Error ? error.message : String(error)}`);
				this.#logger.error("Retrying...");
				attempts++;
			}
		}

		throw new Error("Failed to fetch GQL after 3 attempts");
	}

	#fetchGql<T>(graphqlQuery: string, variables: Record<string, unknown>): Promise<T> {
		return this.#gqlClient.request(graphqlQuery, variables);
	}

	async fetchRest<T>(url: string): Promise<T> {
		await this.#checkRateLimit();
		let attempts = 0;
		while (attempts < GitLabApiClient.MAX_ATTEMPTS) {
			try {
				return await this.#fetchRest(url);
			} catch (error) {
				this.#logger.error(`Failed to fetch REST API: ${error instanceof Error ? error.message : String(error)}`);
				this.#logger.error("Retrying...");
				attempts++;
			}
		}

		throw new Error("Failed to fetch REST API after 3 attempts");
	}

	async #fetchRest<T>(url: string): Promise<T> {
		const response = await fetch(url, {
			headers: {
				"PRIVATE-TOKEN": this.#token,
			},
		});

		if (!response.ok) {
			throw new Error(`Failed to fetch REST API: ${response.statusText}`);
		}

		return response.json() as Promise<T>;
	}
}
