"""
Generate 4x-supersampled, razor-sharp anti-aliased circular PiP masks
and semantic speaker rings for AgentMesh V1 (Steel/Sage) & V2 (Amber/Brass).
Outputs into `video-saas/out/vo-processed/assets/`.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

OUT_DIR = Path(__file__).resolve().parent.parent / "out" / "vo-processed" / "assets"
OUT_DIR.mkdir(parents=True, exist_ok=True)

SIZE = 272        # Final overlay canvas (square)
CIRCLE_D = 224    # Inner video circle diameter
BORDER_W = 5      # Crisp anodized border ring thickness
SS = 4            # 4x supersampling for silky anti-aliasing


def load_font(size: int):
    for candidate in (
        "C:/Windows/Fonts/consolab.ttf",
        "C:/Windows/Fonts/CascadiaMono.ttf",
        "C:/Windows/Fonts/segoeuib.ttf",
        "C:/Windows/Fonts/arialbd.ttf",
    ):
        if Path(candidate).exists():
            return ImageFont.truetype(candidate, size)
    return ImageFont.load_default()


def make_mask():
    hi = SIZE * SS
    d = CIRCLE_D * SS
    pad = (hi - d) // 2
    img = Image.new("L", (hi, hi), 0)
    draw = ImageDraw.Draw(img)
    draw.ellipse([pad, pad, pad + d, pad + d], fill=255)
    img = img.resize((SIZE, SIZE), Image.Resampling.LANCZOS)
    img.save(OUT_DIR / "circle_mask.png")
    print(f"Saved {OUT_DIR / 'circle_mask.png'} ({SIZE}x{SIZE})")


def make_ring(name: str, label: str, ring_rgb: tuple[int, int, int], badge_bg: tuple[int, int, int], badge_fg: tuple[int, int, int]):
    hi = SIZE * SS
    d = CIRCLE_D * SS
    bw = BORDER_W * SS
    pad = (hi - d) // 2

    # Soft outer drop shadow beneath circle
    shadow = Image.new("RGBA", (hi, hi), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sy = 8 * SS
    sd.ellipse([pad - bw, pad - bw + sy, pad + d + bw, pad + d + bw + sy], fill=(0, 0, 0, 175))
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=11 * SS))

    # Crisp anodized border ring (transparent center so video shows through!)
    ring = Image.new("RGBA", (hi, hi), (0, 0, 0, 0))
    rd = ImageDraw.Draw(ring)
    rd.ellipse([pad - bw, pad - bw, pad + d + bw, pad + d + bw], outline=(*ring_rgb, 245), width=bw)
    # Subtle inner glass highlight hairline
    rd.ellipse([pad - 1, pad - 1, pad + d + 1, pad + d + 1], outline=(255, 255, 255, 95), width=SS)

    composed = Image.alpha_composite(shadow, ring)

    # Subtle rounded pill tag centered on bottom rim
    bd = ImageDraw.Draw(composed)
    font = load_font(12 * SS)
    bbox = bd.textbbox((0, 0), label, font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    px, py = 10 * SS, 4 * SS
    pw, ph = tw + px * 2, th + py * 2
    bx0 = (hi - pw) // 2
    by0 = pad + d - ph // 2 + 2 * SS
    bd.rounded_rectangle(
        [bx0, by0, bx0 + pw, by0 + ph],
        radius=ph // 2,
        fill=(*badge_bg, 245),
        outline=(*ring_rgb, 235),
        width=int(1.6 * SS),
    )
    tx = bx0 + px - bbox[0]
    ty = by0 + py - bbox[1]
    bd.text((tx, ty), label, font=font, fill=(*badge_fg, 255))

    final = composed.resize((SIZE, SIZE), Image.Resampling.LANCZOS)
    final.save(OUT_DIR / f"{name}.png")
    print(f"Saved {OUT_DIR / f'{name}.png'} ({SIZE}x{SIZE})")


def main():
    make_mask()
    make_ring("ring_v1", "V1 · AGENTMESH", (92, 214, 141), (12, 16, 18), (92, 214, 141))
    make_ring("ring_v2", "V2 · WEBSITES", (216, 167, 92), (18, 14, 12), (229, 169, 82))


if __name__ == "__main__":
    main()
