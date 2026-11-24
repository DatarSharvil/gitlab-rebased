import { ApiRequestError } from '../run/request_failure';

export const NOT_A_PERSONAL_ACCESS_TOKEN = new ApiRequestError(
  '400 Bad Request — This endpoint requires token type to be a personal access token',
  { status: 400 },
);

export const MAY_NOT_READ_ITSELF = new ApiRequestError(
  '403 Forbidden — insufficient_granular_scope [insufficient_granular_scope]',
  { status: 403 },
);

export type Answer = () => Promise<unknown>;

export const describing =
  (token: unknown): Answer =>
  () =>
    Promise.resolve(token);

export const refusing =
  (error: unknown): Answer =>
  () =>
    Promise.reject(error);
