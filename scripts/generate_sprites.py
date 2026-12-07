"""
GoType 16-Bit Sprite Sheet Generator
Generates 21 character sprite sheets in public/sprites/<id>.png.
Each sheet is 640x128 px (5 horizontal frames of 128x128, 4x nearest-neighbor upscale from 32x32).
Frames: 0=idle, 1=run1, 2=run2, 3=stun, 4=celebrate
"""

from __future__ import annotations

import os
import sys
from pathlib import Path
from typing import Callable
from PIL import Image

BASE_SIZE = 32
SCALE = 4
FRAME_SIZE = BASE_SIZE * SCALE  # 128
NUM_FRAMES = 5
SHEET_W = FRAME_SIZE * NUM_FRAMES  # 640
SHEET_H = FRAME_SIZE  # 128

OUTLINE = (24, 20, 37, 255)  # Deep 16-bit dark plum-black outline
TRANSPARENT = (0, 0, 0, 0)

# Color helpers
def hex_rgba(h: str, a: int = 255) -> tuple[int, int, int, int]:
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)


def darken(c: tuple[int, int, int, int], factor: float = 0.76) -> tuple[int, int, int, int]:
    return (
        max(0, int(c[0] * factor)),
        max(0, int(c[1] * factor)),
        max(0, int(c[2] * factor)),
        c[3],
    )


def lighten(c: tuple[int, int, int, int], amount: int = 32) -> tuple[int, int, int, int]:
    return (
        min(255, c[0] + amount),
        min(255, c[1] + amount),
        min(255, c[2] + amount),
        c[3],
    )


class PixelCanvas:
    def __init__(self, w: int = BASE_SIZE, h: int = BASE_SIZE):
        self.w = w
        self.h = h
        self.img = Image.new("RGBA", (w, h), TRANSPARENT)
        self.px = self.img.load()

    def set(self, x: int, y: int, color: tuple[int, int, int, int]) -> None:
        if 0 <= x < self.w and 0 <= y < self.h and color[3] > 0:
            self.px[x, y] = color

    def clear_px(self, x: int, y: int) -> None:
        if 0 <= x < self.w and 0 <= y < self.h:
            self.px[x, y] = TRANSPARENT

    def rect(self, x: int, y: int, w: int, h: int, color: tuple[int, int, int, int]) -> None:
        for yy in range(y, y + h):
            for xx in range(x, x + w):
                self.set(xx, yy, color)

    def rounded_rect(self, x: int, y: int, w: int, h: int, color: tuple[int, int, int, int]) -> None:
        for yy in range(y, y + h):
            for xx in range(x, x + w):
                if (xx in (x, x + w - 1)) and (yy in (y, y + h - 1)):
                    continue
                self.set(xx, yy, color)

    def hline(self, x1: int, x2: int, y: int, color: tuple[int, int, int, int]) -> None:
        for xx in range(min(x1, x2), max(x1, x2) + 1):
            self.set(xx, y, color)

    def vline(self, x: int, y1: int, y2: int, color: tuple[int, int, int, int]) -> None:
        for yy in range(min(y1, y2), max(y1, y2) + 1):
            self.set(x, yy, color)

    def apply_outline(self, outline_color: tuple[int, int, int, int] = OUTLINE) -> None:
        src = self.img.copy()
        spx = src.load()
        for y in range(self.h):
            for x in range(self.w):
                if spx[x, y][3] == 0:
                    # 4-directional neighbor check gives crisp 16-bit silhouette
                    for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                        nx, ny = x + dx, y + dy
                        if 0 <= nx < self.w and 0 <= ny < self.h and spx[nx, ny][3] > 0:
                            self.px[x, y] = outline_color
                            break


# Shared palettes
SKIN_LIGHT = hex_rgba("#ffd5b4")
SKIN_WARM = hex_rgba("#f5be96")
SKIN_TAN = hex_rgba("#e5a57a")
SKIN_ZOMBIE_M = hex_rgba("#8cc671")
SKIN_ZOMBIE_F = hex_rgba("#a8ddb5")
WHITE = hex_rgba("#f8fafc")
OFFWHITE = hex_rgba("#e2e8f0")
BLACK = hex_rgba("#1e1b2e")
EYE_DARK = hex_rgba("#1b1429")
BLUSH = hex_rgba("#f48fb1")
STAR_GOLD = hex_rgba("#ffe042")
STAR_LIGHT = hex_rgba("#fff8b8")
SPARKLE_CYAN = hex_rgba("#5ce1e6")
SPARKLE_PINK = hex_rgba("#ff6ec7")


def draw_stun_stars(c: PixelCanvas, top_y: int) -> None:
    """Draw 3 cute orbiting pixel stars above head for stun frame."""
    sy = max(1, top_y - 3)
    # Left gold star
    c.set(8, sy + 1, STAR_GOLD)
    c.set(9, sy, STAR_GOLD)
    c.set(10, sy + 1, STAR_GOLD)
    c.set(9, sy + 2, STAR_GOLD)
    c.set(9, sy + 1, STAR_LIGHT)
    # Center bright star
    c.set(15, sy, STAR_GOLD)
    c.set(16, sy, STAR_LIGHT)
    c.set(15, sy - 1 if sy > 1 else sy + 1, STAR_GOLD)
    # Right gold star
    c.set(22, sy + 1, STAR_GOLD)
    c.set(23, sy, STAR_GOLD)
    c.set(24, sy + 1, STAR_GOLD)
    c.set(23, sy + 2, STAR_GOLD)
    c.set(23, sy + 1, STAR_LIGHT)


def draw_celebrate_sparkles(c: PixelCanvas) -> None:
    """Draw celebratory sparkles/confetti around character (sides only so tall hats stay clean)."""
    # Left sparkle
    c.set(3, 6, STAR_GOLD)
    c.set(4, 5, STAR_GOLD)
    c.set(5, 6, STAR_GOLD)
    c.set(4, 7, STAR_GOLD)
    c.set(4, 6, WHITE)
    # Right sparkle
    c.set(26, 5, SPARKLE_CYAN)
    c.set(27, 4, SPARKLE_CYAN)
    c.set(28, 5, SPARKLE_CYAN)
    c.set(27, 6, SPARKLE_CYAN)
    c.set(27, 5, WHITE)
    # Extra side confetti pixels
    c.set(5, 12, SPARKLE_PINK)
    c.set(26, 12, STAR_GOLD)
    c.set(6, 2, SPARKLE_PINK)
    c.set(25, 2, SPARKLE_CYAN)


def draw_humanoid_eyes(
    c: PixelCanvas,
    frame: int,
    dy: int,
    eye_y: int = 12,
    eye_color: tuple[int, int, int, int] = EYE_DARK,
    blush: bool = True,
    mouth_color: tuple[int, int, int, int] = hex_rgba("#c95b6b"),
    smile_always: bool = False,
) -> None:
    y = eye_y + dy
    if frame == 3:  # stun: X eyes + dizzy mouth
        # Left X
        c.set(11, y, EYE_DARK)
        c.set(13, y, EYE_DARK)
        c.set(12, y + 1, EYE_DARK)
        c.set(11, y + 2, EYE_DARK)
        c.set(13, y + 2, EYE_DARK)
        # Right X
        c.set(18, y, EYE_DARK)
        c.set(20, y, EYE_DARK)
        c.set(19, y + 1, EYE_DARK)
        c.set(18, y + 2, EYE_DARK)
        c.set(20, y + 2, EYE_DARK)
        # Dizzy O mouth
        c.rect(15, y + 3, 2, 2, mouth_color)
    elif frame == 4:  # celebrate: happy ^ ^ eyes + wide grin
        c.set(11, y + 1, EYE_DARK)
        c.set(12, y, EYE_DARK)
        c.set(13, y + 1, EYE_DARK)
        c.set(18, y + 1, EYE_DARK)
        c.set(19, y, EYE_DARK)
        c.set(20, y + 1, EYE_DARK)
        if blush:
            c.set(10, y + 2, BLUSH)
            c.set(21, y + 2, BLUSH)
        c.hline(14, 17, y + 3, mouth_color)
        c.hline(15, 16, y + 4, WHITE)
    else:  # idle / run
        # 2x2 shiny eyes
        c.rect(12, y, 2, 2, eye_color)
        c.set(12, y, WHITE)
        c.rect(18, y, 2, 2, eye_color)
        c.set(18, y, WHITE)
        if blush:
            c.set(10, y + 2, BLUSH)
            c.set(21, y + 2, BLUSH)
        if smile_always or frame in (1, 2):
            c.hline(15, 16, y + 3, mouth_color)
        else:
            c.set(15, y + 3, mouth_color)
            c.set(16, y + 3, mouth_color)


def draw_humanoid_base(
    c: PixelCanvas,
    frame: int,
    *,
    skin: tuple[int, int, int, int],
    shirt: tuple[int, int, int, int],
    pants: tuple[int, int, int, int],
    shoe: tuple[int, int, int, int],
    sleeve: tuple[int, int, int, int] | None = None,
    skirt: bool = False,
    zombie_arms: bool = False,
) -> int:
    """Draws standard chibi humanoid body, limbs, and head. Returns vertical offset dy."""
    dy = 0
    if frame in (1, 2):
        dy = -1
    elif frame == 3:
        dy = 1
    elif frame == 4:
        dy = -2

    sleeve_c = sleeve if sleeve is not None else shirt
    skin_shadow = darken(skin, 0.86)
    shirt_shadow = darken(shirt, 0.82)
    pants_shadow = darken(pants, 0.82)

    # --- LEGS & SHOES ---
    leg_y = 24 + dy
    if frame == 0 or frame == 3:  # standing
        c.rect(12, leg_y, 3, 3, pants)
        c.rect(17, leg_y, 3, 3, pants)
        c.rect(11, leg_y + 3, 4, 2, shoe)
        c.rect(17, leg_y + 3, 4, 2, shoe)
    elif frame == 1:  # run1: left leg forward-up, right leg back
        c.rect(10, leg_y, 3, 2, pants)
        c.rect(9, leg_y + 2, 4, 2, shoe)
        c.rect(18, leg_y, 3, 3, pants_shadow)
        c.rect(19, leg_y + 3, 4, 2, shoe)
    elif frame == 2:  # run2: left leg back, right leg forward-up
        c.rect(11, leg_y, 3, 3, pants_shadow)
        c.rect(9, leg_y + 3, 4, 2, shoe)
        c.rect(19, leg_y, 3, 2, pants)
        c.rect(19, leg_y + 2, 4, 2, shoe)
    elif frame == 4:  # celebrate: jumping feet apart
        c.rect(11, leg_y, 3, 3, pants)
        c.rect(18, leg_y, 3, 3, pants)
        c.rect(10, leg_y + 3, 4, 2, shoe)
        c.rect(18, leg_y + 3, 4, 2, shoe)

    # --- TORSO ---
    torso_y = 18 + dy
    c.rect(11, torso_y, 10, 6, shirt)
    c.vline(11, torso_y, torso_y + 5, shirt_shadow)
    c.vline(20, torso_y, torso_y + 5, shirt_shadow)
    c.hline(12, 19, torso_y + 5, shirt_shadow)

    if skirt:
        c.rect(10, torso_y + 4, 12, 3, pants)
        c.hline(10, 21, torso_y + 6, pants_shadow)
        c.set(13, torso_y + 5, pants_shadow)
        c.set(18, torso_y + 5, pants_shadow)
    else:
        c.rect(11, torso_y + 5, 10, 2, pants)

    # --- ARMS ---
    arm_y = 18 + dy
    if frame == 4:  # celebrate arms UP
        c.rect(8, arm_y - 4, 3, 5, sleeve_c)
        c.rect(8, arm_y - 6, 3, 2, skin)
        c.rect(21, arm_y - 4, 3, 5, sleeve_c)
        c.rect(21, arm_y - 6, 3, 2, skin)
    elif frame == 3:  # stun arms drooping/out
        c.rect(8, arm_y + 1, 3, 3, sleeve_c)
        c.rect(7, arm_y + 3, 2, 2, skin)
        c.rect(21, arm_y + 1, 3, 3, sleeve_c)
        c.rect(23, arm_y + 3, 2, 2, skin)
    elif zombie_arms:
        if frame == 1:
            c.rect(7, arm_y, 4, 2, sleeve_c)
            c.rect(5, arm_y, 2, 2, skin)
            c.rect(21, arm_y + 1, 4, 2, sleeve_c)
            c.rect(25, arm_y + 1, 2, 2, skin)
        elif frame == 2:
            c.rect(7, arm_y + 1, 4, 2, sleeve_c)
            c.rect(5, arm_y + 1, 2, 2, skin)
            c.rect(21, arm_y, 4, 2, sleeve_c)
            c.rect(25, arm_y, 2, 2, skin)
        else:
            c.rect(7, arm_y, 4, 2, sleeve_c)
            c.rect(5, arm_y + 1, 2, 2, skin)
            c.rect(21, arm_y, 4, 2, sleeve_c)
            c.rect(25, arm_y + 1, 2, 2, skin)
    elif frame == 1:  # run1 arm swing
        c.rect(8, arm_y - 1, 3, 3, sleeve_c)
        c.rect(7, arm_y - 2, 2, 2, skin)
        c.rect(21, arm_y + 1, 3, 3, sleeve_c)
        c.rect(22, arm_y + 4, 2, 2, skin)
    elif frame == 2:  # run2 arm swing
        c.rect(8, arm_y + 1, 3, 3, sleeve_c)
        c.rect(8, arm_y + 4, 2, 2, skin)
        c.rect(21, arm_y - 1, 3, 3, sleeve_c)
        c.rect(23, arm_y - 2, 2, 2, skin)
    else:  # idle
        c.rect(8, arm_y, 3, 4, sleeve_c)
        c.rect(8, arm_y + 4, 3, 2, skin)
        c.rect(21, arm_y, 3, 4, sleeve_c)
        c.rect(21, arm_y + 4, 3, 2, skin)

    # --- HEAD ---
    head_y = 7 + dy
    c.rounded_rect(10, head_y, 12, 11, skin)
    # Subtle chin/side shading
    c.hline(11, 20, head_y + 10, skin_shadow)
    c.vline(10, head_y + 3, head_y + 9, skin_shadow)
    c.vline(21, head_y + 3, head_y + 9, skin_shadow)
    # Cute ears
    c.rect(9, head_y + 5, 1, 3, skin_shadow)
    c.rect(22, head_y + 5, 1, 3, skin_shadow)

    return dy


# =====================================================================
# 21 CHARACTER DRAW FUNCTIONS
# =====================================================================

def draw_boy_student(c: PixelCanvas, frame: int) -> None:
    hair = hex_rgba("#2b2338")
    hair_hi = hex_rgba("#463b5c")
    dy = draw_humanoid_base(
        c, frame,
        skin=SKIN_WARM,
        shirt=WHITE,
        pants=hex_rgba("#9c7a4c"),  # Thai school khaki shorts!
        shoe=hex_rgba("#2b2733"),
    )
    # Shirt collar & pocket
    c.hline(13, 18, 18 + dy, OFFWHITE)
    c.set(15, 19 + dy, hex_rgba("#2563eb"))  # Thai school pin/monogram
    c.set(16, 19 + dy, hex_rgba("#2563eb"))
    # Black belt
    c.hline(11, 20, 23 + dy, hex_rgba("#231f20"))
    c.set(15, 23 + dy, hex_rgba("#d4af37"))
    # Short neat student hair
    c.rounded_rect(10, 5 + dy, 12, 5, hair)
    c.rect(9, 7 + dy, 2, 4, hair)
    c.rect(21, 7 + dy, 2, 4, hair)
    c.hline(12, 18, 6 + dy, hair_hi)
    # Little spiky bangs
    c.set(12, 10 + dy, hair)
    c.set(15, 10 + dy, hair)
    c.set(18, 10 + dy, hair)
    draw_humanoid_eyes(c, frame, dy)
    if frame == 3:
        draw_stun_stars(c, 5 + dy)
    elif frame == 4:
        draw_celebrate_sparkles(c)


def draw_boy_nerd(c: PixelCanvas, frame: int) -> None:
    hair = hex_rgba("#4e342e")
    hair_hi = hex_rgba("#6d4c41")
    vest = hex_rgba("#2e7d6b")
    dy = draw_humanoid_base(
        c, frame,
        skin=SKIN_LIGHT,
        shirt=vest,
        sleeve=WHITE,
        pants=hex_rgba("#37474f"),
        shoe=hex_rgba("#5d4037"),
    )
    # White V-neck collar + red bowtie
    c.rect(14, 18 + dy, 4, 2, WHITE)
    c.set(14, 19 + dy, hex_rgba("#e53935"))
    c.set(15, 19 + dy, hex_rgba("#ff5252"))
    c.set(16, 19 + dy, hex_rgba("#ff5252"))
    c.set(17, 19 + dy, hex_rgba("#e53935"))
    # Messy nerd hair with ahoge cowlick
    c.rounded_rect(10, 5 + dy, 12, 5, hair)
    c.rect(9, 7 + dy, 2, 5, hair)
    c.rect(21, 7 + dy, 2, 5, hair)
    c.set(15, 4 + dy, hair)
    c.set(16, 3 + dy, hair_hi)
    c.hline(12, 17, 6 + dy, hair_hi)
    draw_humanoid_eyes(c, frame, dy)
    # Big thick square glasses with glint!
    gy = 11 + dy
    glass_frame = hex_rgba("#1e293b")
    glass_lens = hex_rgba("#bae6fd")
    # Left lens frame
    c.hline(10, 14, gy, glass_frame)
    c.hline(10, 14, gy + 3, glass_frame)
    c.vline(10, gy, gy + 3, glass_frame)
    c.vline(14, gy, gy + 3, glass_frame)
    # Bridge
    c.hline(15, 16, gy + 1, glass_frame)
    # Right lens frame
    c.hline(17, 21, gy, glass_frame)
    c.hline(17, 21, gy + 3, glass_frame)
    c.vline(17, gy, gy + 3, glass_frame)
    c.vline(21, gy, gy + 3, glass_frame)
    # Glint
    c.set(11, gy + 1, glass_lens)
    c.set(18, gy + 1, glass_lens)
    if frame == 3:
        draw_stun_stars(c, 4 + dy)
    elif frame == 4:
        draw_celebrate_sparkles(c)


def draw_boy_soccer(c: PixelCanvas, frame: int) -> None:
    hair = hex_rgba("#1e1b2e")
    jersey_blue = hex_rgba("#1d4ed8")
    jersey_stripe = hex_rgba("#ef4444")
    dy = draw_humanoid_base(
        c, frame,
        skin=SKIN_TAN,
        shirt=jersey_blue,
        pants=WHITE,
        shoe=hex_rgba("#111827"),
    )
    # Vertical red jersey stripes + gold collar
    c.vline(13, 18 + dy, 22 + dy, jersey_stripe)
    c.vline(18, 18 + dy, 22 + dy, jersey_stripe)
    c.hline(14, 17, 18 + dy, hex_rgba("#facc15"))
    # White socks stripe on legs
    if frame in (0, 3, 4):
        c.hline(12, 14, 26 + dy, WHITE)
        c.hline(17, 19, 26 + dy, WHITE)
    # Spiky energetic hair
    c.rounded_rect(10, 6 + dy, 12, 4, hair)
    c.rect(9, 7 + dy, 2, 3, hair)
    c.rect(21, 7 + dy, 2, 3, hair)
    for sx in (10, 13, 16, 19):
        c.rect(sx, 4 + dy, 2, 2, hair)
    c.set(11, 5 + dy, hex_rgba("#475569"))
    c.set(17, 5 + dy, hex_rgba("#475569"))
    # Sporty white sweatband
    c.hline(10, 21, 9 + dy, WHITE)
    c.hline(14, 17, 9 + dy, jersey_stripe)
    draw_humanoid_eyes(c, frame, dy, smile_always=True)
    if frame == 3:
        draw_stun_stars(c, 4 + dy)
    elif frame == 4:
        draw_celebrate_sparkles(c)


def draw_boy_chef(c: PixelCanvas, frame: int) -> None:
    hat_c = WHITE
    hat_sh = hex_rgba("#cbd5e1")
    dy = draw_humanoid_base(
        c, frame,
        skin=SKIN_WARM,
        shirt=WHITE,
        pants=hex_rgba("#334155"),
        shoe=hex_rgba("#1e293b"),
    )
    # Double-breasted chef buttons + red neckerchief
    c.hline(13, 18, 18 + dy, hex_rgba("#dc2626"))
    c.rect(15, 19 + dy, 2, 2, hex_rgba("#ef4444"))
    c.set(13, 20 + dy, BLACK)
    c.set(13, 22 + dy, BLACK)
    c.set(18, 20 + dy, BLACK)
    c.set(18, 22 + dy, BLACK)
    # Side hair peeks under toque
    c.rect(9, 9 + dy, 2, 3, hex_rgba("#4a2c1d"))
    c.rect(21, 9 + dy, 2, 3, hex_rgba("#4a2c1d"))
    # Tall puffy chef hat (toque)
    c.rect(10, 7 + dy, 12, 3, hat_sh)
    c.hline(10, 21, 8 + dy, hat_c)
    c.rounded_rect(9, 2 + dy, 14, 6, hat_c)
    c.vline(13, 3 + dy, 6 + dy, hat_sh)
    c.vline(18, 3 + dy, 6 + dy, hat_sh)
    draw_humanoid_eyes(c, frame, dy, eye_y=12, smile_always=True)
    # Cute little chef mustache!
    if frame != 3:
        c.hline(13, 18, 15 + dy, hex_rgba("#4a2c1d"))
        c.set(12, 14 + dy, hex_rgba("#4a2c1d"))
        c.set(19, 14 + dy, hex_rgba("#4a2c1d"))
    if frame == 3:
        draw_stun_stars(c, 3 + dy)
    elif frame == 4:
        draw_celebrate_sparkles(c)


def draw_boy_ninja(c: PixelCanvas, frame: int) -> None:
    suit = hex_rgba("#1e2436")
    suit_hi = hex_rgba("#334155")
    band = hex_rgba("#ef4444")
    dy = draw_humanoid_base(
        c, frame,
        skin=SKIN_WARM,
        shirt=suit,
        pants=suit,
        shoe=hex_rgba("#0f172a"),
    )
    # Ninja sash + kunai strap
    c.hline(11, 20, 22 + dy, band)
    c.set(13, 19 + dy, suit_hi)
    c.set(14, 20 + dy, suit_hi)
    c.set(15, 21 + dy, hex_rgba("#94a3b8"))
    # Ninja hood covering entire head except eye slit!
    c.rounded_rect(10, 6 + dy, 12, 12, suit)
    c.hline(12, 19, 7 + dy, suit_hi)
    # Skin eye opening
    c.rect(11, 11 + dy, 10, 4, SKIN_WARM)
    # Red ninja headband with fluttering tail!
    c.hline(10, 21, 9 + dy, band)
    c.hline(10, 21, 10 + dy, darken(band, 0.8))
    tail_y = 9 + dy + (1 if frame == 2 else 0)
    c.rect(22, tail_y, 3, 2, band)
    c.rect(25, tail_y + 1, 2, 1, darken(band, 0.85))
    # Intense ninja eyes inside slit
    ey = 12 + dy
    if frame == 3:
        c.set(12, ey, EYE_DARK)
        c.set(13, ey + 1, EYE_DARK)
        c.set(13, ey, EYE_DARK)
        c.set(18, ey, EYE_DARK)
        c.set(19, ey + 1, EYE_DARK)
        c.set(19, ey, EYE_DARK)
    elif frame == 4:
        c.set(12, ey + 1, EYE_DARK)
        c.set(13, ey, EYE_DARK)
        c.set(14, ey + 1, EYE_DARK)
        c.set(17, ey + 1, EYE_DARK)
        c.set(18, ey, EYE_DARK)
        c.set(19, ey + 1, EYE_DARK)
    else:
        c.rect(12, ey, 2, 2, EYE_DARK)
        c.set(13, ey, hex_rgba("#38bdf8"))
        c.rect(18, ey, 2, 2, EYE_DARK)
        c.set(18, ey, hex_rgba("#38bdf8"))
    if frame == 3:
        draw_stun_stars(c, 5 + dy)
    elif frame == 4:
        draw_celebrate_sparkles(c)


def draw_girl_student(c: PixelCanvas, frame: int) -> None:
    hair = hex_rgba("#271d30")
    hair_hi = hex_rgba("#4a385c")
    navy = hex_rgba("#1e3a8a")
    dy = draw_humanoid_base(
        c, frame,
        skin=SKIN_LIGHT,
        shirt=WHITE,
        pants=navy,
        shoe=hex_rgba("#1e1b2e"),
        skirt=True,
    )
    # Sailor/Thai student bow tie
    c.hline(13, 18, 18 + dy, navy)
    c.rect(15, 19 + dy, 2, 2, hex_rgba("#3b82f6"))
    # White ankle socks
    if frame in (0, 3, 4):
        c.hline(12, 14, 26 + dy, WHITE)
        c.hline(17, 19, 26 + dy, WHITE)
    # Cute bob hair + pigtails + white hairbow
    c.rounded_rect(10, 5 + dy, 12, 5, hair)
    c.rect(8, 7 + dy, 3, 9, hair)
    c.rect(21, 7 + dy, 3, 9, hair)
    c.hline(12, 19, 6 + dy, hair_hi)
    c.set(13, 10 + dy, hair)
    c.set(18, 10 + dy, hair)
    # Cute white school ribbon on top-left
    c.rect(10, 5 + dy, 3, 2, WHITE)
    c.set(11, 5 + dy, hex_rgba("#93c5fd"))
    draw_humanoid_eyes(c, frame, dy)
    if frame == 3:
        draw_stun_stars(c, 5 + dy)
    elif frame == 4:
        draw_celebrate_sparkles(c)


def draw_girl_idol(c: PixelCanvas, frame: int) -> None:
    hair = hex_rgba("#ff5ca8")
    hair_hi = hex_rgba("#ff9ed2")
    dress = hex_rgba("#ec4899")
    gold = hex_rgba("#fde047")
    dy = draw_humanoid_base(
        c, frame,
        skin=SKIN_LIGHT,
        shirt=dress,
        sleeve=WHITE,
        pants=hex_rgba("#f472b6"),
        shoe=WHITE,
        skirt=True,
    )
    # Frilly idol dress trim + gold star emblem
    c.hline(10, 21, 24 + dy, WHITE)
    c.rect(15, 19 + dy, 2, 2, gold)
    c.hline(12, 19, 18 + dy, WHITE)
    # Flowing vibrant pink twintails!
    c.rounded_rect(10, 5 + dy, 12, 5, hair)
    c.hline(12, 19, 6 + dy, hair_hi)
    # Side twintails bouncing
    tw_shift = 1 if frame in (1, 4) else 0
    c.rect(6, 8 + dy - tw_shift, 4, 10, hair)
    c.vline(7, 9 + dy - tw_shift, 16 + dy - tw_shift, hair_hi)
    c.rect(22, 8 + dy - tw_shift, 4, 10, hair)
    c.vline(24, 9 + dy - tw_shift, 16 + dy - tw_shift, hair_hi)
    # Gold star hair clips
    c.rect(9, 7 + dy, 2, 2, gold)
    c.rect(21, 7 + dy, 2, 2, gold)
    draw_humanoid_eyes(c, frame, dy, eye_color=hex_rgba("#7e22ce"), smile_always=True)
    if frame == 3:
        draw_stun_stars(c, 5 + dy)
    elif frame == 4:
        draw_celebrate_sparkles(c)


def draw_girl_witch(c: PixelCanvas, frame: int) -> None:
    hat = hex_rgba("#4c1d95")
    hat_hi = hex_rgba("#7c3aed")
    hair = hex_rgba("#c084fc")
    gold = hex_rgba("#facc15")
    dy = draw_humanoid_base(
        c, frame,
        skin=SKIN_LIGHT,
        shirt=hex_rgba("#5b21b6"),
        pants=hex_rgba("#3b0764"),
        shoe=hex_rgba("#1e1b2e"),
        skirt=True,
    )
    # Starry cape trim
    c.hline(10, 21, 24 + dy, gold)
    c.set(15, 20 + dy, gold)
    c.set(16, 20 + dy, gold)
    # Lavender hair flowing down sides
    c.rect(8, 9 + dy, 3, 9, hair)
    c.rect(21, 9 + dy, 3, 9, hair)
    c.hline(11, 20, 9 + dy, hair)
    # Iconic pointed witch hat!
    c.hline(6, 25, 8 + dy, hat)
    c.hline(7, 24, 7 + dy, hat_hi)
    c.rect(10, 5 + dy, 12, 3, hat)
    c.hline(10, 21, 6 + dy, hex_rgba("#ec4899"))  # ribbon band
    c.rect(15, 5 + dy, 2, 2, gold)  # gold buckle
    c.rect(12, 3 + dy, 8, 2, hat)
    c.rect(14, 1 + dy, 5, 2, hat)
    c.set(18, 1 + dy, hat_hi)  # bent tip
    draw_humanoid_eyes(c, frame, dy, eye_color=hex_rgba("#9333ea"))
    if frame == 3:
        draw_stun_stars(c, 3 + dy)
    elif frame == 4:
        draw_celebrate_sparkles(c)


def draw_girl_athlete(c: PixelCanvas, frame: int) -> None:
    hair = hex_rgba("#3e2723")
    teal = hex_rgba("#0d9488")
    orange = hex_rgba("#f97316")
    dy = draw_humanoid_base(
        c, frame,
        skin=SKIN_TAN,
        shirt=teal,
        sleeve=WHITE,
        pants=hex_rgba("#115e59"),
        shoe=orange,
    )
    # Tracksuit white stripes + sport number badge
    c.hline(11, 20, 19 + dy, WHITE)
    c.rect(15, 20 + dy, 2, 2, hex_rgba("#fde047"))
    # High energetic ponytail!
    c.rounded_rect(10, 5 + dy, 12, 5, hair)
    c.rect(9, 7 + dy, 2, 4, hair)
    c.rect(21, 7 + dy, 2, 4, hair)
    # Ponytail bun + tail on top-right
    c.rect(19, 3 + dy, 3, 2, orange)  # scrunchie
    c.rect(21, 3 + dy, 4, 4, hair)
    c.rect(24, 6 + dy + (1 if frame == 1 else 0), 3, 4, hair)
    # Bright orange sporty headband
    c.hline(10, 21, 8 + dy, orange)
    c.hline(12, 19, 8 + dy, hex_rgba("#fb923c"))
    draw_humanoid_eyes(c, frame, dy, smile_always=True)
    if frame == 3:
        draw_stun_stars(c, 4 + dy)
    elif frame == 4:
        draw_celebrate_sparkles(c)


def draw_girl_cat(c: PixelCanvas, frame: int) -> None:
    hair = hex_rgba("#7c4a2d")
    hair_hi = hex_rgba("#a1623e")
    hoodie = hex_rgba("#f59e0b")
    pink = hex_rgba("#f472b6")
    dy = draw_humanoid_base(
        c, frame,
        skin=SKIN_LIGHT,
        shirt=hoodie,
        pants=hex_rgba("#3b2f2f"),
        shoe=hex_rgba("#fbbf24"),
        skirt=True,
    )
    # Cute cat tail peeking behind!
    tail_y = 22 + dy + (-1 if frame in (1, 4) else 0)
    c.rect(22, tail_y, 3, 2, hair)
    c.rect(24, tail_y - 2, 2, 3, hair)
    c.set(25, tail_y - 2, hex_rgba("#fde68a"))
    # Bell collar + paw pocket on hoodie
    c.hline(13, 18, 18 + dy, hex_rgba("#ef4444"))
    c.rect(15, 19 + dy, 2, 2, hex_rgba("#fde047"))
    # Fluffy hair + big adorable CAT EARS!
    c.rounded_rect(10, 6 + dy, 12, 4, hair)
    c.rect(8, 8 + dy, 3, 9, hair)
    c.rect(21, 8 + dy, 3, 9, hair)
    c.hline(12, 19, 7 + dy, hair_hi)
    # Left cat ear
    c.rect(9, 4 + dy, 4, 3, hair)
    c.rect(10, 3 + dy, 2, 1, hair)
    c.rect(10, 5 + dy, 2, 2, pink)
    # Right cat ear
    c.rect(19, 4 + dy, 4, 3, hair)
    c.rect(20, 3 + dy, 2, 1, hair)
    c.rect(20, 5 + dy, 2, 2, pink)
    draw_humanoid_eyes(c, frame, dy, eye_color=hex_rgba("#15803d"), smile_always=True)
    if frame == 3:
        draw_stun_stars(c, 3 + dy)
    elif frame == 4:
        draw_celebrate_sparkles(c)


# --- ANIMALS (5) ---

def draw_pet_cat(c: PixelCanvas, frame: int) -> None:
    orange = hex_rgba("#fb923c")
    stripe = hex_rgba("#c2410c")
    cream = hex_rgba("#fff7ed")
    pink = hex_rgba("#f472b6")

    dy = -1 if frame in (1, 2) else (1 if frame == 3 else (-2 if frame == 4 else 0))

    # Tail
    ty = 21 + dy + (-1 if frame in (1, 4) else 0)
    c.rect(22, ty, 3, 2, orange)
    c.rect(24, ty - 3, 2, 4, orange)
    c.set(24, ty - 3, cream)

    # Legs/paws
    ly = 24 + dy
    if frame == 1:
        c.rect(10, ly, 4, 3, orange)
        c.rect(10, ly + 2, 4, 1, cream)
        c.rect(18, ly + 1, 4, 3, stripe)
    elif frame == 2:
        c.rect(10, ly + 1, 4, 3, stripe)
        c.rect(18, ly, 4, 3, orange)
        c.rect(18, ly + 2, 4, 1, cream)
    else:
        c.rect(11, ly, 4, 4, orange)
        c.rect(11, ly + 3, 4, 1, cream)
        c.rect(17, ly, 4, 4, orange)
        c.rect(17, ly + 3, 4, 1, cream)

    # Chubby cat body + white belly
    c.rounded_rect(10, 17 + dy, 12, 8, orange)
    c.rounded_rect(13, 19 + dy, 6, 5, cream)

    # Paws / Arms
    if frame == 4:
        c.rect(7, 13 + dy, 3, 5, orange)
        c.rect(7, 12 + dy, 3, 2, cream)
        c.rect(22, 13 + dy, 3, 5, orange)
        c.rect(22, 12 + dy, 3, 2, cream)
    elif frame == 1:
        c.rect(7, 17 + dy, 3, 3, orange)
        c.rect(22, 19 + dy, 3, 3, orange)
    elif frame == 2:
        c.rect(7, 19 + dy, 3, 3, orange)
        c.rect(22, 17 + dy, 3, 3, orange)
    else:
        c.rect(8, 18 + dy, 3, 4, orange)
        c.rect(21, 18 + dy, 3, 4, orange)

    # Round cat head
    c.rounded_rect(9, 7 + dy, 14, 11, orange)
    # Pointy cat ears
    c.rect(9, 4 + dy, 4, 4, orange)
    c.rect(10, 3 + dy, 2, 1, orange)
    c.rect(10, 5 + dy, 2, 2, pink)
    c.rect(19, 4 + dy, 4, 4, orange)
    c.rect(20, 3 + dy, 2, 1, orange)
    c.rect(20, 5 + dy, 2, 2, pink)
    # Forehead tabby stripes
    c.vline(14, 7 + dy, 9 + dy, stripe)
    c.vline(16, 7 + dy, 9 + dy, stripe)
    c.vline(18, 7 + dy, 9 + dy, stripe)
    # Cheek stripes
    c.hline(9, 10, 13 + dy, stripe)
    c.hline(21, 22, 13 + dy, stripe)
    # Cream muzzle + pink nose
    c.rounded_rect(12, 13 + dy, 8, 4, cream)
    c.rect(15, 13 + dy, 2, 1, pink)
    # Eyes
    draw_humanoid_eyes(c, frame, dy, eye_y=11, blush=False, mouth_color=stripe)
    if frame == 3:
        draw_stun_stars(c, 3 + dy)
    elif frame == 4:
        draw_celebrate_sparkles(c)


def draw_pet_shiba(c: PixelCanvas, frame: int) -> None:
    gold = hex_rgba("#e59a38")
    gold_sh = hex_rgba("#c07621")
    cream = hex_rgba("#fffbeb")
    red = hex_rgba("#dc2626")

    dy = -1 if frame in (1, 2) else (1 if frame == 3 else (-2 if frame == 4 else 0))

    # Curled fluffy Shiba tail!
    c.rounded_rect(22, 19 + dy, 4, 4, gold)
    c.rect(23, 20 + dy, 2, 2, cream)

    # Legs
    ly = 24 + dy
    if frame == 1:
        c.rect(10, ly, 4, 3, gold)
        c.rect(10, ly + 2, 4, 1, cream)
        c.rect(18, ly + 1, 4, 3, gold_sh)
    elif frame == 2:
        c.rect(10, ly + 1, 4, 3, gold_sh)
        c.rect(18, ly, 4, 3, gold)
        c.rect(18, ly + 2, 4, 1, cream)
    else:
        c.rect(11, ly, 4, 4, gold)
        c.rect(11, ly + 3, 4, 1, cream)
        c.rect(17, ly, 4, 4, gold)
        c.rect(17, ly + 3, 4, 1, cream)

    # Body + cream belly + red bandana/collar + gold bell
    c.rounded_rect(10, 17 + dy, 12, 8, gold)
    c.rounded_rect(13, 19 + dy, 6, 5, cream)
    c.hline(11, 20, 18 + dy, red)
    c.rect(15, 19 + dy, 2, 2, STAR_GOLD)

    # Arms
    if frame == 4:
        c.rect(7, 13 + dy, 3, 5, gold)
        c.rect(7, 12 + dy, 3, 2, cream)
        c.rect(22, 13 + dy, 3, 5, gold)
        c.rect(22, 12 + dy, 3, 2, cream)
    elif frame == 1:
        c.rect(7, 17 + dy, 3, 3, gold)
        c.rect(22, 19 + dy, 3, 3, gold)
    elif frame == 2:
        c.rect(7, 19 + dy, 3, 3, gold)
        c.rect(22, 17 + dy, 3, 3, gold)
    else:
        c.rect(8, 18 + dy, 3, 4, gold)
        c.rect(21, 18 + dy, 3, 4, gold)

    # Wide fluffy Shiba head + cream cheeks!
    c.rounded_rect(9, 7 + dy, 14, 11, gold)
    c.rect(10, 13 + dy, 12, 5, cream)
    c.rect(13, 11 + dy, 6, 3, cream)
    # Iconic white Shiba eyebrow dots!
    c.rect(12, 9 + dy, 2, 1, cream)
    c.rect(18, 9 + dy, 2, 1, cream)
    # Pointy Shiba ears
    c.rect(9, 4 + dy, 4, 4, gold)
    c.rect(10, 3 + dy, 2, 1, gold)
    c.rect(10, 5 + dy, 2, 2, cream)
    c.rect(19, 4 + dy, 4, 4, gold)
    c.rect(20, 3 + dy, 2, 1, gold)
    c.rect(20, 5 + dy, 2, 2, cream)
    # Black dog nose
    c.rect(15, 13 + dy, 2, 2, BLACK)
    draw_humanoid_eyes(c, frame, dy, eye_y=11, blush=True, mouth_color=hex_rgba("#7c2d12"))
    if frame == 3:
        draw_stun_stars(c, 3 + dy)
    elif frame == 4:
        draw_celebrate_sparkles(c)


def draw_pet_capybara(c: PixelCanvas, frame: int) -> None:
    brown = hex_rgba("#8d5b3e")
    brown_dark = hex_rgba("#653d28")
    brown_light = hex_rgba("#b07b58")
    yuzu = hex_rgba("#ff8c00")
    leaf = hex_rgba("#22c55e")

    dy = -1 if frame in (1, 2) else (1 if frame == 3 else (-2 if frame == 4 else 0))

    # Stubby legs
    ly = 24 + dy
    if frame == 1:
        c.rect(10, ly, 4, 3, brown_dark)
        c.rect(18, ly + 1, 4, 3, brown_dark)
    elif frame == 2:
        c.rect(10, ly + 1, 4, 3, brown_dark)
        c.rect(18, ly, 4, 3, brown_dark)
    else:
        c.rect(11, ly, 4, 4, brown_dark)
        c.rect(17, ly, 4, 4, brown_dark)

    # Plump pear-shaped capybara body
    c.rounded_rect(9, 17 + dy, 14, 8, brown)
    c.rounded_rect(12, 19 + dy, 8, 5, brown_light)

    # Little arms
    if frame == 4:
        c.rect(6, 14 + dy, 3, 4, brown)
        c.rect(23, 14 + dy, 3, 4, brown)
    else:
        c.rect(7, 19 + dy, 3, 3, brown)
        c.rect(22, 19 + dy, 3, 3, brown)

    # Distinct boxy/wide chill capybara head
    c.rounded_rect(8, 8 + dy, 16, 10, brown)
    # Tiny rounded ears on top sides
    c.rect(8, 7 + dy, 3, 2, brown_dark)
    c.rect(21, 7 + dy, 3, 2, brown_dark)
    # Big snout patch
    c.rounded_rect(12, 13 + dy, 8, 5, brown_dark)
    c.set(14, 14 + dy, BLACK)
    c.set(17, 14 + dy, BLACK)
    c.hline(15, 16, 16 + dy, BLACK)

    # Ultra-chill horizontal zen capybara eyes!
    ey = 11 + dy
    if frame == 3:
        c.set(10, ey, EYE_DARK)
        c.set(12, ey, EYE_DARK)
        c.set(11, ey + 1, EYE_DARK)
        c.set(19, ey, EYE_DARK)
        c.set(21, ey, EYE_DARK)
        c.set(20, ey + 1, EYE_DARK)
    elif frame == 4:
        c.hline(10, 12, ey, EYE_DARK)
        c.set(11, ey - 1, EYE_DARK)
        c.hline(19, 21, ey, EYE_DARK)
        c.set(20, ey - 1, EYE_DARK)
        c.set(9, ey + 1, BLUSH)
        c.set(22, ey + 1, BLUSH)
    else:
        # Iconic sleepy half-closed lines
        c.hline(10, 12, ey, EYE_DARK)
        c.hline(19, 21, ey, EYE_DARK)
        c.set(11, ey + 1, EYE_DARK)
        c.set(20, ey + 1, EYE_DARK)

    # Iconic Yuzu / Tangerine balanced on head!
    oy = 4 + dy + (-1 if frame == 4 else (1 if frame == 3 else 0))
    ox = 14 + (2 if frame == 3 else 0)
    c.rounded_rect(ox, oy, 4, 4, yuzu)
    c.set(ox + 1, oy + 1, hex_rgba("#fde047"))
    c.set(ox + 2, oy - 1, leaf)
    c.set(ox + 3, oy - 1, leaf)

    if frame == 3:
        draw_stun_stars(c, 3 + dy)
    elif frame == 4:
        draw_celebrate_sparkles(c)


def draw_pet_duck(c: PixelCanvas, frame: int) -> None:
    yellow = hex_rgba("#fde047")
    yellow_sh = hex_rgba("#eab308")
    yellow_hi = hex_rgba("#fef9c3")
    bill = hex_rgba("#f97316")
    bill_sh = hex_rgba("#ea580c")

    dy = -1 if frame in (1, 2) else (1 if frame == 3 else (-2 if frame == 4 else 0))

    # Orange webbed feet!
    ly = 25 + dy
    if frame == 1:
        c.rect(9, ly, 5, 2, bill)
        c.rect(18, ly + 1, 5, 2, bill_sh)
    elif frame == 2:
        c.rect(9, ly + 1, 5, 2, bill_sh)
        c.rect(18, ly, 5, 2, bill)
    else:
        c.rect(10, ly, 5, 3, bill)
        c.rect(17, ly, 5, 3, bill)

    # Plump duck body
    c.rounded_rect(9, 17 + dy, 14, 9, yellow)
    c.hline(11, 20, 24 + dy, yellow_sh)
    c.rounded_rect(12, 19 + dy, 8, 5, yellow_hi)

    # Flappy wings!
    if frame == 4:
        c.rect(5, 13 + dy, 4, 5, yellow)
        c.rect(23, 13 + dy, 4, 5, yellow)
    elif frame == 1:
        c.rect(5, 16 + dy, 4, 4, yellow)
        c.rect(23, 19 + dy, 4, 4, yellow_sh)
    elif frame == 2:
        c.rect(5, 19 + dy, 4, 4, yellow_sh)
        c.rect(23, 16 + dy, 4, 4, yellow)
    else:
        c.rect(6, 18 + dy, 3, 5, yellow_sh)
        c.rect(23, 18 + dy, 3, 5, yellow_sh)

    # Round duck head + cute feather tuft on top
    c.rounded_rect(10, 7 + dy, 12, 11, yellow)
    c.hline(12, 18, 8 + dy, yellow_hi)
    c.rect(14, 5 + dy, 2, 2, yellow)
    c.set(16, 4 + dy, yellow)
    c.set(17, 5 + dy, yellow)

    # Eyes
    ey = 11 + dy
    if frame == 3:
        c.set(11, ey, EYE_DARK)
        c.set(13, ey, EYE_DARK)
        c.set(12, ey + 1, EYE_DARK)
        c.set(18, ey, EYE_DARK)
        c.set(20, ey, EYE_DARK)
        c.set(19, ey + 1, EYE_DARK)
    elif frame == 4:
        c.set(11, ey + 1, EYE_DARK)
        c.set(12, ey, EYE_DARK)
        c.set(13, ey + 1, EYE_DARK)
        c.set(18, ey + 1, EYE_DARK)
        c.set(19, ey, EYE_DARK)
        c.set(20, ey + 1, EYE_DARK)
    else:
        c.rect(11, ey, 2, 2, EYE_DARK)
        c.set(11, ey, WHITE)
        c.rect(19, ey, 2, 2, EYE_DARK)
        c.set(19, ey, WHITE)
    c.set(10, ey + 2, BLUSH)
    c.set(21, ey + 2, BLUSH)

    # Big bright orange duck bill!
    c.rounded_rect(12, 13 + dy, 8, 4, bill)
    c.hline(13, 18, 16 + dy, bill_sh)
    if frame == 4:
        c.hline(14, 17, 15 + dy, hex_rgba("#7c2d12"))

    if frame == 3:
        draw_stun_stars(c, 4 + dy)
    elif frame == 4:
        draw_celebrate_sparkles(c)


def draw_pet_hippo(c: PixelCanvas, frame: int) -> None:
    """Cute rosy Moo-Deng pygmy hippo!"""
    body = hex_rgba("#9a7b8c")
    body_dark = hex_rgba("#705566")
    snout = hex_rgba("#c99eb3")
    pink = hex_rgba("#f9a8d4")
    gloss = hex_rgba("#f5e6ef")

    dy = -1 if frame in (1, 2) else (1 if frame == 3 else (-2 if frame == 4 else 0))

    # Chubby stubby hippo legs
    ly = 24 + dy
    if frame == 1:
        c.rect(9, ly, 5, 3, body_dark)
        c.rect(18, ly + 1, 5, 3, body_dark)
    elif frame == 2:
        c.rect(9, ly + 1, 5, 3, body_dark)
        c.rect(18, ly, 5, 3, body_dark)
    else:
        c.rect(10, ly, 5, 4, body_dark)
        c.rect(17, ly, 5, 4, body_dark)

    # Super round glossy pygmy hippo body
    c.rounded_rect(8, 17 + dy, 16, 8, body)
    c.rounded_rect(11, 19 + dy, 10, 5, snout)
    # Glossy wet Moo-Deng shine!
    c.set(10, 18 + dy, gloss)
    c.set(11, 18 + dy, gloss)

    # Stubby little arms
    if frame == 4:
        c.rect(5, 14 + dy, 3, 4, body)
        c.rect(24, 14 + dy, 3, 4, body)
    else:
        c.rect(6, 19 + dy, 3, 3, body)
        c.rect(23, 19 + dy, 3, 3, body)

    # Round head + tiny round ears + big rosy snout
    c.rounded_rect(9, 7 + dy, 14, 11, body)
    c.rect(9, 5 + dy, 3, 3, body)
    c.set(10, 6 + dy, pink)
    c.rect(20, 5 + dy, 3, 3, body)
    c.set(21, 6 + dy, pink)
    # Shiny glossy highlight on forehead
    c.hline(12, 15, 8 + dy, gloss)
    # Big adorable wide snout + nostrils
    c.rounded_rect(8, 13 + dy, 16, 6, snout)
    c.rect(11, 14 + dy, 2, 2, body_dark)
    c.rect(19, 14 + dy, 2, 2, body_dark)
    # Rosy cheeks
    c.rect(9, 15 + dy, 2, 2, pink)
    c.rect(21, 15 + dy, 2, 2, pink)
    # Open happy/chomp mouth in celebrate
    if frame == 4:
        c.rect(13, 16 + dy, 6, 2, hex_rgba("#be185d"))
        c.set(14, 16 + dy, WHITE)
        c.set(17, 16 + dy, WHITE)
    else:
        c.hline(14, 17, 17 + dy, body_dark)

    # Eyes
    ey = 10 + dy
    if frame == 3:
        c.set(11, ey, EYE_DARK)
        c.set(13, ey, EYE_DARK)
        c.set(12, ey + 1, EYE_DARK)
        c.set(18, ey, EYE_DARK)
        c.set(20, ey, EYE_DARK)
        c.set(19, ey + 1, EYE_DARK)
    elif frame == 4:
        c.set(11, ey + 1, EYE_DARK)
        c.set(12, ey, EYE_DARK)
        c.set(13, ey + 1, EYE_DARK)
        c.set(18, ey + 1, EYE_DARK)
        c.set(19, ey, EYE_DARK)
        c.set(20, ey + 1, EYE_DARK)
    else:
        c.rect(11, ey, 2, 2, EYE_DARK)
        c.set(11, ey, WHITE)
        c.rect(19, ey, 2, 2, EYE_DARK)
        c.set(19, ey, WHITE)

    if frame == 3:
        draw_stun_stars(c, 4 + dy)
    elif frame == 4:
        draw_celebrate_sparkles(c)


# --- SPECIAL (6) ---

def draw_sp_skeleton(c: PixelCanvas, frame: int) -> None:
    bone = hex_rgba("#f1f5f9")
    bone_sh = hex_rgba("#cbd5e1")
    dark = hex_rgba("#1e1b2e")

    dy = -1 if frame in (1, 2) else (1 if frame == 3 else (-2 if frame == 4 else 0))

    # Bony legs
    ly = 23 + dy
    if frame == 1:
        c.rect(11, ly, 2, 4, bone)
        c.rect(9, ly + 3, 4, 2, bone_sh)
        c.rect(18, ly + 1, 2, 4, bone_sh)
        c.rect(19, ly + 4, 4, 2, bone_sh)
    elif frame == 2:
        c.rect(11, ly + 1, 2, 4, bone_sh)
        c.rect(9, ly + 4, 4, 2, bone_sh)
        c.rect(18, ly, 2, 4, bone)
        c.rect(19, ly + 3, 4, 2, bone_sh)
    else:
        c.rect(12, ly, 2, 5, bone)
        c.rect(11, ly + 4, 4, 2, bone_sh)
        c.rect(18, ly, 2, 5, bone)
        c.rect(17, ly + 4, 4, 2, bone_sh)

    # Ribcage torso
    ty = 17 + dy
    c.rect(12, ty, 8, 6, dark)
    c.vline(15, ty, ty + 6, bone)
    c.vline(16, ty, ty + 6, bone_sh)
    for ry in (ty + 1, ty + 3, ty + 5):
        c.hline(12, 19, ry, bone)
    # Pelvis
    c.hline(12, 19, ty + 6, bone_sh)

    # Bony arms
    if frame == 4:
        c.rect(8, ty - 5, 2, 6, bone)
        c.rect(7, ty - 6, 3, 2, bone)
        c.rect(22, ty - 5, 2, 6, bone)
        c.rect(22, ty - 6, 3, 2, bone)
    elif frame == 1:
        c.rect(8, ty, 3, 2, bone)
        c.rect(21, ty + 2, 3, 2, bone_sh)
    elif frame == 2:
        c.rect(8, ty + 2, 3, 2, bone_sh)
        c.rect(21, ty, 3, 2, bone)
    else:
        c.rect(9, ty + 1, 2, 5, bone)
        c.rect(21, ty + 1, 2, 5, bone)

    # Skull!
    hy = 6 + dy
    c.rounded_rect(10, hy, 12, 9, bone)
    c.rect(12, hy + 8, 8, 3, bone)
    c.hline(11, 20, hy + 1, WHITE)
    # Hollow eye sockets
    c.rect(11, hy + 4, 3, 3, dark)
    c.rect(18, hy + 4, 3, 3, dark)
    if frame == 4:
        # Sparkling golden eyes in celebrate!
        c.set(12, hy + 5, STAR_GOLD)
        c.set(19, hy + 5, STAR_GOLD)
    elif frame == 3:
        # Spinning dizzy dot
        c.set(12, hy + 4, STAR_GOLD)
        c.set(19, hy + 6, STAR_GOLD)
    # Nose cavity
    c.rect(15, hy + 7, 2, 1, dark)
    # Teeth!
    if frame == 3:
        # Rattling dropped jaw
        c.rect(13, hy + 9, 6, 2, dark)
        c.set(14, hy + 9, bone)
        c.set(17, hy + 9, bone)
    else:
        c.set(13, hy + 9, dark)
        c.set(15, hy + 9, dark)
        c.set(17, hy + 9, dark)
        c.set(19, hy + 9, dark)

    if frame == 3:
        draw_stun_stars(c, 5 + dy)
    elif frame == 4:
        draw_celebrate_sparkles(c)


def draw_sp_zombie_m(c: PixelCanvas, frame: int) -> None:
    hair = hex_rgba("#292524")
    suit = hex_rgba("#475569")
    tie = hex_rgba("#dc2626")
    dy = draw_humanoid_base(
        c, frame,
        skin=SKIN_ZOMBIE_M,
        shirt=suit,
        pants=hex_rgba("#334155"),
        shoe=hex_rgba("#1e293b"),
        zombie_arms=True,
    )
    # Torn white shirt & crooked red tie
    c.rect(14, 18 + dy, 4, 4, OFFWHITE)
    c.rect(15, 19 + dy, 2, 4, tie)
    c.set(16, 23 + dy, tie)
    # Messy dark zombie hair
    c.rounded_rect(10, 5 + dy, 12, 4, hair)
    c.set(11, 4 + dy, hair)
    c.set(17, 4 + dy, hair)
    c.set(20, 4 + dy, hair)
    c.rect(9, 7 + dy, 2, 3, hair)
    c.rect(21, 7 + dy, 2, 3, hair)
    # Cute stitch scar on cheek
    c.hline(19, 20, 15 + dy, hex_rgba("#3f6212"))
    # Goofy zombie eyes (one bigger/goofy)
    ey = 11 + dy
    if frame == 3:
        draw_humanoid_eyes(c, frame, dy, eye_y=11, blush=False, mouth_color=hex_rgba("#365314"))
    elif frame == 4:
        draw_humanoid_eyes(c, frame, dy, eye_y=11, blush=False, mouth_color=hex_rgba("#365314"))
    else:
        c.rect(11, ey, 3, 3, hex_rgba("#fef08a"))
        c.set(12, ey + 1, EYE_DARK)
        c.rect(18, ey + 1, 2, 2, hex_rgba("#fef08a"))
        c.set(18, ey + 1, EYE_DARK)
        c.hline(14, 17, ey + 4, hex_rgba("#365314"))
        c.set(15, ey + 4, WHITE)  # single tooth!
    if frame == 3:
        draw_stun_stars(c, 4 + dy)
    elif frame == 4:
        draw_celebrate_sparkles(c)


def draw_sp_zombie_f(c: PixelCanvas, frame: int) -> None:
    hair = hex_rgba("#4c1d95")
    hair_hi = hex_rgba("#7c3aed")
    dress = hex_rgba("#0f766e")
    bow = hex_rgba("#f43f5e")
    dy = draw_humanoid_base(
        c, frame,
        skin=SKIN_ZOMBIE_F,
        shirt=dress,
        pants=hex_rgba("#115e59"),
        shoe=hex_rgba("#1e1b2e"),
        skirt=True,
        zombie_arms=True,
    )
    # Tattered hem & bandage accent
    c.set(11, 24 + dy, OFFWHITE)
    c.set(19, 24 + dy, OFFWHITE)
    c.rect(14, 19 + dy, 4, 2, hex_rgba("#fda4af"))
    # Long messy purple hair + red hair ribbon!
    c.rounded_rect(10, 5 + dy, 12, 5, hair)
    c.rect(8, 7 + dy, 3, 10, hair)
    c.rect(21, 7 + dy, 3, 10, hair)
    c.hline(12, 18, 6 + dy, hair_hi)
    c.rect(18, 4 + dy, 4, 2, bow)
    c.set(19, 5 + dy, WHITE)
    # Goofy cute zombie eyes
    ey = 11 + dy
    if frame in (3, 4):
        draw_humanoid_eyes(c, frame, dy, eye_y=11, blush=True, mouth_color=hex_rgba("#be123c"))
    else:
        c.rect(11, ey, 3, 3, WHITE)
        c.set(12, ey + 1, hex_rgba("#be123c"))
        c.rect(18, ey, 3, 3, WHITE)
        c.set(19, ey + 1, hex_rgba("#be123c"))
        c.set(10, ey + 3, hex_rgba("#f472b6"))
        c.set(21, ey + 3, hex_rgba("#f472b6"))
        c.hline(14, 17, ey + 4, hex_rgba("#881337"))
        c.set(16, ey + 4, WHITE)
    if frame == 3:
        draw_stun_stars(c, 4 + dy)
    elif frame == 4:
        draw_celebrate_sparkles(c)


def draw_sp_santa(c: PixelCanvas, frame: int) -> None:
    red = hex_rgba("#dc2626")
    red_hi = hex_rgba("#ef4444")
    gold = hex_rgba("#facc15")
    dy = draw_humanoid_base(
        c, frame,
        skin=SKIN_LIGHT,
        shirt=red,
        pants=red,
        shoe=hex_rgba("#18181b"),
    )
    # White fur trim on coat + black belt with gold buckle!
    c.vline(15, 18 + dy, 23 + dy, WHITE)
    c.vline(16, 18 + dy, 23 + dy, WHITE)
    c.hline(11, 20, 22 + dy, hex_rgba("#18181b"))
    c.rect(15, 22 + dy, 2, 2, gold)
    c.hline(11, 20, 24 + dy, WHITE)
    # Big fluffy white Santa beard!
    c.rounded_rect(10, 14 + dy, 12, 5, WHITE)
    c.rect(12, 18 + dy, 8, 2, OFFWHITE)
    c.set(15, 15 + dy, hex_rgba("#f472b6"))  # rosy mouth/nose
    c.set(16, 15 + dy, hex_rgba("#f472b6"))
    # Iconic Santa Hat with drooping pom-pom!
    c.rect(9, 7 + dy, 14, 3, WHITE)
    c.rect(10, 4 + dy, 12, 3, red)
    c.rect(12, 2 + dy, 9, 2, red_hi)
    c.rect(20, 3 + dy, 3, 3, red)
    c.rect(22, 6 + dy, 3, 3, WHITE)  # fluffy pom-pom!
    # Eyes (slightly higher above beard)
    ey = 11 + dy
    if frame == 3:
        c.set(11, ey, EYE_DARK)
        c.set(13, ey, EYE_DARK)
        c.set(12, ey + 1, EYE_DARK)
        c.set(18, ey, EYE_DARK)
        c.set(20, ey, EYE_DARK)
        c.set(19, ey + 1, EYE_DARK)
    elif frame == 4:
        c.set(11, ey + 1, EYE_DARK)
        c.set(12, ey, EYE_DARK)
        c.set(13, ey + 1, EYE_DARK)
        c.set(18, ey + 1, EYE_DARK)
        c.set(19, ey, EYE_DARK)
        c.set(20, ey + 1, EYE_DARK)
    else:
        c.rect(12, ey, 2, 2, EYE_DARK)
        c.set(12, ey, WHITE)
        c.rect(18, ey, 2, 2, EYE_DARK)
        c.set(18, ey, WHITE)
    c.set(10, ey + 2, BLUSH)
    c.set(21, ey + 2, BLUSH)
    if frame == 3:
        draw_stun_stars(c, 3 + dy)
    elif frame == 4:
        draw_celebrate_sparkles(c)


def draw_sp_reindeer(c: PixelCanvas, frame: int) -> None:
    fur = hex_rgba("#9a5b32")
    fur_dark = hex_rgba("#6b3c1e")
    cream = hex_rgba("#f5dec4")
    antler = hex_rgba("#5c3a21")
    red = hex_rgba("#ef4444")
    green = hex_rgba("#16a34a")

    dy = -1 if frame in (1, 2) else (1 if frame == 3 else (-2 if frame == 4 else 0))

    # Bipedal reindeer legs + dark hooves
    ly = 24 + dy
    if frame == 1:
        c.rect(10, ly, 3, 2, fur)
        c.rect(9, ly + 2, 4, 2, BLACK)
        c.rect(18, ly + 1, 3, 2, fur_dark)
        c.rect(19, ly + 3, 4, 2, BLACK)
    elif frame == 2:
        c.rect(10, ly + 1, 3, 2, fur_dark)
        c.rect(9, ly + 3, 4, 2, BLACK)
        c.rect(18, ly, 3, 2, fur)
        c.rect(19, ly + 2, 4, 2, BLACK)
    else:
        c.rect(11, ly, 3, 3, fur)
        c.rect(11, ly + 3, 4, 2, BLACK)
        c.rect(18, ly, 3, 3, fur)
        c.rect(17, ly + 3, 4, 2, BLACK)

    # Standing reindeer torso + cream belly + festive red/green scarf!
    c.rounded_rect(10, 17 + dy, 12, 8, fur)
    c.rounded_rect(13, 19 + dy, 6, 5, cream)
    c.hline(11, 20, 17 + dy, red)
    c.hline(11, 20, 18 + dy, green)
    c.rect(19, 18 + dy, 3, 4, red)
    c.set(20, 20 + dy, green)

    # Arms / front hooves
    if frame == 4:
        c.rect(7, 13 + dy, 3, 4, fur)
        c.rect(7, 12 + dy, 3, 1, BLACK)
        c.rect(22, 13 + dy, 3, 4, fur)
        c.rect(22, 12 + dy, 3, 1, BLACK)
    elif frame == 1:
        c.rect(7, 17 + dy, 3, 3, fur)
        c.rect(22, 19 + dy, 3, 3, fur)
    elif frame == 2:
        c.rect(7, 19 + dy, 3, 3, fur)
        c.rect(22, 17 + dy, 3, 3, fur)
    else:
        c.rect(8, 18 + dy, 3, 4, fur)
        c.rect(8, 21 + dy, 3, 1, BLACK)
        c.rect(21, 18 + dy, 3, 4, fur)
        c.rect(21, 21 + dy, 3, 1, BLACK)

    # Reindeer head + big ears
    c.rounded_rect(10, 8 + dy, 12, 10, fur)
    c.rect(7, 9 + dy, 3, 2, fur)
    c.rect(22, 9 + dy, 3, 2, fur)
    c.rounded_rect(12, 13 + dy, 8, 5, cream)

    # Iconic branching antlers!
    # Left antler
    c.vline(11, 3 + dy, 7 + dy, antler)
    c.hline(8, 11, 5 + dy, antler)
    c.vline(8, 3 + dy, 5 + dy, antler)
    c.set(13, 4 + dy, antler)
    # Right antler
    c.vline(20, 3 + dy, 7 + dy, antler)
    c.hline(20, 23, 5 + dy, antler)
    c.vline(23, 3 + dy, 5 + dy, antler)
    c.set(18, 4 + dy, antler)

    # Eyes
    draw_humanoid_eyes(c, frame, dy, eye_y=10, blush=False, mouth_color=fur_dark)

    # Glowing bright RED Rudolph nose!
    c.rect(14, 13 + dy, 4, 3, red)
    c.set(15, 13 + dy, hex_rgba("#fecaca"))  # shiny red nose highlight!

    if frame == 3:
        draw_stun_stars(c, 3 + dy)
    elif frame == 4:
        draw_celebrate_sparkles(c)


def draw_sp_monk(c: PixelCanvas, frame: int) -> None:
    saffron = hex_rgba("#f97316")
    saffron_dark = hex_rgba("#c2410c")
    saffron_hi = hex_rgba("#fb923c")
    dy = draw_humanoid_base(
        c, frame,
        skin=SKIN_WARM,
        shirt=saffron,
        sleeve=saffron,
        pants=saffron_dark,
        shoe=hex_rgba("#92400e"),
        skirt=True,
    )
    # Authentic Thai saffron robe (จีวร) diagonal drape across shoulder!
    c.rect(11, 18 + dy, 10, 8, saffron)
    # Right shoulder warm skin exposed slightly (traditional Thai robe drape)
    c.rect(19, 18 + dy, 2, 2, SKIN_WARM)
    # Diagonal sanghati fold sash
    for i in range(6):
        c.set(11 + i, 18 + i + dy, saffron_dark)
        c.set(12 + i, 18 + i + dy, saffron_hi)
    c.hline(10, 21, 24 + dy, saffron_dark)
    # Peaceful clean shaved head with cute subtle shine!
    c.rounded_rect(10, 6 + dy, 12, 12, SKIN_WARM)
    c.hline(11, 20, 17 + dy, darken(SKIN_WARM, 0.86))
    c.rect(13, 7 + dy, 3, 1, lighten(SKIN_WARM, 28))
    c.set(12, 8 + dy, lighten(SKIN_WARM, 22))
    # Serene peaceful eyebrows & gentle eyes
    c.hline(11, 13, 10 + dy, hex_rgba("#7c4a2d"))
    c.hline(18, 20, 10 + dy, hex_rgba("#7c4a2d"))
    draw_humanoid_eyes(c, frame, dy, eye_y=12, blush=True, smile_always=True)
    if frame == 3:
        draw_stun_stars(c, 5 + dy)
    elif frame == 4:
        draw_celebrate_sparkles(c)


def draw_sp_nun(c: PixelCanvas, frame: int) -> None:
    """Thai Buddhist Mae Chi (แม่ชี) in crisp all-white robe & white diagonal sash."""
    robe = hex_rgba("#ffffff")
    robe_sh = hex_rgba("#cbd5e1")
    sash = hex_rgba("#f1f5f9")
    sash_edge = hex_rgba("#94a3b8")

    dy = -1 if frame in (1, 2) else (1 if frame == 3 else (-2 if frame == 4 else 0))

    # Feet / sandals
    ly = 25 + dy
    if frame == 1:
        c.rect(10, ly, 4, 3, robe_sh)
        c.rect(18, ly + 1, 4, 3, sash_edge)
    elif frame == 2:
        c.rect(10, ly + 1, 4, 3, sash_edge)
        c.rect(18, ly, 4, 3, robe_sh)
    else:
        c.rect(11, ly, 4, 3, robe_sh)
        c.rect(17, ly, 4, 3, robe_sh)

    # All-white long Thai Mae Chi robe (ชุดขาว)
    ty = 17 + dy
    c.rect(10, ty, 12, 9, robe)
    c.vline(10, ty, ty + 8, robe_sh)
    c.vline(21, ty, ty + 8, robe_sh)
    c.hline(10, 21, ty + 8, robe_sh)
    # Crisp white diagonal sabai sash (ผ้าสไบสีขาว) from left shoulder across chest
    for i in range(7):
        c.set(11 + i, ty + i, sash_edge)
        c.set(12 + i, ty + i, sash)
        c.set(13 + i, ty + i, robe)

    # Arms (celebrate = hands raised neatly together in happy Wai/cheer!)
    if frame == 4:
        # Raised cheerful Wai hands centered near upper chest/chin
        c.rect(9, ty - 1, 3, 4, robe)
        c.rect(20, ty - 1, 3, 4, robe)
        c.rect(12, ty - 2, 3, 3, robe_sh)
        c.rect(17, ty - 2, 3, 3, robe_sh)
        c.rect(14, ty - 4, 4, 4, SKIN_LIGHT)
        c.vline(15, ty - 4, ty - 1, darken(SKIN_LIGHT, 0.85))
    elif frame == 3:
        c.rect(8, ty + 1, 3, 3, robe)
        c.rect(7, ty + 3, 2, 2, SKIN_LIGHT)
        c.rect(21, ty + 1, 3, 3, robe)
        c.rect(23, ty + 3, 2, 2, SKIN_LIGHT)
    elif frame == 1:
        c.rect(8, ty, 3, 4, robe)
        c.rect(7, ty - 1, 2, 2, SKIN_LIGHT)
        c.rect(21, ty + 2, 3, 4, robe_sh)
        c.rect(22, ty + 5, 2, 2, SKIN_LIGHT)
    elif frame == 2:
        c.rect(8, ty + 2, 3, 4, robe_sh)
        c.rect(8, ty + 5, 2, 2, SKIN_LIGHT)
        c.rect(21, ty, 3, 4, robe)
        c.rect(23, ty - 1, 2, 2, SKIN_LIGHT)
    else:
        c.rect(8, ty + 1, 3, 4, robe)
        c.rect(8, ty + 5, 2, 2, SKIN_LIGHT)
        c.rect(21, ty + 1, 3, 4, robe)
        c.rect(22, ty + 5, 2, 2, SKIN_LIGHT)

    # Shaved head with gentle shine & serene smile
    hy = 6 + dy
    c.rounded_rect(10, hy, 12, 11, SKIN_LIGHT)
    c.hline(11, 20, hy + 10, darken(SKIN_LIGHT, 0.88))
    c.rect(13, hy + 1, 3, 1, lighten(SKIN_LIGHT, 26))
    c.rect(9, hy + 5, 1, 3, darken(SKIN_LIGHT, 0.86))
    c.rect(22, hy + 5, 1, 3, darken(SKIN_LIGHT, 0.86))
    draw_humanoid_eyes(c, frame, dy, eye_y=11, blush=True, smile_always=True)

    if frame == 3:
        draw_stun_stars(c, 5 + dy)
    elif frame == 4:
        draw_celebrate_sparkles(c)


def draw_sp_tungtung(c: PixelCanvas, frame: int) -> None:
    """Tung Tung Sahur meme (ทุงทุงซาฮัว): tall wooden log body, goofy eyes, holding a baseball bat."""
    wood = hex_rgba("#a46b3e")
    wood_dark = hex_rgba("#754826")
    wood_hi = hex_rgba("#c88e5b")
    wood_top = hex_rgba("#dfb082")
    bat = hex_rgba("#e6be8a")
    bat_sh = hex_rgba("#b8864d")

    dy = -1 if frame in (1, 2) else (1 if frame == 3 else (-2 if frame == 4 else 0))

    # Skinny wooden legs & little feet
    ly = 23 + dy
    if frame == 1:
        c.rect(11, ly, 2, 4, wood_dark)
        c.rect(9, ly + 3, 4, 2, wood_dark)
        c.rect(18, ly + 1, 2, 4, wood_dark)
        c.rect(19, ly + 4, 4, 2, wood_dark)
    elif frame == 2:
        c.rect(11, ly + 1, 2, 4, wood_dark)
        c.rect(9, ly + 4, 4, 2, wood_dark)
        c.rect(18, ly, 2, 4, wood_dark)
        c.rect(19, ly + 3, 4, 2, wood_dark)
    elif frame == 4:
        c.rect(11, ly, 2, 4, wood_dark)
        c.rect(10, ly + 4, 3, 2, wood_dark)
        c.rect(19, ly, 2, 4, wood_dark)
        c.rect(19, ly + 4, 3, 2, wood_dark)
    else:
        c.rect(12, ly, 2, 5, wood_dark)
        c.rect(11, ly + 4, 4, 2, wood_dark)
        c.rect(18, ly, 2, 5, wood_dark)
        c.rect(17, ly + 4, 4, 2, wood_dark)

    # Tall cylindrical wooden log body!
    by = 6 + dy
    c.rounded_rect(11, by, 10, 18, wood)
    # Flat log top oval with tree-ring highlight
    c.hline(12, 19, by, wood_top)
    c.hline(13, 18, by + 1, wood_hi)
    # Wood-grain vertical shading
    c.vline(11, by + 2, by + 16, wood_dark)
    c.vline(20, by + 2, by + 16, wood_dark)
    c.vline(13, by + 3, by + 15, wood_hi)
    c.vline(18, by + 10, by + 16, wood_dark)
    c.hline(12, 19, by + 17, wood_dark)

    # Skinny wooden arms + WOODEN BASEBALL BAT!
    if frame == 4:
        # Celebrate: raising & swinging baseball bat high overhead!
        c.rect(8, by + 4, 3, 2, wood_dark)
        c.rect(7, by + 1, 2, 4, wood)
        c.rect(21, by + 4, 3, 2, wood_dark)
        c.rect(22, by + 1, 2, 4, wood)
        # Bat held horizontally/diagonally overhead!
        c.rect(10, by - 3, 13, 3, bat)
        c.hline(10, 22, by - 1, bat_sh)
        c.rect(19, by - 4, 5, 4, bat)
        c.hline(19, 23, by - 1, bat_sh)
    else:
        # Left skinny arm
        arm_l_y = by + (10 if frame == 1 else (12 if frame == 2 else 11))
        c.rect(8, arm_l_y, 3, 2, wood)
        c.rect(7, arm_l_y + 1, 2, 3, wood_dark)
        # Right skinny arm holding tall wooden baseball bat!
        arm_r_y = by + (12 if frame == 1 else (10 if frame == 2 else 11))
        c.rect(21, arm_r_y, 3, 2, wood)
        # Tapered wooden baseball bat angled upright in right hand
        c.rect(24, arm_r_y - 7, 3, 6, bat)
        c.vline(26, arm_r_y - 7, arm_r_y - 2, bat_sh)
        c.rect(24, arm_r_y - 1, 2, 4, bat_sh)
        c.set(24, arm_r_y + 3, wood_dark)  # bat knob

    # Big goofy round cartoon eyes + tiny mouth on log face!
    ey = by + 5
    if frame == 3:
        c.set(12, ey, EYE_DARK)
        c.set(14, ey, EYE_DARK)
        c.set(13, ey + 1, EYE_DARK)
        c.set(12, ey + 2, EYE_DARK)
        c.set(14, ey + 2, EYE_DARK)
        c.set(17, ey, EYE_DARK)
        c.set(19, ey, EYE_DARK)
        c.set(18, ey + 1, EYE_DARK)
        c.set(17, ey + 2, EYE_DARK)
        c.set(19, ey + 2, EYE_DARK)
        c.rect(15, ey + 4, 2, 2, wood_dark)
    else:
        # Big wide round white eyeballs
        c.rect(12, ey, 3, 3, WHITE)
        c.set(13, ey + 1, EYE_DARK)
        c.rect(17, ey, 3, 3, WHITE)
        c.set(18, ey + 1, EYE_DARK)
        # Tiny iconic goofy mouth
        if frame == 4:
            c.rect(14, ey + 4, 4, 2, wood_dark)
            c.hline(15, 16, ey + 5, WHITE)
        else:
            c.hline(15, 16, ey + 4, wood_dark)

    if frame == 3:
        draw_stun_stars(c, 5 + dy)
    elif frame == 4:
        draw_celebrate_sparkles(c)


def draw_sp_tralalero(c: PixelCanvas, frame: int) -> None:
    """Tralalero Tralala meme (ทาราเรโรทาทาร่า): upright blue-grey shark wearing bright blue sneakers with white soles."""
    shark = hex_rgba("#5c85b0")
    shark_dark = hex_rgba("#3e6087")
    shark_hi = hex_rgba("#8bb4db")
    belly = hex_rgba("#f1f5f9")
    sneaker = hex_rgba("#2563eb")
    sneaker_hi = hex_rgba("#60a5fa")
    sole = WHITE

    dy = -1 if frame in (1, 2) else (1 if frame == 3 else (-3 if frame == 4 else 0))

    # Shark tail fin behind body (left/back)
    ty = 20 + dy
    c.rect(6, ty, 4, 3, shark_dark)
    c.rect(4, ty - 2, 3, 3, shark)
    c.rect(4, ty + 2, 3, 2, shark_dark)

    # Dorsal shark fin on top of head!
    c.rect(13, 3 + dy, 4, 4, shark)
    c.rect(12, 4 + dy, 2, 3, shark_dark)
    c.set(15, 2 + dy, shark_hi)

    # Upright plump shark body + white shark belly
    c.rounded_rect(10, 7 + dy, 12, 17, shark)
    c.hline(12, 19, 8 + dy, shark_hi)
    c.vline(10, 9 + dy, 21 + dy, shark_dark)
    c.rounded_rect(13, 15 + dy, 8, 9, belly)

    # Cute shark side flippers
    if frame == 4:
        c.rect(7, 13 + dy, 3, 4, shark)
        c.rect(22, 13 + dy, 3, 4, shark)
    elif frame == 1:
        c.rect(7, 16 + dy, 3, 3, shark)
        c.rect(22, 18 + dy, 3, 3, shark_dark)
    elif frame == 2:
        c.rect(7, 18 + dy, 3, 3, shark_dark)
        c.rect(22, 16 + dy, 3, 3, shark)
    else:
        c.rect(7, 17 + dy, 3, 4, shark)
        c.rect(22, 17 + dy, 3, 4, shark)

    # Shark eyes & wide toothy shark grin!
    ey = 10 + dy
    if frame == 3:
        c.set(12, ey, EYE_DARK)
        c.set(14, ey, EYE_DARK)
        c.set(13, ey + 1, EYE_DARK)
        c.set(18, ey, EYE_DARK)
        c.set(20, ey, EYE_DARK)
        c.set(19, ey + 1, EYE_DARK)
    elif frame == 4:
        c.set(12, ey + 1, EYE_DARK)
        c.set(13, ey, EYE_DARK)
        c.set(14, ey + 1, EYE_DARK)
        c.set(18, ey + 1, EYE_DARK)
        c.set(19, ey, EYE_DARK)
        c.set(20, ey + 1, EYE_DARK)
    else:
        c.rect(12, ey, 2, 2, EYE_DARK)
        c.set(12, ey, WHITE)
        c.rect(19, ey, 2, 2, EYE_DARK)
        c.set(19, ey, WHITE)

    # Toothy grin!
    my = 13 + dy
    c.rect(12, my, 9, 3, hex_rgba("#7f1d1d"))
    c.set(13, my, WHITE)
    c.set(15, my, WHITE)
    c.set(17, my, WHITE)
    c.set(19, my, WHITE)
    c.set(14, my + 2, WHITE)
    c.set(18, my + 2, WHITE)

    # ICONIC BRIGHT BLUE SNEAKERS WITH WHITE SOLES!
    sy = 24 + dy
    if frame == 1:
        # Left sneaker forward-up, right back
        c.rect(9, sy, 6, 3, sneaker)
        c.hline(10, 13, sy, sneaker_hi)
        c.hline(9, 14, sy + 3, sole)
        c.rect(17, sy + 1, 6, 3, sneaker)
        c.hline(18, 21, sy + 1, sneaker_hi)
        c.hline(17, 22, sy + 4, sole)
    elif frame == 2:
        c.rect(9, sy + 1, 6, 3, sneaker)
        c.hline(10, 13, sy + 1, sneaker_hi)
        c.hline(9, 14, sy + 4, sole)
        c.rect(17, sy, 6, 3, sneaker)
        c.hline(18, 21, sy, sneaker_hi)
        c.hline(17, 22, sy + 3, sole)
    elif frame == 4:
        # Celebrate jump showing off BOTH blue sneakers kicked wide!
        c.rect(7, sy, 6, 3, sneaker)
        c.hline(8, 11, sy, sneaker_hi)
        c.hline(7, 12, sy + 3, sole)
        c.rect(19, sy, 6, 3, sneaker)
        c.hline(20, 23, sy, sneaker_hi)
        c.hline(19, 24, sy + 3, sole)
    else:
        c.rect(9, sy, 6, 3, sneaker)
        c.hline(10, 13, sy, sneaker_hi)
        c.hline(9, 14, sy + 3, sole)
        c.rect(17, sy, 6, 3, sneaker)
        c.hline(18, 21, sy, sneaker_hi)
        c.hline(17, 22, sy + 3, sole)

    if frame == 3:
        draw_stun_stars(c, 3 + dy)
    elif frame == 4:
        draw_celebrate_sparkles(c)


def draw_roblox_r6_body(
    c: PixelCanvas,
    frame: int,
    *,
    skin: tuple[int, int, int, int],
    torso: tuple[int, int, int, int],
    arm_c: tuple[int, int, int, int],
    pants: tuple[int, int, int, int],
) -> int:
    """Blocky R6 Roblox square geometry helper."""
    dy = -1 if frame in (1, 2) else (1 if frame == 3 else (-2 if frame == 4 else 0))
    skin_sh = darken(skin, 0.88)
    pants_sh = darken(pants, 0.82)

    # Blocky R6 Legs (sharp rectangles!)
    ly = 23 + dy
    if frame == 1:
        c.rect(10, ly, 4, 4, pants)
        c.rect(18, ly + 1, 4, 4, pants_sh)
    elif frame == 2:
        c.rect(10, ly + 1, 4, 4, pants_sh)
        c.rect(18, ly, 4, 4, pants)
    elif frame == 4:
        c.rect(10, ly, 4, 5, pants)
        c.rect(18, ly, 4, 5, pants)
    else:
        c.rect(11, ly, 4, 5, pants)
        c.rect(17, ly, 4, 5, pants)

    # Blocky R6 Torso (sharp square!)
    ty = 16 + dy
    c.rect(11, ty, 10, 7, torso)
    c.hline(11, 20, ty + 6, darken(torso, 0.8))

    # Blocky R6 Arms (sharp rectangles!)
    if frame == 4:
        c.rect(7, ty - 5, 4, 6, arm_c)
        c.rect(7, ty - 7, 4, 2, skin)
        c.rect(21, ty - 5, 4, 6, arm_c)
        c.rect(21, ty - 7, 4, 2, skin)
    elif frame == 1:
        c.rect(7, ty - 1, 4, 5, arm_c)
        c.rect(7, ty - 2, 4, 2, skin)
        c.rect(21, ty + 2, 4, 4, darken(arm_c, 0.85))
        c.rect(21, ty + 6, 4, 2, skin_sh)
    elif frame == 2:
        c.rect(7, ty + 2, 4, 4, darken(arm_c, 0.85))
        c.rect(7, ty + 6, 4, 2, skin_sh)
        c.rect(21, ty - 1, 4, 5, arm_c)
        c.rect(21, ty - 2, 4, 2, skin)
    else:
        c.rect(7, ty, 4, 5, arm_c)
        c.rect(7, ty + 5, 4, 2, skin)
        c.rect(21, ty, 4, 5, arm_c)
        c.rect(21, ty + 5, 4, 2, skin)

    # Blocky R6 Square Head!
    hy = 7 + dy
    c.rect(11, hy, 10, 9, skin)
    c.hline(11, 20, hy + 8, skin_sh)
    return dy


def draw_sp_roblox_m(c: PixelCanvas, frame: int) -> None:
    """Roblox Boy (โรบล็อคชาย): R6 square yellow body, spiky brown Bacon Hair, dark jacket over grey shirt."""
    yellow = hex_rgba("#facc15")
    jacket = hex_rgba("#1e293b")
    shirt = hex_rgba("#94a3b8")
    bacon = hex_rgba("#5c3a21")
    bacon_hi = hex_rgba("#8a5a36")

    dy = draw_roblox_r6_body(
        c, frame,
        skin=yellow,
        torso=jacket,
        arm_c=jacket,
        pants=hex_rgba("#1f2937"),
    )
    # Grey t-shirt front under open dark jacket
    c.rect(14, 16 + dy, 4, 6, shirt)
    c.rect(15, 18 + dy, 2, 2, hex_rgba("#38bdf8"))  # retro logo accent

    # Spiky brown Bacon Hair!
    hy = 7 + dy
    c.rect(10, hy - 2, 12, 4, bacon)
    c.rect(9, hy, 2, 4, bacon)
    c.rect(21, hy, 2, 4, bacon)
    for sx in (10, 13, 16, 19):
        c.rect(sx, hy - 3, 2, 2, bacon_hi)
    c.set(12, hy + 2, bacon)
    c.set(18, hy + 2, bacon)

    # Classic Roblox ":)" face!
    ey = hy + 4
    if frame == 3:
        c.set(13, ey, EYE_DARK)
        c.set(14, ey + 1, EYE_DARK)
        c.set(14, ey, EYE_DARK)
        c.set(17, ey, EYE_DARK)
        c.set(18, ey + 1, EYE_DARK)
        c.set(18, ey, EYE_DARK)
        c.rect(15, ey + 2, 2, 2, EYE_DARK)
    else:
        c.rect(13, ey, 2, 2, EYE_DARK)
        c.rect(17, ey, 2, 2, EYE_DARK)
        c.set(13, ey + 3, EYE_DARK)
        c.hline(14, 17, ey + 4, EYE_DARK)
        c.set(18, ey + 3, EYE_DARK)

    if frame == 3:
        draw_stun_stars(c, 4 + dy)
    elif frame == 4:
        draw_celebrate_sparkles(c)


def draw_sp_roblox_f(c: PixelCanvas, frame: int) -> None:
    """Roblox Girl (โรบล็อคหญิง): R6 blocky body, brown ponytail/bun hair, pink/purple top."""
    skin = hex_rgba("#fde08d")
    top = hex_rgba("#ec4899")
    purple = hex_rgba("#a855f7")
    hair = hex_rgba("#6d3f24")
    hair_hi = hex_rgba("#995c38")

    dy = draw_roblox_r6_body(
        c, frame,
        skin=skin,
        torso=top,
        arm_c=purple,
        pants=hex_rgba("#1e1b2e"),
    )
    # Purple star/heart trim on pink top
    c.rect(14, 18 + dy, 4, 3, purple)
    c.rect(15, 19 + dy, 2, 1, WHITE)

    # Brown hair + high bun/ponytail with pink hair tie!
    hy = 7 + dy
    c.rect(10, hy - 2, 12, 4, hair)
    c.rect(9, hy, 2, 6, hair)
    c.rect(21, hy, 2, 6, hair)
    c.hline(12, 19, hy - 1, hair_hi)
    # Top ponytail/bun!
    c.rect(19, hy - 4, 4, 3, hair)
    c.rect(22, hy - 2, 3, 5, hair_hi)
    c.rect(18, hy - 3, 2, 2, top)  # pink scrunchie

    # Cute classic Roblox smiling face
    ey = hy + 4
    if frame == 3:
        c.set(13, ey, EYE_DARK)
        c.set(14, ey + 1, EYE_DARK)
        c.set(14, ey, EYE_DARK)
        c.set(17, ey, EYE_DARK)
        c.set(18, ey + 1, EYE_DARK)
        c.set(18, ey, EYE_DARK)
        c.rect(15, ey + 2, 2, 2, EYE_DARK)
    else:
        c.rect(13, ey, 2, 2, EYE_DARK)
        c.set(12, ey, EYE_DARK)  # cute eyelash
        c.rect(17, ey, 2, 2, EYE_DARK)
        c.set(19, ey, EYE_DARK)
        c.set(12, ey + 2, BLUSH)
        c.set(19, ey + 2, BLUSH)
        c.hline(14, 17, ey + 3, hex_rgba("#be185d"))

    if frame == 3:
        draw_stun_stars(c, 3 + dy)
    elif frame == 4:
        draw_celebrate_sparkles(c)


def draw_sp_ronaldo(c: PixelCanvas, frame: int) -> None:
    """Ronaldo (โรนัลโด้): sharp gelled dark hair, red-and-green #7 jersey, iconic SIUUU mid-air jump."""
    hair = hex_rgba("#1e1b24")
    hair_hi = hex_rgba("#474254")
    red = hex_rgba("#dc2626")
    green = hex_rgba("#15803d")
    gold = hex_rgba("#fde047")

    if frame == 4:
        # ICONIC SIUUU CELEBRATION: mid-air jump, legs wide apart, arms spread wide downward!
        dy = -3
        # Airborne wide power-stance legs
        c.rect(9, 23 + dy, 4, 3, green)
        c.rect(8, 26 + dy, 4, 2, BLACK)
        c.rect(19, 23 + dy, 4, 3, green)
        c.rect(20, 26 + dy, 4, 2, BLACK)
        # Red & green jersey torso
        c.rect(11, 17 + dy, 10, 7, red)
        c.rect(11, 22 + dy, 10, 2, green)
        # Arms spread wide & angled downward (SIUUU!)
        c.rect(8, 17 + dy, 3, 3, red)
        c.rect(5, 19 + dy, 4, 3, SKIN_TAN)
        c.rect(4, 21 + dy, 2, 2, SKIN_TAN)
        c.rect(21, 17 + dy, 3, 3, red)
        c.rect(23, 19 + dy, 4, 3, SKIN_TAN)
        c.rect(26, 21 + dy, 2, 2, SKIN_TAN)
        # Head
        c.rounded_rect(10, 6 + dy, 12, 11, SKIN_TAN)
        c.hline(11, 20, 16 + dy, darken(SKIN_TAN, 0.86))
    else:
        dy = draw_humanoid_base(
            c, frame,
            skin=SKIN_TAN,
            shirt=red,
            pants=green,
            shoe=hex_rgba("#111827"),
        )
        # Green diagonal/bottom trim on red jersey
        c.hline(11, 20, 22 + dy, green)
        c.hline(13, 18, 18 + dy, green)

    # Crisp white/gold pixel number "7" on chest!
    ny = 18 + dy if frame != 4 else 18 + dy
    c.hline(14, 17, ny, gold)
    c.set(17, ny + 1, gold)
    c.set(16, ny + 2, gold)
    c.set(15, ny + 3, gold)

    # Sharp gelled dark Ronaldo hair (swept up neatly on front)
    hy = 6 + dy
    c.rounded_rect(10, hy - 1, 12, 4, hair)
    c.rect(11, hy - 2, 9, 2, hair)
    c.hline(12, 18, hy - 2, hair_hi)
    c.rect(9, hy + 1, 2, 3, hair)
    c.rect(21, hy + 1, 2, 3, hair)

    draw_humanoid_eyes(c, frame, dy, eye_y=11, blush=False, smile_always=True)

    if frame == 3:
        draw_stun_stars(c, 4 + dy)
    elif frame == 4:
        draw_celebrate_sparkles(c)


def draw_sp_messi(c: PixelCanvas, frame: int) -> None:
    """Messi (แมสซี): short brown hair + neat beard, light-blue & white striped #10 jersey, pointing both fingers up!"""
    hair = hex_rgba("#4e342e")
    hair_hi = hex_rgba("#795548")
    sky = hex_rgba("#38bdf8")
    navy = hex_rgba("#0f172a")
    gold = hex_rgba("#facc15")

    dy = draw_humanoid_base(
        c, frame,
        skin=SKIN_WARM,
        shirt=WHITE,
        sleeve=sky,
        pants=navy,
        shoe=hex_rgba("#0284c7"),
    )

    # Light-blue & white vertical stripes on jersey!
    ty = 18 + dy
    c.vline(11, ty, ty + 4, sky)
    c.vline(12, ty, ty + 4, sky)
    c.vline(15, ty, ty + 4, sky)
    c.vline(16, ty, ty + 4, sky)
    c.vline(19, ty, ty + 4, sky)
    c.vline(20, ty, ty + 4, sky)

    # Visible pixel number "10" in dark navy/gold on chest!
    # "1" at x=13, "0" at x=15..17
    c.vline(13, ty + 1, ty + 4, navy)
    c.rect(15, ty + 1, 3, 4, navy)
    c.rect(16, ty + 2, 1, 2, gold)

    # Celebrate: ICONIC Messi pointing BOTH index fingers straight UP to the sky!
    if frame == 4:
        # Clear default raised hands and draw straight pointing index fingers up!
        c.rect(8, ty - 7, 3, 2, SKIN_WARM)
        c.vline(9, ty - 10, ty - 7, SKIN_WARM)  # left index finger pointing up!
        c.rect(21, ty - 7, 3, 2, SKIN_WARM)
        c.vline(22, ty - 10, ty - 7, SKIN_WARM)  # right index finger pointing up!

    # Short neat brown hair + neat beard along jawline!
    hy = 7 + dy
    c.rounded_rect(10, hy - 2, 12, 4, hair)
    c.hline(12, 19, hy - 1, hair_hi)
    c.rect(9, hy, 2, 4, hair)
    c.rect(21, hy, 2, 4, hair)
    # Neat Messi beard along chin & sides of jaw
    c.hline(11, 20, hy + 9, hair)
    c.hline(12, 19, hy + 10, hair)
    c.vline(10, hy + 7, hy + 9, hair)
    c.vline(21, hy + 7, hy + 9, hair)

    draw_humanoid_eyes(c, frame, dy, eye_y=12, blush=False, smile_always=True)

    if frame == 3:
        draw_stun_stars(c, 4 + dy)
    elif frame == 4:
        draw_celebrate_sparkles(c)


def draw_sp_67man(c: PixelCanvas, frame: int) -> None:
    """67 Man (67แมน): bold blocky pixel digits '67' forming the entire body, cartoon eyes, white-gloved arms, 6-7 celebrate pose."""
    yel_top = hex_rgba("#fef08a")
    yel_mid = hex_rgba("#facc15")
    yel_bot = hex_rgba("#f59e0b")
    cya_top = hex_rgba("#67e8f9")
    cya_mid = hex_rgba("#22d3ee")
    cya_bot = hex_rgba("#0284c7")
    shoe = hex_rgba("#ef4444")

    dy = -1 if frame in (1, 2) else (1 if frame == 3 else (-2 if frame == 4 else 0))

    # Cartoon legs & red/white shoes
    ly = 23 + dy
    if frame == 1:
        c.rect(10, ly, 3, 3, BLACK)
        c.rect(8, ly + 3, 5, 2, shoe)
        c.hline(8, 12, ly + 4, WHITE)
        c.rect(19, ly + 1, 3, 3, BLACK)
        c.rect(19, ly + 4, 5, 2, shoe)
    elif frame == 2:
        c.rect(10, ly + 1, 3, 3, BLACK)
        c.rect(8, ly + 4, 5, 2, shoe)
        c.rect(19, ly, 3, 3, BLACK)
        c.rect(19, ly + 3, 5, 2, shoe)
        c.hline(19, 23, ly + 4, WHITE)
    else:
        c.rect(11, ly, 3, 3, BLACK)
        c.rect(9, ly + 3, 5, 2, shoe)
        c.hline(9, 13, ly + 4, WHITE)
        c.rect(18, ly, 3, 3, BLACK)
        c.rect(18, ly + 3, 5, 2, shoe)
        c.hline(18, 22, ly + 4, WHITE)

    # Cartoon white-gloved arms!
    ay = 15 + dy
    if frame == 4:
        # Iconic playful 6-7 alternating hands-up juggling gesture!
        # Left hand higher up, palm open upward (clear of celebrate sparkle)
        c.rect(5, ay - 2, 3, 3, BLACK)
        c.rect(3, ay - 4, 4, 3, WHITE)
        c.hline(3, 6, ay - 2, OFFWHITE)
        # Right hand slightly lower, alternating weighing pose
        c.rect(24, ay, 3, 3, BLACK)
        c.rect(25, ay - 1, 4, 3, WHITE)
        c.hline(25, 28, ay + 1, OFFWHITE)
    elif frame == 1:
        c.rect(5, ay - 1, 3, 2, BLACK)
        c.rect(3, ay - 2, 3, 3, WHITE)
        c.rect(24, ay + 2, 3, 2, BLACK)
        c.rect(26, ay + 2, 3, 3, WHITE)
    elif frame == 2:
        c.rect(5, ay + 2, 3, 2, BLACK)
        c.rect(3, ay + 2, 3, 3, WHITE)
        c.rect(24, ay - 1, 3, 2, BLACK)
        c.rect(26, ay - 2, 3, 3, WHITE)
    else:
        c.rect(5, ay, 3, 2, BLACK)
        c.rect(3, ay + 1, 3, 3, WHITE)
        c.rect(24, ay, 3, 2, BLACK)
        c.rect(26, ay + 1, 3, 3, WHITE)

    # DIGIT "6" (x=8..14, y=7..22) — Bold yellow gradient!
    by = 7 + dy
    c.rect(8, by, 7, 3, yel_top)        # top bar of 6
    c.rect(8, by + 3, 3, 13, yel_mid)   # left stem of 6
    c.rect(8, by + 7, 7, 3, yel_mid)    # middle bar of 6
    c.rect(12, by + 9, 3, 7, yel_bot)   # right loop of 6
    c.rect(8, by + 13, 7, 3, yel_bot)   # bottom bar of 6
    # Crisp dark inner hole of "6" so the digit reads unmistakably!
    c.rect(11, by + 10, 1, 3, BLACK)

    # DIGIT "7" (x=16..23, y=7..22) — Bold cyan gradient!
    c.rect(16, by, 8, 3, cya_top)       # top bar of 7
    c.rect(20, by + 3, 4, 4, cya_mid)   # upper diagonal of 7
    c.rect(19, by + 7, 4, 4, cya_mid)   # mid diagonal of 7
    c.rect(18, by + 11, 4, 5, cya_bot)  # lower stem of 7

    # Cute cartoon eyes near the top of "6" and "7"!
    ey = by + 1
    if frame == 3:
        c.set(10, ey, EYE_DARK)
        c.set(12, ey, EYE_DARK)
        c.set(11, ey + 1, EYE_DARK)
        c.set(19, ey, EYE_DARK)
        c.set(21, ey, EYE_DARK)
        c.set(20, ey + 1, EYE_DARK)
    else:
        c.rect(10, ey, 3, 3, WHITE)
        c.set(11, ey + 1, EYE_DARK)
        c.rect(19, ey, 3, 3, WHITE)
        c.set(20, ey + 1, EYE_DARK)
        if frame == 4:
            # Happy grin bridge between 6 and 7
            c.hline(14, 17, by + 5, WHITE)

    if frame == 3:
        draw_stun_stars(c, 5 + dy)
    elif frame == 4:
        draw_celebrate_sparkles(c)


CHARACTERS: list[tuple[str, Callable[[PixelCanvas, int], None]]] = [
    # ชาย (5)
    ("boy_student", draw_boy_student),
    ("boy_nerd", draw_boy_nerd),
    ("boy_soccer", draw_boy_soccer),
    ("boy_chef", draw_boy_chef),
    ("boy_ninja", draw_boy_ninja),
    # หญิง (5)
    ("girl_student", draw_girl_student),
    ("girl_idol", draw_girl_idol),
    ("girl_witch", draw_girl_witch),
    ("girl_athlete", draw_girl_athlete),
    ("girl_cat", draw_girl_cat),
    # สัตว์ (5)
    ("pet_cat", draw_pet_cat),
    ("pet_shiba", draw_pet_shiba),
    ("pet_capybara", draw_pet_capybara),
    ("pet_duck", draw_pet_duck),
    ("pet_hippo", draw_pet_hippo),
    # พิเศษ (14)
    ("sp_skeleton", draw_sp_skeleton),
    ("sp_zombie_m", draw_sp_zombie_m),
    ("sp_zombie_f", draw_sp_zombie_f),
    ("sp_santa", draw_sp_santa),
    ("sp_reindeer", draw_sp_reindeer),
    ("sp_monk", draw_sp_monk),
    ("sp_nun", draw_sp_nun),
    ("sp_tungtung", draw_sp_tungtung),
    ("sp_tralalero", draw_sp_tralalero),
    ("sp_roblox_m", draw_sp_roblox_m),
    ("sp_roblox_f", draw_sp_roblox_f),
    ("sp_ronaldo", draw_sp_ronaldo),
    ("sp_messi", draw_sp_messi),
    ("sp_67man", draw_sp_67man),
]


def generate_sprite_sheet(char_id: str, draw_fn: Callable[[PixelCanvas, int], None], out_dir: Path) -> Path:
    sheet = Image.new("RGBA", (SHEET_W, SHEET_H), TRANSPARENT)
    for frame in range(NUM_FRAMES):
        canvas = PixelCanvas(BASE_SIZE, BASE_SIZE)
        draw_fn(canvas, frame)
        canvas.apply_outline(OUTLINE)
        upscaled = canvas.img.resize((FRAME_SIZE, FRAME_SIZE), Image.Resampling.NEAREST)
        sheet.paste(upscaled, (frame * FRAME_SIZE, 0))
    out_path = out_dir / f"{char_id}.png"
    sheet.save(out_path, "PNG")
    return out_path


def main() -> None:
    root = Path(__file__).resolve().parent.parent
    out_dir = root / "public" / "sprites"
    out_dir.mkdir(parents=True, exist_ok=True)

    # Optional CLI filter to regenerate only specific IDs: python scripts/generate_sprites.py boy_ninja pet_hippo
    targets = set(sys.argv[1:]) - {"--preview"}
    make_preview = "--preview" in sys.argv[1:]

    generated: list[Path] = []
    for char_id, draw_fn in CHARACTERS:
        if targets and char_id not in targets:
            continue
        p = generate_sprite_sheet(char_id, draw_fn, out_dir)
        generated.append(p)

    print(f"Generated {len(generated)} sprite sheets in {out_dir}")

    if make_preview:
        # Build a quick 3x7 contact sheet showing all 5 frames of each sprite for visual QA
        cols = 3
        rows = (len(CHARACTERS) + cols - 1) // cols
        cell_w = SHEET_W // 2  # 320
        cell_h = SHEET_H // 2 + 12  # 76
        preview = Image.new("RGBA", (cols * cell_w, rows * cell_h), (38, 30, 56, 255))
        for idx, (char_id, _) in enumerate(CHARACTERS):
            sp = Image.open(out_dir / f"{char_id}.png").resize((cell_w, SHEET_H // 2), Image.Resampling.NEAREST)
            r, col = divmod(idx, cols)
            preview.paste(sp, (col * cell_w, r * cell_h + 6), sp)
        preview_path = root / "scripts" / "_sprite_preview.png"
        preview.save(preview_path, "PNG")
        print(f"Saved preview contact sheet: {preview_path}")


if __name__ == "__main__":
    main()
