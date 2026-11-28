#!/usr/bin/env python3
"""Rebuild VideoBot's original, sample-free CC0 soundtrack loops.

Requires Python 3, numpy, and ffmpeg/ffprobe on PATH. No network or paid API
access is used. Each score, instrument and pseudo-random variation is fixed.
Run from anywhere: python3 scripts/generate-music.py
"""

from __future__ import annotations

import json
import math
from pathlib import Path
import subprocess
import tempfile
import wave

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "music"
SR = 44100
TAU = 2 * math.pi

TRACKS = [
    dict(id="golden-hour", title="Golden Hour", bpm=110, bars=32, seed=812,
         chords=[(48, [0, 4, 7, 11]), (43, [0, 4, 7, 9]),
                 (45, [0, 3, 7, 10]), (41, [0, 4, 7, 11])],
         melody=[76, 79, 83, 79, 74, 79, 81, 79, 76, 72, 76, 79, 77, 76, 72, 71],
         moods=["uplifting", "warm", "travel", "sunny", "hopeful"], energy=0.64,
         style="Warm electric piano, soft plucked melody, rounded bass and a light pop beat."),
    dict(id="postcards", title="Postcards", bpm=84, bars=24, seed=945,
         chords=[(45, [0, 3, 7, 10]), (41, [0, 4, 7, 11]),
                 (48, [0, 4, 7, 11]), (43, [0, 4, 7, 9])],
         melody=[76, 79, 72, 71, 72, 76, 77, 76, 79, 76, 74, 72, 71, 74, 76, 74],
         moods=["calm", "reflective", "dreamy", "nature", "nostalgic"], energy=0.3,
         style="Soft felt-piano tones, airy pads, a sparse bell motif and gentle brushed percussion."),
    dict(id="open-road", title="Open Road", bpm=126, bars=32, seed=613,
         chords=[(50, [0, 4, 7, 9]), (45, [0, 4, 7, 9]),
                 (47, [0, 3, 7, 10]), (43, [0, 4, 7, 11])],
         melody=[78, 81, 85, 81, 76, 81, 83, 81, 78, 74, 78, 81, 79, 78, 74, 73],
         moods=["adventure", "energetic", "bright", "playful", "active"], energy=0.83,
         style="Bright arpeggios, a rising lead motif, pulsing bass and an upbeat electronic drum groove."),
]


def hz(midi):
    return 440 * 2 ** ((midi - 69) / 12)


def waveform_from_file(path, bins=240):
    """Normalized RMS bins measured from the actual decoded MP3 recording."""
    raw = subprocess.check_output([
        "ffmpeg", "-v", "error", "-i", str(path),
        "-f", "f32le", "-ac", "1", "-ar", "8000", "-",
    ])
    samples = np.frombuffer(raw, dtype="<f4")
    values = np.array([
        float(np.sqrt(np.mean(chunk.astype(np.float64) ** 2))) if len(chunk) else 0
        for chunk in np.array_split(samples, bins)
    ])
    peak = float(values.max(initial=0))
    return [round(float(value / peak), 6) if peak else 0 for value in values]


def tone(midi, length, kind="keys"):
    t = np.arange(max(1, round(length * SR)), dtype=np.float64) / SR
    f = hz(midi)
    if kind == "keys":
        # Soft FM tine with a quiet octave and detuned body.
        y = np.sin(TAU * f * t + 0.65 * np.sin(TAU * 2 * f * t) * np.exp(-4*t))
        y += 0.16 * np.sin(TAU * f * 2.003 * t) * np.exp(-3*t)
        env = (1 - np.exp(-110*t)) * np.exp(-2.8*t / max(length, .15))
    elif kind == "pluck":
        y = sum(np.sin(TAU * f * h * t) * np.exp(-h*t*3.5) / h**1.8 for h in range(1, 5))
        env = (1 - np.exp(-230*t)) * np.exp(-3*t / max(length, .15))
    elif kind == "bell":
        y = np.sin(TAU*f*t) + .18*np.sin(TAU*f*2.004*t)*np.exp(-2*t)
        env = (1 - np.exp(-100*t)) * np.exp(-3.5*t / max(length, .15))
    elif kind == "pad":
        y = (.6*np.sin(TAU*f*t) + .25*np.sin(TAU*f*1.002*t) + .15*np.sin(TAU*f*.998*t))
        env = np.minimum(t/.45, 1) * np.minimum((length-t)/.65, 1)
        env = np.maximum(env, 0)
    else:  # Warm, restrained bass, without a harsh saw-wave edge.
        y = np.sin(TAU*f*t) + .18*np.sin(TAU*f*2*t)
        env = (1 - np.exp(-100*t)) * np.exp(-2.4*t / max(length, .15))
    # A short release also suppresses clicks if the note is longer than its envelope.
    env *= np.minimum((length-t)/.018, 1).clip(0, 1)
    return (y*env).astype(np.float32)


def render(track):
    beat = 60 / track["bpm"]
    length = track["bars"] * 4 * beat
    n = round(length * SR)
    mix = np.zeros((n, 2), dtype=np.float32)
    rng = np.random.default_rng(track["seed"])

    def add(y, time, gain=1, pan=0):
        start = round(time*SR)
        if start >= n or start < 0:
            return
        count = min(len(y), n-start)
        # Equal-power pan keeps the level consistent across the stereo field.
        mix[start:start+count, 0] += y[:count] * gain * math.sqrt((1-pan)/2)
        mix[start:start+count, 1] += y[:count] * gain * math.sqrt((1+pan)/2)

    def drum(time, kind, level=1):
        duration = .42 if kind == "kick" else .2 if kind == "snare" else .055
        t = np.arange(round(duration*SR)) / SR
        if kind == "kick":
            phase = TAU*(48*t + 85*.024*(1-np.exp(-t/.024)))
            y = np.sin(phase)*np.exp(-13*t) * (1-np.exp(-600*t))
            add(y.astype(np.float32), time, .33*level)
        else:
            noise = rng.normal(0, 1, len(t))
            # Differencing high-passes noise; the snare body remains soft.
            noise = np.concatenate(([0], np.diff(noise))) / 3
            if kind == "snare":
                y = noise*np.exp(-25*t) + .14*np.sin(TAU*175*t)*np.exp(-35*t)
                add(y.astype(np.float32), time, .2*level, .06)
            else:
                y = noise*np.exp(-85*t)
                add(y.astype(np.float32), time, .075*level, -.2 if kind == "hat" else .24)

    calm = track["id"] == "postcards"
    active = track["id"] == "open-road"
    section_size = 8
    sections = []
    for bar in range(track["bars"]):
        start = bar*4*beat
        root, intervals = track["chords"][bar % len(track["chords"])]
        intro = bar < 4
        outro = bar >= track["bars"]-4
        middle_break = bar in range(16, 20) and not calm
        density = .5 if intro or outro or middle_break else 1
        if bar % section_size == 0:
            sections.append(dict(time=round(start, 6), label=("Opening" if bar == 0 else "Build" if bar == 8 else "Breathe" if bar == 16 else "Lift"), energy=round(track["energy"] * (.65 if bar in [0, 16] else 1), 2)))

        # Sustained chord bed and rolled piano voicing.
        for i, interval in enumerate(intervals):
            add(tone(root+12+interval, beat*4.8, "pad"), start, .037 if calm else .026, (i-1.5)*.34)
            for pos in ([0, 2.5] if calm else [0, 1.5, 3]):
                add(tone(root+12+interval, beat*(2 if calm else 1.4)), start+pos*beat+i*.009, .1 if calm else .065, (i-1.5)*.22)

        # Bass stays on chord tones with occasional octave movement.
        bass_steps = [0, 2] if calm else [0, 1.5, 2.5, 3.5]
        for j, pos in enumerate(bass_steps):
            note = root-12 + (7 if j == len(bass_steps)-1 and bar % 4 == 3 else 0)
            add(tone(note, beat*(1.6 if calm else .9), "bass"), start+pos*beat, .15 if calm else .18)

        # Sparse motifs and deliberately changing phrasing, never an existing tune.
        if not intro or bar >= 2:
            positions = [0.5, 2.5] if calm else [0, 1.5, 2, 3.5]
            for j, pos in enumerate(positions):
                if (outro or middle_break) and j % 2:
                    continue
                note = track["melody"][(bar % 8)*2+j % 2]
                if active and bar >= 24:
                    note += 12 if j == 3 else 0
                gain = .105 if calm else .085
                voice = "bell" if calm else "pluck"
                y = tone(note, beat*(2.7 if calm else 1.25), voice)
                pan = .15*math.sin(bar+j)
                add(y, start+pos*beat, gain, pan)
                add(y, start+(pos+.75)*beat, gain*.16, -pan-.15)

        if active and not intro and not middle_break:
            for eighth in range(8):
                chord_note = root+24+intervals[(eighth+bar) % 4]
                add(tone(chord_note, beat*.65, "pluck"), start+eighth*beat/2, .035, .45 if eighth % 2 else -.45)

        for b in range(4):
            if calm:
                if b in [0, 2]:
                    drum(start+b*beat, "kick", .33*density)
                if b in [1, 3] and not intro:
                    drum(start+b*beat, "snare", .3*density)
            elif not middle_break or b == 0:
                if active or b in [0, 2]:
                    drum(start+b*beat, "kick", density)
                if b in [1, 3] and not intro:
                    drum(start+b*beat, "snare", .7*density)
            if not intro or bar >= 2:
                drum(start+(b+.5)*beat, "hat", density*(.5 if calm else 1))
                if active and not middle_break:
                    drum(start+b*beat, "hat", .45*density)

    # Light diffuse cross-channel delays give space without external impulse responses.
    wet = mix.copy()
    for delay_seconds, gain in [(.109, .12), (.227, .08), (.383, .045)]:
        shift = round(SR*delay_seconds)
        wet[shift:] += mix[:-shift, ::-1] * gain
    # Short fades prevent a hard boundary. The scores are loopable in phrase length;
    # the editor may crossfade loop edges to retain a natural soundtrack tail.
    ramp_in = min(round(.045*SR), n)
    ramp_out = min(round(.7*SR), n)
    wet[:ramp_in] *= np.linspace(0, 1, ramp_in, dtype=np.float32)[:, None]
    wet[-ramp_out:] *= np.linspace(1, 0, ramp_out, dtype=np.float32)[:, None]
    peak = float(np.max(np.abs(wet)))
    wet *= .88/max(peak, .01)
    pcm = (np.clip(wet, -1, 1)*32767).astype("<i2")
    OUT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="videobot-score-") as tmp:
        wav = Path(tmp)/"score.wav"
        with wave.open(str(wav), "wb") as f:
            f.setnchannels(2)
            f.setsampwidth(2)
            f.setframerate(SR)
            f.writeframes(pcm.tobytes())
        path = OUT/f'{track["id"]}.mp3'
        subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(wav), "-codec:a", "libmp3lame", "-b:a", "128k", "-map_metadata", "-1", "-metadata", f'title={track["title"]}', "-metadata", "artist=VideoBot", str(path)], check=True)
        probe = json.loads(subprocess.check_output(["ffprobe", "-v", "quiet", "-show_format", "-of", "json", str(path)], text=True))
    return dict(id=track["id"], title=track["title"], artist="VideoBot", file=f'{track["id"]}.mp3',
                duration=float(probe["format"]["duration"]), musicalDuration=round(n/SR, 9),
                bpm=track["bpm"], firstBeatOffset=0, beats=[round(i*beat, 6) for i in range(track["bars"]*4)],
                sections=sections, moods=track["moods"], energy=track["energy"], description=track["style"],
                license="CC0-1.0", licenseUrl="https://creativecommons.org/publicdomain/zero/1.0/", bars=track["bars"], timeSignature=[4, 4], sampleRate=SR,
                waveform=waveform_from_file(path))


def main():
    catalog = []
    for track in TRACKS:
        item = render(track)
        catalog.append(item)
        print(f'{item["id"]}: {item["duration"]:.6f}s, {item["bpm"]} BPM, {(OUT/item["file"]).stat().st_size:,} bytes')
    (OUT/"generated-catalog.json").write_text(json.dumps(catalog, indent=2)+"\n")


if __name__ == "__main__":
    main()
