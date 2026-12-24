import { expect, test } from 'vitest';
import { FILL_SECONDS, howFull, stepFill } from '../../site/src/games/fill.ts';

test('ten seconds of rain fill the pond, and it never overflows', () => {
  expect(FILL_SECONDS).toBe(10);
  let level = 0;
  for (let i = 0; i < 60 * FILL_SECONDS - 6; i++) level = stepFill(level, true, 1 / 60);
  expect(level).toBeLessThan(1);
  for (let i = 0; i < 12; i++) level = stepFill(level, true, 1 / 60);
  expect(level).toBe(1);
  expect(stepFill(level, true, 5)).toBe(1);
});

test('without rain the water stays where it is', () => {
  for (const level of [0, 0.4, 1]) { let now = level; for (let i = 0; i < 600; i++) now = stepFill(now, false, 1 / 60); expect(now).toBe(level); }
});

test('the words follow the water: empty, a puddle, climbing, nearly, full', () => {
  const words = [0, 0.02, 0.1, 0.4, 0.75, 0.999, 1].map(howFull);
  expect(words[0]).toBe('The pond is empty.');
  expect(words.at(-1)).toBe('Full again. A good place for a platypus.');
  expect(words.at(-2)).not.toBe(words.at(-1));
  expect(new Set(words).size).toBe(5);
});
