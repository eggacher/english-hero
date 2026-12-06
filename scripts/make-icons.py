#!/usr/bin/env python3
"""生成 Android 启动图标（纯标准库，无第三方依赖）。

图形直接取自 js/sprites.js 里主角的像素画，保持和游戏内形象一致。
- mipmap-*/ic_launcher.png          旧系统用的整块图标（含底色）
- mipmap-*/ic_launcher_foreground.png  自适应图标前景（透明，四周留安全区）
"""
import os
import struct
import zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, "android", "app", "src", "main", "res")

HUMAN = [
    "................",
    ".....hhhhhh.....",
    "....hhhhhhhh....",
    "....hssssssh....",
    "....sesssses....",
    "....ssssssss....",
    ".....ssmmss.....",
    "......ssss......",
    "....cccccccc....",
    "...sccccccccs...",
    "...sccccccccs...",
    "....dddddddd....",
    "....pppppppp....",
    "....ppp..ppp....",
    "....ppp..ppp....",
    "....bbb..bbb....",
]
PAL = {
    "h": (0x3B, 0x24, 0x12),
    "s": (0xF5, 0xC9, 0x9B),
    "e": (0x22, 0x20, 0x34),
    "m": (0xC0, 0x50, 0x4D),
    "c": (0xD9, 0x48, 0x48),
    "d": (0xA8, 0x2B, 0x2B),
    "p": (0x2B, 0x3A, 0x67),
    "b": (0x5A, 0x3A, 0x1A),
}
OUTLINE = (0x1A, 0x14, 0x23)
BG_TOP = (0x2A, 0x25, 0x4A)
BG_BOTTOM = (0x14, 0x12, 0x1F)
GOLD = (0xFF, 0xD5, 0x4F)


def sprite_pixels():
    """返回 18x18 的像素网格（含 1px 描边，和游戏内渲染一致）"""
    w, h = 16, len(HUMAN)
    grid = [[None] * (w + 2) for _ in range(h + 2)]

    def filled(x, y):
        return 0 <= x < w and 0 <= y < h and HUMAN[y][x] in PAL

    for y in range(h):
        for x in range(w):
            ch = HUMAN[y][x]
            gx, gy = x + 1, y + 1
            if ch in PAL:
                grid[gy][gx] = PAL[ch]
            elif any(filled(x + dx, y + dy) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                grid[gy][gx] = OUTLINE
    return grid


GRID = sprite_pixels()


STAR = [
    "...x...",
    "..xxx..",
    "xxxxxxx",
    ".xxxxx.",
    "..xxx..",
    ".xx.xx.",
    ".x...x.",
]


def stamp_star(img, size, cell, x0, y0):
    """在右上角盖一颗像素星星"""
    for y, row in enumerate(STAR):
        for x, ch in enumerate(row):
            if ch != "x":
                continue
            for a in range(cell):
                for b in range(cell):
                    px, py = x0 + x * cell + a, y0 + y * cell + b
                    if 0 <= px < size and 0 <= py < size:
                        img[py][px] = GOLD


def render(size, with_bg, art_ratio):
    """art_ratio: 主角占画布的比例"""
    img = [[None] * size for _ in range(size)]
    if with_bg:
        for y in range(size):
            t = y / max(1, size - 1)
            col = tuple(round(BG_TOP[i] + (BG_BOTTOM[i] - BG_TOP[i]) * t) for i in range(3))
            for x in range(size):
                img[y][x] = col

    # 主角：整数倍放大 + 居中，保持像素锐利
    gh = len(GRID)
    scale = max(1, int(size * art_ratio) // gh)
    owl = gh * scale
    ox = (size - owl) // 2
    oy = (size - owl) // 2 + max(0, size // 24)
    for y in range(gh):
        for x in range(len(GRID[0])):
            c = GRID[y][x]
            if not c:
                continue
            for dy in range(scale):
                for dx in range(scale):
                    px, py = ox + x * scale + dx, oy + y * scale + dy
                    if 0 <= px < size and 0 <= py < size:
                        img[py][px] = c

    # 右上角一颗金星（自适应图标的前景要留安全区，就不加星了）
    if with_bg:
        cell = max(1, size // 24)
        stamp_star(img, size, cell, size - len(STAR[0]) * cell - size // 9, size // 9)
    return img


def write_png(path, img):
    """写 RGBA PNG；img 中 None 表示全透明"""
    size = len(img)
    raw = bytearray()
    for row in img:
        raw.append(0)
        for c in row:
            if c is None:
                raw.extend((0, 0, 0, 0))
            else:
                raw.extend((c[0], c[1], c[2], 255))
    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
    png = b"\x89PNG\r\n\x1a\n"
    png += chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0))
    png += chunk(b"IDAT", zlib.compress(bytes(raw), 9))
    png += chunk(b"IEND", b"")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as f:
        f.write(png)


DENSITIES = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}

for name, px in DENSITIES.items():
    folder = os.path.join(RES, "mipmap-" + name)
    # 整块图标：主角占 62%
    write_png(os.path.join(folder, "ic_launcher.png"), render(px, True, 0.62))
    # 自适应前景：108dp 画布，主角占 42%（落在 66dp 安全区内）
    fg_px = round(px * 108 / 48)
    write_png(os.path.join(folder, "ic_launcher_foreground.png"), render(fg_px, False, 0.42))

print("icons written to", RES)
