import { describe, expect, it } from 'vitest';
import { newProject, totalDuration, undo, type Asset, type Proposal } from '../src/domain';
import { alternativeCandidates, replaceShot } from '../src/alternatives';
import { makeTimeline, validateTimeline } from '../src/timeline';

const asset = (id: string, day: number, kind: Asset['kind'] = 'photo', duration = 0): Asset => ({
  id, name: id, kind, duration, width: 1920, height: 1080, size: 100, lastModified: Date.UTC(2026, 0, day),
  captureDate: new Date(Date.UTC(2026, 0, day)).toISOString(), dateSource: 'capture', firstTimestamp: 0,
  thumbnail: '', hasAudio: false, status: 'ready', included: true, mustUse: false,
});
const proposal = (assetId: string, start = 0, end = 0): Proposal => ({ assetId, start, end, duration: 3, caption: '', reason: 'Trip coverage.' });
function draft() {
  const p = newProject(); p.settings.duration = 9;
  p.assets = [asset('early', 1), asset('current', 3), asset('late', 5), asset('alternative', 2), asset('outside', 6)];
  const shots = [proposal('early'), proposal('current'), proposal('late')];
  p.story = { title: 'Trip', summary: 'A few memories', mood: 'calm', chapters: [{ title: 'The trip', summary: '', assetIds: ['early', 'current', 'late'] }], shots };
  p.shots = makeTimeline(p, shots).shots; return p;
}
describe('automatic shot alternatives', () => {
  it('replaces only the chosen shot and keeps duration, IDs, neighbors, locks and soundtrack', () => {
    const p = draft(); p.shots[0].locked = true; p.shots[2].locked = true;
    p.musicChosenByUser = true; p.musicReason = 'My track';
    const target = p.shots[1], candidates = alternativeCandidates(p, target.id);
    expect(candidates.map(c => c.assetId)).toEqual(['alternative']);
    const next = replaceShot(p, target.id, candidates[0].id, 'A clearer view of the same scene.', 'A different view');
    expect(next.shots[1]).toMatchObject({ id: target.id, assetId: 'alternative', duration: target.duration,
      timelineStart: target.timelineStart, caption: 'A different view' });
    expect(next.shots[0]).toEqual(p.shots[0]); expect(next.shots[2]).toEqual(p.shots[2]);
    expect(totalDuration(next.shots)).toBe(totalDuration(p.shots));
    expect([next.musicId, next.musicReason, next.musicChosenByUser]).toEqual([p.musicId, p.musicReason, true]);
    expect(validateTimeline(next.shots, next.assets)).toEqual([]);
    expect(p.shots[1].assetId).toBe('current');
  });
  it('updates the storyboard and chapter references and can undo the whole replacement', () => {
    const p = draft(), id = p.shots[1].id;
    const next = replaceShot(p, id, alternativeCandidates(p, id)[0].id, 'Same story purpose.');
    expect(next.story!.shots.map(s => s.assetId)).toEqual(['early', 'alternative', 'late']);
    expect(next.story!.chapters[0].assetIds).toEqual(['early', 'alternative', 'late']);
    expect(undo(next).shots).toEqual(p.shots); expect(undo(next).story).toEqual(p.story);
  });
  it('tries fresh alternatives rather than immediately cycling back to a rejected moment', () => {
    const p = draft(); p.assets.push(asset('another', 4));
    const id = p.shots[1].id;
    const first = replaceShot(p, id, alternativeCandidates(p, id)[0].id, 'First alternative');
    expect(alternativeCandidates(first, id).some(c => c.assetId === 'current')).toBe(false);
    const second = replaceShot(first, id, alternativeCandidates(first, id)[0].id, 'Second alternative');
    expect(alternativeCandidates(second, id)).toEqual([]);
  });
  it('does not select excluded, unsupported, unlinked, used or severely low-resolution media', () => {
    const p = draft();
    p.assets.push({ ...asset('excluded', 3), included: false }, { ...asset('unsupported', 3), status: 'unsupported' },
      { ...asset('tiny', 3), width: 80, height: 45 }, asset('short-video', 3, 'video', 1));
    expect(alternativeCandidates(p, p.shots[1].id).map(c => c.assetId)).toEqual(['alternative']);
    expect(alternativeCandidates(p, p.shots[1].id, new Set(['early', 'current', 'late']))).toEqual([]);
  });
  it('does not replace locked shots or remove a sole must-use asset', () => {
    const p = draft(), id = p.shots[1].id;
    p.shots[1].locked = true; expect(() => alternativeCandidates(p, id)).toThrow('Unlock');
    p.shots[1].locked = false; p.assets[1].mustUse = true;
    expect(alternativeCandidates(p, id)).toEqual([]);
  });
  it('finds genuinely different video moments between neighboring trims without overlaps', () => {
    const p = newProject(); p.settings.duration = 9; p.assets = [asset('video', 3, 'video', 20)];
    p.shots = makeTimeline(p, [proposal('video', 1, 4), proposal('video', 7, 10), proposal('video', 14, 17)]).shots;
    p.shots = p.shots.map((s, i) => ({ ...s, sourceIn: [1, 7, 14][i], sourceOut: [4, 10, 17][i], duration: 3,
      timelineStart: i * 3, usableIn: 0, usableOut: 20, eventIn: i === 1 ? 8 : null, eventOut: i === 1 ? 9 : null }));
    const current = p.shots[1], candidates = alternativeCandidates(p, current.id);
    expect(candidates).toHaveLength(2);
    for (const c of candidates) {
      expect(c.sourceIn).toBeGreaterThanOrEqual(4); expect(c.sourceOut).toBeLessThanOrEqual(14);
      expect(c.sourceOut <= 7 || c.sourceIn >= 10).toBe(true);
    }
    const next = replaceShot(p, current.id, candidates[0].id, 'Another moment from this source.');
    expect(next.shots[1].eventIn).toBeNull(); expect(next.shots[1].eventOut).toBeNull();
    expect(validateTimeline(next.shots, next.assets)).toEqual([]);
  });
  it('rejects stale or unavailable choices without changing the project', () => {
    const p = draft(), before = structuredClone(p), id = p.shots[1].id;
    const candidate = alternativeCandidates(p, id)[0]; p.assets.find(a => a.id === candidate.assetId)!.included = false;
    expect(() => replaceShot(p, id, candidate.id, 'Chosen earlier')).toThrow('no longer fits');
    expect(p.shots).toEqual(before.shots); expect(p.story).toEqual(before.story);
  });
});
