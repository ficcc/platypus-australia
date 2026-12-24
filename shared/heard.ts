import type { DataSource, Sourced } from '../content/schema.ts';

/** A place with something listening. `at` is metres from the middle, y down; `r` is the size of its water. */
export interface Place { name: string; at?: { x: number; y: number; r: number | null } }
/** How often each place heard him in the week from this Sunday, in the order of the places. */
export interface Week { from: string; counts: number[] }

/** What the study's data adds to the site. The committed file is empty until its authors agree. */
export interface HeardFile {
  mode: 'none' | 'counts' | 'full';
  /** Words that replace the page's own, by slot. */
  slots?: Record<string, string>;
  why?: Record<string, Sourced>;
  /** For the sources page. */
  sources?: DataSource[];
  places?: Place[];
  weeks?: Week[];
  /** The Sundays of the weeks to guess. */
  guess?: string[];
  /** The Sundays shown side by side when nothing may move. */
  stills?: string[];
  /** The place of the one who hardly roams. */
  neighbour?: string;
}

/** The weeks of the map run between these two moments of its chapter. */
const FIRST_AT = 0.12;
const LAST_AT = 0.95;
/** Which week is on show at this moment of the chapter. */
export const weekAt = (p: number, weeks: Week[]): number =>
  Math.min(weeks.length - 1, Math.max(0, Math.floor(((p - FIRST_AT) / (LAST_AT - FIRST_AT)) * weeks.length + 1e-9)));

/** The place that heard him most. */
export const topPlace = ({ counts }: Week): number => counts.indexOf(Math.max(...counts));
/** How many places heard him. */
export const heardAt = ({ counts }: Week): number => counts.filter((n) => n > 0).length;
/** How many times he was heard. */
export const total = ({ counts }: Week): number => counts.reduce((a, b) => a + b, 0);
/** For each place, the first week it heard him, or -1. */
export const firstWeeks = (weeks: Week[]): number[] => weeks[0]!.counts.map((_, i) => weeks.findIndex((w) => w.counts[i]! > 0));
/** How brightly each place shines: the one that heard him most is the brightest. It compares the places of one week, never one week with another. */
export const lightsOf = (week: Week): number[] => { const top = Math.max(...week.counts); return week.counts.map((n) => (n > 0 ? 0.22 + 0.78 * Math.sqrt(n / top) : 0)); };

export const longDay = (day: string): string => new Date(`${day}T00:00Z`).toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
/** A week in words. */
export function weekWords(week: Week): { when: string; heard: string } {
  const [times, places] = [total(week), heardAt(week)];
  return { when: `Week of ${longDay(week.from)}`, heard: `Heard ${times.toLocaleString('en-AU')} ${times === 1 ? 'time' : 'times'}, at ${places} ${places === 1 ? 'place' : 'places'}` };
}

const WEEK_MS = 7 * 86_400_000;
/** Stops the build when a data file does not hold together. */
export function checkHeard({ mode, places, weeks, guess, stills, neighbour, sources }: HeardFile): void {
  const wrong = (what: string): never => { throw new Error(`the data file: ${what}`); };
  if (mode === 'none') { if (places || weeks || guess || stills || neighbour || sources) wrong('it says that it has none, and has data'); return; }
  if (!places?.length || !weeks?.length) return wrong('no places or no weeks');
  for (const p of places) if (!p.name.trim()) wrong('a place has no name');
  if (new Set(places.map((p) => p.name)).size < places.length) wrong('two places have the same name');
  if (places.some((p) => Boolean(p.at) !== (mode === 'full'))) wrong(mode === 'full' ? 'a place has no position' : 'a place has a position');
  for (const [i, { from, counts }] of weeks.entries()) {
    if (counts.length !== places.length || counts.some((n) => !Number.isInteger(n) || n < 0)) wrong(`${from} needs ${places.length} counts for its places`);
    if (total({ from, counts }) === 0) wrong(`nobody heard him in ${from}`);
    if (new Date(from).getUTCDay() !== 0 || (i > 0 && Date.parse(from) - Date.parse(weeks[i - 1]!.from) < WEEK_MS)) wrong(`${from} is not a Sunday of a week after the one before`);
  }
  for (const day of [...(guess ?? []), ...(stills ?? [])]) if (!weeks.some((w) => w.from === day)) wrong(`there is no week ${day}`);
  for (const day of guess ?? []) {
    const i = weeks.findIndex((w) => w.from === day);
    if (i === 0) wrong(`${day} has no week before it`);
    const { counts } = weeks[i]!;
    if (counts.filter((n) => n === Math.max(...counts)).length > 1) wrong(`two places heard him most in ${day}`);
    if (topPlace(weeks[i]!) === topPlace(weeks[i - 1]!)) wrong(`the same place heard him most in ${day} and in the week before`);
  }
  if (neighbour !== undefined && !places.some((p) => p.name === neighbour)) wrong(`the neighbour lives in ${neighbour}, which is no place`);
}
