import { curve, mix, rise } from './curve.ts';

export type Vec3 = [x: number, y: number, z: number];

/** From the tip of the bill to the end of the tail, in the units of the drawing. The bill is at +x, the back at +y and its right side at +z. */
export const LENGTH = 10;
/** How much of the spur stands clear of the ankle. A real one is about 12 mm long, on an animal of 400 to 630 mm. */
export const SPUR_SHOWN = 0.28;
/** Where the fur starts, as a share of the length. In front of it is the bill. */
export const FUR_FROM = 0.1;

/** Half its width, and how far it reaches above and below its middle line, along the body. All are shares of its length. */
const wide = curve([[0.1, 0.036], [0.13, 0.041], [0.17, 0.049], [0.22, 0.056], [0.28, 0.074], [0.38, 0.102], [0.5, 0.114], [0.6, 0.105], [0.68, 0.079], [0.735, 0.055], [0.79, 0.061], [0.86, 0.073], [0.92, 0.068], [0.965, 0.047], [0.99, 0.02], [1, 0.004]]);
const above = curve([[0.1, 0.012], [0.125, 0.021], [0.16, 0.034], [0.21, 0.046], [0.28, 0.058], [0.38, 0.075], [0.5, 0.081], [0.6, 0.072], [0.68, 0.051], [0.735, 0.032], [0.79, 0.024], [0.86, 0.02], [0.93, 0.015], [1, 0.003]]);
const below = curve([[0.1, 0.011], [0.13, 0.019], [0.17, 0.031], [0.22, 0.043], [0.3, 0.06], [0.4, 0.073], [0.5, 0.077], [0.6, 0.069], [0.68, 0.048], [0.735, 0.029], [0.79, 0.021], [0.86, 0.017], [1, 0.003]]);

/** Where a share of the length is: 0 is the tip of the bill, 1 the end of the tail. */
export const X = (s: number): number => LENGTH / 2 - LENGTH * s;

/** A place on the body: a share of its length, and an angle. 0 is its right side, a quarter turn is its back. */
export type Spot = readonly [s: number, a: number];
export const FRONT_LEG: Spot = [0.3, -0.5];
export const BACK_LEG: Spot = [0.665, -0.35];
/** An eye and an ear opening lie in one groove, behind the bill. */
export const EYE: Spot = [0.152, 0.7];
export const EAR: Spot = [0.181, 0.62];

/** The fur goes up over the tops of the legs. */
function shoulder(s: number, a: number): number {
  // The same on both sides.
  const angle = Math.asin(Math.sin(a));
  const bump = ([s0, a0]: Spot, high: number) => high * Math.exp(-(((s - s0) / 0.036) ** 2)) * Math.exp(-(((angle - a0) / 0.42) ** 2));
  return bump(FRONT_LEG, 0.24) + bump(BACK_LEG, 0.22);
}

const squared = (v: number): number => Math.sign(v) * Math.abs(v) ** 0.94;

/** A point on its skin. `puff` is how far above the skin. */
export function skin(s: number, a: number, puff = 0): Vec3 {
  const [c, n] = [Math.cos(a), Math.sin(a)];
  const out = puff + shoulder(s, a);
  return [X(s), ((n > 0 ? above(s) : below(s)) * LENGTH + out) * squared(n), (wide(s) * LENGTH + out) * squared(c)];
}
/** A place on its right side (1) or the same place on its left side (-1). */
export const onSide = ([s, a]: Spot, side: 1 | -1, puff = 0): Vec3 => skin(s, side > 0 ? a : Math.PI - a, puff);

/** How far a point is from the line between two others. */
function fromLine([px, py, pz]: Vec3, [ax, ay, az]: Vec3, [bx, by, bz]: Vec3): number {
  const [dx, dy, dz] = [bx - ax, by - ay, bz - az];
  const t = Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy + (pz - az) * dz) / (dx * dx + dy * dy + dz * dz)));
  return Math.hypot(px - ax - dx * t, py - ay - dy * t, pz - az - dz * t);
}
const GROOVE = [onSide(EYE, 1), onSide(EAR, 1)] as const;

/** How long the fur is. It starts short behind the bill, is shorter on the tail, and leaves the groove with the eye and the ear clear. */
export function furAt(s: number, a: number): number {
  const along = (s - FUR_FROM) / (1 - FUR_FROM);
  const [x, y, z] = skin(s, a);
  return 0.15 * rise(0, 0.07, along) * (1 - 0.45 * rise(0.74, 0.86, along)) * (1 - 0.8 * rise(0.95, 1, along)) * mix(0.08, 1, rise(0.07, 0.2, fromLine([x, y, Math.abs(z)], ...GROOVE)));
}

const billWide = curve([[0, 0.004], [0.012, 0.024], [0.035, 0.042], [0.06, 0.046], [0.09, 0.041], [0.125, 0.037]]);
const billHigh = curve([[0, 0.003], [0.03, 0.0075], [0.07, 0.012], [0.125, 0.021]]);
/** The bill starts a little in front of 0, because its edge is rounded. */
const BILL_FROM = -0.012;
const BILL_LONG = 0.137;

/** How far a point of the bill is from its edge, 0 to 1. `v` goes from one side to the other. */
export const billDome = (v: number): number => Math.max(0, Math.sin(v * Math.PI)) ** 0.55;

/** The bill, broad and flat. `t` goes from its tip to the fur. The lower half is a little shorter and narrower than the upper. */
export function bill(top: boolean, t: number, v: number): Vec3 {
  const s = BILL_FROM + t * BILL_LONG;
  const z = Math.cos(v * Math.PI) * billWide(s - BILL_FROM) * (top ? 1 : 0.84) * LENGTH;
  const high = billDome(v) * billHigh(s - BILL_FROM) * LENGTH;
  const ridge = top ? 0.035 * Math.exp(-((z / 0.16) ** 2)) * rise(0.2, 0.8, t) : 0;
  return [X(s) - (top ? 0 : 0.12 * (1 - t)), (top ? high + ridge : -high * 0.75 - 0.035) - 0.03 * (1 - t), z];
}
/** Where a nostril is, near the tip of the bill. */
export const NOSTRIL = { t: 0.24, v: 0.42 };

/** Where the flap starts, as a share of the bill. */
const FLAP_FROM = 0.7;
/** The soft flap where the bill meets the fur. It grows out of the bill (`t` is 0) and lies on the fur (`t` is 1), further back on top. */
export function flap(t: number, a: number): Vec3 {
  const n = Math.sin(a);
  const round = ((a / Math.PI) % 2 + 2) % 2;
  const top = round <= 1;
  const v = top ? round : 2 - round;
  const y0 = bill(top, FLAP_FROM, v)[1];
  // The lower half of the bill is narrower, but the flap goes all the way round.
  const [x0, , z0] = bill(true, FLAP_FROM, v);
  const [x1, y1, z1] = skin(0.098 + mix(0.012, 0.03, rise(-0.6, 0.8, n)), a, 0.06);
  // It stays low along the bill, then turns up a little at its free edge.
  const grow = t ** 1.5;
  return [mix(x0, x1, t), mix(y0 * 0.98, y1, grow) + 0.025 * n * Math.sin(t * Math.PI), mix(z0 * 0.98, z1, grow)];
}

/** A webbed foot that reaches out along +z, seen from above. Shares of its size: how far the toes reach, how far the skin between them does, and how deep the notches in that skin are. */
export interface Foot { size: number; spread: number; toes: number; web: number; notch: number }
/** Its front feet are paddles: the webbing reaches past the claws. */
export const FRONT_FOOT: Foot = { size: 1.12, spread: 1.2, toes: 0.86, web: 1.2, notch: 0.07 };
export const BACK_FOOT: Foot = { size: 0.74, spread: 0.72, toes: 0.8, web: 0.8, notch: 0.3 };

/** 0 on a toe, 1 half way between two. `v` goes from the first toe to the fifth. */
export const between = (v: number): number => { const f = (v * 4) % 1; return Math.min(f, 1 - f) * 2; };
/** The middle toes are the longest, so the edge is round. */
const longer = (v: number): number => (1 - Math.abs(2 * v - 1) ** 2.4) * 0.13;
const toeAngle = (foot: Foot, v: number): number => (v - 0.5) * 2 * foot.spread;
const toeEnd = (foot: Foot, v: number): number => (foot.toes + longer(v)) * foot.size;
const webEnd = (foot: Foot, v: number): number => (foot.web + longer(v) - foot.notch * (0.5 - 0.5 * Math.cos(between(v) * Math.PI))) * foot.size;

/** `r` goes from the ankle to the edge of the skin. */
export function footAt(foot: Foot, r: number, v: number): Vec3 {
  const { size } = foot;
  const [th, on, reach] = [toeAngle(foot, v), between(v), r * webEnd(foot, v)];
  const along = reach / toeEnd(foot, v);
  const bone = (1 - on) ** 3 * 0.055 * size * (1 - 0.45 * Math.min(1, along)) * (1 - rise(0.9, 1.15, along));
  return [Math.sin(th) * reach, bone - r * r * 0.1 * size - Math.sin(on * Math.PI) * 0.02, Math.cos(th) * reach];
}

export function clawAt(foot: Foot, toe: number): { base: Vec3; tip: Vec3 } {
  const v = toe / 4;
  const [th, end] = [toeAngle(foot, v), toeEnd(foot, v)];
  const y = footAt(foot, Math.min(1, end / webEnd(foot, v)), v)[1];
  const at = (far: number, up: number): Vec3 => [Math.sin(th) * far, y + up * foot.size, Math.cos(th) * far];
  return { base: at(end - 0.07 * foot.size, 0), tip: at(end + 0.15 * foot.size, 0.01) };
}

/** A leg from the body (`t` is 0) to the ankle (`t` is 1), along +z. It is furry, so the fur of the body goes on down it. */
export function legAt(long: number, thick: number, t: number, a: number): Vec3 {
  // Round at both ends: one is inside the body, and the foot grows out of the other.
  const r = thick * mix(1.2, 0.62, rise(0.1, 0.9, t)) * Math.sqrt(1 - rise(0.86, 1, t) ** 2) * Math.sqrt(1 - (1 - rise(0, 0.3, t)) ** 2);
  return [Math.cos(a) * r, Math.sin(a) * r * 0.85, mix(-0.15, long, t)];
}
