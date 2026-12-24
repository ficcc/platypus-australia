import {
  BackSide, BufferAttribute, Color, DoubleSide, InstancedMesh, Mesh, MeshStandardMaterial, Object3D, PlaneGeometry, ShaderMaterial, SphereGeometry, Vector3, type Scene,
} from 'three';
import { blotches, clamp, mix } from './curve.ts';
import { LIT, underWater, type Water } from './water.ts';

/** The colour of the water far away. */
export const FAR = '#2f5a4e';
const FLOOR = -3.7;

/** The same numbers every time, so the pond in the still picture is the pond in 3D. */
function dice(seed: number): (low: number, high: number) => number {
  let n = seed;
  return (low, high) => {
    n = (n + 0x6d2b79f5) | 0;
    let t = Math.imul(n ^ (n >>> 15), 1 | n);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return low + (((t ^ (t >>> 14)) >>> 0) / 2 ** 32) * (high - low);
  };
}
/** Colours as they show on the screen: nothing is done to them after this. */
const shown = (hex: string) => { const n = parseInt(hex.slice(1), 16); return new Vector3((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };
const GRAIN = `float grain(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453) - .5; }`;

export interface Pond {
  /** Keeps the water round the camera, and the light falling the right way for where it looks. `shape` is the stage's width for its height. */
  follow(eye: Vector3, turn: number, shape: number): void;
  /** Darkens the side or the top that words lie on, in shares of the screen. */
  shade(right: number, top: number): void;
}

/** Everything round the platypus: the water, the floor, the stones and the plants. */
export function makePond(scene: Scene, water: Water, weak: boolean): Pond {
  /* The water: lighter towards the surface, which glitters from below. */
  const sky = new Mesh(new SphereGeometry(60, 32, 24), new ShaderMaterial({
    side: BackSide, depthWrite: false, toneMapped: false,
    uniforms: { ...water, uFar: { value: shown(FAR) }, uMiddle: { value: shown('#4f7d5f') }, uHigh: { value: shown('#c9b466') } },
    vertexShader: 'varying vec3 vWay; void main() { vWay = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 vWay; uniform vec3 uFar, uMiddle, uHigh; ${LIT} ${GRAIN}
      void main() {
        vec3 way = normalize(vWay);
        vec3 c = mix(uFar, uMiddle, smoothstep(-.02, .22, way.y));
        c = mix(c, uHigh, smoothstep(.16, .62, way.y));
        float near = smoothstep(.05, .4, way.y);
        if (near > 0.) c += near * .5 * litAt(way.xz / way.y * 5.) * vec3(1., .95, .7);
        gl_FragColor = vec4(c + grain(gl_FragCoord.xy) / 200., 1.);
      }`,
  }));
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  scene.add(sky);

  /* The floor: mud in soft mounds, lighter and darker. */
  const mud = new PlaneGeometry(130, 100, 90, 70).rotateX(-Math.PI / 2);
  const place = mud.getAttribute('position');
  const paint = new Float32Array(place.count * 3);
  const [dark, light, c] = [new Color('#453f2c'), new Color('#74694a'), new Color()];
  for (let i = 0; i < place.count; i++) {
    const [x, z] = [place.getX(i), place.getZ(i)];
    const n = blotches(x * 0.21 + 40, 0.5, z * 0.21 + 40);
    place.setY(i, (n - 0.5) * 0.7);
    c.copy(dark).lerp(light, clamp((blotches(x * 0.5, 9, z * 0.5) - 0.25) * 1.7)).toArray(paint, i * 3);
  }
  mud.setAttribute('color', new BufferAttribute(paint, 3));
  mud.computeVertexNormals();
  const floor = new Mesh(mud, underWater(new MeshStandardMaterial({ vertexColors: true, roughness: 1 }), water));
  floor.position.y = FLOOR;
  scene.add(floor);
  const heightAt = (x: number, z: number) => FLOOR + (blotches(x * 0.21 + 40, 0.5, z * 0.21 + 40) - 0.5) * 0.7;

  const many = (count: number, geometry: SphereGeometry | PlaneGeometry, material: MeshStandardMaterial, set: (one: Object3D, colour: Color, i: number) => void) => {
    const mesh = new InstancedMesh(geometry, material, count);
    const [one, colour] = [new Object3D(), new Color()];
    for (let i = 0; i < count; i++) { set(one, colour, i); one.updateMatrix(); mesh.setMatrixAt(i, one.matrix); mesh.setColorAt(i, colour); }
    mesh.frustumCulled = false;
    scene.add(mesh);
  };

  /* Round river stones, worn smooth: three shapes, turned and stretched. */
  const roll = dice(7);
  const COLOURS = ['#6f6650', '#5a5747', '#857a61', '#4b4f45', '#6d553f', '#8f8468'];
  for (const [shape, count] of [[1, 90], [2.3, 80], [4.1, 70]] as const) {
    const stone = new SphereGeometry(1, 26, 18);
    const p = stone.getAttribute('position');
    const speckle = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const v = new Vector3().fromBufferAttribute(p, i);
      const k = 0.82 + 0.36 * blotches(v.x * 0.9 + shape * 5, v.y * 0.9, v.z * 0.9 + shape);
      p.setXYZ(i, v.x * k, v.y * k, v.z * k);
      speckle.fill(0.72 + 0.5 * blotches(v.x * 5 + shape * 9, v.y * 5, v.z * 5), i * 3, i * 3 + 3);
    }
    stone.setAttribute('color', new BufferAttribute(speckle, 3));
    stone.computeVertexNormals();
    many(count, stone, underWater(new MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), water, { glow: 0.8 }), (one, colour) => {
      const size = roll(0.13, 0.6) * (roll(0, 1) < 0.12 ? 2.2 : 1);
      const [x, z] = [roll(-20, 20), roll(-21, 7)];
      one.position.set(x, heightAt(x, z) + size * 0.14, z);
      one.rotation.set(roll(-0.2, 0.2), roll(0, 6), roll(-0.2, 0.2));
      one.scale.set(size * roll(0.95, 1.5), size * 0.58, size);
      colour.set(COLOURS[Math.floor(roll(0, COLOURS.length - 0.001))]!).multiplyScalar(roll(0.85, 1.15));
    });
  }

  /* Gravel between them. */
  const grit = dice(3);
  const pebble = new SphereGeometry(1, 9, 6);
  pebble.setAttribute('color', new BufferAttribute(new Float32Array(pebble.getAttribute('position').count * 3).fill(0.95), 3));
  many(weak ? 200 : 520, pebble, underWater(new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), water, { glow: 0.8 }), (one, colour) => {
    // More of it in some places than in others.
    let [x, z] = [grit(-14, 14), grit(-12, 7)];
    if (blotches(x * 0.5, 3, z * 0.5) < 0.5) [x, z] = [grit(-14, 14), grit(-12, 7)];
    const size = grit(0.025, 0.1);
    one.position.set(x, heightAt(x, z) + size * 0.2, z);
    one.rotation.set(grit(-0.4, 0.4), grit(0, 6), grit(-0.4, 0.4));
    one.scale.set(size * grit(0.9, 1.6), size * 0.6, size);
    colour.set(COLOURS[Math.floor(grit(0, COLOURS.length - 0.001))]!).multiplyScalar(grit(0.7, 1.2));
  });

  /* Water plants in clumps, away from the platypus. They lean one way and then the other. */
  const blade = new PlaneGeometry(0.17, 1, 2, 9).translate(0, 0.5, 0);
  const b = blade.getAttribute('position');
  const shades = new Float32Array(b.count * 3);
  for (let i = 0; i < b.count; i++) {
    const [x, y] = [b.getX(i), b.getY(i)];
    b.setXYZ(i, x * (1 - 0.75 * y ** 3), y, Math.abs(x) * 0.25);
    shades.fill(mix(0.35, 1.15, y), i * 3, i * 3 + 3);
  }
  blade.setAttribute('color', new BufferAttribute(shades, 3));
  blade.computeVertexNormals();
  const CLUMPS = [[-13, -9], [-8.5, -14], [-16, -3], [12, -12], [16, -7], [3, -17], [-3, -19], [19, -15]] as const;
  const grow = dice(21);
  many(weak ? 56 : 112, blade, underWater(new MeshStandardMaterial({ vertexColors: true, roughness: 0.65, side: DoubleSide }), water, {
    glow: 0.7,
    // They all lean with the same current, whichever way each blade is turned.
    move: `mat3 turned = mat3(instanceMatrix);
      float start = instanceMatrix[3].x * .35 + instanceMatrix[3].z * .2;
      float up = position.y * position.y * length(turned[1]);
      vec3 lean = up * vec3(-.16 + .13 * sin(uSea * .55 + start) + .035 * sin(uSea * 1.3 + start * 3. + position.y * 4.), 0., .06 * cos(uSea * .4 + start * 2.));
      transformed += (transpose(turned) * lean) / vec3(dot(turned[0], turned[0]), dot(turned[1], turned[1]), dot(turned[2], turned[2]));`,
  }), (one, colour, i) => {
    const [cx, cz] = CLUMPS[i % CLUMPS.length]!;
    const [x, z] = [cx + grow(-1.1, 1.1), cz + grow(-1, 1)];
    one.position.set(x, heightAt(x, z) - 0.05, z);
    one.rotation.set(0, grow(0, 6.3), 0);
    one.scale.set(grow(0.7, 1.2), grow(2.2, 5.6), 0.8);
    colour.set(['#6d7f3a', '#58713b', '#7f8842', '#4c6637'][i % 4]!);
  });

  /* Shafts of light, and a shade for the words to lie on. One sheet in front of everything. */
  const shade = { uTurn: { value: 0 }, uShape: { value: 1 }, uRight: { value: 0 }, uTop: { value: 0 } };
  const veil = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    transparent: true, premultipliedAlpha: true, depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: { ...shade, uSea: water.uSea, uDeep: { value: shown('#0c211f') } },
    vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `varying vec2 vAt; uniform vec3 uDeep; uniform float uSea, uTurn, uShape, uRight, uTop; ${GRAIN}
      void main() {
        float x = vAt.x * 2.6 * uShape + vAt.y * 1.1 + uTurn * 2.4;
        float beam = .5 + .5 * sin(x * 2.1 + sin(x * .9 + uSea * .10) * 1.7 + uSea * .06);
        beam *= .6 + .4 * sin(x * 4.7 - uSea * .13 + 2.);
        float sun = .24 * pow(beam, 2.2) * smoothstep(.12, 1., vAt.y);
        float dark = .66 * (1. - smoothstep(uRight * .55, uRight * 1.35 + .001, vAt.x)) * step(.001, uRight);
        dark = max(dark, .5 * smoothstep(1. - uTop * 1.3 - .001, 1. - uTop * .6, vAt.y) * step(.001, uTop));
        vec3 c = vec3(1., .93, .66) * sun * (1. - dark) + uDeep * dark + grain(gl_FragCoord.xy) / 170.;
        gl_FragColor = vec4(max(c, 0.), dark);
      }`,
  }));
  veil.frustumCulled = false;
  veil.renderOrder = 10;
  scene.add(veil);

  return {
    follow(eye, turn, shape) { sky.position.copy(eye); shade.uTurn.value = turn; shade.uShape.value = shape; },
    shade(right, top) { shade.uRight.value = right; shade.uTop.value = top; },
  };
}
