import { POEMS, DEFAULT_VERSION } from "./poems.js";
import { createScene } from "./scene.js";

const params = new URLSearchParams(location.search);
const poem = POEMS[params.get("v")] ?? POEMS[DEFAULT_VERSION];
const slidesEl = document.getElementById("slides");
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- Build slides ----------
function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text != null) e.textContent = text;
  return e;
}

const slides = [];
function addSlide(children) {
  const s = el("section", "slide");
  children.forEach((c) => s.append(c));
  slidesEl.append(s);
  // Parts animate with a small stagger: later children lag slightly behind.
  slides.push({ el: s, parts: children.filter((c) => !c.classList.contains("counter")), counter: s.querySelector(".counter") });
}

{
  const title = el("h1", "title", "Danny,");
  title.append(el("small", null, "a parcel from the North Pole"));
  const hint = el("p", "hint", "Scroll to unwrap ");
  hint.append(el("span", "arrow", "↓"));
  addSlide([el("p", "eyebrow", "Special delivery · ETA: now"), title, hint]);
}

poem.couplets.forEach(([a, b], i) => {
  addSlide([
    el("p", "line first", a),
    el("p", "line second", b),
    el("p", "counter", `${i + 1} / ${poem.couplets.length}`),
  ]);
});

addSlide([
  el("p", "signoff", poem.signoff),
  el("p", "guess", "Guess who?"),
  el("p", "small", "Hint: we've definitely met at the coffee corner. ☕"),
]);

// ---------- Scroll layout ----------
const N = slides.length;
const scroller = document.getElementById("scroller");
const stepH = () => window.innerHeight * 1.1;

function layout() {
  scroller.style.height = `${stepH() * (N - 1) + window.innerHeight}px`;
  scroller.querySelectorAll(".snap").forEach((s) => s.remove());
  for (let i = 0; i < N; i++) {
    const s = el("div", "snap");
    s.style.top = `${i * stepH()}px`;
    scroller.append(s);
  }
}
layout();

// ---------- Animation ----------
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// d = how far this part is from its "resting" scroll position, in steps.
// -0.5 … -0.12: zoom + fade in, -0.12 … 0.12: hold, 0.12 … 0.5: zoom past + fade out.
function styleFor(d) {
  const enter = smooth(-0.5, -0.12, d);
  const exit = smooth(0.12, 0.48, d);
  const opacity = enter * (1 - exit);
  if (reduceMotion) return { opacity, transform: "none", filter: "none" };
  const scale = 0.55 + 0.45 * enter + 0.35 * exit;
  const blur = (1 - enter) * 10 + exit * 8;
  const y = (1 - enter) * 18 - exit * 10;
  return {
    opacity,
    transform: `translateY(${y.toFixed(1)}px) scale(${scale.toFixed(3)})`,
    filter: blur > 0.05 ? `blur(${blur.toFixed(1)}px)` : "none",
  };
}

const scene = createScene(document.getElementById("scene"), { reduceMotion });
const progressBar = document.getElementById("progress");

let smoothPos = window.scrollY / stepH();
let lastStep = Math.round(smoothPos);

function update(dt) {
  const target = window.scrollY / stepH();
  smoothPos += (target - smoothPos) * Math.min(1, dt * 9);
  if (Math.abs(target - smoothPos) < 0.0005) smoothPos = target;

  slides.forEach((s, i) => {
    let base = smoothPos - i;
    if (i === 0) base = Math.max(base, 0);         // intro is shown on load
    if (i === N - 1) base = Math.min(base, 0);     // finale never fades out
    const visible = base > -0.55 && base < 0.55;
    s.el.style.visibility = visible ? "visible" : "hidden";
    if (!visible) return;
    s.parts.forEach((p, k) => {
      const st = styleFor(base - k * 0.06 + (s.parts.length - 1) * 0.03);
      p.style.opacity = st.opacity;
      p.style.transform = st.transform;
      p.style.filter = st.filter;
    });
    if (s.counter) s.counter.style.opacity = styleFor(base).opacity * 0.75;
  });

  const step = Math.round(target);
  if (step > lastStep) scene.burst();
  lastStep = step;

  const p = Math.min(1, smoothPos / (N - 1));
  progressBar.style.transform = `scaleX(${p})`;
  scene.setProgress(p);
}

let prev = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - prev) / 1000);
  prev = now;
  update(dt);
  scene.render(dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

window.addEventListener("resize", () => {
  layout();
  scene.resize();
});
