"""Builds the watercolour Christmas card.

Step 1 (this script): writes build/card.html, one inline SVG per illustration layer, and
img/card/paper.webp, the deckle-edged paper.
Step 2: node tools/render_card.cjs, which rasterises each layer in Chromium, then calls
this script again with --crop to trim the layers and write card-layers.js.

Run from the repository root:
  python3 tools/make_card.py && node tools/render_card.cjs && python3 tools/make_card.py --crop
"""
import json
import math
import os
import random
import sys

import numpy as np
from PIL import Image, ImageFilter

W, H = 1000, 1350          # card units; layers are rendered 1:1 at this size
R = random.Random(2412)

PINE = ["#2c5a3c", "#386b47", "#47784f", "#2f5f55", "#5f8f62", "#244c35"]
PINE_LIGHT = ["#6d9a6a", "#5d8c62", "#7aa476"]
EUCA = ["#9dbcae", "#86a99a", "#b1cbbf", "#7a9e8e", "#a6c2b3"]
SNOW = "#a7b9c4"
GOLD = "#c9a04c"


def f(v):
    return f"{v:.1f}"


# ---------------------------------------------------------------- shared defs
def defs():
    return f"""<defs>
  <radialGradient id="berry" cx="36%" cy="32%" r="70%">
    <stop offset="0" stop-color="#ff7466"/><stop offset=".35" stop-color="#d92b2e"/><stop offset=".8" stop-color="#a5161d"/><stop offset="1" stop-color="#7d0f15"/>
  </radialGradient>
  <linearGradient id="holly1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3f7d4c"/><stop offset=".55" stop-color="#2b6140"/><stop offset="1" stop-color="#1d4630"/></linearGradient>
  <linearGradient id="holly2" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4c8a55"/><stop offset=".6" stop-color="#336b45"/><stop offset="1" stop-color="#22503a"/></linearGradient>
  <linearGradient id="holly3" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#2a5a3a"/><stop offset="1" stop-color="#5b9562"/></linearGradient>
  <linearGradient id="silver" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="#6f777d"/><stop offset=".3" stop-color="#e9ecee"/><stop offset=".55" stop-color="#b9c0c5"/><stop offset="1" stop-color="#5f676d"/>
  </linearGradient>
  <linearGradient id="redbell" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="#86191d"/><stop offset=".32" stop-color="#ec7068"/><stop offset=".6" stop-color="#c53a3c"/><stop offset="1" stop-color="#761418"/>
  </linearGradient>
  <linearGradient id="ink" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#2f6a45"/><stop offset=".5" stop-color="#23573a"/><stop offset="1" stop-color="#1d4a33"/>
  </linearGradient>
  <filter id="wc" x="-8%" y="-8%" width="116%" height="116%" color-interpolation-filters="sRGB">
    <feTurbulence type="fractalNoise" baseFrequency=".03" numOctaves="3" seed="4" result="warp"/>
    <feDisplacementMap in="SourceGraphic" in2="warp" scale="7" xChannelSelector="R" yChannelSelector="G" result="w"/>
    <feTurbulence type="fractalNoise" baseFrequency=".018" numOctaves="3" seed="11" result="blot"/>
    <feColorMatrix in="blot" type="matrix" values="0 0 0 0 .62  0 0 0 0 .62  0 0 0 0 .62  .9 .9 .9 0 -.55" result="blotA"/>
    <feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="2" result="grain"/>
    <feColorMatrix in="grain" type="matrix" values="0 0 0 0 .5  0 0 0 0 .5  0 0 0 0 .5  0 0 0 0 .18" result="grainA"/>
    <feMerge result="tex"><feMergeNode in="w"/><feMergeNode in="blotA"/><feMergeNode in="grainA"/></feMerge>
    <feBlend in="w" in2="tex" mode="multiply" result="painted"/>
    <feComposite in="painted" in2="w" operator="in" result="body"/>
    <feMorphology in="w" operator="erode" radius="1.6" result="inner"/>
    <feComposite in="w" in2="inner" operator="out" result="rim"/>
    <feColorMatrix in="rim" type="matrix" values=".55 0 0 0 0  0 .55 0 0 0  0 0 .55 0 0  0 0 0 .45 0" result="rimDark"/>
    <feMerge><feMergeNode in="body"/><feMergeNode in="rimDark"/></feMerge>
  </filter>
  <filter id="wcSoft" x="-8%" y="-8%" width="116%" height="116%" color-interpolation-filters="sRGB">
    <feTurbulence type="fractalNoise" baseFrequency=".04" numOctaves="2" seed="7" result="warp"/>
    <feDisplacementMap in="SourceGraphic" in2="warp" scale="3" xChannelSelector="R" yChannelSelector="G" result="w"/>
    <feMorphology in="w" operator="erode" radius="1.1" result="inner"/>
    <feComposite in="w" in2="inner" operator="out" result="rim"/>
    <feColorMatrix in="rim" type="matrix" values=".6 0 0 0 0  0 .6 0 0 0  0 0 .6 0 0  0 0 0 .35 0" result="rimDark"/>
    <feMerge><feMergeNode in="w"/><feMergeNode in="rimDark"/></feMerge>
  </filter>
  <filter id="wash" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="18"/></filter>
  <filter id="inkTex" x="-5%" y="-20%" width="110%" height="140%" color-interpolation-filters="sRGB">
    <feTurbulence type="fractalNoise" baseFrequency=".02" numOctaves="3" seed="21" result="n"/>
    <feDisplacementMap in="SourceGraphic" in2="n" scale="2.5" xChannelSelector="R" yChannelSelector="G" result="w"/>
    <feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="5" result="blot"/>
    <feColorMatrix in="blot" type="matrix" values="0 0 0 0 .55  0 0 0 0 .78  0 0 0 0 .6  .7 0 0 0 -.3" result="light"/>
    <feComposite in="light" in2="w" operator="in" result="lightIn"/>
    <feMerge><feMergeNode in="w"/><feMergeNode in="lightIn"/></feMerge>
  </filter>
</defs>"""


# ---------------------------------------------------------------- geometry helpers
def quad(p0, c, p1, t):
    x = (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * c[0] + t * t * p1[0]
    y = (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * c[1] + t * t * p1[1]
    dx = 2 * (1 - t) * (c[0] - p0[0]) + 2 * t * (p1[0] - c[0])
    dy = 2 * (1 - t) * (c[1] - p0[1]) + 2 * t * (p1[1] - c[1])
    return x, y, math.atan2(dy, dx)


def ctrl(p0, p1, bend):
    mx, my = (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2
    dx, dy = p1[0] - p0[0], p1[1] - p0[1]
    L = math.hypot(dx, dy) or 1
    return mx - dy / L * bend, my + dx / L * bend


# ---------------------------------------------------------------- elements
def sprig(p0, p1, bend=0.0, needle=34, step=4.2, width=3.4, light=False, tip=True):
    """A pine sprig: curving stem with needles swept forward on both sides."""
    c = ctrl(p0, p1, bend)
    L = math.hypot(p1[0] - p0[0], p1[1] - p0[1])
    n = max(6, int(L / step))
    out = []
    pal = PINE + (PINE_LIGHT if light else [])
    for i in range(1, n + 1):
        t = i / n
        x, y, a = quad(p0, c, p1, t)
        nl = needle * (1 - 0.5 * t ** 1.4) * R.uniform(.8, 1.12)
        for side in (-1, 1):
            na = a + side * math.radians(R.uniform(32, 52))
            ex, ey = x + math.cos(na) * nl, y + math.sin(na) * nl
            cx, cy = x + math.cos(na - side * .18) * nl * .55, y + math.sin(na - side * .18) * nl * .55
            col = R.choice(pal)
            out.append(f'<path d="M{f(x)} {f(y)}Q{f(cx)} {f(cy)} {f(ex)} {f(ey)}" stroke="{col}" stroke-width="{width * R.uniform(.8, 1.2):.2f}" opacity="{R.uniform(.75, .97):.2f}"/>')
    if tip:
        x, y, a = quad(p0, c, p1, 1)
        for k in range(5):
            na = a + math.radians(R.uniform(-22, 22))
            nl = needle * .42 * R.uniform(.8, 1.1)
            out.append(f'<path d="M{f(x)} {f(y)}L{f(x + math.cos(na) * nl)} {f(y + math.sin(na) * nl)}" stroke="{R.choice(pal)}" stroke-width="{width * .9:.2f}"/>')
    stem = f'<path d="M{f(p0[0])} {f(p0[1])}Q{f(c[0])} {f(c[1])} {f(p1[0])} {f(p1[1])}" stroke="#5b4a33" stroke-width="{width * .9:.2f}" fill="none" opacity=".8"/>'
    return stem + f'<g fill="none" stroke-linecap="round">{"".join(out)}</g>'


def fir(p0, p1, bend=0.0, needle=30, sides=4, light=True):
    """A bushier fir branch: a main sprig with a few side sprigs."""
    c = ctrl(p0, p1, bend)
    parts = []
    for k in range(sides):
        t = .18 + .62 * k / max(1, sides - 1)
        x, y, a = quad(p0, c, p1, t)
        side = 1 if k % 2 else -1
        sa = a + side * math.radians(R.uniform(30, 42))
        sl = math.hypot(p1[0] - p0[0], p1[1] - p0[1]) * (1 - t) * R.uniform(.55, .75)
        parts.append(sprig((x, y), (x + math.cos(sa) * sl, y + math.sin(sa) * sl), bend=side * sl * .1, needle=needle * .8, light=light))
    parts.append(sprig(p0, p1, bend, needle, light=light))
    return "".join(parts)


def holly(cx, cy, ang, length=110, width=42, grad="holly1"):
    """A spiky holly leaf, base at (cx, cy), pointing along ang (degrees)."""
    spikes = 4
    pts_top, pts_bot = [], []
    prof = lambda t: width * .5 * math.sin(math.pi * min(1, t * 1.05)) ** .75
    for i in range(1, spikes + 1):
        t = i / (spikes + .6)
        tv = (i - .5) / (spikes + .6)
        pts_top.append(((tv * length, -prof(tv) * .62), (t * length, -prof(t) - 6)))
        pts_bot.append(((tv * length, prof(tv) * .62), (t * length, prof(t) + 6)))
    d = "M0 0"
    for cpt, spk in pts_top:
        d += f" Q{f(cpt[0])} {f(cpt[1])} {f(spk[0])} {f(spk[1])}"
    d += f" L{f(length)} 0"
    bot = list(reversed(pts_bot))
    d += f" L{f(bot[0][1][0])} {f(bot[0][1][1])}"
    for j in range(len(bot)):
        cpt = bot[j][0]
        nxt = bot[j + 1][1] if j + 1 < len(bot) else (0, 0)
        d += f" Q{f(cpt[0])} {f(cpt[1])} {f(nxt[0])} {f(nxt[1])}"
    d += "Z"
    half = "M0 0"
    for cpt, spk in pts_top:
        half += f" Q{f(cpt[0])} {f(cpt[1])} {f(spk[0])} {f(spk[1])}"
    half += f" L{f(length)} 0Z"
    return (f'<g transform="translate({f(cx)} {f(cy)}) rotate({f(ang)})">'
            f'<path d="{d}" fill="url(#{grad})" opacity=".95"/>'
            f'<path d="{half}" fill="#163a26" opacity=".22"/>'
            f'<path d="M0 0 Q{f(length * .5)} {f(R.uniform(-3, 3))} {f(length * .96)} 0" stroke="#9cc48f" stroke-width="2.2" fill="none" opacity=".55"/>'
            f'</g>')


def berry(cx, cy, r):
    return (f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(r)}" fill="url(#berry)"/>'
            f'<ellipse cx="{f(cx - r * .36)}" cy="{f(cy - r * .38)}" rx="{f(r * .26)}" ry="{f(r * .18)}" fill="#fff" opacity=".75" transform="rotate(-35 {f(cx - r * .36)} {f(cy - r * .38)})"/>'
            f'<circle cx="{f(cx + r * .32)}" cy="{f(cy + r * .38)}" r="{f(r * .13)}" fill="#4a070b" opacity=".7"/>')


def berries(cx, cy, n=5, spread=24, r=12):
    pts = []
    for _ in range(n):
        for _try in range(40):
            a = R.uniform(0, 2 * math.pi)
            d = spread * math.sqrt(R.uniform(0, 1))
            x, y = cx + math.cos(a) * d, cy + math.sin(a) * d
            if all(math.hypot(x - px, y - py) > r * 1.45 for px, py, _ in pts):
                pts.append((x, y, r * R.uniform(.82, 1.12)))
                break
    stems = "".join(f'<path d="M{f(cx)} {f(cy - spread * .3)}L{f(x)} {f(y)}" stroke="#5d3b2a" stroke-width="1.6" opacity=".55"/>' for x, y, _ in pts)
    return stems + "".join(berry(x, y, rr) for x, y, rr in sorted(pts, key=lambda p: p[1]))


def pinecone(cx, cy, ang, length=70, width=40):
    scales = []
    rows = 7
    for i in range(rows):
        t = i / (rows - 1)
        y = -length * .5 + t * length
        wrow = width * .5 * math.sin(math.pi * (.15 + .8 * t)) ** .8
        cols = 3 if i % 2 == 0 else 2
        for j in range(cols):
            x = (j - (cols - 1) / 2) * wrow * .72
            sw, sh = wrow * .55, length / rows * 1.05
            col = R.choice(["#9a6238", "#a96d3f", "#8a5530", "#b47a48"])
            scales.append(f'<path d="M{f(x - sw / 2)} {f(y)} Q{f(x)} {f(y + sh * 1.25)} {f(x + sw / 2)} {f(y)} Q{f(x)} {f(y + sh * .35)} {f(x - sw / 2)} {f(y)}Z" fill="{col}" stroke="#5a3418" stroke-width="1.4"/>')
            scales.append(f'<path d="M{f(x - sw * .3)} {f(y + sh * .55)} Q{f(x)} {f(y + sh * .8)} {f(x + sw * .3)} {f(y + sh * .55)}" stroke="#d5a06a" stroke-width="1.3" fill="none" opacity=".7"/>')
    return (f'<g transform="translate({f(cx)} {f(cy)}) rotate({f(ang)})">'
            f'<ellipse cx="0" cy="0" rx="{f(width * .45)}" ry="{f(length * .52)}" fill="#5e3a20"/>'
            f'<path d="M0 {f(-length * .5)} L0 {f(-length * .5 - 14)}" stroke="#5b4a33" stroke-width="3"/>'
            + "".join(scales) + '</g>')


def eucalyptus(p0, p1, bend=0.0, n=9, r=20):
    c = ctrl(p0, p1, bend)
    parts = [f'<path d="M{f(p0[0])} {f(p0[1])}Q{f(c[0])} {f(c[1])} {f(p1[0])} {f(p1[1])}" stroke="#7d8f7c" stroke-width="2.6" fill="none"/>']
    for i in range(n):
        t = .08 + .9 * i / max(1, n - 1)
        x, y, a = quad(p0, c, p1, t)
        side = 1 if i % 2 else -1
        rr = r * (1 - .42 * t) * R.uniform(.88, 1.1)
        la = a + side * math.radians(R.uniform(55, 80))
        lx, ly = x + math.cos(la) * rr * 1.05, y + math.sin(la) * rr * 1.05
        col = R.choice(EUCA)
        parts.append(f'<path d="M{f(x)} {f(y)}L{f(lx)} {f(ly)}" stroke="#7d8f7c" stroke-width="1.6"/>')
        parts.append(f'<ellipse cx="{f(lx)}" cy="{f(ly)}" rx="{f(rr)}" ry="{f(rr * .86)}" fill="{col}" opacity=".9" transform="rotate({f(math.degrees(la))} {f(lx)} {f(ly)})"/>')
        parts.append(f'<path d="M{f(lx - math.cos(la) * rr * .7)} {f(ly - math.sin(la) * rr * .7)}L{f(lx + math.cos(la) * rr * .6)} {f(ly + math.sin(la) * rr * .6)}" stroke="#d7e6dc" stroke-width="1.3" opacity=".6"/>')
    x, y, a = quad(p0, c, p1, 1)
    parts.append(f'<ellipse cx="{f(x + math.cos(a) * r * .5)}" cy="{f(y + math.sin(a) * r * .5)}" rx="{f(r * .5)}" ry="{f(r * .42)}" fill="{EUCA[0]}" transform="rotate({f(math.degrees(a))} {f(x + math.cos(a) * r * .5)} {f(y + math.sin(a) * r * .5)})"/>')
    return "".join(parts)


def bow(cx, cy, s):
    return (f'<g transform="translate({f(cx)} {f(cy)}) scale({s})">'
            f'<path d="M-3 2 L-14 30 L-7 27 L-4 34 L0 4Z" fill="#a5222a"/>'
            f'<path d="M3 2 L13 31 L6 28 L3 35 L0 4Z" fill="#bb2f35"/>'
            f'<path d="M0 0 C-10 -14 -30 -16 -30 -4 C-30 8 -12 6 0 0Z" fill="#cf3b3f"/>'
            f'<path d="M0 0 C10 -14 30 -16 30 -4 C30 8 12 6 0 0Z" fill="#c13238"/>'
            f'<path d="M-4 -2 C-12 -9 -22 -9 -24 -4" stroke="#ee8078" stroke-width="2" fill="none" opacity=".7"/>'
            f'<ellipse cx="0" cy="0" rx="6" ry="5.5" fill="#a5222a"/></g>')


def bell(cx, top, s, kind="silver", string=60):
    g = "silver" if kind == "silver" else "redbell"
    rim = "#59626a" if kind == "silver" else "#6c1115"
    body = (f'M{f(-.17 * s)} {f(.06 * s)} Q{f(-.2 * s)} {f(-.1 * s)} 0 {f(-.11 * s)} Q{f(.2 * s)} {f(-.1 * s)} {f(.17 * s)} {f(.06 * s)} '
            f'L{f(.23 * s)} {f(.62 * s)} Q{f(.27 * s)} {f(.8 * s)} {f(.42 * s)} {f(.86 * s)} L{f(-.42 * s)} {f(.86 * s)} Q{f(-.27 * s)} {f(.8 * s)} {f(-.23 * s)} {f(.62 * s)}Z')
    return (f'<g transform="translate({f(cx)} {f(top)})">'
            f'<path d="M0 {f(-string)} L0 {f(-.1 * s)}" stroke="#9a8a74" stroke-width="2"/>'
            f'<circle cx="0" cy="{f(.95 * s)}" r="{f(.075 * s)}" fill="{rim}"/>'
            f'<path d="{body}" fill="url(#{g})"/>'
            f'<ellipse cx="0" cy="{f(.86 * s)}" rx="{f(.43 * s)}" ry="{f(.055 * s)}" fill="{rim}" opacity=".85"/>'
            f'<path d="M{f(-.12 * s)} {f(.1 * s)} Q{f(-.15 * s)} {f(.45 * s)} {f(-.26 * s)} {f(.78 * s)}" stroke="#fff" stroke-width="{f(.035 * s)}" fill="none" opacity=".55" stroke-linecap="round"/>'
            + bow(0, -.08 * s, s / 70) + '</g>')


def robin(cx, cy, s=1.0, flip=False, twig=True):
    sx = -s if flip else s
    t = ""
    if twig:
        t = f'<path d="M-70 44 Q0 36 80 46" stroke="#6b5036" stroke-width="5" fill="none" stroke-linecap="round"/>'
    return (f'<g transform="translate({f(cx)} {f(cy)}) scale({sx} {s})">' + t +
            '<path d="M8 28 L5 44 M18 28 L18 44" stroke="#5f4532" stroke-width="3" stroke-linecap="round"/>'
            '<path d="M-36 -6 L-78 -22 L-74 -6 L-36 9Z" fill="#6a5545"/>'
            '<ellipse cx="0" cy="2" rx="42" ry="29" fill="#8d7562"/>'
            '<path d="M-26 14 Q0 34 30 18 Q20 32 -6 32 Q-22 30 -26 14Z" fill="#f0e6d6"/>'
            '<path d="M14 -18 Q44 -10 40 10 Q34 26 12 24 Q24 4 14 -18Z" fill="#d6573d"/>'
            '<circle cx="32" cy="-20" r="19" fill="#8d7562"/>'
            '<path d="M30 -16 Q46 -22 50 -12 Q48 2 34 4 Q28 -4 30 -16Z" fill="#d6573d"/>'
            '<path d="M-2 -16 Q-30 -12 -42 6 Q-18 10 4 2Z" fill="#6a5545"/>'
            '<path d="M-10 -8 L-34 2 M-6 -3 L-28 7" stroke="#53412f" stroke-width="1.6"/>'
            '<circle cx="38" cy="-24" r="3.4" fill="#1c130e"/><circle cx="39.2" cy="-25.2" r="1" fill="#fff"/>'
            '<path d="M49 -23 L62 -19 L49 -15Z" fill="#3a2b20"/>'
            '</g>')


def snowflake(cx, cy, r, rot=0.0, col=SNOW, w=2.2):
    parts = []
    for k in range(6):
        a = math.radians(rot + k * 60)
        ex, ey = cx + math.cos(a) * r, cy + math.sin(a) * r
        parts.append(f'M{f(cx)} {f(cy)}L{f(ex)} {f(ey)}')
        bx, by = cx + math.cos(a) * r * .58, cy + math.sin(a) * r * .58
        for side in (-1, 1):
            ba = a + side * math.radians(45)
            parts.append(f'M{f(bx)} {f(by)}L{f(bx + math.cos(ba) * r * .32)} {f(by + math.sin(ba) * r * .32)}')
    return f'<path d="{" ".join(parts)}" stroke="{col}" stroke-width="{w}" stroke-linecap="round" fill="none" opacity=".85"/>'


def star4(cx, cy, r, col=GOLD, op=.9):
    k = r * .28
    return f'<path d="M{f(cx)} {f(cy - r)} Q{f(cx + k)} {f(cy - k)} {f(cx + r)} {f(cy)} Q{f(cx + k)} {f(cy + k)} {f(cx)} {f(cy + r)} Q{f(cx - k)} {f(cy + k)} {f(cx - r)} {f(cy)} Q{f(cx - k)} {f(cy - k)} {f(cx)} {f(cy - r)}Z" fill="{col}" opacity="{op}"/>'


def swirl(x, y, length, ang, curl=1, scale=1.0, w=3.0):
    """A calligraphic flourish: a gentle curve ending in a spiral."""
    pts = []
    a = math.radians(ang)
    px, py = x, y
    n = 60
    for i in range(n):
        t = i / n
        turn = curl * (0.02 + t ** 3 * .32)
        a += turn
        step = length / n * (1 - .7 * t)
        px += math.cos(a) * step
        py += math.sin(a) * step
        pts.append((px, py))
    d = f"M{f(x)} {f(y)} " + " ".join(f"L{f(a_)} {f(b_)}" for a_, b_ in pts)
    leaf = ""
    if length > 70:
        i = n // 3
        lx, ly = pts[i]
        la = math.atan2(pts[i + 1][1] - ly, pts[i + 1][0] - lx) - curl * 1.1
        ex, ey = lx + math.cos(la) * 16 * scale, ly + math.sin(la) * 16 * scale
        leaf = f'<path d="M{f(lx)} {f(ly)} Q{f((lx + ex) / 2 + 5)} {f((ly + ey) / 2 - 5)} {f(ex)} {f(ey)} Q{f((lx + ex) / 2 - 5)} {f((ly + ey) / 2 + 5)} {f(lx)} {f(ly)}Z" fill="{GOLD}" opacity=".85"/>'
    return f'<path d="{d}" stroke="{GOLD}" stroke-width="{w}" fill="none" stroke-linecap="round" opacity=".85"/>' + leaf


def dots(region, n, avoid=()):
    x0, y0, x1, y1 = region
    out = []
    for _ in range(n):
        for _try in range(30):
            x, y = R.uniform(x0, x1), R.uniform(y0, y1)
            if not any(ax0 < x < ax1 and ay0 < y < ay1 for ax0, ay0, ax1, ay1 in avoid):
                break
        if R.random() < .2:
            out.append(star4(x, y, R.uniform(6, 11)))
        else:
            out.append(f'<circle cx="{f(x)}" cy="{f(y)}" r="{f(R.uniform(1.6, 4.2))}" fill="{GOLD}" opacity="{R.uniform(.45, .9):.2f}"/>')
    return "".join(out)


def wash(blobs):
    """Soft, transparent watercolour washes painted under a cluster."""
    out = []
    for x, y, rx, ry, col in blobs:
        out.append(f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="{col}" opacity=".16"/>')
    return f'<g filter="url(#wash)">{"".join(out)}</g>'


# ---------------------------------------------------------------- layers
TITLE_BOX = (230, 200, 800, 700)
TEXT_BOX = (280, 760, 720, 1000)


def layer_tr():  # top-right corner branch with holly, cones, berries
    s = []
    s.append(eucalyptus((720, 60), (585, 82), bend=-12, n=6, r=17))
    s.append(fir((1010, 30), (640, 70), bend=18, needle=34, sides=4))
    s.append(fir((1005, 60), (900, 330), bend=-20, needle=30, sides=3))
    s.append(sprig((990, 140), (980, 470), bend=14, needle=26))
    s.append(sprig((880, 60), (800, 150), bend=6, needle=26))
    s.append(holly(900, 120, 200, 120, 46, "holly1"))
    s.append(holly(905, 125, 145, 110, 44, "holly2"))
    s.append(holly(915, 128, 250, 105, 40, "holly3"))
    s.append(holly(970, 330, 120, 92, 36, "holly1"))
    s.append(pinecone(865, 175, -25, 62, 38))
    s.append(pinecone(970, 230, 10, 70, 40))
    s.append(berries(880, 125, 7, 30, 13))
    s.append(berries(780, 190, 4, 18, 10))
    s.append(berries(960, 430, 5, 22, 10))
    return "".join(s)


def layer_bell_tr():
    return bell(820, 330, 92, "silver", string=150)


def layer_title_wreath():
    s = []
    s.append(fir((300, 360), (200, 230), bend=-14, needle=30, sides=3))
    s.append(fir((320, 350), (380, 220), bend=10, needle=28, sides=2))
    s.append(sprig((285, 365), (160, 300), bend=12, needle=24))
    s.append(holly(300, 330, 230, 95, 38, "holly2"))
    s.append(holly(302, 336, 300, 88, 34, "holly1"))
    s.append(berries(300, 330, 5, 22, 11))
    s.append(berries(415, 290, 3, 12, 9))
    s.append(eucalyptus((255, 520), (150, 470), bend=10, n=5, r=15))
    s.append(sprig((270, 525), (205, 600), bend=-6, needle=20))
    s.append(berries(265, 505, 3, 12, 9))
    # under "Christmas", right side
    s.append(sprig((660, 655), (800, 640), bend=-10, needle=22))
    s.append(sprig((650, 660), (560, 690), bend=6, needle=18))
    s.append(holly(690, 655, -15, 92, 36, "holly1"))
    s.append(holly(688, 660, 40, 80, 32, "holly3"))
    s.append(holly(684, 658, 160, 76, 30, "holly2"))
    s.append(berries(660, 655, 5, 18, 11))
    # small sprig at the end of "Merry"
    s.append(sprig((715, 300), (790, 250), bend=-8, needle=20))
    s.append(holly(712, 292, -70, 66, 26, "holly1"))
    s.append(holly(716, 296, 5, 60, 24, "holly3"))
    s.append(berries(708, 300, 3, 11, 9))
    # a second sprig behind the M
    s.append(fir((330, 340), (250, 170), bend=12, needle=26, sides=2))
    s.append(holly(280, 360, 160, 84, 34, "holly3"))
    s.append(berries(330, 360, 3, 12, 10))
    # right end of "Christmas"
    s.append(sprig((830, 560), (900, 470), bend=-10, needle=22))
    s.append(eucalyptus((835, 570), (900, 640), bend=8, n=4, r=13))
    return "".join(s)


def layer_swirls():
    s = []
    s.append(swirl(300, 440, 230, 185, curl=-1, w=2.6))
    s.append(swirl(190, 600, 200, 160, curl=1, w=2.4))
    s.append(swirl(740, 445, 240, -5, curl=1, w=2.6))
    s.append(swirl(830, 600, 180, 20, curl=-1, w=2.2))
    s.append(swirl(520, 660, 230, 178, curl=-1, w=2.4))
    s.append(swirl(560, 640, 200, 2, curl=1, w=2.2))
    s.append(swirl(470, 255, 210, -10, curl=-1, w=2.2))
    s.append(swirl(450, 250, 170, 190, curl=1, w=2))
    return "".join(s)


def layer_left():  # tall fir sprigs up the left side, holly, berries, pinecone
    s = []
    s.append(fir((60, 1180), (120, 760), bend=-24, needle=34, sides=5))
    s.append(fir((80, 1150), (250, 820), bend=20, needle=30, sides=4))
    s.append(sprig((30, 1050), (40, 720), bend=10, needle=26, light=True))
    s.append(sprig((90, 1000), (200, 900), bend=-8, needle=22))
    s.append(holly(110, 960, 240, 100, 40, "holly1"))
    s.append(holly(112, 962, 320, 92, 36, "holly2"))
    s.append(holly(108, 966, 170, 86, 34, "holly3"))
    s.append(berries(110, 945, 7, 28, 12))
    s.append(berries(180, 815, 3, 12, 9))
    s.append(pinecone(150, 1050, 20, 64, 38))
    return "".join(s)


def layer_robin_left():
    return robin(255, 1000, 1.0, flip=False)


def layer_bottom():  # garland across the bottom: holly, berries, eucalyptus, pine, cone
    s = []
    s.append(fir((150, 1330), (60, 1150), bend=12, needle=30, sides=3))
    s.append(fir((330, 1320), (610, 1250), bend=-20, needle=32, sides=4))
    s.append(fir((560, 1330), (900, 1215), bend=-26, needle=32, sides=4))
    s.append(sprig((400, 1300), (300, 1180), bend=10, needle=24))
    s.append(eucalyptus((520, 1320), (520, 1150), bend=-30, n=7, r=19))
    s.append(eucalyptus((600, 1330), (700, 1185), bend=20, n=6, r=17))
    s.append(holly(300, 1240, 200, 118, 46, "holly1"))
    s.append(holly(300, 1245, 265, 110, 44, "holly2"))
    s.append(holly(305, 1240, 330, 112, 44, "holly3"))
    s.append(holly(300, 1250, 120, 96, 38, "holly1"))
    s.append(holly(730, 1210, 250, 90, 36, "holly2"))
    s.append(holly(735, 1212, 320, 84, 34, "holly1"))
    s.append(berries(300, 1235, 11, 44, 13))
    s.append(berries(730, 1200, 6, 26, 11))
    s.append(berries(440, 1215, 4, 16, 10))
    s.append(pinecone(810, 1265, 60, 66, 40))
    return "".join(s)


def layer_robin_bottom():
    return robin(470, 1112, .95, flip=False)


def layer_right():  # eucalyptus up the right side, holly and berries
    s = []
    s.append(eucalyptus((960, 1150), (900, 760), bend=-24, n=10, r=20))
    s.append(eucalyptus((990, 1020), (980, 640), bend=18, n=8, r=17))
    s.append(fir((1000, 1300), (840, 1030), bend=16, needle=30, sides=3))
    s.append(holly(920, 1110, 200, 92, 36, "holly1"))
    s.append(holly(922, 1112, 280, 84, 34, "holly2"))
    s.append(berries(915, 1100, 6, 24, 11))
    s.append(berries(950, 880, 4, 16, 10))
    s.append(berries(930, 760, 3, 12, 9))
    return "".join(s)


def layer_bell_right():
    return bell(860, 860, 70, "red", string=110)


def layer_dust():
    avoid = [TITLE_BOX, TEXT_BOX]
    s = [dots((150, 150, 860, 1120), 70, avoid)]
    flakes = [(340, 150, 18), (470, 120, 14), (250, 640, 16), (850, 560, 20), (700, 760, 16), (240, 780, 18),
              (820, 980, 15), (360, 1060, 14), (640, 1080, 18), (180, 180, 14), (590, 150, 16), (870, 690, 12),
              (440, 720, 12), (760, 120, 12), (130, 640, 12)]
    for x, y, r in flakes:
        s.append(snowflake(x, y, r, R.uniform(0, 30)))
    return "".join(s)


def title(word, y, size):
    return (f'<text x="500" y="{y}" text-anchor="middle" font-family="Playball" font-size="{size}" '
            f'fill="url(#ink)" filter="url(#inkTex)">{word}</text>')


def layer_back_top():
    s = []
    s.append(sprig((500, 120), (330, 80), bend=-10, needle=24))
    s.append(sprig((500, 120), (670, 80), bend=10, needle=24))
    s.append(eucalyptus((480, 125), (380, 150), bend=8, n=4, r=13))
    s.append(eucalyptus((520, 125), (620, 150), bend=-8, n=4, r=13))
    s.append(holly(500, 120, 200, 78, 30, "holly1"))
    s.append(holly(500, 120, 340, 78, 30, "holly2"))
    s.append(berries(500, 112, 5, 16, 10))
    return "".join(s)


def layer_back_bottom():
    s = []
    s.append(fir((60, 1330), (330, 1270), bend=-14, needle=26, sides=3))
    s.append(fir((940, 1330), (670, 1270), bend=14, needle=26, sides=3))
    s.append(eucalyptus((420, 1320), (300, 1245), bend=12, n=5, r=14))
    s.append(eucalyptus((580, 1320), (700, 1245), bend=-12, n=5, r=14))
    s.append(holly(500, 1280, 200, 80, 32, "holly1"))
    s.append(holly(500, 1280, 340, 80, 32, "holly3"))
    s.append(holly(500, 1285, 270, 70, 28, "holly2"))
    s.append(berries(500, 1278, 6, 20, 10))
    s.append(pinecone(390, 1300, 70, 50, 30))
    s.append(pinecone(615, 1300, -70, 50, 30))
    for x, y, r in [(150, 1160, 12), (850, 1150, 13), (120, 200, 12), (880, 210, 11)]:
        s.append(snowflake(x, y, r, 10))
    s.append(dots((80, 1120, 920, 1320), 18))
    return "".join(s)


LAYERS = [
    # id, svg, filter
    ("tr", layer_tr, "wc"),
    ("bell1", layer_bell_tr, "wcSoft"),
    ("left", layer_left, "wc"),
    ("robin1", layer_robin_left, "wcSoft"),
    ("bottom", layer_bottom, "wc"),
    ("robin2", layer_robin_bottom, "wcSoft"),
    ("right", layer_right, "wc"),
    ("bell2", layer_bell_right, "wcSoft"),
    ("wreath", layer_title_wreath, "wc"),
    ("swirls", layer_swirls, "wcSoft"),
    ("merry", lambda: title("Merry", 415, 178), None),
    ("christmas", lambda: title("Christmas", 585, 172), None),
    ("dust", layer_dust, None),
    ("backtop", layer_back_top, "wc"),
    ("backbottom", layer_back_bottom, "wc"),
]


def build_html():
    fonts = "fonts/playball-latin-400-normal.woff2"
    body = []
    for lid, fn, flt in LAYERS:
        inner = fn()
        g = f'<g filter="url(#{flt})">{inner}</g>' if flt else inner
        body.append(f'<svg id="L-{lid}" class="layer" viewBox="0 0 {W} {H}" width="{W}" height="{H}" xmlns="http://www.w3.org/2000/svg">{g}</svg>')
    return f"""<!DOCTYPE html><html><head><meta charset="utf-8"><style>
@font-face{{font-family:Playball;src:url(../{fonts})}}
html,body{{margin:0;background:transparent}}
.layer{{position:absolute;left:0;top:0;display:none}}
.layer.on{{display:block}}
body.all .layer{{display:block}}
body.all{{background:url(../img/card/paper.webp) -40px -40px / 1080px 1430px}}
</style></head><body>
<svg width="0" height="0" style="position:absolute">{defs()}</svg>
{"".join(body)}
<script>window.LAYERS={json.dumps([l[0] for l in LAYERS])}</script>
</body></html>"""


# ---------------------------------------------------------------- paper
def paper():
    """Cold-press watercolour paper with a torn (deckle) edge and a soft shadow."""
    M = 40
    PW, PH = W + 2 * M, H + 2 * M
    rng = np.random.default_rng(7)

    def edge_noise(n, amp):
        out = np.zeros(n)
        for freq, a in ((n / 90, 1), (n / 30, .55), (n / 9, .35), (n / 3, .2)):
            k = int(freq) + 2
            pts = rng.uniform(-1, 1, k)
            out += np.interp(np.linspace(0, k - 1, n), np.arange(k), pts) * a
        return out / 2.1 * amp

    yy, xx = np.mgrid[0:PH, 0:PW].astype(np.float32)
    left = M + 4 + edge_noise(PH, 6)
    right = PW - M - 4 - edge_noise(PH, 6)
    top = M + 4 + edge_noise(PW, 6)
    bottom = PH - M - 4 - edge_noise(PW, 6)
    d = np.minimum.reduce([xx - left[:, None], right[:, None] - xx, yy - top[None, :], bottom[None, :] - yy])
    alpha = np.clip(d / 2.2 + .5, 0, 1)
    # fibres along the torn edge
    fib = rng.uniform(0, 1, (PH, PW)) * (np.abs(d) < 3)
    alpha = np.clip(alpha + (fib > .7) * .5 * (d > -3), 0, 1)

    # surface: nearly flat bright cotton paper, faint mottling and a few fibres; no relief
    def noise(scale, seed):
        r = np.random.default_rng(seed)
        small = r.uniform(0, 1, (PH // scale + 2, PW // scale + 2)).astype(np.float32)
        img = Image.fromarray((small * 255).astype(np.uint8)).resize((PW, PH), Image.BICUBIC)
        return np.asarray(img, np.float32) / 255

    mottle = noise(160, 4) * .6 + noise(50, 5) * .4
    tooth = noise(2, 6)
    base = np.array([252, 250, 245], np.float32)
    col = base[None, None, :] * (1 - .018 * mottle - .012 * tooth)[..., None]
    fibres = Image.new("L", (PW, PH), 0)
    from PIL import ImageDraw
    dr = ImageDraw.Draw(fibres)
    fr = random.Random(3)
    for _ in range(260):
        x, y = fr.uniform(0, PW), fr.uniform(0, PH)
        a = fr.uniform(0, math.pi)
        L = fr.uniform(6, 22)
        dr.line([(x, y), (x + math.cos(a) * L, y + math.sin(a) * L)], fill=fr.randint(25, 55), width=1)
    fib_arr = np.asarray(fibres.filter(ImageFilter.GaussianBlur(.6)), np.float32) / 255
    col *= (1 - .25 * fib_arr)[..., None]
    # torn edge: a slightly brighter, raised rim with a faint grey line where it lifts
    rim = np.clip(1 - np.abs(d - 4) / 4, 0, 1)
    col = col * (1 - .05 * np.clip(1 - d / 2.5, 0, 1))[..., None] + 4 * rim[..., None]
    col = np.clip(col, 0, 255)

    # drop shadow behind the paper
    sh = Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(14))
    sh = np.asarray(sh, np.float32) / 255
    sh = np.roll(sh, (10, 3), (0, 1)) * .55
    out_a = alpha + sh * (1 - alpha)
    rgb = (col * alpha[..., None] + np.array([20, 12, 6], np.float32) * (sh * (1 - alpha))[..., None]) / np.maximum(out_a, 1e-4)[..., None]
    img = np.dstack([np.clip(rgb, 0, 255), out_a * 255]).astype(np.uint8)
    os.makedirs("img/card", exist_ok=True)
    Image.fromarray(img, "RGBA").save("img/card/paper.webp", quality=82, method=6)


def crop():
    meta = []
    for lid, _, _ in LAYERS:
        src = f"build/layers/{lid}.png"
        im = Image.open(src).convert("RGBA")
        a = np.asarray(im)[..., 3]
        ys, xs = np.nonzero(a > 2)
        pad = 6
        x0, x1 = max(0, xs.min() - pad), min(W, xs.max() + pad + 1)
        y0, y1 = max(0, ys.min() - pad), min(H, ys.max() + pad + 1)
        im.crop((x0, y0, x1, y1)).save(f"img/card/{lid}.webp", quality=86, method=6)
        meta.append({"id": lid, "x": round(x0 / W * 100, 3), "y": round(y0 / H * 100, 3),
                     "w": round((x1 - x0) / W * 100, 3), "h": round((y1 - y0) / H * 100, 3)})
    with open("card-layers.js", "w") as fh:
        fh.write("// Generated by tools/make_card.py: where each illustration layer sits on the card, in % of the card.\n")
        fh.write("export const LAYERS = " + json.dumps(meta, indent=1) + ";\n")


if __name__ == "__main__":
    if "--crop" in sys.argv:
        crop()
    else:
        os.makedirs("build", exist_ok=True)
        paper()
        with open("build/card.html", "w") as fh:
            fh.write(build_html())
