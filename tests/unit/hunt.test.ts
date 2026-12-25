import { expect, test } from 'vitest';
import { feel, liftOf, newHunt, sparkShape, stepHunt, type Hunt } from '../../site/src/games/hunt.ts';
import { scatter } from '../../site/src/draw/canvas.ts';

const wide = { w: 860, h: 520 };
const small = { w: 340, h: 380 };
/** Swims to whatever is nearest, and stops when told to. */
function hunt(h: Hunt, size: typeof wide, rand: () => number, each: (h: Hunt, what: string | null) => void = () => {}, dt = 1 / 60): number {
  let seconds = 0;
  for (; seconds < 120; seconds += dt) {
    const [next] = [...h.prey].sort((a, b) => Math.hypot((a.x - h.x) * size.w, (a.y - h.y) * size.h) - Math.hypot((b.x - h.x) * size.w, (b.y - h.y) * size.h));
    [h.toX, h.toY] = [next!.x, next!.y];
    const what = stepHunt(h, dt, size, rand);
    each(h, what);
    if (what === 'won') break;
  }
  return seconds;
}

test('five shrimps win, and new ones never start on top of you', () => {
  for (let seed = 1; seed < 40; seed++) for (const size of [wide, small]) {
    const rand = scatter(seed);
    const h = { ...newHunt(rand), playing: true };
    expect(h.prey).toHaveLength(3);
    for (const p of h.prey) expect(Math.hypot(p.x - h.x, p.y - h.y)).toBeGreaterThanOrEqual(0.28);
    let before = [...h.prey];
    const seconds = hunt(h, size, rand, (now) => {
      for (const p of now.prey) {
        if (before.some((b) => b.x === p.x && b.y === p.y)) continue;
        expect(Math.hypot(p.x - now.x, p.y - now.y)).toBeGreaterThanOrEqual(0.28);
        for (const v of [p.x, p.y]) { expect(v).toBeGreaterThan(0.08); expect(v).toBeLessThan(0.92); }
      }
      before = now.prey.map((p) => ({ ...p }));
    });
    expect(h).toMatchObject({ got: 5, playing: false });
    expect(seconds).toBeLessThan(20);
  }
});

test('nothing is caught before it starts or after it is won', () => {
  const rand = scatter(3);
  const h = newHunt(rand);
  expect(h.playing).toBe(false);
  [h.toX, h.toY] = [h.prey[0]!.x, h.prey[0]!.y];
  for (let i = 0; i < 600; i++) expect(stepHunt(h, 1 / 60, wide, rand)).toBeNull();
  expect(h.got).toBe(0);
  const won = { ...newHunt(rand), playing: true };
  hunt(won, wide, rand);
  for (let i = 0; i < 600; i++) expect(stepHunt(won, 1 / 60, wide, rand)).toBeNull();
  expect(won.got).toBe(5);
});

test('a slow device does not swim past a shrimp without noticing', () => {
  const rand = scatter(8);
  const h = { ...newHunt(rand), playing: true, x: 0.1, y: 0.5, toX: 0.9, toY: 0.5, prey: [{ x: 0.5, y: 0.5 }] };
  let caught = 0;
  for (let i = 0; i < 100; i++) if (stepHunt(h, 0.05, wide, rand)) { caught++; break; }
  expect(caught).toBe(1);
});

test('it swims no faster than a platypus should, however far away the finger is', () => {
  const h = { ...newHunt(scatter(1)), playing: true, x: 0.05, y: 0.5, toX: 0.95, toY: 0.5, prey: [] };
  let fastest = 0;
  for (let i = 0; i < 200; i++) { const was = h.x; stepHunt(h, 1 / 60, wide, () => 0.5); fastest = Math.max(fastest, (h.x - was) * 60); }
  expect(h.x).toBeCloseTo(0.95, 1);
  expect(fastest).toBeLessThan(1.1);
  expect(fastest).toBeGreaterThan(0.5);
});

test('it feels a shrimp more and more as it gets near, and not at all from far away', () => {
  const at = (far: number) => feel({ ...newHunt(scatter(1)), x: 0.5, y: 0.5, prey: [{ x: 0.5 + far, y: 0.5 }] }, wide)[0]!.strength;
  expect(at(0.45)).toBe(0);
  expect(at(0.2)).toBeGreaterThan(0);
  expect(at(0.1)).toBeGreaterThan(at(0.2));
  expect(at(0.03)).toBeGreaterThan(0.8);
});

test('sparks change shape at most three times a second', () => {
  expect(new Set(Array.from({ length: 600 }, (_, i) => sparkShape(i / 600))).size).toBeLessThanOrEqual(3);
  expect(sparkShape(0)).not.toBe(sparkShape(0.5));
});

test('it swims to where a finger taps, and above one that slides, so that the finger does not cover it', () => {
  for (const slid of [0, 4, 10]) expect(liftOf(slid)).toBe(0);
  expect(liftOf(150)).toBeGreaterThan(45);
  // A finger that slides down never sends it up.
  for (let slid = 0; slid < 200; slid++) expect(liftOf(slid + 1) - liftOf(slid)).toBeLessThan(0.9);
});
