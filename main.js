import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { buildWorld } from './world.js';
import { makeCar, makePolice } from './cars.js';
import { garage, stats } from './garage.js';

const START = 70, RAMP = 2; // mph, mph per second. No top speed
const MPS = .447, LANES = [-6, -2, 2, 6];

const renderer = new THREE.WebGLRenderer({ powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#1b1548');
scene.fog = new THREE.Fog('#1b1548', 120, 560);
const env = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture;
scene.environment = env;
scene.add(new THREE.HemisphereLight('#8fb4ff', '#402040', .8));
const sun = new THREE.DirectionalLight('#ff9a6a', 1.6); sun.position.set(-20, 15, -30); scene.add(sun);

const camera = new THREE.PerspectiveCamera(68, 1, .1, 800);
const scroll = buildWorld(scene);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(512, 512), .7, .5, .85));
composer.addPass(new OutputPass());
composer.addPass(new ShaderPass({ // color grade: teal shadows, warm highlights, soft vignette
  uniforms: { tDiffuse: { value: null } },
  vertexShader: `varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 v;
    void main(){ vec3 c = texture2D(tDiffuse,v).rgb;
      float l = dot(c, vec3(.2126,.7152,.0722));
      c = mix(vec3(l), c, 1.18);
      c += mix(vec3(-.015,.012,.035), vec3(.025,.008,-.02), smoothstep(.1,.8,l));
      c = (c - .5) * 1.07 + .5;
      c *= 1. - .35 * smoothstep(.35,.8,distance(v,vec2(.5)));
      gl_FragColor = vec4(c,1.); }`
}));

let ratio = Math.min(devicePixelRatio, 1);
function resize() {
  renderer.setPixelRatio(ratio); composer.setPixelRatio(ratio);
  renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

// Traffic is pooled: cars get recycled, so it never runs out
const pool = ['#1e90ff', '#ffd000', '#f2f2f2', '#22d68a', '#8b3dff', '#ff6a00']
  .flatMap(c => [0, 1, 2, 3, 4, 5, 6].map(() => makeCar(c)));
pool.forEach(c => { c.visible = false; scene.add(c); });
const cops = [makePolice(), makePolice()];
cops.forEach(c => scene.add(c));

let s = { dist: 0 }, state, player, farthest;
const shuffle = a => [...a].sort(() => Math.random() - .5);
function spawnRow(z) {
  shuffle(LANES).slice(0, Math.random() < .5 ? 1 : 2).forEach(x => {
    const c = shuffle(pool.filter(c => !c.visible))[0];
    if (c) { c.position.set(x, 0, z); c.visible = true; }
  });
  farthest = z;
}
function rebuild() {
  if (player) scene.remove(player);
  const car = stats();
  player = makeCar(car.paint, car.glow === 'none' ? null : car.glow, car);
  scene.add(player);
}

const ui = garage(panel, rebuild, start, menu);
function clear() {
  [...pool, ...cops].forEach(c => c.visible = false);
  msg.textContent = ''; siren.style.boxShadow = 'none';
}
function menu() {
  state = 'menu'; clear(); s = { dist: 0 };
  panel.hidden = false; hud.hidden = true;
  rebuild(); ui.show();
}
function start() {
  state = 'race'; clear(); rebuild(); touches.clear();
  s = { car: stats(), x: -2, mph: START, dist: 0, time: 0, close: 0, cop: 10, flash: 0, ended: 0 };
  panel.hidden = true; hud.hidden = false;
  for (let z = -35; z > -300; z -= 24) spawnRow(z);
  cops.forEach((c, i) => { c.visible = true; c.position.set(i ? 2 : -2, 0, s.cop + i * 1.5); });
}
function end(title) {
  state = 'over'; s.ended = performance.now(); msg.textContent = '';
  siren.style.boxShadow = 'none';
  ui.results(title, s.dist, s.time, s.close);
  panel.hidden = false;
}

const keys = {}, touches = new Map();
addEventListener('keydown', e => {
  if (state === 'race' && (e.code.startsWith('Arrow') || e.code === 'Space')) e.preventDefault();
  keys[e.code] = true;
  if (state === 'over' && performance.now() - s.ended > 800) {
    if (e.code === 'Enter' || e.code === 'KeyR') { e.preventDefault(); start(); }
    if (e.code === 'Escape') menu();
  }
});
addEventListener('keyup', e => keys[e.code] = false);
addEventListener('blur', () => { Object.keys(keys).forEach(k => keys[k] = false); touches.clear(); });
addEventListener('pointerdown', e => { if (state === 'race') touches.set(e.pointerId, e); });
for (const type of ['pointerup', 'pointercancel']) addEventListener(type, e => touches.delete(e.pointerId));

function update(dt) {
  let left = keys.ArrowLeft || keys.KeyA, right = keys.ArrowRight || keys.KeyD;
  let gas = keys.ArrowUp || keys.KeyW, brake = keys.ArrowDown || keys.KeyS;
  for (const t of touches.values()) {
    if (t.clientY < innerHeight * .35) gas = true;
    else if (t.clientY > innerHeight * .85) brake = true;
    else if (t.clientX < innerWidth / 2) left = true;
    else right = true;
  }
  const steer = !!right - !!left;
  s.time += dt;
  s.mph = Math.max(0, s.mph + (brake ? -s.car.brake : gas ? s.car.accel : RAMP) * dt);
  s.x += steer * s.car.grip * Math.min(1, s.mph / 20) * dt;
  if (Math.abs(s.x) > 8.1) { s.x = Math.sign(s.x) * 8.1; s.mph = Math.max(0, s.mph - 30 * dt); }
  s.dist += s.mph * MPS * dt;
  if ((s.flash -= dt) <= 0) msg.textContent = '';

  const rel = (s.mph - START) * MPS * dt;
  farthest = Math.max(farthest + rel, -300);
  for (const c of pool) {
    if (!c.visible) continue;
    const prev = c.position.z, dx = Math.abs(c.position.x - s.x);
    let next = prev + rel;
    if (dx < 1.9 && prev > 4.4) next = Math.max(next, Math.min(prev, 9));
    c.position.z = next;
    if (prev > 4.4) // passed cars pull over for the sirens
      c.position.x += Math.sign(c.position.x) * Math.min(10 * dt, 8.4 - Math.abs(c.position.x));
    if (dx < 1.9 && prev <= 4.4 && Math.max(prev, next) >= -4.4) return end('CRASHED');
    if (dx >= 1.9 && dx < 3.1 && prev < 0 && next >= 0) {
      s.close++; s.flash = .8; msg.textContent = 'CLOSE CALL +$50';
    }
    if (next > 25 || next < -340) c.visible = false;
  }
  // gap is capped, so the road stays busy at any speed
  while (farthest > -270)
    spawnRow(farthest - 24 - Math.min(36, Math.max(0, s.mph - START) * .12) - Math.random() * 12);

  // Police close in when you're slow and can never be shaken off
  s.cop = Math.min(10, s.cop + (s.mph - Math.min(130, 75 + s.time)) * .05 * dt);
  if (s.cop <= 4.8) return end('BUSTED');
  const flash = Math.floor(s.time * 6) % 2 === 0;
  cops.forEach((c, i) => {
    const target = i ? s.x - Math.sign(s.x || 1) * 3.6 : s.x;
    c.position.x += (target - c.position.x) * Math.min(1, 3 * dt);
    c.position.z = s.cop + i * 1.5;
    c.red.visible = flash; c.blue.visible = !flash;
  });
  siren.style.boxShadow = `inset 0 0 ${90 - s.cop * 6}px ${flash ? '#f12' : '#06f'}`;

  player.position.x = s.x;
  player.rotation.y = -steer * .07;
  score.textContent = `${Math.floor(s.dist)} m`;
  police.textContent = `POLICE ${Math.ceil(s.cop - 4.8)} m`;
  speed.textContent = `${Math.round(s.mph)} MPH`;
}

const clock = new THREE.Clock();
let frames = 0, since = performance.now(), warm = false;
function watchFps() { // drop quality automatically if the machine can't keep up
  frames++;
  const now = performance.now();
  if (now - since < 2000) return;
  if (warm && frames * 1000 / (now - since) < 45) {
    if (ratio > .7) { ratio = .7; resize(); }
    else scene.userData.mirror.visible = false;
  }
  warm = true; frames = 0; since = now;
}
menu();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), .1);
  if (state === 'race') update(dt);
  scroll(s.dist);
  if (state === 'menu') { // showroom orbit
    const a = clock.elapsedTime * .3;
    camera.position.set(Math.sin(a) * 7, 2.6, Math.cos(a) * 7);
    camera.lookAt(0, .7, 0);
  } else {
    camera.position.set(s.x * .75, 4.6, 12);
    camera.lookAt(s.x * .75, 1.2, -12);
  }
  composer.render();
  watchFps();
});
