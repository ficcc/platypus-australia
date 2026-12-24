import type { DataSource, Fact, Sourced } from '../content/schema.ts';
import type { HeardFile } from '../shared/heard.ts';

export interface Given { heard: HeardFile; sourced: Record<string, Sourced>; sources: DataSource[] }

const LETTERS: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const plain = (text: string): string => text.replace(/[&<>"]/g, (c) => LETTERS[c]!);

/** In a panel the first half of a study's long title is enough. The sources page has all of it. */
const factLine = (f: Fact): string =>
  `<p>${plain(f.text)} <a href="${plain(f.url)}">${plain(`${f.authors}${f.year ? `, ${f.year}` : ''}: ${f.title.split(': ')[0]!}`)}</a></p>`;

/** The "How do we know?" panel. Made when the site is built, so it needs no JavaScript. */
function whyPanel({ facts, ours }: Sourced): string {
  return `<details class="why"><summary>How do we know?</summary><div>${facts.map(factLine).join('')}${ours ? `<p>${plain(ours)}</p>` : ''}</div></details>`;
}

const sourceItem = (s: DataSource): string =>
  `<article class="fact" id="source-${s.id}"><h3>${plain(s.name)}</h3><div><p>${plain(s.use)}</p><p class="small">${plain(s.credit)} ${plain(s.terms)} <a href="${plain(s.url)}">Visit the page</a></p></div></article>`;

/** Fills a page: first the slots that the study's data may replace, then the panels, some of which come inside a slot. */
export function fillPage(html: string, { heard, sourced, sources }: Given): string {
  const whys: Record<string, Sourced> = { ...sourced, ...heard.why };
  const filled = html.replace(/<!--heard:([a-z-]+)-->(?:([\s\S]*?)<!--\/heard:\1-->)?/g, (all, name: string, own: string | undefined) => {
    if (own === undefined) throw new Error(`the slot ${name} is not closed: ${all}`);
    return heard.slots?.[name] ?? own;
  });
  return filled
    .replace(/<div data-why="([^"]*)"><\/div>/g, (_, name: string) => {
      const why = whys[name];
      if (!why) throw new Error(`nothing says how we know ${name}`);
      return whyPanel(why);
    })
    .replace(/<div data-sources><\/div>/g, () => sources.map(sourceItem).join(''));
}
