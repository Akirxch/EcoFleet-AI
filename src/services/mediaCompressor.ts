export type InlineMediaPart =
  | { text: string }
  | { inlineData: { mimeType: string; data: string } };

const MAX_AUDIO_DECODE_BYTES = 45 * 1024 * 1024;
const TARGET_AUDIO_SAMPLE_RATE = 16000;
const DEFAULT_MAX_AUDIO_SECONDS = 12;
const DEFAULT_VIDEO_KEYFRAMES = 6;
const DEFAULT_VIDEO_MAX_WIDTH = 640;
const DEFAULT_VIDEO_JPEG_QUALITY = 0.72;
const DEFAULT_RECEIPT_MAX_DIM = 1280;
const DEFAULT_RECEIPT_JPEG_QUALITY = 0.74;

export function normalizeMediaMimeType(mimeType: string | undefined, fallback: string): string {
  const base = (mimeType || fallback).split(';')[0]?.trim().toLowerCase() || fallback;
  if (base === 'video/quicktime') return 'video/mov';
  if (base === 'audio/x-wav' || base === 'audio/wave') return 'audio/wav';
  if (base === 'audio/mp4' || base === 'audio/x-m4a') return 'audio/aac';
  return base;
}

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== 'string') {
        reject(new Error('ไม่สามารถอ่านไฟล์สื่อได้'));
        return;
      }
      const commaIndex = result.indexOf(',');
      resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result);
    };
    reader.onerror = () => reject(new Error(`อ่านไฟล์ ${file.name} ไม่สำเร็จ`));
    reader.readAsDataURL(file);
  });
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  const chunks: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    chunks.push(String.fromCharCode(...slice));
  }
  return btoa(chunks.join(''));
}

function writeAsciiString(view: DataView, offset: number, str: string): void {
  for (let i = 0; i < str.length; i += 1) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

function encodeMonoWav16Bit(
  audioBuffer: AudioBuffer,
  targetSampleRate = TARGET_AUDIO_SAMPLE_RATE,
  maxSeconds = DEFAULT_MAX_AUDIO_SECONDS,
): ArrayBuffer {
  const srcRate = audioBuffer.sampleRate;
  const channelCount = Math.max(1, audioBuffer.numberOfChannels);
  const maxSrcFrames = Math.min(audioBuffer.length, Math.floor(srcRate * maxSeconds));

  const channels: Float32Array[] = [];
  for (let c = 0; c < channelCount; c += 1) {
    channels.push(audioBuffer.getChannelData(c));
  }

  const ratio = srcRate / targetSampleRate;
  const outLength = Math.max(1, Math.floor(maxSrcFrames / ratio));
  const dataByteLength = outLength * 2;
  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);

  // Standard RIFF/WAVE header (PCM 16-bit mono)
  writeAsciiString(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeAsciiString(view, 8, 'WAVE');
  writeAsciiString(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // AudioFormat = PCM
  view.setUint16(22, 1, true); // NumChannels = 1 (mono)
  view.setUint32(24, targetSampleRate, true);
  view.setUint32(28, targetSampleRate * 2, true); // ByteRate
  view.setUint16(32, 2, true); // BlockAlign
  view.setUint16(34, 16, true); // BitsPerSample
  writeAsciiString(view, 36, 'data');
  view.setUint32(40, dataByteLength, true);

  let offset = 44;
  for (let i = 0; i < outLength; i += 1) {
    const srcPos = i * ratio;
    const idx0 = Math.min(maxSrcFrames - 1, Math.floor(srcPos));
    const idx1 = Math.min(maxSrcFrames - 1, idx0 + 1);
    const frac = srcPos - idx0;

    let sample = 0;
    for (let c = 0; c < channelCount; c += 1) {
      const ch = channels[c];
      const s0 = ch[idx0] ?? 0;
      const s1 = ch[idx1] ?? s0;
      sample += s0 + (s1 - s0) * frac;
    }
    sample /= channelCount;

    const clamped = Math.max(-1, Math.min(1, sample));
    const int16 = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
    view.setInt16(offset, int16, true);
    offset += 2;
  }

  return buffer;
}

async function extractAudioWavBase64(
  file: File,
  maxSeconds = DEFAULT_MAX_AUDIO_SECONDS,
): Promise<{ mimeType: 'audio/wav'; data: string } | null> {
  if (file.size === 0 || file.size > MAX_AUDIO_DECODE_BYTES) {
    return null;
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    return null;
  }

  let ctx: AudioContext | null = null;
  try {
    const arrayBuffer = await file.arrayBuffer();
    ctx = new AudioCtx();
    // Copy slice because decodeAudioData detaches the passed ArrayBuffer in Safari/Chrome
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
    if (!decoded || decoded.length === 0) {
      return null;
    }
    const wavBuffer = encodeMonoWav16Bit(decoded, TARGET_AUDIO_SAMPLE_RATE, maxSeconds);
    return {
      mimeType: 'audio/wav',
      data: arrayBufferToBase64(wavBuffer),
    };
  } catch {
    return null;
  } finally {
    if (ctx) {
      void ctx.close().catch(() => {});
    }
  }
}

export async function compressImageToJpegBase64(
  file: File,
  maxDimension = DEFAULT_RECEIPT_MAX_DIM,
  quality = DEFAULT_RECEIPT_JPEG_QUALITY,
): Promise<{ mimeType: string; data: string }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      const timer = window.setTimeout(() => reject(new Error('image_load_timeout')), 8000);
      el.onload = () => {
        window.clearTimeout(timer);
        resolve(el);
      };
      el.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error('image_load_error'));
      };
      el.src = objectUrl;
    });

    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (srcW <= 0 || srcH <= 0) {
      throw new Error('invalid_image_dimensions');
    }

    const scale = Math.min(1, maxDimension / Math.max(srcW, srcH));
    const dstW = Math.max(1, Math.round(srcW * scale));
    const dstH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = dstW;
    canvas.height = dstH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('canvas_unavailable');
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, dstW, dstH);
    ctx.drawImage(img, 0, 0, dstW, dstH);

    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx < 0) {
      throw new Error('canvas_encode_failed');
    }
    return {
      mimeType: 'image/jpeg',
      data: dataUrl.slice(commaIdx + 1),
    };
  } catch {
    const raw = await fileToBase64(file);
    return {
      mimeType: normalizeMediaMimeType(file.type, 'image/jpeg'),
      data: raw,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function waitForEvent(target: EventTarget, eventName: string, timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    const done = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      target.removeEventListener(eventName, onOk);
      target.removeEventListener('error', onErr);
      resolve(ok);
    };
    const onOk = () => done(true);
    const onErr = () => done(false);
    const timer = window.setTimeout(() => done(false), timeoutMs);
    target.addEventListener(eventName, onOk, { once: true });
    target.addEventListener('error', onErr, { once: true });
  });
}

async function extractVideoKeyframesBase64(
  file: File,
  maxFrames = DEFAULT_VIDEO_KEYFRAMES,
  maxWidth = DEFAULT_VIDEO_MAX_WIDTH,
  quality = DEFAULT_VIDEO_JPEG_QUALITY,
): Promise<Array<{ mimeType: 'image/jpeg'; data: string }>> {
  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = objectUrl;

  try {
    const metaReady = await waitForEvent(video, 'loadedmetadata', 8000);
    if (!metaReady || video.videoWidth <= 0 || video.videoHeight <= 0) {
      return [];
    }

    const scale = Math.min(1, maxWidth / Math.max(video.videoWidth, video.videoHeight));
    const dstW = Math.max(1, Math.round(video.videoWidth * scale));
    const dstH = Math.max(1, Math.round(video.videoHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = dstW;
    canvas.height = dstH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return [];
    }

    const duration = video.duration;
    let timestamps: number[];
    if (Number.isFinite(duration) && duration > 0.3) {
      const windowEnd = Math.min(duration, 18);
      const start = Math.min(0.15, windowEnd * 0.05);
      const end = Math.max(start, windowEnd - 0.15);
      timestamps = Array.from({ length: maxFrames }, (_, idx) => {
        if (maxFrames === 1) return start;
        return start + ((end - start) * idx) / (maxFrames - 1);
      });
    } else {
      // Fallback for WebM blobs without container duration metadata
      timestamps = [0.1, 1.1, 2.2, 3.3, 4.4, 5.4].slice(0, maxFrames);
    }

    const frames: Array<{ mimeType: 'image/jpeg'; data: string }> = [];
    let lastCapturedTime = -1;

    for (const targetTime of timestamps) {
      const seekPromise = waitForEvent(video, 'seeked', 2500);
      try {
        video.currentTime = targetTime;
      } catch {
        break;
      }
      const seeked = await seekPromise;
      if (!seeked && frames.length > 0) {
        break;
      }
      // Avoid duplicate frames if seeking past end of an unknown-duration clip
      if (lastCapturedTime >= 0 && Math.abs(video.currentTime - lastCapturedTime) < 0.05) {
        continue;
      }
      lastCapturedTime = video.currentTime;

      ctx.drawImage(video, 0, 0, dstW, dstH);
      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      const commaIdx = dataUrl.indexOf(',');
      if (commaIdx >= 0) {
        frames.push({
          mimeType: 'image/jpeg',
          data: dataUrl.slice(commaIdx + 1),
        });
      }
    }

    return frames;
  } finally {
    video.pause();
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(objectUrl);
  }
}

export interface PreparedProxyMedia {
  parts: InlineMediaPart[];
  compacted: boolean;
}

export async function prepareMediaPartsForProxy(
  label: string,
  file: File,
  preferCompact: boolean,
): Promise<PreparedProxyMedia> {
  const rawMime = (file.type || '').toLowerCase();
  const isImage = rawMime.startsWith('image/');
  const isAudio = rawMime.startsWith('audio/');

  if (isImage) {
    if (preferCompact || file.size > 300_000) {
      const compressed = await compressImageToJpegBase64(file);
      return {
        parts: [{ text: label }, { inlineData: compressed }],
        compacted: true,
      };
    }
    const base64 = await fileToBase64(file);
    return {
      parts: [
        { text: label },
        {
          inlineData: {
            mimeType: normalizeMediaMimeType(file.type, 'image/jpeg'),
            data: base64,
          },
        },
      ],
      compacted: false,
    };
  }

  if (isAudio) {
    if (!preferCompact && file.size <= 1_200_000) {
      const base64 = await fileToBase64(file);
      return {
        parts: [
          { text: label },
          {
            inlineData: {
              mimeType: normalizeMediaMimeType(file.type, 'audio/wav'),
              data: base64,
            },
          },
        ],
        compacted: false,
      };
    }
    const wav = await extractAudioWavBase64(file, DEFAULT_MAX_AUDIO_SECONDS);
    if (wav) {
      return {
        parts: [
          { text: `${label} (แปลงเป็นเสียง 16 kHz Mono สำหรับส่งผ่านเซิร์ฟเวอร์)` },
          { inlineData: wav },
        ],
        compacted: true,
      };
    }
    const base64 = await fileToBase64(file);
    return {
      parts: [
        { text: label },
        {
          inlineData: {
            mimeType: normalizeMediaMimeType(file.type, 'audio/wav'),
            data: base64,
          },
        },
      ],
      compacted: false,
    };
  }

  // Video file
  if (!preferCompact) {
    const base64 = await fileToBase64(file);
    return {
      parts: [
        { text: label },
        {
          inlineData: {
            mimeType: normalizeMediaMimeType(file.type, 'video/mp4'),
            data: base64,
          },
        },
      ],
      compacted: false,
    };
  }

  const [frames, audioWav] = await Promise.all([
    extractVideoKeyframesBase64(file, DEFAULT_VIDEO_KEYFRAMES, DEFAULT_VIDEO_MAX_WIDTH),
    extractAudioWavBase64(file, DEFAULT_MAX_AUDIO_SECONDS),
  ]);

  if (frames.length > 0 || audioWav) {
    const parts: InlineMediaPart[] = [
      {
        text: `${label} (บีบอัดอัตโนมัติจากคลิปขนาดใหญ่เป็นชุดภาพต่อเนื่อง ${frames.length} เฟรม${audioWav ? ' พร้อมแทร็กเสียงต้นฉบับ 16 kHz' : ''} เพื่อประมวลผลผ่านเซิร์ฟเวอร์ได้รวดเร็ว)`,
      },
    ];
    for (const frame of frames) {
      parts.push({ inlineData: frame });
    }
    if (audioWav) {
      parts.push({ inlineData: audioWav });
    }
    return { parts, compacted: true };
  }

  // Fallback if browser could not decode an exotic video container
  const base64 = await fileToBase64(file);
  return {
    parts: [
      { text: label },
      {
        inlineData: {
          mimeType: normalizeMediaMimeType(file.type, 'video/mp4'),
          data: base64,
        },
      },
    ],
    compacted: false,
  };
}
