import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'vue/compiler-sfc';

const SOURCE = 'src/web/components/graphs/IssueEpicSpline.vue';
const CHART_TAG = 'VChart';

// `vue/compiler-sfc` re-exports the AST node kinds as types only, so the nodes are told apart by
// shape rather than by an enum that is not there at runtime.
interface Prop {
  name: string;
  exp?: unknown;
  value?: { content: string };
}
interface Element {
  tag: string;
  props: Prop[];
  children: Element[];
}

const isElement = (node: unknown): node is Element => typeof (node as Element)?.tag === 'string';
const isDirective = (prop: Prop): boolean => 'exp' in prop;

const templateElements = (): Element[] => {
  const template = parse(readFileSync(SOURCE, 'utf8'), { filename: SOURCE }).descriptor.template;
  if (!template?.ast) {
    throw new Error(`${SOURCE} has no template`);
  }

  const found: Element[] = [];
  const walk = (node: unknown) => {
    if (!isElement(node)) {
      return;
    }
    found.push(node);
    node.children.forEach(walk);
  };
  (template.ast.children as unknown[]).forEach(walk);
  return found;
};

const directiveNames = (node: Element): string[] => node.props.filter(isDirective).map((prop) => prop.name);

const attributeIs = (node: Element, name: string, content: string): boolean =>
  node.props.some((prop) => !isDirective(prop) && prop.name === name && prop.value?.content === content);

const descendants = (node: Element): Element[] => node.children.flatMap((child) => [child, ...descendants(child)]);

/**
 * A `client:only` island runs in no job here — `astro:build` executes none of them and vitest has
 * no DOM — so a template branch has no runtime oracle and its shape is what is left to check.
 * This exists because the first version of the notice was a `v-else-if` on the chart's own chain,
 * which took the chart with it and withheld the authored series the run did collect.
 */
describe('IssueEpicSpline', () => {
  const assignedEpicsNotice = (): Element => {
    const found = templateElements().filter((node) => attributeIs(node, 'capability', 'assignedEpics'));
    // An absence check passes on an extraction that found nothing, so pin what it found first.
    expect(found, 'the assigned-epics notice is not in the template at all').toHaveLength(1);
    return found[0];
  };

  it('gives the assigned-epics notice its own condition', () => {
    expect(directiveNames(assignedEpicsNotice())).toContain('if');
  });

  // `v-else-if` and `v-else` can only attach to the preceding chain, and the chain preceding this
  // notice is the one that draws the chart.
  it('keeps the notice out of the chain the chart is drawn on', () => {
    expect(directiveNames(assignedEpicsNotice())).not.toContain('else-if');
    expect(directiveNames(assignedEpicsNotice())).not.toContain('else');
  });

  it('draws the chart outside the notice, so withholding one series withholds no other', () => {
    const charts = templateElements().filter((node) => node.tag === CHART_TAG);

    expect(charts.length).toBeGreaterThan(0);
    expect(descendants(assignedEpicsNotice()).filter((node) => node.tag === CHART_TAG)).toEqual([]);
  });
});
