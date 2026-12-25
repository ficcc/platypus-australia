import { byId, el, intoSight } from '../dom.ts';
import { drawShape, FLAT, type Shape } from '../draw/afloat.ts';
import { clamp, mix, paperOf, rise } from '../draw/canvas.ts';
import { drawDusk } from '../draw/dusk.ts';
import { drawRings } from '../draw/pond.ts';
import type { Game, Table } from './games.ts';

/* ---- The rounds ---- */

/** How many are on the water in each round. */
const MANY = [2, 3, 4, 4];
const LAST = MANY.length - 1;
const OTHERS: Shape[] = ['duck', 'rat', 'branch'];

/** What is on the water in each round, from the far side to the near one. One of them is a platypus, never twice in the same place. */
export function roundsOf(rand: () => number): Shape[][] {
  const upTo = (n: number) => Math.min(n - 1, Math.floor(rand() * n));
  let was = -1;
  return MANY.map((many) => {
    const others = [...OTHERS];
    for (let i = others.length - 1; i > 0; i--) { const j = upTo(i + 1); [others[i], others[j]] = [others[j]!, others[i]!]; }
    const free = Array.from({ length: many }, (_, i) => i).filter((i) => i !== was);
    was = free[upTo(free.length)]!;
    const round = others.slice(0, many - 1);
    round.splice(was, 0, 'platypus');
    return round;
  });
}

/** What a listener hears instead of seeing it. It must not give away the answer. */
export const LOOKS: Record<Shape, string> = {
  platypus: 'Three small humps, low in the water',
  duck: 'A round body and a neck held up',
  rat: 'A thin shape with a white tip on its tail',
  branch: 'Something knobbly that does not swim',
};
export const IS: Record<Shape, string> = { platypus: 'platypus', duck: 'duck', rat: 'water-rat', branch: 'branch' };
const capital = (word: string): string => word[0]!.toUpperCase() + word.slice(1);

/* ---- Where they swim ---- */

type Size = { w: number; h: number };
interface Place { x: number; y: number; scale: number; /** 1 is right, -1 is left, and in between it turns. */ face: number; /** How high its button can be before it reaches the next one. */ room: number }
/** The part of the picture that is not water. */
const SKY = 0.3;
/** Each has a row of its own, as a share of the water, on the left and on the right in turn. */
const ROWS: Record<number, [first: number, last: number]> = { 2: [0.4, 0.8], 3: [0.3, 0.86], 4: [0.22, 0.9] };
/** There and back. */
const ROUND_TRIP_S = 19;
/** How high each of them is, when it is 100 long. */
const HIGH: Record<Shape, number> = { platypus: 17, duck: 43, rat: 14, branch: 27 };

export function swimAt(i: number, many: number, { w, h }: Size, time: number): Place {
  const [shore, water] = [h * SKY, h * (1 - SKY)];
  const [first, last] = ROWS[many]!;
  const gap = (last - first) / (many - 1);
  const row = first + gap * i;
  const scale = (Math.min(w * 0.31, 190) / 100) * mix(0.82, 1.08, row);
  const turn = (time / ROUND_TRIP_S) * Math.PI * 2 + i * 2.1;
  // It stays on its own side.
  const range = Math.max(0, w / 4 - scale * 55 - 8);
  const y = shore + water * row;
  return { x: w * (i % 2 ? 0.75 : 0.25) + Math.sin(turn) * range, y, scale, face: clamp(Math.cos(turn) * 7, -1, 1), room: i < 2 ? y - 4 : gap * 2 * water - 2 };
}
/** The part of the picture that chooses it: all of it, and always enough for a finger. */
export function boxOf({ x, y, scale, room }: Place, high = Math.max(...Object.values(HIGH))): { x: number; y: number; w: number; h: number } {
  const h = clamp(high * scale + 22, 46, Math.max(46, room));
  return { x: x - 53 * scale - 4, y: y + 10 - h, w: 106 * scale + 8, h };
}

/* ---- The game ---- */

/** How long the right one is on show before the next round. */
const FOUND_S = 1.5;
/** A second tap on the same spot is not a new choice. */
const PAUSE_MS = 450;
const DIVE_S = 1.5;
const FIRST = 'Which one is the platypus?';

export function mountSpot({ calm, step }: Table): Game {
  const [pad, picks, go, says] = [byId<HTMLCanvasElement>('spot-pad'), byId('spot-picks'), byId<HTMLButtonElement>('spot-go'), byId('spot-say')];
  const paper = paperOf(pad, step);
  let rounds = roundsOf(Math.random);
  let [at, clock, age, late] = [0, 0, 0, 0];
  /** Seconds since the platypus of this round was found, and where the clock was. */
  let found: { since: number; clock: number } | null = null;
  let buttons: HTMLButtonElement[] = [];

  const resting = (b: Element) => b.hasAttribute('aria-disabled');
  /** Buttons that have only just come cannot be pressed yet, but they can have the focus. */
  function rest(some: HTMLButtonElement[]): void {
    for (const b of some) b.setAttribute('aria-disabled', 'true');
    setTimeout(() => { for (const b of some) b.removeAttribute('aria-disabled'); }, PAUSE_MS);
  }
  function ask(round: number): void {
    const focused = picks.contains(document.activeElement) || document.activeElement === go;
    [at, age, found] = [round, 0, null];
    buttons = rounds[at]!.map((shape) => {
      const b = el('button', { type: 'button', 'aria-label': LOOKS[shape] });
      b.addEventListener('click', () => { if (!found && !resting(b)) pick(shape, b); });
      return b;
    });
    rest(buttons);
    picks.replaceChildren(...buttons);
    go.hidden = true;
    if (focused) buttons[0]!.focus({ preventScroll: true });
  }
  function pick(shape: Shape, button: HTMLButtonElement): void {
    // Its name stands over it from now on.
    button.dataset.is = capital(IS[shape]);
    if (shape !== 'platypus') { says.textContent = `That’s a ${IS[shape]}. Look for three small humps.`; return; }
    found = { since: 0, clock };
    for (const b of buttons) b.setAttribute('aria-disabled', 'true');
    if (at < LAST) { says.textContent = `Yes! That’s ${at + 1} of ${rounds.length}.`; return; }
    says.textContent = 'All four! It dives, and leaves a ring on the water.';
    picks.replaceChildren();
    buttons = [];
    go.hidden = false;
    rest([go]);
    go.focus({ preventScroll: true });
  }
  go.addEventListener('click', () => {
    if (resting(go)) return;
    rounds = roundsOf(Math.random);
    says.textContent = FIRST;
    ask(0);
    intoSight(pad.parentElement!, calm);
  });
  ask(0);

  return {
    draw(_, dt) {
      const { ctx, w, h } = paper();
      clock += dt;
      age += dt;
      if (found) { found.since += dt; if (at < LAST && found.since >= FOUND_S) ask(at + 1); }
      const round = rounds[at]!;
      const since = found?.since ?? 0;
      const over = found !== null && at === LAST;
      // It gets darker from round to round.
      const evening = mix(0.15, 1, at / LAST);
      late = calm ? evening : late + (evening - late) * Math.min(1, dt * 1.6);
      const time = calm ? 0 : clock;
      const shore = h * SKY;
      drawDusk(ctx, { w, h }, { p: late, time, x: w / 2, shore });
      const dive = !over ? 0 : calm ? 1 : clamp((since - 0.5) / DIVE_S);
      for (const [i, shape] of round.entries()) {
        const right = shape === 'platypus';
        // The branch stays where it is.
        const place = swimAt(i, round.length, { w, h }, calm || shape === 'branch' ? 0 : over && right ? found!.clock + 0.6 * rise(0, 1.2, since) : clock);
        const box = boxOf(place, HIGH[shape]);
        if (buttons[i]) buttons[i]!.style.cssText = `transform:translate(${box.x.toFixed(1)}px,${box.y.toFixed(1)}px);width:${box.w.toFixed(1)}px;height:${box.h.toFixed(1)}px`;
        // They come and go softly. In the end only the platypus stays.
        const there = calm ? (over && !right ? 0 : 1) : rise(0, 0.4, age) * (over ? (right ? 1 : 1 - rise(0, 0.6, since)) : 1 - rise(FOUND_S - 0.35, FOUND_S, since));
        if (found && right) {
          ctx.save();
          ctx.beginPath(); ctx.rect(0, shore, w, h - shore); ctx.clip();
          if (!over) drawRings(ctx, place.x, place.y, place.scale * 84, calm ? 1 : since * 2 + 1, there, '255 210 74', FLAT);
          else drawRings(ctx, place.x, place.y, Math.min(w * 0.46, 330), calm ? 1 : time, calm ? 1 : rise(0.5 + DIVE_S * 0.6, 0.6 + DIVE_S, since), '255 250 226', FLAT);
          ctx.restore();
        }
        ctx.globalAlpha = there;
        const face = over && right ? mix(place.face, place.face < 0 ? -1 : 1, rise(0, 0.4, since)) : place.face;
        if (there > 0) drawShape(ctx, shape, { x: place.x, y: place.y, scale: place.scale, face, time: time + i * 1.3, dive: right ? dive : 0, swims: !calm });
        ctx.globalAlpha = 1;
      }
      pad.dataset.dive = String(Math.round(dive * 100) / 100);
      return !calm || (found !== null && at < LAST);
    },
  };
}
