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

test('a device is slow when it stays slow, not after one late picture', () => {
  const late = keepPace();
  const at = (gap: number, many: number) => Array.from({ length: many }, () => late(gap)).filter(Boolean).length;
  expect(at(16.7, 100)).toBe(0);
  expect(at(120, 1)).toBe(0);
  expect(at(16.7, 60)).toBe(0);
  expect(at(41, 60)).toBeGreaterThan(0);
  // While the tab is hidden nothing is drawn. That is not slow.
  const back = keepPace();
  for (let i = 0; i < 100; i++) expect(back(i % 10 ? 16.7 : 4000)).toBe(false);
});
