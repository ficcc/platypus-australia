import './fonts.ts';
import './styles.css';
import './tale.css';
import { mountChapters } from './chapters.ts';
import { byId } from './dom.ts';
import { mountStory } from './story.ts';

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const story = mountStory(calm);
mountChapters(story, calm);
byId('tale').dataset.ready = 'true';
