import { dimensions, type Asset, type Settings, type QualityWindow, type Proposal, type Shot } from './domain';
import { suggestFraming } from './framing';

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const median = (a: number[]) => { const sorted = [...a].sort((x, y) => x - y); return sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0; };
const quantile = (a: number[], p: number) => { const sorted = [...a].sort((x, y) => x - y); return sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] : 0; };
export type QualityFrame = { time: number; pixels: Uint8ClampedArray };
function grayOf(pixels: Uint8ClampedArray) {
  const gray = new Float32Array(pixels.length / 4);
  for (let i = 0; i < gray.length; i++) gray[i] = (pixels[i * 4] * .299 + pixels[i * 4 + 1] * .587 + pixels[i * 4 + 2] * .114) / 255;
  return gray;
}
export function frameQuality(gray: Float32Array, width: number, height: number) {
  let sum = 0, square = 0, lap = 0, dark = 0, light = 0;
  for (const v of gray) { sum += v; square += v * v; if (v < .09) dark++; if (v > .91) light++; }
  const mean = sum / gray.length, contrast = Math.sqrt(Math.max(0, square / gray.length - mean * mean));
  for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
    const i = y * width + x, l = gray[i] * 4 - gray[i - 1] - gray[i + 1] - gray[i - width] - gray[i + width];
    lap += l * l;
  }
  const ratio = Math.sqrt(lap / Math.max(1, (width - 2) * (height - 2))) / (contrast + .02);
  const clarity = contrast > .035 ? clamp(ratio * 1.3) : null;
  const extreme = Math.max(dark, light) / gray.length;
  const exposure = clamp(1 - Math.max(0, extreme - .25) / .75);
  return { clarity, exposure, contrast, mean };
}
function translation(a: Float32Array, b: Float32Array, width: number, height: number) {
  const vectors: { x: number; y: number; quadrant: number }[] = [], r = 3, search = 5;
  for (let row = 0; row < 4; row++) for (let col = 0; col < 5; col++) {
    const cx = Math.round(9 + col * (width - 19) / 4), cy = Math.round(9 + row * (height - 19) / 3);
    if (cx < 8 || cy < 8 || cx >= width - 8 || cy >= height - 8) continue;
    const patch: number[] = []; let mean = 0;
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const v = a[(cy + y) * width + cx + x]; patch.push(v); mean += v; }
    mean /= patch.length;
    const variance = patch.reduce((n, v) => n + (v - mean) ** 2, 0) / patch.length;
    if (variance < .000625) continue;
    const scores: { x: number; y: number; score: number }[] = [];
    for (let dy = -search; dy <= search; dy++) for (let dx = -search; dx <= search; dx++) {
      let bmean = 0;
      for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) bmean += b[(cy + y + dy) * width + cx + x + dx];
      bmean /= patch.length;
      let score = 0, i = 0;
      for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++)
        score += Math.abs(patch[i++] - mean - b[(cy + y + dy) * width + cx + x + dx] + bmean);
      scores.push({ x: dx, y: dy, score: score / patch.length });
    }
    scores.sort((x, y) => x.score - y.score);
    const best = scores[0], second = scores.find(s => Math.abs(s.x - best.x) > 1 || Math.abs(s.y - best.y) > 1);
    if (Math.abs(best.x) === search || Math.abs(best.y) === search || best.score > .1
      || !second || second.score < best.score * 1.15 + .001) continue;
    vectors.push({ x: best.x, y: best.y, quadrant: (cx >= width / 2 ? 1 : 0) + (cy >= height / 2 ? 2 : 0) });
  }
  const x = median(vectors.map(v => v.x)), y = median(vectors.map(v => v.y));
  const inliers = vectors.filter(v => Math.hypot(v.x - x, v.y - y) <= 1.5);
  const ratio = inliers.length / Math.max(1, vectors.length);
  const quadrants = new Set(inliers.map(v => v.quadrant)).size;
  return { x, y, known: vectors.length >= 6 && ratio >= .6 && quadrants >= 3, confidence: clamp(ratio * vectors.length / 12) };
}
export function assessQualityFrames(frames: QualityFrame[], width: number, height: number) {
  const unique = frames.filter((f, i) => !i || f.time > frames[i - 1].time + .001);
  const gray = unique.map(f => grayOf(f.pixels));
  const metrics = gray.map(g => frameQuality(g, width, height));
  const pairs = gray.slice(1).map((g, i) => ({ ...translation(gray[i], g, width, height), dt: unique[i + 1].time - unique[i].time }));
  const known = pairs.filter(p => p.known && p.dt > 0 && p.dt < .4);
  const fraction = known.length / Math.max(1, pairs.length);
  const span = unique.length ? unique.at(-1)!.time - unique[0].time : 0;
  const residuals: number[] = [];
  for (let i = 1; i < pairs.length - 1; i++) {
    const a = pairs[i - 1], b = pairs[i], c = pairs[i + 1];
    if (!a.known || !b.known || !c.known || Math.max(a.dt, b.dt, c.dt) > .4) continue;
    residuals.push(Math.hypot(b.x / b.dt - (a.x / a.dt + c.x / c.dt) / 2,
      b.y / b.dt - (a.y / a.dt + c.y / c.dt) / 2) / 8 / Math.hypot(width, height));
  }
  const motionKnown = fraction >= .7 && span >= .75 && residuals.length >= 3;
  const jerk = quantile(residuals, .75);
  const unstableFraction = residuals.filter(r => r > .02).length / Math.max(1, residuals.length);
  const unstable = motionKnown && jerk > .022 && unstableFraction >= .35;
  const uncertain = motionKnown && jerk > .012 && !unstable;
  const speed = median(known.map(p => Math.hypot(p.x, p.y) / p.dt / Math.hypot(width, height)));
  const stability = motionKnown && !uncertain ? unstable ? clamp(1 - jerk * 25) : clamp(1 - jerk * 8) : null;
  const focus = metrics.map(m => m.clarity).filter((v): v is number => v !== null);
  const clarity = focus.length && focus.length >= metrics.length / 2 ? median(focus) : null;
  const exposure = metrics.length ? median(metrics.map(m => m.exposure)) : 1;
  const confidence = motionKnown ? clamp(fraction * median(known.map(p => p.confidence))) : 0;
  const motion: QualityWindow['motion'] = stability === null ? 'unknown' : unstable ? 'unstable' : speed > .015 ? 'smooth' : 'steady';
  const reasons: string[] = [];
  if (motion === 'unstable') reasons.push('Estimated jerky image motion in adjacent frames');
  if (motion === 'unknown') reasons.push('Motion could not be assessed confidently');
  if (clarity !== null && clarity < .12) reasons.push('Soft detail in the inspected frames');
  if (exposure < .25) reasons.push('Most inspected pixels are very dark or very bright');
  // Unknown dimensions stay neutral, rather than turning a featureless image into a perfect capture score.
  return { clarity, exposure, stability, confidence, motion, score: exposure * .3 + (clarity ?? .6) * .4 + (stability ?? .6) * .3,
    reasons, validPairs: known.length, totalPairs: pairs.length };
}
export function outputScale(asset: Asset, settings: Settings, fit = settings.fit) {
  const out = dimensions(settings);
  const framing = fit === 'auto' ? suggestFraming(asset, settings) : undefined;
  const resolved = framing?.fit ?? fit;
  return (resolved === 'cover' ? Math.max(out.width / asset.width, out.height / asset.height)
    : Math.min(out.width / asset.width, out.height / asset.height)) * (framing?.cropZoom ?? 1) * (resolved === 'cover' && asset.kind === 'photo' && settings.motion ? 1.045 : 1);
}
export function qualityDecision(asset: Asset, window: QualityWindow | undefined, settings: Settings) {
  const scale = outputScale(asset, settings), reasons: string[] = [];
  if (scale > 1.5) reasons.push('Needs ' + scale.toFixed(1) + '× enlargement at the selected output');
  if (window) reasons.push(...window.reasons.filter(r => !r.includes('could not')));
  const weakMotion = window?.motion === 'unstable' && window.confidence >= .55;
  const weakFocus = window?.clarity !== null && window?.clarity !== undefined && window.clarity < .1;
  const weakExposure = window !== undefined && window.exposure < .25;
  const strict = settings.qualityPreference === 'strict';
  const rejected = settings.qualityPreference !== 'inclusive' && !asset.mustUse
    && (scale > (strict ? 1.5 : 2.5) + .000001 || weakMotion || weakFocus || weakExposure
      || (strict && (asset.analysis?.quality ?? 1) < .35));
  return { usable: !rejected, reasons, scale,
    score: (window?.score ?? .65) * .65 + (asset.analysis?.quality ?? .65) * .35 - Math.max(0, scale - 1) * .12 };
}
export function usableWindows(asset: Asset, settings: Settings): QualityWindow[] {
  const windows = asset.technical?.windows;
  if (!windows) return [{ id: 'legacy', start: 0, end: asset.duration, clarity: null, exposure: 1, stability: null,
    confidence: 0, motion: 'unknown', score: asset.analysis?.quality ?? .65, reasons: ['Capture quality is unassessed'], validPairs: 0, totalPairs: 0 }]
    .filter(w => qualityDecision(asset, w as QualityWindow, settings).usable) as QualityWindow[];
  const eligible = windows.filter(w => qualityDecision(asset, w, settings).usable);
  const merged: QualityWindow[] = [];
  for (const w of eligible) {
    const previous = merged.at(-1);
    if (previous && w.start <= previous.end + .025 && w.end - previous.start <= 10 && asset.kind === 'video') {
      previous.end = Math.max(previous.end, w.end); previous.score = Math.min(previous.score, w.score);
      previous.confidence = Math.min(previous.confidence, w.confidence); previous.reasons = [...new Set([...previous.reasons, ...w.reasons])];
      previous.id += '+' + w.id;
    } else merged.push({ ...w, reasons: [...w.reasons] });
  }
  return merged;
}
export function qualityCandidates(asset: Asset, settings: Settings) {
  return usableWindows(asset, settings).sort((a, b) => b.score - a.score || a.start - b.start).slice(0, 4)
    .sort((a, b) => a.start - b.start);
}
export function editorialFields(shot: Proposal | Shot): Pick<Proposal, 'role' | 'scale' | 'usableIn' | 'usableOut' | 'eventIn' | 'eventOut' | 'candidateId'> {
  return { role: shot.role, scale: shot.scale, usableIn: shot.usableIn, usableOut: shot.usableOut,
    eventIn: shot.eventIn, eventOut: shot.eventOut, candidateId: shot.candidateId };
}
