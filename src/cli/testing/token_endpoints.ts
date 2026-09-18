import { ApiRequestError } from '../run/request_failure';

/* Measured off the two routes that describe a token: `token.ts` reads which of them answered and,
 * where neither did, the status it declined with. A double inventing either proves nothing. */

export const NOT_A_PERSONAL_ACCESS_TOKEN = new ApiRequestError(
  '400 Bad Request — This endpoint requires token type to be a personal access token',
  { status: 400 },
);

export const MAY_NOT_READ_ITSELF = new ApiRequestError(
  '403 Forbidden — insufficient_granular_scope [insufficient_granular_scope]',
  { status: 403 },
);

export const NOT_AN_OAUTH_TOKEN = new ApiRequestError('401 Unauthorized — invalid_token [invalid_token]', {
  status: 401,
});

/** Doorkeeper's fields, of which the owner is the one read. */
export const OAUTH_TOKEN_INFO = { resource_owner_id: 1, scopes: ['read_api'], expires_in_seconds: 7200 };

export type Answer = () => Promise<unknown>;

export const describing =
  (token: unknown): Answer =>
  () =>
    Promise.resolve(token);

export const refusing =
  (error: unknown): Answer =>
  () =>
    Promise.reject(error);
