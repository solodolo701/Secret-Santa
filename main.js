import { POEMS, DEFAULT_VERSION } from "./poems.js";
import { createScene } from "./scene.js";
import { LAYERS } from "./card-layers.js";

const params = new URLSearchParams(location.search);
const poem = POEMS[params.get("v")] ?? POEMS[DEFAULT_VERSION];
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

const $ = (id) => document.getElementById(id);
const stage = $("stage"), card = $("card"), flipper = $("flipper"), ground = $("ground");
const front = $("front"), back = $("back"), seal = $("seal"), hint = $("hint");
const poemEl = $("poem"), poemIn = $("poemIn"), cue = $("cue");

// ---------- Illustration layers ----------
// Order and style of the build-up after the card leaves the envelope: [delay s, animation, origin, extra].
const BUILD = {
  tr:        [0.0, "grow", "100% 0", { "--r": "6deg" }],
  left:      [0.35, "grow", "0 100%"],
  bottom:    [0.7, "grow", "50% 100%", { "--r": "0deg" }],
  right:     [1.0, "grow", "100% 100%", { "--r": "5deg" }],
  wreath:    [1.35, "grow", "50% 50%", { "--r": "0deg" }],
  merry:     [1.85, "wipe", "", { "--dur": "1.3s" }],
  christmas: [2.7, "wipe", "", { "--dur": "1.6s" }],
  swirls:    [3.4, "wipe", "", { "--dur": "1.6s" }],
  bell1:     [3.3, "drop", "50% 0", { "--dur": "1.3s" }],
  bell2:     [3.6, "drop", "50% 0", { "--dur": "1.3s" }],
  robin1:    [4.0, "hop", "50% 100%", { "--dur": ".9s" }],
  robin2:    [4.3, "hop", "50% 100%", { "--dur": ".9s" }],
  dust:      [4.5, "appear", "", { "--dur": "1.6s" }],
};
const TEXT_AT = 4.8, SETTLED_AT = 6.6;

function place(img, l) {
  img.style.left = `${l.x}%`;
  img.style.top = `${l.y}%`;
  img.style.width = `${l.w}%`;
  img.style.height = `${l.h}%`;
}
for (const l of LAYERS) {
  const img = new Image();
  img.src = `img/card/${l.id}.webp`;
  img.alt = "";
  img.draggable = false;
  img.decoding = "async";
  place(img, l);
  img.className = `l-${l.id}`;
  if (l.id.startsWith("back")) { $("backLayers").append(img); continue; }
  const [d, anim, origin, extra = {}] = BUILD[l.id];
  img.style.setProperty("--d", `${d}s`);
  img.style.setProperty("--anim", anim);
  if (origin) img.style.transformOrigin = origin;
  for (const [k, v] of Object.entries(extra)) img.style.setProperty(k, v);
  if (anim === "wipe") img.classList.add("wipe");
  if (l.id.startsWith("bell")) img.classList.add("bell");
  if (l.id.startsWith("robin")) img.classList.add("bird");
  if (l.id === "dust") img.classList.add("twinkle");
  $("layers").append(img);
}

// ---------- The poem on the back ----------
// Every word is its own span, so each line can be "written" word by word in glowing gold
// that settles into ink, with a few sparkles thrown off as it goes.
const para = (text, cls) => {
  const e = document.createElement("p");
  if (cls) e.className = cls;
  text.split(" ").forEach((word, i, all) => {
    const w = document.createElement("span");
    w.className = "w";
    w.textContent = word;
    e.append(w);
    if (i < all.length - 1) e.append(" ");
  });
  return e;
};
const dear = para("Dear Danny", "dear reveal-me");
{
  const comma = document.createElement("span");
  comma.className = "comma";
  comma.textContent = ",";
  dear.lastChild.append(comma); // Playball sets its comma too far from the "y"
}
poemIn.append(dear);
for (const [a, b] of poem.couplets) {
  const s = document.createElement("div");
  s.className = "stanza reveal-me";
  s.append(para(a), para(b));
  poemIn.append(s);
}
{
  const s = document.createElement("div");
  s.className = "stanza reveal-me";
  s.append(para(poem.signoff.replace(/^—\s*/, ""), "signoff"), para("Guess who?", "guess"), para("Hint: we've definitely met at the coffee corner.", "small"), para("Christmas 2026", "date"));
  poemIn.append(s);
}

const WORD_GAP = 0.085; // seconds between words
let nextFree = 0;       // blocks that arrive together are written one after another

function write(block) {
  const words = [...block.querySelectorAll(".w")];
  const now = performance.now() / 1000;
  const base = Math.max(0.15, nextFree - now);
  nextFree = now + base + words.length * WORD_GAP + 0.25;
  words.forEach((w, i) => {
    const d = base + i * WORD_GAP;
    w.style.animationDelay = `${d.toFixed(2)}s`;
    if (!reduceMotion && (i === 0 || Math.random() < 0.3)) sparkle(w, d);
  });
  block.classList.add("in");
}

function sparkle(w, delay) {
  const p = w.parentElement;
  for (let k = 0; k < 2; k++) {
    const s = document.createElement("i");
    s.className = "spark";
    s.style.left = `${w.offsetLeft + Math.random() * w.offsetWidth}px`;
    s.style.top = `${w.offsetTop + (0.1 + Math.random() * 0.7) * w.offsetHeight}px`;
    s.style.animationDelay = `${(delay + k * 0.18 + Math.random() * 0.15).toFixed(2)}s`;
    s.style.setProperty("--s", (0.6 + Math.random() * 0.7).toFixed(2));
    s.style.setProperty("--rx", `${Math.round((Math.random() - 0.5) * 24)}px`);
    p.append(s);
    setTimeout(() => s.remove(), (delay + 2.2) * 1000);
  }
}

let poemObserver = null;
function watchPoem() {
  const blocks = poemIn.querySelectorAll(".reveal-me");
  if (!("IntersectionObserver" in window)) { blocks.forEach(write); return; }
  poemObserver = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (e.isIntersecting) {
        write(e.target);
        poemObserver.unobserve(e.target);
      }
    }
  }, { root: poemEl, rootMargin: "0px 0px -10% 0px", threshold: 0.15 });
  nextFree = performance.now() / 1000 + 0.35;
  blocks.forEach((e) => poemObserver.observe(e));
}
poemEl.addEventListener("scroll", () => cue.classList.toggle("gone", poemEl.scrollTop > 24), { passive: true });

const scene = createScene($("scene"), { reduceMotion });

// ---------- Turning the card over ----------
// The card is drawn with one face at a time. Past 90° the other face is shown mirrored, which
// looks exactly like its back; at the end of a turn the angle resets to 0 so nothing at rest
// carries a 3D transform (that keeps scrolling inside the card reliable on iOS).
let ready = false;
let side = 0;            // 0 = front, 1 = back
let angle = 0;           // degrees, while dragging or turning
let tiltX = 0, tiltY = 0;
let tween = null;
let seenBack = false;

function render() {
  const turned = Math.abs(angle) > 90;
  const showBack = (side === 1) !== turned;
  front.classList.toggle("off", showBack);
  back.classList.toggle("off", !showBack);
  flipper.classList.toggle("mirror", turned);
  const rad = (angle * Math.PI) / 180;
  const lift = Math.abs(Math.sin(rad)) * 0.05;
  flipper.style.transform = angle || tiltX || tiltY
    ? `perspective(1700px) rotateX(${tiltX.toFixed(2)}deg) rotateY(${(angle + tiltY).toFixed(2)}deg) scale(${(1 + lift).toFixed(4)})`
    : "";
  ground.style.transform = angle ? `scaleX(${Math.max(0.3, Math.abs(Math.cos(rad))).toFixed(3)})` : "";
}

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function animateTo(target) {
  if (tween) cancelAnimationFrame(tween.raf);
  const from = angle;
  const dur = reduceMotion ? 1 : 350 + 650 * (Math.abs(target - from) / 180);
  const t0 = performance.now();
  tween = { raf: 0 };
  const step = (now) => {
    const t = Math.min(1, (now - t0) / dur);
    angle = from + (target - from) * ease(t);
    if (t < 1) {
      render();
      tween.raf = requestAnimationFrame(step);
      return;
    }
    tween = null;
    angle = 0;
    if (Math.abs(target) === 180) {
      side = 1 - side;
      turned();
    }
    render();
  };
  tween.raf = requestAnimationFrame(step);
}

function turn(dir) {
  if (!ready || tween) return;
  animateTo(dir * 180);
}

function turned() {
  if (side === 1) {
    if (!seenBack) {
      seenBack = true;
      watchPoem();
    }
    setHint("Scroll to read · swipe to turn back");
  } else {
    setHint("Swipe the card to read your poem");
  }
}

function setHint(text) {
  if (hint.textContent === text) return;
  hint.classList.add("hide");
  setTimeout(() => { hint.textContent = text; hint.classList.remove("hide"); }, 350);
}

// Swipe or drag sideways to turn; vertical movement is left to the poem's own scrolling.
let drag = null;
card.addEventListener("pointerdown", (e) => {
  if (!ready || tween || (e.pointerType === "mouse" && e.button !== 0)) return;
  drag = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, mode: null, lastX: e.clientX, lastT: performance.now(), v: 0 };
});
card.addEventListener("pointermove", (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.mode) {
    if (Math.abs(dx) > 9 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      drag.mode = "turn";
      try { card.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    } else if (Math.abs(dy) > 9) {
      drag.mode = "scroll";
    }
  }
  if (drag.mode === "turn") {
    const now = performance.now();
    drag.v = (e.clientX - drag.lastX) / Math.max(1, now - drag.lastT);
    drag.lastX = e.clientX;
    drag.lastT = now;
    angle = Math.max(-178, Math.min(178, dx * (200 / Math.max(260, card.offsetWidth * 1.2)) * 1.0));
    render();
  }
});
function endDrag(e, cancelled) {
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag;
  drag = null;
  if (d.mode === "turn") {
    const fling = Math.abs(d.v) > 0.45;
    const dir = Math.sign(fling ? d.v : angle) || 1;
    if (!cancelled && (Math.abs(angle) > 50 || fling)) animateTo(dir * 180);
    else animateTo(0);
  } else if (!d.mode && !cancelled && side === 0 && performance.now() - d.t < 400) {
    turn(-1); // a simple tap on the front turns it over too
  }
}
card.addEventListener("pointerup", (e) => endDrag(e, false));
card.addEventListener("pointercancel", (e) => endDrag(e, true));

$("prev").addEventListener("click", () => turn(1));
$("next").addEventListener("click", () => turn(-1));
window.addEventListener("keydown", (e) => {
  if (e.key === "ArrowLeft") turn(1);
  if (e.key === "ArrowRight") turn(-1);
});
// A mouse wheel anywhere scrolls the poem while it's showing.
window.addEventListener("wheel", (e) => {
  if (side === 1 && !tween && !poemEl.contains(e.target)) poemEl.scrollTop += e.deltaY;
}, { passive: true });

// Desktop: the card tilts gently towards the mouse, like holding it in the light.
if (matchMedia("(hover: hover) and (pointer: fine)").matches && !reduceMotion) {
  window.addEventListener("pointermove", (e) => {
    if (!ready || drag) return;
    tiltY = (e.clientX / window.innerWidth - 0.5) * 8;
    tiltX = -(e.clientY / window.innerHeight - 0.5) * 6;
    if (!tween) render();
  });
}

window.addEventListener("resize", () => scene.resize());

// ---------- Music ----------
// Phones only allow sound after a tap, so it starts when the seal is broken.
// Web Audio is used for the fade because iOS ignores <audio>.volume.
const music = $("music");
const soundBtn = $("sound");
let gain = null;

function startMusic() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx && !gain) {
      const ctx = new Ctx();
      gain = ctx.createGain();
      ctx.createMediaElementSource(music).connect(gain).connect(ctx.destination);
      gain.gain.setValueAtTime(0, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.7, ctx.currentTime + 3);
      ctx.resume();
    }
  } catch { /* fall back to plain playback */ }
  music.play().then(() => { soundBtn.hidden = false; }).catch(() => { soundBtn.hidden = false; soundBtn.classList.add("muted"); });
}

soundBtn.addEventListener("click", () => {
  if (music.paused) {
    music.play();
    soundBtn.classList.remove("muted");
    soundBtn.setAttribute("aria-label", "Mute music");
  } else {
    music.pause();
    soundBtn.classList.add("muted");
    soundBtn.setAttribute("aria-label", "Play music");
  }
});

document.addEventListener("visibilitychange", () => {
  if (soundBtn.hidden || soundBtn.classList.contains("muted")) return;
  document.hidden ? music.pause() : music.play().catch(() => {});
});

// ---------- Opening the envelope ----------
const wait = (ms) => new Promise((r) => setTimeout(r, reduceMotion ? Math.min(ms, 50) : ms));

let opening = false;
seal.addEventListener("click", async () => {
  if (opening) return;
  opening = true;
  hint.classList.add("hide");
  startMusic();
  scene.burst();
  stage.classList.add("s-seal");
  await wait(250);
  stage.classList.add("s-flap");
  await wait(450);
  stage.classList.add("s-behind");
  await wait(350);
  stage.classList.add("s-rise");
  await wait(1050);
  stage.classList.add("s-out");
  await wait(700);
  front.classList.add("reveal");
  ready = true;
  stage.classList.add("ready");
  $("prev").hidden = $("next").hidden = false;
  await wait(TEXT_AT * 1000);
  front.classList.add("text-in");
  await wait((SETTLED_AT - TEXT_AT) * 1000);
  front.classList.add("settled");
  if (side === 0) setHint("Swipe the card to read your poem");
});
