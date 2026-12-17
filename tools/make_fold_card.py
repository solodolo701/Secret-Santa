"""Printable fold-over gift tag for the outside of the package (A4, single-sided).

Run from the repository root:  python3 tools/make_fold_card.py
Writes print/fold-tag-a4.png and print/fold-tag-a4.pdf (300 dpi).

The sheet holds three identical tags side by side (spares). Each tag is a 65 x 180 mm strip
(65 x 90 mm once folded):
"Dear Danny," on the top half, the QR code on the bottom half.
  1. Cut out a tag along the thin grey outline.
  2. Fold the QR half backwards along the horizontal dashed line, so the print is on the outside.
"Dear Danny," is the front; flip the tag over the fold to find the QR code (it reads upright).
"""
import qrcode
from PIL import Image, ImageDraw, ImageFont

URL = "https://solodolo701.github.io/Secret-Santa/"
DPI = 300
W, H = 2480, 3508            # A4 at 300 dpi
PW, PH = 1240, 1717          # each panel is drawn at this size, then scaled to 65 x 90 mm
TW, TH = 768, 1063           # 65 x 90 mm at 300 dpi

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
    centred(d, 470, "Dear", font(SERIF, 110), RED)
    centred(d, 610, "Danny,", font(SERIF_B, 200), RED)
    divider(d, 930)
    centred(d, 1010, "a special delivery", font(SERIF, 64), BROWN)
    centred(d, 1100, "from your Secret Santa", font(SERIF, 64), BROWN)
    centred(d, 1300, "flip me over", font(SERIF, 60), GREEN)
    return im


def qr_panel():
    im, d = panel()
    q = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, border=0, box_size=1)
    q.add_data(URL)
    q.make(fit=True)
    code = q.make_image(fill_color=GREEN, back_color=CREAM).convert("RGB")
    size = 860
    code = code.resize((size, size), Image.NEAREST)
    im.paste(code, ((PW - size) // 2, 310))
    f = font(SERIF, 62)
    centred(d, 1270, "scan me with your", f, GREEN)
    centred(d, 1360, "phone camera", f, GREEN)
    return im


def sheet():
    a4 = Image.new("RGB", (W, H), CREAM)
    top = front().resize((TW, TH), Image.LANCZOS)
    bottom = qr_panel().resize((TW, TH), Image.LANCZOS)
    n = 3
    gap = (W - n * TW) // (n + 1)
    y0 = (H - 2 * TH) // 2
    d = ImageDraw.Draw(a4)
    grey = (190, 180, 165)
    for i in range(n):
        x = gap + i * (TW + gap)
        a4.paste(top, (x, y0))
        a4.paste(bottom, (x, y0 + TH))
        d.rectangle([x - 1, y0 - 1, x + TW, y0 + 2 * TH], outline=grey, width=2)   # cut line
        for fx in range(x, x + TW, 30):                                            # fold line
            d.line([fx, y0 + TH, min(fx + 15, x + TW), y0 + TH], fill=grey, width=2)
    return a4


if __name__ == "__main__":
    img = sheet()
    img.save("print/fold-tag-a4.png", dpi=(DPI, DPI))
    img.save("print/fold-tag-a4.pdf", resolution=DPI)
