import { describe, it, expect } from 'vitest';
import { defaults, newProject, totalDuration, type Asset, type Project, type Track } from '../src/domain';
import { localStory, makeTimeline, musicBeats, validateTimeline } from '../src/timeline';
import { applyEdit, type EditResponse } from '../src/openai';
import { audioFeatures } from '../src/features';
import { musicMarkers } from '../src/rhythm';

function asset(id: string, kind: Asset['kind'] = 'photo', duration = 0, day = 1): Asset {
  return { id, name: id + '.jpg', kind, duration, firstTimestamp: 0, width: 1920, height: 1080, size: 100,
    lastModified: Date.UTC(2026, 0, day), captureDate: new Date(Date.UTC(2026, 0, day)).toISOString(),
    dateSource: 'capture', included: true, mustUse: false, status: 'ready', thumbnail: '', hasAudio: kind === 'video' };
}
const track: Track = { id: 'music', title: 'Test', artist: 'Test', file: '', duration: 30, bpm: 120,
  firstBeatOffset: 0.2, beats: Array.from({ length: 60 }, (_, i) => 0.2 + i * 0.5), sections: [],
  moods: ['uplifting'], energy: 0.5, license: 'CC0', licenseUrl: '' };
function project(assets: Asset[], duration = 10): Project {
  return { ...newProject(), settings: { ...defaults, duration }, assets };
}
const proposal = (id: string, start = 0, end = 0, duration = 5) => ({ assetId: id, start, end, duration, caption: '', reason: '' });
describe('timeline scheduling', () => {
  it('places cuts on the music clock independently of source offsets', () => {
    const p = project([asset('video', 'video', 60), asset('photo', 'photo', 0, 2)]);
    const { shots } = makeTimeline(p, [proposal('video', 45, 50), proposal('photo')], track);
    expect(totalDuration(shots)).toBe(10);
    expect(shots[0].sourceIn).toBeGreaterThan(40);
    expect(Math.min(...musicMarkers(track, 10).map(m => Math.abs(m.time - shots[1].timelineStart)))).toBeLessThan(1 / 30);
    expect(validateTimeline(shots, p.assets)).toEqual([]);
  });
  it('honors source capacity and uses photos to fill remaining duration', () => {
    const p = project([asset('v', 'video', 1.2), asset('p', 'photo', 0, 2)], 60);
    const { shots } = makeTimeline(p, [proposal('v', 0, 1.2), proposal('p')]);
    expect(totalDuration(shots)).toBe(60);
    expect(shots[0].sourceOut).toBeLessThanOrEqual(1.2);
    expect(shots[1].duration).toBeGreaterThan(58);
  });
  it('reports insufficient footage rather than trimming beyond its source', () => {
    const p = project([asset('v', 'video', 2)], 60);
    const result = makeTimeline(p, [proposal('v', 0, 2)]);
    expect(totalDuration(result.shots)).toBe(2);
    expect(result.notices.join(' ')).toContain('shorter');
  });
  it('partitions reused source footage without overlapping selected windows', () => {
    const p = project([asset('v', 'video', 30)], 20);
    const result = makeTimeline(p, [proposal('v', 0, 5), proposal('v', 12, 15), proposal('v', 22, 28)]);
    expect(result.shots).toHaveLength(3);
    expect(result.shots[1].sourceIn).toBeGreaterThanOrEqual(result.shots[0].sourceOut);
    expect(result.shots[2].sourceIn).toBeGreaterThanOrEqual(result.shots[1].sourceOut);
    expect(totalDuration(result.shots)).toBe(20);
  });
  it('enforces capture chronology despite unsorted model proposals', () => {
    const p = project([asset('later', 'photo', 0, 3), asset('early', 'photo', 0, 1)]);
    expect(makeTimeline(p, [proposal('later'), proposal('early')]).shots.map(s => s.assetId)).toEqual(['early', 'later']);
  });
  it('preserves a locked source window and duration while retiming neighbors', () => {
    const p = project([asset('a', 'video', 30), asset('b', 'photo', 0, 2)], 20);
    p.shots = makeTimeline(p, [proposal('a', 5, 9), proposal('b')]).shots;
    p.shots[0].locked = true;
    const old = p.shots[0];
    p.settings.duration = 30;
    const next = makeTimeline(p, [proposal('a'), proposal('b')]).shots[0];
    expect([next.sourceIn, next.sourceOut, next.duration, next.id]).toEqual([old.sourceIn, old.sourceOut, old.duration, old.id]);
  });
  it('keeps must-use assets even when the local draft subsamples a large collection', () => {
    const assets = Array.from({ length: 30 }, (_, i) => asset('a' + i, 'photo', 0, i + 1));
    assets[13].mustUse = true;
    const p = project(assets, 10);
    expect(localStory(p).shots.some(s => s.assetId === 'a13')).toBe(true);
  });
  it('detects invalid source trims and chronology in imported projects', () => {
    const p = project([asset('a', 'video', 3)]);
    const shots = makeTimeline(p, [proposal('a', 0, 3)]).shots;
    shots[0].sourceOut = 5;
    expect(validateTimeline(shots, p.assets).join(' ')).toContain('source');
  });
  it('places repeated music beats using the selected soundtrack offset', () => {
    const beats = musicBeats(track, 65, 0.1);
    expect(beats[0]).toBeCloseTo(0.1);
    expect(beats.some(t => Math.abs(t - 30.1) < 0.001)).toBe(true);
  });
});
describe('editor operations', () => {
  const edit = (type: any, target: string | null, changes = {}): EditResponse => ({
    message: 'Updated', story: null, operations: [{ type, target, text: null, value: null, start: null, end: null, ...changes }],
  });
  const draft = () => {
    const p = project([asset('a', 'video', 20), asset('b', 'photo', 0, 2)]);
    p.shots = makeTimeline(p, [proposal('a', 0, 5), proposal('b')]).shots; return p;
  };
  it('rejects stale revisions', () => {
    const p = draft();
    expect(() => applyEdit(p, 99, edit('caption', p.shots[0].id, { text: 'Hello' }), [])).toThrow('changed');
  });
  it('does not change locked shots', () => {
    const p = draft(); p.shots[0].locked = true;
    expect(() => applyEdit(p, p.revision, edit('caption', p.shots[0].id, { text: 'Hello' }), [])).toThrow('locked');
  });
  it('changes captions without rebuilding source trims and retains undo state', () => {
    const p = draft(), old = p.shots[0];
    const next = applyEdit(p, p.revision, edit('caption', old.id, { text: 'Our first stop' }), []);
    expect(next.shots[0].caption).toBe('Our first stop');
    expect(next.shots[0].sourceIn).toBe(old.sourceIn);
    expect(next.history).toHaveLength(1);
    expect(p.shots[0].caption).toBe('');
  });
  it('rejects out-of-range trims', () => {
    const p = draft();
    expect(() => applyEdit(p, p.revision, edit('trim', p.shots[0].id, { start: 0, end: 100 }), [])).toThrow('outside');
  });
  it('does not create an edit version for an explanatory chat response', () => {
    const p = draft();
    expect(applyEdit(p, p.revision, { message: 'Here is how the story works.', operations: [], story: null }, [])).toBe(p);
  });
  it('preserves shot identities and individual styling when retiming music', () => {
    const p = draft(); p.shots[0].fit = 'cover'; p.shots[0].framingMode = 'manual'; p.shots[0].volume = 0.8;
    const next = makeTimeline(p, p.shots.map(s => proposal(s.assetId, s.sourceIn, s.sourceOut, s.duration)), track).shots;
    expect(next[0].id).toBe(p.shots[0].id); expect(next[0].fit).toBe('cover'); expect(next[0].volume).toBe(0.8);
  });
});
describe('local music analysis', () => {
  it('finds tempo and offset on a deterministic impulse track', () => {
    const rate = 1000, pcm = new Float32Array(rate * 12);
    for (let t = 0.2; t < 12; t += 0.5) for (let j = 0; j < 8; j++) pcm[Math.round(t * rate) + j] = 0.8;
    const result = audioFeatures(pcm, rate);
    expect(result.bpm).toBe(120);
    expect(result.firstBeatOffset).toBeCloseTo(0.2, 1);
    expect(result.waveform).toHaveLength(240);
  });
});
