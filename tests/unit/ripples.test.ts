import { expect, test } from 'vitest';
import { ripples } from '../../site/src/front/ripples.ts';

const N = 64;
const light = ripples(N);
const at = (x: number, y: number) => light[((y + N) % N) * N + ((x + N) % N)]!;

test('the light repeats without a seam', () => {
  const jump = (step: (i: number) => number) => Array.from({ length: N }, (_, i) => step(i)).reduce((a, b) => a + b) / N;
  const inside = jump((i) => Math.abs(at(20, i) - at(21, i)));
  // The far edge meets the near one as softly as any two neighbours.
  expect(jump((i) => Math.abs(at(N - 1, i) - at(N, i)))).toBeLessThan(inside * 2 + 4);
  expect(jump((i) => Math.abs(at(i, N - 1) - at(i, N)))).toBeLessThan(inside * 2 + 4);
});

test('it is mostly dim, with thin bright lines, and the same every time', () => {
  const sorted = [...light].sort((a, b) => a - b);
  expect(sorted[N * N / 2]!).toBeLessThan(110);
  expect(sorted[Math.floor(N * N * 0.98)]!).toBeGreaterThan(200);
  expect(ripples(N)).toEqual(light);
});
