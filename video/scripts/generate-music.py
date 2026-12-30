"""Synthesize a clean, confident 116 BPM modern SaaS launch soundtrack (120.0s, 44.1kHz stereo WAV)."""
import math
import struct
import wave
from pathlib import Path

SR = 44100
DUR = 124.0
BPM = 116.0
BEAT = 60.0 / BPM
OUT = Path(__file__).resolve().parent.parent / "public" / "audio" / "music.wav"
OUT.parent.mkdir(parents=True, exist_ok=True)

# Modern minimal SaaS chord progression (Fmaj7 -> Em7 -> Dm7 -> Cmaj7) in Hz
CHORDS = [
    [174.61, 220.00, 261.63, 329.63],  # Fmaj7
    [164.81, 196.00, 246.94, 293.66],  # Em7
    [146.83, 174.61, 220.00, 261.63],  # Dm7
    [130.81, 164.81, 196.00, 246.94],  # Cmaj7
]
BAR = BEAT * 4.0
ACT_IMPACTS = [0.0, 15.3, 18.0, 42.0, 66.0, 71.9, 92.0, 117.0]

n_samples = int(SR * DUR)
buf = bytearray()

def clamp(x: float) -> int:
    if x > 1.0:
        x = 1.0
    elif x < -1.0:
        x = -1.0
    return int(x * 32767)

# Precompute subtle stereo pad + tight kick + pluck arpeggio
for i in range(n_samples):
    t = i / SR

    # Master envelope (smooth fade in 0.8s, warm fade out last 3.2s)
    env_master = 1.0
    if t < 0.8:
        env_master = t / 0.8
    elif t > DUR - 3.2:
        env_master = max(0.0, (DUR - t) / 3.2)

    # Energy contour matches the 5 Acts
    energy = 0.55
    if 18.0 <= t < 92.0:
        energy = 0.82
    elif 92.0 <= t < 117.0:
        energy = 0.96
    elif t >= 117.0:
        energy = 0.45

    bar_idx = int(t / BAR)
    chord = CHORDS[bar_idx % len(CHORDS)]
    bar_pos = t - bar_idx * BAR

    # Warm soft Rhodes-like pad
    pad_l = 0.0
    pad_r = 0.0
    chord_env = min(1.0, bar_pos / 0.14) * math.exp(-bar_pos * 0.45)
    for ci, f in enumerate(chord):
        wave_val = math.sin(2.0 * math.pi * f * t) + 0.22 * math.sin(4.0 * math.pi * f * t)
        pan = 0.35 + 0.1 * ci
        pad_l += wave_val * (1.0 - pan) * 0.09
        pad_r += wave_val * pan * 0.09
    pad_l *= (0.45 + 0.55 * chord_env)
    pad_r *= (0.45 + 0.55 * chord_env)

    # Tight muted sub kick on every beat (when t >= 14.2 or quiet intro pulse)
    beat_pos = t % BEAT
    kick = 0.0
    if t < 117.0:
        k_env = math.exp(-beat_pos * 24.0)
        k_freq = 48.0 + 75.0 * math.exp(-beat_pos * 34.0)
        kick = math.sin(2.0 * math.pi * k_freq * beat_pos) * k_env * (0.28 if t >= 18.0 else 0.14)

    # Crisp subtle eighth-note pluck pulse
    step_dur = BEAT * 0.5
    step_idx = int(t / step_dur)
    step_pos = t - step_idx * step_dur
    arp_note = chord[step_idx % len(chord)] * 2.0
    arp_env = math.exp(-step_pos * 13.0)
    arp = math.sin(2.0 * math.pi * arp_note * t) * arp_env * 0.075 * energy

    # Subtle bass anchor on root note
    root = chord[0] * 0.5
    bass = math.sin(2.0 * math.pi * root * t) * (0.14 * energy * (0.5 + 0.5 * math.exp(-beat_pos * 4.5)))

    # Act transition sub-impacts
    imp = 0.0
    for hit in ACT_IMPACTS:
        d = t - hit
        if 0.0 <= d < 0.75:
            imp += math.sin(2.0 * math.pi * (42.0 + 90.0 * math.exp(-d * 10.0)) * d) * math.exp(-d * 5.2) * 0.34

    left = (pad_l + kick + bass + arp * 0.85 + imp) * env_master * 0.85
    right = (pad_r + kick + bass + arp * 1.15 + imp) * env_master * 0.85
    buf.extend(struct.pack("<hh", clamp(left), clamp(right)))

with wave.open(str(OUT), "wb") as wf:
    wf.setnchannels(2)
    wf.setsampwidth(2)
    wf.setframerate(SR)
    wf.writeframes(buf)

print(f"Generated {OUT} ({OUT.stat().st_size / 1_048_576:.2f} MB)")
