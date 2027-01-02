"""
Builds TWO brand-new, separate V1 visual treatments (leaving ALL old files untouched!):
  1. Centered Circle (face-centered using `desertant eye` face_boxes.json)
     -> `video-saas/out/vo-processed/centered-circle-intermediates/`
     -> `video-saas/out/agentmesh-saas-2min-v1-centered-circle.mp4`
  2. Background-Removed Floating Cutout (Robust Video Matting ONNX, temporal r1..r4,
     face-centered, feathered shoulder fade + subtle anodized rim glow!)
     -> `video-saas/out/vo-processed/cutout-intermediates/`
     -> `video-saas/out/agentmesh-saas-2min-v1-cutout-preview.mp4`
  3. Visual comparison sheet (Old Circle vs Centered Circle vs Cutout)
     -> `video-saas/out/compare-old-vs-centered-vs-cutout.png`
  4. Full 8-scene cutout contact sheet
     -> `video-saas/out/vo-cutout-sheet.png`
"""
import json
import subprocess
from pathlib import Path

import cv2
import numpy as np
import onnxruntime as ort

ROOT = Path(__file__).resolve().parent.parent
VO_RAW_DIR = ROOT / "vo"
CLEAN_DIR = ROOT / "out" / "vo-processed" / "clean"
ASSETS_DIR = ROOT / "out" / "vo-processed" / "assets"
OLD_INTER_DIR = ROOT / "out" / "vo-processed" / "intermediates"
CENTERED_DIR = ROOT / "out" / "vo-processed" / "centered-circle-intermediates"
CUTOUT_DIR = ROOT / "out" / "vo-processed" / "cutout-intermediates"
MODEL_PATH = ROOT / "out" / "vo-processed" / "models" / "rvm_mobilenetv3_fp32.onnx"
FACE_JSON = ROOT / "out" / "vo-processed" / "face_boxes.json"
BASE_VIDEO = ROOT / "out" / "agentmesh-saas-2min-no-vo.mp4"

OUT_CENTERED = ROOT / "out" / "agentmesh-saas-2min-v1-centered-circle.mp4"
OUT_CUTOUT = ROOT / "out" / "agentmesh-saas-2min-v1-cutout-preview.mp4"
OUT_CUTOUT_SHEET = ROOT / "out" / "vo-cutout-sheet.png"
OUT_COMPARE = ROOT / "out" / "compare-old-vs-centered-vs-cutout.png"

SCHEDULE = [
    {"key": "S01_V1", "raw": "S01_V1.mp4", "clean": "S01_V1.wav", "speaker": "V1", "scene": "01 · Hook", "start": 5.90, "speed": 1.00, "cx": 1608, "cy": 726, "kx": 1590, "ky": 760},
    {"key": "S02_V1", "raw": "S02_V1.mp4", "clean": "S02_V1.wav", "speaker": "V1", "scene": "02 · Meet AgentMesh", "start": 10.35, "speed": 1.00, "cx": 42, "cy": 726, "kx": 20, "ky": 760},
    {"key": "S03_V1", "raw": "S03_V1.mp4", "clean": "S03_V1.wav", "speaker": "V1", "scene": "03 · Three Live Sites", "start": 21.35, "speed": 1.00, "cx": 42, "cy": 134, "kx": 26, "ky": 115},
    {"key": "S04_V1", "raw": "S04_V1.mp4", "clean": "S04_V1.wav", "speaker": "V1", "scene": "04 · Build in Studio", "start": 39.20, "speed": 0.90, "cx": 1608, "cy": 726, "kx": 1590, "ky": 760},
    {"key": "S05_V1", "raw": "S05_V1.mp4", "clean": "S05_V1.wav", "speaker": "V1", "scene": "05 · Visibility Modes", "start": 47.25, "speed": 1.00, "cx": 1608, "cy": 726, "kx": 1590, "ky": 760},
    {"key": "S06_V1", "raw": "S06_V1.mp4", "clean": "S06_V1.wav", "speaker": "V1", "scene": "06 · Cross-Origin Privacy", "start": 68.40, "speed": 1.00, "cx": 1608, "cy": 726, "kx": 1590, "ky": 760},
    {"key": "S09_V1", "raw": "S09_V1.mp4", "clean": "S09_V1.wav", "speaker": "V1", "scene": "09 · Pricing & Payouts", "start": 104.20, "speed": 0.90, "cx": 1608, "cy": 726, "kx": 1590, "ky": 760},
    {"key": "S10_V1", "raw": "S10.V1.mp4", "clean": "S10_V1.wav", "speaker": "V1", "scene": "10 · End Card", "start": 113.50, "speed": 0.90, "cx": 1608, "cy": 726, "kx": 1590, "ky": 760},
]

MASK_PNG = ASSETS_DIR / "circle_mask.png"
RING_V1 = ASSETS_DIR / "ring_v1.png"
RING_V2 = ASSETS_DIR / "ring_v2.png"


def probe_duration(path: Path) -> float:
    out = subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(path)],
        text=True,
    ).strip()
    return float(out)


def load_face_boxes() -> dict:
    return json.loads(FACE_JSON.read_text(encoding="utf-8-sig"))


def compute_centered_square(face: dict, side_scale: float = 1.62) -> tuple[int, int, int]:
    """Return (crop_cx, crop_cy, side) centered on true face with ideal headroom."""
    cx = float(face["cx"])
    cy = float(face["cy"])
    fh = float(face["fh"])
    # Size square so head/headphones breathe nicely (not cramped!)
    side = int(round(max(520.0, min(680.0, fh * side_scale))))
    # Shift vertical center slightly UP so eyes sit ~40% down and hair/headphones fit!
    crop_cy = int(round(cy - fh * 0.08))
    crop_cx = int(round(cx))
    return crop_cx, crop_cy, side


def extract_padded_crop(frame: np.ndarray, cx: int, cy: int, side_w: int, side_h: int) -> np.ndarray:
    """Crop centered at (cx, cy) with soft edge replication if extending past frame border."""
    h, w = frame.shape[:2]
    x0 = cx - side_w // 2
    y0 = cy - side_h // 2
    x1 = x0 + side_w
    y1 = y0 + side_h
    pad_l = max(0, -x0)
    pad_t = max(0, -y0)
    pad_r = max(0, x1 - w)
    pad_b = max(0, y1 - h)
    if pad_l or pad_t or pad_r or pad_b:
        frame = cv2.copyMakeBorder(frame, pad_t, pad_b, pad_l, pad_r, cv2.BORDER_REFLECT_101)
        x0 += pad_l
        y0 += pad_t
    return frame[y0:y0 + side_h, x0:x0 + side_w]


def build_centered_circle_clip(item: dict, face: dict) -> dict:
    """Builds a face-centered circular intermediate MOV using soft-edge shift."""
    raw = VO_RAW_DIR / item["raw"]
    clean = CLEAN_DIR / item["clean"]
    out_mov = CENTERED_DIR / f"{item['key']}_centered_circle.mov"

    speed = float(item["speed"])
    pts_factor = 1.0 / speed
    cx, cy, side = compute_centered_square(face, side_scale=1.60)
    # Use a temporary shifted H.264 stream (fast!) then apply supersampled circle mask + ring
    cap = cv2.VideoCapture(str(raw))
    in_fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    tmp_shifted = CENTERED_DIR / f"{item['key']}_shifted_tmp.mp4"
    fourcc = cv2.VideoWriter_fourcc(*"mp4v")
    vw = cv2.VideoWriter(str(tmp_shifted), fourcc, in_fps, (224, 224))
    while True:
        ok, fr = cap.read()
        if not ok:
            break
        sq = extract_padded_crop(fr, cx, cy, side, side)
        sq = cv2.resize(sq, (224, 224), interpolation=cv2.INTER_AREA)
        vw.write(sq)
    cap.release()
    vw.release()

    ring = RING_V1 if item["speaker"] == "V1" else RING_V2
    vf = (
        f"[0:v]setpts={pts_factor:.6f}*PTS,fps=30,"
        f"pad=272:272:24:24:color=0x00000000,format=rgba[vid];"
        f"[2:v]format=gray[msk];"
        f"[vid][msk]alphamerge[circ];"
        f"[3:v]format=rgba,split=2[rng_bg][rng_pill_src];"
        f"[rng_pill_src]crop=180:34:46:232[pill];"
        f"[rng_bg][circ]overlay=0:0:format=auto[tmp];"
        f"[tmp][pill]overlay=46:232:format=auto[outv];"
        f"[1:a]highpass=f=80,atempo={speed:.4f},"
        f"loudnorm=I=-16:TP=-1.5:LRA=9,aresample=48000[outa]"
    )
    subprocess.check_call(
        [
            "ffmpeg", "-y",
            "-i", str(tmp_shifted),
            "-i", str(clean),
            "-loop", "1", "-i", str(MASK_PNG),
            "-loop", "1", "-i", str(ring),
            "-filter_complex", vf,
            "-map", "[outv]", "-map", "[outa]",
            "-shortest", "-c:v", "qtrle", "-pix_fmt", "argb", "-c:a", "pcm_s16le",
            str(out_mov),
        ],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    tmp_shifted.unlink(missing_ok=True)
    dur = probe_duration(out_mov)
    print(f"  [CENTERED] {out_mov.name}: cx={cx} cy={cy} side={side} -> {dur:.2f}s")
    return {**item, "intermediate": str(out_mov), "duration": round(dur, 3), "end": round(item["start"] + dur, 3), "x": item["cx"], "y": item["cy"]}


def build_cutout_clip(item: dict, face: dict, sess: ort.InferenceSession) -> dict:
    """Runs Robust Video Matting (temporal r1..r4) + face-recentering -> transparent ARGB MOV."""
    raw = VO_RAW_DIR / item["raw"]
    clean = CLEAN_DIR / item["clean"]
    out_mov = CUTOUT_DIR / f"{item['key']}_cutout.mov"

    speed = float(item["speed"])
    pts_factor = 1.0 / speed
    cx, cy, _ = compute_centered_square(face, side_scale=1.60)

    # Tall portrait window (300 x 320 canvas from 576 x 614 centered on face & shoulders!)
    OUT_W, OUT_H = 300, 320
    crop_w = 576
    crop_h = 614
    crop_cy = int(round(face["cy"] + face["fh"] * 0.14))  # shows hair, headphones, face & upper jacket

    # Soft bottom feather ramp so jacket melts smoothly into dark stage (no flat edge!)
    feather = np.ones((OUT_H, OUT_W), dtype=np.float32)
    fade_rows = 54
    feather[-fade_rows:, :] = np.linspace(1.0, 0.0, fade_rows, dtype=np.float32)[:, None] ** 1.35

    # Subtle side edge fade only on far 6px to avoid hard clip if shoulder hits frame edge
    feather[:, :6] *= np.linspace(0.0, 1.0, 6, dtype=np.float32)[None, :]
    feather[:, -6:] *= np.linspace(1.0, 0.0, 6, dtype=np.float32)[None, :]

    # Semantic soft rim glow color (BGR): sage for V1, amber for V2
    glow_rgb = np.array([92, 214, 141], dtype=np.float32) if item["speaker"] == "V1" else np.array([216, 167, 92], dtype=np.float32)

    cap = cv2.VideoCapture(str(raw))
    in_fps = cap.get(cv2.CAP_PROP_FPS) or 30.0

    # Pipe raw RGBA frames directly into FFmpeg qtrle encoder (super fast, lossless alpha!)
    tmp_video = CUTOUT_DIR / f"{item['key']}_cutout_raw.mov"
    ff = subprocess.Popen(
        [
            "ffmpeg", "-y",
            "-f", "rawvideo", "-pix_fmt", "rgba",
            "-s", f"{OUT_W}x{OUT_H}", "-r", f"{in_fps:.4f}",
            "-i", "-",
            "-c:v", "qtrle", "-pix_fmt", "argb",
            str(tmp_video),
        ],
        stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )

    rec = [np.zeros((1, 1, 1, 1), dtype=np.float32) for _ in range(4)]
    ds_ratio = np.array([0.5], dtype=np.float32)

    frame_count = 0
    while True:
        ok, bgr = cap.read()
        if not ok:
            break
        # Shift horizontally around detected face center; keep shoulders full
        crop_bgr = extract_padded_crop(bgr, cx, crop_cy, crop_w, crop_h)
        crop_rgb = cv2.cvtColor(crop_bgr, cv2.COLOR_BGR2RGB)
        # Feed into RVM (1, 3, H, W) float32 [0..1]
        inp = crop_rgb.astype(np.float32).transpose(2, 0, 1)[None] / 255.0
        fgr, pha, *rec = sess.run(
            None,
            {
                "src": inp,
                "r1i": rec[0], "r2i": rec[1], "r3i": rec[2], "r4i": rec[3],
                "downsample_ratio": ds_ratio,
            },
        )
        fg = (fgr[0].transpose(1, 2, 0).clip(0, 1) * 255.0).astype(np.uint8)
        alpha = pha[0, 0].clip(0, 1)

        # Resize smoothly to output cutout size
        fg_s = cv2.resize(fg, (OUT_W, OUT_H), interpolation=cv2.INTER_AREA)
        a_s = cv2.resize(alpha, (OUT_W, OUT_H), interpolation=cv2.INTER_AREA)

        # Gentle alpha cleanup: suppress faint curtain ghosting (<0.08 -> 0) & apply feather
        a_s = np.clip((a_s - 0.06) / 0.88, 0.0, 1.0)
        a_s = cv2.GaussianBlur(a_s, (3, 3), 0.6)
        a_final = a_s * feather

        # Subtle glowing rim halo behind person (outer dilated alpha minus inner alpha)
        halo_a = cv2.GaussianBlur(a_final, (21, 21), 6.0)
        rim = np.clip(halo_a - a_final, 0.0, 1.0) * 0.42
        # Composite person OVER soft sage/amber rim glow on transparent canvas
        out_a = np.clip(a_final + rim * (1.0 - a_final), 0.0, 1.0)
        safe_a = np.maximum(out_a, 1e-4)[:, :, None]
        rgb_mix = (
            fg_s.astype(np.float32) * a_final[:, :, None]
            + glow_rgb[None, None, :] * (rim * (1.0 - a_final))[:, :, None]
        ) / safe_a
        rgba = np.empty((OUT_H, OUT_W, 4), dtype=np.uint8)
        rgba[:, :, :3] = np.clip(rgb_mix, 0, 255).astype(np.uint8)
        rgba[:, :, 3] = np.clip(out_a * 255.0, 0, 255).astype(np.uint8)

        ff.stdin.write(rgba.tobytes())
        frame_count += 1

    cap.release()
    ff.stdin.close()
    ff.wait()

    # Apply speed factor + mux denoised audio into final reusable cutout MOV
    subprocess.check_call(
        [
            "ffmpeg", "-y",
            "-i", str(tmp_video),
            "-i", str(clean),
            "-filter_complex",
            f"[0:v]setpts={pts_factor:.6f}*PTS,fps=30,format=argb[outv];"
            f"[1:a]highpass=f=80,atempo={speed:.4f},loudnorm=I=-16:TP=-1.5:LRA=9,aresample=48000[outa]",
            "-map", "[outv]", "-map", "[outa]",
            "-shortest", "-c:v", "qtrle", "-pix_fmt", "argb", "-c:a", "pcm_s16le",
            str(out_mov),
        ],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    tmp_video.unlink(missing_ok=True)
    dur = probe_duration(out_mov)
    print(f"  [CUTOUT]   {out_mov.name}: {frame_count} frames, cx={cx} -> {dur:.2f}s")
    return {**item, "intermediate": str(out_mov), "duration": round(dur, 3), "end": round(item["start"] + dur, 3), "x": item["kx"], "y": item["ky"]}


def composite_video(entries: list[dict], out_path: Path):
    print(f"\n[COMPOSITE] Rendering {out_path.name}...")
    inputs = ["-i", str(BASE_VIDEO)]
    for e in entries:
        inputs += ["-i", e["intermediate"]]

    fc = []
    last_v = "0:v"
    for idx, e in enumerate(entries, start=1):
        st, dur, en = e["start"], e["duration"], e["end"]
        fade_in = min(0.24, dur / 4)
        fade_out_st = max(0.0, dur - 0.24)
        fc.append(
            f"[{idx}:v]format=yuva420p,"
            f"fade=t=in:st=0:d={fade_in:.2f}:alpha=1,"
            f"fade=t=out:st={fade_out_st:.2f}:d=0.24:alpha=1,"
            f"setpts=PTS+{st:.3f}/TB[pip{idx}]"
        )
        nxt = f"v{idx}"
        fc.append(
            f"[{last_v}][pip{idx}]overlay=x={e['x']}:y={e['y']}:"
            f"enable='between(t,{st:.3f},{en:.3f})':eof_action=pass[{nxt}]"
        )
        last_v = nxt

    a_lbls = []
    for idx, e in enumerate(entries, start=1):
        delay_ms = int(round(e["start"] * 1000))
        lbl = f"a{idx}"
        fc.append(f"[{idx}:a]adelay={delay_ms}|{delay_ms},apad=whole_dur=120[{lbl}]")
        a_lbls.append(f"[{lbl}]")

    fc.append(f"{''.join(a_lbls)}amix=inputs={len(entries)}:normalize=0:dropout_transition=0,asplit=2[vo_mix][vo_sc]")
    fc.append("[0:a]volume=0.82[bg_raw]")
    fc.append("[bg_raw][vo_sc]sidechaincompress=threshold=0.03:ratio=6:attack=40:release=420:makeup=1[bg_duck]")
    fc.append("[bg_duck][vo_mix]amix=inputs=2:duration=first:normalize=0:dropout_transition=0,loudnorm=I=-14:TP=-1.5:LRA=11[outa]")

    subprocess.check_call(
        [
            "ffmpeg", "-y", *inputs,
            "-filter_complex", ";".join(fc),
            "-map", f"[{last_v}]", "-map", "[outa]",
            "-c:v", "libx264", "-crf", "17", "-preset", "medium",
            "-pix_fmt", "yuv420p", "-r", "30",
            "-c:a", "aac", "-b:a", "192k", "-t", "120",
            "-movflags", "+faststart",
            str(out_path),
        ],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    print(f"        ✓ Saved {out_path} ({out_path.stat().st_size / (1024 * 1024):.2f} MB)")


def build_sheets(cutout_entries: list[dict]):
    # 1. Full 8-scene cutout contact sheet
    stills_dir = ROOT / "out" / "vo-check" / "cutout-stills"
    stills_dir.mkdir(parents=True, exist_ok=True)
    imgs = []
    for e in cutout_entries:
        mid = e["start"] + e["duration"] / 2.0
        p = stills_dir / f"{e['key']}.jpg"
        subprocess.check_call(
            ["ffmpeg", "-y", "-ss", f"{mid:.2f}", "-i", str(OUT_CUTOUT), "-frames:v", "1", "-q:v", "2", str(p)],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
        imgs.append(p)
    inputs = [x for p in imgs for x in ("-i", str(p))]
    flt = (
        ";".join(f"[{i}:v]scale=960:540[v{i}]" for i in range(len(imgs)))
        + ";" + "".join(f"[v{i}]" for i in range(len(imgs)))
        + "xstack=inputs=8:layout=0_0|960_0|0_540|960_540|0_1080|960_1080|0_1620|960_1620[out]"
    )
    subprocess.check_call(["ffmpeg", "-y", *inputs, "-filter_complex", flt, "-map", "[out]", str(OUT_CUTOUT_SHEET)],
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    # 2. Close-up 3-way comparison crop on S05_V1 (t=53.5s) bottom-right!
    old_mp4 = ROOT / "out" / "agentmesh-saas-2min-v1-preview.mp4"
    t = "53.5"
    comp_paths = []
    for name, src in [("old", old_mp4), ("centered", OUT_CENTERED), ("cutout", OUT_CUTOUT)]:
        p = stills_dir / f"cmp_{name}.png"
        subprocess.check_call(
            ["ffmpeg", "-y", "-ss", t, "-i", str(src), "-frames:v", "1",
             "-vf", "crop=420:420:1500:660", str(p)],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
        comp_paths.append(p)
    subprocess.check_call(
        [
            "ffmpeg", "-y",
            "-i", str(comp_paths[0]),
            "-i", str(comp_paths[1]),
            "-i", str(comp_paths[2]),
            "-filter_complex", "hstack=inputs=3",
            str(OUT_COMPARE),
        ],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    print(f"[QA] Saved {OUT_CUTOUT_SHEET.name} & {OUT_COMPARE.name}")


def main():
    CENTERED_DIR.mkdir(parents=True, exist_ok=True)
    CUTOUT_DIR.mkdir(parents=True, exist_ok=True)
    faces = load_face_boxes()

    print("=== 1/2 Building Face-Centered Circle Intermediates ===")
    centered_entries = []
    for item in SCHEDULE:
        centered_entries.append(build_centered_circle_clip(item, faces[item["raw"].replace(".mp4", "")]))
    (CENTERED_DIR / "vo_centered_manifest.json").write_text(json.dumps(centered_entries, indent=2), encoding="utf-8")

    print("\n=== 2/2 Building Background-Removed Cutout Intermediates (RVM ONNX) ===")
    providers = ["CPUExecutionProvider"]
    sess = ort.InferenceSession(str(MODEL_PATH), providers=providers)
    cutout_entries = []
    for item in SCHEDULE:
        cutout_entries.append(build_cutout_clip(item, faces[item["raw"].replace(".mp4", "")], sess))
    (CUTOUT_DIR / "vo_cutout_manifest.json").write_text(json.dumps(cutout_entries, indent=2), encoding="utf-8")

    composite_video(centered_entries, OUT_CENTERED)
    composite_video(cutout_entries, OUT_CUTOUT)
    build_sheets(cutout_entries)
    print("\nALL DONE! Old files untouched; new centered-circle & cutout previews ready.")


if __name__ == "__main__":
    main()
