import React from 'react';
import { createRoot } from 'react-dom/client';
import { Preview } from '../../src/Preview';
import { inspectFile } from '../../src/media';
import { newProject, type Shot } from '../../src/domain';

// Actual media and the production preview, without AI/story selection obscuring transport behavior.
export async function mountPreview(mode: 'fractional' | 'source-end' | 'mixed', componentPath?: string, withMusic = false) {
  document.getElementById('root')!.style.display = 'none';
  const container = document.createElement('div'); document.body.append(container);
  const project = newProject(); project.settings = { ...project.settings, resolution: 480, fps: 30, captions: true, fade: 0 };
  const paths = ['/tests/fixtures/landscape-audio.mp4', '/tests/fixtures/variable-frame-rate.mp4', '/tests/fixtures/silent.mp4', '/demo/desert.svg'];
  const files = await Promise.all(paths.map(async path => { const blob = await (await fetch(path)).blob(); return new File([blob], path.split('/').at(-1)!, { type: blob.type }); }));
  project.assets = await Promise.all(files.map(file => inspectFile(file)));
  const plan = mode === 'source-end' ? [[0, 0, 4], [1, .5, .7], [3, 0, .6], [2, 1, .8]]
    : mode === 'fractional' ? [[0, .5, .6], [1, 1, .7], [2, .5, .8], [3, 0, .9]]
      : [[0, .5, .8], [3, 0, .7], [1, 1.2, .9], [2, .8, .7], [3, 0, .6]];
  let frame = 0;
  project.shots = plan.map(([source, sourceIn, duration], index): Shot => {
    const shot = { id: 'shot-' + (index + 1), assetId: project.assets[source].id,
      timelineStart: frame / 30, duration, sourceIn, sourceOut: sourceIn + duration,
      caption: 'shot-' + (index + 1), reason: 'Transport regression', fit: 'contain', motion: false, volume: 0, locked: false } as Shot;
    frame += Math.round(duration * 30); return shot;
  });
  const track = withMusic ? (await (await fetch('/music/catalog.json')).json())[0] : undefined;
  project.musicOffset = withMusic ? 2.5 : 0;
  const Component = componentPath ? (await import(/* @vite-ignore */ componentPath)).Preview : Preview;
  const root = createRoot(container); root.render(React.createElement(Component, { project, track, files: new Map(files.map((f, i) => [project.assets[i].id, f])) }));
  return { musicOffset: project.musicOffset, duration: frame / 30, shots: project.shots };
}
