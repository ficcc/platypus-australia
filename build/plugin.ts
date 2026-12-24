import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import type { DataSource, Sourced } from '../content/schema.ts';
import { checkHeard, type HeardFile } from '../shared/heard.ts';
import { fillPage } from './pages.ts';

const content = <T>(name: string): T => JSON.parse(readFileSync(fileURLToPath(new URL(`../content/${name}.json`, import.meta.url)), 'utf8')) as T;
const VIRTUAL = 'virtual:heard';

/** What the pages gain when the data has weeks, and weeks to guess. */
const gains = ({ weeks, guess }: HeardFile): Record<string, string> => ({
  ...(weeks ? { week: '<p class="note" id="week"></p>' } : {}),
  ...(guess ? { guess: readFileSync(fileURLToPath(new URL('./guess.html', import.meta.url)), 'utf8'), 'card-guess': '<a class="go" href="story.html#guess">Guess the pond</a>' } : {}),
});

/** Fills the pages, and hands the map its data. Another data file is used only when HEARD names it. */
export function pagesPlugin(): Plugin {
  const named = process.env.HEARD;
  const file = named ? JSON.parse(readFileSync(named, 'utf8')) as HeardFile : content<HeardFile>('heard');
  checkHeard(file);
  const heard = { ...file, slots: { ...gains(file), ...file.slots } };
  return {
    name: 'platypus-pages',
    resolveId: (id) => (id === VIRTUAL ? `\0${VIRTUAL}` : undefined),
    // The words are in the pages already.
    load: (id) => (id === `\0${VIRTUAL}` ? `export default ${JSON.stringify({ ...heard, slots: undefined, why: undefined })}` : undefined),
    transformIndexHtml: {
      // Before anything else reads the page: one slot sits inside an attribute.
      order: 'pre',
      handler: (html) => fillPage(html, { heard, sourced: { ...content<Record<string, Sourced>>('parts'), ...content<Record<string, Sourced>>('story') }, sources: content<DataSource[]>('sources') }),
    },
  };
}
