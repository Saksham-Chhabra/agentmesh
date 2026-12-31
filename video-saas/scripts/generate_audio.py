"""
Generate:
1. Per-scene neural English voiceover WAV/MP3 via edge-tts (with fallback check)
2. Exact scene timings JSON (`public/audio/timings.json`) so Remotion stays 100% locked to VO
3. Studio-clean 120 BPM minimalist modern SaaS soundtrack (`public/audio/music.wav`)
   crafted purely with NumPy: warm analog pads, deep sub pulse, soft pluck arps,
   brushed hi-hat groove, scene-transition risers/whooshes, and subtle UI chimes.
"""
import asyncio
import json
import math
import os
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np

OUT_DIR = Path(__file__).resolve().parent.parent / "public" / "audio"
VO_DIR = OUT_DIR / "vo"
SAMPLE_RATE = 48000
FPS = 30
TOTAL_SECONDS = 120.0

SCENES = [
    {
        "id": "s01_hook",
        "startSec": 0.0,
        "endSec": 10.0,
        "vo": "Today, every website builds its AI assistant inside a locked silo. Your hotel can't talk to the restaurant next door — and creators can't monetize the agents they build.",
    },
    {
        "id": "s02_solution",
        "startSec": 10.0,
        "endSec": 21.0,
        "vo": "Meet AgentMesh. An open multi-agent marketplace and hosting infrastructure built on WWAW MVP zero-point-three, Neuro SAN, and MCP. Publish once — run anywhere.",
    },
    {
        "id": "s03_sites",
        "startSec": 21.0,
        "endSec": 33.0,
        "vo": "To see it live, meet three real apps: AgentMesh Control Plane, Palm Courtyard Hotel, and DineBook — home to Bengaluru's Saffron and Ember.",
    },
    {
        "id": "s04_studio",
        "startSec": 33.0,
        "endSec": 47.0,
        "vo": "Inside Studio, developers wire specialist sub-agents on a visual canvas, attach external peers, and define strict input and output schemas. Publish once, and AgentMesh serves a portable manifest with CORS headers — ready for any site.",
    },
    {
        "id": "s05_modes",
        "startSec": 47.0,
        "endSec": 60.0,
        "vo": "Visibility rules stay crystal clear. Public agents run free in the visitor's browser with their own key. Private teams use email ACL invites. Discoverable agents monetize on the hosted runtime — with immutable versions every time pricing changes.",
    },
    {
        "id": "s06_privacy",
        "startSec": 60.0,
        "endSec": 76.0,
        "vo": "Now watch it happen. A guest at Palm Courtyard Hotel asks for a quiet, gluten-free dinner nearby. The hotel delegates across origins to DineBook — while AgentMesh strips every private field inside sly data. Room number, email, and folio never leave the hotel.",
    },
    {
        "id": "s07_mcp",
        "startSec": 76.0,
        "endSec": 90.0,
        "vo": "DineBook's Saffron and Ember agent responds with live seating and menu options. After explicit user consent, an MCP write tool executes create reservation with an idempotency key — syncing the confirmed table straight back to both websites.",
    },
    {
        "id": "s08_playground",
        "startSec": 90.0,
        "endSec": 102.0,
        "vo": "In the Playground, toggle seamlessly between Browser Local and Hosted execution. Open the execution trace to inspect every internal sub-agent call, peer hop, cycle guard, and exact credit cost — synced to your account URL.",
    },
    {
        "id": "s09_pricing",
        "startSec": 102.0,
        "endSec": 113.0,
        "vo": "Every hosted run uses reserve-max, capture-actual, refund-unused microcredits, backed by a one-point-four-five-x margin floor. When Agent A calls Paid Agent B, both creators automatically earn eighty-five percent net.",
    },
    {
        "id": "s10_end",
        "startSec": 113.0,
        "endSec": 120.0,
        "vo": "Open agent networks. Real monetization. Built for the web. Start locally with one command: npm start.",
    },
]

VOICE = os.environ.get("TTS_VOICE", "en-US-AndrewNeural")
RATE = os.environ.get("TTS_RATE", "+4%")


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


async def generate_vo() -> dict:
    import edge_tts

    VO_DIR.mkdir(parents=True, exist_ok=True)
    results = []
    for scene in SCENES:
        mp3_path = VO_DIR / f"{scene['id']}.mp3"
        vtt_path = VO_DIR / f"{scene['id']}.vtt"
        print(f"[VO] Generating {scene['id']}...")
        communicate = edge_tts.Communicate(scene["vo"], VOICE, rate=RATE)
        submaker = edge_tts.SubMaker()
        with open(mp3_path, "wb") as f:
            async for chunk in communicate.stream():
                if chunk["type"] == "audio":
                    f.write(chunk["data"])
                elif chunk["type"] in ("WordBoundary", "SentenceBoundary"):
                    submaker.feed(chunk)
        vtt_path.write_text(submaker.get_srt(), encoding="utf-8")
        dur = probe_duration(mp3_path)
        slot = scene["endSec"] - scene["startSec"]
        # If voiceover slightly exceeds slot, trim padding or mildly speed up <= 1.15x
        speed_note = ""
        if dur > slot - 0.35:
            ratio = min(1.18, dur / (slot - 0.45))
            fast_path = VO_DIR / f"{scene['id']}_fit.mp3"
            subprocess.check_call(
                [
                    "ffmpeg",
                    "-y",
                    "-i",
                    str(mp3_path),
                    "-filter:a",
                    f"atempo={ratio:.3f}",
                    str(fast_path),
                ],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
            fast_path.replace(mp3_path)
            dur = probe_duration(mp3_path)
            speed_note = f" (tempo x{ratio:.2f})"
        print(f"     {dur:.2f}s / {slot:.2f}s{speed_note}")
        results.append(
            {
                **scene,
                "audioFile": f"audio/vo/{scene['id']}.mp3",
                "voDurationSec": round(dur, 3),
                "voStartSec": round(scene["startSec"] + 0.32, 3),
                "startFrame": int(round(scene["startSec"] * FPS)),
                "endFrame": int(round(scene["endSec"] * FPS)),
            }
        )
    return {"fps": FPS, "totalSeconds": TOTAL_SECONDS, "voice": VOICE, "scenes": results}


def write_wav_stereo(path: Path, left: np.ndarray, right: np.ndarray, sr: int = SAMPLE_RATE):
    peak = max(float(np.max(np.abs(left))), float(np.max(np.abs(right))), 1e-6)
    norm = 0.88 / peak
    l_i16 = np.clip(left * norm * 32767.0, -32768, 32767).astype(np.int16)
    r_i16 = np.clip(right * norm * 32767.0, -32768, 32767).astype(np.int16)
    interleaved = np.empty(l_i16.size * 2, dtype=np.int16)
    interleaved[0::2] = l_i16
    interleaved[1::2] = r_i16
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(interleaved.tobytes())


def generate_music(scenes_meta: list[dict], path: Path):
    """Lush modern SaaS instrumental at 120 BPM (A minor / Fmaj7 / Cmaj7 / G6)."""
    print("[MUSIC] Synthesizing 120s 120-BPM stereo SaaS soundtrack...")
    n = int(TOTAL_SECONDS * SAMPLE_RATE)
    t = np.arange(n, dtype=np.float32) / SAMPLE_RATE
    left = np.zeros(n, dtype=np.float32)
    right = np.zeros(n, dtype=np.float32)

    rng = np.random.default_rng(42)

    # Chord progression in Hz (warm modern tech feel — Linear/Stripe inspired)
    # A minor9 -> F maj9 -> C maj9 -> G6/9
    chords = [
        [220.00, 261.63, 329.63, 392.00, 493.88],  # Am9
        [174.61, 220.00, 261.63, 329.63, 392.00],  # Fmaj9
        [130.81, 196.00, 246.94, 293.66, 329.63],  # Cmaj9
        [196.00, 246.94, 293.66, 329.63, 440.00],  # G6/9
    ]
    roots = [55.0, 43.65, 65.41, 49.0]  # A1, F1, C2, G1

    # 1. Warm evolving stereo pad (4-second bars = 2 bars of 120 BPM per chord)
    bar_len = 4.0
    for bar in range(int(TOTAL_SECONDS / bar_len)):
        s0 = int(bar * bar_len * SAMPLE_RATE)
        s1 = min(n, int((bar + 1) * bar_len * SAMPLE_RATE))
        bt = np.arange(s1 - s0, dtype=np.float32) / SAMPLE_RATE
        # Smooth breath envelope per chord
        env = np.sin(np.pi * bt / bar_len) ** 0.55
        # Intensity arc: quiet hook, fuller middle, airy drop for pricing, confident end
        sec = bar * bar_len
        if sec < 10:
            gain = 0.22
        elif sec < 33:
            gain = 0.30
        elif sec < 90:
            gain = 0.36
        elif sec < 113:
            gain = 0.32
        else:
            gain = 0.28 * (1.0 - 0.55 * max(0.0, (sec - 115.0) / 5.0))
        chord = chords[bar % len(chords)]
        pad_l = np.zeros_like(bt)
        pad_r = np.zeros_like(bt)
        for idx, freq in enumerate(chord):
            detune = 0.0022 * (idx - 2)
            # Soft warm harmonic stack (fundamental + mellow 2nd)
            w_l = np.sin(2 * np.pi * freq * (1.0 - detune) * bt) + 0.16 * np.sin(4 * np.pi * freq * bt)
            w_r = np.sin(2 * np.pi * freq * (1.0 + detune) * bt) + 0.16 * np.sin(4 * np.pi * freq * bt)
            pan = 0.28 + 0.44 * (idx / max(1, len(chord) - 1))
            pad_l += w_l * (1.0 - pan) * 0.24
            pad_r += w_r * pan * 0.24
        left[s0:s1] += pad_l * env * gain
        right[s0:s1] += pad_r * env * gain

        # Warm sub bass pulse (gentle heartbeat on beats 0 and 2)
        root = roots[bar % len(roots)]
        for beat_offset in (0.0, 2.0):
            bs0 = s0 + int(beat_offset * SAMPLE_RATE)
            blen = int(1.4 * SAMPLE_RATE)
            bs1 = min(n, bs0 + blen)
            if bs1 <= bs0:
                continue
            sbt = np.arange(bs1 - bs0, dtype=np.float32) / SAMPLE_RATE
            benv = np.exp(-sbt * 2.2) * (1.0 - np.exp(-sbt * 80.0))
            sub = (np.sin(2 * np.pi * root * sbt) + 0.22 * np.sin(4 * np.pi * root * sbt)) * benv * gain * 0.68
            left[bs0:bs1] += sub
            right[bs0:bs1] += sub

    # 2. Delicate crystalline pluck arpeggio (1/8 notes = 0.25s @ 120 BPM)
    step = 0.25
    arp_pattern = [0, 2, 4, 3, 1, 2, 4, 2]
    for i in range(int(TOTAL_SECONDS / step)):
        sec = i * step
        # Sparse during hook & end card, gentle motion throughout body
        if sec < 6.0 or sec > 117.0:
            continue
        if sec < 10.0 and i % 2 == 1:
            continue
        s0 = int(sec * SAMPLE_RATE)
        plen = int(0.45 * SAMPLE_RATE)
        s1 = min(n, s0 + plen)
        pt = np.arange(s1 - s0, dtype=np.float32) / SAMPLE_RATE
        chord = chords[int(sec // bar_len) % len(chords)]
        freq = chord[arp_pattern[i % len(arp_pattern)]] * (2.0 if i % 4 == 2 else 1.0)
        penv = np.exp(-pt * 9.5) * (1.0 - np.exp(-pt * 240.0))
        wave_p = (np.sin(2 * np.pi * freq * pt) + 0.28 * np.sin(4 * np.pi * freq * pt)) * penv
        gain = 0.055 if (10.0 <= sec < 113.0) else 0.032
        pan = 0.35 if (i % 2 == 0) else 0.65
        left[s0:s1] += wave_p * gain * (1.0 - pan)
        right[s0:s1] += wave_p * gain * pan

    # 3. Minimalist electronic pulse (soft kick + crisp micro-hat after 10s)
    beat = 0.5
    for i in range(int(TOTAL_SECONDS / beat)):
        sec = i * beat
        if sec < 10.0 or sec > 114.0:
            continue
        s0 = int(sec * SAMPLE_RATE)
        # Soft thump kick on 0, 2, 4... (every other beat during busy scenes, lighter on breaks)
        if i % 2 == 0:
            klen = int(0.18 * SAMPLE_RATE)
            s1 = min(n, s0 + klen)
            kt = np.arange(s1 - s0, dtype=np.float32) / SAMPLE_RATE
            kfreq = 48.0 + 78.0 * np.exp(-kt * 28.0)
            kenv = np.exp(-kt * 16.0)
            kick = np.sin(2 * np.pi * np.cumsum(kfreq) / SAMPLE_RATE) * kenv * 0.20
            left[s0:s1] += kick
            right[s0:s1] += kick
        # Whisper-soft brushed tick on off-beats
        hs0 = int((sec + 0.25) * SAMPLE_RATE)
        hlen = int(0.035 * SAMPLE_RATE)
        hs1 = min(n, hs0 + hlen)
        if hs1 > hs0:
            ht = np.arange(hs1 - hs0, dtype=np.float32) / SAMPLE_RATE
            noise = rng.standard_normal(hs1 - hs0).astype(np.float32)
            # Crude high-pass via diff
            hp = np.diff(noise, prepend=0.0)
            henv = np.exp(-ht * 95.0)
            hat = hp * henv * 0.022
            left[hs0:hs1] += hat * 0.8
            right[hs0:hs1] += hat * 1.1

    # 4. Beat-synced cinematic transition whooshes & glass chimes at scene cuts!
    for idx, sc in enumerate(scenes_meta):
        if idx == 0:
            continue
        cut = sc["startSec"]
        # Soft air riser 0.38s before cut
        rs0 = max(0, int((cut - 0.38) * SAMPLE_RATE))
        rs1 = int(cut * SAMPLE_RATE)
        if rs1 > rs0:
            rt = np.linspace(0.0, 1.0, rs1 - rs0, dtype=np.float32)
            noise = rng.standard_normal(rs1 - rs0).astype(np.float32)
            # Moving average low-pass softens into silky air swoosh
            kernel = np.ones(18, dtype=np.float32) / 18.0
            soft = np.convolve(noise, kernel, mode="same")
            renv = (rt ** 2.4) * np.exp(-(1.0 - rt) * 0.3) * 0.14
            left[rs0:rs1] += soft * renv * 0.85
            right[rs0:rs1] += soft * renv * 1.05
        # Subtle glass chime landing on cut
        cs0 = int(cut * SAMPLE_RATE)
        clen = int(0.85 * SAMPLE_RATE)
        cs1 = min(n, cs0 + clen)
        if cs1 > cs0:
            ct = np.arange(cs1 - cs0, dtype=np.float32) / SAMPLE_RATE
            cfreq = [523.25, 659.25, 783.99, 880.0][idx % 4]
            cenv = np.exp(-ct * 5.2) * (1.0 - np.exp(-ct * 220.0))
            chime = (np.sin(2 * np.pi * cfreq * ct) + 0.35 * np.sin(2 * np.pi * cfreq * 1.5 * ct)) * cenv * 0.11
            left[cs0:cs1] += chime
            right[cs0:cs1] += chime * 0.9

    # Final impact swell at 113s end card
    es0 = int(113.0 * SAMPLE_RATE)
    elen = int(3.0 * SAMPLE_RATE)
    es1 = min(n, es0 + elen)
    et = np.arange(es1 - es0, dtype=np.float32) / SAMPLE_RATE
    eenv = np.exp(-et * 1.1) * (1.0 - np.exp(-et * 45.0))
    for freq in (110.0, 220.0, 329.63, 440.0):
        tone = np.sin(2 * np.pi * freq * et) * eenv * 0.09
        left[es0:es1] += tone
        right[es0:es1] += tone

    # Gentle fade-in (0.4s) & fade-out (2.0s)
    fi = int(0.4 * SAMPLE_RATE)
    fo = int(2.0 * SAMPLE_RATE)
    left[:fi] *= np.linspace(0.0, 1.0, fi)
    right[:fi] *= np.linspace(0.0, 1.0, fi)
    left[-fo:] *= np.linspace(1.0, 0.0, fo)
    right[-fo:] *= np.linspace(1.0, 0.0, fo)

    write_wav_stereo(path, left, right)
    print(f"[MUSIC] Saved {path}")


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    meta = asyncio.run(generate_vo())
    timings_path = OUT_DIR / "timings.json"
    timings_path.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print(f"[VO] Wrote {timings_path}")

    music_path = OUT_DIR / "music.wav"
    generate_music(meta["scenes"], music_path)


if __name__ == "__main__":
    main()
