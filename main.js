import * as THREE from "./vendor/three.module.min.js";
import { POEMS, DEFAULT_VERSION } from "./poems.js";

// ---------- Poem → cards ----------
const params = new URLSearchParams(location.search);
const poem = POEMS[params.get("v")] ?? POEMS[DEFAULT_VERSION];
const stage = document.getElementById("stage");

const splitWords = (text, startIndex) =>
  text.split(" ").map((w, k) => {
    const span = document.createElement("span");
    span.className = "word";
    span.style.setProperty("--i", startIndex + k);
    span.textContent = w;
    return span;
  });

function addLine(card, text, startIndex) {
  const p = document.createElement("p");
  p.className = "line";
  const words = splitWords(text, startIndex);
  words.forEach((w, k) => { p.append(w); if (k < words.length - 1) p.append(" "); });
  card.append(p);
  return startIndex + words.length;
}

poem.couplets.forEach(([a, b], idx) => {
  const card = document.createElement("section");
  card.className = "card";
  const next = addLine(card, a, 0);
  addLine(card, b, next + 2);
  const counter = document.createElement("p");
  counter.className = "counter";
  counter.textContent = `${idx + 1} / ${poem.couplets.length}`;
  card.append(counter);
  stage.append(card);
});

const finale = document.createElement("section");
finale.className = "card finale";
finale.innerHTML = `
  <p class="signoff"></p>
  <p class="guess">Guess who? 🎅</p>
  <p class="small">Hint: we've definitely met at the coffee corner.</p>`;
finale.querySelector(".signoff").textContent = poem.signoff;
stage.append(finale);

const cards = [...stage.querySelectorAll(".card")];
const STEPS = cards.length;
const STEP_HEIGHT = () => window.innerHeight * 0.9;
const scroller = document.getElementById("scroller");
const resizeScroller = () => {
  scroller.style.height = `${STEP_HEIGHT() * (STEPS - 1) + window.innerHeight}px`;
};
resizeScroller();

// ---------- Three.js scene ----------
const canvas = document.getElementById("scene");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x071226);
scene.fog = new THREE.FogExp2(0x071226, 0.045);

const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 200);

scene.add(new THREE.HemisphereLight(0x9bb7ff, 0x1b2a44, 0.9));
const moon = new THREE.DirectionalLight(0xcfe0ff, 1.1);
moon.position.set(-6, 10, 4);
scene.add(moon);
const warm = new THREE.PointLight(0xffb560, 18, 14, 1.6);
warm.position.set(0, 2.5, 2.5);
scene.add(warm);

// Ground
const ground = new THREE.Mesh(
  new THREE.CircleGeometry(40, 64),
  new THREE.MeshStandardMaterial({ color: 0xdfe8ff, roughness: 1 })
);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

// Tree: stacked cones
const tree = new THREE.Group();
const green = new THREE.MeshStandardMaterial({ color: 0x1f6b45, roughness: 0.8, flatShading: true });
[[2.2, 2.2, 1.4], [1.75, 1.9, 2.6], [1.3, 1.6, 3.6], [0.8, 1.3, 4.5]].forEach(([r, h, y]) => {
  const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 9), green);
  cone.position.y = y;
  tree.add(cone);
});
const trunk = new THREE.Mesh(
  new THREE.CylinderGeometry(0.28, 0.35, 0.8, 8),
  new THREE.MeshStandardMaterial({ color: 0x5a3a22 })
);
trunk.position.y = 0.4;
tree.add(trunk);

// Star
const starShape = new THREE.Shape();
for (let i = 0; i < 10; i++) {
  const r = i % 2 ? 0.18 : 0.42;
  const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
  i ? starShape.lineTo(Math.cos(a) * r, Math.sin(a) * r) : starShape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
}
const star = new THREE.Mesh(
  new THREE.ExtrudeGeometry(starShape, { depth: 0.1, bevelEnabled: false }),
  new THREE.MeshStandardMaterial({ color: 0xffd77a, emissive: 0xffc94a, emissiveIntensity: 1.6 })
);
star.position.set(0, 5.25, -0.05);
tree.add(star);

// Ornaments that twinkle
const ornaments = [];
const ornamentColors = [0xe0414b, 0xffd77a, 0x5fb4ff, 0xffffff, 0xff8a3d];
for (let i = 0; i < 46; i++) {
  const t = Math.random();
  const y = 0.9 + t * 3.8;
  const radius = (1 - t) * 2.0 + 0.15;
  const a = Math.random() * Math.PI * 2;
  const color = ornamentColors[i % ornamentColors.length];
  const m = new THREE.Mesh(
    new THREE.SphereGeometry(0.09 + Math.random() * 0.05, 12, 12),
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.6 })
  );
  m.position.set(Math.cos(a) * radius, y, Math.sin(a) * radius);
  m.userData.phase = Math.random() * Math.PI * 2;
  ornaments.push(m);
  tree.add(m);
}
scene.add(tree);

// Presents around the tree
const presentColors = [[0xe0414b, 0xffd77a], [0x2e7dd1, 0xffffff], [0x5fd38d, 0xe0414b], [0xffd77a, 0x2e7dd1]];
presentColors.forEach(([box, ribbon], i) => {
  const s = 0.55 + (i % 2) * 0.25;
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(s, s, s), new THREE.MeshStandardMaterial({ color: box })));
  const rMat = new THREE.MeshStandardMaterial({ color: ribbon });
  g.add(new THREE.Mesh(new THREE.BoxGeometry(s * 1.02, s * 1.02, s * 0.15), rMat));
  g.add(new THREE.Mesh(new THREE.BoxGeometry(s * 0.15, s * 1.02, s * 1.02), rMat));
  const a = -0.6 + i * 0.75;
  g.position.set(Math.cos(a) * 2.4, s / 2, Math.sin(a) * 2.4 + 0.6);
  g.rotation.y = a * 1.7;
  scene.add(g);
});

// Snow
const SNOW = 1800;
const snowGeo = new THREE.BufferGeometry();
const snowPos = new Float32Array(SNOW * 3);
const snowSpeed = new Float32Array(SNOW);
for (let i = 0; i < SNOW; i++) {
  snowPos[i * 3] = (Math.random() - 0.5) * 40;
  snowPos[i * 3 + 1] = Math.random() * 18;
  snowPos[i * 3 + 2] = (Math.random() - 0.5) * 40;
  snowSpeed[i] = 0.4 + Math.random() * 0.9;
}
snowGeo.setAttribute("position", new THREE.BufferAttribute(snowPos, 3));

const dotTexture = (() => {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.4, "rgba(255,255,255,.6)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();

const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({
  size: 0.14, map: dotTexture, transparent: true, depthWrite: false, color: 0xffffff,
}));
scene.add(snow);

// Sparkle burst from the star whenever a new couplet appears
const BURST = 160;
const burstGeo = new THREE.BufferGeometry();
const burstPos = new Float32Array(BURST * 3);
const burstVel = new Float32Array(BURST * 3);
burstGeo.setAttribute("position", new THREE.BufferAttribute(burstPos, 3));
const burstMat = new THREE.PointsMaterial({
  size: 0.22, map: dotTexture, transparent: true, depthWrite: false,
  color: 0xffd77a, blending: THREE.AdditiveBlending, opacity: 0,
});
scene.add(new THREE.Points(burstGeo, burstMat));
let burstAge = Infinity;

function fireBurst() {
  for (let i = 0; i < BURST; i++) {
    burstPos.set([0, 5.25, 0], i * 3);
    const dir = new THREE.Vector3().randomDirection().multiplyScalar(2 + Math.random() * 3.5);
    burstVel.set([dir.x, dir.y + 1.5, dir.z], i * 3);
  }
  burstGeo.attributes.position.needsUpdate = true;
  burstMat.color.setHSL(Math.random() < 0.5 ? 0.12 : 0.0, 0.9, 0.65);
  burstAge = 0;
}

// ---------- Scroll → step + camera ----------
let current = 0;
let targetProgress = 0;
let progress = 0;
const progressBar = document.getElementById("progress");

function onScroll() {
  const maxScroll = scroller.offsetHeight - window.innerHeight;
  targetProgress = maxScroll > 0 ? Math.min(1, window.scrollY / maxScroll) : 0;
  progressBar.style.transform = `scaleX(${targetProgress})`;
  const step = Math.min(STEPS - 1, Math.round(window.scrollY / STEP_HEIGHT()));
  if (step !== current) {
    cards.forEach((c, i) => {
      c.classList.toggle("is-active", i === step);
      c.classList.toggle("is-past", i < step);
    });
    if (step > current) fireBurst();
    current = step;
  }
}
window.addEventListener("scroll", onScroll, { passive: true });

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  resizeScroller();
  onScroll();
});

// ---------- Loop ----------
const clock = new THREE.Clock();
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  progress += (targetProgress - progress) * Math.min(1, dt * 4);

  // Orbit around the tree and drift up as the poem unfolds.
  const angle = -0.5 + progress * Math.PI * 1.6 + (reduceMotion ? 0 : Math.sin(t * 0.2) * 0.04);
  const dist = 10 - progress * 2.5;
  const narrow = camera.aspect < 0.8 ? 3 : 0; // step back on phones
  camera.position.set(Math.sin(angle) * (dist + narrow), 2.4 + progress * 2.2, Math.cos(angle) * (dist + narrow));
  camera.lookAt(0, 2.6 + progress * 0.6, 0);

  // Snowfall
  for (let i = 0; i < SNOW; i++) {
    const k = i * 3;
    snowPos[k + 1] -= snowSpeed[i] * dt;
    snowPos[k] += Math.sin(t * 0.6 + i) * dt * 0.15;
    if (snowPos[k + 1] < 0) snowPos[k + 1] = 18;
  }
  snowGeo.attributes.position.needsUpdate = true;

  // Twinkle
  ornaments.forEach((o) => {
    o.material.emissiveIntensity = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 2.2 + o.userData.phase));
  });
  star.rotation.y = t * 0.8;
  star.material.emissiveIntensity = 1.3 + Math.sin(t * 3) * 0.4;

  // Burst
  if (burstAge < 2.2) {
    burstAge += dt;
    for (let i = 0; i < BURST; i++) {
      const k = i * 3;
      burstVel[k + 1] -= 3.2 * dt;
      burstPos[k] += burstVel[k] * dt;
      burstPos[k + 1] += burstVel[k + 1] * dt;
      burstPos[k + 2] += burstVel[k + 2] * dt;
    }
    burstGeo.attributes.position.needsUpdate = true;
    burstMat.opacity = Math.max(0, 1 - burstAge / 2.2);
  }

  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
onScroll();
frame();
