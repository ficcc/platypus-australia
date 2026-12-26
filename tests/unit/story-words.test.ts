import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { CHAPTERS, isGame, PART_IDS, type PartId } from '../../site/src/tale.ts';

/* Reads the pages themselves, so that a changed sentence is held against the numbers in the study. */
const study = JSON.parse(readFileSync('content/study.json', 'utf8')) as typeof import('../../content/study.json');
/** A page as it is without the study’s data. */
const page = (name: string) => readFileSync(`site/${name}.html`, 'utf8').replace(/<!--\/?heard:[a-z-]+-->/g, '');
const [story, front, sources] = [page('story'), page('index'), page('sources')];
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

test('the story is about our platypus from its first sentence on, and asks after him when he has gone', () => {
  expect(beatsOf('dry')[0]!.text).toMatch(/^Our platypus lives in the ponds here\. /);
  expect(beatsOf('find')[0]!.text).toMatch(/ Is he one of them\? We don’t know\.$/);
});

const monthOf = (day: string) => Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7));
test('chapters 2 and 4 agree on how many came home, and when', () => {
  const back = study.home.back;
  expect(says('zoo')).toContain(`${capital(inWords(study.rescue.caught - back))} never made it home.`);
  expect(says('zoo')).toContain(`The other ${inWords(back)} all got heavier.`);
  expect(beatsOf('home')[1]!.title).toBe(`${longDay(study.home.from).replace(/^\d+ /, '')}.`);
  expect(study.home.to.slice(0, 7)).toBe(study.home.from.slice(0, 7));
  const away = monthOf(study.home.from) - monthOf(study.rescue.day);
  expect(beatsOf('home')[1]!.text).toBe(`All ${inWords(back)} go home. He is let go where he was caught ${inWords(away)} months ago. That same day, a listening post hears him.`);
});

test('chapters 5 and 6 have the study’s places, its last day and those who were still heard', () => {
  expect(says('wander')).toContain(`${capital(inWords(study.places.count))} places have something listening for his tag.`);
  expect(plain(partOf('wander'))).toContain(`${capital(inWords(study.places.count))} circles for ${inWords(study.places.count)} places. This is not a map.`);
  // Why he moves so much is asked right after it is said.
  expect(beatsOf('wander').map((b) => b.title)).toEqual(['This is where he lives.', 'He gets about.', 'But why?', 'Not everyone roams.']);
  expect(beatsOf('wander')[2]!.text).toBe('Maybe he is looking for a mate. Maybe he is guarding his home. Nobody is sure.');
  expect(beatsOf('silence')[0]!.title).toBe(`${longDay(study.silence.last)}.`);
  expect(says('silence')).toContain(`${capital(inWords(study.silence.stillHeard))} females were still heard in ${longDay(study.silence.others).split(' ')[1]}.`);
  expect(study.silence.others > study.silence.last).toBe(true);
});

test('chapter 7 has the year and the number of platypuses of those who count them', () => {
  expect(beatsOf('find')[0]!.title).toBe('Platypuses still live there.');
  expect(says('find')).toContain(`In ${study.now.year}, about ${study.now.about} of them.`);
  expect(beatsOf('find')[1]).toMatchObject({ title: 'What would you look for?', text: 'Three small humps, a smooth swim, and a ring on the water when it dives.' });
});

test('the end says what to do, and where to go next', () => {
  expect(says('end')).toBe('If you ever see one, stay still, stay quiet, and tell the people who count them.');
  const doors = [...partOf('end').split('<nav')[0]!.matchAll(/<a[^>]* href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map((m) => [m[2], m[1]]);
  expect(doors).toEqual([
    ['Tell the platy-project', 'https://www.acf.org.au/platy-project'],
    ['Meet a whale', 'https://ficcc.github.io/humpbacks-australia/'],
    ['Meet a wombat', 'https://ficcc.github.io/wombat-australia/'],
    ['All our animals', 'https://ficcc.github.io/bush-and-burrow/'],
    ['Back to the chapters', 'index.html#chapters'],
  ]);
});

test('the whole story is on the page. The guessing game comes with the study’s data', () => {
  expect(parts.map((p) => p.id)).toEqual(PART_IDS.filter((id) => id !== 'guess'));
});

test('the tag is one that people cannot hear', () => { expect(study.tag.kHz).toBeGreaterThan(study.hearing.kHz * 2); });

test('the front page has the study’s numbers', () => {
  expect(plain(front)).toContain(`${inWords(study.rescue.caught)} of them had to be rescued`);
  expect(plain(front)).toContain(`${capital(inWords(study.places.count))} places, and he visits them all.`);
});

test('the short texts say no more than the sources in their panels', () => {
  const panels = { ...JSON.parse(readFileSync('content/parts.json', 'utf8')), ...JSON.parse(readFileSync('content/story.json', 'utf8')) } as Record<string, { facts: { text: string }[]; ours?: string }>;
  const card = (part: string) => plain(new RegExp(`<li data-part="${part}"[^>]*>.*?</h2><p>(.*?)</p>`).exec(front)![1]!);
  // The words that matter are the same in both.
  for (const [panel, text, words] of [
    ['fur', card('fur'), 'very warm'],
    ['spur', card('spur'), 'only males have big ones'],
    ['tail', card('tail'), 'more than half of all the'],
    ['zoo', says('zoo'), 'is thought to have died'],
    ['hunt', plain(partOf('hunt')), 'looks for food under water'],
    ['home', says('home'), 'listening post'],
    ['wander', says('wander'), 'looking for a mate'],
    ['wander', says('wander'), 'guarding his home'],
  ] as const) {
    expect(text.toLowerCase(), panel).toContain(words);
    expect(panels[panel]!.facts.map((f) => f.text.toLowerCase()).join(' '), panel).toContain(words);
  }
  // The picture of the hunt is light until it starts.
  expect(plain(partOf('hunt'))).not.toContain('dark');
  // The first two pictures have seven platypuses, and the panels say which one is ours.
  for (const id of ['dry', 'zoo']) expect(panels[id]!.ours, id).toContain('The yellow rings are round our platypus.');
  // Nobody we have read says that he has gone, or that he is still there.
  expect(panels.find!.ours).toContain(`does not say if our platypus is one of the ${study.now.about}`);
  // Without the study’s data every place shines in chapter 6, which is not what was heard.
  expect(panels.silence!.ours).toContain('does not show which of them heard him last');
});

test('the sources page has the days on which the sources disagree', () => {
  const says = plain(sources);
  const day = (d: string) => longDay(d).replace(/ \d{4}$/, '');
  expect(says).toContain(`from ${Number(study.home.from.slice(8))} to ${longDay(study.home.to)}`);
  expect(says).toContain(`all ${inWords(study.home.back)} are heard on ${day(study.disputed.table)}`);
  expect(says).toContain(`on ${day(study.disputed.news)} that ${inWords(study.disputed.before)} had gone back the day before`);
  // Which is why the story gives only the month.
  expect(new Set([study.home.from, study.home.to].map((d) => d.slice(0, 7))).size).toBe(1);
  expect(study.disputed.table < study.disputed.news && study.disputed.news < study.home.from).toBe(true);
  expect(says).toContain(`So this site says only: ${inWords(study.rescue.caught - study.home.back)} never made it home.`);
});

const known = Object.values(study).flatMap((s) => Object.entries(s).filter(([key]) => key !== 'checked').flatMap(([, v]) => v)).flatMap((v) => (typeof v === 'number' ? [String(v)] : /^\d{4}-\d\d-\d\d$/.test(String(v)) ? longDay(String(v)).split(' ') : []));
const numbersIn = (text: string) => text.replace(/\b(\d),(\d{3})\b/g, '$1$2').match(/\d+/g) ?? [];
test('every number in the pages is one we can point to', () => {
  // The numbers of the seven chapters.
  const chapters = CHAPTERS.map((_, i) => String(i + 1));
  for (const page of [front, story, sources]) {
    expect(numbersIn(plain(page.slice(page.indexOf('<main')))).filter((n) => !known.includes(n) && !chapters.includes(n))).toEqual([]);
  }
});

test('every number in the sources’ panels is one we can point to', () => {
  for (const file of ['parts', 'story']) {
    const panels = JSON.parse(readFileSync(`content/${file}.json`, 'utf8')) as Record<string, { facts: { id: string; text: string }[]; ours?: string }>;
    for (const [name, { facts, ours = '' }] of Object.entries(panels)) for (const { id, text } of [...facts, { id: `${name}, what is ours`, text: ours }]) {
      // Scientists call him M5. That is a name, not a number.
      expect(numbersIn(text.replaceAll('M5', '')).filter((n) => !known.includes(n)), `${id}: ${text}`).toEqual([]);
    }
  }
});
