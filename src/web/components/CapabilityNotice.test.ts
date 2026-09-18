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

const readerFacingCopy = (): string => {
  const source = readFileSync(SOURCE, 'utf8');
  const { template, scriptSetup } = parse(source, { filename: SOURCE }).descriptor;
  const script = (scriptSetup?.content ?? '').replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '');
  const literals = script.match(/`[^`]*`|'[^']*'|"[^"]*"/g) ?? [];

  return [template?.content ?? '', ...literals].join('\n');
};

describe('CapabilityNotice', () => {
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

  it.each([
    ['the markup', ':title="detail"'],
    ['the sentence the script builds', 'CAPABILITY_LABELS[props.capability]'],
  ])('reads %s, so the guard below cannot pass by reading nothing', (_part, marker) => {
    expect(readerFacingCopy()).toContain(marker);
  });

  it.each(['instance', 'token', 'permission', 'licence', 'license'])(
    'blames no cause, so one wording stays true of all of them: %s',
    (cause) => {
      expect(readerFacingCopy().toLowerCase()).not.toContain(cause);
    },
  );
});
