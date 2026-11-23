import type { RunState } from '../running/queue';
import { clockAt, waitingOnGitLab } from '../serving/yourYears';

export type Gathering =
  | { readonly kind: 'rest' }
  | { readonly kind: 'queued'; readonly position: number; readonly of: number }
  | { readonly kind: 'sets'; readonly done: number; readonly of: number; readonly until?: string }
  | { readonly kind: 'whole'; readonly of: number }
  | { readonly kind: 'stopped' };

export const REST: Gathering = { kind: 'rest' };

export const showsARun = (gathering: Gathering): gathering is Extract<Gathering, { of: number }> =>
  gathering.kind !== 'rest' && gathering.kind !== 'stopped';

export const gatheringOf = (run: RunState | undefined): Gathering => {
  if (run === undefined) return REST;
  if (run.state === 'queued') return { kind: 'queued', position: run.position, of: run.of };
  if (run.state === 'running') return { kind: 'sets', done: run.sets, of: run.of };
  if (run.state === 'waiting') return { kind: 'sets', done: run.sets, of: run.of, until: run.until };
  if (run.state === 'stored') return { kind: 'whole', of: run.of };
  return { kind: 'stopped' };
};

export const headlineOf = (gathering: Gathering, year: number, atRest: string): string => {
  if (gathering.kind === 'queued') return `Your ${year} is in the queue.`;
  if (gathering.kind === 'sets') return `Gathering your ${year}.`;
  if (gathering.kind === 'whole') return `Your ${year} is gathered.`;
  return atRest;
};

const twoDigits = (figure: number): string => String(figure).padStart(2, '0');

export const hudOf = (gathering: Gathering): string | undefined => {
  if (gathering.kind === 'queued') return `QUEUE ${twoDigits(gathering.position)}`;
  if (gathering.kind === 'sets') {
    return `${gathering.until === undefined ? 'RECORD SETS' : 'HELD'} ${twoDigits(gathering.done)} / ${twoDigits(gathering.of)}`;
  }
  if (gathering.kind === 'whole') return `GATHERED ${twoDigits(gathering.of)} / ${twoDigits(gathering.of)}`;
  return undefined;
};

export interface LoaderLine {
  readonly label: string;
  readonly value: string;
  readonly done: boolean;
}

export interface LoaderShown {
  readonly u: number;
  readonly word: string;
  readonly said: string;
  readonly lines: readonly LoaderLine[];
}

const SYNCING_FROM = 0.36;

const SHARE_FROM = 0.62;

const wordOf = (u: number): string => {
  if (u > SHARE_FROM) return `${Math.round(u * 100)}%`;
  return u > SYNCING_FROM ? 'Syncing' : 'Loading';
};

const setsLine = (done: number, of: number): LoaderLine => ({
  label: 'record sets',
  value: `${done} of ${of}`,
  done: done === of,
});

export const loaderMark = (year: number): string => {
  const figures = String(year).slice(-2);

  return `RB${figures} · FY${figures}`;
};

const saying = (...sentences: string[]): string => sentences.map((sentence) => `${sentence}.`).join(' ');

export const loaderOf = (gathering: Extract<Gathering, { of: number }>, timeZone?: string): LoaderShown => {
  if (gathering.kind === 'queued') {
    const value = `number ${gathering.position}`;

    return {
      u: 0,
      word: 'Queued',
      said: saying(`Number ${gathering.position} in the queue`),
      lines: [{ label: 'in the queue', value, done: false }],
    };
  }
  if (gathering.kind === 'whole') {
    return {
      u: 1,
      word: 'Ready',
      said: saying(`${gathering.of} of ${gathering.of} record sets`),
      lines: [],
    };
  }
  const { done, of, until } = gathering;
  const u = of === 0 ? 0 : done / of;
  const sets = `${done} of ${of} record sets`;

  if (until === undefined) return { u, word: wordOf(u), said: saying(sets), lines: [setsLine(done, of)] };
  return {
    u,
    word: 'Held',
    said: saying(sets, waitingOnGitLab(until, timeZone)),
    lines: [{ label: 'rate limit', value: `until ${clockAt(until, timeZone)}`, done: false }],
  };
};

export const gameOf = (gathering: Extract<Gathering, { of: number }>, year: number) => ({
  status: headlineOf(gathering, year, ''),
  progress: loaderOf(gathering).u,
  done: gathering.kind === 'whole',
});
