import { expect, test } from 'vitest';
import { CHAPTERS, GAME_IDS, isGame, PART_IDS, partFor, ringAt, scrollFor, storyAt, type PartId, type Span } from '../../site/src/tale.ts';

const spans = [{ id: 'dry', top: 0, height: 4800 }, { id: 'zoo', top: 4800, height: 2600 }, { id: 'hunt', top: 7400, height: 1300 }, { id: 'rain', top: 8700, height: 2000 }] as Span[];

test('a part runs from 0 to 1 while it holds still', () => {
  expect(storyAt(0, spans, 1000)).toMatchObject({ part: 'dry', p: 0, live: 'dry', chapter: 0 });
  expect(storyAt(3800, spans, 1000).p).toBe(1);
});

test('a game belongs to the chapter before it', () => expect(storyAt(7500, spans, 1000)).toMatchObject({ part: 'hunt', live: 'hunt', chapter: 1 }));

test('going to a moment and asking where we are gives the same moment', () => {
  for (const part of ['dry', 'zoo', 'rain'] as const) expect(storyAt(scrollFor({ part, p: 0.5 }, spans, 1000), spans, 1000)).toMatchObject({ part, p: 0.5 });
});

test('a link to a part opens it, and a link to nothing opens nothing', () => {
  expect(partFor('#hunt', spans)).toBe('hunt');
  for (const none of ['#nope', '#', '']) expect(partFor(none, spans)).toBeNull();
});

test('a link to the guessing game without it opens chapter 5', () => {
  const five: Span[] = [...spans, { id: 'wander', top: 10700, height: 3000 }];
  expect(partFor('#guess', five)).toBe('wander');
  expect(partFor('#guess', [...five, { id: 'guess', top: 13700, height: 1300 }])).toBe('guess');
  expect(partFor('#guess', spans)).toBeNull();
});

test('a part shorter than the screen is still met when a visitor lands on its top', () => {
  const short: Span[] = [{ id: 'dry', top: 0, height: 900 }, { id: 'zoo', top: 900, height: 300 }, { id: 'hunt', top: 1200, height: 900 }];
  expect(storyAt(900, short, 1000).part).toBe('zoo');
  expect(storyAt(1200, short, 1000).part).toBe('hunt');
});

/* The whole story, at the heights the design gives. */
const TALL: Record<PartId, number> = { dry: 4.8, zoo: 2.6, hunt: 1.3, rain: 2, fill: 1.3, home: 2.6, ping: 1.3, wander: 3, guess: 1.3, silence: 3, find: 2.6, spot: 1.3, end: 1.8 };
const SCREEN = 800;
let top = 0;
const whole: Span[] = PART_IDS.map((id) => { const s = { id, top, height: TALL[id] * SCREEN }; top += s.height; return s; });
const every = (fn: (y: number) => void) => { for (let y = 0; y <= top - SCREEN; y += 7) fn(y); };

test('every part is met once, in order, and runs from 0 to 1', () => {
  const met: PartId[] = [];
  let last = 0;
  every((y) => {
    const { part, p } = storyAt(y, whole, SCREEN);
    if (part !== met.at(-1)) { met.push(part); last = 0; }
    expect(p).toBeGreaterThanOrEqual(last);
    expect(p).toBeLessThanOrEqual(1);
    last = p;
  });
  expect(met).toEqual([...PART_IDS]);
});

test('seven chapters, and every game is in the one before it', () => {
  expect(CHAPTERS.map((c) => c.id)).toEqual(['dry', 'zoo', 'rain', 'home', 'wander', 'silence', 'find']);
  expect(GAME_IDS.map((id) => storyAt(scrollFor({ part: id, p: 0.5 }, whole, SCREEN), whole, SCREEN).chapter)).toEqual([1, 2, 3, 4, 6]);
  expect(PART_IDS.filter(isGame)).toEqual([...GAME_IDS]);
  expect(storyAt(top, whole, SCREEN)).toMatchObject({ part: 'end', chapter: 6, live: 'end' });
});

test('a game can be used while it holds still, and only one part can be used at a time', () => {
  for (const id of GAME_IDS) for (const p of [0, 0.5, 1]) expect(storyAt(scrollFor({ part: id, p }, whole, SCREEN), whole, SCREEN).live, `${id} at ${p}`).toBe(id);
  every((y) => { const { live, part } = storyAt(y, whole, SCREEN); expect([null, part]).toContain(live); });
});

test('the next part opens like a ring on the water in the one screen before it, and nothing opens while a part holds still', () => {
  for (const [i, s] of whole.entries()) {
    for (const p of [0, 0.5, 1]) expect(ringAt(scrollFor({ part: s.id, p }, whole, SCREEN), whole, SCREEN), `${s.id} at ${p}`).toBeNull();
    if (i === 0) continue;
    expect(ringAt(s.top - SCREEN / 2, whole, SCREEN)).toEqual({ part: s.id, open: 0.5 });
  }
  let before = 0;
  every((y) => { const open = ringAt(y, whole, SCREEN)?.open ?? 0; if (open > 0 && before > 0) expect(open).toBeGreaterThan(before); before = open; });
});
