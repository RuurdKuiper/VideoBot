import { describe, expect, it } from 'vitest';
import { captureSnapshot, newProject, ProjectSchema, revise, undo, type Asset, type Project } from '../src/domain';
import { removeAsset } from '../src/project';
import { localStory, makeTimeline, validateTimeline } from '../src/timeline';
import { planningContext } from '../src/openai';

function asset(id: string, kind: Asset['kind'] = 'photo'): Asset {
  return { id, name: id + (kind === 'photo' ? '.jpg' : '.mp4'), size: 100, lastModified: 1, kind,
    width: 640, height: 360, duration: kind === 'video' ? 20 : 0, firstTimestamp: 0, captureDate: null,
    dateSource: 'file', included: true, mustUse: false, status: 'ready', thumbnail: '', hasAudio: kind === 'video' };
}
function draft(): Project {
  const base = newProject();
  const project = { ...base, settings: { ...base.settings, qualityPreference: 'inclusive' as const }, assets: [asset('a'), asset('b', 'video'), asset('c')] };
  project.story = localStory(project);
  project.shots = makeTimeline(project, project.story.shots).shots;
  return project;
}
describe('media removal', () => {
  it('removes the asset and its timeline uses, reflows, and clears a dependent story', () => {
    const project = draft();
    const next = removeAsset(project, 'b');
    expect(next.assets.map(a => a.id)).toEqual(['a', 'c']);
    expect(next.shots.some(s => s.assetId === 'b')).toBe(false);
    expect(next.story).toBeNull();
    expect(validateTimeline(next.shots, next.assets)).toEqual([]);
    expect(project.assets).toHaveLength(3);
  });
  it('supports explicit deletion of locked media and restores it through Undo', () => {
    const project = draft(); project.shots.find(s => s.assetId === 'b')!.locked = true;
    const next = removeAsset(project, 'b');
    const restored = undo(next);
    expect(restored.assets).toEqual(project.assets);
    expect(restored.shots).toEqual(project.shots);
    expect(restored.story).toEqual(project.story);
    expect(restored.shots.find(s => s.assetId === 'b')!.locked).toBe(true);
  });
  it('does not erase the story for an unused asset and handles repeated deletion', () => {
    const project = draft(); project.assets.push(asset('unused'));
    const next = removeAsset(project, 'unused');
    expect(next.story).toBe(project.story);
    expect(removeAsset(next, 'unused')).toBe(next);
  });
  it('retains cumulative AI usage when Undo restores removed media', () => {
    const project = draft();
    project.usage = [{ id: 'request', at: new Date().toISOString(), purpose: 'Analysis', model: 'test', input: 100, output: 20, cost: 0.01 }];
    expect(undo(removeAsset(project, 'a')).usage).toEqual(project.usage);
  });
  it('can save/reopen removal history and then restore the media', () => {
    const original = draft();
    const reopened = ProjectSchema.parse(JSON.parse(JSON.stringify(removeAsset(original, 'b'))));
    const restored = undo(reopened);
    expect(restored.assets).toEqual(original.assets);
    expect(validateTimeline(restored.shots, restored.assets)).toEqual([]);
  });
  it('parses older projects whose snapshots have no media deltas', () => {
    const project = revise(draft(), { name: 'Edited' }, 'Change');
    const parsed = ProjectSchema.parse(JSON.parse(JSON.stringify(project)));
    expect(undo(parsed).assets).toEqual(project.assets);
  });
  it('undoes an import before restoring a deletion at the 500-item limit', () => {
    const project = { ...newProject(), assets: Array.from({ length: 500 }, (_, i) => asset('a' + i)) };
    const removed = removeAsset(project, 'a0');
    const imported = { ...removed, assets: [...removed.assets, asset('new')],
      history: [...removed.history, captureSnapshot(removed, 'Import media', { addedAssetIds: ['new'] })] };
    const beforeImport = undo(imported);
    expect(beforeImport.assets).toHaveLength(499);
    const restored = undo(beforeImport);
    expect(restored.assets).toEqual(project.assets);
    expect(() => ProjectSchema.parse(restored)).not.toThrow();
  });
});
describe('planning quality evidence', () => {
  it('supplies source/output dimensions and cached visual quality without claiming motion evidence', () => {
    const project = draft(), media = project.assets[0];
    media.analysis = { summary: 'A scenic view', tags: [], mood: 'calm', quality: 0.2, highlights: [], key: 'cached', model: 'test' };
    const context = planningContext(project);
    expect(context.output).toMatchObject({ width: 1920, height: 1080 });
    expect(context.media[0]).toMatchObject({ visualQuality: 0.2, sourceWidth: 640, sourceHeight: 360, cameraStability: 'unassessed' });
    expect(context.media[1].visualQuality).toBeNull();
    expect(context.media[0].qualityEvidence).toContain('not a motion');
  });
});
