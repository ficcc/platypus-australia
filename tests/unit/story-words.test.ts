import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { CHAPTERS, isGame, PART_IDS, type PartId } from '../../site/src/tale.ts';

/* Reads the pages themselves, so that a changed sentence is held against the numbers in the study. */
const study = JSON.parse(readFileSync('content/study.json', 'utf8')) as typeof import('../../content/study.json');
const story = readFileSync('site/story.html', 'utf8');
const front = readFileSync('site/index.html', 'utf8');
const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const parts = [...story.matchAll(/data-part="([a-z]+)" style="--tall: (\d+)"/g)].map((m) => ({ id: m[1] as PartId, tall: Number(m[2]), from: m.index }));
const partOf = (id: PartId) => { const i = parts.findIndex((p) => p.id === id); return story.slice(parts[i]!.from, parts[i + 1]?.from).split('<div class="foot"')[0]!; };
const beatsOf = (id: PartId) => [...partOf(id).matchAll(/class="beat[^"]*" data-at="([\d.]+)"[^>]*><h3>(.*?)<\/h3>(?:<p>(.*?)<\/p>)?/g)].map((m) => ({ at: Number(m[1]), title: plain(m[2]!), text: plain(m[3] ?? '') }));
const says = (id: PartId) => beatsOf(id).map((b) => `${b.title} ${b.text}`).join(' ');

const WORDS = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven'];
const inWords = (n: number) => WORDS[n]!;
const capital = (word: string) => word[0]!.toUpperCase() + word.slice(1);
const longDay = (day: string) => new Date(`${day}T00:00Z`).toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

test('the parts are in the order of the story, and each starts with words', () => {
  expect(parts.length).toBeGreaterThan(0);
  const order = parts.map((p) => PART_IDS.indexOf(p.id));
  expect(order).toEqual([...order].sort((a, b) => a - b));
  for (const { id } of parts) if (!isGame(id)) expect(beatsOf(id)[0]?.at, id).toBe(0);
});

test('every sentence holds for at least half a screen, and no part is shorter than one', () => {
  for (const { id, tall } of parts) {
    expect(tall, id).toBeGreaterThan(100);
    if (!isGame(id)) [...beatsOf(id).map((b) => b.at), 1].slice(1).forEach((end, i) => expect((end - beatsOf(id)[i]!.at) * (tall - 100), `${id} ${i}`).toBeGreaterThanOrEqual(49.9));
  }
});

test('the bar, the chapter names and the cards on the front page agree', () => {
  CHAPTERS.forEach(({ id, name }, i) => {
    expect(story).toContain(`<a href="#${id}" aria-label="Chapter ${i + 1}: ${name}"><span>${i + 1}</span></a>`);
    expect(front).toContain(`<a href="story.html#${id}">${i + 1}. ${name}</a>`);
    if (!parts.some((p) => p.id === id)) return;
    expect(story).toContain(`<h2 id="${id}-name">${i + 1}. ${name}</h2>`);
    expect(partOf(id)).toContain(`data-chapter="${i + 1}. ${name}"`);
  });
});

test('chapter 1 has the study’s day and numbers', () => {
  expect(beatsOf('dry')[2]!.title).toBe(`${longDay(study.rescue.day)}.`);
  expect(says('dry')).toContain(`They find ${inWords(study.rescue.caught)}.`);
  expect(says('dry')).toContain(`${capital(inWords(study.drought.died))} platypuses have already died.`);
});

test('chapters 2 and 4 agree on how many came home, and when', () => {
  const back = study.home.back;
  expect(says('zoo')).toContain(`${capital(inWords(study.rescue.caught - back))} never made it home.`);
  expect(says('zoo')).toContain(`The other ${inWords(back)} all got heavier.`);
  expect(beatsOf('home')[1]!.title).toBe(`${longDay(study.home.from).replace(/^\d+ /, '')}.`);
  expect(study.home.to.slice(0, 7)).toBe(study.home.from.slice(0, 7));
  expect(says('home')).toContain(`${capital(inWords(back))} of them go back to the ponds they came from. Our platypus is one of the ${inWords(back)}.`);
});

test('the tag is one that people cannot hear', () => { expect(study.tag.kHz).toBeGreaterThan(study.hearing.kHz * 2); });

test('the front page has the study’s numbers', () => {
  expect(plain(front)).toContain(`${inWords(study.rescue.caught)} of them had to be rescued`);
  expect(plain(front)).toContain(`${capital(inWords(study.places.count))} places, and he visits them all.`);
});

test('every number in the pages is one we can point to', () => {
  const known = [...Object.values(study).flatMap((s) => Object.values(s).flat()).flatMap((v) => (typeof v === 'number' ? [String(v)] : /^\d{4}-\d\d-\d\d$/.test(String(v)) ? longDay(String(v)).split(' ') : []))];
  // The numbers of the seven chapters.
  const chapters = CHAPTERS.map((_, i) => String(i + 1));
  for (const page of [front, story]) {
    const found = plain(page.slice(page.indexOf('<main'))).replace(/\b(\d),(\d{3})\b/g, '$1$2').match(/\d+/g) ?? [];
    expect(found.filter((n) => !known.includes(n) && !chapters.includes(n))).toEqual([]);
  }
});
