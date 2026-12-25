import { type BufferGeometry, DoubleSide, FrontSide, Group, Mesh, SphereGeometry, Vector3 } from 'three';
import type { Part } from '../../../content/schema.ts';
import { BACK_FOOT, BACK_LEG, between, bill, billDome, clawAt, EAR, EYE, flap, footAt, FRONT_FOOT, FRONT_LEG, FUR_FROM, furAt, legAt, NOSTRIL, onSide, skin, SPUR_SHOWN, X, type Foot, type Spot, type Vec3 } from './body.ts';
import { blotches, clamp, mix, rise } from './curve.ts';
import { shellsShown, type Pace } from './pace.ts';
import { ball, blend, horn, rgb, sheet, tint, type Rgb } from './sheets.ts';
import { LIT, matter, type Matter, type Water } from './water.ts';

/** How the platypus is held: 0 to 1 for how shut its eyes, ears and nostrils are; how fast its front feet paddle; how far its tail swings. */
export interface Hold { shut: number; stroke: number; swish: number }

export interface Model {
  group: Group;
  pose(time: number, dt: number, hold: Hold): void;
  /** Where a part is now, on its right side (1) or its left side (-1). */
  spotOf(part: Part, side?: 1 | -1): Vector3;
  /** Dims everything but a ball around a spot. `dim` is 0 to 1. */
  light(spot: Vector3, size: number, dim: number): void;
  /** Fewer layers of fur are quicker to draw. */
  setLayers(layers: Pace['layers']): void;
}

const BACK = rgb('#523a2a');
const DARK = rgb('#2c1e16');
const BELLY = rgb('#b59b7a');
const PALE = rgb('#e6d0a8');
const LEATHER = rgb('#343b45');
const LEATHER_DARK = rgb('#1f242b');
const LEATHER_UNDER = rgb('#957a72');
const WEB = rgb('#33261f');
const WEB_EDGE = rgb('#5d4334');
const TOE = rgb('#7a5b48');
const CLAW = rgb('#b9a884');
const HORN = rgb('#eadcb2');
const NIGHT = rgb('#07060a');

/** Hairs along the body, and round it. */
const HAIRS = 'vec2(210., 250.)';
/** The tail end swings up and down, and the head hardly moves. */
const SWING = 'float swing(float x) { float w = 1. - smoothstep(-5., 2.4, x); return uSwish * w * w * sin(uBeat + x * .55); }';

const VERTEX = `varying vec3 vAt; uniform float uBeat, uSwish;
${SWING}
#ifdef FUR
  attribute float aLong; uniform float uHigh; varying vec2 vHair;
#endif
#ifdef PORES
  varying vec2 vPore;
#endif`;
const PLACE = `#include <begin_vertex>
#ifdef FUR
  // Each layer lies a little further out than the last, and further back, so the hairs lean towards the tail.
  vHair = uv;
  transformed += normal * uHigh * aLong;
  transformed.x -= uHigh * uHigh * aLong * 1.7;
#endif
#ifdef PORES
  vPore = uv;
#endif
transformed.y += swing(position.x);
vAt = (modelMatrix * vec4(transformed, 1.)).xyz;`;
const FRAGMENT = `varying vec3 vAt; uniform vec3 uSpot; uniform float uSize, uDim;
${LIT}
#ifdef PORES
  varying vec2 vPore;
#endif
#ifdef FUR
  varying vec2 vHair; uniform float uHigh, uRoot;
  float dice(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float soft(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(dice(i), dice(i + vec2(1., 0.)), f.x), mix(dice(i + vec2(0., 1.)), dice(i + vec2(1., 1.)), f.x), f.y);
  }
#endif`;
const PAINT = `#include <color_fragment>
#ifdef FUR
  vec2 at = vHair * ${HAIRS}; at.y += sin(vHair.x * 37.) * 1.2;
  float tall = dice(floor(at));
  if (uHigh > 0.) {
    float off = length((fract(at) - .5) * vec2(.55, 1.));
    float thick = .62 * (1. - uHigh * .75);
    #ifdef SMOOTH
      // How many hairs one dot of the screen covers. When they are too small to see, their share of the dot is drawn instead.
      float tiny = max(length(dFdx(at)), length(dFdy(at)));
      float hair = step(uHigh * .95, tall) * (1. - smoothstep(thick - tiny * .5, thick + tiny * .5, off));
      diffuseColor.a = mix(hair, (1. - uHigh * .95) * min(1., 5.7 * thick * thick), smoothstep(.8, 1.8, tiny));
      if (diffuseColor.a < .04) discard;
    #else
      if (tall < uHigh * .95 || off > thick) discard;
    #endif
  }
  float tuft = soft(at / vec2(16., 5.)) * .6 + soft(at / vec2(40., 13.) + 7.) * .4;
  diffuseColor.rgb *= mix(uRoot, 1.3, uHigh) * (.72 + .56 * tuft) * (.9 + .2 * tall);
#endif
#ifdef PORES
  // The bill is covered in tiny pores, in rows.
  vec2 row = vPore * vec2(46., 60.); row.x += step(1., mod(row.y, 2.)) * .5;
  diffuseColor.rgb *= 1. - .3 * (1. - smoothstep(.12, .34, length(fract(row) - .5))) * (1. - smoothstep(.3, .9, length(fwidth(row))));
#endif
diffuseColor.rgb *= .9 + 1.15 * litAt(vAt.xz * 1.4 + vAt.y * .4) * smoothstep(-.35, .7, vAt.y);
diffuseColor.rgb *= mix(1., mix(.42, 1.12, 1. - smoothstep(uSize * .55, uSize, distance(vAt, uSpot))), uDim);`;
/** Light coming through the tips of the hairs at the edge of the body. */
const EDGE = `#ifdef FUR
  outgoingLight += diffuseColor.rgb * vec3(1., .94, .74) * pow(1. - saturate(dot(normalize(vNormal), normalize(vViewPosition))), 3.) * uHigh * .8;
#endif
#include <opaque_fragment>`;

/** Head, body and tail in one. The seam is under the belly. */
const furry = (rows: number, columns: number) => sheet(rows, columns, (t, v) => {
  const s = FUR_FROM + (1 - FUR_FROM) * t;
  const a = -Math.PI / 2 + v * Math.PI * 2;
  const p = skin(s, a);
  const up = Math.sin(a);
  const n = blotches(p[0] * 0.9, p[1] * 1.8, p[2] * 1.8);
  const long = furAt(s, a);
  let c = blend(BACK, DARK, clamp(rise(0.35, 1, up) * 0.5 + (n - 0.5) * 0.7));
  c = blend(c, BELLY, (1 - rise(-0.55, 0.1, up + (n - 0.5) * 0.4)) * (1 - rise(0.72, 0.8, s) * 0.6));
  c = blend(c, DARK, rise(0.76, 0.95, s) * 0.5 * rise(-0.4, 0.3, up));
  // The pale patch under the eye, and the dark groove the eye and the ear lie in.
  c = blend(c, PALE, 0.85 * Math.exp(-(((s - 0.158) / 0.015) ** 2)) * Math.exp(-(((up - 0.28) / 0.19) ** 2)) * Math.abs(Math.cos(a)));
  c = blend(c, DARK, 0.75 * (1 - rise(0.012, 0.06, long)) * rise(0.12, 0.13, s));
  return { p, c, long };
}, true);

const leather = (top: boolean) => sheet(60, 40, (t, v) => {
  const p = bill(top, t, v);
  const n = blotches(p[0] * 6, p[1] * 6, p[2] * 6);
  return { p, c: top ? blend(LEATHER, LEATHER_DARK, clamp(0.1 + (n - 0.4) * 1.1 + (1 - billDome(v)) * 0.3)) : blend(LEATHER_UNDER, LEATHER_DARK, clamp(0.15 + (n - 0.4) * 1.2)) };
});
const shield = () => sheet(14, 72, (t, v) => {
  const p = flap(t, -Math.PI / 2 + v * Math.PI * 2);
  return { p, c: blend(LEATHER_DARK, LEATHER, clamp(0.25 + 0.6 * t + (blotches(p[0] * 6, p[1] * 6, p[2] * 6) - 0.5) * 0.8)) };
}, true);

function foot(shape: Foot): BufferGeometry[] {
  const paddle = shape.web > shape.toes;
  const web = sheet(24, 96, (r, v) => {
    const toe = (1 - between(v)) ** 3 * (paddle ? 1 - rise(0.6, 0.82, r) : 1);
    return { p: footAt(shape, r, v), c: blend(blend(WEB, WEB_EDGE, rise(0.35, 1, r) * 0.8), TOE, toe * 0.9) };
  });
  return [web, ...[0, 1, 2, 3, 4].map((toe) => { const { base, tip } = clawAt(shape, toe); return horn(base, tip, 0.036 * shape.size, [0, 0.03 * shape.size, 0], CLAW, TOE); })];
}
/** How many of the body's hairs fit along and round a leg, so its fur looks the same. */
const LEG_HAIRS = [20 / 210, 56 / 250] as const;
function sleeve(long: number, thick: number): BufferGeometry {
  const g = sheet(18, 28, (t, v) => {
    const p = legAt(long, thick, t, v * Math.PI * 2);
    return { p, c: blend(blend(BACK, BELLY, clamp(0.3 + (blotches(p[0] * 4, p[1] * 4, p[2] * 4) - 0.5) * 0.7)), DARK, rise(0.5, 1, t) * 0.75), long: 0.055 * (1 - 0.7 * rise(0.55, 0.95, t)) };
  }, true);
  const uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * LEG_HAIRS[0], uv.getY(i) * LEG_HAIRS[1]);
  return g;
}

export function makeModel(detail: 1 | 0.6, water: Water, smooth: boolean, weak: boolean): Model {
  const shared = { ...water, uBeat: { value: 0 }, uSwish: { value: 0.2 }, uSpot: { value: new Vector3() }, uSize: { value: 2 }, uDim: { value: 0 } };
  /** `high` is how far out a layer of fur is, 0 to 1. A leg is moved as a whole, so it does not swing with the tail. */
  function material(roughness: number, { high, leg = false, pores = false }: { high?: number; leg?: boolean; pores?: boolean } = {}): Matter {
    const fur = high !== undefined;
    const m = matter(weak, { vertexColors: true, roughness, side: fur ? FrontSide : DoubleSide, dithering: true, alphaToCoverage: fur && smooth && high > 0 });
    const kind = `${fur ? '#define FUR\n' : ''}${fur && smooth ? '#define SMOOTH\n' : ''}${pores ? '#define PORES\n' : ''}`;
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, shared, { uHigh: { value: high ?? 0 }, uRoot: { value: leg ? 0.8 : 0.4 } }, leg && { uSwish: { value: 0 } });
      shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${kind}${VERTEX}`).replace('#include <begin_vertex>', PLACE);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${kind}${FRAGMENT}`).replace('#include <color_fragment>', PAINT).replace('#include <opaque_fragment>', EDGE);
    };
    m.customProgramCacheKey = () => `platypus ${kind}`;
    return m;
  }
  const group = new Group();
  const put = (to: Group, g: BufferGeometry, m: Matter): Mesh => {
    const mesh = new Mesh(g, m);
    // Its points move after three has measured it.
    mesh.frustumCulled = false;
    to.add(mesh);
    return mesh;
  };

  const made = detail === 1 ? 16 : 8;
  const body = furry(...(detail === 1 ? [240, 96] : [144, 58]) as [number, number]);
  put(group, body, material(1, { high: 0 }));
  const shells = Array.from({ length: made }, (_, i) => put(group, body, material(0.75, { high: (i + 1) / made })));

  const pores = material(0.58, { pores: true });
  for (const g of [leather(true), leather(false)]) put(group, g, pores);
  put(group, shield(), material(0.6));
  /** Only its eyes are wet and black: anything else that shone like them would look like more eyes. */
  const wet = material(0.08);
  const dull = material(1);
  const lidded = material(0.85);

  /** Things that close: each gets how shut they are. */
  const closing: ((shut: number) => void)[] = [];
  const slit = (at: Vec3, size: Vec3, colour: Rgb, leaves: number): Group => {
    const g = new Group();
    g.position.set(...at);
    put(g, ball([0, 0, 0], size, colour), dull);
    group.add(g);
    closing.push((shut) => { g.scale.set(1, mix(1, leaves, shut), mix(1, leaves, shut)); });
    return g;
  };
  for (const side of [1, -1] as const) {
    const [x, y, z] = bill(true, NOSTRIL.t, side > 0 ? NOSTRIL.v : 1 - NOSTRIL.v);
    slit([x, y, z], [0.05, 0.012, 0.022], blend(LEATHER_DARK, NIGHT, 0.6), 0.12);
    slit(onSide(EAR, side, 0.004), [0.07, 0.011, 0.012], DARK, 0.1).lookAt(new Vector3(...onSide(EAR, side, 1)));

    // An eye looks out from the side of the head. Two lids, each half a ball, turn until they meet.
    const eye = new Group();
    eye.position.set(...onSide(EYE, side, 0.012));
    eye.lookAt(new Vector3(...onSide(EYE, side, 1)).add(new Vector3(0.25, 0, 0)));
    put(eye, ball([0, 0, 0], [0.068, 0.068, 0.068], NIGHT), wet);
    put(eye, ball([side * 0.02, 0.026, 0.056], [0.012, 0.012, 0.008], [1, 1, 1]), wet);
    const lids = [1, -1].map((up) => {
      const lid = new Group();
      put(lid, tint(new SphereGeometry(0.079, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.12, up, 1), blend(BACK, DARK, up > 0 ? 0.55 : 0.25)), lidded);
      eye.add(lid);
      return lid;
    });
    const seam = put(eye, ball([0, 0.004, 0.004], [0.092, 0.005, 0.08], NIGHT), lidded);
    closing.push((shut) => {
      seam.visible = shut > 0.75;
      lids.forEach((lid, i) => { lid.rotation.x = (i ? 1 : -1) * mix(i ? 1.05 : 0.8, -0.06, shut); });
      // Shut, it sinks into the groove until only a fold of skin shows.
      eye.scale.z = mix(1, 0.62, shut);
    });
    group.add(eye);
  }

  /** The legs have fewer layers of fur than the body. These are the layers of the body that each stands for. */
  const every = made / 4;
  const legFur = [0, 1, 2, 3, 4].map((i) => material(i ? 0.75 : 1, { high: i / 4, leg: true }));
  const legShells: { mesh: Mesh; layer: number }[] = [];
  const bare = material(0.55, { leg: true });

  interface Leg { side: 1 | -1; hip: Group; fan: Group; own: Group; y: number; x: number }
  function leg(spot: Spot, side: 1 | -1, shape: Foot, long: number, thick: number): Leg {
    const [x, y, z] = onSide(spot, side, -0.16);
    const [hip, own, fan] = [new Group(), new Group(), new Group()];
    hip.position.set(x, y, z);
    own.scale.z = side;
    fan.position.z = long * 0.88;
    hip.add(own);
    own.add(fan);
    const fur = sleeve(long, thick);
    for (const [i, m] of legFur.entries()) { const mesh = put(own, fur, m); if (i) legShells.push({ mesh, layer: i * every }); }
    for (const g of foot(shape)) put(fan, g, bare);
    group.add(hip);
    return { side, hip, fan, own, x, y };
  }
  const hands = ([1, -1] as const).map((side) => leg(FRONT_LEG, side, FRONT_FOOT, 0.74, 0.235));
  const feet = ([1, -1] as const).map((side) => leg(BACK_LEG, side, BACK_FOOT, 0.74, 0.22));
  // The spur grows out of the inside of the ankle.
  const ANKLE: Vec3 = [-0.1, 0.06, 0.6];
  const SPUR_TIP: Vec3 = [ANKLE[0] - SPUR_SHOWN * 0.86, ANKLE[1] + SPUR_SHOWN * 0.34, ANKLE[2] + SPUR_SHOWN * 0.38];
  for (const { own } of feet) put(own, horn(ANKLE, SPUR_TIP, 0.06, [0, 0.045, 0], HORN, TOE), material(0.3, { leg: true }));

  const swing = (x: number) => { const w = 1 - rise(-5, 2.4, x); return shared.uSwish.value * w * w * Math.sin(shared.uBeat.value + x * 0.55); };
  const here = (to: Group, at: Vec3) => to.localToWorld(new Vector3(...at));
  const onSkin = (spot: Spot, side: 1 | -1) => { const [x, y, z] = onSide(spot, side, 0.1); return here(group, [x, y + swing(x), z]); };
  // Where the feet are in their stroke. It starts with the right one pushing.
  let beat = 1.1;

  return {
    group,
    pose(time, dt, { shut, stroke, swish }) {
      water.uSea.value = time;
      shared.uBeat.value = time * 1.5;
      shared.uSwish.value = swish;
      beat += dt * 3.1 * stroke;
      group.position.y = Math.sin(time * 0.9) * 0.05;
      group.rotation.set(Math.sin(beat) * 0.03, 0, Math.sin(time * 0.55) * 0.02);
      for (const { side, hip, fan, x, y } of hands) {
        // The front feet take turns. Each pushes back with its paddle open, then comes forward with it folded.
        const at = beat + (side > 0 ? 0 : Math.PI);
        const push = rise(-0.35, 0.35, Math.sin(at));
        hip.position.y = y + swing(x);
        hip.rotation.set(side * (0.4 + 0.14 * Math.sin(at)), side * (0.08 + 0.6 * Math.cos(at)), 0);
        fan.scale.x = mix(0.5, 1.04, push);
        fan.rotation.set(0.1, 0, -0.55 * push);
      }
      for (const [i, { side, hip, x, y }] of feet.entries()) {
        hip.position.y = y + swing(x);
        hip.rotation.set(side * 0.28, -side * (1 + Math.sin(time * 0.7 + i) * 0.1), 0);
      }
      for (const close of closing) close(shut);
      group.updateMatrixWorld(true);
    },
    spotOf(part, side = 1) {
      const i = side > 0 ? 0 : 1;
      if (part === 'bill') return here(group, [X(0.035), 0.14, 0]);
      if (part === 'eyes') return here(group, onSide(EYE, side));
      if (part === 'feet') return here(hands[i]!.fan, [0, 0, 0.62 * FRONT_FOOT.size]);
      if (part === 'spur') return here(feet[i]!.own, SPUR_TIP);
      return onSkin(part === 'fur' ? [0.47, 1.35] : [0.94, 1.4], 1);
    },
    light(spot, size, dim) {
      shared.uSpot.value.copy(spot);
      shared.uSize.value = size;
      shared.uDim.value = dim;
    },
    setLayers(layers) {
      const shown = new Set(shellsShown(made, layers));
      shells.forEach((shell, i) => { shell.visible = shown.has(i + 1); });
      for (const { mesh, layer } of legShells) mesh.visible = shown.has(layer);
    },
  };
}
