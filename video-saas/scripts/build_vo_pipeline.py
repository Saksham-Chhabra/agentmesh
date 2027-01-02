"""
Reusable AgentMesh VO Pipeline (V1 now; drop V2/S08 in later and re-run!):
1. Pairs each raw VO video (`video-saas/vo/Sxx_Vy.mp4` or `Sxx.Vy.mp4`) with its
   Desert Ant Clear denoised WAV (`video-saas/out/vo-processed/clean/Sxx_Vy.wav`).
2. Applies natural pitch-preserving speed adjustment (`atempo` + `setpts`),
   crops a clean 576x576 headshot square, applies our 4x-supersampled circular
   alpha mask + semantic V1/V2 anodized ring, and writes reusable transparent
   intermediate `.mov` clips (`qtrle` ARGB @ 30fps) to:
      `video-saas/out/vo-processed/intermediates/`
3. Composites all available intermediates cleanly over
      `video-saas/out/agentmesh-saas-2min-no-vo.mp4`
   with smooth 0.25s alpha fades, sidechain-ducked background music, and
   YouTube -14 LUFS loudness mastering.
4. Writes timeline-aligned YouTube `.srt` and `.vtt` subtitles (domain-corrected).
"""
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VO_RAW_DIR = ROOT / "vo"
CLEAN_DIR = ROOT / "out" / "vo-processed" / "clean"
ASSETS_DIR = ROOT / "out" / "vo-processed" / "assets"
INTER_DIR = ROOT / "out" / "vo-processed" / "intermediates"
BASE_VIDEO = ROOT / "out" / "agentmesh-saas-2min-no-vo.mp4"
OUT_VIDEO = ROOT / "out" / "agentmesh-saas-2min-v1-preview.mp4"
OUT_SRT = ROOT / "out" / "agentmesh-saas-2min-v1-preview.srt"
OUT_VTT = ROOT / "out" / "agentmesh-saas-2min-v1-preview.vtt"
MANIFEST_PATH = INTER_DIR / "vo_manifest.json"
CHECK_SHEET = ROOT / "out" / "vo-preview-sheet.png"

# Safe, verified 1920x1080 placement schedule for V1 (and V2 slots reserved for next run)
# Circle canvas is 272x272 (inner video circle 224px).
SCHEDULE = [
    {
        "key": "S01_V1",
        "raw": "S01_V1.mp4",
        "clean": "S01_V1.wav",
        "speaker": "V1",
        "scene": "01 · Hook",
        "start": 5.90,
        "speed": 1.00,   # 3.80s — exact tail handoff before logo snap
        "x": 1608,
        "y": 726,
        "crop": (0, 232, 576, 576),
        "text": "And builders have no simple way to charge for what they make.",
    },
    {
        "key": "S02_V1",
        "raw": "S02_V1.mp4",
        "clean": "S02_V1.wav",
        "speaker": "V1",
        "scene": "02 · Meet AgentMesh",
        "start": 10.35,
        "speed": 1.00,   # 10.33s inside 11s slot
        "x": 42,
        "y": 726,
        "crop": (0, 232, 576, 576),
        "text": "That's what AgentMesh fixes. You can build, host, and share multi-agent networks using WWAW MVP 0.3, Neuro SAN, and MCP — and run them pretty much anywhere.",
    },
    {
        "key": "S03_V1",
        "raw": "S03_V1.mp4",
        "clean": "S03_V1.wav",
        "speaker": "V1",
        "scene": "03 · Three Live Sites",
        "start": 21.35,
        "speed": 1.00,   # 3.80s — leaves 25.15–33.00 for V2
        "x": 42,
        "y": 134,
        "crop": (0, 232, 576, 576),
        "text": "We connected three real apps. Here's the AgentMesh control plane.",
    },
    {
        "key": "S04_V1",
        "raw": "S04_V1.mp4",
        "clean": "S04_V1.wav",
        "speaker": "V1",
        "scene": "04 · Build in Studio",
        "start": 39.20,
        "speed": 0.90,   # 6.27s -> 6.97s natural pace, lands on manifest flip
        "x": 1608,
        "y": 726,
        "crop": (0, 232, 576, 576),
        "text": "Hit publish, and AgentMesh serves a CORS-ready manifest any website can call.",
    },
    {
        "key": "S05_V1",
        "raw": "S05_V1.mp4",
        "clean": "S05_V1.wav",
        "speaker": "V1",
        "scene": "05 · Visibility Modes",
        "start": 47.25,
        "speed": 1.00,   # 12.46s inside 13s slot
        "x": 1608,
        "y": 726,
        "crop": (0, 232, 576, 576),
        "text": "You get three choices for access. Public runs free in the visitor's browser with their own key. Private is invite-only by email ACL. Discoverable is paid and hosted — and changing the price always creates a new version.",
    },
    {
        "key": "S06_V1",
        "raw": "S06_V1.mp4",
        "clean": "S06_V1.wav",
        "speaker": "V1",
        "scene": "06 · Cross-Origin Privacy",
        "start": 68.40,
        "speed": 1.00,   # 6.91s — leaves 60.0–68.4 for V2, hits scrubbed payload!
        "x": 1608,
        "y": 726,
        "crop": (0, 232, 576, 576),
        "text": "And before anything leaves, AgentMesh strips private fields from sly_data — room number, email, and folio stay on board.",
    },
    {
        "key": "S09_V1",
        "raw": "S09_V1.mp4",
        "clean": "S09_V1.wav",
        "speaker": "V1",
        "scene": "09 · Pricing & Payouts",
        "start": 104.20,
        "speed": 0.90,   # 6.91s -> 7.68s natural pace, aligns to hold/split bars
        "x": 1608,
        "y": 726,
        "crop": (0, 232, 576, 576),
        "text": "Hosted runs hold the max, charge actual use, and refund the rest at a 1.45× floor.",
    },
    {
        "key": "S10_V1",
        "raw": "S10.V1.mp4",
        "clean": "S10_V1.wav",
        "speaker": "V1",
        "scene": "10 · End Card",
        "start": 113.50,
        "speed": 0.90,   # 5.03s -> 5.59s warm close over npm start
        "x": 1608,
        "y": 726,
        "crop": (0, 232, 576, 576),
        "text": "If you want to try AgentMesh on your own machine, launch this repo and run npm start.",
    },
]

MASK_PNG = ASSETS_DIR / "circle_mask.png"


def probe_duration(path: Path) -> float:
    out = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(path),
        ],
        text=True,
    ).strip()
    return float(out)


def format_ts(sec: float, vtt: bool = False) -> str:
    ms = int(round(max(0.0, sec) * 1000))
    h, ms = divmod(ms, 3_600_000)
    m, ms = divmod(ms, 60_000)
    s, ms = divmod(ms, 1000)
    sep = "." if vtt else ","
    return f"{h:02d}:{m:02d}:{s:02d}{sep}{ms:03d}"


def build_intermediate(item: dict) -> dict:
    raw = VO_RAW_DIR / item["raw"]
    clean = CLEAN_DIR / item["clean"]
    ring = ASSETS_DIR / ("ring_v1.png" if item["speaker"] == "V1" else "ring_v2.png")
    out_mov = INTER_DIR / f"{item['key']}_circle.mov"

    if not raw.exists():
        raise FileNotFoundError(raw)
    if not clean.exists():
        raise FileNotFoundError(clean)

    speed = float(item["speed"])
    pts_factor = 1.0 / speed
    cx, cy, cw, ch = item["crop"]

    # Build crisp transparent circular facecam MOV (qtrle ARGB @ 30fps) + denoised audio
    # Video: crop headshot square -> scale to inner 224x224 -> pad to 272x272 centered ->
    #        alphamerge with supersampled circle_mask -> overlay ring_v1/ring_v2 underneath/over
    # Note: draw ring shadow/border with video on top inside mask, then border/badge on top!
    # Here we composite video(alpha) under ring(border+badge) by extracting ring's crisp layer:
    # Since ring_v1.png includes inner drop shadow, put masked video ON TOP of shadow OR
    # even cleaner: use circle_mask to keep crisp masked video over transparent canvas,
    # then overlay ring_v1.png's crisp border + pill over the outer edge!
    # Actually let's generate clean alpha: pad video -> alphamerge -> put ring_v1 ON TOP?
    # Wait! In ring_v1.png the shadow filled the center slightly! Let's fix ring overlay inside
    # filter using inverse mask so center stays 100% pure crisp video with ZERO dark haze!
    vf = (
        f"[0:v]setpts={pts_factor:.6f}*PTS,fps=30,"
        f"crop={cw}:{ch}:{cx}:{cy},scale=224:224:flags=lanczos,"
        f"pad=272:272:24:24:color=0x00000000,format=rgba[vid];"
        f"[2:v]format=gray[msk];"
        f"[vid][msk]alphamerge[circ];"
        f"[3:v]format=rgba[rng];"
        f"[rng][circ]overlay=0:0:format=auto[outv];"
        f"[1:a]highpass=f=80,atempo={speed:.4f},"
        f"loudnorm=I=-16:TP=-1.5:LRA=9,aresample=48000[outa]"
    )

    # Note: for the bottom pill badge ("V1 · AGENTMESH") to stay ON TOP of the video rim,
    # we draw the badge separately after `circ` — simple fix: crop bottom 38px of `rng` and re-overlay!
    vf = (
        f"[0:v]setpts={pts_factor:.6f}*PTS,fps=30,"
        f"crop={cw}:{ch}:{cx}:{cy},scale=224:224:flags=lanczos,"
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

    cmd = [
        "ffmpeg",
        "-y",
        "-i", str(raw),
        "-i", str(clean),
        "-loop", "1", "-i", str(MASK_PNG),
        "-loop", "1", "-i", str(ring),
        "-filter_complex", vf,
        "-map", "[outv]",
        "-map", "[outa]",
        "-shortest",
        "-c:v", "qtrle",
        "-pix_fmt", "argb",
        "-c:a", "pcm_s16le",
        str(out_mov),
    ]
    print(f"[INTER] Building {out_mov.name} (speed={speed:.2f}x)...")
    subprocess.check_call(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    dur = probe_duration(out_mov)
    print(f"        ✓ {dur:.2f}s (placed {item['start']:.2f}s → {item['start'] + dur:.2f}s)")
    return {
        **item,
        "intermediate": str(out_mov),
        "duration": round(dur, 3),
        "end": round(item["start"] + dur, 3),
    }


def composite_preview(entries: list[dict]):
    print("\n[COMPOSITE] Assembling full 1080p V1 preview with ducked music...")
    inputs = ["-i", str(BASE_VIDEO)]
    for e in entries:
        inputs += ["-i", e["intermediate"]]

    fc_parts = []
    # Smooth fade-in/out + timed overlay chain for every circular PiP
    last_v = "0:v"
    for idx, e in enumerate(entries, start=1):
        st = e["start"]
        dur = e["duration"]
        en = e["end"]
        fade_in = min(0.24, dur / 4)
        fade_out_st = max(0.0, dur - 0.24)
        fc_parts.append(
            f"[{idx}:v]format=yuva420p,"
            f"fade=t=in:st=0:d={fade_in:.2f}:alpha=1,"
            f"fade=t=out:st={fade_out_st:.2f}:d=0.24:alpha=1,"
            f"setpts=PTS+{st:.3f}/TB[pip{idx}]"
        )
        next_v = f"v{idx}"
        fc_parts.append(
            f"[{last_v}][pip{idx}]overlay=x={e['x']}:y={e['y']}:"
            f"enable='between(t,{st:.3f},{en:.3f})':eof_action=pass[{next_v}]"
        )
        last_v = next_v

    # Audio: delay every denoised clip to exact start ms, sum speech bus,
    # then sidechain-duck background music under speech & normalize to YouTube -14 LUFS!
    a_labels = []
    for idx, e in enumerate(entries, start=1):
        delay_ms = int(round(e["start"] * 1000))
        lbl = f"a{idx}"
        fc_parts.append(
            f"[{idx}:a]adelay={delay_ms}|{delay_ms},apad=whole_dur=120[{lbl}]"
        )
        a_labels.append(f"[{lbl}]")

    fc_parts.append(
        f"{''.join(a_labels)}amix=inputs={len(entries)}:normalize=0:dropout_transition=0,"
        f"asplit=2[vo_mix][vo_sc]"
    )
    fc_parts.append("[0:a]volume=0.82[bg_raw]")
    fc_parts.append(
        "[bg_raw][vo_sc]sidechaincompress=threshold=0.03:ratio=6:attack=40:release=420:makeup=1[bg_duck]"
    )
    fc_parts.append(
        "[bg_duck][vo_mix]amix=inputs=2:duration=first:normalize=0:dropout_transition=0,"
        "loudnorm=I=-14:TP=-1.5:LRA=11[outa]"
    )

    cmd = [
        "ffmpeg",
        "-y",
        *inputs,
        "-filter_complex", ";".join(fc_parts),
        "-map", f"[{last_v}]",
        "-map", "[outa]",
        "-c:v", "libx264",
        "-crf", "17",
        "-preset", "medium",
        "-pix_fmt", "yuv420p",
        "-r", "30",
        "-c:a", "aac",
        "-b:a", "192k",
        "-t", "120",
        "-movflags", "+faststart",
        str(OUT_VIDEO),
    ]
    subprocess.check_call(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    size_mb = OUT_VIDEO.stat().st_size / (1024 * 1024)
    print(f"        ✓ Saved {OUT_VIDEO} ({size_mb:.2f} MB)")


def wrap_caption(text: str, max_chars: int = 42) -> str:
    words = text.split()
    lines, cur = [], []
    for w in words:
        if cur and len(" ".join(cur + [w])) > max_chars:
            lines.append(" ".join(cur))
            cur = [w]
        else:
            cur.append(w)
    if cur:
        lines.append(" ".join(cur))
    return "\n".join(lines[:2])


def write_subtitles(entries: list[dict]):
    srt_blocks = []
    vtt_blocks = ["WEBVTT", ""]
    cue_idx = 1

    for e in entries:
        text = e["text"].strip()
        words = text.split()
        # Split long lines into crisp readable <= 2-line YouTube cues
        chunks = []
        chunk = []
        for w in words:
            chunk.append(w)
            if len(" ".join(chunk)) >= 64 or (len(chunk) >= 7 and w.endswith((".", "!", "?", "—"))):
                chunks.append(" ".join(chunk))
                chunk = []
        if chunk:
            chunks.append(" ".join(chunk))

        total_w = max(1, sum(len(c.split()) for c in chunks))
        t = e["start"]
        for c in chunks:
            frac = len(c.split()) / total_w
            dur = max(1.0, e["duration"] * frac)
            t_end = min(e["end"] + 0.15, t + dur)
            wrapped = wrap_caption(c)
            srt_blocks.append(f"{cue_idx}\n{format_ts(t, False)} --> {format_ts(t_end, False)}\n{wrapped}\n")
            vtt_blocks.append(f"{format_ts(t, True)} --> {format_ts(t_end, True)}\n{wrapped}\n")
            cue_idx += 1
            t = t_end

    OUT_SRT.write_text("\n".join(srt_blocks), encoding="utf-8")
    OUT_VTT.write_text("\n".join(vtt_blocks), encoding="utf-8")
    print(f"[SUBS] Saved {OUT_SRT.name} & {OUT_VTT.name} ({cue_idx - 1} cues)")


def make_check_sheet(entries: list[dict]):
    stills_dir = ROOT / "out" / "vo-check" / "preview-stills"
    stills_dir.mkdir(parents=True, exist_ok=True)
    imgs = []
    for e in entries:
        mid = e["start"] + e["duration"] / 2.0
        p = stills_dir / f"{e['key']}.jpg"
        subprocess.check_call(
            ["ffmpeg", "-y", "-ss", f"{mid:.2f}", "-i", str(OUT_VIDEO), "-frames:v", "1", "-q:v", "2", str(p)],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        imgs.append(p)
    inputs = []
    for p in imgs:
        inputs += ["-i", str(p)]
    flt = (
        ";".join(f"[{i}:v]scale=960:540[v{i}]" for i in range(len(imgs)))
        + ";"
        + "".join(f"[v{i}]" for i in range(len(imgs)))
        + "xstack=inputs=8:layout=0_0|960_0|0_540|960_540|0_1080|960_1080|0_1620|960_1620[out]"
    )
    subprocess.check_call(
        ["ffmpeg", "-y", *inputs, "-filter_complex", flt, "-map", "[out]", str(CHECK_SHEET)],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    print(f"[QA] Saved contact sheet: {CHECK_SHEET}")


def main():
    INTER_DIR.mkdir(parents=True, exist_ok=True)
    entries = [build_intermediate(item) for item in SCHEDULE]
    MANIFEST_PATH.write_text(json.dumps(entries, indent=2), encoding="utf-8")
    composite_preview(entries)
    write_subtitles(entries)
    make_check_sheet(entries)
    print("\nDONE! All reusable intermediates + V1 preview + YouTube subtitles ready.")


if __name__ == "__main__":
    main()
