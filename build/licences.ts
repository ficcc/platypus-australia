import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';

/** What others made and the site carries with it. The lettering says who made it inside its own files, not in the licence beside them. */
const CARRIED = [
  { what: 'Source Serif 4, the lettering of the headings', from: '@fontsource/source-serif-4', by: '© 2014 - 2021 Adobe Systems Incorporated (http://www.adobe.com/), with Reserved Font Name ‘Source’.' },
  { what: 'Source Sans 3, the lettering of the text', from: '@fontsource/source-sans-3', by: '© 2023 Adobe (http://www.adobe.com/), with Reserved Font Name ‘Source’.' },
  { what: 'three.js, which draws the 3D platypus', from: 'three' },
];

export const licences = (): string => `${CARRIED.map(({ what, from, by }) => {
  const own = readFileSync(fileURLToPath(new URL(`../node_modules/${from}/LICENSE`, import.meta.url)), 'utf8').trim();
  // The first line of a font package's licence names nobody who made the font.
  return `${what}\n\n${by ? `${by}\n${own.slice(own.indexOf('\n') + 1).trimStart()}` : own}`;
}).join(`\n\n\n${'='.repeat(60)}\n\n`)}\n`;

/** Puts the licences beside the pages, as licences.txt. */
export const licencesPlugin = (): Plugin => ({
  name: 'platypus-licences',
  apply: 'build',
  generateBundle() { this.emitFile({ type: 'asset', fileName: 'licences.txt', source: licences() }); },
});
