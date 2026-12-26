import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { buildWorld } from './world.js';
import { makeCar } from './cars.js';

const START = 70, RAMP = 2, ACCEL = 45, BRAKE = 80; // mph and mph per second. No top speed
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
const player = makeCar('#ff1f6b', '#00e5ff'); scene.add(player);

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

// Traffic is pooled: cars get recycled instead of rebuilt
const pool = ['#1e90ff', '#ffd000', '#f2f2f2', '#22d68a', '#8b3dff', '#ff6a00']
  .flatMap(c => [0, 1, 2, 3, 4, 5].map(() => makeCar(c)));
pool.forEach(c => { c.visible = false; scene.add(c); });

let s, farthest;
const shuffle = a => [...a].sort(() => Math.random() - .5);
function place(x, z) {
  const c = shuffle(pool.filter(c => !c.visible))[0];
  if (c) { c.position.set(x, 0, z); c.visible = true; }
}
function spawnRow(z) {
  shuffle(LANES).slice(0, Math.random() < .5 ? 1 : 2).forEach(x => place(x, z));
  farthest = z;
}
function reset() {
  s = { x: -2, mph: START, dist: 0, over: false, back: 1, ended: 0 };
  pool.forEach(c => c.visible = false);
  for (let z = -35; z > -300; z -= 24) spawnRow(z);
  msg.textContent = '';
}

const keys = {}, touches = new Map();
addEventListener('keydown', e => {
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
  keys[e.code] = true;
  if (s.over && (e.code === 'Enter' || e.code === 'KeyR')) reset();
});
addEventListener('keyup', e => keys[e.code] = false);
addEventListener('blur', () => { Object.keys(keys).forEach(k => keys[k] = false); touches.clear(); });
addEventListener('pointerdown', e => {
  if (s.over && performance.now() - s.ended > 800) reset();
  touches.set(e.pointerId, e);
});
for (const type of ['pointerup', 'pointercancel']) addEventListener(type, e => touches.delete(e.pointerId));

function update(dt) {
  if (s.over) return;
  let left = keys.ArrowLeft || keys.KeyA, right = keys.ArrowRight || keys.KeyD;
  let gas = keys.ArrowUp || keys.KeyW, brake = keys.ArrowDown || keys.KeyS;
  for (const t of touches.values()) { // top = gas, bottom = brake, middle = steer
    if (t.clientY < innerHeight * .35) gas = true;
    else if (t.clientY > innerHeight * .85) brake = true;
    else if (t.clientX < innerWidth / 2) left = true;
    else right = true;
  }
  const steer = !!right - !!left;
  s.mph = Math.max(0, s.mph + (brake ? -BRAKE : gas ? ACCEL : RAMP) * dt);
  s.x += steer * 16 * Math.min(1, s.mph / 20) * dt;
  if (Math.abs(s.x) > 8.1) { s.x = Math.sign(s.x) * 8.1; s.mph = Math.max(0, s.mph - 30 * dt); }
  s.dist += s.mph * MPS * dt;

  const rel = (s.mph - START) * MPS * dt; // traffic cruises at 70
  farthest = Math.max(farthest + rel, -300);
  for (const c of pool) {
    if (!c.visible) continue;
    const prev = c.position.z, inLane = Math.abs(c.position.x - s.x) < 1.9;
    let next = prev + rel;
    if (inLane && prev > 4.4) next = Math.max(next, Math.min(prev, 9)); // traffic behind brakes for you
    c.position.z = next;
    // swept test, so very high speeds can't skip through a car
    if (inLane && prev <= 4.4 && Math.max(prev, next) >= -4.4) {
      s.over = true; s.ended = performance.now();
      msg.textContent = `CRASHED at ${Math.round(s.mph)} MPH. Press Enter or tap`;
    }
    if (next > 25 || next < -320) c.visible = false;
  }
  while (farthest > -270)
    spawnRow(farthest - 22 - Math.max(0, s.mph - START) * .18 - Math.random() * 14);
  if (rel < 0 && (s.back -= dt) < 0) { // slower than traffic: cars overtake you
    s.back = 1.2;
    const x = shuffle(LANES.filter(x => Math.abs(x - s.x) > 2.5))[0];
    if (!pool.some(c => c.visible && c.position.x === x && c.position.z > 5)) place(x, 22);
  }

  player.position.x = s.x;
  player.rotation.y = -steer * .07;
}

const clock = new THREE.Clock();
let frames = 0, since = performance.now(), warm = false;
function watchFps() { // drop quality automatically if the machine can't keep up
  frames++;
  const now = performance.now();
  if (now - since < 2000) return;
  const fps = Math.round(frames * 1000 / (now - since));
  lives.textContent = `${fps} FPS`;
  if (warm && fps < 45) {
    if (ratio > .7) { ratio = .7; resize(); }
    else scene.userData.mirror.visible = false;
  }
  warm = true; frames = 0; since = now;
}
reset();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), .1);
  update(dt);
  scroll(s.dist);
  camera.position.set(s.x * .75, 3.6, 9);
  camera.lookAt(s.x * .75, 1.2, -12);
  score.textContent = `${Math.floor(s.dist)} m`;
  speed.textContent = `${Math.round(s.mph)} MPH`;
  composer.render();
  watchFps();
});
