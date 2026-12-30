"""Synthesize a vivid, driving 124 BPM modern SaaS product-ad soundtrack (120.0s, 44.1kHz stereo WAV).
NO voiceover — energetic electronic pulse with smooth chapter lifts, crisp risers, and impact hits
so the user can drop 3 recorded voiceovers right on top later."""
import math
import struct
import wave
from pathlib import Path

SR = 44100
DUR = 120.0
BPM = 124.0
BEAT = 60.0 / BPM
BAR = BEAT * 4.0
OUT = Path(__file__).resolve().parent.parent / "public" / "audio" / "music-v2.wav"
OUT.parent.mkdir(parents=True, exist_ok=True)

# Uplifting modern SaaS progression: Amaj7 -> F#m7 -> Dmaj7 -> E(add9)
CHORDS = [
    [220.00, 277.18, 329.63, 415.30],  # Amaj7
    [185.00, 220.00, 277.18, 329.63],  # F#m7
    [146.83, 185.00, 220.00, 277.18],  # Dmaj7
    [164.81, 207.65, 246.94, 329.63],  # E6/9
]

# Chapter / major transition impacts (seconds)
IMPACTS = [0.0, 3.0, 7.0, 11.2, 16.0, 21.0, 27.0, 32.0, 37.0, 42.0, 47.0, 54.0, 60.0, 66.0, 72.0, 80.0, 87.0, 94.0, 101.0, 108.0, 114.0]

# Subtle deterministic white-noise table for crisp hi-hat ticks
def pseudo_noise(n: int) -> float:
    x = math.sin(n * 12.9898) * 43758.5453
    return (x - math.floor(x)) * 2.0 - 1.0

def clamp_i16(x: float) -> int:
    if x > 0.98:
        x = 0.98
    elif x < -0.98:
        x = -0.98
    return int(x * 32767)

n_samples = int(SR * DUR)
buf = bytearray()

for i in range(n_samples):
    t = i / SR

    # Master envelope: instant hook punch (0.15s fade-in), clean tail fade (2.8s)
    env_master = 1.0
    if t < 0.15:
        env_master = t / 0.15
    elif t > DUR - 2.8:
        env_master = max(0.0, (DUR - t) / 2.8)

    # Energy contour matches the 5 vibrant Acts
    if t < 11.2:
        energy = 0.72
    elif t < 16.0:
        energy = 0.88
    elif t < 66.0:
        energy = 0.90
    elif t < 94.0:
        energy = 1.00
    elif t < 114.0:
        energy = 0.95
    else:
        energy = 0.42

    bar_idx = int(t / BAR)
    chord = CHORDS[bar_idx % len(CHORDS)]
    bar_pos = t - bar_idx * BAR
    beat_pos = t % BEAT
    beat_idx = int(t / BEAT)

    # Shimmering stereo supersaw-inspired soft pad
    pad_l = 0.0
    pad_r = 0.0
    pad_duck = 0.55 + 0.45 * min(1.0, beat_pos / 0.18)  # gentle sidechain pump!
    for ci, freq in enumerate(chord):
        det = 1.0 + (ci - 1.5) * 0.0022
        v1 = math.sin(2.0 * math.pi * freq * t)
        v2 = math.sin(2.0 * math.pi * freq * det * 2.0 * t) * 0.28
        v3 = math.sin(2.0 * math.pi * freq * 0.5 * t) * 0.22
        pan = 0.28 + 0.15 * ci
        val = (v1 + v2 + v3) * 0.075 * pad_duck
        pad_l += val * (1.0 - pan)
        pad_r += val * pan

    # Punchy modern 4-on-the-floor kick (clean, tight)
    kick = 0.0
    if t < 114.0:
        k_env = math.exp(-beat_pos * 22.0)
        k_freq = 46.0 + 110.0 * math.exp(-beat_pos * 36.0)
        kick = math.sin(2.0 * math.pi * k_freq * beat_pos) * k_env * (0.34 if t >= 11.2 else 0.22)

    # Crisp off-beat hi-hat tick
    hat = 0.0
    if 11.2 <= t < 114.0:
        off_pos = (t + BEAT * 0.5) % BEAT
        if off_pos < 0.045:
            hat = pseudo_noise(i) * math.exp(-off_pos * 90.0) * 0.085 * energy

    # Driving sixteenth-note synth arpeggio (classic Stripe/Linear energy)
    sixteenth = BEAT * 0.25
    s_idx = int(t / sixteenth)
    s_pos = t - s_idx * sixteenth
    arp_note = chord[(s_idx + (s_idx // 4)) % len(chord)] * (2.0 if (s_idx % 8 < 6) else 4.0)
    arp_env = math.exp(-s_pos * 18.0)
    arp = (math.sin(2.0 * math.pi * arp_note * t) + 0.3 * math.sin(4.0 * math.pi * arp_note * t)) * arp_env * 0.072 * energy

    # Deep rhythmic bass
    root = chord[0] * 0.5
    bass_env = 0.45 + 0.55 * math.exp(-beat_pos * 4.2)
    bass = (math.sin(2.0 * math.pi * root * t) + 0.2 * math.sin(2.0 * math.pi * root * 2.0 * t)) * bass_env * 0.16 * energy

    # Transition whoosh-thumps / risers
    imp = 0.0
    for hit in IMPACTS:
        d = t - hit
        if 0.0 <= d < 0.65:
            imp += math.sin(2.0 * math.pi * (44.0 + 130.0 * math.exp(-d * 11.0)) * d) * math.exp(-d * 6.0) * 0.28
        elif -0.35 <= d < 0.0 and hit in (11.2, 16.0, 42.0, 66.0, 94.0, 114.0):
            r = (d + 0.35) / 0.35
            imp += pseudo_noise(i) * (r * r) * 0.08

    # Gentle stereo spread on arp
    arp_pan = 0.5 + 0.35 * math.sin(t * 1.4)
    left = (pad_l + kick + bass + hat * 0.8 + arp * (1.0 - arp_pan) * 1.6 + imp) * env_master * 0.82
    right = (pad_r + kick + bass + hat * 1.2 + arp * arp_pan * 1.6 + imp) * env_master * 0.82
    buf.extend(struct.pack("<hh", clamp_i16(left), clamp_i16(right)))

with wave.open(str(OUT), "wb") as wf:
    wf.setnchannels(2)
    wf.setsampwidth(2)
    wf.setframerate(SR)
    wf.writeframes(buf)

print(f"Generated {OUT} ({OUT.stat().st_size / 1_048_576:.2f} MB)")
