import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compileTemplate, parse } from 'vue/compiler-sfc';
import { CAPABILITY_LABELS, runCapabilitiesSchema } from '~/shared/capabilities';

const SOURCE = 'src/web/components/CapabilityNotice.vue';

const renderFunctionFor = (path: string) => {
  const source = readFileSync(path, 'utf8');
  const template = parse(source, { filename: path }).descriptor.template;
  if (!template) {
    throw new Error(`${path} has no template`);
  }
  return compileTemplate({ id: path, filename: path, source: template.content, compilerOptions: { mode: 'module' } })
    .code;
};

/**
 * Everything the reader can end up looking at: the markup, and every string the script builds it
 * from. Taking all of them rather than the one the sentence lives in is deliberate — a pattern
 * anchored to `detail` reads nothing the day that declaration is renamed or reformatted, and a
 * guard that reads nothing passes.
 */
const readerFacingCopy = (): string => {
  const source = readFileSync(SOURCE, 'utf8');
  const { template, scriptSetup } = parse(source, { filename: SOURCE }).descriptor;
  // Comments first: the props carry `block` and `inverse` in backticks, and a pattern reaching
  // for the first backtick pair in the file finds those instead of the sentence.
  const script = (scriptSetup?.content ?? '').replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '');
  const literals = script.match(/`[^`]*`|'[^']*'|"[^"]*"/g) ?? [];

  return [template?.content ?? '', ...literals].join('\n');
};

describe('CapabilityNotice', () => {
  // It stands in for a figure inside a `flex justify-between` row, so the row's layout depends on
  // it being one element. A `v-if`/`v-else` pair keeps one root; a third node makes it a fragment
  // and the position silently collapses. No checker in this toolchain looks at root arity.
  it('renders one element root, so it sits where the figure sat', () => {
    expect(renderFunctionFor(SOURCE)).not.toMatch(/Fragment/);
  });

  it('would notice a fragment root', () => {
    const { code } = compileTemplate({
      id: 'two-roots',
      filename: 'two-roots.vue',
      source: '<div v-if="a">x</div><span v-else>y</span><p />',
      compilerOptions: { mode: 'module' },
    });

    expect(code).toMatch(/Fragment/);
  });

  it('names every capability the record can withhold', () => {
    expect(Object.keys(CAPABILITY_LABELS).sort()).toEqual(Object.keys(runCapabilitiesSchema.shape).sort());
  });

  // The guard below is an absence check, so it passes on an empty string and the first version of
  // it did: it read a props doc comment instead of the sentence, and stayed green while the
  // sentence said "This GitLab instance does not provide …". Both halves are pinned here, because
  // one mutation is not a mutation test when the thing under test reads from two places.
  it.each([
    ['the markup', ':title="detail"'],
    ['the sentence the script builds', 'CAPABILITY_LABELS[props.capability]'],
  ])('reads %s, so the guard below cannot pass by reading nothing', (_part, marker) => {
    expect(readerFacingCopy()).toContain(marker);
  });

  // One record, several causes: the instance withholds epics, weight and blocking relationships,
  // the token withholds diff statistics, and the `repository_diff_stats_api` rollout will add a
  // third. Naming any of them is a sentence that is false for the others, which is what
  // "Not available on this instance" was for a token-shaped absence.
  it.each(['instance', 'token', 'permission', 'licence', 'license'])(
    'blames no cause, so one wording stays true of all of them: %s',
    (cause) => {
      expect(readerFacingCopy().toLowerCase()).not.toContain(cause);
    },
  );
});
