"""
AgentMesh 2:00 Launch Film — ALL 12 Scenes (S01–S12) following claude_script.md.
One cohesive dark studio world (#08090b), exact palette, pure Emission UI panels
with View Transform = 'Standard', zero random clutter, smooth eased motion.

Usage:
  blender --background --python D:\agentmesh-video\blender\build_film.py -- --scene s01
"""
import argparse
import math
import sys
import time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import bpy
from mathutils import Vector
import common

OUT_ROOT = Path(r"D:\agentmesh-video\renders")


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--scene", required=True)
    p.add_argument("--samples", type=int, default=10)
    p.add_argument("--pct", type=int, default=85)
    return p.parse_args(argv)


def ease_cubic(t):
    t = max(0.0, min(1.0, t))
    return 4 * t * t * t if t < 0.5 else 1 - pow(-2 * t + 2, 3) / 2


def lerp(a, b, t):
    return a + (b - a) * t


def lerp_vec(a, b, t):
    return tuple(lerp(x, y, t) for x, y in zip(a, b))


def key_loc(obj, frame, loc):
    bpy.context.scene.frame_set(frame)
    obj.location = loc
    obj.keyframe_insert("location", frame=frame)


def key_scale(obj, frame, sc):
    bpy.context.scene.frame_set(frame)
    obj.scale = (sc, sc, sc) if isinstance(sc, (int, float)) else sc
    obj.keyframe_insert("scale", frame=frame)


def add_cylinder_link(name, p1, p2, radius, mat):
    v1, v2 = Vector(p1), Vector(p2)
    mid = (v1 + v2) / 2.0
    diff = v2 - v1
    length = diff.length
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=radius, depth=length, location=mid)
    obj = bpy.context.active_object
    obj.name = name
    obj.rotation_euler = diff.to_track_quat("Z", "Y").to_euler()
    obj.data.materials.append(mat)
    common.set_smooth(obj)
    return obj


def add_sphere(name, loc, radius, mat):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=radius, segments=32, ring_count=20, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    common.set_smooth(obj)
    return obj


def build_bridge_segments(count=6, start_x=-2.75, end_x=2.75, z=0.06, lit_mat=None):
    segs = []
    step = (end_x - start_x) / count
    mat = lit_mat or common.make_emissive_material("BridgeMat", common.COL_MESH, 1.8)
    for i in range(count):
        x = start_x + (i + 0.5) * step
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(x, 0.0, z))
        s = bpy.context.active_object
        s.name = f"BridgeSeg_{i}"
        s.scale = (step * 0.86, 0.42, 0.06)
        bpy.ops.object.transform_apply(scale=True)
        bev = s.modifiers.new("Bevel", "BEVEL")
        bev.width = 0.015
        bev.segments = 2
        s.data.materials.append(mat)
        segs.append(s)
    return segs


def build_s01(scene):
    """S01 (60f): Darkness -> StayFinder teal island lights up, camera glides right -> DineBook amber lights up."""
    common.add_studio_floor()
    common.build_stayfinder_island(with_screen=True)
    common.build_dinebook_island(with_screen=True)
    lt_key = common.add_light("KeySoft", (0.0, -8.5, 7.5), (0, 0, 0.8), "#e6edf5", 380, 8.0)
    lt_stay = common.add_light("StayKey", (-7.0, -4.5, 4.2), common.STAY_POS, common.COL_STAY, 280, 4.5)
    lt_dine = common.add_light("DineKey", (7.0, -4.5, 4.2), common.DINE_POS, common.COL_DINE, 280, 4.5)

    cam = common.add_camera((-5.6, -7.8, 2.1), (-4.8, 0.1, 1.35), lens=35.0)
    for f in range(1, 61, 6):
        t = ease_cubic((f - 1) / 59.0)
        common.key_cam(cam, f, lerp_vec((-5.6, -7.8, 2.1), (0.0, -13.0, 2.75), t), lerp_vec((-4.8, 0.1, 1.35), (0.0, 0.1, 1.18), t))
        scene.frame_set(f)
        lt_stay.data.energy = lerp(30, 320, ease_cubic(min(1.0, (f - 1) / 20.0)))
        lt_stay.data.keyframe_insert("energy", frame=f)
        lt_dine.data.energy = lerp(0, 320, ease_cubic(max(0.0, (f - 18) / 24.0)))
        lt_dine.data.keyframe_insert("energy", frame=f)
        lt_key.data.energy = lerp(40, 380, t)
        lt_key.data.keyframe_insert("energy", frame=f)
    return 60


def build_s02(scene):
    """S02 (72f): Glowing teal orb leaves StayFinder, hits invisible glass wall, flashes red & falls back."""
    common.add_studio_floor()
    common.add_base_lighting()
    common.build_stayfinder_island(with_screen=True)
    common.build_dinebook_island(with_screen=True)

    # Frosted subtle vertical glass wall at x=0
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, 1.45))
    wall = bpy.context.active_object
    wall.name = "InvisibleWall"
    wall.scale = (0.04, 2.4, 3.0)
    bpy.ops.object.transform_apply(scale=True)
    wall_mat = common.make_emissive_material("WallFlash", common.COL_BLOCK, 0.12)
    wall.data.materials.append(wall_mat)

    # Subtle glowing outline frame on wall
    edge_mat = common.make_emissive_material("WallEdge", common.COL_BLOCK, 1.6)
    for z in (0.0, 2.9):
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, z))
        e = bpy.context.active_object
        e.scale = (0.06, 2.44, 0.03)
        bpy.ops.object.transform_apply(scale=True)
        e.data.materials.append(edge_mat)

    orb_mat = common.make_emissive_material("OrbMat", common.COL_STAY, 3.2)
    orb = add_sphere("GuestOrb", (-2.6, 0.0, 1.1), 0.18, orb_mat)

    cam = common.add_camera((0.0, -12.6, 2.55), (0.0, 0.1, 1.2), lens=35.0)
    em_node = wall_mat.node_tree.nodes.get("Emission")
    orb_em = orb_mat.node_tree.nodes.get("Emission")

    for f in range(1, 73, 3):
        t = (f - 1) / 71.0
        if t < 0.52:
            k = ease_cubic(t / 0.52)
            x, z = lerp(-2.6, -0.22, k), 1.1 + math.sin(k * math.pi) * 0.35
            jolt = 0.0
            wall_s = 0.10
            orb_em.inputs["Color"].default_value = common.LIN_STAY
        else:
            k = ease_cubic((t - 0.52) / 0.48)
            x, z = lerp(-0.22, -2.0, k), lerp(1.1, 0.35, k)
            jolt = math.sin((t - 0.52) * 32.0) * math.exp(-(t - 0.52) * 14.0) * 0.18
            wall_s = 1.65 * math.exp(-(t - 0.52) * 5.0) + 0.08
            orb_em.inputs["Color"].default_value = common.LIN_BLOCK
        orb_em.inputs["Color"].keyframe_insert("default_value", frame=f)
        em_node.inputs["Strength"].default_value = wall_s
        em_node.inputs["Strength"].keyframe_insert("default_value", frame=f)
        key_loc(orb, f, (x, 0.0, z))
        common.key_cam(cam, f, (lerp(-1.2, 0.0, t) + jolt, -11.4, 2.35 + jolt * 0.5), (lerp(-0.9, 0.0, t), 0.1, 1.2))
    return 72


def build_s03(scene):
    """S03 (72f): Camera rises, AgentMesh node network assembles between islands, real Landing page swings in."""
    common.add_studio_floor()
    common.add_base_lighting()
    common.build_stayfinder_island(with_screen=True)
    common.build_dinebook_island(with_screen=True)

    # 3-node steel-blue AgentMesh triangle assembling cleanly at center
    hub = bpy.data.objects.new("AgentMeshAssembly", None)
    bpy.context.collection.objects.link(hub)
    hub.location = (0.0, 0.0, 1.15)
    m_node = common.make_matte_material("NodeBody", "#1d2733", 0.32, 0.85)
    m_ring = common.make_emissive_material("NodeRim", common.COL_MESH, 2.0)
    coords = [(0, 0, 0.78), (-0.78, 0, -0.45), (0.78, 0, -0.45)]
    nodes = []
    for i, c in enumerate(coords):
        n = add_sphere(f"AM_Node_{i}", c, 0.22, m_node)
        n.parent = hub
        bpy.ops.mesh.primitive_torus_add(major_radius=0.30, minor_radius=0.025, location=c, rotation=(math.pi / 2, 0, 0))
        r = bpy.context.active_object
        r.data.materials.append(m_ring)
        common.set_smooth(r)
        r.parent = hub
        nodes.append(n)
    for a, b in [(0, 1), (1, 2), (2, 0)]:
        l = add_cylinder_link(f"AM_Link_{a}{b}", coords[a], coords[b], 0.028, m_ring)
        l.parent = hub

    # Real AgentMesh Landing screenshot panel swinging forward cleanly
    screen = common.make_screen_panel(
        "AgentMeshLandingPanel",
        "agentmesh_landing_graph.png",
        width=5.4,
        height=3.0375,
        accent_hex=common.COL_MESH,
        location=(0.0, -2.2, 2.35),
        rotation=(0.0, 0.0, 0.0),
    )

    cam = common.add_camera((0.0, -13.0, 2.5), (0.0, 0.1, 1.2), lens=35.0)
    for f in range(1, 73, 4):
        t = ease_cubic((f - 1) / 71.0)
        key_scale(hub, f, lerp(0.05, 1.0, min(1.0, t * 1.8)))
        sc_t = ease_cubic(max(0.0, (t - 0.35) / 0.65))
        key_loc(screen, f, (0.0, lerp(1.5, -3.2, sc_t), lerp(4.6, 2.15, sc_t)))
        key_scale(screen, f, lerp(0.01, 1.0, sc_t))
        common.key_cam(cam, f, lerp_vec((0.0, -13.2, 2.4), (0.0, -9.8, 2.25), t), lerp_vec((0.0, 0.1, 1.2), (0.0, -3.2, 2.15), sc_t))
    return 72


def build_s04(scene):
    """S04 (72f): Fly down to DineBook -> cable connects to real Studio MCP panel -> 3D tool tiles + locked write tile."""
    common.add_studio_floor()
    common.add_base_lighting()
    common.build_dinebook_island(with_screen=False)

    studio = common.make_screen_panel(
        "StudioMcpPanel",
        "agentmesh_studio_mcp.png",
        width=4.6,
        height=2.5875,
        accent_hex=common.COL_DINE,
        location=(2.4, -0.8, 2.2),
        rotation=(0.0, 0.0, -0.06),
    )

    # Data cable running from DineBook pavilion into Studio panel
    add_cylinder_link("McpCable", (4.8, 0.0, 0.35), (2.4, -0.8, 0.92), 0.036, common.make_emissive_material("CableAmb", common.COL_DINE, 2.1))

    # 4 discovered read-tool tiles + 1 locked coral write tile popping out cleanly on the left
    tiles = []
    specs = [
        ("Read_0", (-0.95, -0.9, 3.05), common.COL_STAY),
        ("Read_1", (-0.95, -0.9, 2.45), common.COL_STAY),
        ("Read_2", (-0.95, -0.9, 1.85), common.COL_STAY),
        ("Read_3", (-0.95, -0.9, 1.25), common.COL_STAY),
        ("Write_Lock", (-0.95, -0.9, 0.58), common.COL_BLOCK),
    ]
    for name, loc, col in specs:
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
        t_obj = bpy.context.active_object
        t_obj.name = name
        t_obj.scale = (1.35, 0.08, 0.36)
        bpy.ops.object.transform_apply(scale=True)
        bev = t_obj.modifiers.new("Bevel", "BEVEL")
        bev.width = 0.025
        bev.segments = 2
        t_obj.data.materials.append(common.make_matte_material(f"{name}_mat", "#13171f", 0.35, 0.6))
        # Accent bar along left edge
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(-0.64, -0.05, 0.0))
        bar = bpy.context.active_object
        bar.scale = (0.06, 0.02, 0.28)
        bpy.ops.object.transform_apply(scale=True)
        bar.data.materials.append(common.make_emissive_material(f"{name}_em", col, 2.0))
        bar.parent = t_obj
        tiles.append(t_obj)

    cam = common.add_camera((4.2, -9.0, 2.4), (2.2, -0.4, 1.8), lens=35.0)
    for f in range(1, 73, 4):
        t = ease_cubic((f - 1) / 71.0)
        for i, tile in enumerate(tiles):
            k = ease_cubic(max(0.0, (t - 0.16 - i * 0.1) / 0.22))
            key_scale(tile, f, max(0.01, k))
        common.key_cam(cam, f, lerp_vec((4.2, -9.0, 2.4), (1.35, -7.8, 2.1), t), lerp_vec((2.2, -0.4, 1.8), (1.25, -0.85, 1.95), t))
    return 72


def build_s05(scene):
    """S05 (72f): 3D graph — front_man center, 4 specialist nodes lighting up with soft pulses along links."""
    common.add_studio_floor()
    common.add_light("KeySoft", (0, -8, 7), (0, 0, 1.5), "#e6edf5", 380, 7.0)
    common.add_light("RimBlue", (0, 6, 5), (0, 0, 1.5), common.COL_MESH, 260, 7.0)

    center = Vector((0.0, 0.0, 1.5))
    specs = [Vector((-2.6, 0.6, 2.2)), Vector((2.6, 0.6, 2.2)), Vector((-2.4, -0.5, 0.65)), Vector((2.4, -0.5, 0.65))]
    m_dark = common.make_matte_material("GraphBody", "#18202c", 0.3, 0.8)
    m_mesh = common.make_emissive_material("GraphMesh", common.COL_MESH, 2.2)
    m_stay = common.make_emissive_material("GraphStay", common.COL_STAY, 2.0)
    m_dine = common.make_emissive_material("GraphDine", common.COL_DINE, 2.0)

    add_sphere("FrontMan", center, 0.42, m_dark)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.56, minor_radius=0.032, location=center, rotation=(math.pi / 2, 0, 0))
    bpy.context.active_object.data.materials.append(m_mesh)
    common.set_smooth(bpy.context.active_object)

    pulses = []
    for i, sp in enumerate(specs):
        col_mat = [m_mesh, m_dine, m_stay, m_dine][i]
        add_sphere(f"Spec_{i}", sp, 0.28, m_dark)
        bpy.ops.mesh.primitive_torus_add(major_radius=0.38, minor_radius=0.024, location=sp, rotation=(math.pi / 2, 0, 0))
        bpy.context.active_object.data.materials.append(col_mat)
        common.set_smooth(bpy.context.active_object)
        add_cylinder_link(f"Link_{i}", center, sp, 0.02, m_mesh)
        pulses.append((add_sphere(f"Pulse_{i}", center, 0.11, col_mat), sp))

    cam = common.add_camera((-3.5, -7.8, 2.4), center, lens=35.0)
    for f in range(1, 73, 4):
        t = (f - 1) / 71.0
        ang = lerp(-0.52, 0.52, ease_cubic(t))
        common.key_cam(cam, f, (math.sin(ang) * 7.8, -math.cos(ang) * 7.8, 2.4), center)
        for i, (orb, sp) in enumerate(pulses):
            ph = (t * 2.0 + i * 0.25) % 1.0
            k = ph * 2.0 if ph < 0.5 else 2.0 - ph * 2.0
            key_loc(orb, f, tuple(center.lerp(sp, ease_cubic(k))))
    return 72


def build_s06(scene):
    """S06 (48f): Locked version capsule beside real Paid Agents screen (Research Mesh v1.0.4 / Rest v1.0.1)."""
    common.add_studio_floor()
    common.add_base_lighting()
    common.make_screen_panel(
        "PaidAgentsScreen",
        "agentmesh_paid.png",
        width=5.6,
        height=3.15,
        accent_hex=common.COL_DINE,
        location=(0.55, 0.0, 2.05),
    )
    # Glowing locked version capsule on left
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.42, depth=1.15, location=(-3.25, -0.35, 2.05))
    cap = bpy.context.active_object
    cap.data.materials.append(common.make_matte_material("CapBody", "#1b2029", 0.28, 0.85))
    common.set_smooth(cap)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.48, minor_radius=0.032, location=(-3.25, -0.35, 2.05))
    ring = bpy.context.active_object
    ring.data.materials.append(common.make_emissive_material("CapRing", common.COL_DINE, 2.4))
    common.set_smooth(ring)

    cam = common.add_camera((-0.4, -8.8, 2.1), (0.0, 0.0, 2.05), lens=38.0)
    for f in range(1, 49, 4):
        t = ease_cubic((f - 1) / 47.0)
        key_loc(cap, f, (-3.25, -0.35, 2.05 + math.sin(t * math.pi * 2) * 0.08))
        common.key_cam(cam, f, lerp_vec((-0.6, -9.2, 2.15), (0.1, -7.2, 2.08), t), (0.0, 0.0, 2.05))
    return 48


def build_s07(scene):
    """S07 (72f): Bridge of light builds segment by segment from StayFinder to DineBook."""
    common.add_studio_floor()
    common.add_base_lighting()
    common.build_stayfinder_island(with_screen=True)
    common.build_dinebook_island(with_screen=True)
    segs = build_bridge_segments(count=6, start_x=-2.75, end_x=2.75, z=0.08)

    cam = common.add_camera((-3.2, -7.8, 2.15), (-2.2, 0.0, 0.8), lens=34.0)
    for f in range(1, 73, 4):
        t = (f - 1) / 71.0
        for i, s in enumerate(segs):
            k = ease_cubic(max(0.0, (t - i * 0.12) / 0.18))
            key_scale(s, f, (max(0.01, k), 1.0, 1.0))
        common.key_cam(cam, f, lerp_vec((-3.4, -7.8, 2.15), (0.0, -11.4, 2.7), ease_cubic(t)), lerp_vec((-2.2, 0.0, 0.8), (0.0, 0.0, 0.9), ease_cubic(t)))
    return 72


def build_s08(scene):
    """S08 (72f): Glass gate on bridge stops sly_data chip while teal task orb passes cleanly through."""
    common.add_studio_floor()
    common.add_base_lighting()
    common.build_stayfinder_island(with_screen=False)
    common.build_dinebook_island(with_screen=False)
    build_bridge_segments(count=6, start_x=-2.75, end_x=2.75, z=0.08)

    # Glass privacy gate at x=0
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, 1.15))
    gate = bpy.context.active_object
    gate.scale = (0.05, 1.35, 2.1)
    bpy.ops.object.transform_apply(scale=True)
    gate.data.materials.append(common.make_glass_material("GateGlass", common.COL_BLOCK, alpha=0.28))

    em_gate = common.make_emissive_material("GateRim", common.COL_BLOCK, 2.2)
    for z in (0.1, 2.2):
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, z))
        r = bpy.context.active_object
        r.scale = (0.07, 1.38, 0.04)
        bpy.ops.object.transform_apply(scale=True)
        r.data.materials.append(em_gate)

    # Task orb passes through; sly_data chip stops sharply in clear view at the gate!
    task_orb = add_sphere("TaskOrb", (-2.6, 0.0, 0.62), 0.16, common.make_emissive_material("TaskMat", common.COL_STAY, 2.8))
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(-2.6, -0.35, 0.92))
    sly_chip = bpy.context.active_object
    sly_chip.name = "SlyDataChip"
    sly_chip.scale = (0.78, 0.12, 0.36)
    bpy.ops.object.transform_apply(scale=True)
    bev = sly_chip.modifiers.new("Bevel", "BEVEL")
    bev.width = 0.025
    bev.segments = 2
    sly_chip.data.materials.append(common.make_emissive_material("SlyMat", common.COL_BLOCK, 1.75))

    cam = common.add_camera((0.0, -9.2, 1.95), (0.0, 0.0, 1.0), lens=36.0)
    for f in range(1, 73, 4):
        t = (f - 1) / 71.0
        key_loc(task_orb, f, (lerp(-2.6, 2.6, ease_cubic(t)), 0.0, 0.62))
        sly_x = lerp(-2.6, -0.56, ease_cubic(min(1.0, t / 0.42)))
        key_loc(sly_chip, f, (sly_x, -0.35, 0.92))
        common.key_cam(cam, f, lerp_vec((-0.3, -9.4, 2.0), (0.2, -8.8, 1.95), ease_cubic(t)), (0.0, 0.0, 1.0))
    return 72


def build_s09(scene):
    """S09 (72f): Real StayFinder Concierge fills frame flat & crisp (held flat for reading in assembly)."""
    common.add_studio_floor()
    common.add_base_lighting()
    common.make_screen_panel(
        "StayFinderConciergeFull",
        "stayfinder_concierge.png",
        width=6.2,
        height=3.4875,
        accent_hex=common.COL_STAY,
        location=(0.0, 0.0, 2.0),
    )
    cam = common.add_camera((0.0, -8.8, 2.0), (0.0, 0.0, 2.0), lens=44.0)
    for f in range(1, 73, 6):
        t = ease_cubic((f - 1) / 71.0)
        # Smooth gentle settle to PERFECT flat framing (zero tilt, zero blur!)
        common.key_cam(cam, f, (0.0, lerp(-9.4, -6.55, t), 2.0), (0.0, 0.0, 2.0))
    return 72


def build_s10(scene):
    """S10 (72f): Shallow arc of 3 REAL logged-in screens: Playground, Billing, Developer Dashboard + subtle coin arc."""
    common.add_studio_floor()
    common.add_base_lighting()
    common.make_screen_panel("Arc_Playground", "agentmesh_playground_auth.png", 3.6, 2.025, common.COL_MESH, (-4.0, 0.45, 2.0), (0, 0, 0.22))
    common.make_screen_panel("Arc_Billing", "agentmesh_billing.png", 3.8, 2.1375, common.COL_DINE, (0.0, 0.0, 2.05), (0, 0, 0.0))
    common.make_screen_panel("Arc_Dashboard", "agentmesh_dashboard.png", 3.6, 2.025, common.COL_STAY, (4.0, 0.45, 2.0), (0, 0, -0.22))

    # Minimalist metallic coin stream representing hold -> capture -> refund
    c_mat = common.make_emissive_material("CoinMat", common.COL_DINE, 2.0)
    coins = []
    for i in range(5):
        bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.14, depth=0.04, location=(-2.4 + i * 1.2, -1.2, 0.65), rotation=(math.pi / 2, 0, 0))
        co = bpy.context.active_object
        co.data.materials.append(c_mat)
        common.set_smooth(co)
        coins.append(co)

    cam = common.add_camera((-3.8, -8.8, 2.1), (-2.6, 0.1, 2.0), lens=36.0)
    for f in range(1, 73, 4):
        t = ease_cubic((f - 1) / 71.0)
        common.key_cam(cam, f, lerp_vec((-3.8, -8.8, 2.1), (3.8, -8.8, 2.1), t), lerp_vec((-2.6, 0.1, 2.0), (2.6, 0.1, 2.0), t))
        for i, co in enumerate(coins):
            key_loc(co, f, (lerp(-2.5, 2.5, (t + i * 0.18) % 1.0), -1.15, 0.55 + math.sin(t * math.pi * 2 + i) * 0.16))
    return 72


def build_s11(scene):
    """S11 (48f): Three clean glass cards rising smoothly: Public, Discoverable, Private."""
    common.add_studio_floor()
    common.add_light("KeySoft", (0, -8, 7), (0, 0, 1.8), "#e6edf5", 420, 8.0)
    cards = []
    for name, x, col in [("Public", -3.0, common.COL_MESH), ("Discoverable", 0.0, common.COL_DINE), ("Private", 3.0, common.COL_STAY)]:
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(x, 0.0, 1.8))
        c = bpy.context.active_object
        c.name = f"Tier_{name}"
        c.scale = (2.25, 0.08, 3.1)
        bpy.ops.object.transform_apply(scale=True)
        bev = c.modifiers.new("Bevel", "BEVEL")
        bev.width = 0.04
        bev.segments = 3
        c.data.materials.append(common.make_matte_material(f"TierMat_{name}", "#11151d", 0.35, 0.5))
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, -0.05, 1.48))
        bar = bpy.context.active_object
        bar.scale = (2.0, 0.02, 0.06)
        bpy.ops.object.transform_apply(scale=True)
        bar.data.materials.append(common.make_emissive_material(f"TierRim_{name}", col, 2.4))
        bar.parent = c
        cards.append((c, x))

    cam = common.add_camera((0.0, -9.2, 2.1), (0.0, 0.0, 1.85), lens=36.0)
    for f in range(1, 49, 4):
        t = (f - 1) / 47.0
        for i, (c, x) in enumerate(cards):
            k = ease_cubic(max(0.0, (t - i * 0.14) / 0.55))
            key_loc(c, f, (x, 0.0, lerp(-1.2, 1.8, k)))
        common.key_cam(cam, f, (0.0, lerp(-8.6, -10.8, ease_cubic(t)), 2.1), (0.0, 0.0, 1.85))
    return 48


def build_s12(scene):
    """S12 (48f): Wide joined world with distant small islands lighting up softly."""
    common.add_studio_floor()
    common.add_base_lighting()
    common.build_stayfinder_island(with_screen=True)
    common.build_dinebook_island(with_screen=True)
    build_bridge_segments(count=6, start_x=-2.75, end_x=2.75, z=0.08)

    # 6 distant miniature islands expanding the network subtly along the horizon
    distant_lights = []
    for i, (dx, dy, col) in enumerate([
        (-10.5, 9.5, common.COL_MESH),
        (-5.5, 13.0, common.COL_DINE),
        (0.0, 15.0, common.COL_STAY),
        (5.5, 13.0, common.COL_MESH),
        (10.5, 9.5, common.COL_DINE),
        (0.0, 9.5, common.COL_MESH),
    ]):
        isl = common.build_island_base(f"DistIsland_{i}", Vector((dx, dy, 0.0)), col, radius=1.05)
        add_cylinder_link(f"DistLink_{i}", (0.0, 0.0, 0.08), (dx, dy, 0.08), 0.025, common.make_emissive_material(f"DistMat_{i}", col, 1.15))
        distant_lights.append(isl)

    cam = common.add_camera((0.0, -11.5, 2.7), (0.0, 0.4, 1.2), lens=34.0)
    for f in range(1, 49, 4):
        t = ease_cubic((f - 1) / 47.0)
        common.key_cam(cam, f, lerp_vec((0.0, -11.5, 2.7), (0.0, -16.8, 4.4), t), lerp_vec((0.0, 0.4, 1.2), (0.0, 1.8, 1.1), t))
    return 48


BUILDERS = {
    "s01": build_s01, "s02": build_s02, "s03": build_s03, "s04": build_s04,
    "s05": build_s05, "s06": build_s06, "s07": build_s07, "s08": build_s08,
    "s09": build_s09, "s10": build_s10, "s11": build_s11, "s12": build_s12,
}


def main():
    args = parse_args()
    common.clear_scene()
    scene = common.setup_scene(engine="CYCLES", width=1920, height=1080, fps=24, samples=args.samples, pct=args.pct)
    n_frames = BUILDERS[args.scene](scene)
    scene.frame_start = 1
    scene.frame_end = n_frames
    out_dir = OUT_ROOT / args.scene
    out_dir.mkdir(parents=True, exist_ok=True)
    scene.render.image_settings.media_type = "IMAGE"
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = str(out_dir / "frame_####")
    t0 = time.time()
    bpy.ops.render.render(animation=True)
    print(f"[build_film] {args.scene}: {n_frames} frames done in {time.time()-t0:.1f}s -> {out_dir}")


if __name__ == "__main__":
    main()
