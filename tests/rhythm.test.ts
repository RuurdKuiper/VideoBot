import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { TrackSchema, ProjectSchema, newProject, type Track } from '../src/domain';
import { musicMarkers, chooseCutFrame } from '../src/rhythm';
import { setBeatGrid } from '../src/audio';
import { mergeTracks } from '../src/music';
const catalog = JSON.parse(readFileSync('public/music/catalog.json', 'utf8'));
const tracks: Track[] = catalog.map((t: unknown) => TrackSchema.parse(t));
const fixture = (): Track => ({ ...tracks[0], duration: 3, musicalDuration: 3, bpm: 120, firstBeatOffset: .2,
  beats: [.2, .71, 1.24, 1.79, 2.36], rhythm: { version: 'test', mode: 'tracked', method: 'Controlled nonuniform pulse', confidence: .8,
    beatStrengths: [1, .4, .7, .3, .8], tempo: [{ time: 0, bpm: 120 }, { time: 2, bpm: 105 }],
    subdivisions: [{ time: .455, strength: 0, evidence: 'interpolated' }, { time: .97, strength: .6, evidence: 'onset' }] } });
describe('stored rhythm annotations', () => {
  it('ships bounded, ordered, hash-coupled individual beats for all 19 songs', () => {
    expect(tracks).toHaveLength(19);
    for (const [i, t] of tracks.entries()) {
      expect(t.rhythm?.mode).toBe('tracked'); expect(t.rhythm?.sourceHash).toBe(catalog[i].sha256);
      expect(t.rhythm?.version).toBe('librosa-dynamic-v2');
      expect(t.rhythm?.beatStrengths).toHaveLength(t.beats.length);
      for (let b = 0; b < t.beats.length; b++) {
        expect(t.beats[b]).toBeGreaterThanOrEqual(0); expect(t.beats[b]).toBeLessThan(t.duration);
        if (b) expect(t.beats[b]).toBeGreaterThan(t.beats[b - 1]);
      }
      for (const s of t.rhythm!.subdivisions) {
        expect(s.time).toBeGreaterThan(t.beats[0]); expect(s.time).toBeLessThan(t.beats.at(-1)!);
      }
      expect(new Set(t.beats.slice(1).map((b, j) => (b - t.beats[j]).toFixed(3))).size).toBeGreaterThan(1);
    }
  });
  it('uses nonuniform stored times and preserves evidence through soundtrack offset and loops', () => {
    const t = fixture(), markers = musicMarkers(t, 5, .5);
    expect(markers.find(m => m.kind === 'beat')?.time).toBeCloseTo(.21);
    expect(markers.find(m => m.evidence === 'onset')?.time).toBeCloseTo(.47);
    expect(markers.some(m => m.kind === 'beat' && Math.abs(m.time - 2.7) < 1e-8)).toBe(true);
    expect(markers.find(m => Math.abs(m.time - 2.955) < 1e-8)).toMatchObject({ kind: 'subdivision', evidence: 'interpolated' });
    expect(markers.every(m => m.time > 0 && m.time <= 5)).toBe(true);
  });
  it('prefers a nearby beat or accent but accepts half-beats instead of forcing a large shift', () => {
    const options = { fps: 100, tolerance: 45, min: 0, max: 300 };
    const markers = musicMarkers(fixture(), 3);
    expect(chooseCutFrame(markers, 70, options)).toBe(71);
    expect(chooseCutFrame(markers, 46, options)).toBe(46);
    // A stronger nearby beat can outweigh a tiny distance advantage.
    expect(chooseCutFrame([{ time: 1, kind: 'beat', strength: 1, evidence: 'tracked' },
      { time: 1.03, kind: 'beat', strength: .1, evidence: 'tracked' }], 102, options)).toBe(100);
  });
  it('finds a feasible subdivision when a nearby beat violates a protected bound', () => {
    expect(chooseCutFrame(musicMarkers(fixture(), 3), 65, { fps: 100, tolerance: 30, min: 40, max: 60 })).toBe(46);
    expect(chooseCutFrame(musicMarkers(fixture(), 3), 65, { fps: 100, tolerance: 5, min: 40, max: 60 })).toBeUndefined();
  });
  it('keeps old projects usable and marks tempo corrections as manual without stale tracked annotations', () => {
    const tracked = fixture(), { rhythm: _r, ...legacy } = tracked;
    expect(musicMarkers(legacy, 3).some(m => m.evidence === 'interpolated')).toBe(true);
    const manual = setBeatGrid(tracked, 100, .3);
    expect(manual.rhythm?.mode).toBe('manual'); expect(manual.rhythm?.tempo).toEqual([]);
    expect(musicMarkers(manual, 3).filter(m => m.kind === 'beat').map(m => m.time)).toEqual(manual.beats);
    expect(mergeTracks([tracked], [legacy])[0].rhythm).toBeUndefined();
    const p = newProject(); p.customTracks = [tracked];
    expect(ProjectSchema.parse(JSON.parse(JSON.stringify(p))).customTracks[0].rhythm).toEqual(tracked.rhythm);
  });
  it('does not fabricate regular cut targets when analysis finds no reliable pulse', () => {
    const t = fixture(); t.beats = []; t.rhythm = { ...t.rhythm!, mode: 'unmetered', beatStrengths: [], subdivisions: [] };
    expect(musicMarkers(t, 10)).toEqual([]);
  });
});
