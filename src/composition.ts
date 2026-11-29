import type { Asset, Settings, Shot } from './domain';
import { imagePlacement } from './framing';

export function paintFrame(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, image: CanvasImageSource, imageWidth: number, imageHeight: number,
  shot: Shot, asset: Asset, time: number, settings: Settings, total: number) {
  const { width, height } = ctx.canvas;
  ctx.save(); ctx.clearRect(0, 0, width, height); ctx.fillStyle = '#101719'; ctx.fillRect(0, 0, width, height);
  const local = Math.max(0, Math.min(1, (time - shot.timelineStart) / shot.duration));
  const cover = Math.max(width / imageWidth, height / imageHeight);
  if (shot.fit === 'blur') {
    ctx.save(); ctx.filter = 'blur(' + Math.max(12, width / 45) + 'px)';
    const bw = imageWidth * cover * 1.15, bh = imageHeight * cover * 1.15;
    ctx.drawImage(image, (width - bw) / 2, (height - bh) / 2, bw, bh);
    ctx.restore(); ctx.fillStyle = '#0007'; ctx.fillRect(0, 0, width, height);
  }
  const zoom = asset.kind === 'photo' && shot.motion ? (shot.fit === 'cover' ? 1 : .955 + (shot.fit === 'blur' ? .045 * (shot.cropFill ?? 0) : 0)) + local * .045 : 1;
  const placement = imagePlacement(width, height, imageWidth, imageHeight, shot, zoom);
  ctx.drawImage(image, placement.x, placement.y, placement.width, placement.height);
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
