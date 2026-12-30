"""Render Step 4 proof stills of both islands from common.py."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import bpy
import common

OUT = Path(r"D:\agentmesh-video\renders\step4")
OUT.mkdir(parents=True, exist_ok=True)

common.clear_scene()
scene = common.setup_scene(engine="CYCLES", width=1920, height=1080, fps=60, samples=24, pct=100)
common.add_studio_floor()
common.add_base_lighting()
common.build_stayfinder_island(with_screen=True)
common.build_dinebook_island(with_screen=True)

shots = [
    ("island_stayfinder.png", (-5.2, -5.8, 2.0), (-4.8, 0.1, 1.35), 35.0),
    ("island_dinebook.png", (5.2, -5.8, 2.0), (4.8, 0.1, 1.35), 35.0),
    ("islands_wide.png", (0.0, -11.5, 3.0), (0.0, 0.1, 1.15), 34.0),
]

for fname, loc, target, lens in shots:
    common.add_camera(loc, target, lens=lens)
    scene.render.image_settings.media_type = "IMAGE"
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = str(OUT / fname)
    bpy.ops.render.render(write_still=True)
    print(f"[step4] saved {OUT / fname}")
