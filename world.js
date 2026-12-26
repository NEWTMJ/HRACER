import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { pbr, sign } from './textures.js';

export const PERIOD = 120;

export function buildWorld(scene) {
  const street = new THREE.Group(); scene.add(street);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const o = new THREE.Object3D();

  // One draw call per list. items: [x, y, z, sx, sy, sz, color]
  function instance(geo, mat, items) {
    const m = new THREE.InstancedMesh(geo, mat, items.length);
    items.forEach(([x, y, z, sx = 1, sy = 1, sz = 1, color], i) => {
      o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      if (color) m.setColorAt(i, color);
    });
    m.frustumCulled = false; street.add(m);
  }
  // Repeat a slice of street every `step` metres so scrolling wraps seamlessly
  const every = (step, fn) => { for (let z = -600; z < 120; z += step) fn(z, ((z % PERIOD) + PERIOD) % PERIOD); };
  const std = p => new THREE.MeshStandardMaterial(p);
  const glow = (c, k = 3) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) });

  const posts = [], rails = [], reflectors = [], walls = [], dashes = [], towers = [], windows = [];
  const poles = [], lamps = [], beams = [], frames = [], neon = [], beacons = [];
  const palette = ['#ffd58a', '#7fe9ff', '#ff6fae'].map(c => new THREE.Color(c).multiplyScalar(2));

  for (const side of [-1, 1]) {
    every(4, z => {
      posts.push([side * 9.5, .5, z, .15, 1, .15]);
      rails.push([side * 9.3, .9, z, .1, .18, 4], [side * 9.3, .62, z, .1, .18, 4]);
      reflectors.push([side * 9.22, .76, z, .04, .1, .2]);
      walls.push([side * 12, 1.6, z, .5, 3.2, 3.9]);
    });
    every(12, (z, k) => {
      for (let row = 0; row < 3; row++) {
        const seed = k / 12 * 7 + row * 5 + (side > 0 ? 3 : 0);
        const h = 9 + row * 9 + (seed * 11) % 23, w = 7 + seed % 3, x = side * (17 + row * 12 + seed % 3);
        towers.push([x, h / 2, z, w, h, 11]);
        const lit = (y, d) => Math.abs(Math.round(seed * 13 + y * 5 + d * 3));
        for (let y = 3; y < h - 1; y += 2.5) {
          for (let d = -3.6; d < 4; d += 2.4) { const n = lit(y, d);
            if (n % 4) windows.push([x - side * (w / 2 + .05), y, z + d, .1, 1.3, 1.2, palette[n % 3]]); }
          for (let d = -w / 2 + 1.2; d < w / 2 - .8; d += 2.1) { const n = lit(y, d + 1);
            if (n % 4) windows.push([x + d, y, z + 5.55, 1.1, 1.3, .1, palette[n % 3]]); }
        }
        if (seed % 3 === 0) neon.push([x - side * (w / 2 + .2), 7, z + 2, .2, 7, .7, palette[seed % 2 + 1]]);
        if (seed % 4 === 1) beacons.push([x, h + 1.2, z, .2, 2.4, .2]);
      }
    });
    every(30, z => {
      poles.push([side * 10.5, 4, z, .2, 8, .2], [side * 9, 8, z, 3.2, .15, .15]);
      lamps.push([side * 7.5, 7.9, z, 1, .2, .6]);
      beams.push([side * 7.5, 3.9, z]);
    });
  }
  every(10, z => { for (const x of [-4, 0, 4]) dashes.push([x, .03, z, .18, .01, 4]); });
  for (const x of [-8.3, 8.3]) dashes.push([x, .03, -240, .2, .01, 720]);
  every(PERIOD, z => {
    for (const x of [-10.5, 10.5]) frames.push([x, 4.5, z, .4, 9, .4]);
    frames.push([0, 9, z, 21, .4, .4]);
  });

  const steel = std(pbr('#b8bec6', { rust: 12, scratches: 90, metal: .85, rough: .35 }));
  instance(box, steel, posts); instance(box, steel, rails); instance(box, steel, poles); instance(box, steel, frames);
  instance(box, std(pbr('#77757c', { rust: 8, scratches: 40, grain: 5000, rough: .85 })), walls);
  instance(box, std({ color: '#171a2e', roughness: .7 }), towers);
  instance(box, glow('#fff', 1), windows);
  instance(box, glow('#ffa200'), reflectors);
  instance(box, glow('#fff', 1.4), neon);
  instance(box, glow('#ff2030', 4), beacons);
  instance(box, glow('#cfd8ff', .9), dashes);
  instance(box, glow('#ffe2a8', 5), lamps);

  // Signs: emissive so bloom picks them up
  ['EXIT 42|DOWNTOWN', 'SPEED UP|NO LIMIT'].forEach((label, i) => {
    const t = sign(label), items = [];
    every(PERIOD, z => items.push([i ? 4.5 : -4.5, 7.8, z + .3, 7, 3.2, .1]));
    instance(box, std({ map: t, emissive: '#fff', emissiveMap: t, emissiveIntensity: 1.3 }), items);
  });

  // Volumetric light shafts: additive cones that fade toward the ground and edges
  const shaft = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying float h; varying float rim; varying float d;
      void main(){ h = uv.y;
        vec4 mv = modelViewMatrix * instanceMatrix * vec4(position,1.);
        vec3 n = normalize(mat3(modelViewMatrix * instanceMatrix) * normal);
        rim = abs(dot(n, normalize(-mv.xyz))); d = -mv.z;
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float h; varying float rim; varying float d;
      void main(){ float a = .2 * h * h * rim * rim * smoothstep(3.,20.,d) * (1.-smoothstep(120.,350.,d));
        gl_FragColor = vec4(1.,.82,.55,a); }`
  });
  instance(new THREE.CylinderGeometry(.4, 3.4, 8, 32, 1, true), shaft, beams);

  // Wet asphalt: planar mirror underneath a slightly see-through road
  const mirror = new Reflector(new THREE.PlaneGeometry(18.6, 720),
    { textureWidth: 512, textureHeight: 512, color: 0x777777 });
  mirror.rotation.x = -Math.PI / 2; mirror.position.set(0, -.02, -240); scene.add(mirror);
  const asphalt = pbr('#24262d', { grain: 9000, scratches: 15, rough: .45 });
  asphalt.map.repeat.set(3, 90);
  asphalt.roughnessMap.repeat.set(3, 90); asphalt.bumpMap.repeat.set(3, 90);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(18.6, 720),
    std({ ...asphalt, transparent: true, opacity: .8 }));
  road.rotation.x = -Math.PI / 2; road.position.z = -240; scene.add(road);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 900), std({ color: '#0c0e1a' }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(0, -.1, -300); scene.add(ground);

  scene.userData.mirror = mirror;
  return dist => {
    street.position.z = dist % PERIOD;
    for (const t of [asphalt.map, asphalt.roughnessMap, asphalt.bumpMap]) t.offset.y = (dist / 8) % 1;
  };
}
