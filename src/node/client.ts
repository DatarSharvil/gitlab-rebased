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

    // More conservative rate limit to avoid hitting GitLab's actual limits
    // Reduced from 1500 to 800 to account for concurrent requests and other API usage
    static readonly RATE_LIMIT = 800;
    static readonly RATE_LIMIT_WINDOW_MS = 60 * 1000;

    static readonly MAX_ATTEMPTS = 5; // Increased from 3 to 5
    static readonly BASE_DELAY_MS = 1000; // Base delay for exponential backoff
    static readonly MAX_DELAY_MS = 30000; // Maximum delay (30 seconds)

    constructor(token: string, instanceUrl: string, logger: Logger) {
        this.#token = token;
        this.#instanceUrl = instanceUrl;
        this.#logger = logger;
        this.#gqlClient = new GraphQLClient(`${this.#instanceUrl}/api/graphql`, {
            headers: {
                "PRIVATE-TOKEN": this.#token,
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
            this.#logger.info(
                `Rate limit reached (${this.#rateLimitState.requestCount}/${GitLabApiClient.RATE_LIMIT}). Waiting for ${GitLabApiClient.RATE_LIMIT_WINDOW_MS}ms before retrying.`,
            );
            const waitTime = GitLabApiClient.RATE_LIMIT_WINDOW_MS - (now - this.#rateLimitState.windowStart);
            await new Promise((resolve) => setTimeout(resolve, waitTime));
            this.#rateLimitState.requestCount = 0;
            this.#rateLimitState.windowStart = Date.now();
            return;
        }

        this.#rateLimitState.requestCount++;
    }

    // Add jitter to prevent thundering herd problem
    #addJitter(delay: number): number {
        return delay + Math.random() * 1000;
    }

    // Calculate exponential backoff delay with jitter
    #calculateBackoffDelay(attempt: number, isRateLimit: boolean = false): number {
        const baseDelay = isRateLimit ? GitLabApiClient.BASE_DELAY_MS * 5 : GitLabApiClient.BASE_DELAY_MS;
        const exponentialDelay = Math.min(baseDelay * 2 ** attempt, GitLabApiClient.MAX_DELAY_MS);
        return this.#addJitter(exponentialDelay);
    }

    // Check if error is likely a rate limit error
    #isRateLimitError(error: unknown): boolean {
        if (error instanceof Error) {
            const message = error.message.toLowerCase();
            return (
                message.includes("too many requests") ||
                message.includes("rate limit") ||
                message.includes("429") ||
                message.includes("quota exceeded")
            );
        }
        return false;
    }

    static readonly RETRYABLE_MESSAGES = [
        "timeout",
        "connection",
        "network",
        "terminated",
        "abort",
        "502",
        "503",
        "504",
    ];

    // Check if error is likely a server error that should be retried
    #isRetryableError(error: unknown): boolean {
        if (error instanceof Error) {
            const message = error.message.toLowerCase();
            const messageMatch = GitLabApiClient.RETRYABLE_MESSAGES.some((term) => message.includes(term));
            return messageMatch || this.#isRateLimitError(error);
        }
        return false;
    }

    async fetchGql<T>(graphqlQuery: string, variables: Record<string, unknown>): Promise<T> {
        await this.#checkRateLimit();
        let attempts = 0;
        while (attempts < GitLabApiClient.MAX_ATTEMPTS) {
            try {
                return await this.#fetchGql(graphqlQuery, variables);
            } catch (error) {
                attempts++;
                const isRateLimit = this.#isRateLimitError(error);
                const isRetryable = this.#isRetryableError(error);

                this.#logger.error(
                    `Failed to fetch GQL (attempt ${attempts}/${GitLabApiClient.MAX_ATTEMPTS}): ${error instanceof Error ? error.message : String(error)}`,
                );

                if (attempts >= GitLabApiClient.MAX_ATTEMPTS) {
                    break;
                }

                // Don't retry if it's not a retryable error
                if (!isRetryable) {
                    this.#logger.error("Error is not retryable, skipping remaining attempts");
                    break;
                }

                const delay = this.#calculateBackoffDelay(attempts - 1, isRateLimit);
                this.#logger.info(`Retrying after ${Math.round(delay)}ms...`);
                await new Promise((resolve) => setTimeout(resolve, delay));
            }
        }

        throw new Error(`Failed to fetch GQL after ${attempts} attempts`);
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
                attempts++;
                const isRateLimit = this.#isRateLimitError(error);
                const isRetryable = this.#isRetryableError(error);

                this.#logger.error(
                    `Failed to fetch REST API (attempt ${attempts}/${GitLabApiClient.MAX_ATTEMPTS}): ${error instanceof Error ? error.message : String(error)}`,
                );

                if (attempts >= GitLabApiClient.MAX_ATTEMPTS) {
                    break;
                }

                // Don't retry if it's not a retryable error
                if (!isRetryable) {
                    this.#logger.error("Error is not retryable, skipping remaining attempts");
                    break;
                }

                const delay = this.#calculateBackoffDelay(attempts - 1, isRateLimit);
                this.#logger.info(`Retrying after ${Math.round(delay)}ms...`);
                await new Promise((resolve) => setTimeout(resolve, delay));
            }
        }

        throw new Error(`Failed to fetch REST API after ${attempts} attempts`);
    }

    async #fetchRest<T>(url: string): Promise<T> {
        const response = await fetch(url, {
            headers: {
                "PRIVATE-TOKEN": this.#token,
            },
        });

        if (!response.ok) {
            throw new Error(`Failed to fetch REST API: ${response.status} ${response.statusText}`);
        }

        return response.json() as Promise<T>;
    }
}
