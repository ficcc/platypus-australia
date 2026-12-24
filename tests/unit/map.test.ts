import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import type { HeardFile, Place } from '../../shared/heard.ts';
import { emptySpot, layMap, layoutPlaces, mapFrame, mapRoom, type Frame, type Name, type Spot } from '../../site/src/draw/map.ts';
import { scatter } from '../../site/src/draw/canvas.ts';

const full = JSON.parse(readFileSync('tests/fixtures/heard-full.json', 'utf8')) as HeardFile;
const unnamed: Place[] = Array.from({ length: 11 }, () => ({ name: '' }));
const frame: Frame = { x: 100, y: 60, w: 500, h: 400 };
const apart = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r;
const inside = (s: Spot, f: Frame) => s.x - s.r >= f.x - 0.5 && s.x + s.r <= f.x + f.w + 0.5 && s.y - s.r >= f.y - 0.5 && s.y + s.r <= f.y + f.h + 0.5;

test('without positions the places are equal circles in a ring', () => {
  const spots = layoutPlaces(unnamed, frame);
  const [cx, cy] = [frame.x + frame.w / 2, frame.y + frame.h / 2];
  const far = spots.map((s) => Math.hypot(s.x - cx, s.y - cy));
  expect(Math.max(...far) - Math.min(...far)).toBeLessThan(1);
  expect(new Set(spots.map((s) => s.r)).size).toBe(1);
  for (const [i, a] of spots.entries()) { expect(inside(a, frame)).toBe(true); for (const b of spots.slice(i + 1)) expect(apart(a, b)).toBeGreaterThan(4); }
});

test('with positions every circle is as big as its water, and all are inside the frame', () => {
  const spots = layoutPlaces(full.places!, frame);
  const metres = full.places!.map((p) => p.at!);
  for (const [i, s] of spots.entries()) {
    expect(inside(s, frame), full.places![i]!.name).toBe(true);
    expect(s.r).toBeCloseTo(metres[i]!.r === null ? 5 : (metres[i]!.r! / metres[0]!.r!) * spots[0]!.r, 5);
  }
  // North stays up, and one metre is as long across as down.
  const [a, b, c] = [spots[0]!, spots[9]!, spots[6]!];
  expect((b.y - a.y) / (metres[9]!.y - metres[0]!.y)).toBeCloseTo((c.x - a.x) / (metres[6]!.x - metres[0]!.x), 5);
});

/** About as wide as our letters are. */
const wide = (text: string) => text.length * 7.6;
const overlap = (a: Frame, b: Frame) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const SIZES = [[320, 568], [375, 812], [768, 1024], [1280, 800], [812, 375]] as const;
const named = (places: Place[], [w, h]: readonly [number, number]): { spots: Spot[]; names: Name[]; room: Frame } => {
  const { spots, names, room } = layMap(places, w, h, {}, wide);
  return { spots, names: names!, room };
};
const without = (places: Place[]): Place[] => places.map(({ name }) => ({ name }));

test('the names of the places do not touch each other, on any screen', () => {
  const random = scatter(9);
  for (let round = 0; round < 60; round++) for (const size of SIZES) {
    // The made-up places first, then places all over the frame with longer names.
    const places = round === 0 ? full.places! : Array.from({ length: 11 }, (_, i): Place => ({ name: ['Long Reeds', 'Old Bridge', 'Top', 'The Bend', 'Frog Pond', 'Low Bank', 'Two Trees', 'Rushes', 'Flat Rock', 'Mill', 'Far Side'][i]!, at: { x: random() * 600, y: random() * 880, r: 8 + random() * 40 } }));
    const { names } = named(places, size);
    const touching = names.flatMap((a, i) => names.slice(i + 1).filter((b) => overlap(a.box, b.box) > 1).map((b) => `${a.lines.join(' ')} / ${b.lines.join(' ')}`));
    expect(touching, `${size.join(' by ')}, round ${round}`).toEqual([]);
  }
});

test('names keep a space between them, stay clear of the rings round their places, and are never under the words', () => {
  for (const places of [full.places!, without(full.places!)]) for (const size of SIZES) {
    const { spots, names, room } = named(places, size);
    const at = `${size.join(' by ')}, ${places[0]!.at ? 'a map' : 'a ring'}`;
    for (const [i, n] of names.entries()) {
      for (const m of names.slice(i + 1)) expect(overlap({ ...n.box, x: n.box.x - 3, w: n.box.w + 6 }, { ...m.box, x: m.box.x - 3, w: m.box.w + 6 }), `${at}: ${n.lines.join(' ')} and ${m.lines.join(' ')}`).toBeLessThan(1);
      const s = spots[i]!;
      const [near, high] = [Math.max(n.box.x, Math.min(s.x, n.box.x + n.box.w)), Math.max(n.box.y, Math.min(s.y, n.box.y + n.box.h))];
      expect(Math.hypot(near - s.x, high - s.y) - s.r, `${at}: ${n.lines.join(' ')} and its ring`).toBeGreaterThan(10.5);
      expect(inside({ x: n.box.x + n.box.w / 2, y: n.box.y + n.box.h / 2, r: 0 }, room), `${at}: ${n.lines.join(' ')}`).toBe(true);
      expect([n.box.x >= room.x, n.box.y >= room.y - 1, n.box.x + n.box.w <= room.x + room.w, n.box.y + n.box.h <= room.y + room.h + 1], `${at}: ${n.lines.join(' ')} has room`).toEqual([true, true, true, true]);
    }
  }
});

test('in a ring every name is on the outside', () => {
  for (const size of SIZES) {
    const { spots, names } = named(without(full.places!), size);
    const [cx, cy] = [(spots.reduce((s, p) => s + p.x, 0)) / 11, (spots.reduce((s, p) => s + p.y, 0)) / 11];
    for (const [i, { box, lines }] of names.entries()) {
      const s = spots[i]!;
      const [dx, dy] = [box.x + box.w / 2 - s.x, box.y + box.h / 2 - s.y];
      expect(dx * (s.x - cx) + dy * (s.y - cy), `${size.join(' by ')}: ${lines.join(' ')}`).toBeGreaterThan(0);
    }
  }
});

test('in a ring on an upright phone the names at the sides stand level with their circles', () => {
  const long = ['Long Reeds', 'Old Bridge', 'Top', 'The Bend', 'Sandstone', 'Low Bank', 'Two Trees', 'Rushes', 'Waterhole', 'Billabong', 'Far Side'].map((name): Place => ({ name }));
  for (const size of [[360, 740], [375, 812], [390, 844], [412, 915]] as const) {
    const { spots, names } = named(long, size);
    for (const [i, { box, align, lines }] of names.entries()) {
      if (align === 'center') continue;
      const s = spots[i]!;
      // Those at the very top and bottom may stand beside their corner.
      if (Math.abs(s.x - size[0] / 2) < s.r * 3.4) continue;
      expect(Math.abs(box.y + box.h / 2 - s.y), `${size.join(' by ')}: ${lines.join(' ')}`).toBeLessThan(s.r * 0.8);
    }
  }
});

test('the places keep clear of the words, however tall those are, and of the part of the picture below the screen', () => {
  for (const [w, h] of SIZES) for (const under of [0, 60, 100]) for (const words of [200, 260]) for (const kind of [{ named: true, ring: false }, { named: true, ring: true }, { named: false, ring: true }]) {
    const [room, frame] = [mapRoom(w, h + under, { under, words }), mapFrame(w, h + under, { ...kind, under, words })];
    const lowest = h > w ? h - words - 12 : h;
    const at = `${w} by ${h}, ${under} below the screen, words ${words} tall`;
    expect(room.y + room.h, at).toBeLessThanOrEqual(lowest);
    expect(frame.y + frame.h, at).toBeLessThanOrEqual(lowest);
    expect(room.h, at).toBeGreaterThan(120);
  }
});

test('every name is on the page once, on one line or two', () => {
  expect(named(full.places!, [1280, 800]).names.map((n) => n.lines.join(' '))).toEqual(full.places!.map((p) => p.name));
});

test('the empty circle of chapter 6 lies near the middle, and touches none of the places and none of their names', () => {
  // Ten places in one regular row, and one far to the side: names reach into the middle of a small screen.
  const row = ['Far Side', 'Long Reeds', 'Old Bridge', 'Top', 'Fallen Tree', 'Low Bank', 'Two Trees', 'Rushes', 'Waterhole', 'Billabong', 'Mill'].map((name, i): Place => ({ name, at: i === 0 ? { x: 500, y: 0, r: 30 } : { x: (i % 2) * 40, y: i * 80, r: 30 } }));
  for (const places of [unnamed, full.places!, row]) for (const [w, h] of SIZES) {
    const { spots, names, frame: f, room } = layMap(places, w, h, {}, wide);
    const empty = emptySpot(spots, f, names);
    for (const s of spots) expect(apart(s, empty), `${w} by ${h}`).toBeGreaterThan(3);
    for (const { box, lines } of names ?? []) {
      const [x, y] = [Math.max(box.x, Math.min(empty.x, box.x + box.w)), Math.max(box.y, Math.min(empty.y, box.y + box.h))];
      expect(Math.hypot(x - empty.x, y - empty.y) - empty.r, `${w} by ${h}: ${lines.join(' ')}`).toBeGreaterThan(3);
    }
    expect(inside(empty, names ? room : { x: 0, y: 0, w, h }), `${w} by ${h}`).toBe(true);
    if (places !== unnamed) continue;
    expect(empty.x).toBeCloseTo(f.x + f.w / 2, 0);
    expect(empty.y).toBeCloseTo(f.y + f.h / 2, 0);
  }
});
