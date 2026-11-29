import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { TrackSchema, newProject, type Track } from '../src/domain';
import { matchesMusic, mergeTracks, musicBriefScore, musicTagOptions } from '../src/music';
import { planningContext } from '../src/openai';
import { selectSoundtrack } from '../src/project';
import { localStory } from '../src/timeline';
const catalog = JSON.parse(readFileSync('public/music/catalog.json', 'utf8'));
const tracks: Track[] = catalog.map((t: unknown) => TrackSchema.parse(t));
const get = (id: string) => tracks.find(t => t.id === id)!;
describe('expanded music library', () => {
  it('ships distinct unchanged source recordings with reproducible identities and provenance', () => {
    const manifest = JSON.parse(readFileSync('scripts/music-library.json', 'utf8'));
    expect(catalog).toHaveLength(manifest.length);
    for (const field of ['id', 'title', 'file', 'sha256']) expect(new Set(catalog.map((t: any) => t[field])).size).toBe(catalog.length);
    for (const entry of manifest) {
      const track = catalog.find((t: any) => t.id === entry.id);
      expect(track.title).toBe(entry.title);
      expect(track.originalFilename).toBe(entry.originalFilename);
      expect(createHash('sha256').update(readFileSync('public/music/' + track.file)).digest('hex')).toBe(track.sha256);
      expect(track.waveform).toHaveLength(240);
      expect(track.beats.length).toBeGreaterThan(50);
    }
    expect(tracks.slice(0, 7).map(t => t.id)).toEqual(['travel-around', 'travel', 'holiday', 'upbeat-funk', 'acoustic', 'emotional', 'sunset']);
  });
  it('filters multiple labels together and searches titles, artists and tags', () => {
    expect(tracks.filter(t => matchesMusic(t, { genre: 'house', mood: 'travel', type: 'electronic' })).map(t => t.id)).toEqual(['tropical-wanderlust']);
    expect(tracks.filter(t => matchesMusic(t, { type: 'singing' })).map(t => t.id)).toEqual(['velvet-evening']);
    expect(matchesMusic(get('rock-the-road'), { query: 'Viacheslav rock' })).toBe(true);
    expect(matchesMusic(get('velvet-evening'), { genre: 'house' })).toBe(false);
    expect(musicTagOptions(tracks, 'genres').filter(t => t === 'cinematic')).toHaveLength(1);
  });
  it('enriches old project tempo overrides without losing their timing', () => {
    const { genres: _g, types: _t, description: _d, vocalStatus: _v, ...legacy } = get('tropical-wanderlust');
    const merged = mergeTracks(tracks, [TrackSchema.parse({ ...legacy, bpm: 123, firstBeatOffset: .125 })]);
    expect(merged).toHaveLength(tracks.length);
    expect(merged.find(t => t.id === legacy.id)).toMatchObject({ bpm: 123, firstBeatOffset: .125, genres: ['house', 'tropical house', 'pop'], types: ['electronic', 'vocal chops'] });
  });
  it('treats unknown vocals honestly and avoids Christmas for generic holiday films', () => {
    expect(musicBriefScore(get('christmas-sparkle'), 'Our summer holiday')).toBe(-3);
    expect(musicBriefScore(get('christmas-sparkle'), 'Christmas memories')).toBeGreaterThan(0);
    expect(musicBriefScore(get('velvet-evening'), 'instrumental only')).toBe(-4);
    expect(musicBriefScore(get('tropical-wanderlust'), 'no vocals')).toBe(-4);
    expect(musicBriefScore(get('summer-drift'), 'no vocals')).toBe(-1);
    expect(musicBriefScore(get('coastal-motion'), 'no vocals')).toBe(2);
  });
  it('shares details with planning while retaining an explicit soundtrack', () => {
    const project = newProject();
    const context = planningContext(project, tracks);
    expect(context.tracks.find(t => t.id === 'velvet-evening')).toMatchObject({ genres: ['r&b', 'soul', 'electronic'], types: ['electronic', 'singing'], vocalStatus: 'singing' });
    project.musicId = 'rock-the-road'; project.musicChosenByUser = true;
    const story = localStory(project); story.soundtrack = { trackId: 'christmas-sparkle', reason: 'Test' };
    expect(selectSoundtrack(project, story, tracks).musicId).toBe('rock-the-road');
  });
});
