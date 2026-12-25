import { Color, Mesh, Vector3, type BufferAttribute, type MeshStandardMaterial } from 'three';
import { expect, test } from 'vitest';
import { EAR, EYE, NOSTRIL, bill, onSide, type Vec3 } from '../../site/src/front/body.ts';
import { makeModel } from '../../site/src/front/model.ts';
import { makeWater } from '../../site/src/front/water.ts';

/** The platypus at rest, as the page builds it. */
function atRest(): Mesh[] {
  const model = makeModel(0.6, makeWater(128), true, false);
  model.pose(0, 0, { shut: 0, stroke: 0, swish: 0 });
  model.group.updateMatrixWorld(true);
  const all: Mesh[] = [];
  model.group.traverse((one) => { if (one instanceof Mesh) all.push(one); });
  return all;
}
const at = (one: Mesh) => one.getWorldPosition(new Vector3());
const near = (one: Mesh, places: Vec3[], reach: number) => places.some((p) => at(one).distanceTo(new Vector3(...p)) < reach);
const both = (place: (side: 1 | -1) => Vec3): Vec3[] => [place(1), place(-1)];

/** How light its colour is, 0 to 1. */
function light(one: Mesh): number {
  const colour = one.geometry.getAttribute('color') as BufferAttribute;
  return new Color(colour.getX(0), colour.getY(0), colour.getZ(0)).getHSL({ h: 0, s: 0, l: 0 }).l;
}

const eyes = both((side) => onSide(EYE, side));
const ears = both((side) => onSide(EAR, side));
const nostrils = both((side) => bill(true, NOSTRIL.t, side > 0 ? NOSTRIL.v : 1 - NOSTRIL.v));

test('it has two eyes, and nothing else on it is black and shiny like one', () => {
  const shining = atRest().filter((one) => (one.material as MeshStandardMaterial).roughness < 0.5 && light(one) < 0.05);
  for (const eye of eyes) expect(shining.filter((one) => near(one, [eye], 0.1)).length).toBeGreaterThan(0);
  expect(shining.filter((one) => !near(one, eyes, 0.1)).map((one) => at(one).toArray().map((v) => Number(v.toFixed(2))))).toEqual([]);
});

test('an ear opening is a slit in the fur, as dark as the fur and not black', () => {
  const slits = atRest().filter((one) => near(one, ears, 0.06));
  expect(slits).toHaveLength(2);
  for (const slit of slits) {
    slit.geometry.computeBoundingBox();
    const size = slit.geometry.boundingBox!.getSize(new Vector3()).toArray().sort((a, b) => b - a);
    expect(size[0]! / size[2]!).toBeGreaterThan(5);
    expect(light(slit)).toBeGreaterThan(0.01);
  }
});

test('its nostrils are still there', () => {
  expect(atRest().filter((one) => near(one, nostrils, 0.06))).toHaveLength(2);
});
