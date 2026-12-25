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

/** How many steps of sharpness a device ends up giving up, if a picture takes it this long at each step. */
function settles(...takes: [number, number, number, number]): number {
  const pace = keepPace(3);
  let step = 0;
  // The first pictures come late, because the page is still being put together.
  const steps = Array.from({ length: 3000 }, (_, i) => (step = pace(i < 20 ? 90 : takes[step]!)));
  expect(new Set(steps.slice(300)).size, 'goes back and forth').toBe(1);
  return step;
}

test('a device is slow when it stays slow, not after one late picture', () => {
  expect(settles(16.7, 16.7, 16.7, 16.7)).toBe(0);
  const pace = keepPace(3);
  for (let i = 0; i < 400; i++) expect(pace(i % 60 ? 16.7 : 120)).toBe(0);
  // While the tab is hidden nothing is drawn. That is not slow.
  for (let i = 0; i < 400; i++) expect(pace(i % 10 ? 16.7 : 4000)).toBe(0);
});

test('a slow device gets the sharpest pictures that it can still draw about as fast as the least sharp ones', () => {
  expect(settles(33.4, 33.4, 16.7, 16.7)).toBe(2);
  expect(settles(50, 33.4, 33.4, 33.4)).toBe(1);
  expect(settles(80, 65, 55, 50)).toBe(2);
  expect(settles(120, 100, 80, 50)).toBe(3);
  // A phone that saves power shows 30 pictures a second, however little there is to draw.
  expect(settles(33.4, 33.4, 33.4, 33.4)).toBe(0);
  expect(settles(90, 90, 90, 90)).toBe(0);
});

test('a phone that saves power is still helped where there is more to draw', () => {
  const pace = keepPace(3);
  for (let i = 0; i < 400; i++) pace(33.4);
  expect(pace(33.4)).toBe(0);
  let step = 0;
  for (let i = 0; i < 400; i++) step = pace([70, 70, 33.4, 33.4][step]!);
  expect(step).toBe(2);
});
