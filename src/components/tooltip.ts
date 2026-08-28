const htmlEscapes: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

const escapeHtml = (value: string): string => value.replace(/[&<>"']/g, (char) => htmlEscapes[char]);

// ApexCharts assigns a custom tooltip's return value to innerHTML, so every interpolation is a
// markup sink. Build tooltip markup with this tag rather than a plain template literal: it escapes
// each interpolated value, which makes an added `${...}` safe by default instead of safe by review.
export const html = (strings: TemplateStringsArray, ...values: (string | number)[]): string =>
  strings.reduce((markup, literal, index) => markup + escapeHtml(String(values[index - 1])) + literal);

const shellClasses = (isDark: boolean) => ({
  background: isDark ? 'bg-neutral-800' : 'bg-white',
  text: isDark ? 'text-neutral-200' : 'text-neutral-600',
});

export const cycleTimeTooltip = ({
  title,
  cycleTime,
  timeUnit,
  isDark,
}: {
  title: string;
  cycleTime: number;
  timeUnit: string;
  isDark: boolean;
}): string => {
  const { background, text } = shellClasses(isDark);
  return html`
    <div class="px-3 py-2 ${background} rounded shadow-lg">
      <div class="text-sm ${text}">
        ${title}<br />Cycle Time: ${cycleTime.toFixed(1)} ${timeUnit} <br /><span class="text-xs italic"
          >Click to see details</span
        >
      </div>
    </div>
  `;
};

export const averageCycleTimeTooltip = ({
  average,
  timeUnit,
  isDark,
}: {
  average: number;
  timeUnit: string;
  isDark: boolean;
}): string => {
  const { background, text } = shellClasses(isDark);
  return html`
    <div class="px-3 py-2 ${background} rounded shadow-lg">
      <div class="text-sm ${text}">
        7-day Average: ${average.toFixed(1)} ${timeUnit}
        <br /><span class="text-xs italic">Click to see details</span>
      </div>
    </div>
  `;
};
