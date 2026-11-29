import type { Track } from './domain';

// Existing projects may override only tempo/beat timing on a standard track.
// Keep newly added catalog details while retaining those intentional overrides.
export function mergeTracks(catalog: Track[], custom: Track[]): Track[] {
  const result = new Map(catalog.map(t => [t.id, t]));
  for (const track of custom) {
    const original = result.get(track.id);
    result.set(track.id, { ...original, ...track,
      genres: track.genres ?? original?.genres, types: track.types ?? original?.types,
      rhythm: track.rhythm,
      description: track.description ?? original?.description, vocalStatus: track.vocalStatus ?? original?.vocalStatus });
  }
  return [...result.values()];
}
export type MusicFilter = { query?: string; genre?: string; mood?: string; type?: string };
export function matchesMusic(track: Track, filter: MusicFilter): boolean {
  const haystack = [track.title, track.artist, track.description, ...(track.genres ?? []), ...track.moods, ...(track.types ?? [])].join(' ').toLowerCase();
  return (!filter.genre || track.genres?.includes(filter.genre) === true)
    && (!filter.mood || track.moods.includes(filter.mood))
    && (!filter.type || track.types?.includes(filter.type) === true)
    && (!filter.query || filter.query.toLowerCase().trim().split(/\s+/).every(word => haystack.includes(word)));
}
export const musicTagOptions = (tracks: Track[], field: 'genres' | 'moods' | 'types') =>
  [...new Set(tracks.flatMap(t => t[field] ?? []))].sort((a, b) => a.localeCompare(b));

export function musicBriefScore(track: Track, brief = ''): number {
  const text = brief.toLowerCase();
  const term = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let score = 0;
  for (const genre of track.genres ?? []) {
    if (new RegExp('(?:^|\\W)(?:no|without|avoid)\\s+' + term(genre) + '(?:$|\\W)', 'i').test(text)) score -= 2;
    else if (new RegExp('(?:^|\\W)' + term(genre) + '(?:$|\\W)', 'i').test(text)) score += .7;
  }
  const avoidVocals = /\b(?:no|without|avoid)\s+(?:vocals?|singing|lyrics)\b|\binstrumental\s+only\b/.test(text);
  if (avoidVocals) {
    const vocals = track.vocalStatus === 'singing' || track.vocalStatus === 'vocal textures'
      || track.types?.some(t => ['singing', 'vocal chops', 'choir'].includes(t));
    score += vocals ? -4 : track.vocalStatus === 'instrumental' || track.types?.includes('instrumental') ? 2 : -1;
  }
  const christmas = [...track.moods, ...(track.genres ?? [])].some(t => t === 'christmas');
  if (christmas) score += /\b(?:christmas|xmas|festive|santa|noel|kerst|navidad|weihnacht)\b/.test(text) ? 3 : -3;
  return score;
}
