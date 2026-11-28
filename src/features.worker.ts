import { imageFeatures, audioFeatures } from './features';
import { assessQualityFrames } from './quality';
self.onmessage = (event: MessageEvent) => {
  const { id, type, data } = event.data;
  try { self.postMessage({ id, result: type === 'image' ? imageFeatures(data.pixels, data.width, data.height)
    : type === 'quality' ? assessQualityFrames(data.frames, data.width, data.height) : audioFeatures(data.pcm, data.rate) }); }
  catch (error) { self.postMessage({ id, error: String(error) }); }
};
