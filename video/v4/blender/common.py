"""
Shared 3D World for AgentMesh 2:00 Launch Film (claude_script.md).
Single cohesive dark studio world (#08090b) with two low-poly floating islands:
  - StayFinder (teal #2fbf9b, left at x=-4.8) — minimalist courtyard hotel
  - DineBook   (amber #d8a75c, right at x=+4.8) — minimalist restaurant pavilion
All UI screens use pure Emission(1.0) with View Transform = 'Standard' so app colors match 1:1.
"""
import math
from pathlib import Path
import bpy
from mathutils import Vector

CAPTURES_DIR = Path(r"D:\agentmesh-video\captures")
RENDERS_DIR = Path(r"D:\agentmesh-video\renders")

# Exact palette from claude_script.md Rule 6 (converted sRGB -> linear approx for lights/materials)
def hex_to_linear(hex_str: str):
    h = hex_str.lstrip("#")
    vals = [int(h[i:i+2], 16) / 255.0 for i in (0, 2, 4)]
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in vals]
    return (*lin, 1.0)

COL_BG = "#08090b"
COL_TEXT = "#f1f3f5"
COL_MESH = "#8db3d1"
COL_STAY = "#2fbf9b"
COL_DINE = "#d8a75c"
COL_BLOCK = "#e27d7d"

LIN_BG = hex_to_linear(COL_BG)
LIN_MESH = hex_to_linear(COL_MESH)
LIN_STAY = hex_to_linear(COL_STAY)
LIN_DINE = hex_to_linear(COL_DINE)
LIN_BLOCK = hex_to_linear(COL_BLOCK)

STAY_POS = Vector((-4.8, 0.0, 0.0))
DINE_POS = Vector((4.8, 0.0, 0.0))


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def setup_scene(engine="CYCLES", width=1920, height=1080, fps=60, samples=16, pct=100):
    scene = bpy.context.scene
    scene.render.engine = engine
    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.resolution_percentage = pct
    scene.render.fps = fps

    # Rule 2: Standard view transform so UI emission colors match the real app 1:1
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = 0.0
    scene.view_settings.gamma = 1.0

    # Clean dark studio world (#08090b)
    world = bpy.data.worlds.new("AgentMeshStudio")
    scene.world = world
    nt = world.node_tree
    bg = nt.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = LIN_BG
        bg.inputs["Strength"].default_value = 1.0

    if engine == "CYCLES":
        scene.cycles.samples = samples
        scene.cycles.use_adaptive_sampling = True
        scene.cycles.adaptive_threshold = 0.06
        scene.cycles.use_denoising = True
        try:
            scene.cycles.denoiser = "OPTIX"
        except Exception:
            pass
        scene.render.use_persistent_data = True
        scene.cycles.max_bounces = 4
        scene.cycles.diffuse_bounces = 2
        scene.cycles.glossy_bounces = 2
        scene.cycles.transmission_bounces = 4

        prefs = bpy.context.preferences.addons["cycles"].preferences
        for backend in ("OPTIX", "CUDA"):
            try:
                prefs.compute_device_type = backend
                prefs.get_devices()
                gpus = [d for d in prefs.devices if d.type == backend]
                if gpus:
                    for d in prefs.devices:
                        d.use = (d.type == backend)
                    scene.cycles.device = "GPU"
                    break
            except Exception:
                continue

    return scene


def set_smooth(obj):
    if obj.type == "MESH" and obj.data.polygons:
        for p in obj.data.polygons:
            p.use_smooth = True


def make_matte_material(name: str, color_hex: str, roughness=0.68, metallic=0.05):
    mat = bpy.data.materials.new(name)
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = hex_to_linear(color_hex)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    return mat


def make_emissive_material(name: str, color_hex: str, strength=2.2):
    mat = bpy.data.materials.new(name)
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = hex_to_linear(color_hex)
    em.inputs["Strength"].default_value = strength
    nt.links.new(em.outputs["Emission"], out.inputs["Surface"])
    return mat


def make_glass_material(name: str, color_hex: str, alpha=0.22, roughness=0.08):
    mat = bpy.data.materials.new(name)
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = hex_to_linear(color_hex)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["IOR"].default_value = 1.46
    bsdf.inputs["Transmission Weight"].default_value = 0.85
    bsdf.inputs["Alpha"].default_value = alpha
    return mat


def make_screen_panel(name: str, image_name: str, width=3.8, height=2.1375, accent_hex=COL_MESH, location=(0, 0, 0), rotation=(0, 0, 0)):
    """Floating clean bezel-less UI screen panel with pure Emission(1.0) for exact real-app color."""
    parent = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(parent)
    parent.location = location
    parent.rotation_euler = rotation

    # Thin dark anodized backing plate
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0.035, 0))
    back = bpy.context.active_object
    back.name = f"{name}_back"
    back.scale = (width + 0.08, 0.04, height + 0.08)
    bpy.ops.object.transform_apply(scale=True)
    bev = back.modifiers.new("Bevel", "BEVEL")
    bev.width = 0.025
    bev.segments = 3
    back.data.materials.append(make_matte_material(f"{name}_frame", "#11131a", roughness=0.32, metallic=0.82))
    back.parent = parent

    # Subtle colored hairline rim
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0.052, 0))
    rim = bpy.context.active_object
    rim.name = f"{name}_rim"
    rim.scale = (width + 0.11, 0.008, height + 0.11)
    bpy.ops.object.transform_apply(scale=True)
    rim.data.materials.append(make_emissive_material(f"{name}_rim_mat", accent_hex, strength=1.4))
    rim.parent = parent

    # Pure emission UI face facing -Y (toward default camera)
    bpy.ops.mesh.primitive_plane_add(size=1.0, location=(0, 0.0, 0), rotation=(math.pi / 2, 0, 0))
    scr = bpy.context.active_object
    scr.name = f"{name}_screen"
    scr.scale = (width, height, 1.0)
    bpy.ops.object.transform_apply(scale=True)

    mat = bpy.data.materials.new(f"{name}_ui_mat")
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Strength"].default_value = 1.0
    img_path = CAPTURES_DIR / image_name
    if img_path.exists():
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = bpy.data.images.load(str(img_path), check_existing=True)
        tex.extension = "CLIP"
        nt.links.new(tex.outputs["Color"], em.inputs["Color"])
    else:
        em.inputs["Color"].default_value = hex_to_linear(accent_hex)
    nt.links.new(em.outputs["Emission"], out.inputs["Surface"])
    scr.data.materials.append(mat)
    scr.parent = parent
    return parent


def _box(name, size, loc, mat, parent, bevel=0.03):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel > 0:
        b = obj.modifiers.new("Bevel", "BEVEL")
        b.width = bevel
        b.segments = 2
    obj.data.materials.append(mat)
    obj.parent = parent
    return obj


def build_island_base(name: str, center: Vector, accent_hex: str, radius=2.15):
    """Consistent architectural floating octagonal plinth with recessed glowing rim."""
    root = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(root)
    root.location = center

    mat_top = make_matte_material(f"{name}_top", "#151921", roughness=0.58, metallic=0.18)
    mat_under = make_matte_material(f"{name}_under", "#0d1016", roughness=0.72, metallic=0.12)
    mat_rim = make_emissive_material(f"{name}_rim", accent_hex, strength=1.85)

    # Top deck
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=radius, depth=0.22, location=(0, 0, -0.11), rotation=(0, 0, math.pi / 8))
    deck = bpy.context.active_object
    deck.name = f"{name}_deck"
    deck.data.materials.append(mat_top)
    bev = deck.modifiers.new("Bevel", "BEVEL")
    bev.width = 0.04
    bev.segments = 2
    deck.parent = root

    # Tapered sculptural floating base
    bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=radius * 0.42, radius2=radius * 0.96, depth=0.75, location=(0, 0, -0.62), rotation=(0, 0, math.pi / 8))
    base = bpy.context.active_object
    base.name = f"{name}_keel"
    base.data.materials.append(mat_under)
    base.parent = root

    # Crisp glowing hairline perimeter ring
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=radius + 0.028, depth=0.036, location=(0, 0, -0.02), rotation=(0, 0, math.pi / 8))
    ring = bpy.context.active_object
    ring.name = f"{name}_ring"
    ring.data.materials.append(mat_rim)
    ring.parent = root
    return root


def build_stayfinder_island(with_screen=True):
    """Teal StayFinder floating island: minimalist courtyard hotel + floating homepage panel."""
    root = build_island_base("StayFinderIsland", STAY_POS, COL_STAY)
    mat_wall = make_matte_material("SF_Wall", "#1f2b2e", roughness=0.62)
    mat_roof = make_matte_material("SF_Roof", "#28393d", roughness=0.52)
    mat_win = make_emissive_material("SF_Win", COL_STAY, strength=1.35)
    mat_pool = make_glass_material("SF_Pool", COL_STAY, alpha=0.55, roughness=0.06)

    # Courtyard L-shaped boutique hotel
    _box("SF_MainWing", (1.65, 0.52, 0.86), (-0.15, 0.42, 0.43), mat_wall, root)
    _box("SF_MainRoof", (1.82, 0.66, 0.09), (-0.15, 0.42, 0.90), mat_roof, root, bevel=0.02)
    _box("SF_SideWing", (0.52, 1.05, 0.56), (-0.78, -0.18, 0.28), mat_wall, root)
    _box("SF_SideRoof", (0.64, 1.16, 0.08), (-0.78, -0.18, 0.60), mat_roof, root, bevel=0.02)
    # Recessed glowing architectural window strips
    for x in (-0.65, -0.15, 0.35):
        _box(f"SF_WinA_{x}", (0.28, 0.03, 0.22), (x, 0.15, 0.58), mat_win, root, bevel=0.0)
        _box(f"SF_WinB_{x}", (0.28, 0.03, 0.18), (x, 0.15, 0.24), mat_win, root, bevel=0.0)
    # Courtyard reflecting pool
    _box("SF_Pool", (0.92, 0.68, 0.05), (0.34, -0.34, 0.03), mat_pool, root, bevel=0.01)

    if with_screen:
        make_screen_panel(
            "StayFinderScreen",
            "stayfinder_home.png",
            width=3.2,
            height=1.8,
            accent_hex=COL_STAY,
            location=(STAY_POS.x, 0.15, 2.25),
            rotation=(0.0, 0.0, 0.14),
        )
    return root


def build_dinebook_island(with_screen=True):
    """Amber DineBook floating island: minimalist wood-fired pavilion restaurant + homepage panel."""
    root = build_island_base("DineBookIsland", DINE_POS, COL_DINE)
    mat_wall = make_matte_material("DB_Wall", "#2b221b", roughness=0.64)
    mat_roof = make_matte_material("DB_Roof", "#3a2d22", roughness=0.48)
    mat_win = make_emissive_material("DB_Win", COL_DINE, strength=1.35)
    mat_patio = make_matte_material("DB_Patio", "#211a14", roughness=0.72)

    # Pavilion dining room + overhanging sloped canopy
    _box("DB_Body", (1.62, 0.86, 0.62), (0.05, 0.30, 0.31), mat_wall, root)
    _box("DB_Roof", (2.06, 1.32, 0.09), (0.05, 0.24, 0.68), mat_roof, root, bevel=0.025)
    _box("DB_Patio", (1.85, 0.62, 0.05), (0.05, -0.52, 0.025), mat_patio, root, bevel=0.01)
    # Warm architectural window bays with dark mullions
    for gx in (-0.42, 0.05, 0.52):
        _box(f"DB_Glass_{gx}", (0.36, 0.04, 0.34), (gx, -0.14, 0.26), mat_win, root, bevel=0.0)
    # Patio lanterns (subtle amber bollards)
    for lx in (-0.65, 0.05, 0.75):
        _box(f"DB_Lantern_{lx}", (0.06, 0.06, 0.18), (lx, -0.72, 0.09), mat_win, root, bevel=0.01)

    if with_screen:
        make_screen_panel(
            "DineBookScreen",
            "dinebook_home.png",
            width=3.2,
            height=1.8,
            accent_hex=COL_DINE,
            location=(DINE_POS.x, 0.15, 2.25),
            rotation=(0.0, 0.0, -0.14),
        )
    return root


def add_studio_floor(z=-1.65):
    bpy.ops.mesh.primitive_plane_add(size=80.0, location=(0, 0, z))
    fl = bpy.context.active_object
    fl.name = "StudioFloor"
    fl.data.materials.append(make_matte_material("StudioFloorMat", "#08090b", roughness=0.22, metallic=0.18))
    return fl


def add_light(name, loc, target, color_hex, energy, size=4.0):
    bpy.ops.object.light_add(type="AREA", location=loc)
    lt = bpy.context.active_object
    lt.name = name
    lt.data.energy = energy
    lt.data.color = hex_to_linear(color_hex)[:3]
    lt.data.size = size
    lt.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    return lt


def add_base_lighting():
    add_light("KeySoft", (0.0, -8.5, 7.5), (0, 0, 0.8), "#e6edf5", 420, 8.0)
    add_light("StayKey", (-7.5, -4.5, 4.2), STAY_POS, COL_STAY, 260, 4.5)
    add_light("DineKey", (7.5, -4.5, 4.2), DINE_POS, COL_DINE, 260, 4.5)
    add_light("BackRim", (0.0, 6.5, 5.5), (0, 0, 0.5), COL_MESH, 220, 9.0)


def add_camera(loc, target, lens=35.0):
    bpy.ops.object.camera_add(location=loc)
    cam = bpy.context.active_object
    cam.data.lens = lens
    # Rule 3: No DoF blur on UI screens
    cam.data.dof.use_dof = False
    cam.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.camera = cam
    return cam


def key_cam(cam, frame, loc, target):
    scene = bpy.context.scene
    scene.frame_set(frame)
    cam.location = loc
    cam.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    cam.keyframe_insert("location", frame=frame)
    cam.keyframe_insert("rotation_euler", frame=frame)
