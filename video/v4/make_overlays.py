"""
Step 10 polished 2D overlays (Rule 4 of claude_script.md):
- Exact #08090b / #f1f3f5 / #8db3d1 / #2fbf9b / #d8a75c / #e27d7d palette
- Adds crisp readable tool names right over S04's 3D tiles
- Adds subtle dark scrim behind S12's end lockup so it pops cleanly above the joined islands
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

OUT = Path(r"D:\agentmesh-video\overlays")
OUT.mkdir(parents=True, exist_ok=True)

FONT_BOLD = r"C:\Windows\Fonts\segoeuib.ttf"
FONT_REG = r"C:\Windows\Fonts\segoeui.ttf"
FONT_MONO = r"C:\Windows\Fonts\consolab.ttf"

def load_font(path, size):
    try:
        return ImageFont.truetype(path, size)
    except Exception:
        return ImageFont.load_default()

W, H = 1920, 1080
MARGIN = 120

SCENES = [
    ("s01", "Every site is getting its own AI.", None, "#2fbf9b", "top"),
    ("s02", "But it stops at its own border.", None, "#e27d7d", "top"),
    ("s03", "AgentMesh", "Agent networks that work across websites", "#8db3d1", "top"),
    ("s04", "Connect your live data", "Writes need approval", "#d8a75c", "s04"),
    ("s05", "One coordinator. Focused specialists.", None, "#8db3d1", "top"),
    ("s06", "Publish a locked version", "Set who can use it", "#d8a75c", "top"),
    ("s07", "One link: peer:rest", None, "#2fbf9b", "top"),
    ("s08", "sly_data is stripped cross-origin", "Private context stays on StayFinder", "#e27d7d", "s08"),
    ("s09", "One question. Two websites.", "Live DineBook answer inside StayFinder", "#2fbf9b", "top"),
    ("s10", "Hold. Charge actual use. Refund the rest.", "Creators keep 85% of their fee", "#d8a75c", "top"),
    ("s11", None, None, "#8db3d1", "cards"),
    ("s12", "AgentMesh", "Build once. Link anywhere.", "#8db3d1", "end"),
]

f_head = load_font(FONT_BOLD, 66)
f_sub = load_font(FONT_REG, 32)
f_chip = load_font(FONT_MONO, 24)
f_card_t = load_font(FONT_BOLD, 48)
f_card_s = load_font(FONT_REG, 30)
f_end_t = load_font(FONT_BOLD, 128)
f_url = load_font(FONT_MONO, 32)

for key, head, sub, accent, mode in SCENES:
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    if mode in ("top", "s04", "s08") and head:
        # Clean top header bar with smooth vertical fade into #08090b
        for y in range(195):
            alpha = int(215 * max(0.0, (1 - y / 195.0) ** 1.25))
            d.line([(0, y), (W, y)], fill=(8, 9, 11, alpha))
        d.text((MARGIN, 34), head, font=f_head, fill=(241, 243, 245, 255))
        if sub:
            d.text((MARGIN, 116), sub, font=f_sub, fill=accent)

        if mode == "s04":
            # Crisp readable labels pinned cleanly beside/over the 5 3D tool tiles!
            tiles = [
                ("search_restaurants", "#2fbf9b", 278),
                ("search_menu", "#2fbf9b", 392),
                ("check_table_availability", "#2fbf9b", 506),
                ("get_review_summary", "#2fbf9b", 620),
                ("create_reservation  ·  LOCKED", "#e27d7d", 752),
            ]
            for label, col, ty in tiles:
                d.rounded_rectangle([118, ty - 24, 588, ty + 28], radius=10, fill=(14, 17, 24, 232), outline=col, width=2)
                d.rectangle([118, ty - 24, 128, ty + 28], fill=col)
                d.text((146, ty - 11), label, font=f_chip, fill=(241, 243, 245, 255))

        if mode == "s08":
            # Crisp small legend labels matching the real red gate & passing teal orb
            d.rounded_rectangle([120, 868, 460, 926], radius=12, fill=(18, 10, 12, 232), outline="#e27d7d", width=2)
            d.text((146, 882), "sly_data  ·  STOPPED", font=f_chip, fill="#e27d7d")
            d.rounded_rectangle([1440, 868, 1800, 926], radius=12, fill=(8, 18, 16, 232), outline="#2fbf9b", width=2)
            d.text((1468, 882), "task orb  ·  PASSED", font=f_chip, fill="#2fbf9b")

    elif mode == "cards":
        items = [
            (405, "Public", "Run in browser", "#8db3d1"),
            (960, "Discoverable", "Listed, access controlled", "#d8a75c"),
            (1515, "Private", "Invite only", "#2fbf9b"),
        ]
        for cx, title, desc, col in items:
            tb = d.textbbox((0, 0), title, font=f_card_t)
            d.text((cx - (tb[2] - tb[0]) // 2, 470), title, font=f_card_t, fill=(241, 243, 245, 255))
            sb = d.textbbox((0, 0), desc, font=f_card_s)
            d.text((cx - (sb[2] - sb[0]) // 2, 544), desc, font=f_card_s, fill=col)

    elif mode == "end":
        # Clean centered radial band scrim so end lockup reads crisply without killing the joined islands below!
        for y in range(180, 620):
            dist = abs(y - 400) / 220.0
            a = int(175 * max(0.0, 1 - dist * dist))
            d.line([(0, y), (W, y)], fill=(8, 9, 11, a))
        for text, font, y, fill in [
            ("AgentMesh", f_end_t, 250, (241, 243, 245, 255)),
            ("Build once. Link anywhere.", f_sub, 412, "#8db3d1"),
            ("github.com/Saksham-Chhabra/agentmesh", f_url, 474, (203, 213, 225, 255)),
        ]:
            b = d.textbbox((0, 0), text, font=font)
            d.text(((W - (b[2] - b[0])) // 2, y), text, font=font, fill=fill)

    img.save(OUT / f"{key}.png")
    print(f"[overlay-v4.1] {key}.png")
