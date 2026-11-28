import { AudioBufferSink } from 'mediabunny';
import { inputFor, checkAbort } from './media';
import { features } from './worker';
import type { audioFeatures } from './features';
import { musicFile } from './storage';
import type { Asset, Project, Track } from './domain';
import { totalDuration } from './domain';

export async function decodeAudio(file: Blob): Promise<AudioBuffer> {
  const context = new AudioContext();
  try { return await context.decodeAudioData(await file.arrayBuffer()); }
  finally { await context.close(); }
}
export async function trackBlob(track: Track): Promise<Blob> {
  if (track.uploaded) {
    const file = await musicFile(track.id);
    if (!file) throw new Error('Please upload this music file again.');
    return file;
  }
  const response = await fetch(import.meta.env.BASE_URL + 'music/' + track.file);
  if (!response.ok) throw new Error('Could not load the music track.');
  return response.blob();
}
export async function inspectMusic(file: File, id: string): Promise<Track> {
  if (file.size > 80 * 1024 * 1024) throw new Error('Choose a music file smaller than 80 MB.');
  const buffer = await decodeAudio(file);
  if (buffer.duration > 1200) throw new Error('Choose a music track shorter than 20 minutes.');
  const pcm = buffer.getChannelData(0).slice();
  const stats = await features<ReturnType<typeof audioFeatures>>('audio', { pcm, rate: buffer.sampleRate }, [pcm.buffer]);
  await musicFile(id, file);
  return { id, title: file.name.replace(/\.[^.]+$/, ''), artist: 'Your music', file: file.name,
    duration: buffer.duration, ...stats, moods: [stats.energy > 0.5 ? 'adventurous' : 'calm'],
    license: 'User supplied', licenseUrl: '', uploaded: true };
}
export async function mixAudioChunk(project: Project, files: Map<string, File>, music: AudioBuffer | null,
  track: Track | undefined, start: number, duration: number, signal?: AbortSignal): Promise<AudioBuffer> {
  checkAbort(signal);
  const rate = 48000, length = Math.max(1, Math.round(duration * rate));
  const result = new AudioBuffer({ length, sampleRate: rate, numberOfChannels: 2 });
  const end = totalDuration(project.shots);
  const ducks: { start: number; end: number }[] = [];
  for (const shot of project.shots) {
    if (shot.volume <= 0 || shot.timelineStart >= start + duration || shot.timelineStart + shot.duration <= start) continue;
    const asset = project.assets.find(a => a.id === shot.assetId);
    const file = asset && files.get(asset.id);
    if (!asset?.hasAudio || !file) continue;
    const input = inputFor(file);
    try {
      const audio = await input.getPrimaryAudioTrack();
      if (!audio || !await audio.canDecode()) continue;
      ducks.push({ start: shot.timelineStart, end: shot.timelineStart + shot.duration });
      const begin = Math.max(start, shot.timelineStart), finish = Math.min(start + duration, shot.timelineStart + shot.duration);
      const sourceBegin = asset.firstTimestamp + shot.sourceIn + begin - shot.timelineStart;
      const sourceEnd = sourceBegin + finish - begin;
      for await (const frame of new AudioBufferSink(audio).buffers(sourceBegin, sourceEnd)) {
        checkAbort(signal);
        const b = frame.buffer;
        const timelineTime = shot.timelineStart + frame.timestamp - asset.firstTimestamp - shot.sourceIn;
        const from = Math.max(0, Math.ceil((timelineTime - start) * rate));
        const to = Math.min(length, Math.ceil((timelineTime + frame.duration - start) * rate), Math.ceil((finish - start) * rate));
        for (let ch = 0; ch < 2; ch++) {
          const data = b.getChannelData(Math.min(ch, b.numberOfChannels - 1)), out = result.getChannelData(ch);
          for (let i = Math.max(from, Math.round((begin - start) * rate)); i < to; i++) {
            const source = Math.floor((start + i / rate - timelineTime) * b.sampleRate);
            if (source >= 0 && source < data.length) out[i] += data[source] * shot.volume;
          }
        }
      }
    } finally { input.dispose(); }
  }
  for (let ch = 0; ch < 2; ch++) {
    const out = result.getChannelData(ch);
    const data = music?.getChannelData(Math.min(ch, music.numberOfChannels - 1));
    const cycle = music ? Math.min(music.duration, track?.musicalDuration || music.duration) : 0;
    for (let i = 0; i < length; i++) {
      const t = start + i / rate;
      const duck = ducks.some(d => t >= d.start && t < d.end) ? 0.58 : 1;
      if (data && music && cycle > 0) {
        const position = ((t + project.musicOffset) % cycle) * music.sampleRate;
        const index = Math.floor(position), alpha = position - index;
        const v = (data[index] ?? 0) * (1 - alpha) + (data[(index + 1) % data.length] ?? 0) * alpha;
        out[i] += v * project.settings.musicVolume * duck;
      }
      const fade = Math.min(1, t / 0.03, project.settings.fade > 0 ? Math.max(0, end - t) / Math.min(project.settings.fade, end / 2) : 1);
      out[i] = Math.max(-0.98, Math.min(0.98, out[i] * fade));
    }
  }
  return result;
}
export function setBeatGrid(track: Track, bpm: number, offset: number): Track {
  return { ...track, bpm, firstBeatOffset: offset,
    beats: Array.from({ length: Math.ceil(track.duration * bpm / 60) }, (_, i) => offset + i * 60 / bpm).filter(t => t < track.duration),
    confidence: 1 };
}
