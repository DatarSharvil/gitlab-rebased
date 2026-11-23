import { readFileSync } from 'node:fs';
const html = readFileSync(new URL('./archetypes.prototype.html', import.meta.url), 'utf8');
const block = (id) => html.match(new RegExp(`<script id="${id}">([\\s\\S]*?)</script>`))[1];
const api = new Function(`${block('rules')}\n${block('population-model')}\nreturn { KEYS, RULES, PRESETS, population, sharesOf };`)();
const base = api.PRESETS['GitLab team (assumed)'];
console.log('added per removed (median)'.padEnd(28) + api.KEYS.map((k) => k.padStart(11)).join(''));
for (const median of [1.5, 2, 2.5, 3, 4, 5]) {
  const shares = api.sharesOf(api.RULES['Strongest trait, own signals'], api.population({ ...base, addDeleteMedian: median }));
  console.log(String(median).padEnd(28) + api.KEYS.map((k) => `${Math.round(shares[k] * 100)}%`.padStart(11)).join(''));
}
