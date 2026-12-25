import { expect, test } from 'vitest';
import { cloudsAt } from '../../site/src/draw/sky.ts';

/** The skies of "Fill the pond" on a computer, a wide screen, phones and a tablet. */
const SKIES = [[798, 213], [1180, 213], [343, 169], [288, 142], [736, 213], [740, 94]] as const;
/** The box round a cloud, from the heaps it is made of. */
const box = ({ x, y, long }: { x: number; y: number; long: number }) => ({ left: x - 0.47 * long, right: x + 0.47 * long, top: y - 0.33 * long, bottom: y + 0.12 * long });

test('without rain there is one cloud in the sky, and nothing cuts it off', () => {
  for (const [w, h] of SKIES) for (const time of [0, 12, 40]) {
    const there = cloudsAt({ w, h }, 0, time).filter((c) => c.there > 0);
    expect(there).toHaveLength(1);
    const { left, right, top, bottom } = box(there[0]!);
    expect([left > 0, right < w, top > 0, bottom < h], `${w} by ${h}`).toEqual([true, true, true, true]);
    // It is where the finger goes, so it is not a small one.
    expect(right - left).toBeGreaterThan(Math.min(w, h) * 0.8);
  }
});

test('the last cloud makes way for the rainbow', () => {
  for (const [w, h] of SKIES) {
    const b = box(cloudsAt({ w, h }, 0, 0, 1).find((c) => c.there > 0)!);
    const r = Math.min(w * 0.42, h * 0.92);
    const hidden = Array.from({ length: 181 }, (_, i) => Math.PI * (1 + i / 180)).filter((a) => { const [x, y] = [w / 2 + Math.cos(a) * r, h + Math.sin(a) * r]; return x > b.left && x < b.right && y > b.top && y < b.bottom; });
    expect(hidden.length / 181, `${w} by ${h}`).toBeLessThan(0.15);
    // The top of it is free.
    expect(hidden.every((a) => a > Math.PI * 1.6), `${w} by ${h}`).toBe(true);
  }
});
