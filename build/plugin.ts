import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import type { DataSource, Sourced } from '../content/schema.ts';
import type { HeardFile } from '../shared/heard.ts';
import { fillPage } from './pages.ts';

const content = <T>(name: string): T => JSON.parse(readFileSync(fileURLToPath(new URL(`../content/${name}.json`, import.meta.url)), 'utf8')) as T;
const VIRTUAL = 'virtual:heard';

/** Fills the pages, and hands the map its data. Another data file is used only when HEARD names it. */
export function pagesPlugin(): Plugin {
  const named = process.env.HEARD;
  const heard = named ? JSON.parse(readFileSync(named, 'utf8')) as HeardFile : content<HeardFile>('heard');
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
