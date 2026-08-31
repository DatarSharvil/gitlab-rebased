import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compileTemplate, parse } from 'vue/compiler-sfc';
import { CAPABILITY_LABELS, instanceCapabilitiesSchema } from '../shared/capabilities';

const SOURCE = 'src/components/CapabilityNotice.vue';

const renderFunctionFor = (path: string) => {
  const source = readFileSync(path, 'utf8');
  const template = parse(source, { filename: path }).descriptor.template;
  if (!template) {
    throw new Error(`${path} has no template`);
  }
  return compileTemplate({ id: path, filename: path, source: template.content, compilerOptions: { mode: 'module' } })
    .code;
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
    expect(Object.keys(CAPABILITY_LABELS).sort()).toEqual(Object.keys(instanceCapabilitiesSchema.shape).sort());
  });
});
