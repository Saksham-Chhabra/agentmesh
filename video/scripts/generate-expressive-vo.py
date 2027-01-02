"""
Generate expressive, human-paced, multi-speaker voiceover tracks for video/script.md
perfectly synced to the exact 60fps beat windows of video/out/agentmesh-saas-v2-60fps.mp4.

Outputs inside video/out/voiceover/:
  - b01_V3.wav .. b21_V1.wav            (individual mastered 48kHz WAV lines)
  - stem_V1_AgentMesh_Founder.wav       (full 120.00s timeline-aligned stem)
  - stem_V2_DineBook_Owner.wav          (full 120.00s timeline-aligned stem)
  - stem_V3_StayFinder_Owner.wav        (full 120.00s timeline-aligned stem)
  - agentmesh-script-vo-master.wav      (full 120.00s combined 3-voice master)
  - vo-timing-report.json               (exact start, raw/final duration, tempo, mood)

Plus muxes a ready-to-watch preview copy (original v2 video stays untouched):
  - video/out/agentmesh-saas-v2-with-vo.mp4
"""
import asyncio
import json
import subprocess
from pathlib import Path
import edge_tts

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "out" / "voiceover"
RAW_DIR = OUT_DIR / "_raw"
OUT_DIR.mkdir(parents=True, exist_ok=True)
RAW_DIR.mkdir(parents=True, exist_ok=True)

VIDEO_IN = ROOT / "out" / "agentmesh-saas-v2-60fps.mp4"
VIDEO_OUT = ROOT / "out" / "agentmesh-saas-v2-with-vo.mp4"
TOTAL_SEC = 120.0
SR = 48000

VOICES = {
    "V1": ("en-US-AndrewMultilingualNeural", "en-US-GuyNeural"),     # AgentMesh Founder — crisp, warm, visionary
    "V2": ("en-US-AvaMultilingualNeural", "en-US-EmmaNeural"),       # DineBook Owner — bright, expressive, grounded
    "V3": ("en-US-BrianMultilingualNeural", "en-US-AndrewNeural"),   # StayFinder Owner — warm, conversational hotelier
}

# Exact 60fps beat windows from video/src/v2/Act1V2.tsx .. Act5V2.tsx
# Each tuple: (id, speaker, start_sec, end_sec, rate, pitch, volume, mood, spoken_text)
LINES = [
    ("b01", "V3", 0.12, 3.30, "+12%", "-1Hz", "+0%", "intrigued hook",
     "Your site's AI is smart... until someone asks about another site."),
    ("b02", "V3", 3.45, 7.42, "+10%", "+0Hz", "+0%", "frustrated contrast",
     "We know rooms. DineBook knows tables. Zero talk between them!"),
    ("b03", "V2", 7.60, 11.55, "+12%", "+2Hz", "+2%", "passionate, lively",
     "Live menus, open tables, real reviews — stuck behind one domain."),
    ("b04", "V1", 11.72, 15.92, "+10%", "-1Hz", "+2%", "confident reveal",
     "AgentMesh turns isolated chatbots into one connected network."),

    ("b05", "V2", 16.12, 21.52, "+3%", "+1Hz", "+0%", "relieved, conversational",
     "So on DineBook, we didn't rewrite a thing. We just exposed one live MCP endpoint."),
    ("b06", "V2", 21.82, 27.85, "+5%", "+2Hz", "+0%", "enthusiastic demo",
     "Inside AgentMesh Studio, one click discovers our menu, venue, table, and review tools — read-only by default!"),
    ("b07", "V2", 28.15, 33.25, "+4%", "+1Hz", "+0%", "proud, clear",
     "Now every single answer pulls real Bengaluru kitchens and live rupee prices... straight from our database."),
    ("b08", "V2", 33.55, 37.90, "+2%", "+1Hz", "+0%", "decisive, upbeat",
     "We flip DineBook's agent to Discoverable, pick our price per call, and hit publish."),
    ("b09", "V2", 38.12, 41.94, "+10%", "+2Hz", "+0%", "wry smile / knowing",
     "Call it directly — our prompt stays locked behind a 403. Nobody steals it!"),

    ("b10", "V3", 42.14, 47.50, "+3%", "+0Hz", "+0%", "relaxed chuckle",
     "At StayFinder, we run hotels — trust me, we don't want to maintain a giant restaurant database."),
    ("b11", "V3", 47.82, 54.08, "+4%", "+2Hz", "+0%", "excited lightbulb",
     "So we attached one link: peer rest. Just like that, our concierge knows every table in town when a guest gets hungry."),
    ("b12", "V3", 54.40, 60.35, "+5%", "-1Hz", "+0%", "reassuring, steady",
     "Room numbers, emails, folio IDs? Never leave StayFinder. Sly data strips them automatically."),
    ("b13", "V3", 60.55, 65.85, "+1%", "+0Hz", "+0%", "clean resolution",
     "Only dining preferences cross the wire. Safe, scoped, and audited."),

    ("b14", "V3", 66.15, 72.18, "+2%", "+2Hz", "+2%", "anticipatory lean-in",
     "Alright, watch what happens when a real guest asks our hotel concierge... where to eat tonight."),
    ("b15", "V1", 72.52, 80.10, "+7%", "+1Hz", "+2%", "energetic momentum",
     "AgentMesh's hosted runtime fires DeepSeek, delegates straight to DineBook's peer rest, and queries live MCP tools — in real time!"),
    ("b16", "V2", 80.42, 87.15, "+4%", "+2Hz", "+0%", "warm payoff",
     "And boom — right back inside StayFinder, the guest gets crisp Markdown tables, live prices, and full history saved in MongoDB."),
    ("b17", "V2", 87.50, 93.65, "+2%", "+2Hz", "+0%", "delighted finish",
     "One quick tap... and a hotel chat turns into a confirmed dinner table."),

    ("b18", "V1", 94.00, 101.20, "+3%", "+0Hz", "+2%", "confident founder",
     "AgentMesh isn't just orchestration — it's a full marketplace. Live pricing, Stripe billing, and automatic creator payouts."),
    ("b19", "V1", 101.60, 108.15, "+3%", "+0Hz", "+0%", "clear, trustworthy",
     "Every run holds max credits, charges only actual usage, refunds the rest, and splits paid peer revenue automatically."),
    ("b20", "V1", 108.52, 114.25, "+2%", "+1Hz", "+0%", "inspiring cadence",
     "Ship free in the browser, keep agents private for teams, or monetize globally — all from one control plane."),
    ("b21", "V1", 114.68, 119.35, "-5%", "-2Hz", "+2%", "warm resonant close",
     "Build once. Link anywhere. Launch on AgentMesh."),
]

# Subtle broadcast vocal chain per speaker (distinct warm acoustic character!)
VOCAL_FILTERS = {
    "V1": "highpass=f=85,equalizer=f=210:t=q:w=1.2:g=1.6,equalizer=f=3200:t=q:w=1.4:g=2.2,acompressor=threshold=-20dB:ratio=3:attack=8:release=110:makeup=3,aecho=0.82:0.88:16:0.045",
    "V2": "highpass=f=100,equalizer=f=280:t=q:w=1.2:g=1.0,equalizer=f=3800:t=q:w=1.5:g=2.4,acompressor=threshold=-21dB:ratio=3:attack=7:release=100:makeup=3,aecho=0.82:0.88:18:0.05",
    "V3": "highpass=f=78,equalizer=f=185:t=q:w=1.2:g=2.0,equalizer=f=2900:t=q:w=1.4:g=1.8,acompressor=threshold=-20dB:ratio=3:attack=9:release=120:makeup=3,aecho=0.82:0.88:20:0.055",
}


def probe_duration(path: Path) -> float:
    out = subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
        text=True,
    ).strip()
    return float(out)


async def synth_one(item_id: str, speaker: str, text: str, rate: str, pitch: str, volume: str, out_mp3: Path, force: bool = False):
    if not force and out_mp3.exists() and out_mp3.stat().st_size > 1000:
        return f"cached:{VOICES[speaker][0]}"
    primary, fallback = VOICES[speaker]
    for voice in (primary, primary, fallback):
        try:
            comm = edge_tts.Communicate(text=text, voice=voice, rate=rate, pitch=pitch, volume=volume)
            await comm.save(str(out_mp3))
            if out_mp3.exists() and out_mp3.stat().st_size > 1000:
                return voice
        except Exception as exc:
            print(f"  [retry] {item_id} ({voice}): {exc}")
            await asyncio.sleep(1.0)
    raise RuntimeError(f"Failed to synthesize {item_id}")


def process_clip(raw_mp3: Path, speaker: str, slot_budget: float, out_wav: Path) -> tuple[float, float, float]:
    # Trim leading/trailing dead air first so timing is tight & natural!
    trimmed = raw_mp3.with_suffix(".trim.wav")
    subprocess.run(
        [
            "ffmpeg", "-y", "-loglevel", "error", "-i", str(raw_mp3),
            "-af", f"silenceremove=start_periods=1:start_threshold=-42dB:start_silence=0.05,areverse,silenceremove=start_periods=1:start_threshold=-42dB:start_silence=0.08,areverse,{VOCAL_FILTERS[speaker]}",
            "-ar", str(SR), "-ac", "1", str(trimmed),
        ],
        check=True,
    )
    raw_dur = probe_duration(trimmed)
    tempo = 1.0
    if raw_dur > slot_budget:
        tempo = min(1.38, raw_dur / slot_budget)
    af = f"atempo={tempo:.4f}" if tempo > 1.005 else "anull"
    fade_out_st = max(0.05, (raw_dur / tempo) - 0.06)
    subprocess.run(
        [
            "ffmpeg", "-y", "-loglevel", "error", "-i", str(trimmed),
            "-af", f"{af},afade=t=in:st=0:d=0.025,afade=t=out:st={fade_out_st:.3f}:d=0.055,loudnorm=I=-16:TP=-1.5:LRA=7",
            "-ar", str(SR), "-ac", "2", str(out_wav),
        ],
        check=True,
    )
    trimmed.unlink(missing_ok=True)
    final_dur = probe_duration(out_wav)
    return raw_dur, final_dur, tempo


def build_stem(clips: list[dict], out_path: Path):
    """Mix a list of timeline-positioned WAV clips onto a clean exact 120.00s stereo 48kHz WAV."""
    if not clips:
        return
    inputs = []
    filter_parts = []
    mix_labels = []
    for i, c in enumerate(clips):
        inputs.extend(["-i", str(c["wav"])])
        delay_ms = int(round(c["startSec"] * 1000))
        filter_parts.append(f"[{i}:a]adelay={delay_ms}|{delay_ms},apad=whole_dur={TOTAL_SEC}[a{i}]")
        mix_labels.append(f"[a{i}]")
    n = len(clips)
    fc = ";".join(filter_parts) + ";" + "".join(mix_labels) + f"amix=inputs={n}:duration=longest:normalize=0,atrim=0:{TOTAL_SEC},alimiter=limit=0.95[out]"
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", *inputs, "-filter_complex", fc, "-map", "[out]", "-ar", str(SR), "-ac", "2", str(out_path)],
        check=True,
    )


async def main():
    report = []
    placed = []

    print(f"Synthesizing {len(LINES)} expressive multi-speaker lines for video/script.md...")
    force_ids = {"b01", "b02", "b03", "b04", "b09", "b12"}
    for item_id, speaker, start_sec, end_sec, rate, pitch, volume, mood, text in LINES:
        slot = round(end_sec - start_sec, 3)
        raw_mp3 = RAW_DIR / f"{item_id}_{speaker}.mp3"
        out_wav = OUT_DIR / f"{item_id}_{speaker}.wav"
        voice_used = await synth_one(item_id, speaker, text, rate, pitch, volume, raw_mp3, force=item_id in force_ids)
        raw_dur, final_dur, tempo = process_clip(raw_mp3, speaker, slot, out_wav)
        entry = {
            "id": item_id,
            "speaker": speaker,
            "voice": voice_used,
            "mood": mood,
            "startSec": start_sec,
            "slotEndSec": end_sec,
            "rawDurSec": round(raw_dur, 3),
            "finalDurSec": round(final_dur, 3),
            "endActualSec": round(start_sec + final_dur, 3),
            "tempoAdjust": round(tempo, 3),
            "file": out_wav.name,
            "wav": str(out_wav),
            "text": text,
        }
        placed.append(entry)
        report.append({k: v for k, v in entry.items() if k != "wav"})
        print(f"  {item_id} [{speaker}] {start_sec:6.2f}s -> {start_sec+final_dur:6.2f}s (slot {slot:.2f}s, tempo {tempo:.2f}x) | {mood}")

    # Build 3 separate speaker stems + combined 3-voice master!
    stems = {
        "V1": OUT_DIR / "stem_V1_AgentMesh_Founder.wav",
        "V2": OUT_DIR / "stem_V2_DineBook_Owner.wav",
        "V3": OUT_DIR / "stem_V3_StayFinder_Owner.wav",
    }
    for sp, sp_path in stems.items():
        build_stem([c for c in placed if c["speaker"] == sp], sp_path)
        print(f"  wrote {sp_path.name}")

    master_vo = OUT_DIR / "agentmesh-script-vo-master.wav"
    build_stem(placed, master_vo)
    print(f"  wrote {master_vo.name}")

    report_path = OUT_DIR / "vo-timing-report.json"
    report_path.write_text(json.dumps(report, indent=2), encoding="utf-8")

    # Mux a preview copy onto agentmesh-saas-v2-60fps.mp4 with crisp sidechain ducking (leaving v2 untouched!)
    if VIDEO_IN.exists():
        music_v2 = ROOT / "public" / "audio" / "music-v2.wav"
        if music_v2.exists():
            subprocess.run(
                [
                    "ffmpeg", "-y", "-loglevel", "error",
                    "-i", str(VIDEO_IN),
                    "-i", str(music_v2),
                    "-i", str(master_vo),
                    "-filter_complex",
                    "[2:a]volume=1.18,asplit=2[vo_sc][vo_mix];"
                    "[1:a]volume=0.38,afade=t=in:st=0:d=0.4,afade=t=out:st=117.2:d=2.8[mus];"
                    "[mus][vo_sc]sidechaincompress=threshold=0.04:ratio=6:attack=25:release=320[mus_duck];"
                    "[mus_duck][vo_mix]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95[aout]",
                    "-map", "0:v", "-map", "[aout]",
                    "-c:v", "copy", "-c:a", "aac", "-b:a", "256k", "-ar", str(SR),
                    "-t", str(TOTAL_SEC), str(VIDEO_OUT),
                ],
                check=True,
            )
            print(f"  wrote preview video -> {VIDEO_OUT}")

    print("All expressive voiceovers complete!")


if __name__ == "__main__":
    asyncio.run(main())
