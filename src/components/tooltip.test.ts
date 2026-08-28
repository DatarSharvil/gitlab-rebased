import { describe, expect, it } from 'vitest';
import { averageCycleTimeTooltip, cycleTimeTooltip, html } from './tooltip';

const injection = '<img src=x onerror=alert(1)>';

describe('html', () => {
  it('escapes interpolated values and leaves the literals as markup', () => {
    expect(html`<b>${'<i>'}</b>`).toBe('<b>&lt;i&gt;</b>');
  });

  it('escapes each value once', () => {
    expect(html`${'a & b'}`).toBe('a &amp; b');
  });

  it('escapes the quotes that would break out of an attribute', () => {
    expect(html`<div title="${'" onmouseover="alert(1)'}"></div>`).toBe(
      '<div title="&quot; onmouseover=&quot;alert(1)"></div>',
    );
  });

  it('returns a literal-only template unchanged', () => {
    expect(html`<br />`).toBe('<br />');
  });

  it('rejects a value with no meaningful string form', () => {
    const optionalField = undefined as string | undefined;

    // @ts-expect-error An optional field is the likely misuse, and it must not reach a tooltip as
    // the text "undefined". Widening the tag's values back to `unknown[]` makes this suppression
    // unused, which fails compile:vue.
    expect(html`${optionalField}`).toBe('undefined');
  });
});

describe('cycleTimeTooltip', () => {
  const build = (title: string) => cycleTimeTooltip({ title, cycleTime: 1.25, timeUnit: 'days', isDark: false });

  it('escapes a third-party title rather than emitting it as markup', () => {
    const markup = build(injection);

    expect(markup).not.toContain('<img');
    expect(markup).toContain('&lt;img src=x onerror=alert(1)&gt;');
  });

  it('escapes rather than strips, so a title keeps every character it was given', () => {
    expect(build('a < b')).toContain('a &lt; b');
  });

  it('still emits its own markup', () => {
    expect(build('Fix the parser')).toContain('<div class="px-3 py-2 bg-white rounded shadow-lg">');
    expect(build('Fix the parser')).toContain('Fix the parser<br />Cycle Time: 1.3 days');
  });
});

describe('averageCycleTimeTooltip', () => {
  it('renders the average and the dark theme classes', () => {
    const markup = averageCycleTimeTooltip({ average: 3.5, timeUnit: 'hours', isDark: true });

    expect(markup).toContain('7-day Average: 3.5 hours');
    expect(markup).toContain('bg-neutral-800');
  });
});
