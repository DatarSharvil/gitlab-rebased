import { z } from 'zod';

/** `Issuable::TITLE_LENGTH_MAX`, and GitLab's limit on a name, a username, a bio and a route. */
export const A_FIELD = 255;

/** `UserDetail`'s limit on a job title. */
export const A_JOB_TITLE = 200;

/** `UserDetail::DEFAULT_FIELD_LENGTH`, which an organization is held to. */
export const AN_ORGANIZATION = 500;

/** GitLab bounds neither a label's title nor a milestone's, and git no path: Linux's `PATH_MAX`. */
export const UNBOUNDED_TEXT = 4096;

/** GitLab bounds a route at `A_FIELD`, and an instance's own address not at all. */
export const AN_ADDRESS = 2048;

export const A_LIST = 1850;

/** GitLab counts characters where a string's length counts UTF-16 units, two to an emoji. */
export const text = (limit: number) =>
  z.string().refine((value) => value.length <= limit || [...value].length <= limit);

export const listOf = <Item extends z.ZodType>(item: Item) => z.array(item).max(A_LIST);

export const count = z.number().int().nonnegative();
