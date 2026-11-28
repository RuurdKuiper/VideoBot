import { useEffect, useRef, useState } from 'react';
import { Play, Pause, Volume2, VolumeX, Maximize } from 'lucide-react';
import { dimensions, formatTime, totalDuration, type Project, type Track } from './domain';
import { paintFrame } from './render';
import { trackBlob } from './audio';

export function Preview({ project, files, track, seek }: {
  project: Project; files: Map<string, File>; track?: Track; seek?: { time: number; serial: number };
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const state = useRef({ time: 0, playing: false, muted: false });
  const [playing, setPlaying] = useState(false), [time, setTime] = useState(0), [muted, setMuted] = useState(false);
  const music = useRef<HTMLAudioElement | null>(null);
  const total = totalDuration(project.shots);
  useEffect(() => {
    let url = '', cancelled = false;
    const audio = new Audio(); music.current = audio; audio.loop = true;
    if (track) trackBlob(track).then(blob => {
      if (cancelled) return;
      url = URL.createObjectURL(blob); audio.src = url;
      if (state.current.playing) void audio.play().catch(() => {});
    }).catch(() => {});
    return () => { cancelled = true; audio.pause(); audio.removeAttribute('src'); if (url) URL.revokeObjectURL(url); };
  }, [track?.id]);
  useEffect(() => {
    state.current.playing = playing;
    if (!playing) music.current?.pause();
    else if (music.current?.src) void music.current.play().catch(() => {});
  }, [playing]);
  useEffect(() => { state.current.muted = muted; }, [muted]);
  useEffect(() => { if (seek) { state.current.time = seek.time; setTime(seek.time); } }, [seek?.serial]);
  useEffect(() => {
    if (!canvas.current) return;
    const ctx = canvas.current.getContext('2d', { alpha: false })!;
    const size = dimensions({ ...project.settings, resolution: Math.min(720, project.settings.resolution) });
    canvas.current.width = size.width; canvas.current.height = size.height;
    let raf = 0, previous = performance.now(), lastUI = 0, active = '', videoUrl = '', imageUrl = '';
    let video: HTMLVideoElement | null = null, image: HTMLImageElement | null = null;
    const cleanupSource = () => {
      video?.pause(); if (video) { video.removeAttribute('src'); video.load(); }
      if (videoUrl) URL.revokeObjectURL(videoUrl);
      if (imageUrl) URL.revokeObjectURL(imageUrl);
      video = null; image = null; videoUrl = imageUrl = '';
    };
    const draw = (now: number) => {
      const s = state.current;
      if (s.playing) s.time += Math.min(0.1, (now - previous) / 1000);
      previous = now;
      if (s.time >= total && total > 0) { s.time = total; s.playing = false; setPlaying(false); }
      s.time = Math.max(0, Math.min(s.time, total));
      const shot = project.shots.find(shot => s.time >= shot.timelineStart && s.time < shot.timelineStart + shot.duration) ?? project.shots.at(-1);
      const asset = shot && project.assets.find(a => a.id === shot.assetId);
      if (shot && asset) {
        if (shot.id !== active) {
          cleanupSource(); active = shot.id;
          const file = files.get(asset.id);
          if (asset.kind === 'video' && file) {
            video = document.createElement('video'); video.preload = 'auto'; video.playsInline = true;
            videoUrl = URL.createObjectURL(file); video.src = videoUrl;
            video.currentTime = shot.sourceIn + s.time - shot.timelineStart + asset.firstTimestamp;
          } else {
            image = new Image();
            if (file) { imageUrl = URL.createObjectURL(file); image.src = imageUrl; }
            else image.src = asset.thumbnail;
          }
        }
        if (video) {
          const desired = shot.sourceIn + s.time - shot.timelineStart + asset.firstTimestamp;
          if (Math.abs(video.currentTime - desired) > (s.playing ? 0.15 : 0.025)) video.currentTime = desired;
          video.volume = s.muted ? 0 : shot.volume * Math.min(1, project.settings.fade > 0 ? (total - s.time) / project.settings.fade : 1);
          if (s.playing && video.paused) void video.play().catch(() => {});
          if (!s.playing && !video.paused) video.pause();
          if (video.readyState >= 2) paintFrame(ctx, video, video.videoWidth, video.videoHeight, shot, asset, s.time, project.settings, total);
        } else if (image?.complete && image.naturalWidth)
          paintFrame(ctx, image, image.naturalWidth, image.naturalHeight, shot, asset, s.time, project.settings, total);
        const audio = music.current;
        if (audio && Number.isFinite(audio.duration) && audio.duration > 0) {
          const cycle = Math.min(track?.musicalDuration || audio.duration, audio.duration);
          const desired = (s.time + project.musicOffset) % cycle;
          if (Math.abs(audio.currentTime - desired) > 0.2) audio.currentTime = desired;
          const fade = project.settings.fade > 0 ? Math.min(1, (total - s.time) / Math.min(project.settings.fade, total / 2)) : 1;
          audio.volume = s.muted ? 0 : Math.max(0, project.settings.musicVolume * fade * (asset.hasAudio && shot.volume > 0 ? 0.58 : 1));
        }
      } else { ctx.fillStyle = '#122420'; ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height); }
      if (now - lastUI > 80) { setTime(s.time); lastUI = now; }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); cleanupSource(); };
  }, [project.shots, project.assets, project.settings, project.musicOffset, files, total, track?.id]);
  const toggle = () => {
    if (state.current.time >= total) state.current.time = 0;
    state.current.playing = !state.current.playing; setPlaying(state.current.playing);
  };
  return <div className="preview-shell">
    <canvas ref={canvas} aria-label="Film preview" className={'preview-canvas ' + project.settings.aspect} />
    {!total && <div className="preview-empty">Your story starts here.</div>}
    <div className="preview-controls">
      <button className="icon-button" onClick={toggle} disabled={!total} aria-label={playing ? 'Pause preview' : 'Play preview'}>{playing ? <Pause size={18}/> : <Play size={18}/>}</button>
      <span className="timecode">{formatTime(time)}</span>
      <input aria-label="Preview position" type="range" min="0" max={Math.max(0.01, total)} step="0.033" value={time} onChange={e => { state.current.time = +e.target.value; setTime(+e.target.value); }}/>
      <span className="timecode">{formatTime(total)}</span>
      <button className="icon-button" aria-label={muted ? 'Unmute preview' : 'Mute preview'} onClick={() => setMuted(!muted)}>{muted ? <VolumeX size={18}/> : <Volume2 size={18}/>}</button>
      <button className="icon-button" aria-label="Fullscreen preview" onClick={() => void canvas.current?.requestFullscreen()}><Maximize size={17}/></button>
    </div>
  </div>;
}
