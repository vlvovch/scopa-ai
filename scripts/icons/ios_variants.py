"""Makes the iPhone icon's dark and tinted versions from the light one.

    python3 scripts/icons/ios_variants.py        (numpy, scipy, Pillow)

The three cards are cut out of AppIcon-512@2x.png, so a new light icon only
needs this to be run again. Dark: the same cards, a little dimmed, on a felt
at night. Tinted: in gray on black, which iOS colours with the player's tint.
"""
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage, optimize

ICONS = Path(__file__).resolve().parents[2] / "ios/App/App/Assets.xcassets/AppIcon.appiconset"
LIGHT = ICONS / "AppIcon-512@2x.png"


# About where the three cards lie in it: centre x, y, half width, half height, turn in degrees.
# The exact places are fitted to the picture.
CARDS = [(303, 545, 152, 258, -22), (515, 498, 160, 263, 0), (759, 552, 144, 267, 14)]
CORNER = 30
INSIDE = 2.5  # So much is left out at the edge, where the cards have a dark line


def felt_free(rgb: np.ndarray) -> np.ndarray:
    """True: the fan of cards, roughly; not the felt and the shadow on it."""
    r, g, b = (rgb[..., i].astype(int) for i in range(3))
    areas, _ = ndimage.label((g > r + 14) & (g > b + 8))
    edge = np.unique(np.concatenate([areas[0], areas[-1], areas[:, 0], areas[:, -1]]))
    fan = ndimage.binary_opening(~np.isin(areas, edge[edge > 0]), iterations=3)
    parts, count = ndimage.label(fan)
    return ndimage.binary_fill_holes(parts == 1 + int(np.argmax(ndimage.sum(fan, parts, range(1, count + 1)))))


def outside(card, x, y, inside=0.0):
    """Pixels from the edge of a card with round corners; negative within it."""
    cx, cy, w, h, degrees = card
    a = np.deg2rad(degrees)
    u, v = (x - cx) * np.cos(a) + (y - cy) * np.sin(a), (y - cy) * np.cos(a) - (x - cx) * np.sin(a)
    du, dv = np.abs(u) - w + CORNER, np.abs(v) - h + CORNER
    return np.hypot(np.maximum(du, 0), np.maximum(dv, 0)) + np.minimum(np.maximum(du, dv), 0) - CORNER + inside


def cards_mask(rgb: np.ndarray) -> np.ndarray:
    """0..1: the three cards, with clean edges."""
    fan = felt_free(rgb)
    y, x = np.mgrid[0:fan.shape[0], 0:fan.shape[1]].astype(float)
    step = (slice(None, None, 4),) * 2

    def union(flat, at=(x, y), soft=1.0, inside=0.0):
        cards = np.reshape(flat, (3, 5))
        return np.clip(0.5 - np.min([outside(c, *at, inside) for c in cards], axis=0) / soft, 0, 1)

    near = (x[step], y[step])
    fit = optimize.least_squares(
        lambda flat: (union(flat, near, soft=12) - ndimage.gaussian_filter(fan.astype(float), 4)[step]).ravel(),
        np.ravel(CARDS).astype(float), x_scale=np.tile([1, 1, 1, 1, 0.3], 3), diff_step=1e-3)
    off = np.mean((union(fit.x) > 0.5) != fan)
    print("cards at", np.reshape(fit.x, (3, 5)).round(1).tolist(), f"- {off:.2%} of the picture differs")
    assert off < 0.01, "the cards were not found: a new light icon needs new CARDS"
    return union(fit.x, soft=1.6, inside=INSIDE)


def ground(top: tuple[int, int, int], bottom: tuple[int, int, int], size: int) -> np.ndarray:
    share = np.linspace(0, 1, size)[:, None, None]
    return np.broadcast_to(np.array(top) * (1 - share) + np.array(bottom) * share, (size, size, 3)).copy()


def on(back: np.ndarray, cards: np.ndarray, mask: np.ndarray) -> Image.Image:
    shadow = ndimage.shift(ndimage.gaussian_filter(mask, 16), (10, 0))[..., None]
    lit = back * (1 - 0.6 * shadow)
    share = mask[..., None]
    return Image.fromarray(np.clip(lit * (1 - share) + cards * share, 0, 255).round().astype("uint8"), "RGB")


def main() -> None:
    rgb = np.asarray(Image.open(LIGHT).convert("RGB")).astype(float)
    mask = cards_mask(rgb)
    size = rgb.shape[0]
    on(ground((21, 58, 31), (6, 20, 11), size), rgb * 0.86, mask).save(ICONS / "AppIcon-dark.png", optimize=True)
    gray = (rgb @ np.array([0.299, 0.587, 0.114]))[..., None].repeat(3, axis=2)
    on(ground((40, 40, 40), (12, 12, 12), size), gray * 0.9, mask).convert("L").convert("RGB").save(
        ICONS / "AppIcon-tinted.png", optimize=True)


if __name__ == "__main__":
    main()
