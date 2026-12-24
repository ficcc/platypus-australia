import { byId } from './dom.ts';
import { fitCanvas, keepPace, mix, rise } from './draw/canvas.ts';
import { drawPond } from './draw/pond.ts';
import type { Story } from './story.ts';
import type { PartId } from './tale.ts';

/** Draws one moment of a chapter: p is how far through it we are. */
export type Painter = (ctx: CanvasRenderingContext2D, at: { w: number; h: number; p: number; time: number; calm: boolean }) => void;

/** The pond shrinks as the page scrolls. Then the platypuses leave it, one by one. */
const dry: Painter = (ctx, { w, h, p, time, calm }) =>
  drawPond(ctx, { w, h }, { level: mix(1, 0.05, rise(0.04, 0.72, p)), platypuses: 7 * (1 - Math.min(1, Math.max(0, (p - 0.78) / 0.17))), time, alone: calm });

export const PAINTERS: Partial<Record<PartId, Painter>> = { dry };
/** The moment shown when nothing may move. */
export const STILL_AT: Partial<Record<PartId, number>> = { dry: 0.6 };
/** Late enough that every ring on the water has spread. */
const STILL_TIME = 20;

type Paper = ReturnType<typeof fitCanvas>;

/** Draws the chapters that can be seen, and only those. */
export function mountChapters(story: Story, calm: boolean): void {
  const scenes = (Object.keys(PAINTERS) as PartId[]).map((id) => ({
    id, paint: PAINTERS[id]!, canvas: byId('tale').querySelector<HTMLCanvasElement>(`[data-part="${id}"] .scene`)!, paper: null as Paper | null,
  }));
  let [queued, last, time, step] = [false, 0, 0, 0];
  const late = keepPace();

  function draw(now: number): void {
    queued = false;
    const { seen, tall } = story.view();
    if (!tall) return;
    // However long the tab was hidden, the water moves on by one small step.
    time += Math.min(0.05, Math.max(0, (now - last) / 1000));
    if (late(now - last) && step < 3) {
      step++;
      for (const s of scenes) s.paper = null;
    }
    last = now;
    for (const s of scenes) {
      if (seen.has(s.id)) {
        s.paper ??= fitCanvas(s.canvas, step);
        s.paint(s.paper.ctx, { w: s.paper.w, h: s.paper.h, p: story.far(s.id), time, calm });
        queue();
      } else if (s.paper) {
        // A picture that nobody sees gives its memory back.
        s.canvas.width = 0;
        s.paper = null;
      }
    }
  }
  function queue(): void {
    if (!queued) { queued = true; requestAnimationFrame(draw); }
  }

  story.onLayout(() => {
    for (const s of scenes) s.paper = null;
    if (story.view().tall) return;
    for (const { id, paint, canvas } of scenes) {
      const { ctx, w, h } = fitCanvas(canvas);
      paint(ctx, { w, h, p: STILL_AT[id] ?? 1, time: STILL_TIME, calm });
    }
  });
  story.onChange(queue);
}
