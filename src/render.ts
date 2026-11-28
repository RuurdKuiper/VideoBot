import { AudioBufferSource, BufferTarget, CanvasSink, CanvasSource, Mp4OutputFormat, Output, Quality,
  StreamTarget, canEncodeAudio, canEncodeVideo } from 'mediabunny';
import { dimensions, totalDuration, type Asset, type Project, type Settings, type Shot, type Track } from './domain';
import { inputFor, checkAbort, loadPhoto } from './media';
import { decodeAudio, mixAudioChunk, trackBlob } from './audio';

export function paintFrame(ctx: CanvasRenderingContext2D, image: CanvasImageSource, imageWidth: number, imageHeight: number,
  shot: Shot, asset: Asset, time: number, settings: Settings, total: number) {
  const { width, height } = ctx.canvas;
  ctx.save(); ctx.clearRect(0, 0, width, height); ctx.fillStyle = '#101719'; ctx.fillRect(0, 0, width, height);
  const local = Math.max(0, Math.min(1, (time - shot.timelineStart) / shot.duration));
  const cover = Math.max(width / imageWidth, height / imageHeight);
  const contain = Math.min(width / imageWidth, height / imageHeight);
  if (shot.fit === 'blur') {
    ctx.save(); ctx.filter = 'blur(' + Math.max(12, width / 45) + 'px)';
    const bw = imageWidth * cover * 1.15, bh = imageHeight * cover * 1.15;
    ctx.drawImage(image, (width - bw) / 2, (height - bh) / 2, bw, bh);
    ctx.restore(); ctx.fillStyle = '#0007'; ctx.fillRect(0, 0, width, height);
  }
  const zoom = asset.kind === 'photo' && shot.motion ? 1 + local * 0.045 : 1;
  const scale = (shot.fit === 'cover' ? cover : contain) * zoom;
  const dw = imageWidth * scale, dh = imageHeight * scale;
  ctx.drawImage(image, (width - dw) / 2, (height - dh) / 2, dw, dh);
  if (settings.captions && shot.caption) {
    const fontSize = Math.max(16, Math.round(Math.min(width, height) * 0.035));
    ctx.font = '500 ' + fontSize + 'px system-ui, sans-serif'; ctx.textAlign = 'center';
    const words = shot.caption.split(/\s+/), lines: string[] = []; let line = '';
    for (const word of words) {
      if (ctx.measureText(line + ' ' + word).width > width * 0.82 && line) { lines.push(line); line = word; }
      else line += (line ? ' ' : '') + word;
    }
    if (line) lines.push(line);
    const visible = lines.slice(0, 3), h = (visible.length * 1.4 + 1.4) * fontSize;
    const gradient = ctx.createLinearGradient(0, height - h * 1.5, 0, height);
    gradient.addColorStop(0, '#0000'); gradient.addColorStop(1, '#000b');
    ctx.fillStyle = gradient; ctx.fillRect(0, height - h * 1.5, width, h * 1.5);
    ctx.fillStyle = '#fff'; ctx.shadowColor = '#0008'; ctx.shadowBlur = fontSize / 3;
    visible.forEach((text, i) => ctx.fillText(text, width / 2, height - fontSize * (1.5 + (visible.length - i - 1) * 1.4)));
  }
  const fade = Math.min(settings.fade, total / 2);
  if (fade > 0 && time > total - fade) {
    ctx.shadowBlur = 0; ctx.fillStyle = 'rgba(0,0,0,' + Math.min(1, (time - total + fade) / fade) + ')';
    ctx.fillRect(0, 0, width, height);
  }
  ctx.restore();
}
export async function exportVideo(project: Project, files: Map<string, File>, track: Track | undefined,
  onProgress: (fraction: number, label: string) => void, signal: AbortSignal,
  destination?: FileSystemFileHandle): Promise<Blob> {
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
  const music = track ? await decodeAudio(await trackBlob(track)) : null;
  checkAbort(signal);
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false })!;
  const writable = destination ? await destination.createWritable() : null;
  const buffer = writable ? null : new BufferTarget();
  const target = writable ? new StreamTarget(new WritableStream({
    async write(chunk) { await writable.write({ type: 'write', position: chunk.position, data: chunk.data }); },
  }), { chunked: true, chunkSize: 2 * 1024 * 1024 }) : buffer!;
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: writable ? false : 'in-memory' }), target });
  const video = new CanvasSource(canvas, { codec: 'avc', quality: new Quality({ bitrate: bitRate }), keyFrameInterval: 2 });
  const audio = new AudioBufferSource({ codec: 'aac', quality: new Quality({ bitrate: 160000 }) });
  output.addVideoTrack(video, { frameRate: fps }); output.addAudioTrack(audio);
  let input: ReturnType<typeof inputFor> | null = null;
  let iterator: AsyncGenerator<any, void, unknown> | null = null;
  let photo: ImageBitmap | null = null, currentShot = '', audioTime = 0;
  try {
    await output.start();
    for (let frame = 0; frame < frames; frame++) {
      checkAbort(signal);
      const time = frame / fps;
      const shot = project.shots.find(s => time + 1e-7 >= s.timelineStart && time < s.timelineStart + s.duration - 1e-7) ?? project.shots.at(-1)!;
      const asset = project.assets.find(a => a.id === shot.assetId)!;
      if (shot.id !== currentShot) {
        if (iterator) { await iterator.return(); iterator = null; }
        input?.dispose(); input = null; photo?.close(); photo = null; currentShot = shot.id;
        const file = files.get(asset.id)!;
        if (asset.kind === 'photo') photo = await loadPhoto(file);
        else {
          input = inputFor(file);
          const source = await input.getPrimaryVideoTrack();
          if (!source || !await source.canDecode()) throw new Error('A selected video cannot be decoded on this device.');
          const sink = new CanvasSink(source, { width: Math.min(asset.width, Math.max(width, height)), poolSize: 2 });
          const first = time - shot.timelineStart;
          const times = Array.from({ length: Math.ceil((shot.duration - first) * fps) + 1 }, (_, i) =>
            asset.firstTimestamp + shot.sourceIn + first + i / fps);
          iterator = sink.canvasesAtTimestamps(times);
        }
      }
      if (photo) paintFrame(ctx, photo, photo.width, photo.height, shot, asset, time, project.settings, total);
      else {
        const next = await iterator!.next();
        if (!next.value) throw new Error('The source video ended before its selected trim.');
        const image = next.value.canvas;
        paintFrame(ctx, image, image.width, image.height, shot, asset, time, project.settings, total);
      }
      await video.add(time, 1 / fps);
      if ((frame + 1) % fps === 0 || frame === frames - 1) {
        const audioEnd = (frame + 1) / fps;
        await audio.add(await mixAudioChunk(project, files, music, track, audioTime, audioEnd - audioTime, signal));
        audioTime = audioEnd;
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
    if (iterator) await iterator.return().catch(() => {});
    input?.dispose(); photo?.close(); canvas.width = canvas.height = 1;
  }
}
