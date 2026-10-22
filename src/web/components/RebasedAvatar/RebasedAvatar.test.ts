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

describe('RebasedAvatar', () => {
  it('renders one element root, so a parent class reaches the avatar', () => {
    expect(renderFunctionFor('src/web/components/RebasedAvatar/RebasedAvatar.vue')).not.toMatch(/Fragment/);
  });
});
