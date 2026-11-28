import { dimensions, type Asset, type Settings, type Shot } from './domain';

const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));
export function suggestFraming(asset: Asset, settings: Settings): Pick<Shot, 'fit' | 'focalX' | 'focalY' | 'framingReason' | 'framingMode'> {
  const explicit = settings.fit !== 'auto';
  if (explicit) return { fit: settings.fit as Shot['fit'], focalX: .5, focalY: .5,
    framingMode: 'manual', framingReason: 'Your project framing preference.' };
  const output = dimensions(settings), ratio = output.width / output.height, sourceRatio = asset.width / asset.height;
  if (Math.abs(Math.log(ratio / sourceRatio)) < .06) return { fit: asset.analysis?.framing?.mode === 'preserve' ? 'blur' : 'cover', focalX: .5, focalY: .5,
    framingMode: 'auto', framingReason: 'The source already matches the output shape.' };
  const f = asset.analysis?.framing;
  const zoom = asset.kind === 'photo' && settings.motion ? 1.045 : 1;
  const visibleWidth = Math.min(1, ratio / sourceRatio) / zoom;
  const visibleHeight = Math.min(1, sourceRatio / ratio) / zoom;
  if (f?.mode === 'subject' && f.confidence >= (asset.kind === 'video' ? .85 : .75)
    && (asset.kind === 'photo' || f.consistency === 'consistent') && f.width > 0 && f.height > 0
    && f.x + f.width <= 1 && f.y + f.height <= 1
    && f.width * 1.2 + .04 <= visibleWidth && f.height * 1.2 + .04 <= visibleHeight) {
    const focalX = clamp(f.x + f.width / 2, visibleWidth / 2, 1 - visibleWidth / 2);
    const focalY = clamp(f.y + f.height / 2, visibleHeight / 2, 1 - visibleHeight / 2);
    // Confirm the subject plus a margin survives clamping at an edge, too.
    if (f.x >= focalX - visibleWidth / 2 + .02 && f.x + f.width <= focalX + visibleWidth / 2 - .02
      && f.y >= focalY - visibleHeight / 2 + .02 && f.y + f.height <= focalY + visibleHeight / 2 - .02)
      return { fit: 'cover', focalX, focalY, framingMode: 'auto', framingReason: 'Subject-centered crop: ' + f.reason };
  }
  return { fit: 'blur', focalX: .5, focalY: .5, framingMode: 'auto',
    framingReason: f?.mode === 'preserve' ? 'Keep the full composition: ' + f.reason
      : 'Keep the full composition; a safe subject crop is not established by the available samples.' };
}

export function imagePlacement(width: number, height: number, imageWidth: number, imageHeight: number,
  shot: Pick<Shot, 'fit' | 'focalX' | 'focalY'>, zoom = 1) {
  const scale = (shot.fit === 'cover' ? Math.max(width / imageWidth, height / imageHeight)
    : Math.min(width / imageWidth, height / imageHeight)) * zoom;
  const dw = imageWidth * scale, dh = imageHeight * scale;
  return { width: dw, height: dh,
    x: shot.fit === 'cover' ? clamp(width / 2 - dw * (shot.focalX ?? .5), width - dw, 0) : (width - dw) / 2,
    y: shot.fit === 'cover' ? clamp(height / 2 - dh * (shot.focalY ?? .5), height - dh, 0) : (height - dh) / 2 };
}
