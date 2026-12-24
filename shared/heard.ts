import type { Sourced } from '../content/schema.ts';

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
  places?: Place[];
  weeks?: Week[];
  /** The Sundays of the weeks to guess. */
  guess?: string[];
  /** The Sundays shown side by side when nothing may move. */
  stills?: string[];
  /** The place of the one who hardly roams. */
  neighbour?: string;
}
