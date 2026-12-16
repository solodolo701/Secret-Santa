import { POEMS, DEFAULT_VERSION } from "./poems.js";
import { createScene } from "./scene.js";

const params = new URLSearchParams(location.search);
const poem = POEMS[params.get("v")] ?? POEMS[DEFAULT_VERSION];
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

const root = document.documentElement;
const stage = document.getElementById("stage");
const card = document.getElementById("card");
const seal = document.getElementById("seal");
const hint = document.getElementById("hint");
const versesEl = document.getElementById("verses");
const dotsEl = document.getElementById("dots");
const greeting = document.getElementById("greeting");
const scroller = document.getElementById("scroller");

if ("scrollRestoration" in history) history.scrollRestoration = "manual";
window.scrollTo(0, 0);

// ---------- Verses on the inside page ----------
const p = (text, cls) => {
  const e = document.createElement("p");
  if (cls) e.className = cls;
  e.textContent = text;
  return e;
};
const verses = [];
poem.couplets.forEach(([a, b]) => {
  const v = document.createElement("div");
  v.className = "verse";
  v.append(p(a), p(b));
  versesEl.append(v);
  verses.push(v);
});
{
  const v = document.createElement("div");
  v.className = "verse finale";
  v.append(p(poem.signoff.replace(/^—\s*/, ""), "signoff"), p("Guess who?", "guess foil"), p("Hint: we've definitely met at the coffee corner.", "small"));
  versesEl.append(v);
  verses.push(v);
}
verses.forEach(() => dotsEl.append(document.createElement("i")));
const dots = [...dotsEl.children];

// Steps: 0 = front of the card, 1..n = couplets, last = finale.
const STEPS = verses.length + 1;
const stepH = () => Math.max(260, window.innerHeight * 0.6);
const layout = () => { scroller.style.height = `${stepH() * (STEPS - 1) + window.innerHeight}px`; };
layout();

const scene = createScene(document.getElementById("scene"), { reduceMotion });

let ready = false;
let step = -1;

// When the card opens it becomes a two-page spread. If both pages fit, centre the spread;
// on a narrow phone, keep the poem page fully on screen and let the open cover show at the left.
function placeSpread() {
  const cw = card.offsetWidth;
  const vw = window.innerWidth;
  const fits = 2 * cw <= vw * 0.94;
  const s = fits ? 1 : 0.84;
  const x = fits ? (cw * s) / 2 : Math.min((cw * s) / 2, vw / 2 - 10 - (cw * s) / 2);
  stage.style.setProperty("--open-x", `${x.toFixed(1)}px`);
  stage.style.setProperty("--open-s", s);
}

function setStep(n) {
  if (n === step) return;
  card.classList.toggle("opened", n >= 1);
  stage.classList.toggle("spread", n >= 1);
  // "Dear Danny," only belongs to the first page of the poem.
  greeting.classList.toggle("show", n === 1);
  greeting.classList.toggle("gone", n > 1);
  verses.forEach((v, i) => {
    v.classList.toggle("in", i === n - 1);
    v.classList.toggle("past", i < n - 1);
  });
  dots.forEach((d, i) => d.classList.toggle("on", i === n - 1));
  if (n > step && n >= 1) scene.burst();
  step = n;
  scene.setProgress(n / (STEPS - 1));
  hint.textContent = n === 0 ? "Scroll or tap the card to open it" : n < STEPS - 1 ? "Keep scrolling" : "Merry Christmas! 🎄";
}

function onScroll() {
  if (!ready) return;
  setStep(Math.max(0, Math.min(STEPS - 1, Math.round(window.scrollY / stepH()))));
}
window.addEventListener("scroll", onScroll, { passive: true });
window.addEventListener("resize", () => { layout(); placeSpread(); scene.resize(); onScroll(); });

// Tapping the card moves one step forward, for anyone who doesn't think to scroll.
card.addEventListener("click", () => {
  if (!ready || step >= STEPS - 1) return;
  window.scrollTo({ top: (step + 1) * stepH(), behavior: reduceMotion ? "auto" : "smooth" });
});

// Desktop: the card tilts gently towards the mouse, like holding it in the light.
const tilt = document.getElementById("tilt");
if (matchMedia("(hover: hover) and (pointer: fine)").matches && !reduceMotion) {
  window.addEventListener("pointermove", (e) => {
    if (!ready) return;
    const x = e.clientX / window.innerWidth - 0.5;
    const y = e.clientY / window.innerHeight - 0.5;
    tilt.style.transform = `rotateY(${(x * 9).toFixed(2)}deg) rotateX(${(-y * 7).toFixed(2)}deg)`;
  });
}

// ---------- Music ----------
// Phones only allow sound after a tap, so it starts when the seal is broken.
// Web Audio is used for the fade because iOS ignores <audio>.volume.
const music = document.getElementById("music");
const soundBtn = document.getElementById("sound");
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

// Pause when the tab is hidden (phone locked, app switched), resume on return.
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
  await wait(1100);
  stage.classList.add("ready");
  root.classList.remove("locked");
  ready = true;
  placeSpread();
  setStep(0);
  hint.classList.remove("hide");
});
