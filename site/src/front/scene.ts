import {
  ACESFilmicToneMapping, AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, DirectionalLight, Fog, HemisphereLight, PerspectiveCamera, Points, PointsMaterial, Scene, Vector3, WebGLRenderer,
} from 'three';
import { PARTS, type Part } from '../../../content/schema.ts';
import { clamp } from './curve.ts';
import { makeModel, type Hold } from './model.ts';
import { slower, SMALL_PX, startPace } from './pace.ts';
import { FAR, makePond } from './pond.ts';
import type { Scene3D } from './scene-type.ts';
import { STACKED } from './screen.ts';
import { makeShrimp } from './shrimp.ts';
import { makeWater } from './water.ts';

/** turn, tilt and distance of the camera, and the point it looks at. */
export type View = [turn: number, tilt: number, distance: number, x: number, y: number, z: number];

/** How to look at each part, which way it faces, and how much of the platypus around it stays lit. */
const LOOKS: Record<Part, { turn: number; tilt: number; far: number; faces: [number, number, number]; size: number }> = {
  bill: { turn: 1, tilt: 0.42, far: 6.6, faces: [0.5, 0.8, 0.1], size: 1.9 },
  eyes: { turn: 0.72, tilt: 0.34, far: 4.6, faces: [0.2, 0.5, 0.8], size: 1.2 },
  feet: { turn: 0.5, tilt: 0.42, far: 8.6, faces: [0, 0.4, 0.9], size: 2.2 },
  fur: { turn: 0.15, tilt: 0.5, far: 7.4, faces: [0, 1, 0.2], size: 2.3 },
  spur: { turn: -0.55, tilt: 0.42, far: 4.6, faces: [-0.2, 0.3, 0.9], size: 1.1 },
  tail: { turn: -0.6, tilt: 0.5, far: 8.2, faces: [0, 1, 0.2], size: 2.1 },
};
/** The parts that have a twin on the platypus's other side. */
const TWINS = new Set<Part>(['eyes', 'feet', 'spur']);
/** Where the shrimp is, from the bill. On an upright screen the open card is below the bill, so there it is beside it, */
const PREY = { below: new Vector3(1.2, -0.58, 0.5), beside: new Vector3(0.9, 0.2, -0.55) };
/** and the picture moves over by this share of its width, to make room. */
const ASIDE = 0.12;
const REST: Hold = { shut: 0, stroke: 1, swish: 0.2 };
const WHOLE_TURN = 2 * Math.PI;
/** How much of the pond the camera sees across, for each unit of distance on a square stage. */
const SEEN = 2 * Math.tan((15 * Math.PI) / 180);
/** Room for a dot and its name at the right edge. */
const EDGE_PX = 60;
/** Below this share of an upright stage are the row of names and the hint. */
const FLOOR = 0.85;
const LOWEST = -3;

/** The part of the stage that words cover, as shares of its size: up to `right` when they are beside the platypus. Otherwise from `top` to `bottom`: a card below the platypus, or the introduction above it. */
export interface Covered { right: number; top: number; bottom: number }
/** A picture that takes longer than this, a little under 30 a second, is made easier to draw. */
const SLOW_MS = 35;
/** A device without a graphics card draws at most every second screen, so the rest of the page stays quick. */
const WEAK_MS = 30;

const any = (a: number, b: number) => a + Math.random() * (b - a);

function roundPicture(paint: (g: CanvasRenderingContext2D) => void): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  paint(canvas.getContext('2d')!);
  return new CanvasTexture(canvas);
}
const softDot = () => roundPicture((g) => {
  const glow = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  for (const [at, alpha] of [[0, 1], [0.5, 0.6], [1, 0]] as const) glow.addColorStop(at, `rgb(255 255 255 / ${alpha})`);
  g.fillStyle = glow;
  g.fillRect(0, 0, 64, 64);
});
const bubblePicture = () => roundPicture((g) => {
  g.strokeStyle = g.fillStyle = '#fff';
  g.lineWidth = 4;
  g.beginPath(); g.arc(32, 32, 26, 0, 7); g.stroke();
  g.globalAlpha = 0.16; g.fill(); g.globalAlpha = 1;
  g.beginPath(); g.arc(23, 22, 5, 0, 7); g.fill();
});

/** Draws the platypus in its pond, on a canvas that already has a WebGL context. */
export function mountScene(canvas: HTMLCanvasElement, context: WebGL2RenderingContext, { calm, weak = false, covered = () => ({ right: 0, top: 1, bottom: 0 }), onLost }: { calm: boolean; weak?: boolean; covered?: () => Covered; onLost: () => void }): Scene3D & { pose(view: View): void } {
  const renderer = new WebGLRenderer({ canvas, context });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  const scene = new Scene();
  const fog = scene.fog = new Fog(FAR, 13, 38);
  const camera = new PerspectiveCamera(30, 1, 0.1, 140);
  const light = (colour: string, strength: number, x: number, y: number, z: number) => { const l = new DirectionalLight(colour, strength); l.position.set(x, y, z); scene.add(l); return l; };
  scene.add(new HemisphereLight('#fbeec4', '#24483d', 2.1));
  light('#ffe7b0', 3, 3, 9, 5);
  light('#ffdc92', 1.6, -6, 3, -7);
  const lamp = light('#eaf6e4', 0.6, 0, 0, 9);

  const small = innerWidth <= SMALL_PX || weak;
  const water = makeWater(small ? 128 : 256);
  const pond = makePond(scene, water, weak);
  const model = makeModel(small ? 0.6 : 1, water, context.getContextAttributes()?.antialias === true, weak);
  scene.add(model.group);
  let pace = startPace(innerWidth, weak);
  model.setLayers(pace.layers);

  /* Drifting specks, bubbles, and the tiny sparks that living things give off. */
  function cloud(count: number, size: number, color: string, map: CanvasTexture, opacity: number) {
    const at = new Float32Array(count * 3).fill(99);
    const attribute = new BufferAttribute(at, 3);
    const points = new Points(new BufferGeometry().setAttribute('position', attribute), new PointsMaterial({ size, color, map, transparent: true, opacity, depthWrite: false }));
    points.frustumCulled = false;
    scene.add(points);
    return { count, points, set(i: number, x: number, y: number, z: number) { at.set([x, y, z], i * 3); attribute.needsUpdate = true; } };
  }
  const dot = softDot();
  const specks = cloud(150, 0.06, '#fff3c9', dot, 0.5);
  const speck = Array.from({ length: specks.count }, () => ({ x: any(-11, 11), y: any(-3.4, 5), z: any(-7, 7) }));
  const sparks = cloud(110, 0.17, '#a9dcff', dot, 0.95);
  sparks.points.material.blending = AdditiveBlending;
  const pulse = Array.from({ length: sparks.count }, () => ({ t: any(0, 1), x: any(-0.12, 0.12), y: any(-1, 1), z: any(-1, 1), v: any(0.4, 0.75) }));
  const prey = makeShrimp(water, weak);
  scene.add(prey.group);
  const bubbles = cloud(60, 0.14, '#ffffff', bubblePicture(), 0.8);
  const rising = Array.from({ length: bubbles.count }, () => ({ life: 0, x: 0, y: 0, z: 0, v: 0 }));
  let nextBubble = 0;

  /* What the platypus is doing, and what it is on its way to. */
  let part: Part | null = null;
  let hold: Hold = { ...REST };
  let goal: Hold = { ...REST };
  let sense = 0;
  let sensing = 0;
  let doing: Part | null = null;
  /** For how many seconds more it does that, counted in pictures: on a slow device nothing is over before it could be seen. */
  let lasts = 0;
  let dim = 0;
  let spun = { turn: 0, tilt: 0 };
  let spunAt = -1e9;
  let idle = 0;
  let clock = 0;
  let fixed: View | null = null;
  let eye: { turn: number; tilt: number; far: number; x: number; y: number; z: number; right: number; down: number } | null = null;
  const seen = new Map(PARTS.map((p) => [p, { x: 0, y: 0, shown: false }]));

  let [width, height] = [1, 1];
  let words: Covered = { right: 0, top: 1, bottom: 0 };
  let resized = true;
  function fit(): void {
    resized = false;
    words = covered();
    [width, height] = [canvas.clientWidth || 1, canvas.clientHeight || 1];
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, pace.sharp));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    canvas.dataset.layers = String(pace.layers);
  }

  /** Where the camera should be. */
  function aim(): NonNullable<typeof eye> {
    if (fixed) { const [turn, tilt, far, x, y, z] = fixed; return { turn, tilt, far, x, y, z, right: 0, down: 0 }; }
    const stacked = STACKED.matches;
    /** The share of the width that is left for the platypus. */
    const free = 1 - words.right;
    if (part) {
      const look = LOOKS[part];
      const at = model.spotOf(part);
      return {
        turn: look.turn + spun.turn, tilt: clamp(look.tilt + spun.tilt, -0.35, 1.3), far: look.far * Math.max(1, stacked ? (0.95 * height) / width : (1.15 * height) / (width * free)),
        x: at.x * 0.9, y: at.y * 0.8, z: at.z * 0.6, right: stacked ? ASIDE * sensing : -words.right / 2, down: stacked ? 0.47 - words.top / 2 : 0,
      };
    }
    const edge = EDGE_PX / width;
    /** Far enough away for the whole animal to fit beside the words, or across an upright screen. */
    const far = Math.max(16.6, ((stacked ? 10.1 : 10.2 / (free - edge)) * height) / (SEEN * width));
    return { turn: 0.5 + spun.turn + Math.sin(idle * 0.35) * 0.14, tilt: clamp(0.2 + spun.tilt, -0.35, 1.3), far, x: 0.25, y: -0.15, z: 0, right: stacked ? 0 : (edge - words.right) / 2, down: stacked ? 0.5 - (words.bottom + FLOOR) / 2 : 0 };
  }

  function bubble(dt: number): void {
    nextBubble -= dt;
    if (nextBubble < 0 && dt > 0) {
      nextBubble = any(0.12, 0.7);
      const b = rising.find((r) => r.life <= 0);
      if (b) { const at = model.spotOf('fur'); Object.assign(b, { life: any(1.6, 3), x: at.x + any(-1.6, 1.8), y: at.y - any(0.05, 0.3), z: any(-0.8, 0.8), v: any(0.7, 1.3) }); }
    }
    for (const [i, b] of rising.entries()) {
      b.life -= dt;
      b.y += b.v * dt;
      b.x -= 0.5 * dt;
      if (b.life > 0) bubbles.set(i, b.x + Math.sin(clock * 5 + i) * 0.04, b.y, b.z); else bubbles.set(i, 99, 99, 99);
    }
  }

  function draw(dt: number): void {
    // A canvas is wiped when its size changes, so that is only done right before drawing on it.
    if (resized) fit();
    const flow = calm ? 0 : dt;
    /** How far to move towards a goal in this picture. Nothing glides for someone who asked for less motion. */
    const step = (speed: number) => (calm || fixed ? 1 : 1 - Math.exp(-dt * speed));
    clock += flow;
    if (lasts > 0 && (lasts -= dt) <= 0) rest();
    if (!part) idle += flow;
    hold = { shut: hold.shut + (goal.shut - hold.shut) * step(7), stroke: hold.stroke + (goal.stroke - hold.stroke) * step(4), swish: hold.swish + (goal.swish - hold.swish) * step(3) };
    if (Math.abs(hold.shut - goal.shut) < 0.005) hold.shut = goal.shut;
    sense += (sensing - sense) * step(3);
    dim += ((part ? 1 : 0) - dim) * step(3);
    model.pose(clock, flow, hold);
    if (part) model.light(model.spotOf(part), LOOKS[part].size, dim); else model.light(new Vector3(), 2, dim);

    const to = aim();
    const near = step(performance.now() - spunAt < 200 ? 14 : 2.6);
    if (!eye) eye = to; else for (const k of Object.keys(to) as (keyof typeof to)[]) eye[k] += (to[k] - eye[k]) * near;
    const flat = Math.cos(eye.tilt) * eye.far;
    // It never goes under the floor.
    camera.position.set(eye.x + Math.sin(eye.turn) * flat, Math.max(LOWEST, eye.y + Math.sin(eye.tilt) * eye.far), eye.z + Math.cos(eye.turn) * flat);
    camera.lookAt(eye.x, eye.y, eye.z);
    camera.setViewOffset(width, height, eye.right * width, eye.down * height, width, height);
    camera.updateMatrixWorld();
    lamp.position.copy(camera.position);
    fog.near = eye.far * 0.85;
    fog.far = eye.far * 1.15 + 20;
    pond.follow(camera.position, eye.turn, width / height);
    pond.shade(fixed || STACKED.matches || part ? 0 : words.right, !fixed && STACKED.matches && !part ? words.bottom : 0);

    for (const [i, s] of speck.entries()) { s.x = s.x < -11 ? 11 : s.x - flow * 0.5; specks.set(i, s.x, s.y, s.z); }
    sparks.points.visible = prey.group.visible = sense > 0.03;
    if (sparks.points.visible) {
      const bill = model.spotOf('bill');
      const from = (STACKED.matches ? PREY.beside : PREY.below).clone().add(bill);
      prey.pose(from, clock, sense);
      for (const [i, p] of pulse.entries()) {
        p.t = (p.t + flow * p.v) % 1;
        // Out from the shrimp every way, then in to the bill.
        const spread = Math.sin(p.t * Math.PI) * 0.34;
        sparks.set(i, from.x + (bill.x + 0.25 - from.x) * p.t + p.x, from.y + (bill.y - 0.12 - from.y) * p.t + p.y * spread, from.z + (bill.z - from.z) * p.t + p.z * (spread + 0.2 * p.t));
      }
      // A soft beat, twice a second: well under the three a second that can harm some people.
      sparks.points.material.opacity = sense * (0.72 + 0.23 * Math.sin(clock * 12.5));
    }
    bubble(flow);

    const side = camera.position.z < 0 ? -1 : 1;
    for (const p of PARTS) {
      const twin = TWINS.has(p) ? side : 1;
      const at = model.spotOf(p, twin);
      const faces = new Vector3(...LOOKS[p].faces);
      faces.z *= twin;
      const shown = faces.normalize().dot(camera.position.clone().sub(at).normalize()) > -0.1;
      at.project(camera);
      seen.set(p, { x: ((at.x + 1) / 2) * width, y: ((1 - at.y) / 2) * height, shown });
    }
    // From its tail to its head, and from its back to its feet.
    canvas.dataset.shrimp = sense < 0.9 ? '' : [[-0.33, 0.12], [0.36, 0.12], [-0.33, -0.2], [0.36, -0.2]].map(([x, y]) => {
      const at = prey.group.localToWorld(new Vector3(x, y, 0)).project(camera);
      return `${Math.round(((at.x + 1) / 2) * width)},${Math.round(((1 - at.y) / 2) * height)}`;
    }).join(' ');
    renderer.render(scene, camera);
    canvas.dataset.frames = String(Number(canvas.dataset.frames ?? 0) + 1);
    canvas.dataset.turn = eye.turn.toFixed(2);
    canvas.dataset.shut = hold.shut.toFixed(2);
    api.onFrame();
  }

  /* One picture after another while the platypus can be seen. For less motion, one picture whenever something changed. */
  let running = 0;
  let before = 0;
  let visible = false;
  let took = 0;
  let pictures = 0;
  function frame(now: number): void {
    const gap = now - before;
    if (weak && !calm && gap < WEAK_MS) { running = requestAnimationFrame(frame); return; }
    before = now;
    running = 0;
    draw(Math.min(0.1, gap / 1000));
    if (calm) return;
    running = requestAnimationFrame(frame);
    // The first pictures are slow on every device.
    if (gap > 500 || Number(canvas.dataset.frames) < 10) return;
    took += gap;
    pictures++;
    if (took < 1000) return;
    const easier = took / pictures > SLOW_MS ? slower(pace) : null;
    if (easier) { pace = easier; model.setLayers(pace.layers); resized = true; }
    took = pictures = 0;
  }
  function wake(): void {
    const run = visible && !document.hidden;
    if (run && !running) { before = performance.now(); running = requestAnimationFrame(frame); }
    if (!run && running) { cancelAnimationFrame(running); running = 0; }
  }
  const watch = new IntersectionObserver(([entry]) => { visible = entry!.isIntersecting; wake(); });
  const measure = new ResizeObserver(() => { resized = true; wake(); });
  document.addEventListener('visibilitychange', wake);
  const lost = (e: Event) => { e.preventDefault(); onLost(); };
  canvas.addEventListener('webglcontextlost', lost);

  function rest(): void {
    lasts = 0;
    doing = null;
    goal = { ...REST };
    sensing = 0;
  }
  const goOn = (seconds: number) => { if (!calm) lasts = seconds; };

  const api = {
    onFrame: () => {},
    look(to: Part | null) {
      rest();
      part = to;
      words = covered();
      spun = { turn: 0, tilt: 0 };
      // Whatever turns were spun, go the short way round.
      if (eye) eye.turn -= Math.round((eye.turn - aim().turn) / WHOLE_TURN) * WHOLE_TURN;
      wake();
    },
    act(what: Part) {
      const again = doing === what;
      rest();
      // With nothing moving, a second press puts the platypus back as it was.
      if (calm && again) { wake(); return; }
      doing = what;
      if (what === 'bill') { sensing = 1; goOn(4); }
      if (what === 'eyes') { goal.shut = 1; goOn(3.5); }
      if (what === 'feet') { goal.stroke = 2.6; goOn(4.5); }
      if (what === 'tail') { goal.swish = 0.75; goOn(4); }
      wake();
    },
    dotAt: (which: Part) => seen.get(which)!,
    spin(turn: number, tilt: number) {
      spun = { turn: spun.turn + turn, tilt: clamp(spun.tilt + tilt, -1.1, 1.1) };
      spunAt = performance.now();
      wake();
    },
    pose(view: View) {
      fixed = view;
      wake();
    },
    stop() {
      watch.disconnect();
      measure.disconnect();
      document.removeEventListener('visibilitychange', wake);
      canvas.removeEventListener('webglcontextlost', lost);
      cancelAnimationFrame(running);
      visible = false;
      renderer.dispose();
    },
  };
  watch.observe(canvas);
  measure.observe(canvas);
  return api;
}
