import { expect, test } from 'vitest';
import { fillPage } from '../../build/pages.ts';
import type { DataSource, Fact } from '../../content/schema.ts';

const fact: Fact = { id: 'a', text: 'Ponds shrink.', authors: 'Someone', year: 2020, title: 'A title', url: 'https://example.org/a', where: 'Page 1', label: 'News report', checked: '2026-12-25' };
const none = { heard: { mode: 'none' as const }, sourced: { dry: { facts: [fact], ours: 'The pond is our drawing.' } }, sources: [] };

test('a slot keeps its own words when there is no data', () =>
  expect(fillPage('<!--heard:walk--><p>A</p><!--/heard:walk-->', none)).toBe('<p>A</p>'));

test('data replaces the slot, and only that slot', () =>
  expect(fillPage('<!--heard:walk-->A<!--/heard:walk-->B', { ...none, heard: { mode: 'full', slots: { walk: '<p>C</p>' } } })).toBe('<p>C</p>B'));

test('data can bring words with a dollar sign, or empty a slot', () => {
  expect(fillPage('<!--heard:walk-->A<!--/heard:walk-->', { ...none, heard: { mode: 'full', slots: { walk: "$&$'" } } })).toBe("$&$'");
  expect(fillPage('<!--heard:walk-->A<!--/heard:walk-->', { ...none, heard: { mode: 'full', slots: { walk: '' } } })).toBe('');
});

test('a why becomes a closed panel with its links and what we made up', () => {
  const html = fillPage('<div data-why="dry"></div>', none);
  expect(html).toContain('<details class="why"><summary>How do we know?</summary>');
  expect(html).toContain('Ponds shrink. <a href="https://example.org/a">Someone, 2020: A title</a>');
  expect(html).toContain('The pond is our drawing.');
});

test('a panel gives the first half of a long title, and the link gives the rest', () => {
  const html = fillPage('<div data-why="dry"></div>', { ...none, sourced: { dry: { facts: [{ ...fact, title: 'Rescue and return: movement ecology of platypuses' }] } } });
  expect(html).toContain('>Someone, 2020: Rescue and return</a>');
});

test('data can bring its own why, inside its own slot', () => {
  const heard = { mode: 'full' as const, slots: { game: '<div data-why="guess"></div>' }, why: { guess: { facts: [{ ...fact, title: 'From the data' }] } } };
  expect(fillPage('<!--heard:game--><!--/heard:game-->', { ...none, heard })).toContain('From the data');
});

test('letters that mean something in HTML are written out', () => {
  const html = fillPage('<div data-why="dry"></div>', { ...none, sourced: { dry: { facts: [{ ...fact, title: 'A & <b>' }] } } });
  expect(html).toContain('A &amp; &lt;b&gt;');
});

test('an unknown why or an unclosed slot stops the build', () => {
  expect(() => fillPage('<div data-why="nope"></div>', none)).toThrow('nope');
  expect(() => fillPage('<!--heard:walk-->A', none)).toThrow('walk');
});

test('data for a slot that no page has stops nothing here', () =>
  expect(fillPage('A', { ...none, heard: { mode: 'full', slots: { elsewhere: 'x' } } })).toBe('A'));

const source: DataSource = { id: 'someone', name: 'Someone', use: 'They look at ponds.', credit: 'Someone & Sons.', url: 'https://example.org/' };
const [other, again]: Fact[] = [
  { ...fact, id: 'b', text: 'Ponds fill.', url: 'https://example.org/b', title: 'Another: with all of its title', year: undefined, where: 'Page 2', checked: '2026-12-20' },
  { ...fact, id: 'c', text: 'Rain falls.', where: 'Page 3' },
];
const told = { ...none, sourced: { dry: { facts: [fact, other!] }, rain: { facts: [again!] } }, sources: [source] };

test('a source has each of its pages once, with everything it told us and where it says so', () => {
  const html = fillPage('<div data-sources></div>', told);
  expect(html).toContain('<article class="fact" id="source-someone"><h3>Someone</h3>');
  expect(html).toContain('Someone &amp; Sons.');
  for (const link of ['<a href="https://example.org/a">A title</a>', '<a href="https://example.org/b">Another: with all of its title</a>']) expect(html.split(link)).toHaveLength(2);
  // What one page says stays together.
  expect(['Ponds shrink.', 'Page 1', 'Rain falls.', 'Page 3', 'Ponds fill.', 'Page 2'].map((words) => html.indexOf(words))).toEqual([...['Ponds shrink.', 'Page 1', 'Rain falls.', 'Page 3', 'Ponds fill.', 'Page 2'].map((words) => html.indexOf(words))].sort((a, b) => a - b));
  expect(html).not.toContain('undefined');
});

test('what two panels both say is there once', () => {
  const html = fillPage('<div data-sources></div>', { ...told, sourced: { dry: { facts: [fact] }, rain: { facts: [{ ...fact, id: 'again' }] } } });
  expect(html.split('Ponds shrink.')).toHaveLength(2);
});

test('a fact that nobody on the sources page told us stops the build', () =>
  expect(() => fillPage('<div data-sources></div>', { ...told, sources: [{ ...source, url: 'https://example.org/b' }] })).toThrow('https://example.org/a'));

test('data brings its own source, right after the study, and only the facts that are on the pages', () => {
  const heard = { mode: 'full' as const, sources: [{ ...source, id: 'data', name: 'The data', url: 'https://example.org/data' }], why: { rain: { facts: [{ ...fact, id: 'd', text: 'From the data.', url: 'https://example.org/data' }] } } };
  const last = { ...source, id: 'last', url: 'https://example.com/' };
  const html = fillPage('<div data-sources></div>', { ...told, heard, sources: [{ ...source, url: 'https://example.org/a' }, { ...source, id: 'b', url: 'https://example.org/b' }, last] });
  expect([...html.matchAll(/id="source-([a-z]+)"/g)].map((m) => m[1])).toEqual(['someone', 'data', 'b', 'last']);
  expect(html).toContain('From the data.');
  expect(html).not.toContain('Rain falls.');
});

test('a page can say since when every fact has been checked', () =>
  expect(fillPage('<span data-checked></span>', told)).toBe('20 December 2026'));
