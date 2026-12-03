#!/usr/bin/env python3
"""从裁缝台母图裁「工艺样片」缩略图：第一关 18 张 + 第二关 15 张。

能裁真实素材就裁（挂布、纸样、幞头、丝带、针插），只有色相/比例这类局部处理才加工。
"""
import json, os
from PIL import Image, ImageDraw, ImageFilter, ImageChops, ImageEnhance

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets/swatch")
os.makedirs(OUT, exist_ok=True)
_src = Image.open(os.path.join(ROOT, "assets/bench/bench.webp")).convert("RGB")
_stage = Image.open(os.path.join(ROOT, "assets/stage4/beat1.webp")).convert("RGB")
WIDE = (320, 156)
TALL = (320, 240)

CLOTH = [(415, 40, 650, 172), (660, 40, 900, 166), (912, 40, 1158, 160)]
PATTERN = [(418, 184, 650, 360), (658, 184, 902, 360), (908, 184, 1158, 360)]
HAT_LONG = (30, 316, 505, 428)
HAT_SHORT = (95, 428, 410, 566)
RIBBON = [(1130, 342, 1670, 472), (1130, 458, 1670, 582), (1130, 578, 1670, 790)]
SEW = (368, 660, 516, 760)


def paper(size):
    """纸底：母图中央纸样的空白处，保持同一张纸的手感。"""
    tile = _src.crop((470, 640, 700, 712)).resize(size, Image.LANCZOS)
    return ImageEnhance.Brightness(tile).enhance(1.05).convert("RGBA")


def frame(piece, size, zoom=0.9):
    base = paper(size)
    tw, th = int(size[0] * zoom), int(size[1] * zoom)
    k = min(tw / piece.width, th / piece.height)
    piece = piece.resize((max(1, int(piece.width * k)), max(1, int(piece.height * k))), Image.LANCZOS)
    x = (size[0] - piece.width) // 2
    y = (size[1] - piece.height) // 2
    sh = Image.new("RGBA", (piece.width + 30, piece.height + 30), (0, 0, 0, 0))
    ImageDraw.Draw(sh).rectangle([15, 15, 15 + piece.width, 15 + piece.height], fill=(38, 26, 18, 118))
    base.alpha_composite(sh.filter(ImageFilter.GaussianBlur(9)), (x - 15, y - 12))
    base.alpha_composite(piece, (x, y))
    vig = Image.new("L", size, 0)
    ImageDraw.Draw(vig).ellipse([-size[0] * .28, -size[1] * .36, size[0] * 1.28, size[1] * 1.36], fill=255)
    return Image.composite(base, Image.alpha_composite(base, Image.new("RGBA", size, (58, 38, 26, 58))),
                           vig.filter(ImageFilter.GaussianBlur(24)))


def crop(box):
    return _src.crop(box).convert("RGBA")


def build():
    made = {}

    def put(name, im):
        im.convert("RGB").save(os.path.join(OUT, f"{name}.webp"), "WEBP", quality=87, method=4)
        made[name] = f"swatch/{name}.webp"

    for n, box in zip(("fabric_brocade", "fabric_twill", "fabric_gauze"), CLOTH):
        put(n, frame(crop(box), TALL, .94))
    for n, box in zip(("cut_round", "cut_front", "cut_pleat"), PATTERN):
        put(n, frame(crop(box), TALL, .97))
    put("wings_long", frame(crop(HAT_LONG), WIDE, .96))
    put("wings_short", frame(crop(HAT_SHORT), WIDE, .96))
    mid = crop(HAT_LONG)
    mid = mid.resize((int(mid.width * .74), mid.height), Image.LANCZOS)
    put("wings_mid", frame(mid, WIDE, .96))
    for n, rgb in (("dye_moon", (214, 218, 206)), ("dye_amber", (186, 132, 66)), ("dye_indigo", (74, 92, 126))):
        p = crop(CLOTH[1]).convert("L").convert("RGB")
        p = ImageChops.multiply(p, Image.new("RGB", p.size, rgb))
        p = ImageEnhance.Brightness(p).enhance(1.95).convert("RGBA")
        put(n, frame(p, TALL, .9))
    for n, box in zip(("fasten_wrist", "fasten_ring", "fasten_waist"), RIBBON):
        w = box[2] - box[0]
        put(n, frame(crop((box[0], box[1], box[0] + int(w * .62), box[3])), WIDE, .94))
    put("stitch_dense", frame(crop(SEW), TALL, .95))
    put("stitch_cloud", frame(crop((700, 250, 900, 358)), TALL, .95))
    put("stitch_edge", frame(crop((440, 210, 640, 358)), TALL, .95))

    for n, box in zip(("sleeve_short", "sleeve_mid", "sleeve_long"), (PATTERN[1], PATTERN[0], PATTERN[2])):
        put(n, frame(crop(box), TALL, .94))
    for n, box in zip(("silk_short", "silk_mid", "silk_long"), RIBBON):
        put(n, frame(crop(box), WIDE, .96))
    for n, box in zip(("tie_wrist", "tie_ring", "tie_waist"), RIBBON):
        w = box[2] - box[0]
        put(n, frame(crop((box[0] + int(w * .38), box[1], box[2], box[3])), WIDE, .95))
    for n, box in zip(("weight_heavy", "weight_mid", "weight_light"), (CLOTH[0], CLOTH[1], CLOTH[2])):
        put(n, frame(crop(box), TALL, .92))
    for n, box in zip(("turn_left", "turn_right", "turn_front"),
                      ((180, 300, 760, 900), (520, 260, 1100, 860), (300, 200, 880, 800))):
        put(n, frame(_stage.crop(box).convert("RGBA"), TALL, .96))

    json.dump(made, open(os.path.join(OUT, "index.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    return made


def contact(made):
    names = list(made)
    cols = 6
    rows = (len(names) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * 340, rows * 268), (32, 26, 30))
    d = ImageDraw.Draw(sheet)
    for i, n in enumerate(names):
        im = Image.open(os.path.join(OUT, n + ".webp"))
        x, y = 10 + (i % cols) * 340, 10 + (i // cols) * 268
        sheet.paste(im, (x, y))
        d.text((x + 4, y + im.height - 14), n, fill=(250, 230, 180))
    sheet.save("D:/yizhuang/shots/v5-swatches.png")


if __name__ == "__main__":
    m = build()
    contact(m)
    print("swatches", len(m))
