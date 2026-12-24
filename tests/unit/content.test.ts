import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { exactDay, todayInSydney } from '../../shared/dates.ts';
import { LABELS, PARTS, type Sourced } from '../../content/schema.ts';
import { PART_IDS } from '../../site/src/tale.ts';

const read = <T>(name: string) => JSON.parse(readFileSync(`content/${name}.json`, 'utf8')) as T;
const page = (name: string) => readFileSync(`site/${name}.html`, 'utf8');
const whys = (html: string) => [...html.matchAll(/data-why="([^"]*)"/g)].map((m) => m[1]);

/** Every one of the names has at least one fact, and every fact says where it comes from. */
function expectSourced(content: Record<string, Sourced>, names: readonly string[]): void {
  expect(Object.keys(content).sort()).toEqual([...names].sort());
  const ids = Object.values(content).flatMap(({ facts }) => facts.map((f) => f.id));
  expect(new Set(ids).size).toBe(ids.length);
  for (const name of names) {
    expect(content[name]!.facts.length, name).toBeGreaterThan(0);
    for (const f of content[name]!.facts) {
      for (const key of ['id', 'text', 'authors', 'title', 'where'] as const) expect(f[key], `${f.id} ${key}`).toMatch(/\S/);
      expect(f.url, f.id).toMatch(/^https:\/\//);
      expect(LABELS).toContain(f.label);
      if (f.year !== undefined) expect(f.year).toBeGreaterThan(1950);
      expect(exactDay(f.checked), f.id).toBe(f.checked);
      expect(f.checked <= todayInSydney(new Date()), `${f.id} checked in the future`).toBe(true);
    }
  }
}

test('every part of the platypus has a sourced fact', () => { expectSourced(read('parts'), PARTS); });

test('the parts own up to what is drawn', () => {
  const parts = read<Record<string, Sourced>>('parts');
  for (const words of ['fur', 'colours', 'pond']) expect(parts.fur!.ours).toContain(words);
  expect(parts.bill!.ours).toContain('sparks');
});

test('every part of the story that says how we know has a sourced fact, in order', () => {
  const said = whys(page('story'));
  expect(said.length).toBeGreaterThan(0);
  expectSourced(read('story'), said as string[]);
  expect(said).toEqual(PART_IDS.filter((id) => (said as string[]).includes(id)));
});

test('the chapters own up to what is drawn', () => {
  const story = read<Record<string, Sourced>>('story');
  for (const id of PART_IDS) if (id in story && id !== 'end') expect(story[id]!.ours, id).toMatch(/\S/);
});

test('the front page says how we know every part, in order', () => { expect(whys(page('index'))).toEqual([...PARTS]); });

test('there are seven chapter pictures, and no two are the same', () => {
  const names = readdirSync('site/src/front/cards').filter((f) => f.endsWith('.svg'));
  expect(names.sort()).toEqual(['dry', 'find', 'home', 'rain', 'silence', 'wander', 'zoo'].map((n) => `${n}.svg`));
  expect(new Set(names.map((f) => readFileSync(`site/src/front/cards/${f}`, 'utf8'))).size).toBe(7);
  for (const name of names) expect(page('index')).toContain(`./src/front/cards/${name}`);
});

test('the pages use curly apostrophes', () => {
  for (const name of ['index', 'story', 'sources']) expect(page(name).replace(/<[^>]*>/g, ''), name).not.toMatch(/\w'\w/);
});
