import { useEffect, useRef, useState } from 'react';
import { Play, Pause, Volume2, VolumeX, Maximize } from 'lucide-react';
import { dimensions, formatTime, totalDuration, type Project, type Track } from './domain';
import { paintFrame } from './composition';
import { trackBlob } from './audio';
import { loadPhoto } from './media';
import { advancePreview, previewShotIndex } from './preview-clock';

export function Preview({ project, files, track, seek }: {
  project: Project; files: Map<string, File>; track?: Track; seek?: { time: number; serial: number };
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const state = useRef({ time: 0, playing: false, muted: false, seekSerial: 0 });
  const invalidate = useRef<() => void>(() => {});
  const [playing, setPlaying] = useState(false), [time, setTime] = useState(0), [muted, setMuted] = useState(false);
  const music = useRef<HTMLAudioElement | null>(null);
  const total = totalDuration(project.shots);
  useEffect(() => {
    let url = '', cancelled = false;
    const audio = new Audio(); music.current = audio; audio.loop = true; audio.preload = 'auto';
    audio.onloadedmetadata = () => invalidate.current();
    if (track) trackBlob(track).then(blob => {
      if (cancelled) return;
      url = URL.createObjectURL(blob); audio.src = url;
      invalidate.current();
    }).catch(() => {});
    return () => { cancelled = true; audio.pause(); audio.removeAttribute('src'); if (url) URL.revokeObjectURL(url); };
  }, [track?.id]);
  useEffect(() => {
    state.current.playing = playing;
    if (!playing) music.current?.pause();
    invalidate.current();
  }, [playing]);
  useEffect(() => { state.current.muted = muted; invalidate.current(); }, [muted]);
  useEffect(() => { if (seek) { state.current.time = seek.time; state.current.seekSerial++; setTime(seek.time); invalidate.current(); } }, [seek?.serial]);
  useEffect(() => {
    if (!canvas.current) return;
    const ctx = canvas.current.getContext('2d', { alpha: false })!;
    const size = dimensions({ ...project.settings, resolution: Math.min(720, project.settings.resolution) });
    canvas.current.width = size.width; canvas.current.height = size.height;
    let raf = 0, previous = performance.now(), lastUI = 0, lastAudioSeek = -Infinity, appliedSeek = -1, active = '', disposed = false, wasPlaying = false, pendingAudioPosition = true, audioPlayPending = false;
    type Prepared = { video?: HTMLVideoElement; image?: ImageBitmap | HTMLImageElement; url?: string; playPending?: boolean; targetTime?: number; pendingSeek?: boolean; lastSeek?: number; waiting?: boolean };
    const prepared = new Map<string, Prepared>();
    const schedule = () => { if (!disposed && !raf) raf = requestAnimationFrame(draw); };
    invalidate.current = schedule;
    const close = (source: Prepared) => {
      if (source.video) {
        const video = source.video;
        video.onloadedmetadata = video.onloadeddata = video.onseeked = video.onended = video.onwaiting = video.oncanplay = video.onplaying = null;
        video.pause(); video.removeAttribute('src'); video.load();
      }
      if (source.image instanceof ImageBitmap) source.image.close();
      if (source.url) URL.revokeObjectURL(source.url);
    };
    const position = (source: Prepared, now: number) => {
      const video = source.video!;
      if (!source.pendingSeek || video.readyState < 1 || video.seeking) return false;
      source.pendingSeek = false;
      if (Math.abs(video.currentTime - source.targetTime!) <= .025) return false;
      source.lastSeek = now; video.currentTime = source.targetTime!; return true;
    };
    const prepare = (shot: Project['shots'][number]) => {
      let source = prepared.get(shot.id);
      if (source) return source;
      source = {}; prepared.set(shot.id, source);
      const asset = project.assets.find(a => a.id === shot.assetId)!, file = files.get(asset.id);
      if (asset.kind === 'video' && file) {
        const video = document.createElement('video'); source.video = video;
        video.preload = 'auto'; video.playsInline = true; video.muted = true;
        source.targetTime = shot.sourceIn + asset.firstTimestamp; source.pendingSeek = true;
        source.url = URL.createObjectURL(file); video.src = source.url;
        const entry = source;
        const valid = () => !disposed && prepared.get(shot.id) === entry;
        video.onloadedmetadata = video.onseeked = () => { if (valid()) { position(entry, performance.now()); schedule(); } };
        video.onloadeddata = video.onended = () => { if (valid()) schedule(); };
        video.onwaiting = () => { if (valid()) { entry.waiting = true; schedule(); } };
        video.oncanplay = video.onplaying = () => { if (valid()) { entry.waiting = false; schedule(); } };
      } else if (file) {
        const entry = source;
        void loadPhoto(file).then(bitmap => {
          if (disposed || prepared.get(shot.id) !== entry) bitmap.close();
          else { entry.image = bitmap; schedule(); }
        }).catch(() => {
          if (disposed || prepared.get(shot.id) !== entry) return;
          const image = new Image(); entry.image = image; image.onload = schedule; image.src = asset.thumbnail;
        });
      } else {
        const image = new Image(); source.image = image; image.onload = schedule; image.src = asset.thumbnail;
      }
      return source;
    };
    const draw = (now: number) => {
      raf = 0;
      const s = state.current, delta = wasPlaying ? Math.min(.1, (now - previous) / 1000) : 0; previous = now; wasPlaying = s.playing;
      s.time = Math.max(0, Math.min(s.time, total));
      const index = previewShotIndex(project.shots, s.time);
      const shot = project.shots[index];
      const asset = shot && project.assets.find(a => a.id === shot.assetId);
      let ready = false;
      if (shot && asset) {
        s.time = Math.max(shot.timelineStart, s.time);
        const source = prepare(shot), video = source.video;
        const switched = active !== shot.id, sought = appliedSeek !== s.seekSerial;
        if (switched) {
          for (const [id, entry] of prepared) if (id !== shot.id && entry.video) { entry.video.pause(); entry.video.muted = true; }
          active = shot.id;
        }
        if (video) {
          if (switched || sought) {
            source.targetTime = shot.sourceIn + s.time - shot.timelineStart + asset.firstTimestamp;
            source.pendingSeek = true;
          }
          const positioned = position(source, now);
          ready = video.readyState >= 2 && !video.seeking && !source.pendingSeek && !positioned && !source.waiting;
          video.muted = s.muted;
          video.volume = s.muted ? 0 : shot.volume * Math.min(1, project.settings.fade > 0 ? (total - s.time) / project.settings.fade : 1);
          // Handle EOF before play(): play() on an ended element restarts its source at zero.
          if (s.playing && video.ended && !source.pendingSeek && !video.seeking && !positioned) {
            video.pause(); s.time = advancePreview(project.shots, index, s.time, 0, true);
          } else {
            if (s.playing && ready && video.paused && !source.playPending) {
              source.playPending = true;
              void video.play().catch(() => {}).finally(() => {
                source.playPending = false;
                if (disposed || active !== shot.id || !state.current.playing) { video.pause(); video.muted = true; }
              });
            }
            if (!s.playing) video.pause();
            // A single film clock owns the timeline, as in the original implementation.
            // Buffering freezes that clock; clip timestamps never move it backwards.
            if (s.playing && ready && !sought && !switched && !video.paused)
              s.time = advancePreview(project.shots, index, s.time, delta);
            const desired = shot.sourceIn + s.time - shot.timelineStart + asset.firstTimestamp;
            if (s.playing && ready && !video.paused && Math.abs(video.currentTime - desired) > .35 && now - (source.lastSeek ?? -Infinity) > 1000) {
              source.targetTime = desired; source.pendingSeek = true; position(source, now); ready = false;
            }
          }
          if (s.time >= (project.shots[index + 1]?.timelineStart ?? total)) video.pause();
          if (ready) paintFrame(ctx, video, video.videoWidth, video.videoHeight, shot, asset, s.time, project.settings, total);
        } else if (source.image) {
          const image = source.image;
          ready = image instanceof ImageBitmap || image.complete && image.naturalWidth > 0;
          if (ready) {
            if (s.playing && !switched && !sought) s.time = advancePreview(project.shots, index, s.time, delta);
            paintFrame(ctx, image, image instanceof ImageBitmap ? image.width : image.naturalWidth,
              image instanceof ImageBitmap ? image.height : image.naturalHeight, shot, asset, s.time, project.settings, total);
          }
        }
        appliedSeek = s.seekSerial;
        // Keep just the current and next source warm; never create an unbounded decoder pool.
        const next = project.shots[index + 1];
        if (next) prepare(next);
        for (const [id, entry] of prepared) if (id !== shot.id && id !== next?.id) { close(entry); prepared.delete(id); }
        if (sought) pendingAudioPosition = true;
        const audio = music.current;
        if (audio && Number.isFinite(audio.duration) && audio.duration > 0) {
          const cycle = Math.min(track?.musicalDuration || audio.duration, audio.duration);
          const desired = (s.time + project.musicOffset) % cycle;
          if (!audio.seeking && (pendingAudioPosition || Math.abs(audio.currentTime - desired) > .3 && now - lastAudioSeek > 1000)) {
            audio.currentTime = desired; lastAudioSeek = now; pendingAudioPosition = false;
          }
          if (!s.playing || !ready) audio.pause();
          else if (audio.paused && !audioPlayPending) {
            audioPlayPending = true;
            void audio.play().catch(() => {}).finally(() => { audioPlayPending = false; if (disposed || !state.current.playing) audio.pause(); });
          }
          const fade = project.settings.fade > 0 ? Math.min(1, (total - s.time) / Math.min(project.settings.fade, total / 2)) : 1;
          audio.volume = s.muted ? 0 : Math.max(0, project.settings.musicVolume * fade * (asset.hasAudio && shot.volume > 0 ? .58 : 1));
        }
      } else { ctx.fillStyle = '#122420'; ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height); }
      if (s.time >= total && total > 0) { s.time = total; s.playing = false; music.current?.pause(); for (const entry of prepared.values()) entry.video?.pause(); setPlaying(false); }
      if (!s.playing || now - lastUI > 80) { setTime(s.time); lastUI = now; }
      if (s.playing) schedule();
    };
    schedule();
    return () => { disposed = true; cancelAnimationFrame(raf); invalidate.current = () => {}; for (const entry of prepared.values()) close(entry); };

  }, [project.shots, project.assets, project.settings, project.musicOffset, files, total, track?.id]);
  const toggle = () => {
    if (state.current.time >= total) { state.current.time = 0; state.current.seekSerial++; }
    state.current.playing = !state.current.playing; setTime(state.current.time); setPlaying(state.current.playing);
  };
  return <div className="preview-shell">
    <canvas ref={canvas} aria-label="Film preview" className={'preview-canvas ' + project.settings.aspect} />
    {!total && <div className="preview-empty">Your story starts here.</div>}
    <div className="preview-controls">
      <button className="icon-button" onClick={toggle} disabled={!total} aria-label={playing ? 'Pause preview' : 'Play preview'}>{playing ? <Pause size={18}/> : <Play size={18}/>}</button>
      <span className="timecode">{formatTime(time)}</span>
      <input aria-label="Preview position" type="range" min="0" max={Math.max(0.01, total)} step="0.033" value={time} onChange={e => { state.current.time = +e.target.value; state.current.seekSerial++; setTime(+e.target.value); invalidate.current(); }}/>
      <span className="timecode">{formatTime(total)}</span>
      <button className="icon-button" aria-label={muted ? 'Unmute preview' : 'Mute preview'} onClick={() => setMuted(!muted)}>{muted ? <VolumeX size={18}/> : <Volume2 size={18}/>}</button>
      <button className="icon-button" aria-label="Fullscreen preview" onClick={() => void canvas.current?.requestFullscreen()}><Maximize size={17}/></button>
    </div>
  </div>;
}
