"""Offline, reproducible beat annotations. No network or model downloads.

librosa dynamic-programming beat tracking with a time-varying tempo prior.
Strengths and confidence are signal heuristics, not calibrated probabilities.
Accents are onset strengths, not downbeat or time-signature detection.
"""
import numpy as np
import librosa
from scipy.signal import find_peaks
from scipy.stats import lognorm

VERSION = 'librosa-dynamic-v2'


def track_rhythm(onset, duration, source_hash='', rate=16000, hop=160, window=1024):
    onset = np.asarray(onset, dtype=float)
    clock = np.arange(len(onset)) * hop / rate + window / (2 * rate)
    empty = dict(version=VERSION, mode='unmetered', sourceHash=source_hash,
                 method='librosa 0.11 dynamic-programming beats with local tempo; spectral-onset strengths; half-beat subdivisions',
                 confidence=0, beatStrengths=[], subdivisions=[], tempo=[])
    if len(onset) < 100 or np.max(onset, initial=0) < 1e-8:
        return dict(bpm=100, firstBeatOffset=0, beats=[], confidence=0, rhythm=empty)
    seed = float(librosa.feature.tempo(onset_envelope=onset, sr=rate, hop_length=hop,
                                       start_bpm=110, max_tempo=220, ac_size=8)[0])
    tempo = librosa.feature.tempo(onset_envelope=onset, sr=rate, hop_length=hop,
                                  aggregate=None, prior=lognorm(s=.35, scale=seed), max_tempo=220, ac_size=8)
    tempo = np.clip(tempo, 40, 220)
    _, frames = librosa.beat.beat_track(onset_envelope=onset, sr=rate, hop_length=hop,
                                        bpm=tempo, tightness=60, trim=False, units='frames')
    # librosa's global weak-beat trim can remove a long, quieter introduction.
    # Keep that pulse, trimming only unsupported leading/trailing positions.
    supported = np.flatnonzero(onset[frames] >= .04)
    frames = frames[supported[0]:supported[-1] + 1] if len(supported) else np.array([], dtype=int)
    times = clock[frames]; valid = (times >= 0) & (times < duration)
    times, frames = times[valid], frames[valid]
    if len(times) < 2:
        return dict(bpm=round(seed, 2), firstBeatOffset=0, beats=[], confidence=0, rhythm=empty)
    strengths = np.clip(onset[frames], 0, 1)
    intervals = np.diff(times)
    continuity = float(np.mean(np.abs(np.diff(intervals)) / np.maximum(intervals[:-1], .01) < .2)) if len(intervals) > 1 else 0
    confidence = float(np.clip(.65 * np.mean(strengths > .12) + .2 * continuity, 0, .9))
    # A midpoint is derived timing. Only label it onset-supported when a distinct
    # nearby spectral peak exists; this can accommodate offbeat timing/swing.
    peaks, _ = find_peaks(onset, distance=max(1, int(.08 * rate / hop)), prominence=.08, height=.18)
    peak_times = clock[peaks]
    subdivisions = []
    for a, b in zip(times[:-1], times[1:]):
        gap = b - a
        if not .25 <= gap <= 1.5:
            continue  # Do not fill long gaps or uncertain missing-beat intervals.
        midpoint = (a + b) / 2
        nearby = np.flatnonzero(np.abs(peak_times - midpoint) <= min(.06, gap * .12))
        selected = int(nearby[np.argmax(onset[peaks[nearby]])]) if len(nearby) else None
        time = float(peak_times[selected]) if selected is not None else float(midpoint)
        strength = float(onset[peaks[selected]]) if selected is not None else 0
        subdivisions.append(dict(time=round(time, 6), strength=round(strength, 4),
                                 evidence='onset' if selected is not None else 'interpolated'))
    annotations = dict(empty, mode='tracked', confidence=round(confidence, 3),
                       beatStrengths=[round(float(s), 4) for s in strengths], subdivisions=subdivisions,
                       tempo=[dict(time=round(float(clock[i]), 3), bpm=round(float(tempo[i]), 2))
                              for i in range(0, len(tempo), max(1, int(2 * rate / hop))) if clock[i] < duration])
    return dict(bpm=round(float(60 / np.median(intervals)), 2), firstBeatOffset=round(float(times[0]), 6),
                beats=[round(float(t), 6) for t in times], confidence=round(confidence, 3), rhythm=annotations)
