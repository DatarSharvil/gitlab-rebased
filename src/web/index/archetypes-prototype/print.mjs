import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('./archetypes.prototype.html', import.meta.url), 'utf8');
const block = (id) => html.match(new RegExp(`<script id="${id}">([\\s\\S]*?)</script>`))[1];
const api = new Function(`${block('rules')}\n${block('population-model')}\nreturn { KEYS, RULES, PRESETS, population, sharesOf, sweep };`)();

const pct = (s) => `${Math.round(s * 100)}%`.padStart(5);
for (const [preset, params] of Object.entries(api.PRESETS)) {
  console.log(`\n${preset}`);
  console.log(''.padEnd(34) + api.KEYS.map((k) => k.padStart(11)).join(''));
  const readers = api.population(params);
  for (const [name, rule] of Object.entries(api.RULES)) {
    const shares = api.sharesOf(rule, readers);
    console.log(name.padEnd(34) + api.KEYS.map((k) => pct(shares[k]).padStart(11)).join(''));
  }
  console.log('  sweep min–max');
  const ranges = api.sweep(params);
  for (const [name, byKey] of Object.entries(ranges)) {
    console.log(name.padEnd(34) + api.KEYS.map((k) => `${pct(byKey[k][0]).trim()}–${pct(byKey[k][1]).trim()}`.padStart(11)).join(''));
  }
}
