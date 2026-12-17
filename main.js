import { POEMS, DEFAULT_VERSION } from "./poems.js";
import { createScene } from "./scene.js";

const params = new URLSearchParams(location.search);
const poem = POEMS[params.get("v")] ?? POEMS[DEFAULT_VERSION];
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

const $ = (id) => document.getElementById(id);
const stage = $("stage"), card = $("card"), flipper = $("flipper"), ground = $("ground");
const front = $("front"), back = $("back"), seal = $("seal"), hint = $("hint");
const poemEl = $("poem"), poemIn = $("poemIn"), cue = $("cue");

// ---------- Illustration layers ----------
// The cover builds itself after the card leaves the envelope: [layer, delay s, animation, origin, duration].
// The hanging ornaments pivot where their strings are tied (origins from tools/make_green.py).
// Entrances overlap so it reads as one flowing build rather than a list of steps.
const BUILD = [
  ["frame", 0.0, "frameIn", "50% 50%", "1s"],
  ["tl", 0.25, "grow", "0 0", "1.25s"],
  ["br", 0.45, "grow", "100% 100%", "1.25s"],
  ["trees", 0.75, "rise", "50% 100%", "1.1s"],
  ["hang-left", 1.0, "drop", "15.3% 5%", "2s"],
  ["hang-right", 1.2, "drop", "84.3% 5%", "2s"],
  ["lantern", 1.4, "drop", "71.3% 3.8%", "2.2s"],
  ["stars", 2.7, "appear", "50% 50%", "1.6s"],
];
const TITLE_AT = 1.75, TEXT_AT = 3.3, SETTLED_AT = 4.9;

for (const [id, d, anim, origin, dur] of BUILD) {
  const img = new Image();
  img.src = `img/green/${id}.svg`;
  img.alt = "";
  img.draggable = false;
  img.decoding = "async";
  img.className = `l-${id}`;
  img.style.setProperty("--d", `${d}s`);
  img.style.setProperty("--anim", anim);
  img.style.setProperty("--dur", dur);
  img.style.transformOrigin = origin;
  $("layers").append(img);
}
document.querySelector(".ln1").style.setProperty("--d", `${TITLE_AT}s`);
document.querySelector(".ln2").style.setProperty("--d", `${TITLE_AT + 0.55}s`);

// ---------- The poem on the back ----------
// Every word is its own span, so each line can be "written" word by word in glowing gold
// that settles into ink, with a few sparkles thrown off as it goes.
// A poem line breaks at its natural middle (a comma or dash if one is near), so every line
// of the poem wraps the same way on every screen.
function midBreak(words) {
  const text = words.join(" ");
  if (text.length < 30) return -1;
  let best = -1, bestScore = Infinity, pos = 0;
  for (let i = 0; i < words.length - 1; i++) {
    pos += words[i].length + 1;
    const pause = /[,—:;.?!]$/.test(words[i]) || words[i + 1] === "—";
    const score = Math.abs(pos - text.length / 2) - (pause ? 7 : 0);
    if (score < bestScore) { bestScore = score; best = i; }
  }
  return best;
}

const para = (text, cls, split = false) => {
  const e = document.createElement("p");
  if (cls) e.className = cls;
  const words = text.split(" ");
  const brk = split ? midBreak(words) : -1;
  words.forEach((word, i) => {
    const w = document.createElement("span");
    w.className = "w";
    w.textContent = word;
    w.dataset.t = word; // the gold copy drawn over the ink while the word is being written
    e.append(w);
    if (i === brk) e.append(document.createElement("br"));
    else if (i < words.length - 1) e.append(" ");
  });
  return e;
};
const dear = para("Dear Danny,", "dear reveal-me");
poemIn.append(dear);
for (const [a, b] of poem.couplets) {
  const s = document.createElement("div");
  s.className = "stanza reveal-me";
  s.append(para(a, "", true), para(b, "", true));
  poemIn.append(s);
}
{
  const s = document.createElement("div");
  s.className = "stanza reveal-me";
  s.append(para(poem.signoff.replace(/^—\s*/, ""), "signoff", true), para("Guess who?", "guess"), para("Hint: we've definitely met at the coffee corner.", "small", true), para("Christmas 2026", "date"));
  poemIn.append(s);
}
// Screen readers get the poem as plain text; the animated copy (with its gold doubles) is hidden from them.
for (const b of poemIn.querySelectorAll(".reveal-me")) {
  for (const p of b.matches("p") ? [b] : b.querySelectorAll("p")) {
    const t = document.createElement("p");
    t.textContent = p.textContent.replace(/\s+/g, " ");
    $("poemText").append(t);
  }
}

// ---------- Writing the poem ----------
// One small scheduler on requestAnimationFrame writes the verses strictly one after another,
// in reading order, word by word. Only the words being written carry an animation (and a GPU
// layer); the sparkles appear exactly where and when the "pen" is; its clock stops while the page
// is hidden, so nothing piles up and bursts out on return. If the reader scrolls ahead, the pen
// speeds up, and verses that have already scrolled away are simply faded in, without sparkles.
const WORD_GAP = 0.085;     // seconds between words
const FAST_GAP = 0.045;     // when the reader is ahead of the pen
const BLOCK_GAP = 0.22;     // pause between verses
const INK_TIME = 1.7;       // a word's gold copy has faded into ink after this long
const pending = [];         // verses waiting to be written, in document order
const settling = [];        // [word, time] waiting to drop their animation
let current = null;         // the verse being written: { block, words, boxes, i, next, gap, top, bottom }
let clock = 0, lastTick = 0, ticking = 0, penFree = 0;

function write(block) {
  if (block.dataset.queued) return;
  block.dataset.queued = "1";
  block.classList.add("in");
  if (reduceMotion) { block.querySelectorAll(".w").forEach((w) => w.classList.add("done")); return; }
  sparkPool();
  pending.push(block);
  pending.sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
  if (!ticking) { lastTick = performance.now(); ticking = requestAnimationFrame(tick); }
}

function startBlock(block) {
  const words = [...block.querySelectorAll(".w")];
  // Measure every word once, before anything is changed (no layout thrashing while writing).
  const boxes = words.map((w) => { const p = w.parentElement; return [p.offsetLeft + w.offsetLeft, p.offsetTop + w.offsetTop, w.offsetWidth, w.offsetHeight]; });
  const backlog = pending.reduce((n, b) => n + b.querySelectorAll(".w").length, 0) * WORD_GAP;
  return { block, words, boxes, i: 0, next: Math.max(clock, penFree), gap: backlog > 1.2 ? FAST_GAP : WORD_GAP,
           top: block.offsetTop, bottom: block.offsetTop + block.offsetHeight };
}

function tick(now) {
  clock += Math.min(0.05, Math.max(0, now - lastTick) / 1000);
  lastTick = now;
  const view = poemScroll; // kept by the scroll listener, so the pen never forces a layout
  if (!current && pending.length) current = startBlock(pending.shift());
  if (current && current.bottom < view) {
    // Already scrolled past: no point writing it slowly. Fade the rest in at once.
    for (let k = current.i; k < current.words.length; k++) current.words[k].classList.add("quick");
    penFree = clock;
    current = null;
  }
  while (current && current.next <= clock) {
    const w = current.words[current.i];
    w.classList.add("on");
    if (current.i % 2 === 0 || current.i === current.words.length - 1) sparkle(current.boxes[current.i]);
    settling.push([w, clock + INK_TIME]);
    current.i++;
    current.next += current.gap;
    if (current.i >= current.words.length) {
      penFree = current.next - current.gap + BLOCK_GAP;
      current = pending.length ? startBlock(pending.shift()) : null;
    }
  }
  while (settling.length && settling[0][1] <= clock) settling.shift()[0].classList.add("done");
  ticking = current || pending.length || settling.length ? requestAnimationFrame(tick) : 0;
}

// A crisp star twinkles at the tip of the word being written, and a few flecks of gold glitter fall from it.
// The sparkles are a small fixed pool of elements that stay on their own GPU layers and are
// re-used round-robin with Web Animations: no elements are created or removed while writing, and
// their pictures are drawn only once, so each sparkle costs nothing but compositing.
const canAnimate = "animate" in Element.prototype;
const pool = { star: [], glit: [], si: 0, gi: 0 };
function sparkPool() {
  if (pool.star.length) return;
  const mk = (cls, n, list) => {
    for (let i = 0; i < n; i++) {
      const e = document.createElement("i");
      e.className = cls;
      poemIn.append(e);
      list.push({ e, a: null });
    }
  };
  mk("twinkle-star", 7, pool.star);
  mk("glitter", 16, pool.glit);
}
function play(slot, frames, opts) {
  slot.a?.cancel();
  slot.a = slot.e.animate(frames, { fill: "backwards", ...opts });
}
function sparkle([x, y, ww, wh]) {
  if (!canAnimate) return;
  const R = Math.random;
  const px = (x + ww * (0.8 + R() * 0.25)).toFixed(1), py = (y + wh * (0.1 + R() * 0.25)).toFixed(1);
  const sc = 1 + R() * 0.5, r = R() * 30 - 15;
  const at = (k, rot, o, ease) => ({ transform: `translate(${px}px, ${py}px) rotate(${(r + rot).toFixed(1)}deg) scale(${(sc * k).toFixed(3)})`, opacity: o, easing: ease });
  play(pool.star[pool.si++ % pool.star.length], [
    { offset: 0, ...at(0, 0, 0, "cubic-bezier(.2, .8, .3, 1.3)") },
    { offset: 0.28, ...at(1, 25, 1, "ease-in-out") },
    { offset: 0.45, ...at(0.8, 35, 0.85, "ease-in-out") },
    { offset: 0.6, ...at(0.95, 45, 1, "cubic-bezier(.5, 0, .75, 0)") },
    { offset: 1, ...at(0, 70, 0, "linear") },
  ], { duration: 950, delay: 30 });
  const n = 1 + Math.floor(R() * 2.4);
  for (let k = 0; k < n; k++) {
    const gx = x + ww * (0.3 + R() * 0.7), gy = y + wh * (0.35 + R() * 0.45);
    const fx = (R() - 0.5) * 16, fy = 16 + R() * 18, spin = 180 + R() * 200;
    const g = (fxk, fyk, rot, s, o, ease) => ({ transform: `translate(${(gx + fx * fxk).toFixed(1)}px, ${(gy + fy * fyk).toFixed(1)}px) rotate(${(45 + rot).toFixed(0)}deg) scale(${s})`, opacity: o, easing: ease });
    // drifts down like a flake: a quick sparkle on, then a slow, slightly swaying fall that glints as it turns
    play(pool.glit[pool.gi++ % pool.glit.length], [
      { offset: 0, ...g(0, 0, 0, 0.4, 0, "ease-out") },
      { offset: 0.12, ...g(0, 0.04, 45, 1.15, 1, "ease-in-out") },
      { offset: 0.4, ...g(0.5, 0.3, spin * 0.4, 0.9, 0.5, "ease-in-out") },
      { offset: 0.6, ...g(0.7, 0.55, spin * 0.6, 0.85, 1, "ease-in") },
      { offset: 1, ...g(1, 1, spin, 0.5, 0, "linear") },
    ], { duration: 1400, delay: 80 + R() * 300 });
  }
}

let poemObserver = null;
function watchPoem() {
  if (poemObserver) return;
  const blocks = poemIn.querySelectorAll(".reveal-me");
  penFree = clock + 0.15;
  if (!("IntersectionObserver" in window)) { blocks.forEach(write); return; }
  poemObserver = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (e.isIntersecting) {
        write(e.target);
        poemObserver.unobserve(e.target);
      }
    }
  }, { root: poemEl, rootMargin: "0px 0px -4% 0px", threshold: 0 });
  blocks.forEach((e) => poemObserver.observe(e));
}
let cueGone = false, poemScroll = 0;
poemEl.addEventListener("scroll", () => {
  poemScroll = poemEl.scrollTop;
  const gone = poemScroll > 24;
  if (gone !== cueGone) cue.classList.toggle("gone", (cueGone = gone));
}, { passive: true });

const scene = createScene($("scene"), { reduceMotion });

// ---------- Turning the card over ----------
// The card is drawn with one face at a time. Past 90° the other face is shown, and the whole
// card is mirrored back so it reads correctly; at the end of a turn the angle resets to 0 so
// nothing at rest carries a 3D transform (that keeps scrolling inside the card reliable on iOS).
// A swipe hands its speed over to a damped spring (so the card carries on exactly as fast as it
// was let go, and lands with a whisper of overshoot); a tap, key or button turns it with an
// unhurried ease. A turn in flight can be caught with another swipe. While turning, both faces
// and the shadow sit on their own GPU layers so nothing is repainted mid-turn; at rest those
// layers are dropped again.
const flShade = $("flShade"), flGlare = $("flGlare"), edge = $("edge");
let ready = false;
let side = 0;              // 0 = front, 1 = back
let angle = 0, vel = 0;    // degrees and degrees per second
let target = null;         // where the card is heading while it turns on its own
let tw = null;             // eased turn: { from, t0, dur }
let tiltX = 0, tiltY = 0, tiltTX = 0, tiltTY = 0;
let seenBack = false;
let turning = false;
let loopRaf = 0, loopT = 0;
let byKeyboard = false;
let persp = 1400;

const SPRING_K = 90;       // stiffness (1/s²)
const SPRING_C = 14.8;     // damping: ζ ≈ 0.78, a whisper of overshoot as it lands
const TURN_MS = 820;       // tap / key / button turn
const easeTurn = bezier(0.45, 0.05, 0.2, 1);

// A CSS-style cubic-bezier(x1, y1, x2, y2) easing function.
function bezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const X = (t) => ((ax * t + bx) * t + cx) * t, Y = (t) => ((ay * t + by) * t + cy) * t;
  return (x) => {
    let t = x;
    for (let i = 0; i < 6; i++) {
      const d = (3 * ax * t + 2 * bx) * t + cx;
      if (Math.abs(d) < 1e-6) break;
      t -= (X(t) - x) / d;
    }
    return Y(Math.min(1, Math.max(0, t)));
  };
}

function measure() {
  // A shallower perspective on small cards keeps the depth looking the same on every screen.
  persp = Math.round(Math.max(1000, Math.min(1600, card.offsetWidth * 3.2)));
}
measure();

function setTurning(on) {
  if (on === turning) return;
  turning = on;
  card.classList.toggle("turning", on);
  if (!on) front.style.opacity = back.style.opacity = "";
}

function render() {
  const turned = Math.abs(angle) > 90;
  const showBack = (side === 1) !== turned;
  if (turning) {
    front.style.opacity = showBack ? "0" : "1";
    back.style.opacity = showBack ? "1" : "0";
  } else {
    front.classList.toggle("off", showBack);
    back.classList.toggle("off", !showBack);
  }
  const rad = (angle * Math.PI) / 180;
  const s = Math.abs(Math.sin(rad)), c = Math.abs(Math.cos(rad));
  const lift = 1 + 0.05 * s;
  flipper.style.transform = angle || tiltX || tiltY
    ? `perspective(${persp}px) translateY(${(-1.6 * s).toFixed(3)}%) rotateX(${tiltX.toFixed(2)}deg) rotateY(${(angle + tiltY).toFixed(2)}deg) scale(${lift.toFixed(4)})${turned ? " scaleX(-1)" : ""}`
    : "";
  if (turning) {
    // Light falls off as the card turns away, darker on the receding side, and a soft highlight slides across it.
    flShade.style.opacity = (0.55 * Math.pow(1 - c, 1.2)).toFixed(3);
    const p = (((angle % 180) + 180) % 180) / 180;
    const x = angle >= 0 ? -110 + 240 * p : 130 - 240 * p;
    flGlare.style.transform = `translateX(${x.toFixed(1)}%) skewX(-12deg)`;
    flGlare.style.opacity = (Math.pow(s, 1.5) * 0.85).toFixed(3);
    // Edge-on, the card is a sliver of card stock rather than a hairline.
    edge.style.opacity = c < 0.12 ? (1 - c / 0.12).toFixed(3) : "0";
    edge.style.transform = `translateY(${(-1.6 * s).toFixed(3)}%) scaleY(${lift.toFixed(4)})`;
    ground.style.transform = `scaleX(${Math.max(0.28, c).toFixed(3)})`;
    ground.style.opacity = (1 - 0.35 * s).toFixed(3);
  } else {
    ground.style.transform = ground.style.opacity = edge.style.opacity = "";
  }
}

// One loop drives the turn and the desktop tilt; it stops as soon as everything is at rest.
function kick() {
  if (!loopRaf) { loopT = performance.now(); loopRaf = requestAnimationFrame(loop); }
}
function loop(now) {
  const dt = Math.min(0.034, Math.max(0, now - loopT) / 1000);
  loopT = now;
  let busy = false;
  if (target !== null) {
    if (tw) {
      const t = Math.min(1, (now - tw.t0) / tw.dur);
      angle = tw.from + (target - tw.from) * easeTurn(t);
      if (t >= 1) settle(); else busy = true;
    } else {
      const n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n;
      for (let i = 0; i < n; i++) {
        vel += (-SPRING_K * (angle - target) - SPRING_C * vel) * h;
        angle += vel * h;
      }
      if (Math.abs(angle - target) < 0.1 && Math.abs(vel) < 6) settle();
      else busy = true;
    }
    // Start writing the poem as soon as it comes into view, not after the turn has finished.
    if (target !== null && !seenBack && side === 0 && Math.abs(angle) > 120) startPoem();
  }
  const k = 1 - Math.exp(-dt * 7);
  tiltX += (tiltTX - tiltX) * k;
  tiltY += (tiltTY - tiltY) * k;
  if (Math.abs(tiltTX - tiltX) > 0.01 || Math.abs(tiltTY - tiltY) > 0.01) busy = true;
  else { tiltX = tiltTX; tiltY = tiltTY; }
  render();
  loopRaf = busy || drag?.mode === "turn" ? requestAnimationFrame(loop) : 0;
}

function springTo(t, v) {
  target = t;
  tw = null;
  vel = Math.max(-1600, Math.min(1600, v));
  setTurning(true);
  if (reduceMotion) { angle = t; settle(); return; }
  kick();
}

function settle() {
  const flipped = Math.abs(target) === 180;
  target = null;
  tw = null;
  angle = 0;
  vel = 0;
  if (flipped) side = 1 - side;
  setTurning(false);
  render();
  if (flipped) turned();
}

function turn(dir) {
  if (!ready || target !== null || drag?.mode === "turn") return;
  target = dir * 180;
  setTurning(true);
  if (reduceMotion) { settle(); return; }
  tw = { from: angle, t0: performance.now(), dur: TURN_MS };
  kick();
}

function startPoem() {
  if (seenBack) return;
  seenBack = true;
  watchPoem();
}

function turned() {
  if (side === 1) {
    startPoem();
    if (byKeyboard) poemEl.focus({ preventScroll: true });
    setHint("Scroll to read · swipe to turn back");
  } else {
    setHint("Swipe the card to read your poem");
  }
}

// The hint fades out, changes, and fades back in (swapped when the fade-out has really finished).
let hintNext = hint.textContent, hintSwap = null;
function setHint(text) {
  if (hintNext === text) return;
  hintNext = text;
  if (hintSwap) return; // a swap is already under way; it will pick up the newest text
  const swap = () => {
    clearTimeout(timer);
    hint.removeEventListener("transitionend", onEnd);
    hintSwap = null;
    if (!hintNext) return;
    hint.textContent = hintNext;
    hint.classList.remove("hide");
  };
  const onEnd = (e) => { if (e.propertyName === "opacity") swap(); };
  const timer = setTimeout(swap, 700); // fallback if no transition runs
  hintSwap = swap;
  if (hint.classList.contains("hide")) { requestAnimationFrame(swap); return; }
  hint.addEventListener("transitionend", onEnd);
  hint.classList.add("hide");
}
function hideHint() {
  hintNext = "";
  hint.classList.add("hide");
}

// Swipe or drag sideways to turn; vertical movement is left to the poem's own scrolling.
let drag = null;
const degPerPx = () => 200 / Math.max(260, card.offsetWidth * 1.2);
card.addEventListener("pointerdown", (e) => {
  if (!ready || drag || (e.pointerType === "mouse" && e.button !== 0)) return;
  const now = performance.now();
  drag = { x: e.clientX, y: e.clientY, t: now, id: e.pointerId, mode: null, a0: 0, samples: [[now, e.clientX]], busy: target !== null };
  byKeyboard = false;
  // On the front there is nothing to scroll, so get the turning layers ready straight away.
  if (side === 0 && target === null && !reduceMotion) setTurning(true);
});
card.addEventListener("pointermove", (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.mode) {
    if (Math.abs(dx) > 9 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      drag.mode = "turn";
      // Catch the card where it is, even halfway through a turn; measure from here so there is no jump.
      target = null;
      tw = null;
      drag.a0 = angle;
      drag.x = e.clientX;
      setTurning(true);
      try { card.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    } else if (Math.abs(dy) > 9) {
      drag.mode = "scroll";
      if (target === null && angle === 0) setTurning(false);
    }
  }
  if (drag.mode === "turn") {
    const now = performance.now();
    drag.samples.push([now, e.clientX]);
    while (drag.samples.length > 2 && now - drag.samples[0][0] > 80) drag.samples.shift();
    angle = Math.max(-179, Math.min(179, drag.a0 + (e.clientX - drag.x) * degPerPx()));
    kick();
  }
});
function endDrag(e, cancelled) {
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag;
  drag = null;
  if (d.mode === "turn") {
    // Release speed: averaged over the last ~80 ms, and zero if the finger had stopped.
    const now = performance.now();
    const [t0, x0] = d.samples[0], [t1, x1] = d.samples[d.samples.length - 1];
    const v = now - t1 > 80 || t1 - t0 < 8 ? 0 : (x1 - x0) / (t1 - t0); // px/ms
    let t;
    if (cancelled) t = Math.abs(angle) > 90 ? Math.sign(angle) * 180 : 0;
    else if (Math.abs(v) > 0.35) t = v > 0 ? (angle > -5 ? 180 : 0) : (angle < 5 ? -180 : 0); // a fling against the turn snaps back
    else t = Math.abs(angle) > 60 ? Math.sign(angle) * 180 : 0;
    springTo(t, v * 1000 * degPerPx());
  } else {
    if (target === null && angle === 0) setTurning(false);
    // A tap on the front turns it over too, once the cover has finished drawing itself.
    if (!d.mode && !cancelled && !d.busy && side === 0 && front.classList.contains("settled") && performance.now() - d.t < 400) turn(-1);
  }
}
card.addEventListener("pointerup", (e) => endDrag(e, false));
card.addEventListener("pointercancel", (e) => endDrag(e, true));
card.addEventListener("lostpointercapture", (e) => { if (e.target === card) endDrag(e, true); });

$("prev").addEventListener("click", (e) => { byKeyboard = e.detail === 0; turn(1); });
$("next").addEventListener("click", (e) => { byKeyboard = e.detail === 0; turn(-1); });
window.addEventListener("keydown", (e) => {
  if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
    byKeyboard = true;
    turn(e.key === "ArrowLeft" ? 1 : -1);
  }
});
// A mouse wheel anywhere scrolls the poem while it's showing.
window.addEventListener("wheel", (e) => {
  if (side === 1 && target === null && !poemEl.contains(e.target)) {
    poemEl.scrollTop += e.deltaMode === 1 ? e.deltaY * 20 : e.deltaMode === 2 ? e.deltaY * poemEl.clientHeight : e.deltaY;
  }
}, { passive: true });

// Desktop: the card tilts gently towards the mouse, like holding it in the light (eased, never jumpy).
if (matchMedia("(hover: hover) and (pointer: fine)").matches && !reduceMotion) {
  window.addEventListener("pointermove", (e) => {
    if (!ready || drag) return;
    tiltTY = (e.clientX / window.innerWidth - 0.5) * 8;
    tiltTX = -(e.clientY / window.innerHeight - 0.5) * 6;
    kick();
  });
  const level = () => { tiltTX = tiltTY = 0; kick(); };
  document.documentElement.addEventListener("pointerleave", level);
  window.addEventListener("blur", level);
}

window.addEventListener("resize", () => { measure(); scene.resize(); });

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

// The wax cracks into a few jagged pieces that fly apart and fall away under gravity.
// Each piece is a copy of the seal cut out with a fixed clip-path and moved only with
// transform/opacity keyframes computed here (Web Animations), so it all runs on the compositor.
function crackSeal() {
  const svg = seal.querySelector("svg");
  const box = document.createElement("div");
  box.className = "shards";
  box.setAttribute("aria-hidden", "true");
  const size = seal.offsetWidth;
  const cx = 50 + (Math.random() * 6 - 3), cy = 50 + (Math.random() * 6 - 3);
  const N = 4, a0 = Math.random() * Math.PI * 2;
  const rays = [];
  for (let i = 0; i < N; i++) {
    const a = a0 + (i / N) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
    const pts = [];
    for (let r = 18; r <= 90; r += 24) {
      const j = (Math.random() - 0.5) * 0.35;
      pts.push([cx + Math.cos(a + j) * r, cy + Math.sin(a + j) * r]);
    }
    rays.push({ a, pts });
  }
  const pt = ([x, y]) => `${x.toFixed(1)}% ${y.toFixed(1)}%`;
  const g = size * 9; // gravity, px/s²
  rays.forEach((ray, i) => {
    const next = rays[(i + 1) % N];
    let a1 = next.a; if (a1 < ray.a) a1 += Math.PI * 2;
    const arc = [];
    for (let k = 1; k < 4; k++) { const a = ray.a + ((a1 - ray.a) * k) / 4; arc.push([cx + Math.cos(a) * 120, cy + Math.sin(a) * 120]); }
    const poly = [[cx, cy], ...ray.pts, ...arc, ...[...next.pts].reverse()];
    const piece = document.createElement("div");
    piece.className = "shard";
    piece.style.clipPath = piece.style.webkitClipPath = `polygon(${poly.map(pt).join(",")})`;
    const copy = svg.cloneNode(true);
    copy.querySelector("defs")?.remove();
    copy.querySelector("ellipse")?.remove(); // no blurred drop shadow on the flying pieces
    piece.append(copy);
    box.append(piece);
    const mid = (ray.a + a1) / 2;
    const sp = size * (2.2 + Math.random() * 1.2);
    const vx = Math.cos(mid) * sp, vy = Math.sin(mid) * sp - size * 2.6, spin = (Math.random() - 0.5) * 540;
    const frames = [];
    const T = 0.95;
    for (let k = 0; k <= 12; k++) {
      const t = (k / 12) * T;
      const x = vx * t, y = vy * t + 0.5 * g * t * t;
      frames.push({
        transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${(spin * t).toFixed(1)}deg) scale(${(1 - 0.25 * (t / T)).toFixed(3)})`,
        opacity: k < 6 ? 1 : Math.max(0, 1 - (k - 6) / 6),
      });
    }
    piece.animate(frames, { duration: T * 1000, easing: "linear", fill: "both" });
  });
  // a few crumbs of wax
  for (let i = 0; i < 7; i++) {
    const c = document.createElement("i");
    c.className = "crumb";
    const a = Math.random() * Math.PI * 2, r = 0.25 + Math.random() * 0.15;
    c.style.left = `${50 + Math.cos(a) * r * 100}%`;
    c.style.top = `${50 + Math.sin(a) * r * 100}%`;
    box.append(c);
    const sp = size * (1.5 + Math.random() * 2), vx = Math.cos(a) * sp, vy = Math.sin(a) * sp - size * 2;
    const frames = [];
    for (let k = 0; k <= 10; k++) {
      const t = (k / 10) * 0.8;
      frames.push({ transform: `translate(${(vx * t).toFixed(1)}px, ${(vy * t + 0.5 * g * t * t).toFixed(1)}px)`, opacity: k < 6 ? 1 : 1 - (k - 6) / 4 });
    }
    c.animate(frames, { duration: 800, easing: "linear", fill: "both" });
  }
  seal.after(box);
  setTimeout(() => box.remove(), 1300);
}

let opening = false;
seal.addEventListener("click", async () => {
  if (opening) return;
  opening = true;
  seal.blur();
  hideHint();
  startMusic();
  scene.burst();
  stage.classList.add("s-seal");
  if (!reduceMotion && "animate" in Element.prototype) {
    try { crackSeal(); } catch { /* the seal simply fades instead */ }
  }
  await wait(180);
  stage.classList.add("s-flap");
  await wait(620);
  stage.classList.add("s-behind");
  await wait(150);
  stage.classList.add("s-rise");
  await wait(1250);
  // The envelope falls away first, while the card is held up; only once the envelope's front
  // is clear of the card does the card come forward and settle on the table.
  stage.classList.add("s-out");
  await wait(430);
  stage.classList.add("s-front");
  await wait(380);
  front.classList.add("reveal");
  ready = true;
  $("prev").hidden = $("next").hidden = false;
  requestAnimationFrame(() => requestAnimationFrame(() => stage.classList.add("ready"))); // let the buttons fade in
  await wait(TEXT_AT * 1000);
  front.classList.add("text-in");
  if (side === 0 && target === null) setHint("Swipe the card to read your poem");
  await wait((SETTLED_AT - TEXT_AT) * 1000);
  front.classList.add("settled");
});
// iOS only shows :active (the press-in of the seal) when a touch listener exists.
document.addEventListener("touchstart", () => {}, { passive: true });
