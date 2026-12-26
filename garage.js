export const CARS = [
  { id: 'street', name: 'Street', price: 0, accel: 40, brake: 80, grip: 13, scale: [1, 1, 1] },
  { id: 'gt', name: 'GT Coupe', price: 1000, accel: 55, brake: 95, grip: 15, scale: [.97, .9, 1.06] },
  { id: 'muscle', name: 'Muscle', price: 3000, accel: 75, brake: 105, grip: 16, scale: [1.1, 1.08, 1.04] },
  { id: 'hyper', name: 'Hyper', price: 8000, accel: 105, brake: 135, grip: 19, scale: [1.08, .8, 1.1] }
];
const UPGRADES = { engine: 'Engine', brakes: 'Brakes', tires: 'Tires' };
const COLORS = { Pink: '#ff1f6b', Blue: '#1e6bff', Lime: '#62ff3a', Gold: '#ffb400', White: '#f4f4f4', Black: '#15151c' };
const LOOKS = {
  paint: ['Paint', COLORS],
  glow: ['Underglow', { Off: 'none', Cyan: '#00e5ff', Pink: '#ff2bd6', Green: '#39ff88' }],
  rim: ['Rims', { Silver: '#cfd4dc', Gold: '#ffc44d', Black: '#22232a', Red: '#ff3344' }],
  wing: ['Spoiler', { None: 0, Lip: 1, Wing: 2 }]
};
const fresh = () => ({ engine: 0, brakes: 0, tires: 0, paint: '#ff1f6b', glow: '#00e5ff', rim: '#cfd4dc', wing: 1 });

const save = { cash: 0, car: 'street', owned: { street: fresh() } };
try { Object.assign(save, JSON.parse(localStorage.getItem('rushSave'))); } catch {}
const store = () => { try { localStorage.setItem('rushSave', JSON.stringify(save)); } catch {} };

export function stats() {
  const c = CARS.find(c => c.id === save.car), o = save.owned[save.car];
  return { ...c, ...o, accel: c.accel * (1 + .15 * o.engine), brake: c.brake * (1 + .15 * o.brakes),
    grip: c.grip * (1 + .08 * o.tires) };
}

export function garage(panel, onChange, onRace, onMenu) {
  const btn = (act, label, off, on) =>
    `<button data-a="${act}" ${off ? 'disabled' : ''} class="${on ? 'on' : ''}">${label}</button>`;
  function show() {
    const mine = save.owned[save.car];
    panel.innerHTML = `<h2>Highway Rush</h2><p>Cash: $${save.cash}</p>${btn('race', 'RACE')}<h3>Cars</h3>` +
      CARS.map(c => {
        const own = save.owned[c.id];
        return btn(`car:${c.id}`, own ? c.name : `${c.name} $${c.price}`, !own && save.cash < c.price, c.id === save.car);
      }).join('') +
      '<h3>Upgrades</h3>' + Object.entries(UPGRADES).map(([k, name]) => {
        const level = mine[k], cost = 250 * (level + 1);
        return btn(`up:${k}`, level < 5 ? `${name} ${level}/5 · $${cost}` : `${name} MAX`, level >= 5 || save.cash < cost);
      }).join('') +
      Object.entries(LOOKS).map(([k, [title, options]]) => `<h3>${title}</h3>` +
        Object.entries(options).map(([name, v]) => btn(`look:${k}:${name}`, name, false, mine[k] === v)).join('')).join('');
  }
  function results(title, dist, time, close) {
    const mph = dist / .447 / Math.max(time, 1);
    const distance = Math.floor(dist / 10), speed = Math.floor(distance * mph / 100), calls = close * 50;
    const total = distance + speed + calls;
    save.cash += total; store();
    panel.innerHTML = `<h2>${title}</h2><p>${Math.floor(dist)} m at ${Math.round(mph)} MPH average</p>
      <p>Distance: $${distance}<br>Speed bonus: $${speed}<br>Close calls (${close}): $${calls}</p>
      <h3>Earned $${total}</h3>${btn('race', 'Retry')}${btn('menu', 'Menu and garage')}`;
  }
  panel.onclick = e => {
    const [act, key, name] = (e.target.dataset.a || '').split(':');
    if (!act) return;
    if (act === 'race') return onRace();
    if (act === 'menu') return onMenu();
    if (act === 'car') {
      if (!save.owned[key]) { save.cash -= CARS.find(c => c.id === key).price; save.owned[key] = fresh(); }
      save.car = key;
    }
    if (act === 'up') { const o = save.owned[save.car]; save.cash -= 250 * (o[key] + 1); o[key]++; }
    if (act === 'look') save.owned[save.car][key] = LOOKS[key][1][name];
    store(); onChange(); show();
  };
  return { show, results };
}
