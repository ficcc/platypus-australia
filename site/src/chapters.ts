import heard from 'virtual:heard';
import { byId } from './dom.ts';
import { clamp, fitCanvas, mix, rise, type Paper } from './draw/canvas.ts';
import { drawHome } from './draw/home.ts';
import { drawPond } from './draw/pond.ts';
import { drawPool } from './draw/pool.ts';
import { drawDrops, rainAt } from './draw/rain.ts';
import type { Frames } from './frames.ts';
import type { Story } from './story.ts';
import type { PartId } from './tale.ts';
import { mountWeeks, yearPainters } from './year.ts';

/** Draws one moment of a chapter: p is how far through it we are. */
export type Painter = (ctx: CanvasRenderingContext2D, at: { w: number; h: number; p: number; time: number; calm: boolean }) => void;

/** The pond shrinks as the page scrolls. Then the platypuses leave it, one by one. */
const dry: Painter = (ctx, { w, h, p, time, calm }) =>
  drawPond(ctx, { w, h }, { level: mix(1, 0.05, rise(0.04, 0.72, p)), platypuses: 7 * (1 - clamp((p - 0.78) / 0.17)), time, alone: calm });

/** Seven in a round pool. Two of them are gone, and the other five grow. */
const zoo: Painter = (ctx, { w, h, p, time, calm }) =>
  drawPool(ctx, { w, h }, { gone: 3 * clamp((p - 0.5) / 0.36), grown: rise(0.74, 1, p), time, alone: calm });

/** The empty bed. Then it rains on it, but it does not fill: that is for the child to do. */
const rain: Painter = (ctx, { w, h, p, time, calm }) => {
  drawPond(ctx, { w, h }, { level: 0, platypuses: 0, time, alone: calm });
  const amount = rise(0.36, 0.7, p);
  if (amount <= 0) return;
  // The mud gets darker as it gets wet.
  ctx.fillStyle = `rgb(20 34 40 / ${0.46 * amount})`;
  ctx.fillRect(0, 0, w, h);
  drawDrops(ctx, rainAt(time, amount, { w, h }), { size: Math.min(34, w * 0.055), long: 20 });
};

/** Near him, with the tag inside him. Then further and further away, until the whole pond can be seen, and the others come back too. */
const home: Painter = (ctx, { w, h, p, time, calm }) =>
  drawHome(ctx, { w, h }, { near: 1 - rise(0.34, 0.58, p), home: 1 + 4 * clamp((p - 0.6) / 0.32), time, alone: calm });

export const PAINTERS: Partial<Record<PartId, Painter>> = { dry, zoo, rain, home, ...yearPainters(heard) };
/** The moment shown when nothing may move. */
export const STILL_AT: Partial<Record<PartId, number>> = { dry: 0.6, zoo: 0.8, rain: 1, home: 1, wander: 0.55, silence: 1 };
/** Late enough that every ring on the water has spread. */
const STILL_TIME = 20;

/** Draws the chapters that can be seen, and only those. */
export function mountChapters(story: Story, frames: Frames, calm: boolean): void {
  // The map may bring pictures of its own.
  mountWeeks(story, heard, calm);
  const scenes = (Object.keys(PAINTERS) as PartId[]).flatMap((id) => {
    const canvas = byId('tale').querySelector<HTMLCanvasElement>(`[data-part="${id}"] .scene`);
    return canvas ? [{ id, paint: PAINTERS[id]!, canvas, paper: null as Paper | null, step: 0 }] : [];
  });

  frames.add((time) => {
    const { seen, tall } = story.view();
    if (!tall) return false;
    let drew = false;
    for (const s of scenes) {
      if (seen.has(s.id)) {
        if (!s.paper || s.step !== frames.step()) { s.step = frames.step(); s.paper = fitCanvas(s.canvas, s.step); }
        s.paint(s.paper.ctx, { w: s.paper.w, h: s.paper.h, p: story.far(s.id), time, calm });
        drew = true;
      } else if (s.paper) {
        // A picture that nobody sees gives its memory back.
        s.canvas.width = 0;
        s.paper = null;
      }
    }
    return drew;
  });

  story.onLayout(() => {
    for (const s of scenes) s.paper = null;
    if (story.view().tall) return;
    for (const { id, paint, canvas } of scenes) {
      const { ctx, w, h } = fitCanvas(canvas);
      paint(ctx, { w, h, p: STILL_AT[id] ?? 1, time: STILL_TIME, calm });
    }
  });
}
