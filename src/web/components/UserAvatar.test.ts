import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compileTemplate, parse } from 'vue/compiler-sfc';

const renderFunctionFor = (path: string) => {
  const source = readFileSync(path, 'utf8');
  const template = parse(source, { filename: path }).descriptor.template;
  if (!template) {
    throw new Error(`${path} has no template`);
  }
  return compileTemplate({ id: path, filename: path, source: template.content, compilerOptions: { mode: 'module' } })
    .code;
};

describe('UserAvatar', () => {
  // A parent passes layout classes (`flex-shrink-0`) that only reach the avatar through Vue's
  // single-root fallthrough. `v-if`/`v-else` keeps one element root; a second root makes it a
  // fragment, and the class is dropped with no error.
  it('renders one element root, so a parent class reaches the avatar', () => {
    expect(renderFunctionFor('src/web/components/UserAvatar.vue')).not.toMatch(/Fragment/);
  });

  it('would notice a fragment root', () => {
    const { code } = compileTemplate({
      id: 'two-roots',
      filename: 'two-roots.vue',
      source: '<img v-if="a" /><div v-else>b</div><span />',
      compilerOptions: { mode: 'module' },
    });

    expect(code).toMatch(/Fragment/);
  });
});
