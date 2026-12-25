/** Dots for each point of the screen. A device that cannot keep up goes one step down. */
const SHARP = [2, 1.4, 1, 0.75];
const MOST_DOTS = 4_000_000;
/** How many dots a flat picture gets for each point of the screen. */
export function sharpFor(w: number, h: number, dense: number, step: number): number {
  const best = Math.min(SHARP[0]!, dense, Math.sqrt(MOST_DOTS / (w * h)));
  return step === 0 ? best : [best, ...SHARP.filter((s) => s < best)][Math.min(step, SHARP.filter((s) => s < best).length)]!;
}

/** Says how many steps of sharpness to give up, so that the device can keep up. It is asked at every picture, with the time since the one before. */
export function keepPace(lowest: number, many = 24): (gap: number) => number {
  let [step, took, pictures, slowest] = [0, 0, 0, 27];
  // The first pictures come late because the page is still being put together.
  let [early, tried] = [true, false];
  return (gap) => {
    // Nothing was drawn for a while: the tab was hidden, or nothing had to move.
    if (gap > 400) { took = pictures = 0; return step; }
    took += gap;
    if (++pictures < many) return step;
    const each = took / many;
    took = pictures = 0;
    if (early) early = false;
    else if (each > slowest && step < lowest) step++;
    // Still slow with the fewest dots, so perhaps it is not the drawing: to save power, some phones show only 30 pictures a second. It looks once more, for the sharpest pictures that come about as fast as these.
    else if (each > slowest && !tried) [step, slowest, tried] = [0, each + 10, true];
    return step;
  };
}

export interface Paper { ctx: CanvasRenderingContext2D; w: number; h: number }
/** Matches a canvas to its box on the page. Returns the size to draw at. */
export function fitCanvas(canvas: HTMLCanvasElement, step = 0): Paper {
  const [w, h] = [canvas.clientWidth, canvas.clientHeight];
  const ratio = sharpFor(Math.max(1, w), Math.max(1, h), devicePixelRatio || 1, step);
  canvas.width = Math.round(w * ratio);
  canvas.height = Math.round(h * ratio);
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  return { ctx, w, h };
}

/** Hands out the paper of a canvas, and matches it again when its box on the page has changed. */
export function paperOf(canvas: HTMLCanvasElement, step: () => number): () => Paper {
  let [paper, was] = [null as Paper | null, ''];
  return () => {
    const now = `${canvas.clientWidth} ${canvas.clientHeight} ${step()}`;
    if (!paper || now !== was) paper = fitCanvas(canvas, step());
    was = now;
    return paper;
  };
}

/** A box with round corners. Browsers from 2022 may have no roundRect of their own. It goes round clockwise, as arcs do, so that both can make one shape. */
export function roundBox(path: CanvasPath, x: number, y: number, w: number, h: number, r: number): void {
  const round = Math.min(r, w / 2, h / 2);
  path.moveTo(x + round, y);
  path.arcTo(x + w, y, x + w, y + h, round);
  path.arcTo(x + w, y + h, x, y + h, round);
  path.arcTo(x, y + h, x, y, round);
  path.arcTo(x, y, x + w, y, round);
  path.closePath();
}

export const clamp = (x: number, low = 0, high = 1): number => Math.min(high, Math.max(low, x));
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
/** 0 before a, 1 after b, and a gentle rise between. */
export const rise = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** The same scattered numbers every time, for drawings that must not change between frames. */
export function scatter(seed: number): () => number {
  let state = seed >>> 0;
  return () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
}
