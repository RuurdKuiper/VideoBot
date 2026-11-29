import { describe, it, expect, vi } from 'vitest';
import { newProject, type Asset, type Story, type Project } from '../src/domain';
import { recoverStory } from '../src/story';
import { applyEdit, planStory, type OpenAIClient, type EditResponse } from '../src/openai';
import { makeTimeline } from '../src/timeline';
const asset = (id: string): Asset => ({ id, name: id + '.jpg', kind: 'photo', width: 1920, height: 1080, size: 100,
  lastModified: id === 'a' ? 1 : 2, captureDate: null, dateSource: 'file', duration: 0, firstTimestamp: 0,
  hasAudio: false, included: true, mustUse: false, status: 'ready', thumbnail: '' });
const shot = (assetId: string) => ({ assetId, start: 0, end: 0, duration: 4, caption: '', reason: 'A memory' });
const story = (): Story => ({ title: 'Our trip', summary: 'A memorable trip.', mood: 'calm', soundtrack: { trackId: null, reason: '' },
  chapters: [{ title: 'One', summary: 'First moments', assetIds: ['a', 'missing'] },
    { title: 'Gone', summary: 'An unavailable moment', assetIds: ['missing'] }], shots: [shot('a'), shot('missing'), shot('b')] });
function project(): Project {
  const p = newProject(); p.assets = [asset('a'), asset('b')]; p.settings.duration = 8;
  p.story = { ...story(), chapters: [], shots: [shot('a'), shot('b')] };
  p.shots = makeTimeline(p, p.story.shots).shots; return p;
}
describe('story reference recovery', () => {
  it('drops only unavailable references and their shots, counting repeated references once', () => {
    const original = story(), recovered = recoverStory(original, [asset('a'), asset('b')]);
    expect(recovered.story.shots.map(s => s.assetId)).toEqual(['a', 'b']);
    expect(recovered.story.chapters).toEqual([{ title: 'One', summary: 'First moments', assetIds: ['a'] }]);
    expect(recovered.notices.join(' ')).toContain('Skipped 1 unavailable media item and 1 proposed shot');
    expect(original.shots).toHaveLength(3); expect(original.chapters[0].assetIds).toContain('missing');
  });
  it('recovers chapter-only errors and rebuilds an empty chapter list from surviving shots', () => {
    const s = story(); s.shots = [shot('a')]; s.chapters = [{ title: 'Wrong', summary: '', assetIds: ['missing'] }];
    expect(recoverStory(s, [asset('a')]).story.chapters).toEqual([{ title: s.title, summary: '', assetIds: ['a'] }]);
  });
  it('ignores excluded and unsupported media while retaining a valid story without mutation', () => {
    const s = story(); s.shots.push(shot('excluded'), shot('unsupported'));
    const recovered = recoverStory(s, [asset('a'), asset('b'), { ...asset('excluded'), included: false }, { ...asset('unsupported'), status: 'unsupported' }]);
    expect(recovered.story.shots.map(s => s.assetId)).toEqual(['a', 'b']);
    expect(recovered.notices.join(' ')).toContain('Skipped 3 unavailable media items');
    expect(recoverStory(recovered.story, [asset('a'), asset('b')])).toEqual({ story: recovered.story, notices: [] });
  });
  it('accepts a repaired model response without issuing a second request', async () => {
    const p = project(), notices: string[] = [], request = vi.fn(async () => story());
    const result = await planStory({ request } as unknown as OpenAIClient, p, undefined, [], n => notices.push(n));
    expect(request).toHaveBeenCalledTimes(1); expect(result.shots).toHaveLength(2); expect(notices).toHaveLength(1);
  });
  it('uses the repaired story in chat rewrites and preserves locked shots', () => {
    const p = project(); p.shots[0].locked = true; p.shots[0].caption = 'Keep this';
    const locked = structuredClone(p.shots[0]), notices: string[] = [];
    const next = applyEdit(p, p.revision, { message: 'Updated', operations: [], story: story() as EditResponse['story'] }, [], n => notices.push(n));
    expect(next.story!.shots.map(s => s.assetId)).toEqual(['a', 'b']);
    expect(next.shots.find(s => s.id === locked.id)).toEqual(locked); expect(notices).toHaveLength(1);
    expect(p.story!.shots).toHaveLength(2);
  });
  it('keeps the existing project and emits no success notice when every proposed shot is invalid', async () => {
    const p = project(), before = structuredClone(p), s = { ...story(), shots: [shot('missing')] }, notice = vi.fn();
    expect(() => applyEdit(p, p.revision, { message: 'Updated', operations: [], story: s as EditResponse['story'] }, [], notice)).toThrow('no usable shots');
    expect(p).toEqual(before); expect(notice).not.toHaveBeenCalled();
    await expect(planStory({ request: async () => s } as unknown as OpenAIClient, p)).rejects.toThrow('existing story and edit');
  });
  it('does not relax stale-revision checks or invalid source bounds while repairing references', () => {
    const p = project(), edit = { message: '', operations: [], story: story() as EditResponse['story'] };
    expect(() => applyEdit(p, p.revision + 1, edit, [])).toThrow('changed');
    const video = { ...asset('b'), kind: 'video' as const, duration: 10 }; p.assets[1] = video;
    edit.story!.shots[2] = { ...edit.story!.shots[2], start: 4, end: 8, usableIn: 0, usableOut: 2, eventIn: 4, eventOut: 8 };
    expect(() => applyEdit(p, p.revision, edit, [])).toThrow('protected action');
  });
});
