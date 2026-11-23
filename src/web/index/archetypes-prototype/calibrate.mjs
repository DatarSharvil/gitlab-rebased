// Scratch: minimax calibration of archetype constants over a family of populations.
const KEYS = ['guardian', 'mentor', 'engine', 'pioneer', 'refactorer', 'artisan'];
const seeded = (seed) => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const BASE = { authored: 90, reviewRatio: 1, activeDays: 170, peoplePerMR: 0.3, mrLines: 50, addDel: 2.5 };
const RANGE = { authored: [50, 160], reviewRatio: [0.7, 1.4], activeDays: [140, 200], peoplePerMR: [0.22, 0.4], mrLines: [35, 70], addDel: [2, 3] };
const FAMILY = [
  BASE,
  ...Object.entries(RANGE).flatMap(([name, [low, high]]) => [{ ...BASE, [name]: low }, { ...BASE, [name]: high }]),
  Object.fromEntries(Object.keys(BASE).map((name) => [name, RANGE[name][0]])),
  Object.fromEntries(Object.keys(BASE).map((name) => [name, RANGE[name][1]])),
];
const population = (p, size, seed) => {
  const random = seeded(seed);
  const normal = () => Math.sqrt(-2 * Math.log(random() || 1e-9)) * Math.cos(2 * Math.PI * random());
  const ln = (median, spread) => median * Math.exp(spread * normal());
  return Array.from({ length: size }, () => {
    const authored = Math.max(1, Math.round(ln(p.authored, 0.8)));
    const reviewed = Math.round(authored * ln(p.reviewRatio, 0.8));
    const merged = Math.round(authored * 0.85);
    const activeDays = Math.min(365, Math.max(1, Math.round(ln(p.activeDays * (authored / p.authored) ** 0.3, 0.35))));
    const personLean = ln(p.addDel, 0.5);
    const personSize = ln(p.mrLines, 0.5);
    let added = 0, deleted = 0, shrinking = 0;
    for (let i = 0; i < authored; i++) {
      const lines = personSize * Math.exp(1.4 * normal());
      const r = personLean * Math.exp(1.3 * normal());
      added += (lines * r) / (1 + r); deleted += lines / (1 + r);
      if (r < 1) shrinking++;
    }
    const collaborators = Math.round((authored + reviewed) * ln(p.peoplePerMR, 0.5));
    return { authored, reviewed, merged, added, deleted, shrinking, collaborators, activeDays };
  });
};
const POPS = FAMILY.map((p, i) => population(p, 2000, 575 + i));
const lean = (num, den, [t, s, w], sign = 1) => (sign * Math.log((num / t + w) / (den + w))) / Math.log(s);
const rule = (c) => (f) => {
  const sc = {
    guardian: lean(f.reviewed, f.authored, c.guardian),
    mentor: lean(f.collaborators, f.authored + f.reviewed, c.mentor),
    engine: lean(f.merged, f.activeDays, c.engine),
    pioneer: lean(f.added, f.deleted, c.pioneer),
    refactorer: lean(f.shrinking, f.authored, c.refactorer),
    artisan: lean(f.added + f.deleted, f.authored, c.artisan, -1),
  };
  return KEYS.reduce((b, k) => (sc[k] > sc[b] ? k : b), 'artisan');
};
const sharesOf = (r, people) => {
  const n = Object.fromEntries(KEYS.map((k) => [k, 0]));
  for (const p of people) n[r(p)]++;
  return Object.fromEntries(KEYS.map((k) => [k, n[k] / people.length]));
};
const cost = (c) => {
  const r = rule(c);
  let total = 0, worst = 0;
  for (const people of POPS) {
    const s = sharesOf(r, people);
    for (const k of KEYS) {
      const out = Math.max(0, s[k] - 0.3) + Math.max(0, 0.08 - s[k]);
      total += out * 100 + Math.abs(s[k] - 1 / 6);
      worst = Math.max(worst, out);
    }
  }
  return { total, worst };
};
let c = process.env.FIXED ? JSON.parse(process.env.FIXED) : {
  guardian: [1, 2.2, 10], mentor: [0.3, 1.65, 50], engine: [0.45, 1.9, 20],
  pioneer: [3, 1.8, 500], refactorer: [0.25, 1.6, 10], artisan: [120, 2.2, 10],
};
let best = cost(c);
const steps = [1.15, 1 / 1.15, 1.05, 1 / 1.05, 1.02, 1 / 1.02];
for (let round = 0; round < (process.env.FIXED ? 0 : 14); round++) {
  for (const k of KEYS) for (const i of [0, 1, 2]) for (const f of steps) {
    const trial = { ...c, [k]: c[k].map((v, j) => (j === i ? +(v * f).toPrecision(3) : v)) };
    if (i === 1 && trial[k][1] <= 1.05) continue;
    const got = cost(trial);
    if (got.total < best.total) { c = trial; best = got; }
  }
  console.error('round', round, best.total.toFixed(3), 'worst', best.worst.toFixed(3));
}
console.log(JSON.stringify(c));
const r = rule(c);
console.log('pop'.padEnd(24) + KEYS.map((k) => k.slice(0, 5).padStart(6)).join(''));
FAMILY.forEach((p, i) => {
  const diff = Object.entries(p).filter(([n, v]) => v !== BASE[n]).map(([n, v]) => `${n}=${v}`).join(',') || 'base';
  const s = sharesOf(r, POPS[i]);
  console.log(diff.slice(0, 23).padEnd(24) + KEYS.map((k) => `${Math.round(s[k] * 100)}%`.padStart(6)).join(''));
});
