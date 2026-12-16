"""Generates the wooden table texture, img/wood.jpg.

Run from the repository root:  python3 tools/make_wood.py
"""
import numpy as np
from PIL import Image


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
    wood()
