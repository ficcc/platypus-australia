import { expect, test } from 'vitest';
import { body } from '../../content/study.json';
import { BACK_FOOT, bill, clawAt, EAR, EYE, flap, footAt, FRONT_FOOT, furAt, LENGTH, onSide, skin, SPUR_SHOWN, X, type Foot } from '../../site/src/front/body.ts';
import { curve } from '../../site/src/front/curve.ts';

test('a curve passes through its points and never overshoots', () => {
  const points: [number, number][] = [[0, 0.1], [0.2, 0.9], [0.5, 0.95], [0.6, 0.2], [1, 0.25]];
  const f = curve(points);
  for (const [x, y] of points) expect(f(x)).toBeCloseTo(y, 9);
  for (let i = 0; i < points.length - 1; i++) {
    const [[x0, y0], [x1, y1]] = [points[i]!, points[i + 1]!];
    for (let j = 0; j <= 200; j++) {
      const y = f(x0 + ((x1 - x0) * j) / 200);
      expect(y).toBeGreaterThanOrEqual(Math.min(y0, y1) - 1e-9);
      expect(y).toBeLessThanOrEqual(Math.max(y0, y1) + 1e-9);
    }
  }
  expect([f(-1), f(2)]).toEqual([0.1, 0.25]);
});

test('it is widest at the body, narrow at the neck of the tail, and closed at both ends', () => {
  const width = (s: number) => skin(s, 0)[2];
  expect(width(0.5)).toBeGreaterThan(width(0.22));
  expect(width(0.735)).toBeLessThan(width(0.86));
  expect(width(1)).toBeLessThan(0.1);
});

test('the fur runs from the bill to the end of the tail, and the whole animal is as long as it says', () => {
  expect(X(0) - X(1)).toBe(LENGTH);
  expect(bill(true, 0, 0.5)[0]).toBeGreaterThan(X(0.1));
  // The flap where the bill meets the fur hides the join, so the two must overlap.
  expect(bill(true, 1, 0.5)[0]).toBeLessThanOrEqual(X(0.1));
});

test('both sides match', () => {
  for (const s of [0.15, 0.5, 0.9]) expect(skin(s, 0.4)[2]).toBeCloseTo(-skin(s, Math.PI - 0.4)[2]);
  for (const spot of [EYE, EAR]) expect(onSide(spot, 1)[2]).toBeCloseTo(-onSide(spot, -1)[2]);
  for (const t of [0.2, 0.7]) expect(bill(true, t, 0.1)[2]).toBeCloseTo(-bill(true, t, 0.9)[2]);
});

test('the spur is as long, next to the body, as the museum says', () => {
  const [low, high] = body.totalMm as [number, number];
  expect(SPUR_SHOWN / LENGTH).toBeGreaterThan((body.spurMm / high) * 0.9);
  expect(SPUR_SHOWN / LENGTH).toBeLessThan((body.spurMm / low) * 1.1);
});

test('the skin between the front toes reaches past the claws, and on the back feet it stops short of them', () => {
  const far = ([x, , z]: readonly [number, number, number]) => Math.hypot(x, z);
  const edge = (foot: Foot, v: number) => far(footAt(foot, 1, v));
  for (const toe of [0, 1, 2, 3, 4]) {
    expect(edge(FRONT_FOOT, toe / 4)).toBeGreaterThan(far(clawAt(FRONT_FOOT, toe).tip));
    expect(edge(BACK_FOOT, toe / 4)).toBeLessThan(far(clawAt(BACK_FOOT, toe).tip));
  }
  expect(edge(BACK_FOOT, 0.375)).toBeLessThan(edge(BACK_FOOT, 0.25) * 0.8);
});

test('the fur leaves the eyes and the ears clear, and is longest on the back', () => {
  const back = furAt(0.5, Math.PI / 2);
  for (const [s, a] of [EYE, EAR]) for (const angle of [a, Math.PI - a]) expect(furAt(s, angle)).toBeLessThan(back * 0.25);
  expect(furAt(0.9, Math.PI / 2)).toBeLessThan(back);
  expect(furAt(0.1, Math.PI / 2)).toBe(0);
});

test('the flap grows out of the bill and lies on the fur behind it, with no step at the sides', () => {
  for (let a = 0; a < 2 * Math.PI; a += 0.1) {
    const [x, y, z] = flap(1, a);
    const under = skin((LENGTH / 2 - x) / LENGTH, a);
    expect(Math.hypot(y, z)).toBeGreaterThan(Math.hypot(under[1], under[2]));
    expect(Math.hypot(y, z)).toBeLessThan(Math.hypot(under[1], under[2]) + 0.16);
  }
  for (const t of [0, 0.5, 1]) for (const side of [0, Math.PI]) expect(flap(t, side + 0.001)[0]).toBeCloseTo(flap(t, side - 0.001)[0], 2);
});
