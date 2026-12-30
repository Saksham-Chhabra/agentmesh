"""
Blender 5.3.1 Headless RTX 3050 Scene Builder (v3.1 — studio glass, smooth shading, bloom, crisp framing).
"""
import argparse
import math
import sys
import time
from pathlib import Path
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parent.parent
CAP_DIR = ROOT / "public" / "captures-v3"
OUT_DIR = ROOT / "public" / "blender-v3"
OUT_DIR.mkdir(parents=True, exist_ok=True)


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--shot", required=True, choices=["shot1", "shot2", "shot3"])
    p.add_argument("--proof", action="store_true")
    p.add_argument("--frames", default="")
    p.add_argument("--fps", type=int, default=30)
    p.add_argument("--samples", type=int, default=20)
    p.add_argument("--pct", type=int, default=100)
    return p.parse_args(argv)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def add_compositor_bloom(scene, threshold=1.2, mix=-0.35):
    """Blender 5.3-safe subtle glare/bloom pass so vivid neon rims glow without clipping."""
    try:
        scene.use_nodes = True
        tree = getattr(scene, "node_tree", None)
        if tree is None:
            return
        nt = tree
        nt.nodes.clear()
        rl = nt.nodes.new("CompositorNodeRLayers")
        glare = nt.nodes.new("CompositorNodeGlare")
        glare.glare_type = "FOG_GLOW"
        glare.quality = "MEDIUM"
        glare.threshold = threshold
        glare.size = 7
        glare.mix = mix
        comp = nt.nodes.new("CompositorNodeComposite")
        nt.links.new(rl.outputs["Image"], glare.inputs["Image"])
        nt.links.new(glare.outputs["Image"], comp.inputs["Image"])
    except Exception as exc:
        print(f"[blender-v3] compositor bloom skipped: {exc}")


def setup_cycles_gpu(samples=20, fps=30, pct=100):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.render.resolution_x = 1920
    scene.render.resolution_y = 1080
    scene.render.resolution_percentage = pct
    scene.render.fps = fps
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
    scene.cycles.diffuse_bounces = 1
    scene.cycles.glossy_bounces = 2
    scene.cycles.transmission_bounces = 3

    prefs = bpy.context.preferences.addons["cycles"].preferences
    device_used = "CPU"
    for backend in ("OPTIX", "CUDA"):
        try:
            prefs.compute_device_type = backend
            prefs.get_devices()
            gpus = [d for d in prefs.devices if d.type == backend]
            if gpus:
                for d in prefs.devices:
                    d.use = (d.type == backend)
                scene.cycles.device = "GPU"
                device_used = f"GPU ({backend}: {gpus[0].name})"
                break
        except Exception:
            continue

    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Punchy"
    except Exception:
        pass
    scene.view_settings.exposure = 0.05

    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    nt = world.node_tree
    bg = nt.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.012, 0.016, 0.036, 1.0)
        bg.inputs["Strength"].default_value = 0.9

    add_compositor_bloom(scene)
    print(f"[blender-v3] {device_used} | samples={samples} | pct={pct}% | fps={fps}")
    return scene


def smooth(obj):
    if obj.type == "MESH" and obj.data.polygons:
        for p in obj.data.polygons:
            p.use_smooth = True


def make_emissive(name, color, strength=2.6):
    mat = bpy.data.materials.new(name)
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = (*color, 1.0)
    em.inputs["Strength"].default_value = strength
    nt.links.new(em.outputs["Emission"], out.inputs["Surface"])
    return mat


def make_metal(name, color=(0.2, 0.24, 0.34), metallic=0.95, roughness=0.14):
    mat = bpy.data.materials.new(name)
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    return mat


def make_sculpted_ribbon_mat(name, base_color, em_color, em_strength=1.15):
    mat = bpy.data.materials.new(name)
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.55
    bsdf.inputs["Roughness"].default_value = 0.22
    bsdf.inputs["Coat Weight"].default_value = 1.0
    bsdf.inputs["Coat Roughness"].default_value = 0.08
    bsdf.inputs["Emission Color"].default_value = (*em_color, 1.0)
    bsdf.inputs["Emission Strength"].default_value = em_strength
    return mat


def make_glass(name, color=(1.0, 0.14, 0.22), roughness=0.12, alpha=0.46):
    mat = bpy.data.materials.new(name)
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["IOR"].default_value = 1.48
    bsdf.inputs["Transmission Weight"].default_value = 0.88
    bsdf.inputs["Alpha"].default_value = alpha
    bsdf.inputs["Emission Color"].default_value = (*color, 1.0)
    bsdf.inputs["Emission Strength"].default_value = 0.45
    return mat


def make_screen_slab(name, image_path: Path, width=3.1, height=1.94, rim_color=(0.0, 0.83, 1.0)):
    bpy.ops.mesh.primitive_cube_add(size=1.0)
    slab = bpy.context.active_object
    slab.name = name
    slab.scale = (width / 2.0, 0.05, height / 2.0)
    bpy.ops.object.transform_apply(scale=True)
    bev = slab.modifiers.new("Bevel", "BEVEL")
    bev.width = 0.04
    bev.segments = 4
    slab.data.materials.append(make_metal(f"{name}_body", (0.04, 0.05, 0.09), 0.88, 0.18))
    smooth(slab)

    # Colored subtle glowing bevel rim frame
    bpy.ops.mesh.primitive_cube_add(size=1.0)
    rim = bpy.context.active_object
    rim.scale = (width / 2.0 + 0.025, 0.015, height / 2.0 + 0.025)
    bpy.ops.object.transform_apply(scale=True)
    rim.location = (0, 0.008, 0)
    rim.data.materials.append(make_emissive(f"{name}_rim", rim_color, 2.2))
    rim.parent = slab

    # Crisp real UI screenshot face
    bpy.ops.mesh.primitive_plane_add(size=1.0, rotation=(math.pi / 2, 0, 0))
    scr = bpy.context.active_object
    scr.scale = (width * 0.96, height * 0.95, 1.0)
    bpy.ops.object.transform_apply(scale=True)
    scr.location = (0, -0.058, 0)
    mat = bpy.data.materials.new(f"{name}_screen_mat")
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.08
    bsdf.inputs["Emission Strength"].default_value = 0.95
    if image_path.exists():
        img_node = nt.nodes.new("ShaderNodeTexImage")
        img_node.image = bpy.data.images.load(str(image_path), check_existing=True)
        nt.links.new(img_node.outputs["Color"], bsdf.inputs["Base Color"])
        nt.links.new(img_node.outputs["Color"], bsdf.inputs["Emission Color"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    scr.data.materials.append(mat)
    scr.parent = slab
    return slab


def add_area_light(name, loc, target, color, energy, size=4.0):
    bpy.ops.object.light_add(type="AREA", location=loc)
    lt = bpy.context.active_object
    lt.name = name
    lt.data.energy = energy
    lt.data.color = color
    lt.data.size = size
    lt.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    return lt


def add_camera(loc, target, lens=32.0, fstop=3.2):
    bpy.ops.object.camera_add(location=loc)
    cam = bpy.context.active_object
    cam.data.lens = lens
    cam.data.dof.use_dof = True
    cam.data.dof.focus_distance = (Vector(target) - Vector(loc)).length
    cam.data.dof.aperture_fstop = fstop
    cam.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.camera = cam
    return cam


def add_studio_floor(z=-1.6):
    bpy.ops.mesh.primitive_plane_add(size=55.0, location=(0, 0, z))
    fl = bpy.context.active_object
    fl.name = "ObsidianFloor"
    fl.data.materials.append(make_metal("FloorMat", (0.014, 0.018, 0.032), 0.35, 0.16))
    return fl


def add_curve_tube(name, points, radius, mat):
    cdata = bpy.data.curves.new(name, type="CURVE")
    cdata.dimensions = "3D"
    cdata.bevel_depth = radius
    cdata.bevel_resolution = 8
    spl = cdata.splines.new("NURBS")
    spl.points.add(len(points) - 1)
    for i, pt in enumerate(points):
        spl.points[i].co = (*pt, 1.0)
    spl.use_endpoint_u = True
    obj = bpy.data.objects.new(name, cdata)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    return obj


def build_shot1_broken_bridge(scene):
    """Wide, crisp, properly framed 3D Broken Bridge + glowing red glass firewall prism."""
    add_studio_floor(-1.62)
    sf = make_screen_slab("StayFinderSlab", CAP_DIR / "sf-home-viewport.png", 3.0, 1.88, (0.04, 0.78, 0.52))
    db = make_screen_slab("DineBookSlab", CAP_DIR / "db-home-viewport.png", 3.0, 1.88, (1.0, 0.34, 0.14))
    sf.location = (-2.65, 0.25, 0.08)
    sf.rotation_euler = (0.02, 0.0, 0.36)
    db.location = (2.65, 0.25, 0.08)
    db.rotation_euler = (0.02, 0.0, -0.36)

    # Tall translucent crimson glass firewall prism framed on ALL edges
    fw_parent = bpy.data.objects.new("FirewallAssembly", None)
    bpy.context.collection.objects.link(fw_parent)
    fw_parent.location = (0.0, -0.1, 0.1)

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, 0))
    wall = bpy.context.active_object
    wall.scale = (0.05, 1.45, 2.35)
    bpy.ops.object.transform_apply(scale=True)
    wall.data.materials.append(make_glass("FirewallGlass", (1.0, 0.1, 0.2), roughness=0.14, alpha=0.52))
    wall.parent = fw_parent

    edge_mat = make_emissive("FirewallEdge", (1.0, 0.14, 0.24), 3.4)
    for zpos in (-1.18, 1.18):
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, zpos))
        e = bpy.context.active_object
        e.scale = (0.065, 1.48, 0.032)
        bpy.ops.object.transform_apply(scale=True)
        e.data.materials.append(edge_mat)
        e.parent = fw_parent
    for ypos in (-0.73, 0.73):
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, ypos, 0))
        e = bpy.context.active_object
        e.scale = (0.065, 0.032, 2.38)
        bpy.ops.object.transform_apply(scale=True)
        e.data.materials.append(edge_mat)
        e.parent = fw_parent

    # Fractured glowing cables stopping short of firewall
    add_curve_tube("SeveredLeft", [(-1.35, 0.0, 0.0), (-0.85, -0.32, -0.04), (-0.36, -0.18, 0.04)], 0.045, make_emissive("CabL", (0.04, 0.88, 0.62), 2.8))
    add_curve_tube("SeveredRight", [(1.35, 0.0, 0.0), (0.85, -0.32, -0.04), (0.36, -0.18, 0.04)], 0.045, make_emissive("CabR", (1.0, 0.36, 0.12), 2.8))
    spark_mat = make_emissive("SparkTip", (1.0, 0.18, 0.28), 5.5)
    for x in (-0.36, 0.36):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.072, segments=24, ring_count=16, location=(x, -0.18, 0.04))
        sp = bpy.context.active_object
        smooth(sp)
        sp.data.materials.append(spark_mat)

    add_area_light("KeyIndigo", (-4.8, -6.2, 4.4), (0, 0, 0.1), (0.32, 0.44, 1.0), 460, 5.0)
    add_area_light("RimCoral", (5.2, 1.8, 3.6), (0, 0, 0.1), (1.0, 0.32, 0.18), 400, 4.0)
    add_area_light("RimEmerald", (-5.2, 1.8, 3.2), (0, 0, 0.1), (0.04, 0.9, 0.62), 360, 4.0)

    cam = add_camera((0.0, -9.2, 0.85), (0.0, 0.1, 0.08), lens=32.0, fstop=3.5)
    for f, loc in [(1, (-1.1, -9.4, 0.95)), (48, (0.0, -8.5, 0.72)), (96, (1.1, -9.2, 0.92))]:
        scene.frame_set(f)
        cam.location = loc
        cam.rotation_euler = (Vector((0.0, 0.1, 0.08)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        cam.keyframe_insert("location", frame=f)
        cam.keyframe_insert("rotation_euler", frame=f)

    for f, z in [(1, -1.6), (28, 0.1), (96, 0.1)]:
        scene.frame_set(f)
        fw_parent.location = (0.0, -0.1, z)
        fw_parent.keyframe_insert("location", frame=f)


def build_shot2_mesh_core(scene):
    """Smooth brushed-chrome 3D AgentMesh triangle core bridging BOTH un-cropped app slabs."""
    add_studio_floor(-1.72)
    sf = make_screen_slab("StayFinderConnected", CAP_DIR / "sf-home-viewport.png", 2.85, 1.78, (0.04, 0.8, 0.56))
    db = make_screen_slab("DineBookConnected", CAP_DIR / "db-home-viewport.png", 2.85, 1.78, (1.0, 0.42, 0.16))
    sf.location = (-3.45, 0.55, 0.12)
    sf.rotation_euler = (0.02, 0.0, 0.42)
    db.location = (3.45, 0.55, 0.12)
    db.rotation_euler = (0.02, 0.0, -0.42)

    hub = bpy.data.objects.new("AgentMeshHub", None)
    bpy.context.collection.objects.link(hub)
    hub.location = (0.0, -0.25, 0.28)

    node_positions = [(0.0, 0.0, 0.82), (-0.82, 0.0, -0.52), (0.82, 0.0, -0.52)]
    node_colors = [(0.0, 0.72, 1.0), (0.28, 0.3, 1.0), (0.76, 0.22, 1.0)]
    for i, (pos, col) in enumerate(zip(node_positions, node_colors)):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.28, segments=64, ring_count=48, location=pos)
        sp = bpy.context.active_object
        smooth(sp)
        sp.data.materials.append(make_metal(f"NodeMetal_{i}", (0.72, 0.8, 0.96), 0.96, 0.09))
        sp.parent = hub

        bpy.ops.mesh.primitive_torus_add(major_radius=0.39, minor_radius=0.028, major_segments=64, minor_segments=24, location=pos, rotation=(math.pi / 2, 0, 0))
        ring = bpy.context.active_object
        smooth(ring)
        ring.data.materials.append(make_emissive(f"NodeGlow_{i}", col, 3.2))
        ring.parent = hub

    strut_mat = make_emissive("StrutMat", (0.22, 0.52, 1.0), 2.4)
    for a, b in [(0, 1), (1, 2), (2, 0)]:
        t = add_curve_tube(f"Strut_{a}_{b}", [node_positions[a], node_positions[b]], 0.036, strut_mat)
        t.parent = hub

    add_curve_tube("BridgeL", [(-2.22, 0.05, 0.12), (-1.42, -0.62, -0.06), (-0.82, -0.25, -0.22)], 0.038, make_emissive("FlowL", (0.04, 0.86, 0.65), 2.8))
    add_curve_tube("BridgeR", [(0.82, -0.25, -0.22), (1.42, -0.62, -0.06), (2.22, 0.05, 0.12)], 0.038, make_emissive("FlowR", (1.0, 0.45, 0.14), 2.8))

    add_area_light("KeyCyan", (-3.8, -5.8, 4.4), (0, 0, 0.25), (0.05, 0.72, 1.0), 480, 4.8)
    add_area_light("RimViolet", (4.2, 2.2, 4.2), (0, 0, 0.25), (0.62, 0.22, 1.0), 420, 4.2)
    add_area_light("FillAmber", (4.4, -4.0, 2.8), (0, 0, 0.25), (1.0, 0.48, 0.16), 280, 3.8)

    for f, rotz in [(1, -0.18), (48, 0.14), (96, -0.18)]:
        scene.frame_set(f)
        hub.rotation_euler = (0.06, 0.0, rotz)
        hub.keyframe_insert("rotation_euler", frame=f)

    cam = add_camera((0.0, -10.2, 0.95), (0.0, 0.15, 0.18), lens=30.0, fstop=3.5)
    for f, loc in [(1, (-1.2, -10.5, 1.1)), (48, (0.0, -9.8, 0.78)), (96, (1.2, -10.3, 1.05))]:
        scene.frame_set(f)
        cam.location = loc
        cam.rotation_euler = (Vector((0.0, 0.15, 0.18)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        cam.keyframe_insert("location", frame=f)
        cam.keyframe_insert("rotation_euler", frame=f)


def build_shot3_aurora_ribbon(scene):
    """Sculptural metallic-silk iridescent 3D wave ribbons with dramatic studio lighting."""
    specs = [
        ("RibbonIndigo", (0.18, 0.14, 0.85), (0.28, 0.24, 1.0), 0.25, 0.3),
        ("RibbonCyan", (0.02, 0.45, 0.78), (0.0, 0.78, 1.0), 0.65, -0.35),
        ("RibbonCoral", (0.78, 0.16, 0.26), (1.0, 0.28, 0.18), -0.65, 0.55),
    ]
    ribbons = []
    for name, bcol, ecol, zoff, yoff in specs:
        pts = []
        for k in range(20):
            t = k / 19.0
            pts.append((-8.5 + t * 17.0, yoff + math.sin(t * math.pi * 2.2) * 1.15, zoff + math.cos(t * math.pi * 2.0 + zoff) * 1.25))
        cdata = bpy.data.curves.new(name, type="CURVE")
        cdata.dimensions = "3D"
        cdata.extrude = 0.68
        cdata.bevel_depth = 0.055
        cdata.bevel_resolution = 6
        spl = cdata.splines.new("NURBS")
        spl.points.add(len(pts) - 1)
        for i, pt in enumerate(pts):
            spl.points[i].co = (*pt, 1.0)
            spl.points[i].tilt = math.sin(i * 0.4) * 1.1
        spl.use_endpoint_u = True
        obj = bpy.data.objects.new(name, cdata)
        bpy.context.collection.objects.link(obj)
        obj.data.materials.append(make_sculpted_ribbon_mat(f"{name}_mat", bcol, ecol, 0.68))
        ribbons.append(obj)

    add_area_light("SweepCyan", (-5.0, -5.5, 4.5), (0, 0, 0), (0.0, 0.85, 1.0), 620, 5.5)
    add_area_light("SweepMagenta", (5.0, -4.5, -3.5), (0, 0, 0), (0.85, 0.16, 0.72), 540, 5.0)
    add_area_light("BackRim", (0.0, 3.5, 4.0), (0, 0, 0), (0.4, 0.45, 1.0), 400, 6.0)
    add_camera((0.0, -9.2, 0.0), (0.0, 0.0, 0.0), lens=32.0, fstop=2.2)

    for idx, rb in enumerate(ribbons):
        for f, rx in [(1, -0.18 + idx * 0.05), (48, 0.24 - idx * 0.06), (96, -0.18 + idx * 0.05)]:
            scene.frame_set(f)
            rb.rotation_euler = (rx, math.sin(rx) * 0.16, 0.0)
            rb.keyframe_insert("rotation_euler", frame=f)


def main():
    args = parse_args()
    clear_scene()
    scene = setup_cycles_gpu(samples=args.samples, fps=args.fps, pct=args.pct)
    if args.shot == "shot1":
        build_shot1_broken_bridge(scene)
        scene.frame_end = 96
    elif args.shot == "shot2":
        build_shot2_mesh_core(scene)
        scene.frame_end = 96
    elif args.shot == "shot3":
        build_shot3_aurora_ribbon(scene)
        scene.frame_end = 96

    t0 = time.time()
    if args.proof:
        scene.frame_set(45)
        out_path = OUT_DIR / f"{args.shot}_proof_v31.png"
        scene.render.image_settings.media_type = "IMAGE"
        scene.render.image_settings.file_format = "PNG"
        scene.render.filepath = str(out_path)
        bpy.ops.render.render(write_still=True)
        print(f"[blender-v3] Proof rendered in {time.time() - t0:.2f}s -> {out_path}")
    else:
        a, b = (int(x) for x in args.frames.split("-"))
        scene.frame_start = a
        scene.frame_end = b
        seq_dir = OUT_DIR / args.shot
        seq_dir.mkdir(parents=True, exist_ok=True)
        scene.render.image_settings.media_type = "IMAGE"
        scene.render.image_settings.file_format = "JPEG"
        scene.render.image_settings.quality = 94
        scene.render.filepath = str(seq_dir / "frame_####")
        bpy.ops.render.render(animation=True)
        print(f"[blender-v3] Frames {a}-{b} rendered in {time.time() - t0:.2f}s -> {seq_dir}")


if __name__ == "__main__":
    main()
