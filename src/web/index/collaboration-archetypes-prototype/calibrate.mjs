// PROTOTYPE, throwaway. Searches the collaboration constants, then prints shares and the route figures.
// node calibrate.mjs                       search from the constants in the HTML
// FIXED=1 node calibrate.mjs              print the HTML's constants without searching
// FIXED='{"guardian":[...],...}' node ... print given constants
// FAR=1 node calibrate.mjs               search on guesses twice as far off
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('./collaboration-archetypes.prototype.html', import.meta.url), 'utf8');
const block = (id) => html.match(new RegExp(`<script id="${id}">([\\s\\S]*?)</script>`))[1];
const api = new Function(`${block('model')}\n${block('populations')}\nreturn {
  KEYS, COLLABORATION_SIGNALS, COLLABORATION_CONSTANTS, ROUTE_RULES, collaborationArchetype, codeArchetype,
  collaborationYears, codeYears, familyOf, sharesOf, TYPICAL_COLLABORATION, COLLABORATION_OFF_BY, COLLABORATION_FAR_OFF, TYPICAL_CODE,
  collaborationsOf, contributionsOf };`)();
const { KEYS } = api;

const FAMILY = api.familyOf(api.TYPICAL_COLLABORATION, process.env.FAR ? api.COLLABORATION_FAR_OFF : api.COLLABORATION_OFF_BY);
const POPS = FAMILY.map(({ population }, i) => api.collaborationYears(population, 2000, 1051 + i));
const RATIOS = POPS.map((years) => years.map((year) => KEYS.map((key) => {
  const { numerator, denominator } = api.COLLABORATION_SIGNALS[key];
  return [numerator(year), denominator(year)];
})));

const pickWith = (constants) => {
  const c = KEYS.map((key) => constants[key]);
  const logs = c.map(([, spread]) => Math.log(spread));
  return (ratios) => {
    let best = 5, most = -Infinity;
    for (let k = 0; k < 6; k += 1) {
      const [num, den] = ratios[k];
      const [typical, , pseudo] = c[k];
      const lean = Math.log((num / typical + pseudo) / (den + pseudo)) / logs[k];
      if (lean > most || (lean === most && k === 5)) [best, most] = [k, lean];
    }
    return best;
  };
};

const sharesFor = (constants) => {
  const pick = pickWith(constants);
  return RATIOS.map((pop) => {
    const n = [0, 0, 0, 0, 0, 0];
    for (const ratios of pop) n[pick(ratios)] += 1;
    return n.map((v) => v / pop.length);
  });
};

const cost = (constants) => {
  let total = 0, worst = 0;
  sharesFor(constants).forEach((shares, i) => {
    const [floor, ceiling] = i === 0 ? [0.08, 0.3] : [0.02, 0.35];
    for (const s of shares) {
      const out = Math.max(0, s - ceiling) + Math.max(0, floor - s);
      total += out * 100 + Math.abs(s - 1 / 6) * (i === 0 ? 3 : 1);
      worst = Math.max(worst, out);
    }
  });
  return { total, worst };
};

const fixed = process.env.FIXED;
let constants = fixed && fixed !== '1' ? JSON.parse(fixed) : structuredClone(api.COLLABORATION_CONSTANTS);
let best = cost(constants);
const steps = [1.15, 1 / 1.15, 1.05, 1 / 1.05, 1.02, 1 / 1.02];
for (let round = 0; round < (fixed ? 0 : 16); round += 1) {
  for (const key of KEYS) for (const i of [0, 1, 2]) for (const f of steps) {
    const trial = { ...constants, [key]: constants[key].map((v, j) => (j === i ? +(v * f).toPrecision(3) : v)) };
    if (trial[key][1] <= 1.05) continue;
    const got = cost(trial);
    if (got.total < best.total) [constants, best] = [trial, got];
  }
  console.error('round', round, best.total.toFixed(3), 'worst', best.worst.toFixed(3));
}

const pct = (s) => `${Math.round(s * 100)}%`.padStart(7);
const header = (first) => console.log(first.padEnd(30) + KEYS.map((k) => k.slice(0, 6).padStart(7)).join(''));
const row = (name, shares) => console.log(name.padEnd(30) + KEYS.map((k, i) => pct(Array.isArray(shares) ? shares[i] : shares[k])).join(''));

console.log(JSON.stringify(constants));
console.log('\nCollaboration route, collaboration years (typical 8–30%, one guess off 2–35%)');
header('population');
sharesFor(constants).forEach((shares, i) => row(FAMILY[i].name, shares));
const typical = POPS[0];
const designers = typical.filter((y) => y.designer);
const others = typical.filter((y) => !y.designer);
const collab = (y) => api.collaborationArchetype(y, constants).key;
row('  of them designers', api.sharesOf(collab, designers));
row('  of them not designers', api.sharesOf(collab, others));
const thin = typical.filter((y) => api.contributionsOf(y) < 15);
row(`  thin years (<15, ${pct(thin.length / typical.length).trim()})`, api.sharesOf(collab, thin));
const flat = (y) => api.collaborationArchetype(y, constants, { flat: true }).key;
console.log('\nThe same, with a year that leans nowhere read as the Artisan');
header('population');
FAMILY.forEach(({ name }, i) => row(name, api.sharesOf(flat, POPS[i])));
row(`  thin years (<15)`, api.sharesOf(flat, thin));

const code = api.codeYears(api.TYPICAL_CODE, 4000, 575);
console.log('\nStress: each guess twice as far off (not a target)');
header('population');
for (const [i, { name, population }] of api.familyOf(api.TYPICAL_COLLABORATION, api.COLLABORATION_FAR_OFF).entries()) {
  if (i === 0) continue;
  row(name, api.sharesOf(collab, api.collaborationYears(population, 2000, 2051 + i)));
}

console.log('\nCode years (readerPopulation typical team)');
header('read as');
row('code route, all six', api.sharesOf((y) => api.codeArchetype(y).key, code));
row('code route, lines withheld', api.sharesOf((y) => api.codeArchetype({ ...y, lines: null }).key, code));
row('collaboration route', api.sharesOf(collab, code));

console.log('\nRoute rules over code years: share sent to the collaboration route, and what they were on code');
header('rule');
const settings = [
  ['Any public merge', {}],
  ...[10, 20, 40].map((perMerge) => ['Collaborations per merge', { perMerge }]),
  ...[0.1, 0.2, 0.3].map((codeShare) => ['Code share of contributions', { codeShare }]),
];
for (const commentsPerMR of [1.5, 2.5, 4]) {
  const years = commentsPerMR === 2.5 ? code : api.codeYears({ ...api.TYPICAL_CODE, commentsPerMR }, 4000, 575);
  console.log(`  comments per merge request opened or reviewed: ${commentsPerMR}`);
  for (const [name, setting] of settings) {
    const moved = years.filter((y) => api.ROUTE_RULES[name](y, setting) === 'collaboration');
    const label = `${name.split(' ').slice(0, 2).join(' ')} ${Object.values(setting).join('') || ''}`.trim();
    if (moved.length === 0) { console.log(`${label.padEnd(30)} moves 0%`); continue; }
    const was = api.sharesOf((y) => api.codeArchetype(y).key, moved);
    console.log(`${label.padEnd(30)} moves ${pct(moved.length / years.length).trim()}; of them, code archetype:`);
    row('', was);
    row('  on collaboration they read', api.sharesOf(collab, moved));
  }
}
const ratios = code.map((y) => api.collaborationsOf(y) / y.merged).sort((a, b) => a - b);
console.log('\ncollaborations per merge in code years: p10', ratios[400].toFixed(1), 'median', ratios[2000].toFixed(1), 'p90', ratios[3600].toFixed(1));
