import { AudioSample, AudioSampleSink } from 'mediabunny';
import { inputFor, checkAbort } from './media';
import { features } from './worker';
import type { audioFeatures } from './features';
import { musicFile } from './storage';
import type { Asset, Project, Track } from './domain';
import { totalDuration } from './domain';
import { BoundedCache } from './performance';
export type PCM = { sampleRate: number; channels: Float32Array[] };
const musicCache = new BoundedCache<Blob, AudioBuffer>(128 * 1024 * 1024, 2);
const trackCache = new BoundedCache<string, Blob>(96 * 1024 * 1024, 3);
export function clearAudioCaches() { musicCache.clear(); trackCache.clear(); };

export async function decodeAudio(file: Blob): Promise<AudioBuffer> {
  const cached = musicCache.get(file); if (cached) return cached;
  const context = new AudioContext();
  try {
    const buffer = await context.decodeAudioData(await file.arrayBuffer());
    musicCache.set(file, buffer, buffer.length * buffer.numberOfChannels * 4); return buffer;
  }
  finally { await context.close(); }
}
export async function trackBlob(track: Track): Promise<Blob> {
  if (track.uploaded) {
    const cached = trackCache.get('upload:' + track.id); if (cached) return cached;
    const file = await musicFile(track.id);
    if (!file) throw new Error('Please upload this music file again.');
    trackCache.set('upload:' + track.id, file, file.size); return file;
  }
  const cached = trackCache.get(track.file); if (cached) return cached;
  const response = await fetch(import.meta.env.BASE_URL + 'music/' + track.file);
  if (!response.ok) throw new Error('Could not load the music track.');
  const blob = await response.blob(); trackCache.set(track.file, blob, blob.size); return blob;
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
// One sequential reader per active shot. Keep the boundary sample for the next chunk.
// PCM samples also work inside a worker, where Web Audio's AudioBuffer is unavailable.
export function createAudioMixer(project: Project, files: Map<string, File>, music: PCM | null, track: Track | undefined, signal?: AbortSignal) {
  type Reader = { input: ReturnType<typeof inputFor>; iterator: AsyncGenerator<AudioSample, void, unknown>; sample?: AudioSample; channels?: Float32Array[] };
  const readers = new Map<string, Reader>(), unavailable = new Set<string>();
  const end = totalDuration(project.shots);
  const disposeReader = async (id: string) => {
    const reader = readers.get(id); if (!reader) return;
    readers.delete(id); reader.sample?.close();
    await reader.iterator.return().catch(() => {}); reader.input.dispose();
  };
  return {
    async mix(start: number, duration: number): Promise<AudioSample> {
      checkAbort(signal);
      const rate = 48000, length = Math.max(1, Math.round(duration * rate));
      const planes = [new Float32Array(length), new Float32Array(length)];
      const ducks: { start: number; end: number }[] = [];
      for (const shot of project.shots) {
        if (shot.timelineStart + shot.duration <= start) { await disposeReader(shot.id); continue; }
        if (shot.volume <= 0 || shot.timelineStart >= start + duration || unavailable.has(shot.id)) continue;
        const asset = project.assets.find(a => a.id === shot.assetId), file = asset && files.get(asset.id);
        if (!asset?.hasAudio || !file) continue;
        let reader = readers.get(shot.id);
        if (!reader) {
          const input = inputFor(file);
          try {
            const audio = await input.getPrimaryAudioTrack();
            if (!audio || !await audio.canDecode()) { unavailable.add(shot.id); input.dispose(); continue; }
            reader = { input, iterator: new AudioSampleSink(audio).samples(asset.firstTimestamp + shot.sourceIn, asset.firstTimestamp + shot.sourceOut) };
            readers.set(shot.id, reader);
          } catch (error) { input.dispose(); throw error; }
        }
        ducks.push({ start: shot.timelineStart, end: shot.timelineStart + shot.duration });
        const begin = Math.max(start, shot.timelineStart), finish = Math.min(start + duration, shot.timelineStart + shot.duration);
        while (true) {
          checkAbort(signal);
          if (!reader.sample) {
            const next = await reader.iterator.next();
            if (next.done) break;
            reader.sample = next.value;
            reader.channels = Array.from({ length: Math.min(2, next.value.numberOfChannels) }, (_, ch) => {
              const data = new Float32Array(next.value.numberOfFrames);
              next.value.copyTo(data, { planeIndex: ch, format: 'f32-planar' }); return data;
            });
          }
          const sample = reader.sample;
          const timelineTime = shot.timelineStart + sample.timestamp - asset.firstTimestamp - shot.sourceIn;
          if (timelineTime >= finish) break;
          const from = Math.max(0, Math.ceil((timelineTime - start) * rate), Math.round((begin - start) * rate));
          const to = Math.min(length, Math.ceil((timelineTime + sample.duration - start) * rate), Math.ceil((finish - start) * rate));
          for (let ch = 0; ch < 2; ch++) {
            const data = reader.channels![Math.min(ch, reader.channels!.length - 1)];
            for (let i = from; i < to; i++) {
              const source = Math.floor((start + i / rate - timelineTime) * sample.sampleRate);
              if (source >= 0 && source < data.length) planes[ch][i] += data[source] * shot.volume;
            }
          }
          if (timelineTime + sample.duration > finish + 1e-7) break;
          sample.close(); reader.sample = undefined; reader.channels = undefined;
        }
      }
      for (let ch = 0; ch < 2; ch++) {
        const out = planes[ch], data = music?.channels[Math.min(ch, music.channels.length - 1)];
        const cycle = music ? Math.min(music.channels[0].length / music.sampleRate, track?.musicalDuration || Infinity) : 0;
        for (let i = 0; i < length; i++) {
          const t = start + i / rate, duck = ducks.some(d => t >= d.start && t < d.end) ? .58 : 1;
          if (data && music && cycle > 0) {
            const position = ((t + project.musicOffset) % cycle) * music.sampleRate, index = Math.floor(position), alpha = position - index;
            out[i] += ((data[index] ?? 0) * (1 - alpha) + (data[(index + 1) % data.length] ?? 0) * alpha) * project.settings.musicVolume * duck;
          }
          const fade = Math.min(1, t / .03, project.settings.fade > 0 ? Math.max(0, end - t) / Math.min(project.settings.fade, end / 2) : 1);
          out[i] = Math.max(-.98, Math.min(.98, out[i] * fade));
        }
      }
      const data = new Float32Array(length * 2); data.set(planes[0]); data.set(planes[1], length);
      return new AudioSample({ data, format: 'f32-planar', numberOfChannels: 2, sampleRate: rate, timestamp: start });
    },
    async close() { await Promise.all([...readers.keys()].map(disposeReader)); },
  };
}
export function setBeatGrid(track: Track, bpm: number, offset: number): Track {
  return { ...track, bpm, firstBeatOffset: offset,
    beats: Array.from({ length: Math.ceil(track.duration * bpm / 60) }, (_, i) => offset + i * 60 / bpm).filter(t => t < track.duration),
    rhythm: { version: 'manual-v1', mode: 'manual', method: 'User-adjusted constant tempo and first beat', confidence: 1, beatStrengths: [], subdivisions: [], tempo: [] },
    confidence: 1 };
}
