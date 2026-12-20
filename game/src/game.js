// Langit Nusantara — Sky Courier. A mail plane hops twelve volcanic
// islands: thread golden rings, mind fuel and hull, land on the lit
// runway, take the next contract. Written for the make.fun flight bounty.
const cv = document.getElementById("game");
const ctx = cv.getContext("2d");
const W = 1280, H = 720, SEA = 618;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;
let seed = 20261220;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;

const NAMES = ["Awal","Rote","Flores","Sumba","Banda","Ternate","Seram","Alor","Buru","Wetar","Kei","Akhir"];
const islands = NAMES.map((name, i) => ({
  name, x: 500 + i * 1500, w: 430 + rnd() * 180,
  peak: 120 + rnd() * 130, hue: 95 + rnd() * 40,
}));
const WORLD = islands[islands.length - 1].x + 900;
const rings = [];
for (let i = 0; i < 34; i++) rings.push({ x: 900 + i * 500 + rnd() * 220, y: 190 + rnd() * 260, got: false, spin: rnd() * TAU });
const clouds = Array.from({ length: 46 }, () => ({ x: rnd() * WORLD, y: 40 + rnd() * 240, s: .6 + rnd() * 1.5, v: 2 + rnd() * 5 }));
const birds = Array.from({ length: 14 }, () => ({ x: rnd() * WORLD, y: 150 + rnd() * 260, p: rnd() * TAU }));
const stars = Array.from({ length: 130 }, () => ({ x: rnd() * W, y: rnd() * 430, r: rnd() * 1.6 + .4 }));

const KINDS = [
  { id: "std", label: "Standar", pay: 1, need: 0, time: 0 },
  { id: "urg", label: "Urgent", pay: 1.6, need: 1, time: 95 },
  { id: "hvy", label: "Berat", pay: 1.9, need: 2, time: 0 },
  { id: "ring", label: "Ring-run", pay: 2.1, need: 3, time: 0 },
  { id: "long", label: "Long-haul", pay: 2.6, need: 4, time: 150 },
];
const UPGRADES = [
  { key: "1", id: "tank", label: "Tangki besar", cost: 220 },
  { key: "2", id: "hull", label: "Lambung kuat", cost: 260 },
  { key: "3", id: "eng", label: "Mesin kencang", cost: 320 },
  { key: "4", id: "lamp", label: "Lampu runway+", cost: 180 },
];

const S = {
  mode: "title", paused: false, help: false, muted: false, time: 0,
  money: 140, done: 0, msg: "", msgT: 0, upgrades: new Set(),
  contract: null, debrief: null, rings: 0, sortieT: 0, dist: 0,
  fuelUsed: 0, hullStart: 100, camX: 0, shake: 0, flash: 0,
};
const P = { x: 500, y: SEA - 150, vx: 0, vy: 0, pitch: 0, thr: 0, fuel: 100, hull: 100, gear: true, prop: 0 };
const keys = new Set(), pressed = new Set();
addEventListener("keydown", e => {
  const k = e.key.toLowerCase();
  if (["arrowup","arrowdown","arrowleft","arrowright"," "].includes(k)) e.preventDefault();
  if (!keys.has(k)) pressed.add(k);
  keys.add(k); audioStart();
});
addEventListener("keyup", e => keys.delete(e.key.toLowerCase()));
cv.addEventListener("pointerdown", () => { pressed.add("click"); audioStart(); });
const hit = (...ks) => ks.some(k => pressed.has(k));

// --- tiny synth -------------------------------------------------------
let AC = null, master = null, windGain = null;
function audioStart() {
  if (AC) { if (AC.state === "suspended") AC.resume(); return; }
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    master = AC.createGain(); master.gain.value = S.muted ? 0 : .5; master.connect(AC.destination);
    const buf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = AC.createBufferSource(); src.buffer = buf; src.loop = true;
    const f = AC.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 480;
    windGain = AC.createGain(); windGain.gain.value = 0;
    src.connect(f); f.connect(windGain); windGain.connect(master); src.start();
  } catch { AC = null; }
}
function tone(fr, dur, type = "sine", vol = .18, slide = 0, delay = 0) {
  if (!AC) return;
  const t = AC.currentTime + delay, o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(fr, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, fr + slide), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + .02);
}
const sfx = {
  ring: () => { tone(880, .16, "sine", .16); tone(1320, .22, "sine", .12, 0, .07); },
  click: () => tone(620, .06, "square", .06),
  warn: () => tone(196, .2, "square", .1),
  deliver: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, .3, "triangle", .16, 0, i * .11)),
  crash: () => tone(120, .7, "sawtooth", .22, -80),
};

// --- contracts & flow -------------------------------------------------
const groundY = isl => SEA - isl.peak * .42;
const runwayY = isl => groundY(isl) - 6;
function nearestIsland(x) {
  let best = islands[0];
  for (const i of islands) if (Math.abs(i.x - x) < Math.abs(best.x - x)) best = i;
  return best;
}
function unlocked() { return KINDS.filter(k => S.done >= k.need); }
function makeContract() {
  const from = nearestIsland(P.x);
  const kinds = unlocked();
  const kind = kinds[S.done % kinds.length];
  let dest = islands[(islands.indexOf(from) + 1 + (S.done % 3)) % islands.length];
  if (kind.id === "long") dest = islands[islands.length - 1 - (S.done % 2)];
  if (dest === from) dest = islands[(islands.indexOf(from) + 1) % islands.length];
  const dist = Math.abs(dest.x - from.x);
  S.contract = { kind, from, dest, dist, pay: Math.round(90 + dist * .045 * kind.pay),
    timeLeft: kind.time, ringNeed: kind.id === "ring" ? 3 : 0 };
  S.rings = 0; S.sortieT = 0; S.dist = 0; S.fuelUsed = 0; S.hullStart = P.hull;
  for (const r of rings) r.got = false;
  say(`Kontrak ${kind.label}: antar ke ${dest.name} · $${S.contract.pay}`, 4);
}
function say(t, sec = 2.5) { S.msg = t; S.msgT = sec; }
function park(isl) {
  P.x = isl.x - isl.w * .28; P.y = runwayY(isl) - 16;
  P.vx = 0; P.vy = 0; P.pitch = 0; P.thr = 0; P.gear = true;
}
function begin() {
  S.mode = "flying"; park(islands[0]);
  P.fuel = S.upgrades.has("tank") ? 140 : 100; P.hull = 100;
  makeContract(); sfx.click();
}
function grade() {
  let sc = 100 - Math.max(0, S.hullStart - P.hull) * .9 + Math.min(12, S.rings * 3);
  if (S.contract.timeLeft < 0 && S.contract.kind.time) sc -= 18;
  if (sc >= 92) return ["S", "#f7c948"];
  if (sc >= 78) return ["A", "#34d399"];
  if (sc >= 60) return ["B", "#38bdf8"];
  return ["C", "#f59e0b"];
}
function deliver() {
  const c = S.contract, ringBonus = S.rings * 25;
  const timeBonus = c.kind.time && c.timeLeft > 0 ? Math.round(c.timeLeft * 1.5) : 0;
  const total = c.pay + ringBonus + timeBonus;
  S.money += total; S.done++;
  const [g, gc] = grade();
  S.debrief = { title: `Kargo tiba di ${c.dest.name}`, grade: g, color: gc, lines: [
    `Kontrak ${c.kind.label} · bayaran $${c.pay}`,
    `Bonus ring $${ringBonus} · bonus waktu $${timeBonus}`,
    `Waktu ${Math.round(S.sortieT)} dtk · jarak ${Math.round(S.dist)} m`,
    `Ring ${S.rings} · bahan bakar terpakai ${Math.round(S.fuelUsed)}`,
    `Kerusakan lambung ${Math.round(Math.max(0, S.hullStart - P.hull))} · sisa bahan bakar ${Math.round(P.fuel)}`,
    `Kontrak berikutnya: ${unlocked()[S.done % unlocked().length].label}`,
  ]};
  S.mode = "debrief"; P.thr = 0; sfx.deliver(); save();
}
function crash(where) {
  S.money = Math.max(0, S.money - 45);
  S.debrief = { title: "Pesawat rusak berat", grade: "C", color: "#ef4444", lines: [
    `Tim penyelamat menarik pesawat dari ${where}.`,
    "Biaya penyelamatan -$45",
    `Kontrak ${S.contract ? S.contract.kind.label : ""} gagal diantar.`,
    "Turunkan kecepatan, jaga sink kecil, sejajar landasan berlampu.",
    `Ring sortie ini: ${S.rings}`,
    "Hanggar tetap buka — perbaiki strategi, bukan cuma pesawat.",
  ]};
  S.mode = "debrief"; P.thr = 0; P.hull = 46;
  P.fuel = Math.max(P.fuel, 40); park(nearestIsland(P.x)); P.hull = 46;
  S.shake = 14; sfx.crash(); save();
}
function rescue() {
  if (S.mode !== "flying") return;
  S.money = Math.max(0, S.money - 45);
  park(nearestIsland(P.x)); P.fuel = Math.max(P.fuel, 50);
  makeContract(); say("Ditarik ke pulau terdekat · -$45", 3);
}
function save() {
  try { localStorage.setItem("langit-nusantara", JSON.stringify(
    { money: S.money, done: S.done, upgrades: [...S.upgrades] })); } catch {}
}
function load() {
  try {
    const d = JSON.parse(localStorage.getItem("langit-nusantara") || "null");
    if (d) { S.money = d.money ?? 140; S.done = d.done ?? 0; S.upgrades = new Set(d.upgrades || []); }
  } catch {}
}

// --- simulation -------------------------------------------------------
function step(dt) {
  S.time += dt;
  if (S.msgT > 0) S.msgT -= dt;
  for (const c of clouds) { c.x += c.v * dt; if (c.x > WORLD + 300) c.x = -300; }
  for (const b of birds) { b.x += 26 * dt; b.p += dt * 9; if (b.x > WORLD + 200) b.x = -200; }
  if (S.mode === "title" && hit("enter", " ", "click")) begin();
  if (hit("m")) { S.muted = !S.muted; if (master) master.gain.value = S.muted ? 0 : .5;
    say(S.muted ? "Suara dimatikan" : "Suara dinyalakan", 1.6); }
  if (hit("h")) S.help = !S.help;
  if (S.mode === "debrief") {
    for (const u of UPGRADES) if (hit(u.key)) buy(u);
    if (hit("enter", " ", "click")) { S.mode = "flying"; P.hull = Math.max(P.hull, 70);
      P.fuel = Math.max(P.fuel, S.upgrades.has("tank") ? 120 : 85); makeContract(); }
  }
  if (S.mode !== "flying") return;
  if (hit("p")) { S.paused = !S.paused; sfx.click(); }
  if (hit("r")) rescue();
  if (S.paused) return;
  S.sortieT += dt;
  if (S.contract.kind.time) S.contract.timeLeft -= dt;

  const maxThr = S.upgrades.has("eng") ? 1.18 : 1;
  if (keys.has("w")) P.thr = clamp(P.thr + dt * .55, 0, maxThr);
  if (keys.has("s")) P.thr = clamp(P.thr - dt * .7, 0, maxThr);
  const pitchIn = (keys.has("arrowup") ? 1 : 0) - (keys.has("arrowdown") ? 1 : 0);
  P.pitch = clamp(P.pitch + pitchIn * dt * 1.5, -.62, .62);
  if (!pitchIn) P.pitch = lerp(P.pitch, 0, dt * .8);
  const turn = (keys.has("d") ? 1 : 0) - (keys.has("a") ? 1 : 0);
  const wind = Math.sin(S.time * .13) * 9;
  const speed = Math.hypot(P.vx, P.vy);
  const thrust = P.fuel > 0 ? P.thr * 150 : 0;
  const burn = P.thr * dt * 2.1;
  P.fuel = Math.max(0, P.fuel - burn); S.fuelUsed += burn;
  P.vx += (Math.cos(P.pitch) * thrust - P.vx * .34 + turn * 46 + wind * .12) * dt;
  P.vy += (Math.sin(P.pitch) * -thrust * .82 + 118 - Math.abs(P.vx) * .55 - P.vy * .5) * dt;
  if (keys.has(" ")) { P.vx = lerp(P.vx, 0, dt * 1.4); P.vy = lerp(P.vy, 26, dt); }
  P.x = clamp(P.x + P.vx * dt, 60, WORLD - 60);
  P.y += P.vy * dt; S.dist += speed * dt;
  P.prop += dt * (6 + P.thr * 46);
  P.gear = P.y > SEA - 190;
  if (windGain) windGain.gain.value = clamp(speed / 900, 0, .16);
  if (P.fuel < 18 && Math.floor(S.time * 2) !== Math.floor((S.time - dt) * 2)) sfx.warn();

  for (const r of rings) {
    r.spin += dt * 2;
    if (!r.got && Math.hypot(r.x - P.x, r.y - P.y) < 46) {
      r.got = true; S.rings++; S.flash = .25; sfx.ring();
      say(`Ring emas +$25 · total ${S.rings}`, 1.8);
    }
  }
  const isl = nearestIsland(P.x);
  const onRunway = Math.abs(P.x - isl.x) < isl.w * .34;
  const gy = onRunway ? runwayY(isl) - 16 : SEA - 14;
  if (P.y >= gy) {
    const sink = P.vy, fast = Math.abs(P.vx);
    if (onRunway && sink < 95 && fast < 230) {
      P.y = gy; P.vy = 0; P.pitch = lerp(P.pitch, 0, dt * 6);
      P.vx = lerp(P.vx, 0, dt * (keys.has(" ") ? 2.2 : .7));
      if (isl === S.contract.dest && fast < 46) {
        if (S.contract.ringNeed && S.rings < S.contract.ringNeed)
          say(`Butuh ${S.contract.ringNeed} ring dulu (${S.rings}/${S.contract.ringNeed})`, 2.4);
        else deliver();
      } else if (fast < 20 && isl !== S.contract.from) say(`Mendarat di ${isl.name} — tujuan ${S.contract.dest.name}`, 2);
    } else if (P.y > SEA - 16 || sink >= 95) {
      P.hull -= S.upgrades.has("hull") ? 34 : 58;
      if (P.hull <= 0) crash(onRunway ? isl.name : "laut");
      else { say(`Pendaratan keras! Lambung ${Math.round(P.hull)}%`, 2.4);
        P.y = gy - 30; P.vy = -70; S.shake = 8; sfx.crash(); }
    }
  }
  if (P.y < 46) { P.y = 46; P.vy = Math.max(P.vy, 0); }
  S.camX = clamp(lerp(S.camX, P.x - W * .42, dt * 3.2), 0, WORLD - W);
  if (S.shake > 0) S.shake = Math.max(0, S.shake - dt * 26);
  if (S.flash > 0) S.flash -= dt;
}
function buy(u) {
  if (S.upgrades.has(u.id)) return say(`${u.label} sudah terpasang`, 2);
  if (S.money < u.cost) { say(`Dana kurang untuk ${u.label} ($${u.cost})`, 2.4); return sfx.warn(); }
  S.money -= u.cost; S.upgrades.add(u.id); say(`${u.label} terpasang`, 2.4); sfx.deliver(); save();
}

// --- drawing ----------------------------------------------------------
function rr(x, y, w, h, r) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
}
function panel(x, y, w, h) {
  rr(x, y, w, h, 14); ctx.fillStyle = "rgba(10,24,42,.82)"; ctx.fill();
  ctx.strokeStyle = "rgba(148,197,255,.35)"; ctx.stroke();
}
function text(t, x, y, size = 16, color = "#e8f2ff", bold = false, align = "left") {
  ctx.font = `${bold ? "700 " : ""}${size}px 'Segoe UI',system-ui,sans-serif`;
  ctx.fillStyle = color; ctx.textAlign = align; ctx.fillText(t, x, y);
}
function dayMix() { return .5 + .5 * Math.sin(S.time * .045 - 1.1); }
function drawSky() {
  const d = dayMix(), g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, d > .45 ? "#7db9e8" : "#16294d");
  g.addColorStop(.62, d > .45 ? "#cfe9f7" : "#33507c");
  g.addColorStop(1, d > .45 ? "#f6e3bd" : "#7a5a63");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  if (d < .55) for (const s of stars) {
    ctx.globalAlpha = (0.55 - d) * (0.6 + 0.4 * Math.sin(S.time * 3 + s.x));
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
  const sx = 1050, sy = 120 + (1 - d) * 130;
  const sg = ctx.createRadialGradient(sx, sy, 8, sx, sy, 130);
  sg.addColorStop(0, "rgba(255,236,170,.95)"); sg.addColorStop(1, "rgba(255,236,170,0)");
  ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sx, sy, 130, 0, TAU); ctx.fill();
  ctx.fillStyle = "#ffe9a8"; ctx.beginPath(); ctx.arc(sx, sy, 34, 0, TAU); ctx.fill();
  for (const c of clouds) {
    const x = c.x - S.camX * .45;
    if (x < -260 || x > W + 260) continue;
    ctx.fillStyle = d > .45 ? "rgba(255,255,255,.92)" : "rgba(190,205,230,.55)";
    for (const [ox, oy, r] of [[0,0,44],[42,6,34],[-44,8,32],[16,-16,30]]) {
      ctx.beginPath(); ctx.arc(x + ox * c.s, c.y + oy * c.s, r * c.s, 0, TAU); ctx.fill();
    }
  }
}
function drawSea() {
  const d = dayMix(), g = ctx.createLinearGradient(0, SEA, 0, H);
  g.addColorStop(0, d > .45 ? "#2e7fb8" : "#173d63");
  g.addColorStop(1, d > .45 ? "#155e8a" : "#0b2745");
  ctx.fillStyle = g; ctx.fillRect(0, SEA, W, H - SEA);
  ctx.strokeStyle = "rgba(255,255,255,.35)"; ctx.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    const x = ((i * 173 + S.time * 22) % (W + 120)) - 60;
    ctx.beginPath(); ctx.moveTo(x, SEA + 16 + (i % 4) * 18);
    ctx.lineTo(x + 42, SEA + 16 + (i % 4) * 18); ctx.stroke();
  }
}
function drawIsland(isl) {
  const x = isl.x - S.camX;
  if (x < -560 || x > W + 560) return;
  const gy = groundY(isl), top = SEA - isl.peak;
  ctx.fillStyle = `hsl(${isl.hue} 42% 34%)`;
  ctx.beginPath();
  ctx.moveTo(x - isl.w / 2, SEA + 6);
  ctx.quadraticCurveTo(x - isl.w * .22, top + 40, x, top);
  ctx.quadraticCurveTo(x + isl.w * .24, top + 46, x + isl.w / 2, SEA + 6);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = `hsl(${isl.hue} 48% 44%)`;
  ctx.beginPath();
  ctx.moveTo(x - isl.w / 2, SEA + 6);
  ctx.quadraticCurveTo(x, gy - 66, x + isl.w / 2, SEA + 6);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.75)";
  ctx.beginPath(); ctx.ellipse(x, top + 8, 34, 12, 0, 0, TAU); ctx.fill();
  for (let i = 0; i < 7; i++) {
    const hx = x - isl.w * .3 + i * isl.w * .1, hy = gy + 26 + (i % 3) * 16;
    ctx.fillStyle = "#f3e2c2"; ctx.fillRect(hx, hy, 20, 14);
    ctx.fillStyle = "#b3543e";
    ctx.beginPath(); ctx.moveTo(hx - 3, hy); ctx.lineTo(hx + 10, hy - 11); ctx.lineTo(hx + 23, hy); ctx.fill();
  }
  const dest = S.contract && isl === S.contract.dest;
  ctx.fillStyle = "#334155"; ctx.fillRect(x - isl.w * .34, runwayY(isl), isl.w * .68, 9);
  ctx.fillStyle = "#e2e8f0";
  for (let i = 0; i < 9; i++) ctx.fillRect(x - isl.w * .3 + i * isl.w * .075, runwayY(isl) + 3, 22, 3);
  const blink = Math.sin(S.time * (dest ? 7 : 3)) > 0;
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = dest && blink ? "#fde047" : "#f59e0b";
    ctx.beginPath(); ctx.arc(x - isl.w * .34 + i * isl.w * .113, runwayY(isl) - 3, dest ? 5 : 3.4, 0, TAU); ctx.fill();
  }
  if (dest) {
    ctx.strokeStyle = "rgba(253,224,71,.8)"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(x, runwayY(isl) - 4, isl.w * .38, 20, 0, 0, TAU); ctx.stroke();
  }
  const lx = x + isl.w * .4;
  ctx.fillStyle = "#f8fafc"; ctx.fillRect(lx, gy - 54, 13, 58);
  ctx.fillStyle = "#dc2626"; ctx.fillRect(lx, gy - 40, 13, 10); ctx.fillRect(lx, gy - 18, 13, 10);
  if (dayMix() < .55) {
    ctx.fillStyle = "rgba(254,240,138,.24)";
    ctx.beginPath(); ctx.moveTo(lx + 6, gy - 50);
    ctx.lineTo(lx + 190, gy - 86 + Math.sin(S.time * .8) * 26);
    ctx.lineTo(lx + 190, gy - 20 + Math.sin(S.time * .8) * 26); ctx.fill();
  }
  rr(x - 44, SEA - 34, 88, 24, 12); ctx.fillStyle = "rgba(8,20,36,.72)"; ctx.fill();
  text(isl.name, x, SEA - 17, 14, "#fff", true, "center");
}

function drawRings() {
  for (const r of rings) {
    if (r.got) continue;
    const x = r.x - S.camX;
    if (x < -80 || x > W + 80) continue;
    const squish = .35 + .65 * Math.abs(Math.cos(r.spin));
    ctx.save(); ctx.translate(x, r.y); ctx.scale(squish, 1);
    ctx.strokeStyle = "#facc15"; ctx.lineWidth = 7;
    ctx.shadowColor = "#f59e0b"; ctx.shadowBlur = 18;
    ctx.beginPath(); ctx.arc(0, 0, 34, 0, TAU); ctx.stroke();
    ctx.restore();
  }
}
function drawBirds() {
  ctx.strokeStyle = "rgba(30,50,80,.8)"; ctx.lineWidth = 2.4;
  for (const b of birds) {
    const x = b.x - S.camX * .8;
    if (x < -40 || x > W + 40) continue;
    const f = Math.sin(b.p) * 6;
    ctx.beginPath();
    ctx.moveTo(x - 11, b.y + f); ctx.quadraticCurveTo(x, b.y - 5, x + 1, b.y);
    ctx.quadraticCurveTo(x + 3, b.y - 5, x + 13, b.y + f); ctx.stroke();
  }
}
function drawPlane() {
  const x = P.x - S.camX, y = P.y;
  const isl = nearestIsland(P.x);
  const shY = Math.min(SEA + 8, groundY(isl) + 30);
  ctx.fillStyle = "rgba(0,0,0,.22)";
  ctx.beginPath(); ctx.ellipse(x, shY, 52, 8, 0, 0, TAU); ctx.fill();
  if (P.thr > .08) for (let i = 0; i < 5; i++) {
    ctx.fillStyle = `rgba(255,255,255,${.34 - i * .06})`;
    ctx.beginPath();
    ctx.arc(x - 58 - i * 17, y + 8 + Math.sin(S.time * 9 + i) * 4 - i * 3, 7 + i * 3.4, 0, TAU);
    ctx.fill();
  }
  ctx.save(); ctx.translate(x, y); ctx.rotate(-P.pitch * .82);
  ctx.fillStyle = "#0f766e";
  ctx.beginPath(); ctx.moveTo(-58, 2); ctx.lineTo(-34, -26); ctx.lineTo(-18, -24); ctx.lineTo(-24, 0); ctx.fill();
  ctx.fillStyle = "#ea580c";
  ctx.beginPath(); ctx.moveTo(-58, 2); ctx.lineTo(-40, -4); ctx.lineTo(-24, 2); ctx.fill();
  const body = ctx.createLinearGradient(0, -20, 0, 22);
  body.addColorStop(0, "#fdf6e3"); body.addColorStop(.55, "#f4e3bb"); body.addColorStop(1, "#d9b878");
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.ellipse(0, 0, 62, 19, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = "#0f766e"; ctx.fillRect(-52, 3, 104, 7);
  ctx.fillStyle = "#134e4a";
  ctx.beginPath(); ctx.moveTo(-6, -14); ctx.lineTo(26, -38); ctx.lineTo(44, -36); ctx.lineTo(24, -10); ctx.fill();
  ctx.fillStyle = "#0f766e";
  ctx.beginPath(); ctx.moveTo(-2, 10); ctx.lineTo(30, 34); ctx.lineTo(46, 32); ctx.lineTo(22, 6); ctx.fill();
  ctx.fillStyle = "#bae6fd";
  ctx.beginPath(); ctx.ellipse(30, -11, 17, 9, -.15, 0, TAU); ctx.fill();
  ctx.fillStyle = "#7c2d12"; text("POS", -34, 2, 13, "#7c2d12", true, "center");
  if (P.gear) {
    ctx.strokeStyle = "#334155"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(18, 15); ctx.lineTo(24, 34); ctx.moveTo(-26, 14); ctx.lineTo(-22, 32); ctx.stroke();
    ctx.fillStyle = "#1e293b";
    ctx.beginPath(); ctx.arc(26, 38, 9, 0, TAU); ctx.arc(-21, 36, 8, 0, TAU); ctx.fill();
  }
  ctx.strokeStyle = "rgba(51,65,85,.75)"; ctx.lineWidth = 5;
  const pa = Math.sin(P.prop) * 34;
  ctx.beginPath(); ctx.moveTo(63, -pa); ctx.lineTo(63, pa); ctx.stroke();
  ctx.fillStyle = "#ea580c"; ctx.beginPath(); ctx.arc(61, 0, 7, 0, TAU); ctx.fill();
  ctx.restore();
}
function gauge(cx, cy, r, label, val, frac, unit) {
  ctx.fillStyle = "#0b1c30"; ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();
  ctx.strokeStyle = "#7dd3fc"; ctx.lineWidth = 2; ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * .75 + i / 10 * Math.PI * 1.5;
    ctx.strokeStyle = i > 8 ? "#f87171" : "#cbd5e1"; ctx.lineWidth = i % 5 ? 1.4 : 2.6;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 9), cy + Math.sin(a) * (r - 9));
    ctx.lineTo(cx + Math.cos(a) * (r - 3), cy + Math.sin(a) * (r - 3)); ctx.stroke();
  }
  const a = Math.PI * .75 + clamp(frac, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = "#f87171"; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(a) * (r - 13), cy + Math.sin(a) * (r - 13)); ctx.stroke();
  ctx.fillStyle = "#e2e8f0"; ctx.beginPath(); ctx.arc(cx, cy, 5, 0, TAU); ctx.fill();
  text(label, cx, cy - r * .42, 12, "#93c5fd", true, "center");
  text(val, cx, cy + r * .58, 21, "#fff", true, "center");
  text(unit, cx, cy + r * .82, 10, "#94a3b8", false, "center");
}
function bar(x, y, w, label, frac, color) {
  text(label, x, y - 5, 11, "#cbd5e1", true);
  text(`${Math.round(frac * 100)}%`, x + w, y - 5, 11, "#fff", true, "right");
  rr(x, y, w, 10, 5); ctx.fillStyle = "rgba(255,255,255,.16)"; ctx.fill();
  rr(x, y, w * clamp(frac, 0, 1), 10, 5); ctx.fillStyle = color; ctx.fill();
}
function lamp(x, y, label, on, color = "#f59e0b") {
  rr(x, y, 74, 30, 8);
  ctx.fillStyle = on ? color : "rgba(255,255,255,.08)"; ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.35)"; ctx.stroke();
  text(label, x + 37, y + 20, 12, on ? "#1c1005" : "#94a3b8", true, "center");
}

function drawHUD() {
  const c = S.contract;
  if (c) {
    panel(18, 16, 428, 92);
    text(`Kontrak ${c.kind.label}: ${c.from.name} → ${c.dest.name}`, 34, 46, 19, "#fde68a", true);
    const left = Math.max(0, Math.round(Math.abs(c.dest.x - P.x)));
    text(`Bayaran $${c.pay} · jarak ${left} m${c.ringNeed ? ` · ring ${S.rings}/${c.ringNeed}` : ""}` +
      (c.kind.time ? ` · sisa ${Math.max(0, Math.ceil(c.timeLeft))} dtk` : ""), 34, 72, 15, "#dbeafe");
    text(c.dest.x >= P.x ? "Arah tujuan ke timur →, landasan berlampu kuning."
      : "← Arah tujuan ke barat, landasan berlampu kuning.", 34, 94, 14, "#bfdbfe");
  }
  panel(410, 16, 460, 58);
  text("PETA", 428, 38, 11, "#93c5fd", true);
  text("▼ tujuan · △ pesawat", 852, 38, 11, "#cbd5e1", false, "right");
  ctx.strokeStyle = "rgba(147,197,253,.6)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(428, 56); ctx.lineTo(852, 56); ctx.stroke();
  for (const isl of islands) {
    const x = 428 + isl.x / WORLD * 424;
    ctx.fillStyle = c && isl === c.dest ? "#fde047" : "#7dd3fc";
    ctx.beginPath(); ctx.arc(x, 56, c && isl === c.dest ? 6 : 4, 0, TAU); ctx.fill();
  }
  const px = 428 + P.x / WORLD * 424;
  ctx.fillStyle = "#fff";
  ctx.beginPath(); ctx.moveTo(px, 42); ctx.lineTo(px - 7, 56); ctx.lineTo(px + 7, 56); ctx.fill();
  panel(972, 16, 290, 92);
  text(`Dana $${S.money}`, 990, 46, 20, "#fde68a", true);
  text(`Sortie selesai ${S.done} · ring ${S.rings}`, 990, 72, 15, "#dbeafe");
  const wind = Math.sin(S.time * .13) * 9;
  text(`Angin ${wind >= 0 ? "→" : "←"} ${Math.abs(wind).toFixed(1)} m/s · suara ${S.muted ? "off" : "on"}`,
    990, 94, 14, "#bfdbfe");
  if (S.msgT > 0 && S.msg) {
    const w = Math.min(760, 40 + S.msg.length * 10);
    rr(W / 2 - w / 2, 118, w, 42, 12); ctx.fillStyle = "rgba(8,20,36,.82)"; ctx.fill();
    text(S.msg, W / 2, 146, 18, "#fef3c7", true, "center");
  }
  // cockpit strip
  ctx.fillStyle = "rgba(7,17,30,.94)"; ctx.fillRect(0, 596, W, 124);
  ctx.fillStyle = "#f59e0b"; ctx.fillRect(0, 596, W, 3);
  const alt = Math.max(0, Math.round(SEA - P.y));
  const spd = Math.round(Math.hypot(P.vx, P.vy) * 1.35);
  const hdg = Math.round((90 - P.pitch * 40 + (P.vx < 0 ? 180 : 0) + 360) % 360);
  gauge(118, 660, 52, "ALT", alt, alt / 650, "m");
  gauge(248, 660, 52, "SPD", spd, spd / 420, "km/j");
  gauge(378, 660, 52, "HDG", `${hdg}°`, hdg / 360, hdg < 180 ? "TIMUR" : "BARAT");
  ctx.save(); ctx.beginPath(); ctx.arc(508, 660, 52, 0, TAU); ctx.clip();
  ctx.fillStyle = "#38bdf8"; ctx.fillRect(456, 608, 104, 52);
  ctx.fillStyle = "#92600f"; ctx.fillRect(456, 660, 104, 52);
  ctx.translate(508, 660); ctx.rotate(-P.pitch);
  ctx.strokeStyle = "#fff"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-44, 0); ctx.lineTo(44, 0); ctx.stroke();
  ctx.lineWidth = 2;
  for (const o of [-26, -13, 13, 26]) { ctx.beginPath(); ctx.moveTo(-18, o); ctx.lineTo(18, o); ctx.stroke(); }
  ctx.restore();
  ctx.strokeStyle = "#7dd3fc"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(508, 660, 52, 0, TAU); ctx.stroke();
  text("SIKAP", 508, 716, 10, "#93c5fd", true, "center");
  bar(640, 626, 210, "THROTTLE", P.thr, "#facc15");
  bar(640, 656, 210, "BAHAN BAKAR", P.fuel / (S.upgrades.has("tank") ? 140 : 100),
    P.fuel < 18 ? "#ef4444" : "#38bdf8");
  bar(640, 686, 210, "LAMBUNG", P.hull / 100, P.hull < 40 ? "#ef4444" : "#34d399");
  lamp(884, 618, "FUEL", P.fuel < 18, "#ef4444");
  lamp(968, 618, "STALL", Math.abs(P.vx) < 55 && P.y < SEA - 190);
  lamp(1052, 618, "HULL", P.hull < 40, "#ef4444");
  lamp(1136, 618, "GEAR", P.gear, "#34d399");
  text("W/S throttle · ↑↓ pitch · A/D belok · Space rem udara", 884, 678, 13, "#cbd5e1");
  text("E antar kargo · P jeda · H bantuan · M bisu · R rescue", 884, 700, 13, "#cbd5e1");
  if (S.flash > 0) { ctx.fillStyle = `rgba(253,224,71,${S.flash * .5})`; ctx.fillRect(0, 0, W, H); }
}
function overlay(title, lines, foot) {
  ctx.fillStyle = "rgba(4,12,24,.45)"; ctx.fillRect(0, 0, W, H);
  panel(290, 96, 700, 420);
  text(title, W / 2, 176, 54, "#fcd34d", true, "center");
  lines.forEach((l, i) => text(l, W / 2, 232 + i * 34, 19, "#e8f2ff", false, "center"));
  text(foot, W / 2, 478, 21, "#fff", true, "center");
}
function draw() {
  ctx.save();
  if (S.shake > 0) ctx.translate((Math.random() - .5) * S.shake, (Math.random() - .5) * S.shake);
  drawSky(); drawSea();
  for (const isl of islands) drawIsland(isl);
  drawRings(); drawBirds(); drawPlane();
  ctx.restore();
  drawHUD();
  if (S.mode === "title") overlay("Langit Nusantara", [
    "— Sky Courier —",
    "Terbangkan pesawat pos kecil melintasi dua belas pulau vulkanik.",
    "Jahit ring emas, antar kargo, mendarat lembut di landasan tujuan,",
    "jaga bahan bakar dan lambung, lalu beli upgrade di hanggar.",
    "Kontrak naik kelas: Standar → Urgent → Berat → Ring-run → Long-haul.",
  ], "Tekan ENTER atau klik untuk lepas landas");
  if (S.mode === "debrief" && S.debrief) {
    ctx.fillStyle = "rgba(4,12,24,.45)"; ctx.fillRect(0, 0, W, H);
    panel(300, 84, 680, 448);
    text(S.debrief.title, W / 2, 146, 34, "#fcd34d", true, "center");
    ctx.fillStyle = S.debrief.color;
    ctx.beginPath(); ctx.arc(W / 2, 212, 42, 0, TAU); ctx.fill();
    text(S.debrief.grade, W / 2, 228, 46, "#1c1005", true, "center");
    S.debrief.lines.forEach((l, i) => text(l, W / 2, 292 + i * 30, 17, "#e8f2ff", false, "center"));
    text(UPGRADES.map(u => `${u.key} ${u.label} $${u.cost}${S.upgrades.has(u.id) ? " ✓" : ""}`).join(" · "),
      W / 2, 486, 14, "#93c5fd", false, "center");
    text("ENTER terima kontrak berikutnya", W / 2, 516, 18, "#fff", true, "center");
  }
  if (S.paused) overlay("Jeda", ["Pesawat menahan napas di atas laut Nusantara."],
    "P lanjut terbang");
  if (S.help) overlay("Bantuan", [
    "W/S throttle · panah atas/bawah pitch · A/D belok",
    "Space rem udara · mendarat pelan di runway kuning = antar kargo",
    "Ring emas +$25 · R rescue -$45 · P jeda · M bisu",
    "Di debrief tekan 1-4 beli upgrade hanggar.",
  ], "H tutup bantuan");
}
load(); park(islands[0]); makeContract(); S.msg = ""; S.msgT = 0;
let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, .05); last = now;
  step(dt); draw(); pressed.clear();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
