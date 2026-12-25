import {
  AudioBufferSource,
  BufferTarget,
  CanvasSource,
  Mp4OutputFormat,
  Output,
  canEncodeAudio,
  canEncodeVideo,
} from 'mediabunny';
import type { RenderOptions } from './editorModel';

const fps = 30;
const defaultBitrate = 8_000_000;
interface EncodeJob extends RenderOptions {
  canvas: HTMLCanvasElement;
  duration: number;
  /** Optional video rate for a destination with a file size limit. */
  bitrate?: number;
  frame: (time: number) => Promise<void>;
  audio?: AudioBuffer;
}

async function webCodecs(job: EncodeJob) {
  const { canvas, frame, duration, audio, signal, onProgress } = job;
  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });
  const video = new CanvasSource(canvas, {
    codec: 'avc',
    bitrate: job.bitrate ?? defaultBitrate,
    keyFrameInterval: 2,
  });
  output.addVideoTrack(video, { frameRate: fps });
  const sound = audio && new AudioBufferSource({ codec: 'aac', bitrate: 128000 });
  if (sound) output.addAudioTrack(sound);
  try {
    await output.start();
    if (sound) {
      await sound.add(audio);
      sound.close();
    }
    const count = Math.ceil(duration * fps);
    for (let i = 0; i < count; i++) {
      signal?.throwIfAborted();
      await frame(i / fps);
      await video.add(i / fps, 1 / fps);
      onProgress?.(0.06 + (0.92 * (i + 1)) / count);
    }
    video.close();
    await output.finalize();
    return new Blob([target.buffer], { type: 'video/mp4' });
  } finally {
    if (output.state !== 'finalized') await output.cancel().catch(() => {});
  }
}

function recorderType(audio: boolean) {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') return;
  if (audio && typeof AudioContext !== 'function') return;
  const suffix = audio ? ',mp4a.40.2' : '';
  return [
    'video/mp4;codecs=avc1.420028' + suffix,
    'video/mp4;codecs=avc1' + suffix,
    'video/mp4',
  ].find((m) => MediaRecorder.isTypeSupported(m));
}

async function supportsCodecs(width: number, height: number, bitrate: number, audio: boolean) {
  return (
    (await canEncodeVideo('avc', { width, height, bitrate, frameRate: fps })) &&
    (!audio || (await canEncodeAudio('aac', { sampleRate: 48000, numberOfChannels: 2, bitrate: 128000 })))
  );
}

/** Check both export paths without opening a stream or rendering the soundtrack. */
export async function canExportReel(
  audio: boolean,
  bitrate = defaultBitrate,
  frame = { width: 1080, height: 1920 },
) {
  if (audio && typeof OfflineAudioContext !== 'function') return false;
  if (await supportsCodecs(frame.width, frame.height, bitrate, audio).catch(() => false)) return true;
  return typeof HTMLCanvasElement.prototype.captureStream === 'function' && !!recorderType(audio);
}

/** Real-time native MP4 path for Windows installations without usable WebCodecs encoders. */
async function record(job: EncodeJob) {
  const { canvas, frame, duration, audio, signal, onProgress } = job;
  const mimeType = recorderType(!!audio);
  if (!mimeType || !canvas.captureStream) {
    throw Error(
      'MP4 export is unavailable in this browser. Open the draft in Chrome or Edge with hardware acceleration enabled.',
    );
  }
  await frame(0);
  const stream = canvas.captureStream(fps);
  const context = audio && new AudioContext({ sampleRate: audio.sampleRate });
  let recorder: MediaRecorder | undefined;
  try {
    let player: AudioBufferSourceNode | undefined;
    if (context) {
      const destination = context.createMediaStreamDestination();
      stream.addTrack(destination.stream.getAudioTracks()[0]);
      player = context.createBufferSource();
      player.buffer = audio;
      player.connect(destination);
      await context.resume();
    }
    const chunks: Blob[] = [];
    recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: job.bitrate ?? defaultBitrate,
      audioBitsPerSecond: 128000,
    });
    let failed = false;
    const stopped = new Promise<void>((resolve) => {
      recorder.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      recorder.onerror = () => {
        failed = true;
      };
      recorder.onstop = () => resolve();
    });
    recorder.start();
    const start = performance.now();
    const audioEnd = (context?.currentTime ?? 0) + duration;
    player?.start();
    while (!failed) {
      signal?.throwIfAborted();
      if (document.hidden) throw Error('Keep this tab visible while exporting MP4, then try again.');
      const time = (performance.now() - start) / 1000;
      if (time >= duration) break;
      await frame(time);
      onProgress?.(0.06 + (0.92 * time) / duration);
      const next = (Math.floor(time * fps) + 1) / fps;
      await new Promise((resolve) =>
        setTimeout(resolve, Math.max(0, start + next * 1000 - performance.now())),
      );
    }
    // Windows can start its audio clock later than the canvas clock. Give the
    // AAC encoder time to drain after actual playback, with no new video frames.
    if (context && !failed) {
      while (context.currentTime < audioEnd + 0.215) {
        signal?.throwIfAborted();
        if (performance.now() > start + duration * 1000 + 1500) {
          throw Error('Audio recording stalled. Keep the tab active and retry the export.');
        }
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
    }
    if (recorder.state !== 'inactive') recorder.stop();
    await stopped;
    if (failed || !chunks.length) throw Error('MP4 recording failed. Reopen the draft and try again.');
    return new Blob(chunks, { type: 'video/mp4' });
  } finally {
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    stream.getTracks().forEach((t) => t.stop());
    await context?.close();
  }
}

export async function encodeReel(job: EncodeJob) {
  const { width, height } = job.canvas;
  const bitrate = job.bitrate ?? defaultBitrate;
  job.signal?.throwIfAborted();
  try {
    if (await supportsCodecs(width, height, bitrate, !!job.audio)) {
      return await webCodecs(job);
    }
  } catch (error) {
    job.signal?.throwIfAborted();
    if (error instanceof DOMException && error.name === 'SecurityError') throw error;
  }
  return record(job);
}
