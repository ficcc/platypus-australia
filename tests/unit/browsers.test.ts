import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

/* Phones and tablets that stopped being updated in 2022 still get handed down to children. tests/e2e/old-browsers.spec.ts looks at the pages as they see them. */
const files = (end: string) => readdirSync('site/src', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith(end)).map((f) => ({ name: f, text: readFileSync(`site/src/${f}`, 'utf8') }));
const using = (end: string, newer: RegExp) => files(end).flatMap(({ name, text }) => (text.match(newer) ?? []).map((found) => `${name}: ${found}`));

test('the pages use nothing that tablets from before 2023 are missing', () => {
  expect(files('.ts').length).toBeGreaterThan(3);
  expect(using('.ts', /\.(toSorted|toReversed|toSpliced|findLast|findLastIndex|roundRect)\(|\b(Object|Map)\.groupBy\(|\b(translate|rotate|scale):\$\{|style\.(translate|rotate|scale)\b/g)).toEqual([]);
});

test('the styles need nothing that browsers from 2022 do not know', () => {
  expect(files('.css').length).toBeGreaterThan(3);
  expect(using('.css', /:has\(|@media[^{]*[<>]|[;{ ](translate|rotate|scale): [^;}]*/g)).toEqual([]);
  // The height of a phone's screen with its address bar is asked for in one place, which has an answer for the others too.
  expect(using('.css', /[\d.][sld]v[hw]\b/g)).toEqual(['styles.css: 1svh', 'styles.css: 1svh', 'styles.css: 1lvh']);
});
