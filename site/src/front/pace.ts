/** How much the device is asked to draw: layers of fur, and dots for each point of the screen. */
export interface Pace { layers: 16 | 8 | 4; sharp: 1.6 | 1 | 0.75 | 0.55 }

/** Screens up to this wide are phones, or as small as one. */
export const SMALL_PX = 760;

const STEPS: Pace[] = [{ layers: 16, sharp: 1.6 }, { layers: 8, sharp: 1.6 }, { layers: 4, sharp: 1.6 }, { layers: 4, sharp: 1 }, { layers: 4, sharp: 0.75 }, { layers: 4, sharp: 0.55 }];

export function startPace(width: number, weak: boolean): Pace {
  return STEPS[weak ? STEPS.length - 2 : width > SMALL_PX ? 0 : 1]!;
}

/** The next easier pace, or null when there is none. Fur goes first: half of it is hardly missed. */
export function slower(pace: Pace): Pace | null {
  return STEPS[STEPS.findIndex((s) => s.layers === pace.layers && s.sharp === pace.sharp) + 1] ?? null;
}

/** Which of the layers that were made to show, counted from the skin. The outermost always stays, so the fur keeps its length. */
export function shellsShown(made: number, layers: number): number[] {
  const every = Math.max(1, made / layers);
  return Array.from({ length: made }, (_, i) => i + 1).filter((n) => n % every === 0);
}
