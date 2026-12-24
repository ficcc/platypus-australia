import './fonts.ts';
import './styles.css';
import './front.css';
import { byId, el } from './dom.ts';
import { mountExplore } from './front/explore.ts';
import { graphicsFor } from './front/graphics.ts';
import { STACKED } from './front/screen.ts';
import { mountSpin } from './front/spin.ts';

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const explore = mountExplore(calm);

const canvas = el('canvas', { id: 'pond', role: 'img', tabindex: '0', 'aria-label': 'A platypus in 3D. The left and right arrow keys spin it.' });
/** The part of the stage that words lie on. */
const covered = () => {
  const [stage, words] = [byId('pond-stage'), document.querySelector('#parts li.on') ?? byId('intro')].map((e) => e.getBoundingClientRect()) as [DOMRect, DOMRect];
  return { right: STACKED.matches ? 0 : (words.right - stage.left + 24) / stage.width, top: (words.top - stage.top) / stage.height, bottom: (words.bottom - stage.top) / stage.height };
};
const without = () => { explore.detach(); canvas.remove(); };
// Asked for here, so a device without 3D never has to fetch the code for it.
const graphics = graphicsFor(canvas);
if (graphics) {
  byId('pond-still').after(canvas);
  import('./front/scene.ts').then(({ mountScene }) => {
    const scene = mountScene(canvas, graphics.context, { calm, weak: graphics.weak, covered, onLost: without });
    mountSpin(canvas, scene);
    explore.attach(scene);
  }).catch(without);
} else without();
