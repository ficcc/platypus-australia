import { keepPace } from './draw/canvas.ts';
import type { Story } from './story.ts';

/** Draws what is on the screen, and says whether it goes on moving. */
type Draw = (time: number, dt: number) => boolean;
export interface Frames {
  add(draw: Draw): void;
  /** Draws once more, because something may have changed. */
  wake(): void;
  /** How far the sharpness of flat pictures has gone down, because the device could not keep up. */
  step(): number;
}
const LOWEST_STEP = 3;

/** Draws one picture. If this browser cannot, the others go on, and the browser still says what was wrong. */
export function tryTo(draw: () => boolean): boolean {
  try { return draw(); } catch (problem) { reportError(problem); return false; }
}

/** The one clock that every flat picture is drawn by. It stops when nothing moves or nothing can be seen. */
export function mountFrames(story: Story): Frames {
  const draws: Draw[] = [];
  const late = keepPace();
  let [queued, last, time, step] = [false, 0, 0, 0];
  /** Nothing was moving, so the time since the last picture says nothing about the device. */
  let resting = true;

  function frame(now: number): void {
    queued = false;
    const gap = Math.max(0, now - last);
    last = now;
    if (late(resting ? Infinity : gap) && step < LOWEST_STEP) step++;
    // However long the tab was hidden, everything moves on by one small step.
    const dt = Math.min(0.05, gap / 1000);
    time += dt;
    let more = false;
    for (const draw of draws) more = draw(time, dt) || more;
    resting = !more;
    if (more) queue();
  }
  function queue(): void {
    if (!queued) { queued = true; requestAnimationFrame(frame); }
  }
  story.onChange(queue);
  return { add(draw) { draws.push(draw); queue(); }, wake: queue, step: () => step };
}
