#!/usr/bin/env python3
"""衣庄 · 一袭生风 — 素材管线。

从 jinyi 开发素材包、v3/v4 交付包与字体包生成运行时素材（webp/png + manifest.json）。
只用 Pillow，不依赖 numpy。
"""
import json, os, shutil, subprocess, sys
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC_PACK = "D:/UserData/Desktop/shanhaijing/jinyi/衣庄_开发素材包_v1.0/衣庄_开发素材包"
SRC_V3 = "D:/yizhuang/_ref/衣庄_西草市_v3_IDE交付/assets_new"
SRC_V4 = "D:/yizhuang/_ref/衣庄_西草市_v4_IDE交付/assets_new"
SRC_V4R = "D:/yizhuang/_ref/衣庄_西草市_v4_IDE交付/assets_reuse"
SRC_COSTUME = "D:/UserData/Desktop/shanhaijing/jinyi/服装素材"
FONT_ZH = "D:/UserData/Downloads/朝华打字机（先保存，再下载）.zip"
OUT = os.path.join(ROOT, "assets")

def ensure(*parts):
    p = os.path.join(OUT, *parts)
    os.makedirs(p, exist_ok=True)
    return p

def save_webp(im, path, quality=88, lossless=False):
    if im.mode not in ("RGB", "RGBA"):
        im = im.convert("RGBA")
    if lossless:
        im.save(path, "WEBP", lossless=True, quality=100, method=4)
    else:
        im.save(path, "WEBP", quality=quality, method=4)
    return os.path.getsize(path)

def trim_alpha(im, pad=0):
    bbox = im.getchannel("A").getbbox()
    if not bbox:
        return im, (0, 0, im.width, im.height)
    x0, y0, x1, y1 = bbox
    x0 = max(0, x0 - pad); y0 = max(0, y0 - pad)
    x1 = min(im.width, x1 + pad); y1 = min(im.height, y1 + pad)
    return im.crop((x0, y0, x1, y1)), (x0, y0, x1, y1)

def soft_alpha(im, radius=0.6):
    a = im.getchannel("A").filter(__import__("PIL.ImageFilter", fromlist=["x"]).GaussianBlur(radius))
    im.putalpha(a)
    return im

# ---------------------------------------------------------------- backgrounds
def build_backgrounds():
    out = ensure("bg")
    manifest = {}
    mapping = {
        "street": "BG_00_前门街_白天",
        "shop": "BG_01_衣庄室内_白天",
        "dusk": "BG_02_衣庄室内_黄昏",
        "backstage": "BG_03_后台窄门",
        "stage": "BG_04_天女散花试演舞台",
    }
    for key, folder in mapping.items():
        d = os.path.join(SRC_PACK, "01_backgrounds", folder)
        meta = json.load(open(os.path.join(d, "layers.json"), encoding="utf-8"))
        parallax = meta["camera"].get("parallax", {})
        layers = []
        for layer in meta["layers"]:
            name = layer["name"]
            im = Image.open(os.path.join(d, layer["file"])).convert("RGBA")
            fname = f"{key}_{name}.webp"
            save_webp(im, os.path.join(out, fname), quality=90)
            layers.append({
                "name": name, "file": f"bg/{fname}", "z": layer["z"],
                "parallax": parallax.get(name, 1.0), "bbox": layer["bbox"],
            })
        layers.sort(key=lambda l: l["z"])
        manifest[key] = {
            "w": meta["canvas"]["width"], "h": meta["canvas"]["height"],
            "layers": layers,
        }
        print("bg", key, len(layers))
    return manifest

# ---------------------------------------------------------------- characters
CHAR_MAP = {
    "song": ("CHAR_01_宋官演员", {"-1_prop_staff": "wing"}),
    "dancer": ("CHAR_03_天女演员_女性版", {"03_silk_lower": "silkLower", "04_silk_upper": "silkUpper"}),
    "helper": ("CHAR_02_匿名戏班助手", {}),
}

def build_characters():
    out = ensure("char")
    manifest = {}
    for key, (folder, roles) in CHAR_MAP.items():
        d = os.path.join(SRC_PACK, "02_characters", folder)
        meta = json.load(open(os.path.join(d, "layers.json"), encoding="utf-8"))
        layers = []
        for layer in meta["layers"]:
            name = layer["name"]
            im = Image.open(os.path.join(d, layer["file"])).convert("RGBA")
            im, box = trim_alpha(im, pad=2)
            fname = f"{key}_{name.replace('-', 'n')}.webp"
            save_webp(im, os.path.join(out, fname), quality=90)
            layers.append({
                "name": name,
                "role": roles.get(name, "body"),
                "file": f"char/{fname}",
                "z": layer["z"],
                "anchor": layer["anchor"],
                "box": list(box),  # 相对母画布的裁剪位置
                "note": layer["note"],
            })
        layers.sort(key=lambda l: l["z"])
        manifest[key] = {"w": meta["canvas"]["width"], "h": meta["canvas"]["height"], "layers": layers}
        print("char", key, len(layers))
    return manifest

# ------------------------------------------------------------------- 阿喜 母图
def decontaminate(im, bg=(247, 238, 229)):
    """去掉抠图边缘混进的奶油底色：只改半透明像素。"""
    px = im.load()
    w, h = im.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if 6 < a < 250:
                k = a / 255.0
                px[x, y] = (
                    max(0, min(255, int((r - (1 - k) * bg[0]) / k))),
                    max(0, min(255, int((g - (1 - k) * bg[1]) / k))),
                    max(0, min(255, int((b - (1 - k) * bg[2]) / k))),
                    a,
                )
    return im


def build_axi():
    out = ensure("char")
    src = os.path.join(SRC_V4, "characters/axi/axi_6states_master.png")
    im = Image.open(src).convert("RGB")
    work = im.copy()
    pi = work.load()
    for pt in [(0, 0), (work.width - 1, 0), (0, work.height - 1), (work.width - 1, work.height - 1),
               (300, 8), (1100, 8)]:
        if pi[pt[0], pt[1]] != (255, 0, 255):
            ImageDraw.floodfill(work, pt, (255, 0, 255), thresh=26)
    from PIL import ImageChops
    diff = ImageChops.difference(work, Image.new("RGB", im.size, (255, 0, 255)))
    alpha = diff.convert("L").point(lambda v: 0 if v == 0 else 255)
    # 收边：去掉奶油底色留下的白边
    from PIL import ImageFilter
    alpha = alpha.filter(ImageFilter.MinFilter(3))
    alpha = alpha.point(lambda v: 0 if v < 40 else (255 if v > 200 else int((v - 40) * 255 / 160)))
    alpha = alpha.filter(ImageFilter.GaussianBlur(0.7))
    matte = im.convert("RGBA")
    matte.putalpha(alpha)
    names = ["enter", "greet", "order", "inspect", "clue", "success"]
    cw, ch = im.width // 3, im.height // 2
    states = {}
    for i, name in enumerate(names):
        c = matte.crop(((i % 3) * cw, (i // 3) * ch, (i % 3 + 1) * cw, (i // 3 + 1) * ch))
        c = decontaminate(c)
        c, box = trim_alpha(c, pad=2)
        fname = f"axi_{name}.webp"
        save_webp(c, os.path.join(out, fname), quality=90)
        states[name] = {"file": f"char/{fname}", "box": list(box), "w": c.width, "h": c.height}
        print("axi", name, c.size)
    return {"w": cw, "h": ch, "states": states}

# --------------------------------------------------------------------- hands
def build_hands():
    out = ensure("hand")
    d = os.path.join(SRC_PACK, "03_player_hands")
    meta = json.load(open(os.path.join(d, "hands.json"), encoding="utf-8"))
    poses = {}
    for pose in meta["poses"]:
        im = Image.open(os.path.join(d, pose["file"])).convert("RGBA")
        im, box = trim_alpha(im, pad=2)
        name = pose["name"].split("_")[-1]
        fname = f"hand_{name}.webp"
        save_webp(im, os.path.join(out, fname), quality=88)
        poses[name] = {"file": f"hand/{fname}", "box": list(box),
                       "w": im.width, "h": im.height, "label": pose["label_cn"]}
        print("hand", name, im.size)
    return {"canvas": meta["canvas"], "poses": poses}

# --------------------------------------------------------------------- props
def build_props():
    out = ensure("prop")
    props = {}
    # 急帖（v4 高清母图）
    src = os.path.join(SRC_V4R, "urgent_order.png")
    im = Image.open(src).convert("RGBA")
    im, box = trim_alpha(im, pad=2)
    im.thumbnail((1100, 1100), Image.LANCZOS)
    save_webp(im, os.path.join(out, "order.webp"), quality=90)
    props["order"] = {"file": "prop/order.webp", "w": im.width, "h": im.height}
    # 民国报纸：只留报头，正文由 DOM 排版，避免母图伪字
    src = os.path.join(SRC_V3, "props/republican_newspaper_master.png")
    im = Image.open(src).convert("RGBA")
    head = im.crop((0, 58, im.width, 262))
    head = head.resize((int(head.width * 1.3), int(head.height * 1.3)), Image.LANCZOS)
    save_webp(head, os.path.join(out, "news_head.webp"), quality=88)
    props["news_head"] = {"file": "prop/news_head.webp", "w": head.width, "h": head.height}
    # 大都会藏戏衣（公版，用于衣谱史料卡）
    src = os.path.join(SRC_COSTUME, "ffa7004a9e8bab4951bde624295a0d64.png")
    im = Image.open(src).convert("RGB")
    crop = im.crop((1140, 270, 2570, 1120))
    crop.thumbnail((1200, 1200), Image.LANCZOS)
    save_webp(crop, os.path.join(out, "robe_met.webp"), quality=88)
    props["robe_met"] = {"file": "prop/robe_met.webp", "w": crop.width, "h": crop.height}
    # 民初服饰图录（衣谱小样）
    src = os.path.join(SRC_COSTUME, "9d29041ae5c91fc2216993c5cae95a27.png")
    im = Image.open(src).convert("RGB")
    save_webp(im.resize((900, 580), Image.LANCZOS), os.path.join(out, "catalog.webp"), quality=86)
    props["catalog"] = {"file": "prop/catalog.webp", "w": 900, "h": 580}
    # 第二关四拍母版（衣谱插图）
    src = os.path.join(SRC_V4, "performance/level2/turn_echo_4beats_master.png")
    im = Image.open(src).convert("RGB")
    im.thumbnail((1280, 1280), Image.LANCZOS)
    save_webp(im, os.path.join(out, "turn_beats.webp"), quality=86)
    props["turn_beats"] = {"file": "prop/turn_beats.webp", "w": im.width, "h": im.height}
    # 第一关正式演出 POV
    src = os.path.join(SRC_V3, "performance/level1/formal_success_POV.png")
    im = Image.open(src).convert("RGB")
    im.thumbnail((1400, 900), Image.LANCZOS)
    save_webp(im, os.path.join(out, "pov_stage.webp"), quality=88)
    props["pov_stage"] = {"file": "prop/pov_stage.webp", "w": im.width, "h": im.height}
    # 纸纹与墨晕（程序生成的贴图）
    paper = Image.new("RGB", (512, 512))
    px = paper.load()
    import random
    random.seed(7)
    for y in range(512):
        for x in range(512):
            v = 236 + random.randint(-9, 9)
            px[x, y] = (v, v - 3, v - 10)
    save_webp(paper, os.path.join(out, "paper.webp"), quality=80)
    props["paper"] = {"file": "prop/paper.webp", "w": 512, "h": 512}
    return props

# --------------------------------------------------------------------- fonts
def build_font():
    out = ensure("font")
    tmp = os.path.join(ROOT, ".tmpfont")
    os.makedirs(tmp, exist_ok=True)
    subprocess.run(["unzip", "-oq", FONT_ZH, "-d", tmp], check=True)
    src = None
    for root, _, files in os.walk(tmp):
        for f in files:
            if f.lower().endswith(".ttf"):
                src = os.path.join(root, f)
    if not src:
        print("!! 字体未找到")
        return
    chars = set()
    for dirpath, _, files in os.walk(os.path.join(ROOT, "src")):
        for f in files:
            if f.endswith((".mjs", ".html", ".css")):
                chars |= set(open(os.path.join(dirpath, f), encoding="utf-8").read())
    chars |= set("0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"
                 "，。、；：？！「」『』（）《》〈〉…—·　0123456789 .,:;!?()[]{}+-×/%°○壹贰叁")
    text = "".join(sorted(chars))
    open(os.path.join(tmp, "chars.txt"), "w", encoding="utf-8").write(text)
    dst = os.path.join(out, "title.woff")
    subprocess.run([sys.executable, "-m", "fontTools.subset", src,
                    f"--text-file={os.path.join(tmp, 'chars.txt')}",
                    "--flavor=woff", f"--output-file={dst}",
                    "--layout-features=*", "--desubroutinize", "--no-hinting"], check=True)
    print("font", len(text), "chars", os.path.getsize(dst) // 1024, "KB")
    shutil.rmtree(tmp, ignore_errors=True)

def build_plates(chars):
    """衣谱用的图版：把角色图层按原坐标叠回去，裁一个头肩像。"""
    song = chars["song"]
    layer = {L["name"]: L for L in song["layers"]}
    order = ["01_skirt", "02_body", "05_arm_screen_left", "06_arm_screen_right",
             "07_belt", "08_prop_hu_ban", "09_hand_center", "04_head", "03_hat"]
    base = Image.new("RGBA", (song["w"], song["h"]), (0, 0, 0, 0))
    for name in order:
        L = layer[name]
        im = Image.open(os.path.join(OUT, L["file"])).convert("RGBA")
        base.paste(im, (L["box"][0], L["box"][1]), im)
    crop = base.crop((160, 0, 900, 430))
    save_webp(crop, os.path.join(OUT, "prop", "hat_plate.webp"), quality=93)
    return {"hat_plate": {"file": "prop/hat_plate.webp", "w": crop.width, "h": crop.height}}


if __name__ == "__main__":
    ensure()
    manifest = {
        "backgrounds": build_backgrounds(),
        "characters": build_characters(),
        "axi": build_axi(),
        "hands": build_hands(),
        "props": build_props(),
    }
    manifest["props"].update(build_plates(manifest["characters"]))
    json.dump(manifest, open(os.path.join(OUT, "manifest.json"), "w", encoding="utf-8"),
              ensure_ascii=False, separators=(",", ":"))
    build_font()
    total = sum(os.path.getsize(os.path.join(dp, f)) for dp, _, fs in os.walk(OUT) for f in fs)
    print("assets total", total // 1024, "KB")
