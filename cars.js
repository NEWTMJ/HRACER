import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pbr } from './textures.js';

// All parts of one material are merged into one mesh: fewer draw calls, less lag
const merge = list => mergeGeometries(list.map(g => g.index ? g.toNonIndexed() : g));
const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
function extrude(shape, width) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: width, curveSegments: 16,
    bevelThickness: .12, bevelSize: .09, bevelSegments: 4 });
  return g.translate(0, 0, -width / 2).rotateY(Math.PI / 2); // nose points to -z
}

const body = new THREE.Shape();
body.moveTo(-2.25, .42); body.lineTo(-2.02, .42);
body.absarc(-1.45, .42, .57, Math.PI, 0, true);
body.lineTo(.88, .42);
body.absarc(1.45, .42, .57, Math.PI, 0, true);
body.lineTo(2.3, .45);
body.quadraticCurveTo(2.45, .72, 1.9, .82);
body.quadraticCurveTo(1.3, 1.04, .8, 1.02);
body.lineTo(-1.6, 1.1);
body.quadraticCurveTo(-2.4, 1.14, -2.25, .42);
const cabin = new THREE.Shape();
cabin.moveTo(-1.5, 1.05); cabin.lineTo(1, 1);
cabin.quadraticCurveTo(.35, 1.56, -.2, 1.58);
cabin.quadraticCurveTo(-.9, 1.58, -1.5, 1.05);

const paintParts = [extrude(body, 1.7), box(1.2, .07, .75, 0, 1.66, .35),
  box(.22, .14, .18, -1.04, 1.16, -.7), box(.22, .14, .18, 1.04, 1.16, -.7)];
const trim = [box(1.6, .22, .2, 0, .46, 2.32), box(1.85, .08, .3, 0, .36, -2.32),
  box(.1, .16, 1.6, -.95, .42, 0), box(.1, .16, 1.6, .95, .42, 0),
];
const tyres = [], chrome = [box(.55, .18, .04, 0, .72, 2.38)];
for (const x of [-.9, .9]) for (const z of [-1.45, 1.45]) {
  tyres.push(new THREE.CylinderGeometry(.43, .43, .36, 28).rotateZ(Math.PI / 2).translate(x, .43, z));
  const face = x + Math.sign(x) * .19;
  chrome.push(new THREE.TorusGeometry(.27, .035, 8, 28).rotateY(Math.PI / 2).translate(face, .43, z));
  for (let i = 0; i < 3; i++)
    chrome.push(new THREE.BoxGeometry(.03, .07, .52).rotateX(i * Math.PI / 3).translate(face, .43, z));
}
for (const x of [-.45, .45])
  chrome.push(new THREE.CylinderGeometry(.09, .09, .2, 16).rotateX(Math.PI / 2).translate(x, .47, 2.45));

const paint = pbr('#e8e8e8', { rust: 5, scratches: 60, metal: .6, rough: .28 });
for (const t of [paint.map, paint.roughnessMap, paint.bumpMap]) t.repeat.set(.4, .4);
const std = p => new THREE.MeshStandardMaterial(p);
const lamp = (r, g, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b) });
const shared = [
  [merge([extrude(cabin, 1.4)]), std({ color: '#0a1830', metalness: .9, roughness: .06 })],
  [merge(trim), std({ color: '#0d0d10', roughness: .5 })],
  [merge(tyres), std({ color: '#08080a', roughness: .92 })],
  [merge(chrome), std({ color: '#cfd4dc', metalness: 1, roughness: .2 })],
  [merge([box(1.5, .07, .05, 0, .94, 2.37), box(.42, .14, .06, -.64, .86, 2.38), box(.42, .14, .06, .64, .86, 2.38)]), lamp(4, .08, .15)],
  [merge([box(.45, .1, .08, -.6, .7, -2.4), box(.45, .1, .08, .6, .7, -2.4)]), lamp(3, 3, 2.6)]
];
const paintGeo = merge(paintParts);
const paints = {};

const wings = [null,
  merge([box(1.7, .09, .24, 0, 1.17, 2.18)]),
  merge([box(1.95, .07, .45, 0, 1.55, 2.1), box(.09, .45, .14, -.6, 1.32, 2.1), box(.09, .45, .14, .6, 1.32, 2.1)])];
const rims = {};

export function makeCar(color, underglow, { rim = '#cfd4dc', wing = 1, scale = [1, 1, 1] } = {}) {
  const car = new THREE.Group();
  paints[color] ??= new THREE.MeshPhysicalMaterial({ ...paint, color, clearcoat: 1, clearcoatRoughness: .08 });
  rims[rim] ??= std({ color: rim, metalness: 1, roughness: .2 });
  car.add(new THREE.Mesh(paintGeo, paints[color]));
  if (wings[wing]) car.add(new THREE.Mesh(wings[wing], paints[color]));
  shared.forEach(([g, m], i) => car.add(new THREE.Mesh(g, i === 3 ? rims[rim] : m)));
  if (underglow) {
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 4.2).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: underglow, transparent: true, opacity: .45,
        blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.position.y = .1; car.add(glow);
  }
  car.scale.set(...scale);
  return car;
}

export function makePolice() {
  const car = makeCar('#e9edf5', null, { wing: 0 });
  const part = (geo, mat) => { const m = new THREE.Mesh(geo, mat); car.add(m); return m; };
  part(box(2.04, .42, 1.5, 0, .76, .1), shared[1][1]); // black doors
  car.red = part(box(.55, .18, .32, -.34, 1.8, .35), lamp(7, .1, .1));
  car.blue = part(box(.55, .18, .32, .34, 1.8, .35), lamp(.1, .5, 9));
  return car;
}
