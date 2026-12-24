import './fonts.ts';
import './styles.css';
import './tale.css';
import './games.css';
import { mountChapters } from './chapters.ts';
import { byId } from './dom.ts';
import { mountFrames } from './frames.ts';
import { mountStory } from './story.ts';

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const story = mountStory(calm);
const frames = mountFrames(story);
mountChapters(story, frames, calm);
// The games come by themselves, so the first words do not wait for them.
void import('./games/games.ts')
  .then(({ mountGames }) => mountGames(story, frames, calm))
  .catch((problem: unknown) => { console.warn(problem); story.broken(); })
  .finally(() => { byId('tale').dataset.ready = 'true'; });
