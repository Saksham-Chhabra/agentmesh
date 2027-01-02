"""
Composite V1 circular facecam clips + V2 empty placeholder onto
video-saas/out/agentmesh-saas-2min-no-vo.mp4.

Preserves original videos as backups and outputs:
  video-saas/out/agentmesh-saas-2min-v1-facecam.mp4
"""

from __future__ import annotations

import argparse
import math
import os
import subprocess
import wave
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
VIDEO_SAAS = ROOT / "video-saas"
BASE_VIDEO = VIDEO_SAAS / "out" / "agentmesh-saas-2min-no-vo.mp4"
VO_DIR = VIDEO_SAAS / "vo"
OUT_VIDEO = VIDEO_SAAS / "out" / "agentmesh-saas-2min-v1-facecam.mp4"
WORK_DIR = VIDEO_SAAS / "out" / "_build_v1_facecam"

TOTAL_DUR = 120.0
FPS = 30
SR = 48000

# Circular bubble geometry (bottom-left corner of 1920x1080)
BUBBLE_D = 156           # sleek small inner circle diameter (px)
RING_W = 3               # crisp outer ring stroke (px)
PAD = 20                 # canvas padding around circle for shadow + bottom pill
BOX_W = BUBBLE_D + PAD * 2
BOX_H = BUBBLE_D + PAD * 2 + 14
BOX_X = 20               # left edge of overlay box
BOX_Y = 1080 - BOX_H - 10  # tight bottom-left anchor clear of cards & captions

# Face crop inside 576x1280 portrait source clips
# Visually verified across all 8 clips: face center is around x=242px, y=512px.
CROP_SIZE = 540
CROP_X = 0               # 0..540 centers face horizontally
CROP_Y = 258             # 258..798 frames hair, headphones, face & collar cleanly

# Subtle exposure/contrast/sharpness lift so the narrator reads bright & crisp against the dark UI
FACE_EQ = "eq=brightness=0.07:contrast=1.08:saturation=1.06,unsharp=3:3:0.35:3:3:0.0"

# (filename, start_on_timeline, trim_in, trim_out)
# Speech bounds measured at -36dB RMS with 0.12s lead-in / 0.18s tail safety margin.
V1_CLIPS = [
    ("S01_V1.mp4", 6.50,   0.78, 3.54),   # 2.76s -> ends   9.26s (slot end   9.70s)
    ("S02_V1.mp4", 10.40,  0.00, 10.28),  # 10.28s -> ends 20.68s (scene 03  21.00s)
    ("S03_V1.mp4", 21.40,  0.18, 3.70),   # 3.52s -> ends  24.92s (V2 starts 25.50s)
    ("S04_V1.mp4", 40.70,  1.04, 5.84),   # 4.80s -> ends  45.50s (scene 05  47.00s)
    ("S05_V1.mp4", 47.40,  0.38, 12.46),  # 12.08s -> ends 59.48s (scene 06  60.00s)
    ("S06_V1.mp4", 68.70,  0.28, 6.91),   # 6.63s -> ends  75.33s (scene 07  76.00s)
    ("S09_V1.mp4", 102.40, 0.60, 6.54),   # 5.94s -> ends 108.34s (V2 starts 108.70s)
    ("S10.V1.mp4", 113.40, 0.42, 5.00),   # 4.58s -> ends 117.98s (video end 120.00s)
]

# V2 placeholder windows matching video-saas/script.md (silent, no VO)
V2_SLOTS = [
    (0.40,   6.20),    # S01_V2
    (25.50,  32.30),   # S03_V2
    (33.40,  40.40),   # S04_V2
    (60.40,  68.40),   # S06_V2
    (76.40,  89.20),   # S07_V2
    (90.40,  101.40),  # S08_V2
    (108.70, 112.60),  # S09_V2
]

# Brand palette matching AgentMesh video theme
ACCENT_V1 = (85, 197, 122, 255)      # sage/emerald green
ACCENT_V2 = (229, 169, 92, 220)      # warm amber (muted dashed placeholder)
BG_DARK = (16, 19, 24, 232)          # dark charcoal frosted card


def load_font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont:
    candidates = [
        r"C:\Windows\Fonts\segoeuib.ttf" if bold else r"C:\Windows\Fonts\segoeui.ttf",
        r"C:\Windows\Fonts\arialbd.ttf" if bold else r"C:\Windows\Fonts\arial.ttf",
    ]
    for path in candidates:
        if os.path.exists(path):
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def build_assets(out_dir: Path) -> tuple[Path, Path, Path]:
    """Generate 4x-supersampled antialiased circle mask, V1 ring overlay, and V2 placeholder."""
    out_dir.mkdir(parents=True, exist_ok=True)
    ss = 4

    # 1. Pure grayscale circle mask (BUBBLE_D x BUBBLE_D) for alphamerge on cropped facecam
    mask_hi = Image.new("L", (BUBBLE_D * ss, BUBBLE_D * ss), 0)
    md = ImageDraw.Draw(mask_hi)
    md.ellipse([0, 0, BUBBLE_D * ss - 1, BUBBLE_D * ss - 1], fill=255)
    mask_path = out_dir / "circle_mask.png"
    mask_hi.resize((BUBBLE_D, BUBBLE_D), Image.Resampling.LANCZOS).save(mask_path)

    # Geometry inside BOX_W x BOX_H
    cx_hi = (PAD + BUBBLE_D / 2) * ss
    cy_hi = (PAD + BUBBLE_D / 2) * ss
    r_hi = (BUBBLE_D / 2) * ss
    ring_hi = RING_W * ss

    def make_shadow() -> Image.Image:
        sh = Image.new("RGBA", (BOX_W * ss, BOX_H * ss), (0, 0, 0, 0))
        sd = ImageDraw.Draw(sh)
        off_y = 5 * ss
        sd.ellipse(
            [cx_hi - r_hi - 2 * ss, cy_hi - r_hi - 2 * ss + off_y,
             cx_hi + r_hi + 2 * ss, cy_hi + r_hi + 2 * ss + off_y],
            fill=(0, 0, 0, 165),
        )
        return sh.filter(ImageFilter.GaussianBlur(radius=7 * ss))

    def draw_pill(img: Image.Image, text: str, dot_color: tuple[int, int, int, int], text_color=(240, 244, 248, 255)):
        d = ImageDraw.Draw(img)
        font = load_font(11 * ss, bold=True)
        bbox = d.textbbox((0, 0), text, font=font)
        tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
        dot_r = 3 * ss
        gap = 5 * ss
        pad_x = 9 * ss
        pw = pad_x * 2 + dot_r * 2 + gap + tw
        ph = 21 * ss
        px = cx_hi - pw / 2
        py = cy_hi + r_hi - 5 * ss
        d.rounded_rectangle(
            [px, py, px + pw, py + ph],
            radius=ph / 2,
            fill=(14, 17, 22, 245),
            outline=(255, 255, 255, 44),
            width=int(1.2 * ss),
        )
        dot_cx = px + pad_x + dot_r
        dot_cy = py + ph / 2
        d.ellipse([dot_cx - dot_r, dot_cy - dot_r, dot_cx + dot_r, dot_cy + dot_r], fill=dot_color)
        tx = dot_cx + dot_r + gap
        ty = py + (ph - th) / 2 - bbox[1]
        d.text((tx, ty), text, font=font, fill=text_color)

    # 2. V1 ring + outer-only shadow + badge overlay (100% transparent center so facecam is never darkened!)
    v1_shadow = make_shadow()
    # Punch out the entire inner circle from the shadow layer so it ONLY falls outside the ring
    punch_hi = Image.new("L", (BOX_W * ss, BOX_H * ss), 255)
    pd = ImageDraw.Draw(punch_hi)
    pd.ellipse(
        [cx_hi - r_hi, cy_hi - r_hi, cx_hi + r_hi, cy_hi + r_hi],
        fill=0,
    )
    sh_r, sh_g, sh_b, sh_a = v1_shadow.split()
    sh_a = Image.fromarray(np.minimum(np.array(sh_a), np.array(punch_hi)))
    v1_shadow = Image.merge("RGBA", (sh_r, sh_g, sh_b, sh_a))

    v1_ring = Image.new("RGBA", (BOX_W * ss, BOX_H * ss), (0, 0, 0, 0))
    d1 = ImageDraw.Draw(v1_ring)
    # Outer dark subtle bezel
    d1.ellipse(
        [cx_hi - r_hi - ring_hi - 1 * ss, cy_hi - r_hi - ring_hi - 1 * ss,
         cx_hi + r_hi + ring_hi + 1 * ss, cy_hi + r_hi + ring_hi + 1 * ss],
        outline=(8, 10, 14, 220),
        width=int(ring_hi + 2 * ss),
    )
    # Emerald ring stroke
    d1.ellipse(
        [cx_hi - r_hi - ring_hi / 2, cy_hi - r_hi - ring_hi / 2,
         cx_hi + r_hi + ring_hi / 2, cy_hi + r_hi + ring_hi / 2],
        outline=ACCENT_V1,
        width=ring_hi,
    )
    v1_comp = Image.alpha_composite(v1_shadow, v1_ring)
    draw_pill(v1_comp, "V1 · AgentMesh", ACCENT_V1)
    v1_path = out_dir / "v1_ring_overlay.png"
    v1_comp.resize((BOX_W, BOX_H), Image.Resampling.LANCZOS).save(v1_path)

    # 3. V2 empty placeholder circle (shadow + frosted dark disc + dashed ring + minimal avatar + text + pill)
    v2_shadow = make_shadow()
    v2_body = Image.new("RGBA", (BOX_W * ss, BOX_H * ss), (0, 0, 0, 0))
    d2 = ImageDraw.Draw(v2_body)
    d2.ellipse([cx_hi - r_hi, cy_hi - r_hi, cx_hi + r_hi, cy_hi + r_hi], fill=BG_DARK)

    # Subtle inner radial-ish highlight rim
    d2.ellipse(
        [cx_hi - r_hi + 6 * ss, cy_hi - r_hi + 6 * ss,
         cx_hi + r_hi - 6 * ss, cy_hi + r_hi - 6 * ss],
        outline=(255, 255, 255, 18),
        width=int(1.5 * ss),
    )

    # Dashed circular border around placeholder
    num_dashes = 28
    dash_deg = 360.0 / num_dashes
    dash_bbox = [
        cx_hi - r_hi - ring_hi / 2, cy_hi - r_hi - ring_hi / 2,
        cx_hi + r_hi + ring_hi / 2, cy_hi + r_hi + ring_hi / 2,
    ]
    for i in range(num_dashes):
        a0 = i * dash_deg
        a1 = a0 + dash_deg * 0.56
        d2.arc(dash_bbox, start=a0, end=a1, fill=ACCENT_V2, width=ring_hi)

    # Minimal clean avatar silhouette (subtle upper center)
    head_r = 18 * ss
    head_cy = cy_hi - 24 * ss
    d2.ellipse(
        [cx_hi - head_r, head_cy - head_r, cx_hi + head_r, head_cy + head_r],
        fill=(148, 163, 184, 58),
    )
    sh_w, sh_h = 36 * ss, 21 * ss
    d2.pieslice(
        [cx_hi - sh_w, cy_hi + 0 * ss, cx_hi + sh_w, cy_hi + 0 * ss + sh_h * 2],
        start=180, end=360,
        fill=(148, 163, 184, 50),
    )

    # Label text inside placeholder
    font_big = load_font(15 * ss, bold=True)
    font_sub = load_font(9 * ss, bold=False)
    t1 = "V2 CLIP"
    b1 = d2.textbbox((0, 0), t1, font=font_big)
    d2.text(
        (cx_hi - (b1[2] - b1[0]) / 2, cy_hi + 26 * ss - b1[1]),
        t1, font=font_big, fill=(226, 232, 240, 215),
    )
    t2 = "PLACEHOLDER · NO VO"
    b2 = d2.textbbox((0, 0), t2, font=font_sub)
    d2.text(
        (cx_hi - (b2[2] - b2[0]) / 2, cy_hi + 46 * ss - b2[1]),
        t2, font=font_sub, fill=(148, 163, 184, 190),
    )

    v2_comp = Image.alpha_composite(v2_shadow, v2_body)
    draw_pill(v2_comp, "V2 · Websites", ACCENT_V2, text_color=(226, 232, 240, 230))
    v2_path = out_dir / "v2_placeholder.png"
    v2_comp.resize((BOX_W, BOX_H), Image.Resampling.LANCZOS).save(v2_path)

    return mask_path, v1_path, v2_path


def render_preview(mask_path: Path, v1_path: Path, v2_path: Path, out_dir: Path) -> None:
    """Render 4 static preview frames so placement & face framing can be verified before full render."""
    samples = [
        ("preview_03s_v2_placeholder.jpg", 3.0,  "v2", None),
        ("preview_15s_v1_active.jpg",      15.0, "v1", ("S02_V1.mp4", 4.6)),
        ("preview_23s_v1_cards.jpg",       23.0, "v1", ("S03_V1.mp4", 1.8)),
        ("preview_52s_v1_modes.jpg",       52.0, "v1", ("S05_V1.mp4", 5.0)),
    ]
    mask_im = Image.open(mask_path).convert("L")
    v1_ring = Image.open(v1_path).convert("RGBA")
    v2_ph = Image.open(v2_path).convert("RGBA")

    for out_name, t_base, kind, v1_info in samples:
        base_jpg = out_dir / f"_base_{out_name}"
        subprocess.run(
            ["ffmpeg", "-y", "-v", "error", "-ss", f"{t_base:.2f}",
             "-i", str(BASE_VIDEO), "-frames:v", "1", str(base_jpg)],
            check=True,
        )
        frame = Image.open(base_jpg).convert("RGBA")
        if kind == "v2":
            frame.alpha_composite(v2_ph, (BOX_X, BOX_Y))
        else:
            clip_name, clip_t = v1_info
            face_jpg = out_dir / f"_face_{out_name}"
            vf = f"crop={CROP_SIZE}:{CROP_SIZE}:{CROP_X}:{CROP_Y},{FACE_EQ},scale={BUBBLE_D}:{BUBBLE_D}:flags=lanczos"
            subprocess.run(
                ["ffmpeg", "-y", "-v", "error", "-ss", f"{clip_t:.2f}",
                 "-i", str(VO_DIR / clip_name), "-vf", vf, "-frames:v", "1", str(face_jpg)],
                check=True,
            )
            face = Image.open(face_jpg).convert("RGBA")
            face.putalpha(mask_im)
            frame.alpha_composite(face, (BOX_X + PAD, BOX_Y + PAD))
            frame.alpha_composite(v1_ring, (BOX_X, BOX_Y))

        out_path = out_dir / out_name
        frame.convert("RGB").save(out_path, quality=92)
        print(f"Saved preview: {out_path}")


def read_wav_stereo_f32(path: Path) -> np.ndarray:
    with wave.open(str(path), "rb") as w:
        assert w.getframerate() == SR, f"Expected {SR}Hz, got {w.getframerate()}"
        assert w.getnchannels() == 2, f"Expected stereo, got {w.getnchannels()}"
        raw = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16)
    return raw.reshape(-1, 2).astype(np.float32) / 32768.0


def build_master_audio(out_dir: Path) -> Path:
    """Build 120.0s 48kHz stereo master: polished V1 VO + smoothly ducked base music bed."""
    total_samples = int(TOTAL_DUR * SR)

    # Extract base music bed at 48kHz stereo PCM
    bg_wav = out_dir / "_bg_music.wav"
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-i", str(BASE_VIDEO),
         "-vn", "-ar", str(SR), "-ac", "2", "-c:a", "pcm_s16le", str(bg_wav)],
        check=True,
    )
    bg = read_wav_stereo_f32(bg_wav)
    if len(bg) < total_samples:
        bg = np.pad(bg, ((0, total_samples - len(bg)), (0, 0)))
    else:
        bg = bg[:total_samples]

    # Build V1 track and smooth ducking envelope
    vo = np.zeros((total_samples, 2), dtype=np.float32)
    env = np.full(total_samples, 0.36, dtype=np.float32)  # gentle breathing level when V1 silent

    duck_level = 0.14
    duck_down_s = 0.22
    duck_up_s = 0.38
    fade_in_s = 0.03
    fade_out_s = 0.08
    target_active_rms_db = -18.5  # crisp, uniform natural level with zero pumping

    for name, start_t, trim_in, trim_out in V1_CLIPS:
        src = VO_DIR / name
        seg_wav = out_dir / f"_vo_{Path(name).stem}.wav"
        dur = trim_out - trim_in
        # Pitch-preserving studio voice cleanup:
        # 1) highpass 110Hz kills mic rumble & sub-bass hum without altering vocal pitch
        # 2) adaptive FFT denoiser removes broadband room/fan noise cleanly
        # 3) gentle de-mud EQ removes proximity boom (185/320 Hz) and restores crisp clarity (2.8/6.5 kHz)
        # 4) light 2.2:1 compression + soft limiter keeps voice natural (no loudnorm pumping!)
        af = (
            f"highpass=f=110:poles=2,"
            f"afftdn=nr=16:nf=-52:tn=1,"
            f"lowpass=f=14000,"
            f"equalizer=f=185:width_type=q:width=1.4:g=-4.5,"
            f"equalizer=f=320:width_type=q:width=1.2:g=-2.5,"
            f"equalizer=f=2800:width_type=q:width=1.2:g=3.0,"
            f"equalizer=f=6500:width_type=q:width=1.5:g=1.5,"
            f"agate=threshold=0.0025:ratio=1.8:attack=15:release=220:makeup=1,"
            f"acompressor=threshold=-22dB:ratio=2.2:attack=12:release=150:makeup=1,"
            f"afade=t=in:st=0:d={fade_in_s},"
            f"afade=t=out:st={max(0.0, dur - fade_out_s):.3f}:d={fade_out_s}"
        )
        subprocess.run(
            ["ffmpeg", "-y", "-v", "error",
             "-ss", f"{trim_in:.3f}", "-to", f"{trim_out:.3f}",
             "-i", str(src), "-vn", "-af", af,
             "-ar", str(SR), "-ac", "2", "-c:a", "pcm_s16le", str(seg_wav)],
            check=True,
        )
        seg = read_wav_stereo_f32(seg_wav)

        # Pure linear gain leveling based on active speech RMS (zero frequency/pitch shift!)
        mono = seg.mean(axis=1)
        win = int(0.02 * SR)
        nw = len(mono) // win
        if nw > 0:
            rms_frames = np.sqrt(np.mean(mono[: nw * win].reshape(nw, win) ** 2, axis=1) + 1e-12)
            # Use top 50% active frames to estimate true speech level ignoring short pauses
            thresh = np.percentile(rms_frames, 50)
            active = rms_frames[rms_frames >= thresh]
            cur_rms = float(np.sqrt(np.mean(active ** 2))) if len(active) else float(np.sqrt(np.mean(mono ** 2)))
        else:
            cur_rms = float(np.sqrt(np.mean(mono ** 2)) + 1e-12)
        target_rms = 10.0 ** (target_active_rms_db / 20.0)
        gain = min(target_rms / max(cur_rms, 1e-6), 20.0)
        seg = seg * gain
        seg_peak = float(np.max(np.abs(seg)))
        if seg_peak > 0.89:
            seg = seg * (0.89 / seg_peak)
        print(f"  VO {name:12s}: cur_rms={20*np.log10(max(cur_rms,1e-6)):5.1f}dB -> gain={20*np.log10(gain):+5.1f}dB  peak={20*np.log10(np.max(np.abs(seg))+1e-12):5.1f}dB")

        i0 = int(start_t * SR)
        i1 = min(total_samples, i0 + len(seg))
        vo[i0:i1] += seg[: i1 - i0]

        # Cosine ducking ramp around V1 clip
        d0 = max(0, i0 - int(duck_down_s * SR))
        d1 = i1
        d2 = min(total_samples, i1 + int(duck_up_s * SR))
        env[i0:i1] = np.minimum(env[i0:i1], duck_level)
        if i0 > d0:
            t = np.linspace(0.0, 1.0, i0 - d0, dtype=np.float32)
            ramp = 0.36 + (duck_level - 0.36) * 0.5 * (1.0 - np.cos(np.pi * t))
            env[d0:i0] = np.minimum(env[d0:i0], ramp)
        if d2 > d1:
            t = np.linspace(0.0, 1.0, d2 - d1, dtype=np.float32)
            ramp = duck_level + (0.36 - duck_level) * 0.5 * (1.0 - np.cos(np.pi * t))
            env[d1:d2] = np.minimum(env[d1:d2], ramp)

    # Gentle music fade-out in final 1.2s
    fade_samples = int(1.2 * SR)
    out_ramp = np.linspace(1.0, 0.0, fade_samples, dtype=np.float32)
    env[-fade_samples:] *= out_ramp

    mix = bg * env[:, None] + vo
    peak = float(np.max(np.abs(mix)))
    if peak > 0.96:
        mix *= 0.96 / peak

    master_wav = out_dir / "master_audio_v1.wav"
    pcm = np.clip(mix * 32767.0, -32768, 32767).astype(np.int16)
    with wave.open(str(master_wav), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())

    print(f"Built master audio: {master_wav} (peak={peak:.3f})")
    return master_wav


def render_full_video(mask_path: Path, v1_path: Path, v2_path: Path, master_wav: Path, out_dir: Path) -> None:
    """Single-pass ffmpeg composite of base video + circular V1 facecam + V2 placeholder + master audio."""
    # Pre-encode each trimmed V1 clip into a small 188x188 30fps MP4 for fast, deterministic frame sync
    inputs = [
        "-i", str(BASE_VIDEO),      # 0: base video
        "-i", str(master_wav),      # 1: master audio
        "-loop", "1", "-t", str(TOTAL_DUR), "-i", str(mask_path),  # 2: circle mask
        "-loop", "1", "-t", str(TOTAL_DUR), "-i", str(v1_path),    # 3: V1 ring overlay
        "-loop", "1", "-t", str(TOTAL_DUR), "-i", str(v2_path),    # 4: V2 placeholder
    ]

    filter_parts = [
        "[2:v]format=gray[cmask]",
    ]
    n_v1 = len(V1_CLIPS)
    filter_parts.append(f"[cmask]split={n_v1}" + "".join(f"[m{i}]" for i in range(n_v1)))

    # Add trimmed V1 clip video inputs starting at index 5
    fade_v = 0.16
    curr_v = "0:v"
    for i, (name, start_t, trim_in, trim_out) in enumerate(V1_CLIPS):
        dur = trim_out - trim_in
        end_t = start_t + dur
        in_idx = 5 + i
        inputs += [
            "-ss", f"{trim_in:.3f}", "-to", f"{trim_out:.3f}",
            "-i", str(VO_DIR / name),
        ]
        # Crop square around face, scale smoothly, attach circular alpha, shift PTS to timeline slot, fade alpha
        filter_parts.append(
            f"[{in_idx}:v]fps={FPS},"
            f"crop={CROP_SIZE}:{CROP_SIZE}:{CROP_X}:{CROP_Y},"
            f"{FACE_EQ},"
            f"scale={BUBBLE_D}:{BUBBLE_D}:flags=lanczos,"
            f"setpts=PTS-STARTPTS+{start_t:.3f}/TB,format=rgba[fsrc{i}]"
        )
        filter_parts.append(
            f"[m{i}]trim=0:{dur:.3f},setpts=PTS-STARTPTS+{start_t:.3f}/TB[ms{i}]"
        )
        filter_parts.append(
            f"[fsrc{i}][ms{i}]alphamerge,"
            f"fade=t=in:st={start_t:.3f}:d={fade_v}:alpha=1,"
            f"fade=t=out:st={max(start_t, end_t - fade_v):.3f}:d={fade_v}:alpha=1[v1face{i}]"
        )
        nxt_v = f"bv{i}"
        filter_parts.append(
            f"[{curr_v}][v1face{i}]overlay=x={BOX_X + PAD}:y={BOX_Y + PAD}:eof_action=pass:shortest=0[{nxt_v}]"
        )
        curr_v = nxt_v

    # Overlay V1 ring + pill across all V1 windows (fade in/out per window)
    filter_parts.append(f"[3:v]format=rgba,split={n_v1}" + "".join(f"[rsrc{i}]" for i in range(n_v1)))
    for i, (_, start_t, trim_in, trim_out) in enumerate(V1_CLIPS):
        dur = trim_out - trim_in
        end_t = start_t + dur
        filter_parts.append(
            f"[rsrc{i}]trim=0:{dur:.3f},setpts=PTS-STARTPTS+{start_t:.3f}/TB,"
            f"fade=t=in:st={start_t:.3f}:d={fade_v}:alpha=1,"
            f"fade=t=out:st={max(start_t, end_t - fade_v):.3f}:d={fade_v}:alpha=1[ring{i}]"
        )
        nxt_v = f"br{i}"
        filter_parts.append(
            f"[{curr_v}][ring{i}]overlay=x={BOX_X}:y={BOX_Y}:eof_action=pass:shortest=0[{nxt_v}]"
        )
        curr_v = nxt_v

    # Overlay V2 empty placeholder across all 7 V2 windows
    n_v2 = len(V2_SLOTS)
    filter_parts.append(f"[4:v]format=rgba,split={n_v2}" + "".join(f"[psrc{i}]" for i in range(n_v2)))
    for i, (start_t, end_t) in enumerate(V2_SLOTS):
        dur = end_t - start_t
        filter_parts.append(
            f"[psrc{i}]trim=0:{dur:.3f},setpts=PTS-STARTPTS+{start_t:.3f}/TB,"
            f"fade=t=in:st={start_t:.3f}:d={fade_v}:alpha=1,"
            f"fade=t=out:st={max(start_t, end_t - fade_v):.3f}:d={fade_v}:alpha=1[ph{i}]"
        )
        nxt_v = f"bp{i}" if i < n_v2 - 1 else "vout"
        filter_parts.append(
            f"[{curr_v}][ph{i}]overlay=x={BOX_X}:y={BOX_Y}:eof_action=pass:shortest=0[{nxt_v}]"
        )
        curr_v = nxt_v

    filter_complex = ";".join(filter_parts)
    filter_script = out_dir / "filter_complex.txt"
    filter_script.write_text(filter_complex, encoding="utf-8")

    cmd = [
        "ffmpeg", "-y", "-v", "warning", "-stats",
        *inputs,
        "-filter_complex", filter_complex,
        "-map", "[vout]", "-map", "1:a:0",
        "-t", str(TOTAL_DUR),
        "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p",
        "-r", str(FPS),
        "-c:a", "aac", "-b:a", "192k", "-ar", str(SR),
        "-movflags", "+faststart",
        str(OUT_VIDEO),
    ]
    print("Rendering final video:", OUT_VIDEO)
    subprocess.run(cmd, check=True)
    size_mb = OUT_VIDEO.stat().st_size / (1024 * 1024)
    print(f"Done! {OUT_VIDEO} ({size_mb:.2f} MB)")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--preview", action="store_true", help="Only build assets and static preview frames")
    args = parser.parse_args()

    WORK_DIR.mkdir(parents=True, exist_ok=True)
    mask_path, v1_path, v2_path = build_assets(WORK_DIR)
    if args.preview:
        render_preview(mask_path, v1_path, v2_path, WORK_DIR)
        return

    render_preview(mask_path, v1_path, v2_path, WORK_DIR)
    master_wav = build_master_audio(WORK_DIR)
    render_full_video(mask_path, v1_path, v2_path, master_wav, WORK_DIR)


if __name__ == "__main__":
    main()
