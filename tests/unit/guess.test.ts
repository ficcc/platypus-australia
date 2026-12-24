import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import type { HeardFile } from '../../shared/heard.ts';
import { roundsFrom } from '../../site/src/games/guess.ts';

const full = JSON.parse(readFileSync('tests/fixtures/heard-full.json', 'utf8')) as Required<HeardFile>;
const nameOf = (file: HeardFile) => (i: number) => file.places![i]!.name;

test('each round has the week before it, the week itself, and the place that heard him most in it', () => {
  const rounds = roundsFrom(full);
  expect(rounds.map((r) => r.week.from)).toEqual(full.guess);
  for (const { before, week, answer } of rounds) {
    expect(Date.parse(week.from) - Date.parse(before.from)).toBe(7 * 86_400_000);
    expect(week.counts[answer]).toBe(Math.max(...week.counts));
    expect(before.counts[answer]).toBeLessThan(Math.max(...before.counts));
  }
  expect(rounds.map((r) => nameOf(full)(r.answer))).toEqual(['Place D', 'Place C', 'Place I', 'Place B', 'Place G']);
});

test('the choices are the answer, the favourite of the week before and the quietest of the rest, by name', () => {
  const names = (file: HeardFile) => roundsFrom(file).map((r) => r.choices.map(nameOf(file)).join(', '));
  const expected = ['Place A, Place C, Place D', 'Place C, Place D, Place F', 'Place C, Place H, Place I', 'Place B, Place D, Place J', 'Place C, Place G, Place K'];
  expect(names(full)).toEqual(expected);
  // Whatever order the places come in.
  const turned: HeardFile = { ...full, places: full.places.toReversed(), weeks: full.weeks.map((w) => ({ ...w, counts: w.counts.toReversed() })) };
  expect(names(turned)).toEqual(expected);
});

test('the answer is not always in the same spot', () => {
  const spots = roundsFrom(full).map((r) => r.choices.indexOf(r.answer));
  expect(new Set(spots).size).toBeGreaterThan(1);
});
