import { dimensions, type Asset, type Framing, type Project, type Settings, type Shot } from './domain';

const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));
// Dimensions are already normalized for source rotation during import.
export function needsSmartCrop(asset: Pick<Asset, 'width' | 'height'>, settings: Settings): boolean {
  const orientation = (w: number, h: number) => w === h ? 'square' : w > h ? 'landscape' : 'portrait';
  return orientation(asset.width, asset.height) !== settings.aspect;
}
export function suggestFraming(asset: Asset, settings: Settings, evidence: Framing | undefined = asset.analysis?.framing): Pick<Shot, 'fit' | 'focalX' | 'focalY' | 'cropZoom' | 'framingReason' | 'framingMode'> {
  const explicit = settings.fit !== 'auto';
  if (explicit) return { fit: settings.fit as Shot['fit'], focalX: .5, focalY: .5, cropZoom: 1,
    framingMode: 'manual', framingReason: 'Your project framing preference.' };
  if (!needsSmartCrop(asset, settings)) return { fit: 'contain', focalX: .5, focalY: .5, cropZoom: 1,
    framingMode: 'auto', framingReason: 'Keep the full frame: source and output orientations match.' };
  const output = dimensions(settings), ratio = output.width / output.height, sourceRatio = asset.width / asset.height;
  const f = evidence;
  const zoom = asset.kind === 'photo' && settings.motion ? 1.045 : 1;
  const visibleWidth = Math.min(1, ratio / sourceRatio) / zoom;
  const visibleHeight = Math.min(1, sourceRatio / ratio) / zoom;
  const validBox = f && f.width > 0 && f.height > 0 && f.x + f.width <= 1.001 && f.y + f.height <= 1.001;
  const cannotFitEssential = validBox && (f.width + .02 > visibleWidth || f.height + .02 > visibleHeight);
  // Only explicit, current evidence of an essential loss can override crop-first framing.
  // Legacy "preserve the scenery/context" advice deliberately does not meet this condition.
  if (f?.mode === 'preserve' && f.preserveReason && f.preserveReason !== 'none' && f.confidence >= .75 && cannotFitEssential)
    return { fit: 'blur', focalX: .5, focalY: .5, cropZoom: 1, framingMode: 'auto', framingReason: 'Preserve essential ' + (f.preserveReason === 'essential_action' ? 'action: ' : 'subjects: ') + f.reason };
  const subjectBox = validBox && f.mode === 'subject' && f.confidence >= .5;
  const baseScale = Math.max(output.width / asset.width, output.height / asset.height) * zoom;
  const subjectZoom = subjectBox ? Math.min(visibleWidth / (f.width * 1.15 + .03), visibleHeight / (f.height * 1.15 + .03)) : 1;
  // For a different output orientation, compose around the subject with bounded enlargement.
  const cropZoom = Math.max(1, Math.min(1.6, subjectZoom, 1.5 / baseScale));
  const x = f?.focusX ?? (subjectBox ? f.x + f.width / 2 : .5);
  const y = f?.focusY ?? (subjectBox ? f.y + f.height / 2 : .5);
  return { fit: 'cover', cropZoom, focalX: clamp(x, visibleWidth / cropZoom / 2, 1 - visibleWidth / cropZoom / 2),
    focalY: clamp(y, visibleHeight / cropZoom / 2, 1 - visibleHeight / cropZoom / 2), framingMode: 'auto',
    framingReason: f?.focusX != null || subjectBox ? 'Compose around the main subject: ' + f!.reason
      : Math.abs(Math.log(ratio / sourceRatio)) < .06 ? 'Fill the frame; the source already matches the output shape.'
        : 'Fill the frame with a centered crop. Refine the crop with AI or adjust its center for a more specific composition.' };
}

export function refreshSmartFraming(project: Project): Project {
  return { ...project, shots: project.shots.map(s => {
    const asset = project.assets.find(a => a.id === s.assetId);
    return !s.locked && s.framingMode === 'auto' && asset ? { ...s, ...suggestFraming(asset, { ...project.settings, fit: 'auto' }, s.framing) } : s;
  }) };
}

export function imagePlacement(width: number, height: number, imageWidth: number, imageHeight: number,
  shot: Pick<Shot, 'fit' | 'focalX' | 'focalY' | 'cropZoom'>, zoom = 1) {
  const scale = (shot.fit === 'cover' ? Math.max(width / imageWidth, height / imageHeight)
    : Math.min(width / imageWidth, height / imageHeight)) * zoom * (shot.fit === 'cover' ? shot.cropZoom ?? 1 : 1);
  const dw = imageWidth * scale, dh = imageHeight * scale;
  return { width: dw, height: dh,
    x: shot.fit === 'cover' ? clamp(width / 2 - dw * (shot.focalX ?? .5), width - dw, 0) : (width - dw) / 2,
    y: shot.fit === 'cover' ? clamp(height / 2 - dh * (shot.focalY ?? .5), height - dh, 0) : (height - dh) / 2 };
}
