"""Printable folded gift card for the outside of the package (A4, single-sided, French fold).

Run from the repository root:  python3 tools/make_fold_card.py
Writes print/fold-card-a4.png and print/fold-card-a4.pdf (300 dpi).

Folding (printed side facing you):
  1. Fold the top half backwards along the horizontal dashed line.
  2. Fold the left half over onto the right along the vertical dashed line.
The "Danny," panel is then the front cover; opening it shows the QR code on the right.
"""
import qrcode
from PIL import Image, ImageDraw, ImageFont

URL = "https://solodolo701.github.io/Secret-Santa/"
DPI = 300
W, H = 2480, 3508            # A4 at 300 dpi
PW, PH = W // 2, H // 2      # each panel is A6

CREAM = (254, 249, 239)
RED = (200, 52, 60)
GOLD = (218, 168, 64)
GREEN = (19, 77, 47)
BROWN = (110, 80, 36)

SERIF = "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf"
SERIF_B = "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf"


def font(path, size):
    return ImageFont.truetype(path, size)


def panel():
    im = Image.new("RGB", (PW, PH), CREAM)
    d = ImageDraw.Draw(im)
    d.rectangle([70, 70, PW - 71, PH - 71], outline=RED, width=20)
    d.rectangle([106, 106, PW - 107, PH - 107], outline=GOLD, width=6)
    return im, d


def centred(d, y, text, f, fill):
    w = d.textlength(text, font=f)
    d.text(((PW - w) / 2, y), text, font=f, fill=fill)


def divider(d, y, width=260):
    cx = PW / 2
    d.line([cx - width, y, cx - 26, y], fill=GOLD, width=4)
    d.line([cx + 26, y, cx + width, y], fill=GOLD, width=4)
    d.polygon([(cx, y - 15), (cx + 15, y), (cx, y + 15), (cx - 15, y)], fill=GOLD)


def front():
    im, d = panel()
    centred(d, 640, "Danny,", font(SERIF_B, 190), RED)
    divider(d, 930)
    centred(d, 1010, "open me", font(SERIF, 72), GREEN)
    return im


def inside_left():
    im, d = panel()
    centred(d, 560, "Merry", font(SERIF_B, 120), RED)
    centred(d, 700, "Christmas!", font(SERIF_B, 120), RED)
    divider(d, 920)
    f = font(SERIF, 64)
    centred(d, 1000, "a special delivery", f, BROWN)
    centred(d, 1090, "from your Secret Santa", f, BROWN)
    centred(d, 1290, "scan the code  \u2192", font(SERIF, 60), GREEN)
    return im


def inside_right():
    im, d = panel()
    q = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, border=0, box_size=1)
    q.add_data(URL)
    q.make(fit=True)
    code = q.make_image(fill_color=GREEN, back_color=CREAM).convert("RGB")
    size = 860
    code = code.resize((size, size), Image.NEAREST)
    im.paste(code, ((PW - size) // 2, 330))
    f = font(SERIF, 62)
    centred(d, 1300, "scan me with your", f, GREEN)
    centred(d, 1390, "phone camera", f, GREEN)
    return im


def back():
    im, d = panel()
    divider(d, 1380, 200)
    centred(d, 1440, "Secret Santa \u00b7 Christmas 2026", font(SERIF, 48), BROWN)
    return im


def sheet():
    a4 = Image.new("RGB", (W, H), CREAM)
    # Top row is printed upside down: after folding the top half back it reads the right way up.
    a4.paste(front().rotate(180), (0, 0))
    a4.paste(back().rotate(180), (PW, 0))
    a4.paste(inside_left(), (0, PH))
    a4.paste(inside_right(), (PW, PH))
    d = ImageDraw.Draw(a4)
    grey = (190, 180, 165)
    for x in range(0, W, 40):
        d.line([x, PH, x + 20, PH], fill=grey, width=3)
    for y in range(0, H, 40):
        d.line([PW, y, PW, y + 20], fill=grey, width=3)
    return a4


if __name__ == "__main__":
    img = sheet()
    img.save("print/fold-card-a4.png", dpi=(DPI, DPI))
    img.save("print/fold-card-a4.pdf", resolution=DPI)
