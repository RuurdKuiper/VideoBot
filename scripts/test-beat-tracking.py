"""Controlled-audio checks for offline annotations; no user media or network."""
import json
from pathlib import Path
import unittest
import numpy as np
import importlib.util
spec = importlib.util.spec_from_file_location('prepare_music', Path(__file__).with_name('prepare-music.py'))
prepare = importlib.util.module_from_spec(spec)
spec.loader.exec_module(prepare)

class BeatTrackingTests(unittest.TestCase):
    def clicks(self, changing=False, swing=False, quiet_intro=False):
        rate, duration = prepare.RATE, 36
        pcm = np.zeros(duration * rate)
        rng = np.random.default_rng(7)
        beat_times, subdivisions, time, i = [], [], .5, 0
        while time < duration - .5:
            bpm = 90 + 50 * time / duration if changing else 120
            gap = 60 / bpm
            beat_times.append(time)
            events = [(time, 1 if i % 4 == 0 else .8, 100)]
            half = time + gap * (.58 if swing else .5)
            subdivisions.append(half); events.append((half, .2, 2200))
            for onset, amplitude, frequency in events:
                start = round(onset * rate); length = min(int(.07 * rate), len(pcm) - start)
                if length <= 0: continue
                clock = np.arange(length) / rate
                burst = (np.sin(2 * np.pi * frequency * clock) + rng.normal(0, .18, length)) * np.exp(-clock * 80)
                pcm[start:start + length] += burst * amplitude * (.08 if quiet_intro and onset < 10 else 1)
            time += gap; i += 1
        result = prepare.track_rhythm(prepare.onset_envelope(pcm), duration, 'a' * 64)
        return result, np.array(beat_times), np.array(subdivisions)

    def accuracy(self, changing=False, swing=False):
        result, expected, halves = self.clicks(changing, swing)
        actual = np.array(result['beats'])
        distances = np.min(np.abs(expected[:, None] - actual), axis=1)
        precision = float(np.mean(np.min(np.abs(actual[:, None] - expected), axis=1) < .07))
        recall = float(np.mean(distances < .07))
        metric = dict(precision=precision, recall=recall, medianErrorSeconds=float(np.median(distances)),
                      beats=len(actual), expectedBeats=len(expected))
        print(('changing' if changing else 'swing' if swing else 'steady') + ': ' + json.dumps(metric))
        self.assertGreater(precision, .9); self.assertGreater(recall, .9)
        self.assertLess(np.median(distances), .04)
        self.assertEqual(len(actual), len(result['rhythm']['beatStrengths']))
        self.assertTrue(all(0 <= t < 36 for t in actual))
        if changing:
            # A single regular grid cannot fit this controlled accelerating pulse.
            self.assertGreater(np.std(np.diff(actual)), .04)
        if swing:
            supported = [s['time'] for s in result['rhythm']['subdivisions'] if s['evidence'] == 'onset']
            self.assertGreater(len(supported), len(halves) * .65)
        return metric

    def test_steady_clicks(self): self.accuracy()
    def test_changing_tempo(self): self.accuracy(changing=True)
    def test_offbeat_support(self): self.accuracy(swing=True)
    def test_quieter_intro_retains_its_observed_pulse(self):
        result, expected, _ = self.clicks(quiet_intro=True)
        self.assertLess(result['beats'][0], 1)
        self.assertGreater(sum(t < 10 for t in result['beats']), 16)

    def test_silence_has_no_fabricated_beats(self):
        result = prepare.track_rhythm(prepare.onset_envelope(np.zeros(16000 * 5)), 5, 'b' * 64)
        self.assertEqual(result['beats'], [])
        self.assertEqual(result['rhythm']['mode'], 'unmetered')

if __name__ == '__main__': unittest.main()
