export function imageFeatures(pixels: Uint8ClampedArray, width: number, height: number) {
  const gray = new Float32Array(width * height);
  let sum = 0, edge = 0;
  for (let i = 0; i < gray.length; i++) {
    const v = (pixels[i * 4] * 0.299 + pixels[i * 4 + 1] * 0.587 + pixels[i * 4 + 2] * 0.114) / 255;
    gray[i] = v; sum += v;
  }
  for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
    const i = y * width + x;
    edge += Math.abs(gray[i] * 4 - gray[i - 1] - gray[i + 1] - gray[i - width] - gray[i + width]);
  }
  const brightness = sum / gray.length;
  const sharpness = Math.min(1, edge / gray.length * 5);
  return { brightness, sharpness, quality: Math.max(0, Math.min(1, sharpness * 0.65
    + (1 - Math.abs(brightness - 0.5) * 2) * 0.35)), signature: Array.from(gray.filter((_, i) => i % Math.max(1, Math.floor(gray.length / 64)) === 0)).slice(0, 64) };
}
export function audioFeatures(pcm: Float32Array, rate: number) {
  const hop = Math.max(1, Math.round(rate / 100));
  const energy: number[] = [];
  for (let i = 0; i < pcm.length; i += hop) {
    let sum = 0;
    for (let j = i; j < Math.min(pcm.length, i + hop); j++) sum += pcm[j] * pcm[j];
    energy.push(Math.sqrt(sum / hop));
  }
  const onset = energy.map((e, i) => Math.max(0, e - (energy[i - 1] || 0)));
  let best = 0, lag = 50, second = 0;
  for (let k = 30; k <= 100; k++) {
    let score = 0;
    for (let i = k; i < onset.length; i++) score += onset[i] * onset[i - k];
    score *= 1 - Math.abs(k - 55) * 0.001;
    if (score > best) { second = best; best = score; lag = k; }
  }
  let offset = 0, phaseScore = 0;
  for (let phase = 0; phase < lag; phase++) {
    let score = 0;
    for (let i = phase; i < onset.length; i += lag) score += onset[i];
    if (score > phaseScore) { phaseScore = score; offset = phase; }
  }
  const bpm = Math.round(6000 / lag);
  const duration = pcm.length / rate;
  const beats = Array.from({ length: Math.ceil(duration * bpm / 60) }, (_, i) => offset / 100 + i * 60 / bpm).filter(t => t < duration);
  const wave: number[] = [];
  for (let i = 0; i < 240; i++) {
    const begin = Math.floor(i * energy.length / 240), end = Math.max(begin + 1, Math.floor((i + 1) * energy.length / 240));
    wave.push(Math.max(0, ...energy.slice(begin, end)));
  }
  const max = Math.max(0.001, ...wave);
  const sections = Array.from({ length: 4 }, (_, i) => {
    const block = wave.slice(i * 60, (i + 1) * 60);
    return { time: duration * i / 4, label: ['Opening', 'Build', 'Middle', 'Closing'][i],
      energy: block.reduce((n, v) => n + v, 0) / Math.max(1, block.length) / max };
  });
  return { bpm, firstBeatOffset: offset / 100, beats, waveform: wave.map(v => v / max), sections,
    confidence: best > 0 ? Math.min(0.85, Math.max(0.2, (best - second) / best + 0.4)) : 0,
    energy: Math.min(1, energy.reduce((n, v) => n + v, 0) / Math.max(1, energy.length) * 4) };
}
