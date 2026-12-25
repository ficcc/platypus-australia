import { expect, test } from 'vitest';
import { keepPace, sharpFor } from '../../site/src/draw/canvas.ts';

test('a flat picture is as sharp as the screen, but never sharper than can be seen', () => {
  expect(sharpFor(800, 600, 1, 0)).toBe(1);
  expect(sharpFor(375, 812, 2, 0)).toBe(2);
  expect(sharpFor(375, 812, 3, 0)).toBe(2);
});

test('a very large picture is drawn with fewer dots, so that it does not fill the memory', () => {
  const sharp = sharpFor(2560, 1440, 2, 0);
  expect(sharp).toBeLessThan(1.2);
  expect(2560 * 1440 * sharp ** 2).toBeCloseTo(4_000_000, -1);
});

test('each step down is less sharp, and the last one stays', () => {
  const steps = [0, 1, 2, 3, 9].map((step) => sharpFor(375, 812, 3, step));
  expect(steps).toEqual([2, 1.4, 1, 0.75, 0.75]);
  // One that is not sharp to begin with skips the steps that would change nothing.
  expect(sharpFor(1280, 800, 1, 1)).toBeLessThan(1);
});

/** How many steps of sharpness are given up after each of these stretches: so many pictures, each this long after the one before. */
const paced = (...stretches: [gap: number, many: number][]) => { const pace = keepPace(3); return stretches.map(([gap, many]) => Array.from({ length: many }, () => pace(gap)).at(-1)); };

test('a device is slow when it stays slow, not after one late picture', () => {
  expect(paced([16.7, 100], [120, 1], [16.7, 60])).toEqual([0, 0, 0]);
  expect(paced([41, 60])[0]).toBeGreaterThan(0);
  // While the tab is hidden nothing is drawn. That is not slow.
  const back = keepPace(3);
  for (let i = 0; i < 100; i++) expect(back(i % 10 ? 16.7 : 4000)).toBe(0);
});

test('sharpness is given up only where that makes the pictures come faster', () => {
  // Two steps down, and it keeps up.
  expect(paced([33.4, 48], [16.7, 500])).toEqual([2, 2]);
  // Fewer dots help, but not enough. Then it gets as few as there can be.
  expect(paced([80, 72], [50, 2000])).toEqual([3, 3]);
  // A phone that saves power shows 30 pictures a second, however little there is to draw. More to draw is noticed there too.
  expect(paced([33.4, 96], [33.4, 2000])).toEqual([0, 0]);
  expect(paced([33.4, 120], [70, 48], [33.4, 500])).toEqual([0, 2, 2]);
  // Where nothing helps, nothing goes back and forth.
  const pace = keepPace(3);
  const steps = Array.from({ length: 5000 }, () => pace(90));
  expect(new Set(steps.slice(100))).toEqual(new Set([0]));
});
