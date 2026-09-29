import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { A_FIELD, A_LIST, listOf, text, UNBOUNDED_TEXT } from '~/shared/bounds';
import { httpUrlSchema } from '~/shared/httpUrlSchema';
import { PUBLISHED_FILES, PUBLISHED_SCHEMAS, reportFrom, setsMissingFrom } from './published_files';

const everySet = (): [string, unknown][] => PUBLISHED_FILES.map((file) => [file, { of: file }]);

describe('the report a run produced', () => {
  it('is the record sets it wrote, under the names the site reads them by', () => {
    const report = reportFrom(everySet());

    expect(report).toBeDefined();
    expect(Object.keys(report ?? {}).sort()).toEqual([...PUBLISHED_FILES].sort());
  });

  it('is nothing where the run is a set short, so no caller publishes a page of none', () => {
    expect(reportFrom(everySet().slice(1))).toBeUndefined();
  });

  it('is nothing at all for a run that wrote nothing', () => {
    expect(reportFrom([])).toBeUndefined();
  });

  it('leaves out a set the site is not built from, so nothing rides along', () => {
    const report = reportFrom([...everySet(), ['groups', { of: 'groups' }]]);

    expect(report).toBeDefined();
    expect(Object.keys(report ?? {})).not.toContain('groups');
  });

  it('takes the last of two writes under one name, a run rewriting a set having meant to', () => {
    const report = reportFrom([...everySet(), [PUBLISHED_FILES[0], { of: 'again' }]]);

    expect(report?.[PUBLISHED_FILES[0]]).toEqual({ of: 'again' });
  });
});

describe('the record sets a run still owes', () => {
  it('is nothing once it has written them all', () => {
    expect(setsMissingFrom(everySet())).toEqual([]);
  });

  it('names each one it has not, in the order the site reads them', () => {
    expect(setsMissingFrom(everySet().slice(2))).toEqual(PUBLISHED_FILES.slice(0, 2));
  });

  it('names them all for a run that wrote nothing', () => {
    expect(setsMissingFrom([])).toEqual(PUBLISHED_FILES);
  });
});

const leavesOf = (schema: z.ZodType, at: string): [string, z.ZodString | z.ZodArray][] => {
  if (schema instanceof z.ZodString) return [[at, schema]];
  if (schema instanceof z.ZodArray) return [[at, schema], ...leavesOf(schema.element as z.ZodType, `${at}[]`)];
  if (schema instanceof z.ZodObject) {
    return Object.entries(schema.shape as Record<string, z.ZodType>).flatMap(([key, field]) =>
      leavesOf(field, `${at}.${key}`),
    );
  }
  if (schema instanceof z.ZodNullable || schema instanceof z.ZodOptional) {
    return leavesOf(schema.unwrap() as z.ZodType, at);
  }
  if (schema instanceof z.ZodPipe) return leavesOf(schema.in as z.ZodType, at);
  if (schema instanceof z.ZodUnion) return schema.options.flatMap((option) => leavesOf(option as z.ZodType, at));
  return [];
};

/** `maxItems` through zod's public JSON Schema export, and no bound at all wherever it names none. */
const longestAllowed = (list: z.ZodArray): number => {
  const { maxItems } = z.toJSONSchema(list, { io: 'input', unrepresentable: 'any' });

  return typeof maxItems === 'number' ? maxItems : Number.POSITIVE_INFINITY;
};

const unbounded = ([, leaf]: [string, z.ZodString | z.ZodArray]): boolean =>
  leaf instanceof z.ZodString ? leaf.safeParse('x'.repeat(UNBOUNDED_TEXT + 1)).success : longestAllowed(leaf) > A_LIST;

describe('the schemas a report is published against', () => {
  it('bound every string and every list they read, so no page renders more than GitLab could have produced', () => {
    const leaves = Object.entries(PUBLISHED_SCHEMAS).flatMap(([file, schema]) => leavesOf(schema, file));

    expect(leaves.length).toBeGreaterThan(100);
    expect(leaves.filter(unbounded).map(([at]) => at)).toEqual([]);
  });

  it.each([
    ['a list with no bound', true, z.array(z.string())],
    ['a list bounded past the one a report is held to', true, z.array(z.string()).max(A_LIST + 1)],
    ['a list bounded by listOf', false, listOf(z.string())],
    ['a list bounded tighter than that', false, z.array(z.string()).max(10)],
    ['a list of links, whose items are transformed', false, listOf(httpUrlSchema)],
    ['a string with no bound', true, z.string()],
    ['a string bounded by text', false, text(A_FIELD)],
  ])('reads %s as unbounded: %s', (_case, expected, leaf) => {
    expect(unbounded(['a leaf', leaf])).toBe(expected);
  });
});
