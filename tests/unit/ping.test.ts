import { expect, test } from 'vitest';
import { scatter } from '../../site/src/draw/canvas.ts';
import { dropPost, HEARS, inWater, newPing, stepPing } from '../../site/src/games/ping.ts';

/** Drops posts at scattered spots until three are in. */
function three(seed: number) {
  const rand = scatter(seed);
  const g = newPing();
  while (g.posts.length < 3) dropPost(g, rand(), rand());
  return g;
}

test('a post goes in the water, not too close to another, and there are three', () => {
  const g = newPing();
  for (const [x, y] of [[0.01, 0.01], [0.99, 0.02], [0.5, -0.2], [1.3, 0.5]] as const) expect(dropPost(g, x, y), `${x} ${y}`).toBe(false);
  expect(dropPost(g, 0.5, 0.5)).toBe(true);
  expect(dropPost(g, 0.5 + 0.11, 0.5)).toBe(false);
  expect(dropPost(g, 0.5 + 0.13, 0.5)).toBe(true);
  expect(g.swimmer).toBeNull();
  expect(dropPost(g, 0.3, 0.5)).toBe(true);
  expect(dropPost(g, 0.5, 0.75)).toBe(false);
  expect(g.posts).toHaveLength(3);
});

test('the platypus comes with the third post, from the shore, out of earshot', () => {
  for (let seed = 1; seed <= 100; seed++) {
    const g = three(seed);
    expect(g.swimmer).not.toBeNull();
    for (const p of g.posts) { expect(p.heard).toBe(false); expect(Math.hypot(p.x - g.swimmer!.x, p.y - g.swimmer!.y)).toBeGreaterThan(HEARS); }
  }
});

test('nobody hears anything before the third post', () => {
  const g = newPing();
  dropPost(g, 0.5, 0.5);
  for (let i = 0; i < 100; i++) expect(stepPing(g, 0.05)).toBeNull();
});

test('wherever the three posts are, all hear it within 25 seconds, and it never leaves the water', () => {
  for (let seed = 1; seed <= 100; seed++) for (const dt of [1 / 60, 0.05]) {
    const g = three(seed);
    let [seconds, heard, won] = [0, 0, false];
    for (; seconds < 25 && !won; seconds += dt) {
      const what = stepPing(g, dt);
      expect(inWater(g.swimmer!.x, g.swimmer!.y, 1.02), `${seed}`).toBe(true);
      if (what) heard++;
      won = what === 'won';
      for (const p of g.posts) if (p.heard && what) expect(Math.min(...g.posts.map((q) => Math.hypot(q.x - g.swimmer!.x, q.y - g.swimmer!.y)))).toBeLessThanOrEqual(HEARS + 0.02);
    }
    expect(won, `${seed}`).toBe(true);
    expect(heard).toBe(3);
    expect(seconds, 'it takes a little while').toBeGreaterThan(2);
    // Afterwards it only swims.
    for (let i = 0; i < 100; i++) expect(stepPing(g, dt)).toBeNull();
  }
});
