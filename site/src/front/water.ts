import { DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshLambertMaterial, MeshStandardMaterial, RedFormat, RepeatWrapping, type MeshStandardMaterialParameters } from 'three';
import { ripples } from './ripples.ts';

/** What everything under water shares: the time, and the pattern of the light that falls through it. */
export interface Water { uSea: { value: number }; uLit: { value: DataTexture } }
export type Matter = MeshStandardMaterial | MeshLambertMaterial;

/** What things are made of. Without a graphics card nothing shines, which is much less work. */
export function matter(weak: boolean, { roughness, ...rest }: MeshStandardMaterialParameters): Matter {
  return weak ? new MeshLambertMaterial(rest) : new MeshStandardMaterial({ roughness, ...rest });
}

export function makeWater(size: 128 | 256): Water {
  const picture = new DataTexture(ripples(size), size, size, RedFormat);
  picture.wrapS = picture.wrapT = RepeatWrapping;
  picture.magFilter = LinearFilter;
  picture.minFilter = LinearMipmapLinearFilter;
  picture.generateMipmaps = true;
  // The floor is seen from low down.
  picture.anisotropy = 8;
  picture.needsUpdate = true;
  return { uSea: { value: 0 }, uLit: { value: picture } };
}

/** How bright the moving light is at a point, 0 to 1. Two nets of light slide over each other, and both sway. */
export const LIT = `uniform sampler2D uLit; uniform float uSea;
float litAt(vec2 p) {
  vec2 q = p + .24 * vec2(sin(uSea * .7 + p.y * 1.3), sin(uSea * .6 + p.x * 1.1 + 1.));
  return .62 * texture2D(uLit, q * .094 + uSea * vec2(.004, .006)).r + .5 * texture2D(uLit, q.yx * .121 + uSea * vec2(-.006, .003)).r;
}
`;

/** Adds to a material: the moving light, the platypus's soft shadow, and anything else `paint` says. `vAt` is where a point is in the pond. */
export function underWater<M extends Matter>(material: M, water: Water, { move = '', paint = '', glow = 1 }: { move?: string; paint?: string; glow?: number } = {}): M {
  material.dithering = true;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, water, { uGlow: { value: glow } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt; uniform float uSea;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${move}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 inPond = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          inPond = instanceMatrix * inPond;
        #endif
        vAt = (modelMatrix * inPond).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vAt; uniform float uGlow;\n${LIT}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${paint}
        float shade = exp(-(vAt.x * vAt.x / 17. + vAt.z * vAt.z / 2.8));
        diffuseColor.rgb *= (.72 + 2.1 * uGlow * litAt(vAt.xz + vAt.y * .25) * (1. - .75 * shade)) * (1. - .45 * shade);`);
  };
  material.customProgramCacheKey = () => `water${material.type}${move}${paint}`;
  return material;
}
