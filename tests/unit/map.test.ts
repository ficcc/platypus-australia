import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import type { HeardFile, Place } from '../../shared/heard.ts';
import { emptySpot, layoutPlaces, mapFrame, mapRoom, nameSpots, type Frame, type Name, type Spot } from '../../site/src/draw/map.ts';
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
  const spots = layoutPlaces(places, mapFrame(w, h, { named: true, ring: !places[0]!.at }));
  const room = mapRoom(w, h);
  return { spots, names: nameSpots(spots, places.map((p) => p.name), wide, room), room };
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

test('every name is on the page once, on one line or two', () => {
  expect(named(full.places!, [1280, 800]).names.map((n) => n.lines.join(' '))).toEqual(full.places!.map((p) => p.name));
});

test('the empty circle of chapter 6 lies near the middle, and touches none of the places', () => {
  for (const places of [unnamed, full.places!]) for (const [w, h] of SIZES) {
    const f = mapFrame(w, h, { named: places !== unnamed, ring: places === unnamed });
    const spots = layoutPlaces(places, f);
    const empty = emptySpot(spots, f);
    for (const s of spots) expect(apart(s, empty), `${w} by ${h}`).toBeGreaterThan(3);
    expect(inside(empty, { x: 0, y: 0, w, h })).toBe(true);
    if (places !== unnamed) continue;
    expect(empty.x).toBeCloseTo(f.x + f.w / 2, 0);
    expect(empty.y).toBeCloseTo(f.y + f.h / 2, 0);
  }
});
