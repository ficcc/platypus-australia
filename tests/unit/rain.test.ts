import { expect, test } from 'vitest';
import { rainAt } from '../../site/src/draw/rain.ts';

const area = { w: 800, h: 600 };

test('no rain is no drops, and more rain is more drops', () => {
  expect(rainAt(3, 0, area)).toEqual([]);
  const some = rainAt(3, 0.5, area).length;
  expect(some).toBeGreaterThan(10);
  expect(rainAt(3, 1, area).length).toBeGreaterThan(some);
});

test('a drop falls, lands and spreads on one spot, and the next falls somewhere else', () => {
  // Follow one drop until it is gone.
  let [was, moved] = [rainAt(0, 1, area)[0]!, 0];
  for (let time = 0; time < 12; time += 0.02) {
    const now = rainAt(time, 1, area)[0]!;
    if (now.t < was.t) moved++; else expect([now.x, now.y]).toEqual([was.x, was.y]);
    was = now;
  }
  expect(moved).toBeGreaterThan(3);
  for (const d of rainAt(7, 1, area)) { expect(d.x).toBeGreaterThanOrEqual(0); expect(d.x).toBeLessThanOrEqual(area.w); expect(d.y).toBeGreaterThanOrEqual(0); expect(d.y).toBeLessThanOrEqual(area.h); }
});
