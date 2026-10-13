const htmlEscapes: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

const escapeHtml = (value: string): string => value.replace(/[&<>"']/g, (char) => htmlEscapes[char]);

export const html = (strings: TemplateStringsArray, ...values: (string | number)[]): string =>
  strings.reduce((markup, literal, index) => markup + escapeHtml(String(values[index - 1])) + literal);

export const cycleTimeTooltip = ({
  title,
  cycleTime,
  timeUnit,
}: {
  title: string;
  cycleTime: number;
  timeUnit: string;
}): string => html`
    <div class="gl-px-4 gl-py-3 gl-bg-overlap gl-rounded-base gl-shadow-lg">
      <div class="gl-text-base gl-leading-20 gl-text-subtle">
        ${title}<br />Cycle Time: ${cycleTime.toFixed(1)} ${timeUnit} <br /><span class="gl-text-sm gl-leading-16 gl-italic"
          >Click to see details</span
        >
      </div>
    </div>
  `;

export const averageCycleTimeTooltip = ({ average, timeUnit }: { average: number; timeUnit: string }): string => html`
    <div class="gl-px-4 gl-py-3 gl-bg-overlap gl-rounded-base gl-shadow-lg">
      <div class="gl-text-base gl-leading-20 gl-text-subtle">
        7-day Average: ${average.toFixed(1)} ${timeUnit}
        <br /><span class="gl-text-sm gl-leading-16 gl-italic">Click to see details</span>
      </div>
    </div>
  `;
