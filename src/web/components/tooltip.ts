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
