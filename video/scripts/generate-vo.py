import asyncio
import json
import subprocess
from pathlib import Path
import edge_tts

OUT_DIR = Path(__file__).resolve().parent.parent / "public" / "audio"
MANIFEST_PATH = Path(__file__).resolve().parent.parent / "src" / "vo-manifest.json"
OUT_DIR.mkdir(parents=True, exist_ok=True)

VOICES = {
    "V1": ("en-US-AndrewMultilingualNeural", "+4%"),   # AgentMesh Founder (calm, crisp)
    "V2": ("en-US-AvaMultilingualNeural", "+6%"),      # DineBook Owner (warm, energetic)
    "V3": ("en-US-BrianMultilingualNeural", "+5%"),    # StayFinder Owner (sharp, pragmatic)
}

# (id, speaker, start_sec, spoken_text, caption_short)
LINES = [
    ("vo-01", "V3", 0.3,   "Your AI agents are trapped.", "Your AI agents are trapped."),
    ("vo-02", "V3", 3.1,   "Inside one website. One database. One silo.", "Inside one website. One silo."),
    ("vo-03", "V2", 7.1,   "We have live menus. Open tables. Real reviews.", "Live menus. Open tables. Real reviews."),
    ("vo-04", "V2", 11.1,  "And zero way for another site's AI to reach them.", "Zero way for another site's AI to reach them."),
    ("vo-05", "V1", 14.5,  "Until AgentMesh.", "Until AgentMesh."),

    ("vo-06", "V2", 18.4,  "On DineBook, we added one M C P endpoint.", "On DineBook, we added one /mcp endpoint."),
    ("vo-07", "V2", 23.0,  "Real Bengaluru kitchens. Live prices. Zero copy-pasted prompts.", "Real kitchens. Live prices. Zero static prompts."),
    ("vo-08", "V2", 28.4,  "Auto-discovered in Studio. Writes blocked by default.", "Auto-discovered in Studio. Writes blocked by default."),
    ("vo-09", "V2", 33.8,  "Mark it discoverable. Set your price.", "Mark it discoverable. Set your price."),
    ("vo-10", "V2", 38.0,  "Other sites call it. Nobody steals your prompt.", "Other sites call it. Nobody steals your prompt."),

    ("vo-11", "V3", 42.5,  "At StayFinder, we run luxury hotels, not restaurant databases.", "We run hotels — not restaurant databases."),
    ("vo-12", "V3", 47.4,  "Attach one link: peer rest. Suddenly our hotel concierge knows every table in town.", "Attach one link: peer:rest."),
    ("vo-13", "V3", 53.5,  "Guest room numbers, emails, and folio IDs? Locked inside sly data.", "Room numbers & folio IDs stay locked in sly_data."),
    ("vo-14", "V3", 59.5,  "Only preferences cross the wire. Never personal data.", "Only preferences cross the wire."),

    ("vo-15", "V3", 66.4,  "One question from a guest at StayFinder.", "One question from a hotel guest."),
    ("vo-16", "V1", 72.0,  "Our hosted runtime executes research-mesh, delegates to DineBook's peer rest, and hits live M C P tools in real time.", "Hosted runtime → peer:rest → live /mcp tools."),
    ("vo-17", "V2", 79.4,  "Formatted Markdown answers. Live prices. Saved in MongoDB.", "Markdown answers. Live prices. Saved in MongoDB."),
    ("vo-18", "V2", 85.4,  "And one tap turns a hotel chat into a confirmed table.", "One tap turns chat into a confirmed table."),

    ("vo-19", "V1", 92.4,  "AgentMesh isn't just orchestration. It's a business engine.", "Not just orchestration. A business engine."),
    ("vo-20", "V1", 98.8,  "Cost-plus-margin compute protection. Reserve max, capture actual, refund unused. Every paid peer call splits revenue automatically.", "Cost-plus margin. Automatic creator splits."),
    ("vo-21", "V1", 106.4, "Free in the browser. Private for teams. Paid globally, backed by Stripe webhooks and SSRF-safe execution.", "Free · Private · Paid globally."),
    ("vo-22", "V1", 113.5, "Build once. Link anywhere. Launch on AgentMesh.", "Build once. Link anywhere. Launch on AgentMesh."),
]

def probe_duration(path: Path) -> float:
    out = subprocess.check_output(
        [
            "ffprobe", "-v", "error",
            "-show_entries", "format=duration",
            "-of", "default=noprint_wrappers=1:nokey=1",
            str(path),
        ],
        text=True,
    ).strip()
    return float(out)

async def synth_one(item):
    clip_id, speaker, start_sec, text, caption = item
    voice, rate = VOICES[speaker]
    out_file = OUT_DIR / f"{clip_id}.mp3"
    if not (out_file.exists() and out_file.stat().st_size > 1000):
        for attempt in range(4):
            try:
                comm = edge_tts.Communicate(text=text, voice=voice, rate=rate)
                await comm.save(str(out_file))
                break
            except Exception as err:
                if attempt == 3:
                    raise
                print(f"  retry {clip_id} ({attempt+1}): {err}")
                await asyncio.sleep(1.5 * (attempt + 1))
    dur = probe_duration(out_file)
    print(f"  {clip_id} ({speaker}): {dur:.2f}s @ {start_sec:.1f}s")
    return {
        "id": clip_id,
        "speaker": speaker,
        "startSec": start_sec,
        "durationSec": round(dur, 3),
        "file": f"audio/{clip_id}.mp3",
        "caption": caption,
    }

async def main():
    print("Generating remaining voiceover lines (reusing cached clips)...")
    results = []
    prev_end = 0.0
    for item in LINES:
        row = await synth_one(item)
        if row["startSec"] < prev_end + 0.15:
            row["startSec"] = round(prev_end + 0.15, 2)
        prev_end = row["startSec"] + row["durationSec"]
        results.append(row)
    MANIFEST_PATH.write_text(json.dumps(results, indent=2), encoding="utf-8")
    print(f"Saved manifest -> {MANIFEST_PATH} (last clip ends @ {prev_end:.2f}s)")

if __name__ == "__main__":
    asyncio.run(main())
