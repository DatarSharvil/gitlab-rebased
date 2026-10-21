import { describe, expect, it } from 'vitest';
import { html } from './tooltip';

describe('html', () => {
  it('escapes interpolated values and leaves the literals as markup', () => {
    expect(html`<b>${'<i>'}</b>`).toBe('<b>&lt;i&gt;</b>');
  });

  it('escapes the quotes that would break out of an attribute', () => {
    expect(html`<div title="${'" onmouseover="alert(1)'}"></div>`).toBe(
      '<div title="&quot; onmouseover=&quot;alert(1)"></div>',
    );
  });
});
