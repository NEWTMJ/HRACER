import * as THREE from 'three';
import { pbr } from './textures.js';

function profile(points, width) {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: width, bevelThickness: .12, bevelSize: .1, bevelSegments: 3 });
  g.translate(0, 0, -width / 2); g.rotateY(Math.PI / 2); // nose points to -z
  return g;
}
const body = profile([[-2.2,.35],[2.2,.35],[2.3,.7],[1.2,.95],[-1.9,1.05],[-2.25,.85]], 1.7);
const cabin = profile([[-1.3,1],[.9,.95],[.2,1.5],[-.8,1.52]], 1.45);
const wheel = new THREE.CylinderGeometry(.42, .42, .35, 24).rotateZ(Math.PI / 2);
const box = new THREE.BoxGeometry(1, 1, 1);
const paint = pbr('#e8e8e8', { rust: 6, scratches: 60, metal: .6, rough: .3 });
for (const t of [paint.map, paint.roughnessMap, paint.bumpMap]) t.repeat.set(.4, .4);
const glass = new THREE.MeshStandardMaterial({ color: '#0a1830', metalness: .9, roughness: .08 });
const tyre = new THREE.MeshStandardMaterial({ color: '#0b0b0d', roughness: .9 });
const tail = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, .1, .15) });
const head = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 3, 2.5) });

export function makeCar(color) {
  const car = new THREE.Group();
  const add = (geo, mat, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); car.add(m);
  };
  add(body, new THREE.MeshPhysicalMaterial({ ...paint, color, clearcoat: 1, clearcoatRoughness: .1 }));
  add(cabin, glass);
  for (const x of [-.9, .9]) for (const z of [-1.45, 1.45]) add(wheel, tyre, x, .42, z);
  for (const x of [-.6, .6]) {
    add(box, tail, x, .82, 2.34, .45, .12, .08);
    add(box, head, x, .68, -2.38, .4, .12, .08);
  }
  return car;
}
