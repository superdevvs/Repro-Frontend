import { ObjectDetector } from '@mediapipe/tasks-vision';
import loader from '../../../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.js?url';
import binary from '../../../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm?url';
import type { BeatFocus } from './reelModel';

let engine: Promise<ObjectDetector> | undefined;
const weights: Record<string, number> = {
  'dining table': 1.12, chair: 1.08, couch: 1.04, 'potted plant': 1, vase: 0.96,
  bench: 1, 'teddy bear': 0.75, 'wine glass': 0.8, book: 0.9, bowl: 0.92, clock: 0.82,
};

export async function detectFeature(image: HTMLCanvasElement) {
  engine ??= ObjectDetector.createFromOptions(
    { wasmLoaderPath: loader, wasmBinaryPath: binary },
    { baseOptions: { modelAssetPath: '/studio-video/beat/subjects.tflite', delegate: 'CPU' },
      runningMode: 'IMAGE', scoreThreshold: 0.38, maxResults: 14 },
  );
  const model = await engine;
  const detections = model.detect(image).detections;
  const labels: string[] = [];
  let focus: BeatFocus | undefined;
  let quality = 0;
  for (const item of detections) {
    const box = item.boundingBox;
    const best = item.categories[0];
    if (!box || !best) continue;
    const label = best.categoryName;
    if (best.score >= 0.68 || label === 'person') labels.push(label);
    if (!weights[label] || best.score < 0.46) continue;
    const x0 = Math.max(0, box.originX / image.width);
    const y0 = Math.max(0, box.originY / image.height);
    const w = Math.min(1, (box.originX + box.width) / image.width) - x0;
    const h = Math.min(1, (box.originY + box.height) / image.height) - y0;
    const x = x0 + w / 2, y = y0 + h / 2;
    const area = w * h;
    if (area < 0.009 || area > 0.57 || w < 0.09 || h < 0.08 || y > 0.91 ||
        Math.abs(x - 0.5) > Math.max(0.14, 0.46 * image.height / image.width)) continue;
    const centered = 1 - Math.abs(x - 0.5) * 0.85 - Math.abs(y - 0.57) * 0.26;
    const value = best.score * weights[label] * centered * Math.min(1, 0.6 + area * 4);
    if (value > Math.max(0.31, quality)) {
      quality = value;
      focus = { x, y, w, h, label: label === 'couch' ? 'seating' : label };
    }
  }
  if (labels.includes('person')) return { labels: [], quality: 0, focus: undefined };
  return { labels, focus, quality };
}
