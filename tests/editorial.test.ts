import { describe, it, expect } from 'vitest';
import { newProject, ProjectSchema, totalDuration, undo, type Asset, type Proposal, type QualityWindow, type Track } from '../src/domain';
import { localStory, makeTimeline, proposalsFromShots, recommendTracks, validateTimeline } from '../src/timeline';
import { outputScale, qualityDecision, usableWindows } from '../src/quality';
import { applyProjectSettings, retimeExistingEdit, selectSoundtrack } from '../src/project';
import { applyEdit } from '../src/openai';
import { imagePlacement, suggestFraming } from '../src/framing';

const asset = (id: string, kind: Asset['kind'] = 'video'): Asset => ({ id, name: id, kind, width: 3840, height: 2160,
  size: 100, lastModified: 0, captureDate: null, dateSource: 'file', duration: kind === 'video' ? 20 : 0,
  firstTimestamp: 0, hasAudio: false, included: true, mustUse: false, status: 'ready', thumbnail: '' });
const window = (id: string, start: number, end: number, unstable = false): QualityWindow => ({ id, start, end,
  clarity: .8, exposure: 1, stability: unstable ? .1 : .9, confidence: .9, motion: unstable ? 'unstable' : 'steady',
  score: unstable ? .4 : .9, reasons: [], validPairs: 15, totalPairs: 15 });
const proposal = (assetId: string, changes: Partial<Proposal> = {}): Proposal => ({ assetId, start: 5, end: 10,
  duration: 4, caption: '', reason: 'Purposeful moment', role: 'action', scale: 'medium', ...changes });
const track = (id = 'fit'): Track => ({ id, title: id, artist: 'test', file: '', duration: 100, bpm: 120, firstBeatOffset: .2,
  beats: [], sections: [], moods: ['adventurous'], energy: .8, license: 'CC0', licenseUrl: '' });
function protectedDraft() {
  const p = newProject(), a = asset('v'), b = asset('p', 'photo');
  a.technical = { version: 1, inspectedFrames: 48, windows: [window('bad', 0, 4, true), window('good', 4, 10), window('bad2', 10, 20, true)] };
  b.lastModified = 1; p.assets = [a, b]; p.settings.duration = 10;
  p.shots = makeTimeline(p, [proposal('v', { candidateId: 'good', usableIn: 4, usableOut: 10, eventIn: 6, eventOut: 9 }),
    proposal('p', { start: 0, end: 0, role: 'payoff', duration: 6 })], track()).shots;
  return p;
}
describe('usable moments and protected action', () => {
  it('screens known jerky ranges but keeps unknown motion eligible and honors must-use', () => {
    const p = protectedDraft(), a = p.assets[0];
    expect(usableWindows(a, p.settings).map(w => [w.start, w.end])).toEqual([[4, 10]]);
    const unknown = { ...a.technical!.windows[0], motion: 'unknown' as const, confidence: 0, stability: null };
    expect(qualityDecision(a, unknown, p.settings).usable).toBe(true);
    expect(qualityDecision({ ...a, mustUse: true }, a.technical!.windows[0], p.settings).usable).toBe(true);
    expect(qualityDecision(a, a.technical!.windows[0], { ...p.settings, qualityPreference: 'inclusive' }).usable).toBe(true);
  });
  it('never extends a trim beyond the good range to fill a long target', () => {
    const p = protectedDraft(); p.settings.duration = 60; p.shots = [];
    const result = makeTimeline(p, [proposal('v', { candidateId: 'good', usableIn: 4, usableOut: 10 })], track());
    expect(result.shots[0].sourceIn).toBe(4); expect(result.shots[0].sourceOut).toBe(10);
    expect(totalDuration(result.shots)).toBe(6); expect(result.notices.join(' ')).toContain('shorter');
  });
  it('preserves action endpoints and source bounds through new music, fps, save/reopen and settings', () => {
    const p = protectedDraft();
    const reopened = ProjectSchema.parse(JSON.parse(JSON.stringify(p)));
    const updated = applyProjectSettings(reopened, { ...p.settings, fps: 24, aspect: 'portrait', resolution: 720, captions: true }, track('new'), true).project;
    expect(updated.shots.map(s => s.id)).toEqual(p.shots.map(s => s.id));
    const shot = retimeExistingEdit(updated, { ...track('new'), bpm: 85 }).shots[0];
    expect(shot.sourceIn).toBeGreaterThanOrEqual(4); expect(shot.sourceOut).toBeLessThanOrEqual(10);
    expect(shot.sourceIn).toBeLessThanOrEqual(6); expect(shot.sourceOut).toBeGreaterThanOrEqual(9);
    expect(proposalsFromShots([shot])[0]).toMatchObject({ eventIn: 6, eventOut: 9, usableIn: 4, usableOut: 10 });
    expect(undo(updated).settings).toEqual(p.settings);
  });
  it('rejects manual/chat trims which cut an action or leave the safe window', () => {
    const p = protectedDraft();
    expect(validateTimeline([{ ...p.shots[0], sourceIn: 7 }], p.assets).join(' ')).toContain('protected');
    expect(() => applyEdit(p, p.revision, { message: 'trim', story: null, operations: [{ type: 'trim', target: p.shots[0].id,
      start: 0, end: 8, text: null, value: null }] }, [])).toThrow('usable');
  });
  it('rejects overlapping protected moments rather than truncating either event', () => {
    const p = protectedDraft(); p.shots = [];
    expect(() => makeTimeline(p, [proposal('v', { start: 4, end: 9, eventIn: 5, eventOut: 9 }),
      proposal('v', { start: 6, end: 10, eventIn: 8, eventOut: 10 })])).toThrow('overlap');
  });
  it('does not add newly marked must-use footage when applying settings to an existing edit', () => {
    const p = protectedDraft(), newAsset = { ...asset('new', 'photo'), mustUse: true, lastModified: 2 }; p.assets.push(newAsset);
    const result = applyProjectSettings(p, { ...p.settings, resolution: 2160, maxPerSource: 1 }, track(), true).project;
    expect(result.shots.map(s => s.assetId)).toEqual(['v', 'p']); expect(result.musicChosenByUser).toBe(false);
  });
  it('preserves locked trims exactly when the output frame rate changes', () => {
    const p = protectedDraft(); p.shots[0] = { ...p.shots[0], duration: 3.3333, sourceIn: 6, sourceOut: 9.3333, locked: true };
    p.shots[1].timelineStart = 3.3333;
    const next = applyProjectSettings(p, { ...p.settings, fps: 24 }, track(), true).project.shots[0];
    expect([next.duration, next.sourceIn, next.sourceOut]).toEqual([3.3333, 6, 9.3333]);
  });
  it('keeps other uses of a video when one of its moments is locked', () => {
    const p = newProject(); p.assets = [asset('v')]; p.settings.duration = 10;
    p.shots = makeTimeline(p, [proposal('v', { start: 1, end: 5 }), proposal('v', { start: 12, end: 18 })]).shots;
    p.shots[0].locked = true;
    const result = retimeExistingEdit(p, track()).shots;
    expect(result.map(s => s.id)).toEqual(p.shots.map(s => s.id));
    expect(result[0].sourceIn).toBe(p.shots[0].sourceIn);
  });
  it('keeps the original sequence in creative order when a later shot is locked', () => {
    const p = protectedDraft(); p.settings.chronological = false; p.shots[1].locked = true;
    expect(retimeExistingEdit(p, track()).shots.map(s => s.id)).toEqual(p.shots.map(s => s.id));
  });
  it('prefers a stronger equivalent take and avoids padding automatic photos to the target', () => {
    const p = newProject(); p.settings.duration = 60;
    p.assets = [asset('a', 'photo'), asset('b', 'photo')];
    const story = localStory(p); p.shots = makeTimeline(p, story.shots).shots;
    expect(story.shots[0].role).toBe('establish'); expect(story.shots[1].role).toBe('payoff');
    expect(totalDuration(p.shots)).toBeLessThan(20);
  });
});
describe('composition-aware framing', () => {
  const ship = () => { const a = asset('ship', 'photo'); a.analysis = { key: '', model: '', summary: 'A ship on open water', tags: [], mood: 'calm', quality: .9,
    highlights: [], framing: { mode: 'subject', x: .68, y: .43, width: .12, height: .15, confidence: .95, consistency: 'consistent', reason: 'Ship surrounded by open water.' } }; return a; };
  it('centers a localized ship in a portrait crop and preserves a wide landscape', () => {
    const a = ship(), settings = { ...newProject().settings, aspect: 'portrait' as const };
    const crop = suggestFraming(a, settings);
    expect(crop.fit).toBe('cover'); expect(crop.focalX).toBeCloseTo(.74);
    a.analysis!.framing!.mode = 'preserve'; a.analysis!.framing!.reason = 'The full horizon is the subject.';
    expect(suggestFraming(a, settings)).toMatchObject({ fit: 'blur', framingMode: 'auto' });
  });
  it('falls back for missing/uncertain evidence, moving subjects, groups, and boxes that do not fit', () => {
    const a = ship(), settings = { ...newProject().settings, aspect: 'portrait' as const };
    expect(suggestFraming({ ...a, analysis: undefined }, settings).fit).toBe('blur');
    a.analysis!.framing!.width = .5; expect(suggestFraming(a, settings).fit).toBe('blur');
    a.analysis!.framing!.width = .12; a.kind = 'video'; a.analysis!.framing!.consistency = 'unknown';
    expect(suggestFraming(a, settings).fit).toBe('blur');
  });
  it('keeps the subject inside the rendered crop and avoids empty edges', () => {
    const a = ship(), settings = { ...newProject().settings, aspect: 'portrait' as const };
    const crop = suggestFraming(a, settings), placement = imagePlacement(1080, 1920, a.width, a.height, crop, 1.045);
    const box = a.analysis!.framing!;
    expect(placement.x + placement.width * box.x).toBeGreaterThan(0);
    expect(placement.x + placement.width * (box.x + box.width)).toBeLessThan(1080);
    expect(placement.x).toBeLessThanOrEqual(0); expect(placement.x + placement.width).toBeGreaterThanOrEqual(1080);
  });
  it('preserves edge-to-edge scenic composition even when source and output shapes match', () => {
    const a = ship(); a.analysis!.framing!.mode = 'preserve';
    expect(suggestFraming(a, newProject().settings).fit).toBe('blur');
  });
  it('measures enlargement after crop, and preserves a manual override on format changes', () => {
    const a = ship(), settings = { ...newProject().settings, aspect: 'portrait' as const, resolution: 2160 };
    expect(outputScale(a, settings, 'cover')).toBeGreaterThan(outputScale(a, settings, 'blur') * 3);
    const p = protectedDraft(); p.shots[1] = { ...p.shots[1], fit: 'contain', framingMode: 'manual' };
    expect(applyProjectSettings(p, { ...p.settings, aspect: 'portrait' }, track()).project.shots[1].fit).toBe('contain');
  });
});
describe('music choice', () => {
  it('ranks available tracks by mood, style and sufficient duration', () => {
    const calm = { ...track('calm'), moods: ['calm'], energy: .2, bpm: 85 };
    expect(recommendTracks([track('adventure'), calm], 'calm', { style: 'reflective', duration: 60 })[0].id).toBe('calm');
    expect(recommendTracks([calm, track('adventure')], 'adventurous', { style: 'energetic' })[0].id).toBe('adventure');
    expect(recommendTracks([{ ...calm, id: 'short', duration: 10 }, calm], 'calm', { duration: 60 })[0].id).toBe('calm');
  });
  it('uses a valid story recommendation but preserves explicit manual music or original sound', () => {
    const p = protectedDraft(), story = { ...localStory(p), soundtrack: { trackId: 'suggested', reason: 'A calmer closing.' } };
    const tracks = [track('suggested'), track('manual')];
    expect(selectSoundtrack(p, story, tracks)).toMatchObject({ musicId: 'suggested', musicReason: 'A calmer closing.' });
    p.musicChosenByUser = true; p.musicId = 'manual';
    expect(selectSoundtrack(p, story, tracks).musicId).toBe('manual');
    p.musicId = null; expect(selectSoundtrack(p, story, tracks).musicId).toBeNull();
    p.musicChosenByUser = false; story.soundtrack.trackId = 'unavailable';
    expect(tracks.some(t => t.id === selectSoundtrack(p, story, tracks).musicId)).toBe(true);
  });
});
