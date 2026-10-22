import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compileTemplate, parse } from 'vue/compiler-sfc';

const SOURCE = 'src/web/components/CapabilityNotice/CapabilityNotice.vue';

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

  it.each(['instance', 'token', 'permission', 'licence', 'license'])(
    'blames no cause, so one wording stays true of all of them: %s',
    (cause) => {
      expect(readerFacingCopy().toLowerCase()).not.toContain(cause);
    },
  );
});
