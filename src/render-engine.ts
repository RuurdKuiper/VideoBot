import { AudioSampleSource, BufferTarget, CanvasSink, CanvasSource, Mp4OutputFormat, Output, Quality,
  StreamTarget, canEncodeAudio, canEncodeVideo } from 'mediabunny';
import { dimensions, totalDuration, type Asset, type Project, type Settings, type Shot, type Track } from './domain';
import { inputFor, checkAbort, loadPhoto } from './media';
import { createAudioMixer, type PCM } from './audio';
import { paintFrame } from './composition';


export async function renderVideo(project: Project, files: Map<string, File>, track: Track | undefined,
  onProgress: (fraction: number, label: string) => void, signal: AbortSignal,
  destination?: FileSystemFileHandle, music: PCM | null = null, photoLoader = loadPhoto): Promise<Blob> {
  if (!project.shots.length) throw new Error('Create a draft before exporting.');
  const { width, height } = dimensions(project.settings), fps = project.settings.fps;
  if (!await canEncodeVideo('avc', { width, height })) throw new Error('H.264 export is unavailable at this resolution. Try 720p or a current desktop Chrome/Edge.');
  if (!await canEncodeAudio('aac', { sampleRate: 48000, numberOfChannels: 2 })) {
    const { registerAacEncoder } = await import('@mediabunny/aac-encoder'); registerAacEncoder();
  }
  const total = totalDuration(project.shots), frames = Math.round(total * fps);
  const bitRate = Math.round(Math.max(1_000_000, width * height * fps * 0.13));
  if (!destination && bitRate / 8 * total > 600 * 1024 * 1024)
    throw new Error('This export is large. Enable direct-to-file export or lower the resolution/duration.');
  for (const shot of project.shots) if (!files.has(shot.assetId)) throw new Error('Relink all selected media before exporting.');
  onProgress(0, 'Preparing music and encoders');
  checkAbort(signal);
  const canvas = typeof document === 'undefined' ? new OffscreenCanvas(width, height) : document.createElement('canvas'); canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false })! as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
  const writable = destination ? await destination.createWritable() : null;
  const buffer = writable ? null : new BufferTarget();
  const target = writable ? new StreamTarget(new WritableStream({
    async write(chunk) { await writable.write({ type: 'write', position: chunk.position, data: chunk.data }); },
  }), { chunked: true, chunkSize: 2 * 1024 * 1024 }) : buffer!;
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: writable ? false : 'in-memory' }), target });
  const video = new CanvasSource(canvas, { codec: 'avc', quality: new Quality({ bitrate: bitRate }), keyFrameInterval: 2 });
  const audio = new AudioSampleSource({ codec: 'aac', quality: new Quality({ bitrate: 160000 }) });
  output.addVideoTrack(video, { frameRate: fps }); output.addAudioTrack(audio);
  let input: ReturnType<typeof inputFor> | null = null;
  let iterator: AsyncGenerator<any, void, unknown> | null = null;
  let photo: ImageBitmap | null = null, currentShot = '', audioTime = 0;
  const mixer = createAudioMixer(project, files, music, track, signal);
  const settle = <T,>(promise: Promise<T>) => promise.then(value => ({ value, error: null }), error => ({ value: null, error }));
  let nextAudio: ReturnType<typeof settle<import('mediabunny').AudioSample>> | null = settle(mixer.mix(0, Math.min(1, frames / fps)));
  let nextFrame: ReturnType<typeof settle<IteratorResult<any>>> | null = null;
  try {
    await output.start();
    for (let frame = 0; frame < frames; frame++) {
      checkAbort(signal);
      const time = frame / fps;
      const shot = project.shots.find(s => time + 1e-7 >= s.timelineStart && time < s.timelineStart + s.duration - 1e-7) ?? project.shots.at(-1)!;
      const asset = project.assets.find(a => a.id === shot.assetId)!;
      if (shot.id !== currentShot) {
        if (iterator) { await nextFrame; nextFrame = null; await iterator.return(); iterator = null; }
        input?.dispose(); input = null; photo?.close(); photo = null; currentShot = shot.id;
        const file = files.get(asset.id)!;
        if (asset.kind === 'photo') photo = await photoLoader(file);
        else {
          input = inputFor(file);
          const source = await input.getPrimaryVideoTrack();
          if (!source || !await source.canDecode()) throw new Error('A selected video cannot be decoded on this device.');
          const sink = new CanvasSink(source, { width: Math.min(asset.width, Math.max(width, height)), poolSize: 2 });
          const first = time - shot.timelineStart;
          const times = Array.from({ length: Math.ceil((shot.duration - first) * fps) + 1 }, (_, i) =>
            asset.firstTimestamp + shot.sourceIn + first + i / fps);
          iterator = sink.canvasesAtTimestamps(times);
          nextFrame = settle(iterator.next());
        }
      }
      if (photo) paintFrame(ctx, photo, photo.width, photo.height, shot, asset, time, project.settings, total);
      else {
        const decoded = await nextFrame!;
        if (decoded.error) throw decoded.error;
        const next = decoded.value!;
        if (!next.value) throw new Error('The source video ended before its selected trim.');
        const image = next.value.canvas;
        paintFrame(ctx, image, image.width, image.height, shot, asset, time, project.settings, total);
        // The painted frame is now copied; decode one frame ahead while encoding this one.
        nextFrame = settle(iterator!.next());
      }
      await video.add(time, 1 / fps);
      if ((frame + 1) % fps === 0 || frame === frames - 1) {
        const audioEnd = (frame + 1) / fps;
        const mixed = await nextAudio!; nextAudio = null;
        if (mixed.error) throw mixed.error;
        const sample = mixed.value!;
        try { await audio.add(sample); } finally { sample.close(); }
        audioTime = audioEnd;
        if (frame < frames - 1) nextAudio = settle(mixer.mix(audioTime, Math.min(1, frames / fps - audioTime)));
        onProgress((frame + 1) / frames * 0.97, 'Rendering ' + Math.round((frame + 1) / frames * 100) + '%');
        await new Promise(r => setTimeout(r, 0));
      }
    }
    video.close(); audio.close(); onProgress(0.98, 'Finishing MP4');
    await output.finalize();
    if (writable) { await writable.close(); onProgress(1, 'Saved to your device'); return destination!.getFile(); }
    onProgress(1, 'Your film is ready');
    return new Blob([buffer!.buffer!], { type: 'video/mp4' });
  } catch (error) {
    await output.cancel().catch(() => {});
    await writable?.abort().catch(() => {}); throw error;
  } finally {
    await nextFrame;
    if (iterator) await iterator.return().catch(() => {});
    const pendingAudio = await nextAudio; pendingAudio?.value?.close();
    await mixer.close();
    input?.dispose(); photo?.close(); canvas.width = canvas.height = 1;
  }
}
