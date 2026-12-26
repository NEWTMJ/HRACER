import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { buildWorld } from './world.js';
import { makeCar } from './cars.js';

const START = 70, TOP = 180, RAMP = 1.5; // mph, mph, mph per second
const MPS = .447, LANES = [-6, -2, 2, 6];

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#1b1548');
scene.fog = new THREE.Fog('#1b1548', 60, 420);
const env = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture;
scene.environment = env;
scene.add(new THREE.HemisphereLight('#8fb4ff', '#402040', .8));
const sun = new THREE.DirectionalLight('#ff9a6a', 1.6); sun.position.set(-20, 15, -30); scene.add(sun);

const camera = new THREE.PerspectiveCamera(68, 1, .1, 800);
const scroll = buildWorld(scene);
const player = makeCar('#ff1f6b'); scene.add(player);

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

function resize() {
  renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

// Traffic is pooled: cars get recycled instead of rebuilt
const pool = ['#1e90ff', '#ffd000', '#f2f2f2', '#22d68a', '#8b3dff', '#ff6a00']
  .flatMap(c => [0, 1, 2, 3, 4].map(() => makeCar(c)));
pool.forEach(c => { c.visible = false; scene.add(c); });

let s, farthest;
function spawnRow(z) {
  const free = pool.filter(c => !c.visible).sort(() => Math.random() - .5);
  const lanes = [...LANES].sort(() => Math.random() - .5).slice(0, Math.random() < .5 ? 1 : 2);
  lanes.forEach((x, i) => {
    const c = free[i]; if (!c) return;
    c.position.set(x, 0, z); c.visible = true;
  });
  farthest = z;
}
function reset() {
  s = { x: -2, mph: START, dist: 0, lives: 3, hurt: 2, over: false };
  pool.forEach(c => c.visible = false);
  for (let z = -35; z > -300; z -= 28) spawnRow(z);
  msg.textContent = '';
}

const keys = {}; let touch = 0;
addEventListener('keydown', e => { keys[e.code] = true; if (s.over && e.code === 'Enter') reset(); });
addEventListener('keyup', e => keys[e.code] = false);
addEventListener('blur', () => Object.keys(keys).forEach(k => keys[k] = false));
addEventListener('pointerdown', e => { if (s.over) reset(); else touch = e.clientX < innerWidth / 2 ? -1 : 1; });
addEventListener('pointerup', () => touch = 0);
addEventListener('pointercancel', () => touch = 0);

function update(dt) {
  if (s.over) return;
  const steer = (keys.ArrowRight || keys.KeyD || touch > 0) - (keys.ArrowLeft || keys.KeyA || touch < 0);
  s.mph = keys.ArrowDown || keys.KeyS ? Math.max(40, s.mph - 40 * dt) : Math.min(TOP, s.mph + RAMP * dt);
  s.x += steer * 9 * dt;
  if (Math.abs(s.x) > 8.1) { s.x = Math.sign(s.x) * 8.1; s.mph = Math.max(START, s.mph - 30 * dt); } // rail scrape
  s.dist += s.mph * MPS * dt;
  s.hurt = Math.max(0, s.hurt - dt);

  const rel = (s.mph - START) * MPS * dt; // traffic cruises at 70
  farthest += rel;
  for (const c of pool) {
    if (!c.visible) continue;
    c.position.z += rel;
    if (c.position.z > 20) c.visible = false;
    else if (!s.hurt && Math.abs(c.position.z) < 4.4 && Math.abs(c.position.x - s.x) < 1.9) {
      s.lives--; s.mph = START; s.hurt = 2; c.visible = false;
      if (!s.lives) { s.over = true; msg.textContent = 'GAME OVER, press Enter or tap'; }
    }
  }
  if (farthest > -270) spawnRow(farthest - 26 - Math.random() * 14);

  player.position.x = s.x;
  player.rotation.y = -steer * .07;
}

const clock = new THREE.Clock();
reset();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), .05);
  update(dt);
  scroll(s.dist);
  player.visible = Math.floor(s.hurt * 8) % 2 === 0;
  camera.position.set(s.x * .75, 3.6, 9);
  camera.lookAt(s.x * .75, 1.2, -12);
  score.textContent = `${Math.floor(s.dist)} m`;
  lives.textContent = '♥'.repeat(s.lives);
  speed.textContent = `${Math.round(s.mph)} MPH`;
  composer.render();
});
