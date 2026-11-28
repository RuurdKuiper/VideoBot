import { useEffect, useRef, useState } from 'react';
import type { Track } from './domain';
import { musicFile } from './storage';

export function MusicPreview({ track }: { track: Track }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [localUrl, setLocalUrl] = useState('');
  useEffect(() => {
    let url = '', disposed = false;
    const element = audio.current;
    if (track.uploaded) void musicFile(track.id).then(file => {
      if (!file || disposed) return;
      url = URL.createObjectURL(file); setLocalUrl(url);
    });
    return () => { disposed = true; element?.pause(); if (url) URL.revokeObjectURL(url); };
  }, [track.id, track.uploaded]);
  return <audio ref={audio} controls preload="none" aria-label={'Preview ' + track.title}
    src={track.uploaded ? localUrl || undefined : import.meta.env.BASE_URL + 'music/' + track.file}/>;
}
