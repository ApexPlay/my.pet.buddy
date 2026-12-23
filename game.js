const cv = document.getElementById('c'), g = cv.getContext('2d');
let W = 560, H = 360, FLOOR = 250, BOWLX = 440;
const DESKTOP = !!window.desktop;   // running inside the Electron desktop shell
let bubble = null;
const $ = id => document.getElementById(id);
const KEY = 'petBuddy1';

let save = null;           // {type,name,hunger,happy,energy,t}
let kind = 'cat';
const pet = { x: 280, y: FLOOR + 40, dir: 1, tx: 280, state: 'idle', st: 0, sleeping: false, step: 0 };
let ball = null;           // {x,y,vx,vy,rest}
let bowl = 0;              // food in bowl (0..1)
let hearts = [];
let time = 0;

// ---------- save / stats ----------
function load() {
  try { save = JSON.parse(localStorage.getItem(KEY)); } catch (e) { save = null; }
  if (save) {
    // catch up for time away (capped at 8h, gentle)
    const mins = Math.min(480, (Date.now() - save.t) / 60000);
    save.hunger = clamp(save.hunger - mins * 0.12);
    save.happy = clamp(save.happy - mins * 0.08);
    save.energy = clamp(save.energy + mins * 0.1);
  }
}
function persist() { if (save) { save.t = Date.now(); localStorage.setItem(KEY, JSON.stringify(save)); } }
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));

function say(t) { $('msg').textContent = t; bubble = { t, until: time + 3.5 }; }

function start() {
  $('pick').classList.add('hide');
  kind = save.type;
  $('title').textContent = save.name + ' the ' + ({ cat: 'Cat', dog: 'Dog', hamster: 'Hamster', rabbit: 'Rabbit', turtle: 'Turtle', bird: 'Bird' })[kind];
  say('Say hi to ' + save.name + '!');
}

// ---------- picker ----------
let choice = 'cat';
[['pc', 'cat'], ['pd', 'dog'], ['ph', 'hamster'], ['pr', 'rabbit'], ['pt', 'turtle'], ['pb', 'bird']].forEach(([id, k]) => {
  $(id).onclick = () => { choice = k; ['pc', 'pd', 'ph', 'pr', 'pt', 'pb'].forEach(i => $(i).classList.toggle('sel', i === id)); };
});
$('go').onclick = () => {
  const n = $('name').value.trim() || ({ cat: 'Whiskers', dog: 'Buddy', hamster: 'Peanut', rabbit: 'Clover', turtle: 'Shelly', bird: 'Tweety' })[choice];
  save = { type: choice, name: n, hunger: 70, happy: 70, energy: 90, t: Date.now() };
  persist(); start();
};
$('reset').onclick = () => {
  if ($('reset').dataset.sure !== '1') { $('reset').dataset.sure = '1'; $('reset').textContent = 'Tap again to confirm - your current pet will be gone'; return; }
  $('reset').dataset.sure = ''; $('reset').textContent = 'Adopt a different pet';
  {
    localStorage.removeItem(KEY); save = null; ball = null; bowl = 0; pet.sleeping = false;
    $('pick').classList.remove('hide');
  }
};

// ---------- actions ----------
function setState(s, d) { pet.state = s; pet.st = d; }
function wake() { pet.sleeping = false; $('sleep').textContent = '😴 Sleep'; }

$('feed').onclick = () => {
  if (!save) return;
  if (save.hunger > 92) return say(save.name + ' is full!');
  wake(); bowl = 1; pet.tx = BOWLX; say('Yum time!');
};
$('pet').onclick = () => { if (save) petIt(); };
$('play').onclick = () => { if (save) throwBall(80 + Math.random() * (W - 160)); };
$('sleep').onclick = () => {
  if (!save) return;
  if (pet.sleeping) { wake(); say(save.name + ' woke up.'); }
  else { pet.sleeping = true; ball = null; $('sleep').textContent = '☀️ Wake'; say('Zzz...'); }
};

function petIt() {
  if (pet.sleeping) wake();
  setState('happy', 1.4);
  save.happy = clamp(save.happy + 6);
  for (let i = 0; i < 3; i++) hearts.push({ x: pet.x + (Math.random() - .5) * 50, y: pet.y - (kind === 'hamster' ? 60 : 90), a: 1 });
  say({ cat: 'Purrrr...', dog: 'Woof woof!', hamster: 'Squeak squeak!', rabbit: 'Nose twitch... 💕', turtle: 'Slow happy blink...', bird: 'Tweet tweet!' }[kind]);
}

function throwBall(x) {
  if (pet.sleeping) return say(save.name + ' is sleeping.');
  if (save.energy < 10) return say(save.name + ' is too tired to play.');
  ball = { x: clamp(x, 20, W - 20), y: 60, vx: 0, vy: 0, rest: false, bounces: 0 };
  say('Fetch!');
}

function pos(e) {
  const r = cv.getBoundingClientRect();
  const p = e.touches ? e.touches[0] : e;
  return { x: (p.clientX - r.left) * W / r.width, y: (p.clientY - r.top) * H / r.height };
}
cv.addEventListener('pointerdown', e => {
  if (!save) return;
  const p = pos(e);
  if (Math.abs(p.x - pet.x) < 70 && p.y > pet.y - 140 && p.y < pet.y + 20) petIt();
  else throwBall(p.x);
});

// ---------- simulation ----------
function update(dt) {
  time += dt;
  if (!save) return;
  // stat decay (per second)
  save.hunger = clamp(save.hunger - dt * 0.05);
  if (pet.sleeping) {
    save.energy = clamp(save.energy + dt * 2.5);
    save.happy = clamp(save.happy - dt * 0.01);
    if (save.energy >= 100) { wake(); say(save.name + ' is rested!'); }
  } else {
    save.energy = clamp(save.energy - dt * 0.03);
    save.happy = clamp(save.happy - dt * (save.hunger < 25 ? 0.12 : 0.04));
  }
  if (!pet.sleeping && save.energy < 8 && !ball) { pet.sleeping = true; $('sleep').textContent = '☀️ Wake'; say(save.name + ' fell asleep!'); }

  pet.st -= dt;
  if (pet.st <= 0 && pet.state !== 'idle') pet.state = 'idle';

  // ball physics
  if (ball && !ball.rest) {
    ball.vy += 900 * dt; ball.x += ball.vx * dt; ball.y += ball.vy * dt;
    if (ball.y > FLOOR + 60) {
      ball.y = FLOOR + 60; ball.vy *= -0.55; ball.vx = (Math.random() - .5) * 140; ball.bounces++;
      if (Math.abs(ball.vy) < 60) { ball.vy = 0; ball.vx = 0; ball.rest = true; }
    }
    if (ball.x < 15 || ball.x > W - 15) { ball.vx *= -1; ball.x = clamp(ball.x, 15, W - 15); }
  }

  // goal
  let speed = 0;
  if (!pet.sleeping) {
    if (ball && ball.rest) pet.tx = ball.x;
    else if (ball) pet.tx = ball.x;
    else if (bowl <= 0 && pet.state === 'idle' && Math.random() < dt * 0.25) pet.tx = 80 + Math.random() * (W - 160);
    const dx = pet.tx - pet.x;
    if (Math.abs(dx) > 6) {
      speed = (ball ? 220 : 90) * (kind === 'turtle' ? 0.5 : 1) * Math.sign(dx);
      pet.x += speed * dt; pet.dir = Math.sign(dx); pet.step += dt * (ball ? 16 : 9);
    } else if (ball && ball.rest) {
      ball = null; setState('happy', 1.6);
      save.happy = clamp(save.happy + 14); save.energy = clamp(save.energy - 8);
      for (let i = 0; i < 3; i++) hearts.push({ x: pet.x + (Math.random() - .5) * 50, y: pet.y - (kind === 'hamster' ? 60 : 90), a: 1 });
      say(save.name + ' brought it back! 🎉');
    } else if (bowl > 0 && Math.abs(pet.x - BOWLX) < 10) {
      setState('eat', 0.3);
      bowl -= dt * 0.35; save.hunger = clamp(save.hunger + dt * 30);
      if (bowl <= 0) { bowl = 0; save.happy = clamp(save.happy + 6); say('Full and happy!'); pet.tx = 300; }
    }
  }
  pet.speed = speed;

  hearts.forEach(h => { h.y -= 40 * dt; h.a -= dt * 0.8; });
  hearts = hearts.filter(h => h.a > 0);

  // bars + mood message
  [save.hunger, save.happy, save.energy].forEach((v, i) => $('b' + i).style.width = v + '%');
  $('feed').disabled = false;
}
setInterval(persist, 5000);
addEventListener('beforeunload', persist);

// ---------- drawing ----------
const COL = {
  cat: { body: '#f0a04b', belly: '#fff0d6', dark: '#c97a28' },
  dog: { body: '#c8935a', belly: '#f6e3c8', dark: '#7a4a24' },
  hamster: { body: '#e6b877', belly: '#fff4e0', dark: '#b97f3e' },
  rabbit: { body: '#e9e4de', belly: '#ffffff', dark: '#b9aea2' },
  turtle: { body: '#7dbf6a', belly: '#e8dca8', dark: '#3f7d3a' },
  bird: { body: '#5aa9e6', belly: '#fff3c9', dark: '#2f6fa8' }
};

function ell(x, y, rx, ry, c) { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill(); }

function drawRoom() {
  g.fillStyle = '#cfe9ff'; g.fillRect(0, 0, W, FLOOR);
  g.fillStyle = '#b98a5e'; g.fillRect(0, FLOOR, W, H - FLOOR);
  g.fillStyle = '#a9794d';
  for (let x = 0; x < W; x += 70) g.fillRect(x, FLOOR, 3, H - FLOOR);
  // window
  g.fillStyle = '#fff'; g.fillRect(60, 40, 110, 100);
  g.fillStyle = '#8fd0ff'; g.fillRect(66, 46, 47, 88); g.fillRect(117, 46, 47, 88);
  ell(90, 80, 14, 8, '#fff');
  // rug
  ell(280, FLOOR + 75, 150, 22, '#e07a8a'); ell(280, FLOOR + 75, 115, 15, '#f0a0ac');
}

function drawBowl() {
  const bx = BOWLX;
  ell(bx, FLOOR + 62, 34, 10, '#4a6fa5');
  g.fillStyle = '#4a6fa5'; g.beginPath(); g.moveTo(bx - 32, FLOOR + 62); g.lineTo(bx + 32, FLOOR + 62); g.lineTo(bx + 20, FLOOR + 80); g.lineTo(bx - 20, FLOOR + 80); g.fill();
  if (bowl > 0) ell(bx, FLOOR + 58, 26, 7 * bowl + 1, '#8b5a2b');
}

function drawPet() {
  const c = COL[kind], d = pet.dir;
  const bob = pet.speed ? Math.abs(Math.sin(pet.step)) * 6 : Math.sin(time * 2) * 1.5;
  const happyHop = pet.state === 'happy' ? -Math.abs(Math.sin(time * 12)) * 14 : 0;
  g.save();
  g.translate(pet.x, pet.y + happyHop);
  g.scale(d, 1);
  if (kind === 'hamster') { drawHamster(c, bob); g.restore(); return; }
  if (kind === 'rabbit') { drawRabbit(c); g.restore(); return; }
  if (kind === 'turtle') { drawTurtle(c); g.restore(); return; }
  if (kind === 'bird') { drawBird(c); g.restore(); return; }
  ell(0, 22, 62, 10, 'rgba(0,0,0,.18)');          // shadow

  if (pet.sleeping) {
    ell(0, 0, 62, 30, c.body); ell(30, -6, 30, 24, c.body);
    ell(8, 12, 40, 14, c.belly);
    // ear + closed eye
    g.fillStyle = c.dark; g.beginPath(); g.moveTo(38, -26); g.lineTo(52, -44); g.lineTo(56, -20); g.fill();
    g.strokeStyle = '#2b1b10'; g.lineWidth = 3; g.beginPath(); g.arc(40, -4, 6, 0.2, 2.9); g.stroke();
    ell(60, 2, 5, 4, '#2b1b10');
    g.fillStyle = '#4a6fa5'; g.font = 'bold 22px sans-serif';
    const z = (time * 1.5) % 3; g.scale(d, 1);
    g.globalAlpha = 1 - z / 3; g.fillText('Z', 50 * d + 0, -40 - z * 18); g.globalAlpha = 1;
    g.restore(); return;
  }

  const legSwing = pet.speed ? Math.sin(pet.step) * 12 : 0;
  // tail
  const wag = kind === 'dog' ? Math.sin(time * (pet.state === 'happy' ? 20 : 6)) * 0.4 : Math.sin(time * 2) * 0.25;
  g.save(); g.translate(-52, -22); g.rotate(-0.9 + wag);
  g.strokeStyle = c.body; g.lineWidth = kind === 'cat' ? 11 : 13; g.lineCap = 'round';
  g.beginPath(); g.moveTo(0, 0);
  if (kind === 'cat') g.quadraticCurveTo(-30, -30, -10, -62); else g.lineTo(-6, -46);
  g.stroke(); g.restore();
  // back legs, body, front legs
  ell(-30 - legSwing, 18, 11, 14, c.dark);
  ell(0, -10 + bob * -0.3, 58, 34, c.body);
  ell(6, 6, 36, 18, c.belly);
  ell(32 + legSwing, 18, 11, 14, c.dark);
  ell(-6 + legSwing, 19, 11, 14, c.body);
  // head
  const eat = pet.state === 'eat' ? 30 : 0;
  g.save(); g.translate(50 + eat * 0.4, -44 + eat);
  // ears
  if (kind === 'cat') {
    g.fillStyle = c.body;
    g.beginPath(); g.moveTo(-26, -12); g.lineTo(-22, -46); g.lineTo(-4, -26); g.fill();
    g.beginPath(); g.moveTo(26, -12); g.lineTo(22, -46); g.lineTo(4, -26); g.fill();
    g.fillStyle = '#f7b3b3';
    g.beginPath(); g.moveTo(-21, -20); g.lineTo(-20, -37); g.lineTo(-10, -26); g.fill();
    g.beginPath(); g.moveTo(21, -20); g.lineTo(20, -37); g.lineTo(10, -26); g.fill();
  } else {
    const fl = Math.sin(time * 5) * 0.06;
    g.save(); g.translate(-24, -14); g.rotate(0.3 + fl); ell(-4, 14, 12, 26, c.dark); g.restore();
    g.save(); g.translate(24, -14); g.rotate(-0.3 - fl); ell(4, 14, 12, 26, c.dark); g.restore();
  }
  ell(0, 0, 36, 30, c.body);
  ell(10, 12, 20, 14, c.belly);                      // muzzle
  // eyes
  const blink = (time % 4) < 0.15 || pet.state === 'happy';
  [-12, 14].forEach(ex => {
    if (blink) { g.strokeStyle = '#2b1b10'; g.lineWidth = 3; g.beginPath(); g.arc(ex, -4, 6, Math.PI, 0); g.stroke(); }
    else { ell(ex, -4, 6, 7, '#2b1b10'); ell(ex + 2, -6, 2, 2, '#fff'); }
  });
  // nose + mouth
  ell(14, 6, kind === 'dog' ? 7 : 4, kind === 'dog' ? 5 : 3, kind === 'dog' ? '#2b1b10' : '#e88a8a');
  g.strokeStyle = '#2b1b10'; g.lineWidth = 2; g.beginPath(); g.arc(14, 10, 6, 0.2, Math.PI - 0.2); g.stroke();
  if (kind === 'cat') { // whiskers
    g.lineWidth = 1.5; g.beginPath();
    [-4, 4].forEach(o => { g.moveTo(22, 8 + o); g.lineTo(46, 4 + o * 3); g.moveTo(6, 8 + o); g.lineTo(-18, 4 + o * 3); });
    g.stroke();
  }
  if (kind === 'dog' && (pet.state === 'happy' || pet.speed)) { ell(14, 22, 6, 9, '#ef6a7a'); } // tongue
  g.restore(); g.restore();
}

function drawHamster(c, bob) {
  ell(0, 22, 36, 7, 'rgba(0,0,0,.18)');
  const eat = pet.state === 'eat';
  const sw = pet.speed ? Math.sin(pet.step) * 5 : 0;
  if (pet.sleeping) {
    ell(0, 4, 38, 24, c.body); ell(4, 12, 24, 12, c.belly);
    ell(-14, -14, 8, 8, c.dark); ell(14, -14, 8, 8, c.dark);
    g.strokeStyle = '#2b1b10'; g.lineWidth = 3;
    [-10, 12].forEach(x => { g.beginPath(); g.arc(x, -2, 5, 0.2, 2.9); g.stroke(); });
    ell(2, 4, 3, 2.5, '#e88a8a');
    g.save(); g.scale(pet.dir, 1); g.fillStyle = '#4a6fa5'; g.font = 'bold 20px sans-serif';
    const z = (time * 1.5) % 3; g.globalAlpha = 1 - z / 3; g.fillText('Z', 26 * pet.dir, -26 - z * 16); g.restore(); g.globalAlpha = 1;
    return;
  }
  ell(-sw, 18, 9, 7, c.dark); ell(sw, 18, 9, 7, c.dark);
  ell(0, -2 - bob * 0.3, 40, 32, c.body);
  ell(4, 6, 26, 20, c.belly);
  ell(-16, -28 - bob * 0.3, 9, 10, c.dark); ell(16, -28 - bob * 0.3, 9, 10, c.dark);
  ell(-16, -28 - bob * 0.3, 5, 6, '#f7b3b3'); ell(16, -28 - bob * 0.3, 5, 6, '#f7b3b3');
  g.save(); g.translate(0, -8 - bob * 0.3);
  const cheek = eat ? 1.25 : 1;
  ell(-26, 8, 13 * cheek, 11 * cheek, c.belly); ell(26, 8, 13 * cheek, 11 * cheek, c.belly);
  const blink = (time % 4) < 0.15 || pet.state === 'happy';
  [-12, 12].forEach(ex => {
    if (blink) { g.strokeStyle = '#2b1b10'; g.lineWidth = 3; g.beginPath(); g.arc(ex, -2, 5, Math.PI, 0); g.stroke(); }
    else { ell(ex, -2, 5, 6, '#2b1b10'); ell(ex + 1.5, -4, 1.8, 1.8, '#fff'); }
  });
  ell(0, 6, 4, 3, '#e88a8a');
  g.strokeStyle = '#2b1b10'; g.lineWidth = 2; g.beginPath(); g.arc(-3, 9, 4, 0.1, Math.PI / 1.6); g.arc(3, 9, 4, Math.PI / 2.6, Math.PI - 0.1); g.stroke();
  g.restore();
}

function drawRabbit(c) {
  ell(0, 24, 44, 8, 'rgba(0,0,0,.18)');
  if (pet.sleeping) {
    ell(0, 6, 46, 26, c.body); ell(8, 14, 28, 12, c.belly);
    ell(-52, 8, 12, 12, '#fff');
    g.fillStyle = c.body; g.save(); g.translate(26, -14); g.rotate(1.2); ell(0, -12, 8, 24, c.body); ell(0, -12, 4, 18, '#f7b3b3'); g.restore();
    g.strokeStyle = '#2b1b10'; g.lineWidth = 3; g.beginPath(); g.arc(30, 0, 5, 0.2, 2.9); g.stroke();
    ell(48, 6, 4, 3, '#e88a8a');
    g.save(); g.scale(pet.dir, 1); g.fillStyle = '#4a6fa5'; g.font = 'bold 20px sans-serif';
    const z = (time * 1.5) % 3; g.globalAlpha = 1 - z / 3; g.fillText('Z', 36 * pet.dir, -30 - z * 16); g.restore(); g.globalAlpha = 1;
    return;
  }
  const hop = pet.speed ? -Math.abs(Math.sin(pet.step * 0.8)) * 22 : 0;
  g.translate(0, hop);
  const lean = pet.speed ? 0.12 : 0;
  g.rotate(lean);
  const bob = Math.sin(time * 2) * 1.2;
  ell(-50, -2, 13, 13, '#fff');                                  // fluffy tail
  ell(-14, 20, 22, 9, c.dark);                                   // back foot
  ell(-4, -6 + bob, 50, 32, c.body);                             // body
  ell(10, 6, 30, 18, c.belly);
  ell(26, 20, 9, 8, c.dark);                                     // front paw
  g.save(); g.translate(38, -36 + bob);
  // ears (twitch a little)
  const tw = Math.sin(time * 3) * 0.05;
  [[-12, -0.12 + tw], [12, 0.18 - tw]].forEach(([ex, rot]) => {
    g.save(); g.translate(ex, -20); g.rotate(rot);
    ell(0, -30, 10, 34, c.body); ell(0, -28, 5, 26, '#f7b3b3'); g.restore();
  });
  ell(0, 0, 30, 26, c.body);
  ell(8, 10, 16, 12, c.belly);
  const blink = (time % 4) < 0.15 || pet.state === 'happy';
  [-10, 14].forEach(ex => {
    if (blink) { g.strokeStyle = '#2b1b10'; g.lineWidth = 3; g.beginPath(); g.arc(ex, -4, 5, Math.PI, 0); g.stroke(); }
    else { ell(ex, -4, 5, 6, '#2b1b10'); ell(ex + 1.5, -6, 1.8, 1.8, '#fff'); }
  });
  const nt = Math.sin(time * 14) * 1.2;
  ell(16, 6 + nt, 4, 3, '#e88a8a');
  g.strokeStyle = '#2b1b10'; g.lineWidth = 2; g.beginPath(); g.moveTo(16, 9); g.lineTo(16, 13); g.arc(13, 13, 3, 0, 2.4); g.stroke();
  g.restore();
}

function drawTurtle(c) {
  ell(0, 24, 58, 8, 'rgba(0,0,0,.18)');
  const walk = pet.speed ? Math.sin(pet.step * 0.6) * 6 : 0;
  const asleep = pet.sleeping;
  if (!asleep) { ell(-30 + walk, 20, 12, 9, c.belly); ell(30 - walk, 20, 12, 9, c.belly); ell(-8 - walk, 22, 11, 8, c.belly); ell(14 + walk, 22, 11, 8, c.belly); }
  const eat = pet.state === 'eat' ? 14 : 0;
  if (!asleep) {
    ell(-62, 14, 8, 4, c.belly);
    const hx = 56 + Math.sin(time * 1.5) * 2 + eat * 0.3;
    ell(44, 0, 18, 12, c.belly);
    g.save(); g.translate(hx, -6 + eat);
    ell(0, 0, 20, 17, c.belly);
    const blink = (time % 5) < 0.2 || pet.state === 'happy';
    if (blink) { g.strokeStyle = '#2b1b10'; g.lineWidth = 3; g.beginPath(); g.arc(8, -4, 4, Math.PI, 0); g.stroke(); }
    else { ell(8, -4, 4, 5, '#2b1b10'); ell(9, -5.5, 1.5, 1.5, '#fff'); }
    g.strokeStyle = '#2b1b10'; g.lineWidth = 2; g.beginPath(); g.arc(8, 4, 7, 0.2, Math.PI - 0.5); g.stroke();
    g.restore();
  } else {
    ell(40, 6, 14, 10, c.belly);
    g.strokeStyle = '#2b1b10'; g.lineWidth = 3; g.beginPath(); g.arc(44, 4, 4, 0.2, 2.9); g.stroke();
    g.save(); g.scale(pet.dir, 1); g.fillStyle = '#4a6fa5'; g.font = 'bold 20px sans-serif';
    const z = (time * 1.5) % 3; g.globalAlpha = 1 - z / 3; g.fillText('Z', 44 * pet.dir, -46 - z * 16); g.restore(); g.globalAlpha = 1;
  }
  g.fillStyle = c.dark; g.beginPath(); g.ellipse(0, 6, 54, 12, 0, 0, 7); g.fill();
  g.fillStyle = c.body; g.beginPath(); g.ellipse(0, 4, 52, 40, 0, Math.PI, 0); g.fill();
  g.strokeStyle = c.dark; g.lineWidth = 3;
  g.beginPath(); g.arc(0, 4, 52, Math.PI, 0); g.stroke();
  [[0, -22, 14, 11], [-28, -12, 11, 9], [28, -12, 11, 9]].forEach(([x, y, rx, ry]) => { g.globalAlpha = .55; ell(x, y, rx, ry, c.dark); g.globalAlpha = 1; });
}

function drawBird(c) {
  const moving = !!pet.speed, happy = pet.state === 'happy';
  const lift = moving ? -8 - Math.abs(Math.sin(pet.step * 0.7)) * 12 : happy ? -Math.abs(Math.sin(time * 12)) * 6 : 0;
  ell(0, 24, 30 + lift * 0.4, 6, 'rgba(0,0,0,.18)');
  // legs
  if (!moving) { g.strokeStyle = '#e8923a'; g.lineWidth = 3; g.beginPath(); g.moveTo(-6, 14); g.lineTo(-6, 24); g.moveTo(8, 14); g.lineTo(8, 24); g.stroke(); }
  g.translate(0, lift);
  // tail
  g.save(); g.translate(-30, 2); g.rotate(0.5);
  ell(-8, 0, 20, 6, c.dark); g.restore();
  // body
  ell(0, 0, 34, 28, c.body);
  ell(6, 10, 22, 16, c.belly);
  if (pet.sleeping) {
    // head tucked into feathers
    ell(14, -14, 20, 18, c.body);
    g.strokeStyle = '#2b1b10'; g.lineWidth = 3; g.beginPath(); g.arc(20, -14, 4, 0.2, 2.9); g.stroke();
    ell(34, -10, 6, 4, '#f0a03a');
    ell(-4, -2, 20, 14, c.dark);                                  // wing folded
    g.save(); g.scale(pet.dir, 1); g.fillStyle = '#4a6fa5'; g.font = 'bold 20px sans-serif';
    const z = (time * 1.5) % 3; g.globalAlpha = 1 - z / 3; g.fillText('Z', 24 * pet.dir, -40 - z * 16); g.restore(); g.globalAlpha = 1;
    return;
  }
  // wing (flaps when moving or happy)
  const flap = (moving || happy) ? Math.sin(time * 28) * 0.7 : Math.sin(time * 2) * 0.05;
  g.save(); g.translate(-6, -4); g.rotate(-0.4 - flap);
  ell(-8, 6, 24, 11, c.dark); g.restore();
  // head
  const peck = pet.state === 'eat' ? 14 : 0;
  g.save(); g.translate(22 + peck * 0.5, -22 + peck);
  ell(0, 0, 20, 19, c.body);
  g.fillStyle = c.dark;                                            // crest
  g.beginPath(); g.moveTo(-6, -16); g.lineTo(-10, -32); g.lineTo(0, -19); g.lineTo(2, -34); g.lineTo(8, -16); g.fill();
  const blink = (time % 4) < 0.15 || happy;
  if (blink) { g.strokeStyle = '#2b1b10'; g.lineWidth = 3; g.beginPath(); g.arc(6, -4, 4, Math.PI, 0); g.stroke(); }
  else { ell(6, -4, 4.5, 5.5, '#2b1b10'); ell(7.5, -6, 1.6, 1.6, '#fff'); }
  const open = (happy || pet.state === 'eat') ? 3 : 0;
  g.fillStyle = '#f0a03a';
  g.beginPath(); g.moveTo(16, 0 - open); g.lineTo(32, 4); g.lineTo(16, 5 - open); g.fill();
  g.beginPath(); g.moveTo(16, 6); g.lineTo(28, 7 + open); g.lineTo(16, 10 + open); g.fill();
  ell(-4, 6, 5, 3.5, 'rgba(255,120,140,.5)');                      // blush
  g.restore();
}

function drawExtras() {
  if (ball) {
    ell(ball.x, ball.y + 14, 12, 4, 'rgba(0,0,0,.2)');
    ell(ball.x, ball.y, 12, 12, '#7be04a');
    g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(ball.x, ball.y, 8, 0.5, 2.2); g.stroke();
  }
  g.font = '22px sans-serif';
  hearts.forEach(h => { g.globalAlpha = Math.max(0, h.a); g.fillText('❤️', h.x, h.y); });
  g.globalAlpha = 1;
  if (DESKTOP && bubble && time < bubble.until) {   // speech bubble (the desktop view has no message line)
    g.font = '600 14px system-ui, sans-serif';
    const w = g.measureText(bubble.t).width + 20, bx = clamp(pet.x - w / 2, 4, W - w - 4), by = pet.y - 178;
    g.fillStyle = '#fff'; g.strokeStyle = '#4a3426'; g.lineWidth = 2;
    g.beginPath(); g.roundRect(bx, by, w, 26, 10); g.fill(); g.stroke();
    g.fillStyle = '#4a3426'; g.fillText(bubble.t, bx + 10, by + 18);
  }
  // mood bubble
  if (save && !pet.sleeping) {
    let m = '';
    if (save.hunger < 25) m = '🍖'; else if (save.happy < 25) m = '😿'; else if (save.energy < 20) m = '💤';
    if (m) { g.font = '28px sans-serif'; g.fillText(m, pet.x - 14, pet.y - (kind === 'hamster' ? 85 : kind === 'rabbit' ? 150 : kind === 'turtle' ? 80 : kind === 'bird' ? 110 : 130)); }
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  update(dt);
  g.clearRect(0, 0, W, H);
  if (!DESKTOP) drawRoom();
  drawBowl();
  if (save) { drawPet(); drawExtras(); }
  requestAnimationFrame(frame);
}

if (DESKTOP) {
  document.body.classList.add('desktop');
  const fit = () => { W = cv.width = innerWidth; H = cv.height = innerHeight; FLOOR = H - 90; BOWLX = W - 120; pet.y = FLOOR + 40; pet.x = Math.min(pet.x, W - 40); pet.tx = Math.min(pet.tx, W - 40); };
  fit(); addEventListener('resize', fit);
  // The window is transparent and click-through; only the pet and the picker catch the mouse.
  let ign = true;
  addEventListener('mousemove', e => {
    const onPick = !$('pick').classList.contains('hide') && e.target.closest('#pick');
    const p = pos(e);
    const onPet = save && Math.abs(p.x - pet.x) < 70 && p.y > pet.y - 150 && p.y < pet.y + 30;
    const v = !(onPick || onPet);
    if (v !== ign) { ign = v; window.desktop.ignore(v); }
  });
  cv.addEventListener('contextmenu', e => {
    e.preventDefault();
    if (save) window.desktop.menu({ name: save.name, hunger: Math.round(save.hunger), happy: Math.round(save.happy), energy: Math.round(save.energy), sleeping: pet.sleeping });
  });
  window.desktop.onAction(a => {
    if (!save) return;
    if (a === 'change') { $('reset').click(); $('reset').click(); return; }   // two clicks = confirm
    ({ feed: 'feed', ball: 'play', pet: 'pet', sleep: 'sleep' }[a] && $({ feed: 'feed', ball: 'play', pet: 'pet', sleep: 'sleep' }[a]).click());
  });
}

load();
if (save) start();
requestAnimationFrame(frame);
