import { describe, expect, it } from 'vitest';
import { everythingIn, type Part, type SourceFile } from './tree';

/** The `pages/` each Astro config is handed, whose every file is published at an address named after it. */
const ROUTED: readonly Part[] = ['pages', 'routes'];

const A_PAGE = /\.astro$/;

/** A suite is never a route, whatever it quotes of one. */
const A_SUITE = /\.test\.ts$/;

/** What an endpoint answers a request with, Astro routing one under whatever verb it exports. */
const ANSWERS_A_METHOD =
  /\bexport\s+(?:(?:async\s+)?function\s+|const\s+|\{\s*)?(?:ALL|DELETE|GET|HEAD|OPTIONS|PATCH|POST|PUT)\b/;

const notARoute = ({ name, source }: Pick<SourceFile, 'name' | 'source'>): boolean =>
  !A_PAGE.test(name) && (A_SUITE.test(name) || !ANSWERS_A_METHOD.test(source));

/** Not `sourcesOf`, which strips the suites, and not `filesOf`, which sees only what compiles. */
const routed = (): readonly SourceFile[] => ROUTED.flatMap((part) => everythingIn(part));

describe('a directory a build routes', () => {
  it('holds routes, and nothing else published at an address that answers nothing', () => {
    expect(routed().length).toBeGreaterThan(5);
    expect(
      routed().filter(notARoute).map(({ name }) => name), // biome-ignore format: one step a line
      'every file here is published at an address named after it, so only a page or a module answering a method belongs in one: what a route reads, and the suite testing it, go in that route’s own directory.',
    ).toEqual([]);
  });

  it.each([
    ['a page', 'src/web/pages/index.astro', '', false],
    ['an endpoint', 'src/service/pages/up.ts', 'export const GET: APIRoute = () => upFor(theStore);', false],
    ['one answering another method', 'src/service/pages/publish.ts', 'export const POST: APIRoute = async () => {};', false], // biome-ignore format: one case a line
    ['one written as a function', 'src/service/pages/up.ts', 'export async function GET() {}', false],
    ['one re-exported', 'src/service/pages/up.ts', "export { GET } from '../up/probing';", false],
    ['a module a route reads', 'src/service/pages/probing.ts', 'export const upFor = () => {};', true],
    ['a suite, whatever it quotes', 'src/service/pages/up.test.ts', "expect(source).toContain('export const GET');", true], // biome-ignore format: one case a line
    ['a document, which Astro renders as a page of its own', 'src/service/pages/README.md', '# The probe', true],
  ])('reads %s as no route: %s', (_case, name, source, expected) => {
    expect(notARoute({ name, source })).toBe(expected);
  });
});
