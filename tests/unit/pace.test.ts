import { expect, test } from 'vitest';
import { shellsShown, slower, startPace, type Pace } from '../../site/src/front/pace.ts';

test('phones and weak devices start with less fur', () => {
  expect(startPace(1280, false)).toEqual({ layers: 16, sharp: 1.6 });
  expect(startPace(375, false)).toEqual({ layers: 8, sharp: 1.6 });
  expect(startPace(1280, true)).toEqual({ layers: 4, sharp: 0.75 });
});

test('fur goes before sharpness, and then it stops', () => {
  const seen: number[][] = [];
  for (let p: Pace | null = startPace(1280, false); p; p = slower(p)) seen.push([p.layers, p.sharp]);
  expect(seen).toEqual([[16, 1.6], [8, 1.6], [4, 1.6], [4, 1], [4, 0.75], [4, 0.55]]);
});

test('fewer layers of fur are spread evenly, and the outermost always stays, so the fur keeps its length', () => {
  expect(shellsShown(16, 16)).toHaveLength(16);
  expect(shellsShown(16, 8)).toEqual([2, 4, 6, 8, 10, 12, 14, 16]);
  expect(shellsShown(16, 4)).toEqual([4, 8, 12, 16]);
  expect(shellsShown(8, 4)).toEqual([2, 4, 6, 8]);
  // It cannot show more than it was made with.
  expect(shellsShown(8, 16)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
});
