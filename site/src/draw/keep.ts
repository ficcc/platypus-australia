/** What does not change in a scene is drawn once for each size, and kept. */
const kept = new Map<string, HTMLCanvasElement>();
/** As many as two scenes on the screen can need, and one more. Older ones give their memory back. */
const MOST = 4;

/** A picture as large as the canvas of ctx, painted only when its size or its layout has changed. */
export function keep(ctx: CanvasRenderingContext2D, { w, h }: { w: number; h: number }, name: string, layout: number, paint: (g: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const [wide, high] = [ctx.canvas.width, ctx.canvas.height];
  const key = `${name} ${wide} ${high} ${w} ${h} ${layout}`;
  let canvas = kept.get(key);
  if (!canvas) {
    canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [wide, high];
    const g = canvas.getContext('2d')!;
    g.setTransform(wide / w, 0, 0, high / h, 0, 0);
    paint(g);
  }
  // The latest goes to the end, so the oldest is first.
  kept.delete(key);
  kept.set(key, canvas);
  if (kept.size > MOST) kept.delete(kept.keys().next().value!);
  return canvas;
}
