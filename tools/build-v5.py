#!/usr/bin/env python3
"""v5 素材：把交付包里的「完整状态图」切成可用 sprite，并派生舞台四拍、工作台、报纸、缩略图。

只用 Pillow（本环境 numpy 不可用）。
运行：python tools/build-v5.py
必须先跑 tools/build-assets.py（生成 bg/char/prop 与基础 manifest）。
"""
import json, os, sys
from PIL import Image, ImageDraw, ImageChops, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC_V3 = "D:/yizhuang/_ref/衣庄_西草市_v3_IDE交付/assets_new"
SRC_V4 = "D:/yizhuang/_ref/衣庄_西草市_v4_IDE交付/assets_new"
SRC_V4R = "D:/yizhuang/_ref/衣庄_西草市_v4_IDE交付/assets_reuse"
OUT = os.path.join(ROOT, "assets")


def ensure(*p):
    d = os.path.join(OUT, *p)
    os.makedirs(d, exist_ok=True)
    return d


def save(im, path, q=90, lossless=False):
    if im.mode not in ("RGB", "RGBA"):
        im = im.convert("RGBA")
    if lossless:
        im.save(path, "WEBP", lossless=True, quality=100, method=4)
    else:
        im.save(path, "WEBP", quality=q, method=4)
    return os.path.getsize(path)


# ------------------------------------------------------------------ 抠图
def matte(im, tol=26):
    """把接近画面边缘的颜色（画布底色）当背景去掉，返回 RGBA。"""
    rgb = im.convert("RGB")
    w, h = rgb.size
    work = rgb.copy()
    magic = (255, 0, 255)
    seeds = set()
    step = max(6, w // 48)
    for x in range(0, w, step):
        seeds.add((x, 0)); seeds.add((x, h - 1))
    for y in range(0, h, step):
        seeds.add((0, y)); seeds.add((w - 1, y))
    for p in seeds:
        if work.getpixel(p) == magic:
            continue
        ImageDraw.floodfill(work, p, magic, thresh=tol)

    diff = ImageChops.difference(work, Image.new("RGB", work.size, magic)).convert("L")
    bg = diff.point(lambda v: 255 if v < 12 else 0)          # 背景=255
    alpha = bg.point(lambda v: 0 if v else 255)
    # 收一圈，去毛边
    alpha = alpha.filter(ImageFilter.MinFilter(3))
    alpha = alpha.point(lambda v: 0 if v < 70 else (255 if v > 190 else int((v - 70) * 255 / 120)))
    alpha = alpha.filter(ImageFilter.GaussianBlur(0.6))

    out = rgb.convert("RGBA")
    out.putalpha(alpha)
    return decontaminate(out, bg=rgb.getpixel((2, 2)))


def decontaminate(im, bg=(244, 240, 232)):
    """半透明边缘会混进画布底色，按 alpha 反推回本色。"""
    px = im.load()
    w, h = im.size
    br, bgc, bb = bg
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0 or a == 255:
                continue
            k = a / 255.0
            r = max(0, min(255, int((r - br * (1 - k)) / k)))
            g = max(0, min(255, int((g - bgc * (1 - k)) / k)))
            b = max(0, min(255, int((b - bb * (1 - k)) / k)))
            px[x, y] = (r, g, b, a)
    return im


def keep_main(im):
    """只留与人物主体连通的那一块，去掉素材里飘在旁边的绸片碎块。"""
    a = im.getchannel("A").point(lambda v: 255 if v > 60 else 0)
    inv = a.point(lambda v: 0 if v else 255)
    w, h = im.size
    seed = None
    for r in range(12, 0, -1):
        for dy in range(-r, r + 1, 2):
            for dx in range(-r, r + 1, 2):
                x = int(w * 0.5 + dx * w / 40)
                y = int(h * 0.55 + dy * h / 40)
                if 0 <= x < w and 0 <= y < h and inv.getpixel((x, y)) == 0:
                    seed = (x, y)
                    break
            if seed:
                break
        if seed:
            break
    if not seed:
        return im
    ImageDraw.floodfill(inv, seed, 128, thresh=0)
    mask = inv.point(lambda v: 255 if v == 128 else 0)
    out = im.copy()
    out.putalpha(ImageChops.multiply(im.getchannel("A"), mask))
    return out


def clean_edges(im, side=22, top=6):
    """切格时邻居的长绸会伸进来，沿格子边缘抹掉一圈前景。"""
    w, h = im.size
    keep = Image.new("L", (w, h), 255)
    d = ImageDraw.Draw(keep)
    if side:
        d.rectangle([0, 0, side - 1, h - 1], fill=0)
        d.rectangle([w - side, 0, w - 1, h - 1], fill=0)
    if top:
        d.rectangle([0, 0, w - 1, top - 1], fill=0)
        d.rectangle([0, h - top, w - 1, h - 1], fill=0)
    im = im.copy()
    im.putalpha(ImageChops.multiply(im.getchannel("A"), keep))
    return im


def trim(im, pad=2):
    bb = im.getchannel("A").getbbox()
    if not bb:
        return im, [0, 0, im.width, im.height]
    x0, y0, x1, y1 = bb
    x0 = max(0, x0 - pad); y0 = max(0, y0 - pad)
    x1 = min(im.width, x1 + pad); y1 = min(im.height, y1 + pad)
    return im.crop((x0, y0, x1, y1)), [x0, y0, x1, y1]


# ------------------------------------------------------------------ 分割
def gaps(mask, axis):
    """mask: L 图，alpha>0 为前景。返回该方向上「全空」的连续区间中点列表。"""
    w, h = mask.size
    if axis == "x":
        prof = mask.resize((w, 1), Image.BOX).getdata()
    else:
        prof = mask.resize((1, h), Image.BOX).getdata()
    runs, cur = [], None
    for i, v in enumerate(prof):
        if v < 3:
            cur = [i, i] if cur is None else [cur[0], i]
        else:
            if cur:
                runs.append(cur); cur = None
    if cur:
        runs.append(cur)
    # 只要内部空隙（不贴边）
    n = w if axis == "x" else h
    return [(a + b) // 2 for a, b in runs if a > 2 and b < n - 3 and b - a >= 4]


def split_grid(im, cols, rows, tol=26):
    """按背景空隙分割成 cols×rows 张（返回 [行][列]）。"""
    if im.mode == "RGBA" and im.getchannel("A").getextrema()[0] < 250:
        rgba = im.copy()
    else:
        rgba = matte(im, tol)
    mask = rgba.getchannel("A").point(lambda v: 255 if v > 24 else 0)
    w, h = rgba.size

    ys = gaps(mask, "y")
    cuts_y = [0]
    if len(ys) >= rows - 1:
        # 取最靠中间的 rows-1 个
        want = rows - 1
        ideal = [h * i / rows for i in range(1, rows)]
        picked = []
        for t in ideal:
            best = min(ys, key=lambda c: abs(c - t))
            if best not in picked:
                picked.append(best)
        cuts_y += sorted(picked)
    else:
        cuts_y += [h * i // rows for i in range(1, rows)]
    cuts_y.append(h)

    cells = []
    for r in range(rows):
        band = rgba.crop((0, cuts_y[r], w, cuts_y[r + 1]))
        bmask = mask.crop((0, cuts_y[r], w, cuts_y[r + 1]))
        xs = gaps(bmask, "x")
        cuts_x = [0]
        if len(xs) >= cols - 1:
            ideal = [w * i / cols for i in range(1, cols)]
            picked = []
            for t in ideal:
                best = min(xs, key=lambda c: abs(c - t))
                if best not in picked:
                    picked.append(best)
            cuts_x += sorted(picked)
        else:
            cuts_x += [w * i // cols for i in range(1, cols)]
        cuts_x.append(w)
        row = []
        for c in range(cols):
            row.append(band.crop((cuts_x[c], 0, cuts_x[c + 1], band.height)))
        cells.append(row)
    return cells


def build_sprites():
    """人物完整状态 sprite：不再用碎片骨架。"""
    out = ensure("sprite")
    jobs = [
        ("song", os.path.join(SRC_V4, "characters/song_official/song_official_6states_v4_master.png"),
         3, 2, ["walk", "stand", "raise", "side", "hold", "turn"]),
        ("axi", os.path.join(SRC_V4, "characters/axi/axi_6states_master.png"),
         3, 2, ["enter", "greet", "order", "inspect", "clue", "success"]),
        ("dancer", None, 3, 2, ["stand", "lift", "raise", "turn", "spin", "rest"]),
    ]
    man = {}
    DANCER_SRC = ["water_rest", "silk_lift", "water_raise", "silk_turn", "silk_hang", "silk_fail"]
    for name, path, cols, rows, labels in jobs:
        sheet = Image.new("RGBA", (1720, 1180), (28, 22, 26, 255))
        if name == "dancer":
            # 单图比母图干净：母图的长绸跨格，切下来会带邻居的碎片
            base = os.path.join(SRC_V3, "characters/celestial_sleeves")
            cells = [[keep_main(Image.open(os.path.join(base, n + ".png")).convert("RGBA"))
                      for n in DANCER_SRC[0:3]],
                     [keep_main(Image.open(os.path.join(base, n + ".png")).convert("RGBA"))
                      for n in DANCER_SRC[3:6]]]
        else:
            src = Image.open(path)
            cells = split_grid(src, cols, rows)
        man[name] = {}
        i = 0
        for r in range(rows):
            for c in range(cols):
                cell, box = trim(keep_main(clean_edges(cells[r][c])), pad=3)
                fn = f"{name}_{labels[i]}.webp"
                save(cell, os.path.join(out, fn), q=92)
                man[name][labels[i]] = {
                    "file": f"sprite/{fn}", "w": cell.width, "h": cell.height,
                    "foot": [round(cell.width * 0.5), cell.height - 2],
                }
                # contact sheet
                k = min(540 / cell.width, 520 / cell.height, 1.0)
                thumb = cell.resize((max(1, int(cell.width * k)), max(1, int(cell.height * k))), Image.LANCZOS)
                cx = 20 + (i % 3) * 565 + (540 - thumb.width) // 2
                cy = 20 + (i // 3) * 580
                sheet.alpha_composite(thumb, (cx, cy))
                d = ImageDraw.Draw(sheet)
                d.text((cx + 4, cy + 4), f"{labels[i]} {cell.width}x{cell.height}", fill=(255, 210, 140, 255))
                i += 1
        print("sprite", name, len(man[name]))
        sheet.save(f"D:/yizhuang/shots/v5-{name}.png")
    return man


def build_stage4():
    """第二关四拍舞台：切成 4 张整幅画面（不是轮播，是演出节拍底）。"""
    out = ensure("stage4")
    src = Image.open(os.path.join(SRC_V4, "performance/level2/turn_echo_4beats_master.png")).convert("RGB")
    w, h = src.size
    man = {}
    labels = ["beat1", "beat2", "beat3", "beat4"]
    i = 0
    for r in range(2):
        for c in range(2):
            box = (c * w // 2 + 4, r * h // 2 + 4, (c + 1) * w // 2 - 4, (r + 1) * h // 2 - 4)
            im = src.crop(box).resize((1240, 1240), Image.LANCZOS)
            fn = f"{labels[i]}.webp"
            save(im, os.path.join(out, fn), q=88)
            man[labels[i]] = {"file": f"stage4/{fn}", "w": 1240, "h": 1240}
            i += 1
    print("stage4", len(man))
    return man


def build_workbench():
    out = ensure("bench")
    src = Image.open(os.path.join(SRC_V4R, "workbench/workbench_open_choices_master.png")).convert("RGB")
    save(src, os.path.join(out, "bench.webp"), q=90)
    print("bench", src.size)
    return {"file": "bench/bench.webp", "w": src.width, "h": src.height}


def build_newspaper():
    out = ensure("paper")
    src = Image.open(os.path.join(SRC_V4R, "republican_newspaper_master.png")).convert("RGB")
    save(src, os.path.join(out, "newspaper_full.webp"), q=90)
    print("newspaper", src.size)
    return {"file": "paper/newspaper_full.webp", "w": src.width, "h": src.height}


if __name__ == "__main__":
    mp = os.path.join(OUT, "manifest.json")
    man = json.load(open(mp, encoding="utf-8"))
    man["sprites"] = build_sprites()
    man["stage4"] = build_stage4()
    man["bench"] = build_workbench()
    man["newspaper"] = build_newspaper()
    json.dump(man, open(mp, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print("manifest updated")
