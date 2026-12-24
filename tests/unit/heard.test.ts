import { existsSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { checkHeard, firstWeeks, heardAt, topPlace, total, weekAt, type HeardFile } from '../../shared/heard.ts';

const read = (path: string) => JSON.parse(readFileSync(path, 'utf8')) as HeardFile;
const full = read('tests/fixtures/heard-full.json');
const counts = read('tests/fixtures/heard-counts.json');
const weeks = full.weeks!;
const bad = (change: (file: HeardFile) => void): HeardFile => { const file = structuredClone(full); change(file); return file; };

test('the committed site has no data in it, until its authors have said yes in writing', () => {
  if (!readFileSync('SOURCES.md', 'utf8').includes('Written permission:')) expect(read('content/heard.json')).toEqual({ mode: 'none' });
});

test('the data for the tests is made up', () => {
  for (const file of [full, counts]) {
    expect(file.places!.map((p) => p.name)).toEqual([...'ABCDEFGHIJK'].map((c) => `Place ${c}`));
    expect(file.weeks!.every((w) => w.from.startsWith('2001-'))).toBe(true);
  }
  expect(counts.places!.some((p) => p.at)).toBe(false);
});

test('weeks follow the scroll', () => {
  expect(weekAt(0, weeks)).toBe(0);
  expect(weekAt(0.12, weeks)).toBe(0);
  expect(weekAt(0.95, weeks)).toBe(weeks.length - 1);
  expect(weekAt(1, weeks)).toBe(weeks.length - 1);
  const all = Array.from({ length: 1001 }, (_, i) => weekAt(i / 1000, weeks));
  expect(all).toEqual([...all].sort((a, b) => a - b));
  // Every week gets its turn, and all turns are about as long.
  const turns = weeks.map((_, w) => all.filter((v, i) => v === w && i >= 120 && i <= 950).length);
  expect(Math.max(...turns) - Math.min(...turns)).toBeLessThanOrEqual(2);
});

test('the sums of a week', () => {
  const week = { from: '2001-01-07', counts: [0, 4, 9, 0, 1] };
  expect([topPlace(week), heardAt(week), total(week)]).toEqual([2, 3, 14]);
  expect(firstWeeks([week, { from: '2001-01-14', counts: [3, 0, 0, 0, 2] }])).toEqual([1, 0, 0, -1, 0]);
});

test('good data passes', () => { for (const file of [full, counts, { mode: 'none' } as HeardFile]) expect(() => checkHeard(file)).not.toThrow(); });

test.each([
  ['a week of the wrong length', bad((f) => { f.weeks![3]!.counts.pop(); }), /counts for/],
  ['a place without a name', bad((f) => { f.places![2]!.name = ' '; }), /no name/],
  ['two places with one name', bad((f) => { f.places![2]!.name = f.places![1]!.name; }), /same name/],
  ['some places without a position', bad((f) => { delete f.places![2]!.at; }), /position/],
  ['a week that does not start on a Sunday', bad((f) => { f.weeks![2]!.from = '2001-01-22'; }), /week after/],
  ['weeks in the wrong order', bad((f) => { f.weeks!.reverse(); }), /week after/],
  ['a week in which nobody heard him', bad((f) => { f.weeks![2]!.counts.fill(0); }), /nobody heard/],
  ['a count below nothing', bad((f) => { f.weeks![2]!.counts[0] = -1; }), /counts for/],
  ['an unknown week to guess', bad((f) => { f.guess = ['2002-01-06']; }), /no week/],
  ['the first week to guess', bad((f) => { f.guess = [f.weeks![0]!.from]; }), /week before/],
  ['a guess with the same answer as the week before', bad((f) => { f.guess = [f.weeks![1]!.from]; }), /same place/],
  ['a week to guess with two favourites', bad((f) => { const w = f.weeks!.find((v) => v.from === f.guess![0])!; w.counts[0] = Math.max(...w.counts); }), /two places/],
  ['an unknown still week', bad((f) => { f.stills = ['2002-01-06']; }), /no week/],
  ['an unknown neighbour', bad((f) => { f.neighbour = 'Place Z'; }), /neighbour/],
  ['positions that the file says it does not have', { ...full, mode: 'counts' } as HeardFile, /position/],
  ['a source for data that is not there', { mode: 'none', sources: [{ id: 'a', name: 'A', use: 'B', credit: 'C', url: 'https://example.org' }] } as HeardFile, /has data/],
  ['data in a file that says it has none', { ...full, mode: 'none' } as HeardFile, /has data/],
])('%s is refused', (_, file, why) => { expect(() => checkHeard(file)).toThrow(why); });

const allowed = existsSync('SOURCES.md') && readFileSync('SOURCES.md', 'utf8').includes('Written permission:');
test.skipIf(allowed)('until the study’s authors have said yes, none of their data is in the site', () => {
  expect(JSON.parse(readFileSync('content/heard.json', 'utf8'))).toEqual({ mode: 'none' });
});
