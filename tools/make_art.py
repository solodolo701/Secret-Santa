"""Generates the card illustrations (img/cover.svg, img/corner.svg) and the wood texture.

Run from the repository root:  python3 tools/make_art.py
"""
import math
import random

import numpy as np
from PIL import Image

R = random.Random(1225)
GREEN = "#4b8a67"
CORAL = "#d45d4c"
PINE = ["#24563c", "#2f6b4b", "#3d835c", "#5d9e73"]


def defs():
    def glitter(pid, base, specks):
        dots = "".join(
            f'<circle cx="{R.uniform(0, 8):.1f}" cy="{R.uniform(0, 8):.1f}" r="{R.uniform(.35, .9):.2f}" fill="{R.choice(specks)}"/>'
            for _ in range(18)
        )
        return f'<pattern id="{pid}" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="{base}"/>{dots}</pattern>'

    return f"""<defs>
  {glitter("gRed", "#b8343a", ["#e2665f", "#8e1f27", "#f08a7c", "#ffd0c4", "#a3242d"])}
  {glitter("gSilver", "#cfc8bc", ["#ffffff", "#a9a196", "#ece7dd", "#8f877c", "#f6f2ea"])}
  {glitter("gCoral", "#cf6e60", ["#f2a091", "#a84a40", "#ffd9cf", "#e88a7a", "#9c3f36"])}
  {glitter("gGold", "#c9a25c", ["#f3dfa2", "#9a7535", "#fff3cf", "#b88d45"])}
  <radialGradient id="shade" cx="35%" cy="30%" r="75%">
    <stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".35" stop-color="#fff" stop-opacity=".05"/>
    <stop offset=".8" stop-color="#000" stop-opacity=".12"/><stop offset="1" stop-color="#000" stop-opacity=".35"/>
  </radialGradient>
  <filter id="soft" x="-10%" y="-10%" width="120%" height="120%"><feDropShadow dx=".6" dy="1" stdDeviation=".7" flood-color="#2a2010" flood-opacity=".28"/></filter>
</defs>"""


def branch(x, y, ang, length, scale=1.0):
    """A pine branch: a gently curving stem with needles on both sides."""
    out, stem = [], []
    steps = int(length / 2.2)
    a = math.radians(ang)
    bend = R.uniform(-.004, .004)
    px, py = x, y
    for i in range(steps):
        t = i / steps
        a += bend
        px += math.cos(a) * 2.2
        py += math.sin(a) * 2.2
        stem.append((px, py))
        nl = (9 - 5 * t) * scale * R.uniform(.85, 1.1)
        for side in (-1, 1):
            na = a + side * math.radians(R.uniform(38, 55))
            ex, ey = px + math.cos(na) * nl, py + math.sin(na) * nl
            out.append(f'<path d="M{px:.1f} {py:.1f}L{ex:.1f} {ey:.1f}" stroke="{R.choice(PINE)}"/>')
    d = "M" + " L".join(f"{sx:.1f} {sy:.1f}" for sx, sy in [(x, y)] + stem)
    return f'<path d="{d}" stroke="#4a3a28" stroke-width="1.2" fill="none"/><g stroke-width="1.3" stroke-linecap="round">{"".join(out)}</g>'


def bauble(x, y, r, fill):
    return (f'<g filter="url(#soft)"><circle cx="{x}" cy="{y}" r="{r}" fill="url(#{fill})"/>'
            f'<circle cx="{x}" cy="{y}" r="{r}" fill="url(#shade)"/></g>')


def berries(x, y, n=6, spread=7):
    s = []
    for _ in range(n):
        bx, by, br = x + R.uniform(-spread, spread), y + R.uniform(-spread, spread), R.uniform(2.6, 3.6)
        s.append(f'<circle cx="{bx:.1f}" cy="{by:.1f}" r="{br:.1f}" fill="#c4243a"/>'
                 f'<circle cx="{bx - br * .35:.1f}" cy="{by - br * .35:.1f}" r="{br * .32:.1f}" fill="#ff9aa5" opacity=".8"/>')
    return f'<g filter="url(#soft)">{"".join(s)}</g>'


def pinecone(x, y, ang, size=1.0):
    rows = []
    for i in range(6):
        t = i / 5
        w = (7 - 3.5 * abs(t - .45) * 2) * size
        cy = -10 * size + i * 4.2 * size
        rows.append(f'<path d="M{-w:.1f} {cy:.1f} Q0 {cy + 5 * size:.1f} {w:.1f} {cy:.1f}" stroke="#4e2e1b" stroke-width=".9" fill="{["#8a5534", "#9d6640"][i % 2]}"/>')
    return f'<g transform="translate({x} {y}) rotate({ang})" filter="url(#soft)"><ellipse rx="{7.5 * size:.1f}" ry="{13 * size:.1f}" fill="#6b4126"/>{"".join(rows)}</g>'


def frosting(x, y, n=10, spread=30):
    return "".join(f'<circle cx="{x + R.uniform(-spread, spread):.1f}" cy="{y + R.uniform(-spread, spread):.1f}" r="{R.uniform(1.2, 2.4):.1f}" fill="#f4efe4"/>' for _ in range(n))


def corner_cluster():
    """Pine, berries, cones and baubles tucked into the top-left corner."""
    g = []
    for ang, ln, sc in [(2, 150, 1.15), (12, 128, 1.1), (24, 100, 1.05), (36, 86, 1.0), (48, 90, 1.0), (60, 96, 1.0),
                        (72, 112, 1.05), (86, 150, 1.15), (30, 64, .95), (54, 66, .95), (78, 70, .95), (8, 70, .95)]:
        g.append(branch(4 + R.uniform(-3, 3), 4 + R.uniform(-3, 3), ang, ln, sc))
    g.append(pinecone(46, 30, -30, 1.0))
    g.append(pinecone(28, 70, 20, .85))
    g.append(bauble(92, 26, 13, "gSilver"))
    g.append(bauble(60, 54, 12, "gRed"))
    g.append(bauble(22, 104, 10, "gSilver"))
    g.append(bauble(126, 18, 8, "gRed"))
    g.append(berries(78, 44, 7))
    g.append(berries(40, 86, 6))
    g.append(berries(112, 34, 5, 5))
    g.append(frosting(60, 40, 12, 40))
    return "".join(g)


def hanging(x, top, length, r, fill):
    cy = top + length + r
    return (f'<path d="M{x} {top} V{top + length}" stroke="#9a8f80" stroke-width=".6"/>'
            f'<rect x="{x - 2.4}" y="{top + length - 1.5}" width="4.8" height="3.6" rx=".8" fill="#b7ad9f"/>'
            + bauble(x, cy + 1.5, r, fill))


def sparkle(x, y, s, color):
    return f'<path transform="translate({x} {y}) scale({s})" d="M0 -6 C.6 -1.6 1.6 -.6 6 0 C1.6 .6 .6 1.6 0 6 C-.6 1.6 -1.6 .6 -6 0 C-1.6 -.6 -.6 -1.6 0 -6Z" fill="{color}"/>'


def star5(x, y, r, color, rot=0):
    pts = []
    for i in range(10):
        rr = r if i % 2 == 0 else r * .45
        a = math.radians(rot - 90 + i * 36)
        pts.append(f"{x + math.cos(a) * rr:.1f},{y + math.sin(a) * rr:.1f}")
    return f'<polygon points="{" ".join(pts)}" fill="{color}" stroke-linejoin="round"/>'


def lantern(x, y, r):
    """A five-point star lantern with tassels, hung from a string."""
    outer, inner = [], []
    for i in range(5):
        a = math.radians(-90 + i * 72)
        outer.append((x + math.cos(a) * r, y + math.sin(a) * r))
        a2 = math.radians(-90 + 36 + i * 72)
        inner.append((x + math.cos(a2) * r * .42, y + math.sin(a2) * r * .42))
    pts = [p for pair in zip(outer, inner) for p in pair]
    poly = " ".join(f"{px:.1f},{py:.1f}" for px, py in pts)
    tris = "".join(
        f'<polygon points="{x:.1f},{y:.1f} {outer[i][0]:.1f},{outer[i][1]:.1f} {inner[i][0]:.1f},{inner[i][1]:.1f}" fill="{["#7fb08f", "#e48c7c"][i % 2]}"/>'
        f'<polygon points="{x:.1f},{y:.1f} {inner[i][0]:.1f},{inner[i][1]:.1f} {outer[(i + 1) % 5][0]:.1f},{outer[(i + 1) % 5][1]:.1f}" fill="{["#e48c7c", "#7fb08f"][i % 2]}"/>'
        for i in range(5))
    tassels = "".join(
        f'<path d="M{tx} {y + r * .55} l-3 16 h6z" fill="#3f7d5a"/><circle cx="{tx}" cy="{y + r * .55}" r="2" fill="#c84a3c"/>'
        for tx in (x - r * .45, x + r * .45))
    return (f'<path d="M{x} 16 V{y - r}" stroke="#9a8f80" stroke-width=".6"/>'
            f'<g filter="url(#soft)">{tassels}<polygon points="{poly}" fill="{CORAL}" stroke="#a8392d" stroke-width="1.2"/>{tris}'
            f'<polygon points="{poly}" fill="none" stroke="#7a2a22" stroke-width="1.6" stroke-linejoin="round"/></g>')


def tree(x, base, h, w, color):
    tiers = []
    for i in range(3):
        top = base - h + i * h * .28
        bot = base - h * (.42 - i * .21) if i < 2 else base
        ww = w * (.55 + i * .22)
        tiers.append(f'<path d="M{x} {top:.1f} L{x + ww / 2:.1f} {bot:.1f} H{x - ww / 2:.1f}Z"/>')
    return f'<g fill="{color}">{"".join(tiers)}</g>'


def cover_svg():
    body = [defs(),
            f'<rect x="7" y="7" width="286" height="406" fill="none" stroke="{GREEN}" stroke-width="14"/>',
            '<rect x="16.5" y="16.5" width="267" height="387" fill="none" stroke="#f6efdf" stroke-width="1.2" opacity=".9"/>',
            f'<rect x="20.5" y="20.5" width="259" height="379" fill="none" stroke="{GREEN}" stroke-width=".8" opacity=".55"/>',
            # pale trees at the bottom
            tree(150, 402, 96, 60, "#cfe0c8"), tree(118, 402, 70, 46, "#bcd5b6"), tree(186, 402, 78, 50, "#c5dabf"),
            tree(92, 402, 50, 34, "#d7e6d1"), tree(212, 402, 54, 36, "#d2e2cc"),
            # hanging ornaments down the left side
            hanging(48, 21, 118, 7, "gCoral"), hanging(34, 21, 196, 6.5, "gSilver"), hanging(58, 21, 236, 8, "gCoral"),
            hanging(40, 21, 292, 7, "gSilver"),
            hanging(244, 21, 116, 8, "gCoral"), hanging(262, 21, 140, 7.5, "gSilver"),
            lantern(214, 62, 22),
            f'<g transform="scale(1.12)">{corner_cluster()}</g>',
            f'<g transform="rotate(180 150 210) scale(1.12)">{corner_cluster()}</g>',
            # stars and sparkles
            star5(98, 346, 11, CORAL, 8), star5(212, 296, 8, CORAL, -10), star5(230, 280, 4.5, "#e48c7c"),
            star5(66, 196, 5, CORAL, 12), star5(44, 330, 4, GREEN, 0),
            sparkle(92, 150, 1.2, CORAL), sparkle(104, 164, .7, GREEN), sparkle(80, 168, .55, CORAL),
            sparkle(232, 232, 1.0, GREEN), sparkle(244, 218, .7, CORAL), sparkle(150, 120, .6, "#e48c7c"),
            sparkle(206, 128, .8, CORAL), sparkle(188, 112, .5, GREEN)]
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 420">{"".join(body)}</svg>'


def inside_svg():
    body = [defs(),
            f'<rect x="7" y="7" width="286" height="406" fill="none" stroke="{GREEN}" stroke-width="14"/>',
            '<rect x="16.5" y="16.5" width="267" height="387" fill="none" stroke="#f6efdf" stroke-width="1.2" opacity=".9"/>',
            f'<rect x="20.5" y="20.5" width="259" height="379" fill="none" stroke="{GREEN}" stroke-width=".8" opacity=".55"/>',
            f'<g transform="translate(6 6) scale(.62)">{corner_cluster()}</g>',
            f'<g transform="rotate(180 150 210) translate(6 6) scale(.62)">{corner_cluster()}</g>',
            hanging(250, 20, 40, 6, "gCoral"), hanging(266, 20, 58, 5, "gSilver"),
            sparkle(240, 92, .7, CORAL), sparkle(60, 330, .7, GREEN), star5(56, 360, 6, CORAL, 10)]
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 420">{"".join(body)}</svg>'


def wreath(cx, cy, rad):
    g = []
    n = 34
    for i in range(n):
        a = i / n * 360
        x = cx + math.cos(math.radians(a)) * rad
        y = cy + math.sin(math.radians(a)) * rad
        g.append(branch(x, y, a + 95 + R.uniform(-12, 12), 40, .95))
        g.append(branch(cx + math.cos(math.radians(a + 6)) * rad * .9, cy + math.sin(math.radians(a + 6)) * rad * .9, a + 80, 30, .8))
    for i in range(9):
        a = math.radians(i / 9 * 360 + 20)
        g.append(berries(cx + math.cos(a) * rad * 1.02, cy + math.sin(a) * rad * 1.02, 4, 4))
    for i, fill in enumerate(["gSilver", "gRed", "gGold", "gCoral"] * 2):
        a = math.radians(i / 8 * 360 + 45)
        g.append(bauble(cx + math.cos(a) * rad * .98, cy + math.sin(a) * rad * .98, 6 + (i % 2) * 2, fill))
    g.append(pinecone(cx - rad * .72, cy - rad * .7, -40, .6))
    g.append(pinecone(cx + rad * .75, cy - rad * .66, 40, .6))
    # bow at the bottom
    by = cy + rad
    g.append(f'<g filter="url(#soft)" transform="translate({cx} {by})">'
             f'<path d="M0 0 C-16 -20 -38 -8 -30 6 C-24 16 -8 8 0 0Z" fill="{CORAL}" stroke="#a8392d" stroke-width="1"/>'
             f'<path d="M0 0 C16 -20 38 -8 30 6 C24 16 8 8 0 0Z" fill="{CORAL}" stroke="#a8392d" stroke-width="1"/>'
             f'<path d="M-3 3 L-14 38 L-7 33 L-3 40 L2 5Z M3 3 L14 38 L7 33 L3 40 L-2 5Z" fill="#c44c3d"/>'
             f'<circle r="6" fill="#c44c3d"/></g>')
    return "".join(g)


def cover_inner_svg():
    body = [defs(),
            f'<rect x="7" y="7" width="286" height="406" fill="none" stroke="{GREEN}" stroke-width="14"/>',
            '<rect x="16.5" y="16.5" width="267" height="387" fill="none" stroke="#f6efdf" stroke-width="1.2" opacity=".9"/>',
            f'<rect x="20.5" y="20.5" width="259" height="379" fill="none" stroke="{GREEN}" stroke-width=".8" opacity=".55"/>',
            wreath(150, 168, 62),
            sparkle(70, 90, .9, CORAL), sparkle(232, 96, .7, GREEN), sparkle(80, 268, .6, GREEN), sparkle(226, 262, .9, CORAL),
            star5(60, 368, 7, CORAL, 10), star5(242, 372, 5, "#e48c7c", -8)]
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 420">{"".join(body)}</svg>'


def wood():
    rng = np.random.default_rng(3)
    W, H = 1024, 512
    y = np.arange(H)[:, None]
    x = np.arange(W)[None, :]
    warp = sum(rng.uniform(2, 6) * np.sin(x / rng.uniform(60, 220) + rng.uniform(0, 6)) for _ in range(3))
    grain = np.sin((y + warp) / rng.uniform(1.6, 2.4)) * .5 + np.sin((y + warp * 1.7) / 7.3) * .35
    fine = rng.standard_normal((H, W)) * .25
    fine = (fine + np.roll(fine, 1, 1) + np.roll(fine, 2, 1) + np.roll(fine, 3, 1)) / 4
    plank = (y // 128) % 2
    seam = (np.abs((y % 128) - 0) < 2).astype(float)
    tone = .78 + .08 * grain + .1 * fine - .05 * plank - .35 * seam
    base = np.array([150, 96, 58], float)
    img = np.clip(base[None, None, :] * tone[..., None] * np.array([1.0, .97, .93]), 0, 255).astype(np.uint8)
    Image.fromarray(img).save("img/wood.jpg", quality=86, optimize=True)


if __name__ == "__main__":
    open("img/cover.svg", "w").write(cover_svg())
    open("img/inside.svg", "w").write(inside_svg())
    open("img/cover-inner.svg", "w").write(cover_inner_svg())
    wood()
    print("done")
