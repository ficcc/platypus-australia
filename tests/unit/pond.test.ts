import { expect, test } from 'vitest';
import { allWater, edgeAt, pondBox, reachOf, SQUASH, swimmersIn } from '../../site/src/draw/pond.ts';

/** Where the full pond's edge really comes to on a screen. */
function shoreOf(w: number, h: number) {
  const { x, y, r } = pondBox(w, h);
  const xs = round.map((a) => x + Math.cos(a) * r * edgeAt(a, 0));
  const ys = round.map((a) => y + Math.sin(a) * r * edgeAt(a, 0) * SQUASH);
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
}
const round = Array.from({ length: 360 }, (_, i) => (i / 180) * Math.PI);

test('the pond never has a corner, and its edge is the same every time', () => {
  for (const k of [0, 0.4, 0.9]) {
    const edge = round.map((a) => edgeAt(a, k));
    for (const [i, r] of edge.entries()) {
      expect(r).toBeGreaterThan(0.7);
      expect(r).toBeLessThan(1.3);
      expect(Math.abs(r - edge[(i + 1) % 360]!)).toBeLessThan(0.012);
    }
    expect(round.map((a) => edgeAt(a, k))).toEqual(edge);
  }
});

test('the water reaches its edge when full, is a puddle when nearly empty, and is gone at nothing', () => {
  expect(reachOf(1)).toBe(1);
  expect(reachOf(0)).toBe(0);
  expect(reachOf(0.05)).toBeCloseTo(0.278);
  let before = 0;
  for (let level = 0; level <= 1.0001; level += 0.005) { const now = reachOf(level); expect(now).toBeGreaterThanOrEqual(before); expect(now - before).toBeLessThan(0.06); before = now; }
});

test('the pond lies beside the words on a wide screen and above them on a tall one, clear of the bar', () => {
  for (const [w, h] of [[1280, 800], [1920, 1080], [1366, 640], [812, 375], [667, 375]] as const) {
    const { left, right, top, bottom } = shoreOf(w, h);
    expect(left, `${w}`).toBeGreaterThan(w * 0.36);
    expect(right, `${w}`).toBeLessThan(w);
    expect(top, `${w}`).toBeGreaterThan(h < 600 ? 30 : 52);
    expect(bottom, `${w}`).toBeLessThan(h);
  }
  for (const [w, h] of [[375, 812], [320, 568], [768, 1024], [820, 1180]] as const) {
    const { left, right, top, bottom } = shoreOf(w, h);
    expect(left, `${w}`).toBeGreaterThan(0);
    expect(right, `${w}`).toBeLessThan(w);
    expect(Math.abs(left - (w - right)), `${w}`).toBeLessThan(w * 0.03);
    expect(top, `${w}`).toBeGreaterThan(52);
    expect(bottom, `${w}`).toBeLessThan(h * 0.62);
    expect(right - left).toBeGreaterThan(w * 0.7);
  }
});

test('in a picture without words on it, the pond is in the middle', () => {
  for (const [w, h] of [[683, 420], [343, 420], [640, 360]] as const) {
    const { x, y, r } = pondBox(w, h, true);
    const xs = round.map((a) => x + Math.cos(a) * r * edgeAt(a, 0));
    expect(Math.abs(Math.min(...xs) - (w - Math.max(...xs)))).toBeLessThan(w * 0.03);
    expect(y).toBe(h / 2);
    expect(Math.min(...xs)).toBeGreaterThan(0);
    expect(r * SQUASH * 1.2).toBeLessThan(h / 2);
  }
});

test('the seven platypuses stay in the water, and never swim through each other', () => {
  for (const k of [0.278, 0.6, 1]) for (let time = 0; time < 60; time += 0.7) {
    const seven = swimmersIn(k, time);
    expect(seven).toHaveLength(7);
    for (const [i, a] of seven.entries()) {
      expect(Math.hypot(a.x, a.y) / edgeAt(Math.atan2(a.y, a.x), (1 - k) * 0.9)).toBeLessThan(k * 0.85);
      for (const b of seven.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(k * 0.3);
    }
  }
});

test('a part of the picture is all water only when nothing of the bank is in it', () => {
  for (const [w, h] of [[1280, 800], [375, 812], [812, 375]] as const) {
    const box = pondBox(w, h);
    const { x, y, r } = box;
    const wet = (px: number, py: number) => { const [dx, dy] = [(px - x) / r, (py - y) / r / SQUASH]; return Math.hypot(dx, dy) < edgeAt(Math.atan2(dy, dx), 0); };
    let [yes, no] = [0, 0];
    // Pieces of every size, everywhere in the picture.
    for (let long = 0.1; long < 2.4; long += 0.1) for (let i = 0; i < 81; i++) {
      const [cx, cy] = [x + ((i % 9) / 4 - 1) * r, y + (Math.floor(i / 9) / 4 - 1) * r * SQUASH];
      const [left, top, right, bottom] = [cx - (long * r) / 2, cy - (long * r) / 3, cx + (long * r) / 2, cy + (long * r) / 3];
      const spots = Array.from({ length: 41 * 41 }, (_, n) => wet(left + ((n % 41) / 40) * (right - left), top + (Math.floor(n / 41) / 40) * (bottom - top)));
      if (allWater(box, [left, top], [right, bottom])) { yes++; expect(spots.every(Boolean), `${w}: ${cx} ${cy} ${long}`).toBe(true); } else no++;
    }
    expect(yes).toBeGreaterThan(60);
    expect(no).toBeGreaterThan(60);
  }
});
