// Ported from the handoff 2026-11-20: each archetype's colours on the card (05-spec/archetype-map.json).
import type { ArchetypeKey } from '../../archetype';

export interface ArchetypeLook {
  key: ArchetypeKey;
  role: string;
  roman: string;
  desc: string;
  accent: string;
  /** The art window's chips: the "rebased" tag and the tanuki. */
  chip: { text: string; background: string };
  /** The foil frame's ramp, sampled along its diagonal. */
  foil: readonly string[];
  /** What the name's brushed metal is mixed toward. */
  metal: string;
}

const LIGHT_CHIP = { text: '#0c0b12', background: 'rgba(255,255,255,.62)' } as const;

export const LOOKS: readonly ArchetypeLook[] = [
  {
    key: 'guardian',
    role: 'Guardian',
    roman: 'I',
    desc: 'You review more than you write. Quality is your middle name.',
    accent: '#9fb6d6',
    chip: LIGHT_CHIP,
    foil: ['#e8eefb', '#9fb4ff', '#ffc8f0', '#c9e6ff', '#f3f6ff', '#9fb4ff'],
    metal: '#bcd0ff',
  },
  {
    key: 'mentor',
    role: 'Mentor',
    roman: 'II',
    desc: 'You build alongside more people than most. A true team player.',
    accent: '#ff7fc0',
    chip: LIGHT_CHIP,
    foil: ['#ffd9a0', '#ff7fc0', '#9a6dff', '#ffb07a', '#ff7fc0', '#ffe0c0'],
    metal: '#ffb0c8',
  },
  {
    key: 'engine',
    role: 'Engine',
    roman: 'III',
    desc: 'Unstoppable productivity. Code flows through your veins.',
    accent: '#ff6a3a',
    chip: LIGHT_CHIP,
    foil: ['#fff0b0', '#ffb04a', '#ff5a1f', '#ffd36a', '#ff8a2a', '#fff0b0'],
    metal: '#ffc08a',
  },
  {
    key: 'pioneer',
    role: 'Pioneer',
    roman: 'IV',
    desc: 'You add more than you remove. Creating new worlds.',
    accent: '#a98cff',
    chip: LIGHT_CHIP,
    foil: ['#b6f7d2', '#d4defe', '#b5a8ff', '#fbc0ee', '#fff0b8', '#c2f7e0'],
    metal: '#d6c8ff',
  },
  {
    key: 'refactorer',
    role: 'Refactorer',
    roman: 'V',
    desc: 'Less is more. You make code better by making it smaller.',
    accent: '#bfe8ff',
    chip: { text: '#f4f1f8', background: 'rgba(21,20,27,.72)' },
    foil: ['#8ff5cc', '#b8c6ff', '#a98cff', '#ffa8e6', '#ffe3f2', '#8ff5cc'],
    metal: '#c9d4ff',
  },
  {
    key: 'artisan',
    role: 'Artisan',
    roman: 'VI',
    desc: 'Small, careful changes. Every line has purpose.',
    accent: '#c79bff',
    chip: LIGHT_CHIP,
    foil: ['#c8b8ff', '#8d62ff', '#ff9ad0', '#e0d4ff', '#7a52ff', '#c8b8ff'],
    metal: '#d2bcff',
  },
];

export const lookOf = (key: ArchetypeKey): ArchetypeLook =>
  LOOKS.find((look) => look.key === key) ?? (LOOKS[0] as ArchetypeLook);

/** The ground a card stands on when its year reads as no archetype: the dark code field, its foil, no emblem. */
export const NO_ARCHETYPE = 'refactorer' satisfies ArchetypeKey;
