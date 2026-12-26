import * as THREE from 'three';

function canvas(size, paint) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  paint(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}
const rnd = (a, b = 0) => b + Math.random() * (a - b);
function speckle(g, s, n, color, r) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = color(); g.beginPath(); g.arc(rnd(s), rnd(s), rnd(r, .5), 0, 7); g.fill();
  }
}

// Returns color, roughness/metalness and bump maps with matching rust and scratches
export function pbr(base, { rust = 0, scratches = 0, grain = 2000, metal = 0, rough = .5 } = {}) {
  const spots = Array.from({ length: rust }, () => [rnd(256), rnd(256), rnd(14, 2)]);
  const lines = Array.from({ length: scratches }, () => [rnd(256), rnd(256), rnd(40, -40), rnd(6, -6)]);
  const draw = (bg, rustColor, lineColor) => canvas(256, (g, s) => {
    g.fillStyle = bg; g.fillRect(0, 0, s, s);
    speckle(g, s, grain, () => `rgba(128,128,128,${rnd(.18)})`, 2);
    for (const [x, y, r] of spots) for (let i = 0; i < 25; i++) {
      g.fillStyle = rustColor; g.beginPath();
      g.arc(x + Math.sin(i * 7) * r, y + Math.cos(i * 3) * r, 1 + (i % 4), 0, 7); g.fill();
    }
    g.strokeStyle = lineColor; g.lineWidth = .7;
    for (const [x, y, dx, dy] of lines) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + dx, y + dy); g.stroke(); }
  });
  const map = draw(base, '#8a4a22aa', '#ffffffaa');
  map.colorSpace = THREE.SRGBColorSpace;
  // glTF layout: green = roughness, blue = metalness
  const orm = draw(`rgb(0,${rough * 255 | 0},${metal * 255 | 0})`, 'rgb(0,240,30)', 'rgb(0,60,230)');
  const bump = draw('#888', '#aaa', '#333');
  return { map, roughnessMap: orm, metalnessMap: orm, bumpMap: bump, bumpScale: .6, roughness: 1, metalness: 1 };
}

export function sign(text) {
  const t = canvas(512, (g, s) => {
    g.fillStyle = '#064a35'; g.fillRect(0, 0, s, s);
    g.strokeStyle = g.fillStyle = '#eafff5'; g.lineWidth = 14; g.strokeRect(20, 20, s - 40, s - 40);
    g.font = 'italic 900 68px Arial'; g.textAlign = 'center';
    text.split('|').forEach((l, i) => g.fillText(l, s / 2, 210 + i * 130));
  });
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
