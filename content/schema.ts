export const LABELS = ['Peer-reviewed study', 'Government or official data', 'Museum', 'Conservation group', 'Zoo or university', 'News report'] as const;

export interface Fact {
  id: string;
  /** What the source tells us, in words a child can read. */
  text: string;
  authors: string;
  /** Left out for web pages with no date. */
  year?: number;
  title: string;
  url: string;
  /** The page, table or section of the source that supports the claim. */
  where: string;
  label: (typeof LABELS)[number];
  /** The day someone last opened the source and confirmed the claim. */
  checked: string;
}

/** `ours` owns up to what we drew, chose or made up. */
export interface Sourced { facts: Fact[]; ours?: string }

/** Who told us. The build adds its pages and what each of them says, from the facts. */
export interface DataSource {
  id: string;
  name: string;
  /** What this site uses it for. */
  use: string;
  /** Who made it and when, in full. */
  credit: string;
  /** What we may do with it, in plain words. Left out where we only tell facts and link to the page. */
  terms?: string;
  /** Its page, or how the addresses of all its pages start. */
  url: string;
}

/** The parts of the 3D platypus, in the order they are met. */
export const PARTS = ['bill', 'eyes', 'feet', 'fur', 'spur', 'tail'] as const;
export type Part = (typeof PARTS)[number];

/** Every chapter and game that says how we know, in the order of the page. */
export const WHYS = ['dry', 'zoo', 'hunt', 'rain', 'fill', 'home', 'ping', 'wander', 'silence', 'find', 'spot'] as const;
