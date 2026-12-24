import { lightsOf, longDay, topPlace, type HeardFile, type Week } from '../../../shared/heard.ts';
import { byId, el } from '../dom.ts';
import { paperOf } from '../draw/canvas.ts';
import { drawPlaces } from '../draw/map.ts';
import { easing, ground, layer, type Laid } from '../year.ts';
import type { Game, Table } from './games.ts';

export interface Round {
  /** The week on show while somebody guesses. */
  before: Week;
  week: Week;
  /** Three places, in the order of their names. */
  choices: number[];
  /** The place that heard him most in the week. */
  answer: number;
}

/** The rounds of the game: his real weeks, and three places to choose from. */
export function roundsFrom({ places = [], weeks = [], guess = [] }: HeardFile): Round[] {
  const byName = (a: number, b: number) => places[a]!.name.localeCompare(places[b]!.name, 'en');
  return guess.map((from) => {
    const i = weeks.findIndex((w) => w.from === from);
    const [before, week] = [weeks[i - 1]!, weeks[i]!];
    const [answer, last] = [topPlace(week), topPlace(before)];
    // Beside the answer: his favourite of the week before, and the place that hardly heard him.
    const quiet = places.map((_, p) => p).filter((p) => p !== answer && p !== last).sort((a, b) => week.counts[a]! - week.counts[b]! || byName(a, b))[0]!;
    return { before, week, choices: [answer, last, quiet].sort(byName), answer };
  });
}

/** Kept free at the top of the picture, for the week. */
export const HEAD = 46;
/** On a small picture only the places to choose from have names. */
const SMALL = 300;
/** A second tap on the same spot is not a new choice. */
const PAUSE_MS = 450;

export function mountGuess({ calm, step }: Table, file: HeardFile): Game {
  const [pad, picks, go] = [byId<HTMLCanvasElement>('guess-pad'), byId('guess-picks'), byId<HTMLButtonElement>('guess-go')];
  const [says, weekSays] = [byId('guess-say'), byId('guess-week')];
  const places = file.places!;
  const nameOf = (p: number) => places[p]!.name;
  const rounds = roundsFrom(file);
  const [paper, lay, ease] = [paperOf(pad, step), layer(places), easing(places.length)];
  let [at, score, picked] = [0, 0, false];
  let laid: Laid | null = null;

  function show(week: Week): void {
    const order = week.counts.map((n, p) => ({ n, p })).filter(({ n }) => n > 0).sort((a, b) => b.n - a.n).map(({ p }) => nameOf(p));
    weekSays.textContent = `Week of ${longDay(week.from)}`;
    pad.setAttribute('aria-label', `Week of ${longDay(week.from)}. These places heard him, the one that heard him most first: ${order.join(', ')}.`);
  }
  /** Buttons that have only just come cannot be pressed yet, but they can have the focus. */
  function rest(buttons: HTMLButtonElement[]): void {
    for (const b of buttons) b.setAttribute('aria-disabled', 'true');
    setTimeout(() => { for (const b of buttons) b.removeAttribute('aria-disabled'); }, PAUSE_MS);
  }
  const resting = (b: Element) => b.hasAttribute('aria-disabled');

  function ask(): HTMLButtonElement[] {
    const { before, choices } = rounds[at]!;
    picked = false;
    show(before);
    says.textContent = `${at + 1} of ${rounds.length}. Pick one of the places with a ring.`;
    const buttons = choices.map((p) => {
      const b = el('button', { type: 'button' }, nameOf(p));
      b.addEventListener('click', () => { if (!resting(b)) pick(p); });
      return b;
    });
    picks.replaceChildren(...buttons);
    picks.hidden = false;
    go.hidden = true;
    return buttons;
  }
  function pick(place: number): void {
    const { week, answer } = rounds[at]!;
    const right = place === answer;
    const last = at === rounds.length - 1;
    if (right) score++;
    picked = true;
    show(week);
    says.textContent = `${right ? `Yes! ${nameOf(answer)} heard him most that week.` : `Not this time. ${nameOf(answer)} heard him most.`}${last ? ` You got ${score} of ${rounds.length}.` : ''}`;
    picks.hidden = true;
    go.textContent = last ? 'Play again' : 'Next one';
    go.hidden = false;
    rest([go]);
    go.focus({ preventScroll: true });
  }
  go.addEventListener('click', () => {
    if (resting(go)) return;
    at = (at + 1) % rounds.length;
    if (at === 0) score = 0;
    const buttons = ask();
    rest(buttons);
    buttons[0]!.focus({ preventScroll: true });
  });

  /** The place with a ring under the finger or the mouse. */
  function ringedAt({ offsetX, offsetY }: MouseEvent): number | null {
    if (picked || !laid || picks.querySelector('[aria-disabled]')) return null;
    // Places can lie partly on top of each other: the one that is meant is the one whose edge is furthest outside.
    const far = laid.spots.map(({ x, y, r }) => Math.hypot(x - offsetX, y - offsetY) - r);
    const near = far.indexOf(Math.min(...far));
    return far[near]! < 18 && rounds[at]!.choices.includes(near) ? near : null;
  }
  pad.addEventListener('click', (e) => { const p = ringedAt(e); if (p !== null) pick(p); });
  pad.addEventListener('pointermove', (e) => { pad.style.cursor = ringedAt(e) === null ? '' : 'pointer'; });
  ask();

  return {
    draw(time) {
      const { ctx, w, h } = paper();
      const { before, week, choices, answer } = rounds[at]!;
      laid = lay(ctx, { w, h }, { alone: true, head: HEAD }, h < SMALL ? choices : undefined);
      ground(ctx, { w, h }, laid);
      ctx.font = laid.font;
      drawPlaces(ctx, { spots: laid.spots, names: laid.names, glow: laid.glow, lit: ease(lightsOf(picked ? week : before), time, calm), fresh: new Set(picked ? [answer] : choices), dark: 0, time, calm });
      return !calm;
    },
  };
}
