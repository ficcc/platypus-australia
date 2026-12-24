import { expect, test } from 'vitest';
import { fillPage } from '../../build/pages.ts';
import type { Fact } from '../../content/schema.ts';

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
