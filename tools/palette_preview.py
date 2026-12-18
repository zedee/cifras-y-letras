"""Renders a side-by-side palette proposal preview (dev-only asset)."""
from PIL import Image, ImageDraw, ImageFont

def F(sz, bold=False):
    path = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else \
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
    try:
        return ImageFont.truetype(path, sz)
    except OSError:
        return ImageFont.load_default()

def rgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i+2], 16) for i in (0, 2, 4))


def gradient_button(img, box, c_top_hex, c_bot_hex, text, tcol="#fff", r=8):
    x0, y0, x1, y1 = box
    top, bot = rgb(c_top_hex), rgb(c_bot_hex)
    w, h = x1 - x0 + 2, y1 - y0 + 2
    mask = Image.new("L", (w, h), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, w - 2, h - 2), radius=r, fill=255)
    layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ld = ImageDraw.Draw(layer)
    for yy in range(h):
        t = yy / (h - 1)
        col = tuple(int(a + (b - a) * t) for a, b in zip(top, bot))
        ld.line([(0, yy), (w - 2, yy)], fill=col + (255,))
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    out = Image.composite(layer, out, mask)
    img.alpha_composite(out, (x0 - 1, y0 - 1))
    d = ImageDraw.Draw(img)
    f = F(17, True)
    bb = d.textbbox((0, 0), text, font=f)
    d.text(((box[0] + box[2]) // 2 - (bb[2] - bb[0]) // 2,
            (box[1] + box[3]) // 2 - (bb[3] - bb[1]) // 2 - 2),
           text, fill=tcol, font=f)


PALETTES = {
    "Cálido & Atardecer (default)": dict(
        tag="Terracota y oliva sobre escenario azul", page="#e9edf3", panel="#f9fafc",
        border="#c6ceda", chipbg="#dde3ec", chipedge="#ccd3dd",
        primary="#bd5a43", pdark="#96412f", success="#6f8a55",
        suc_dark="#57703f", warning="#d9a13e", wtext="#4a3413",
        danger="#a3373c", grey="#7e8aa0", strong="#333b4d", chipfill="#3d5180"),
    "B · Atardecer": dict(
        tag="Azul profundo + coral y oro", page="#e9edf3", panel="#f9fafc",
        border="#c6ceda", chipbg="#dde3ee", chipedge="#9aa7bd",
        primary="#41588b", pdark="#2c3d66", success="#2e8a7a",
        suc_dark="#1f6a5c", warning="#e0a43c", wtext="#4f3a10",
        danger="#c4453f", grey="#7e8aa0", strong="#2b3242", chipfill="#41588b"),
    "C · Bosque": dict(
        tag="Salvia + crema, acento teja", page="#edf1ea", panel="#fbfcf9",
        border="#cdd6c8", chipbg="#dfe7db", chipedge="#a3b39c",
        primary="#5c7d5a", pdark="#426042", success="#4e7d51",
        suc_dark="#3a6340", warning="#cf9f45", wtext="#4d3a12",
        danger="#b25142", grey="#85938a", strong="#33402f", chipfill="#4e6b4f"),
}

W, H = 3 * 600 + 80, 700
img = Image.new("RGBA", (W, H), (255, 255, 255, 255))
d = ImageDraw.Draw(img)
d.text((30, 18), "Cifras y Letras — propuesta de paleta", fill="#222", font=F(24, True))

for i, (name, P) in enumerate(PALETTES.items()):
    cx = 40 + i * 600
    d.rounded_rectangle((cx, 60, cx + 560, 660), radius=18, fill=P["page"], outline=P["border"])
    d.rounded_rectangle((cx + 30, 250, cx + 530, 600), radius=14, fill=P["panel"], outline=P["border"])
    d.text((cx + 30, 82), name, fill=P["strong"], font=F(21, True))
    d.text((cx + 30, 114), P["tag"], fill="#777", font=F(14))
    sx = cx + 30
    for hexv in [P["primary"], P["success"], P["warning"], P["danger"], P["chipbg"]]:
        d.rounded_rectangle((sx, 142, sx + 46, 172), radius=8, fill=hexv, outline=P["border"])
        sx += 58
    for j in range(3):
        bx, by = cx + 50 + j * 70, 290
        sel = (j == 1)
        col = P["warning"] if sel else P.get("chipfill", P["chipbg"])
        d.ellipse((bx, by, bx + 54, by + 54), fill=col, outline=P["chipedge"], width=3)
        d.text((bx + 19, by + 14), str(3 + j * 2),
               fill=P["wtext"] if sel else "#fff", font=F(20, True))
    gradient_button(img, (cx + 50, 385, cx + 190, 442), "#ffffff", P["grey"], "+")
    gradient_button(img, (cx + 200, 385, cx + 340, 442), "#ffffff", P["grey"], "-")
    gradient_button(img, (cx + 350, 385, cx + 490, 442), "#ffffff", P["success"], "x")
    gradient_button(img, (cx + 150, 470, cx + 470, 518), "#ffffff", P["success"], "Anadir")
    gradient_button(img, (cx + 150, 532, cx + 470, 580), "#ffffff", P["danger"], "Borrar ultimo")

img.save("palette-preview.png")
print("saved palette-preview.png", img.size)
