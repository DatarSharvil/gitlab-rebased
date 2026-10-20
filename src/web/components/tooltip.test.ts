import { describe, expect, it } from 'vitest';
import { averageCycleTimeTooltip, cycleTimeTooltip, html } from './tooltip';

const injection = '<img src=x onerror=alert(1)>';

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

describe('cycleTimeTooltip', () => {
  const build = (title: string) => cycleTimeTooltip({ title, cycleTime: 1.25, timeUnit: 'days' });

  it('escapes a third-party title rather than emitting it as markup', () => {
    const markup = build(injection);

    expect(markup).not.toContain('<img');
    expect(markup).toContain('&lt;img src=x onerror=alert(1)&gt;');
  });

  it('still emits its own markup', () => {
    expect(build('Fix the parser')).toContain(
      '<div class="gl-px-4 gl-py-3 gl-bg-overlap gl-rounded-base gl-shadow-lg">',
    );
    expect(build('Fix the parser')).toContain('Fix the parser<br />Cycle time: 1.3 days');
  });
});

describe('averageCycleTimeTooltip', () => {
  it('renders the average on the overlap surface, which follows gl-dark', () => {
    const markup = averageCycleTimeTooltip({ average: 3.5, timeUnit: 'hours' });

    expect(markup).toContain('7-day average: 3.5 hours');
    expect(markup).toContain('gl-bg-overlap');
  });
});
