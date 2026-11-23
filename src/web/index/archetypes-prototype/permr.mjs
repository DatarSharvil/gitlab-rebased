// Scratch: per-merge-request population, compare Pioneer/Refactorer signals.
const KEYS = ['guardian', 'mentor', 'engine', 'pioneer', 'refactorer', 'artisan'];
const seeded = (seed) => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const TEAM = {
  authored: [90, 0.8], reviewRatio: [1, 0.8], activeDays: [170, 0.35], peoplePerMR: [0.3, 0.5],
  mrLines: [50, 1.4], addDel: [2.5, 0.5], mrAddDelSpread: 1.3,
};
const population = (p, size, seed) => {
  const random = seeded(seed);
  const normal = () => Math.sqrt(-2 * Math.log(random() || 1e-9)) * Math.cos(2 * Math.PI * random());
  const ln = ([median, spread]) => median * Math.exp(spread * normal());
  return Array.from({ length: size }, () => {
    const authored = Math.max(1, Math.round(ln(p.authored)));
    const reviewed = Math.round(authored * ln(p.reviewRatio));
    const merged = Math.round(authored * 0.85);
    const activeDays = Math.min(365, Math.max(1, Math.round(ln([p.activeDays[0] * (authored / p.authored[0]) ** 0.3, p.activeDays[1]]))));
    const personLean = ln(p.addDel);
    const personSize = ln([p.mrLines[0], 0.5]);
    let added = 0, deleted = 0, shrinking = 0, growing = 0;
    for (let i = 0; i < authored; i++) {
      const lines = personSize * Math.exp(p.mrLines[1] * normal());
      const r = personLean * Math.exp(p.mrAddDelSpread * normal());
      added += (lines * r) / (1 + r); deleted += lines / (1 + r);
      if (r < 1) shrinking++;
      if (r > 3) growing++;
    }
    const collaborators = Math.round((authored + reviewed) * ln(p.peoplePerMR));
    return { authored, reviewed, merged, added: Math.round(added), deleted: Math.round(deleted), shrinking, growing, collaborators, activeDays };
  });
};
const lean = (num, den, t, s, w, sign = 1) => (sign * Math.log((num / t + w) / (den + w))) / Math.log(s);
const strongest = (sc) => KEYS.reduce((b, k) => (sc[k] > sc[b] ? k : b), 'artisan');
const base = (f) => ({
  guardian: lean(f.reviewed, f.authored, 1, 2.2, 10),
  mentor: lean(f.collaborators, f.authored + f.reviewed, 0.3, 1.65, 50),
  engine: lean(f.merged, f.activeDays, 0.45, 1.9, 20),
  artisan: lean(f.added + f.deleted, f.authored, 120, 2.2, 10, -1),
});
const C = JSON.parse(process.env.C ?? '{}');
const RULES = {
  'totals (now)': (f) => strongest({ ...base(f), pioneer: lean(f.added, f.deleted, 3, 1.8, 500), refactorer: lean(f.deleted, f.added, 0.8, 1.8, 500) }),
  'refactorer per-MR': (f) => strongest({ ...base(f), pioneer: lean(f.added, f.deleted, 3, 1.8, 500), refactorer: lean(f.shrinking, f.authored, C.rt ?? 0.25, C.rs ?? 1.6, 10) }),
  'both per-MR': (f) => strongest({ ...base(f), pioneer: lean(f.growing, f.authored, C.pt ?? 0.45, C.ps ?? 1.5, 10), refactorer: lean(f.shrinking, f.authored, C.rt ?? 0.25, C.rs ?? 1.6, 10) }),
};
const sharesOf = (rule, people) => {
  const c = Object.fromEntries(KEYS.map((k) => [k, 0]));
  for (const p of people) c[rule(p)]++;
  return KEYS.map((k) => Math.round((c[k] / people.length) * 100));
};
const fmt = (a) => a.map((v) => `${v}%`.padStart(6)).join('');
console.log(''.padEnd(34) + KEYS.map((k) => k.slice(0, 5).padStart(6)).join(''));
for (const median of [1.5, 2, 2.5, 3, 4, 5]) {
  const people = population({ ...TEAM, addDel: [median, 0.5] }, 4000, 575);
  for (const [name, rule] of Object.entries(RULES)) console.log(`add:del ${median} ${name}`.padEnd(34) + fmt(sharesOf(rule, people)));
}
const people = population(TEAM, 4000, 575);
const med = (xs) => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)];
console.log('median shrinking share', med(people.map((p) => p.shrinking / p.authored)).toFixed(2), 'growing', med(people.map((p) => p.growing / p.authored)).toFixed(2), 'total add/del', med(people.map((p) => p.added / Math.max(1, p.deleted))).toFixed(2), 'lines/MR', med(people.map((p) => (p.added + p.deleted) / p.authored)).toFixed(0));
