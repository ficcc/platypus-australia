import { expect, test } from 'vitest';
import { scatter } from '../../site/src/draw/canvas.ts';
import { humpsAt, type Shape } from '../../site/src/draw/afloat.ts';
import { duskBox } from '../../site/src/draw/dusk.ts';
import { pondBox } from '../../site/src/draw/pond.ts';
import { boxOf, IS, LOOKS, roundsOf, swimAt } from '../../site/src/games/spot.ts';

const SEEDS = Array.from({ length: 200 }, (_, i) => i + 1);

test('there are four rounds, with more and more on the water, and one platypus in each', () => {
  for (const seed of SEEDS) {
    const rounds = roundsOf(scatter(seed));
    expect(rounds.map((r) => r.length)).toEqual([2, 3, 4, 4]);
    for (const round of rounds) {
      expect(round.filter((s) => s === 'platypus')).toHaveLength(1);
      expect(new Set(round).size, 'nothing is there twice').toBe(round.length);
    }
  }
});

test('the platypus is somewhere else in every round, and can be anywhere', () => {
  const been = [0, 1, 2, 3].map(() => new Set<number>());
  for (const seed of SEEDS) {
    const at = roundsOf(scatter(seed)).map((r) => r.indexOf('platypus'));
    for (const [i, place] of at.entries()) { been[i]!.add(place); if (i > 0) expect(place, `round ${i + 1}`).not.toBe(at[i - 1]); }
  }
  expect(been.map((b) => b.size)).toEqual([2, 3, 4, 4]);
});

test('every shape is named by how it looks, and never by what it is', () => {
  expect(LOOKS).toEqual({
    platypus: 'Three small humps, low in the water',
    duck: 'A round body and a neck held up',
    rat: 'A thin shape with a white tip on its tail',
    branch: 'Something knobbly that does not swim',
  } satisfies Record<Shape, string>);
  for (const look of Object.values(LOOKS)) for (const name of Object.values(IS)) expect(look.toLowerCase()).not.toContain(name.replace(/^an? /, ''));
});

/* As small as the picture ever is, a phone upright, a phone on its side, a tablet and a computer. */
const PADS = [[288, 176], [292, 240], [347, 430], [520, 290], [740, 560], [860, 640]] as const;
test('whatever swims there, a finger can always tell one from another', () => {
  for (const [w, h] of PADS) for (const many of [2, 3, 4]) for (let time = 0; time < 60; time += 0.25) {
    const boxes = Array.from({ length: many }, (_, i) => boxOf(swimAt(i, many, { w, h }, time)));
    for (const [i, a] of boxes.entries()) {
      const at = `${i} of ${many} at ${time} on ${w} by ${h}`;
      expect(Math.min(a.w, a.h), at).toBeGreaterThanOrEqual(44);
      expect(Math.min(a.x, a.y, w - a.x - a.w, h - a.y - a.h), at).toBeGreaterThanOrEqual(0);
      for (const b of boxes.slice(i + 1)) expect(Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0, `${at}: on top of another`).toBe(false);
    }
  }
});

test('they swim slowly, and never jump', () => {
  for (const [w, h] of PADS) for (let i = 0; i < 4; i++) for (let time = 0; time < 40; time += 0.1) {
    const [a, b] = [swimAt(i, 4, { w, h }, time), swimAt(i, 4, { w, h }, time + 0.1)];
    expect(Math.hypot(a.x - b.x, a.y - b.y) / 0.1).toBeLessThan(w * 0.06);
    expect(Math.abs(a.face - b.face)).toBeLessThan(0.4);
  }
});

test('in a dive the head goes first and the tail last, until all three humps are gone', () => {
  expect(humpsAt(0)).toEqual([1, 1, 1]);
  expect(humpsAt(1)).toEqual([0, 0, 0]);
  const gone = [0, 1, 2].map((i) => Array.from({ length: 101 }, (_, n) => n / 100).find((d) => humpsAt(d)[i]! <= 0)!);
  expect(gone[0]!).toBeLessThan(gone[1]!);
  expect(gone[1]!).toBeLessThan(gone[2]!);
});

test('it dives in the middle of the pond, where the next scene opens, and always in the water', () => {
  for (const [w, h] of [[1280, 800], [1920, 1080], [1366, 640], [768, 1024], [375, 812], [320, 568], [812, 375], [667, 375]] as const) {
    const [dusk, pond] = [duskBox(w, h), pondBox(w, h)];
    expect([dusk.x, dusk.y]).toEqual([pond.x, pond.y]);
    // The far side of the pond is over its back, and under the bar.
    expect(dusk.shore).toBeGreaterThan(52 + 12);
    expect(dusk.y - dusk.shore).toBeGreaterThan(dusk.long * 0.2);
    expect(dusk.x + dusk.long / 2).toBeLessThan(w);
    expect(dusk.x - dusk.long / 2).toBeGreaterThan(0);
  }
});
