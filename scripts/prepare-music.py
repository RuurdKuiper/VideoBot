#!/usr/bin/env python3
"""Copy and locally analyze the owner-supplied VideoBot music collection.

Requires numpy, ffmpeg and ffprobe. No API calls, network, or secret access.
Source MP3s are copied byte-for-byte from music/ into public/music/.
Tempo, beat offset and sections are heuristic estimates, not authored markers.
"""

from __future__ import annotations

import hashlib
import json
from pathlib import Path
import shutil
import subprocess

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "music"
OUT = ROOT / "public" / "music"
RATE = 16000
HOP = 160
WINDOW = 1024

# Keep metadata/renames reviewable independently of the signal-analysis implementation.
LIBRARY = json.loads((ROOT / "scripts" / "music-library.json").read_text())


def probe(path):
    return json.loads(subprocess.check_output([
        "ffprobe", "-v", "quiet", "-show_format", "-show_streams", "-of", "json", str(path),
    ], text=True))


def decode(path):
    raw = subprocess.check_output([
        "ffmpeg", "-v", "error", "-i", str(path),
        "-f", "f32le", "-ac", "1", "-ar", str(RATE), "-",
    ])
    return np.frombuffer(raw, dtype="<f4")


def normalize(values):
    peak = float(np.max(values, initial=0))
    return values / peak if peak > 0 else np.zeros_like(values)


def rms_bins(pcm, bins=240):
    return np.array([
        float(np.sqrt(np.mean(part.astype(np.float64) ** 2))) if len(part) else 0
        for part in np.array_split(pcm, bins)
    ])


def onset_envelope(pcm):
    """Log spectral flux, using actual audio rather than waveform decoration."""
    if len(pcm) < WINDOW:
        return np.zeros(1)
    window = np.hanning(WINDOW)
    previous = np.zeros(WINDOW // 2 + 1)
    values = []
    # Modest batches avoid materializing the complete frame/spectrum matrix.
    for start in range(0, len(pcm) - WINDOW + 1, HOP * 256):
        count = min(256, (len(pcm) - WINDOW - start) // HOP + 1)
        frames = np.stack([pcm[start+i*HOP:start+i*HOP+WINDOW] for i in range(count)])
        spectra = np.log1p(np.abs(np.fft.rfft(frames * window, axis=1)) * 20)
        before = np.vstack([previous, spectra[:-1]])
        # Mid/low frequencies make regular percussion less sensitive to vocal sibilance.
        flux = np.maximum(spectra - before, 0)
        flux[:, :2] = 0
        flux[:, 200:] *= .5
        values.extend(np.mean(flux, axis=1))
        previous = spectra[-1]
    onset = np.asarray(values)
    # Remove a local background level and compress exceptionally strong transients.
    baseline = np.convolve(onset, np.ones(101) / 101, mode="same")
    onset = np.maximum(onset - baseline * .75, 0)
    ceiling = float(np.percentile(onset, 98))
    if ceiling > 0:
        onset = np.minimum(onset, ceiling * 2)
    return normalize(onset)


def estimate_grid(onset, duration):
    """Constant-tempo autocorrelation grid with an explicitly heuristic confidence."""
    if len(onset) < 400 or float(onset.max(initial=0)) == 0:
        return 100.0, 0.0, [round(i * .6, 6) for i in range(int(duration/.6)+1) if i*.6<duration], 0.0
    # Restrict estimation to musical material, ignoring long fades/tails.
    active = np.flatnonzero(onset > .12)
    first = int(active[0]) if len(active) else 0
    last = int(active[-1]) if len(active) else len(onset)
    analysis = onset[first:last+1]
    # Evaluate 60-180 BPM at a fine resolution. A weak prior resolves common
    # half/double-time ambiguity without pretending to know the true meter.
    scores = []
    bpms = np.arange(60.0, 180.01, .25)
    indexes = np.arange(len(analysis))
    for bpm in bpms:
        lag = 6000 / bpm
        score = 0.0
        weight = 0.0
        for multiple, importance in [(1, 1.0), (2, .5), (3, .25), (.5, .15)]:
            delta = lag * multiple
            valid = indexes >= delta
            if np.any(valid):
                shifted = np.interp(indexes[valid] - delta, indexes, analysis)
                score += importance * float(np.mean(analysis[valid] * shifted))
                weight += importance
        prior = .94 + .06 * np.exp(-.5 * ((bpm-112)/35)**2)
        scores.append(score/max(weight, .01) * prior)
    best = int(np.argmax(scores))
    bpm = float(bpms[best])
    period = 6000/bpm
    # Grid phase scans average onset strength near predicted beats. Spectral
    # frames are centered, so convert the phase back to waveform sample time.
    best_phase, best_strength = 0.0, -1.0
    for phase in np.arange(0, period, .25):
        positions = np.arange(phase, len(onset), period)
        strength = float(np.mean(np.interp(positions, np.arange(len(onset)), onset)))
        if strength > best_strength:
            best_phase, best_strength = float(phase), strength
    offset = (best_phase * HOP / RATE + WINDOW/(2*RATE)) % (60/bpm)
    beats = [round(float(t), 6) for t in np.arange(offset, duration, 60/bpm)]
    spread = float(np.percentile(scores, 95) - np.median(scores))
    prominence = (float(scores[best])-float(np.median(scores))) / max(spread, 1e-9)
    confidence = float(np.clip(.25 + .13*prominence, .25, .78))
    return round(bpm, 2), round(offset, 6), beats, round(confidence, 3)


def analyze(entry, cached=None):
    name, moods = entry["id"], entry["moods"]
    source = SOURCE / entry["sourceFile"]
    if not source.is_file():
        source = SOURCE / entry["originalFilename"]
    destination = OUT / f"{name}.mp3"
    if not source.is_file():
        raise FileNotFoundError(f"Missing supplied track: {source.name}")
    shutil.copyfile(source, destination)
    digest = hashlib.sha256(source.read_bytes()).hexdigest()
    assert hashlib.sha256(destination.read_bytes()).hexdigest() == digest
    metadata_fields = {key: entry[key] for key in ["title", "artist", "genres", "moods", "types", "vocalStatus", "description", "sourceUrl", "sourceTitle", "metadataSource"] if key in entry}
    metadata_fields.update(originalFilename=entry["originalFilename"], sourceFilename=source.name,
                           provenance=f"Supplied in music/; bundled distribution requested by project owner on {entry['authorizedOn']}")
    if cached and cached.get("sha256") == digest:
        return {**cached, **metadata_fields, "file": destination.name}
    metadata = probe(destination)
    pcm = decode(destination)
    duration = len(pcm)/RATE
    rms = rms_bins(pcm)
    waveform = normalize(rms)
    onset = onset_envelope(pcm)
    bpm, offset, beats, confidence = estimate_grid(onset, duration)
    level = float(np.sqrt(np.mean(pcm.astype(np.float64)**2)))
    rhythmic_activity = float(np.mean(onset > .2))
    energy = float(np.clip(.15 + .45*np.clip((bpm-60)/120,0,1) + .25*np.clip(level/.25,0,1) + .15*np.clip(rhythmic_activity/.4,0,1), .15,.95))
    boundaries = [0, 60, 120, 180, 240]
    labels = ["Opening", "Build", "Middle", "Closing"]
    sections = []
    for i, label in enumerate(labels):
        begin, end = boundaries[i], boundaries[i+1]
        sections.append(dict(time=round(duration*i/4,6), label=label,
                             energy=round(float(np.mean(waveform[begin:end])),6)))
    result = dict(
        id=name, title=" ".join(word.capitalize() for word in name.split("-")),
        artist=entry["artist"], file=destination.name,
        duration=round(duration,6), musicalDuration=round(duration,6),
        bpm=bpm, firstBeatOffset=offset, beats=beats, sections=sections,
        moods=moods, energy=round(energy,4),
        license="Owner-cleared", licenseUrl="music/LICENSE.md",
        waveform=[round(float(value),6) for value in waveform], confidence=confidence,
        analysisMethod="Local spectral-onset constant-tempo estimate; grid and sections are editable heuristics",
        sha256=digest, fileSize=source.stat().st_size,
        containerDuration=float(metadata["format"]["duration"]),
    )
    return {**result, **metadata_fields}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    previous = {t["id"]: t for t in json.loads((OUT / "catalog.json").read_text())} if (OUT / "catalog.json").exists() else {}
    ids = [e["id"] for e in LIBRARY]
    titles = [e["title"].casefold() for e in LIBRARY]
    if len(ids) != len(set(ids)) or len(titles) != len(set(titles)):
        raise ValueError("Track IDs and display titles must be distinct")
    for entry in LIBRARY:
        for key in ["sourceFile", "originalFilename"]:
            if Path(entry[key]).name != entry[key]: raise ValueError("Source names must be plain file names")
    catalog=[]
    for entry in LIBRARY:
        name=entry["id"]
        track=analyze(entry, previous.get(name))
        catalog.append(track)
        print(f'{name}: {track["duration"]:.3f}s; estimated {track["bpm"]:.2f} BPM; confidence {track["confidence"]:.2f}; {track["fileSize"]:,} bytes')
    (OUT/"catalog.json").write_text(json.dumps(catalog,indent=2)+"\n")


if __name__=="__main__":
    main()
