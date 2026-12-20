import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Eye,
  Loader2,
  Lock,
  MapPin,
  Mic,
  Play,
  ShieldCheck,
  Square,
  Sun,
  Timer,
  Trash2,
  Upload,
  Video,
} from 'lucide-react';

export type AudioCaptureMode = 'engine' | 'speech';

interface CaptureProof {
  source: 'live' | 'native_camera' | 'upload';
  capturedAtLabel: string;
  gpsLabel: string | null;
  audioMode: AudioCaptureMode;
}

interface VideoCaptureCardProps {
  title: string;
  description: string;
  file: File | null;
  onFileChange: (file: File | null) => void;
  accept: string;
  allowLiveRecord?: boolean;
  strictLiveOnly?: boolean;
  audioMode?: AudioCaptureMode;
  sampleLabel?: string;
  facingMode?: 'user' | 'environment';
}

type CameraPhase = 'idle' | 'opening' | 'countdown' | 'recording';
type LightingStatus = 'checking' | 'good' | 'dark' | 'bright';

const RECORD_DURATION_SECONDS = 6;
const COUNTDOWN_OPTIONS = [0, 3, 5, 10] as const;
const FIRST_FRAME_TIMEOUT_MS = 1200;
const RECORDER_TIMESLICE_MS = 250;
const LIVE_VIDEO_BITRATE_BPS = 650_000;
const ENGINE_AUDIO_BITRATE_BPS = 96_000;
const SPEECH_AUDIO_BITRATE_BPS = 64_000;

function playCountdownBeep(isStartTone = false): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = isStartTone ? 1174 : 784;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    const duration = isStartTone ? 0.22 : 0.1;
    osc.stop(ctx.currentTime + duration);
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, Math.ceil(duration * 1000) + 120);
  } catch {
    // Ignore audio beep failures (autoplay policies or unsupported devices)
  }
}

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(0)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatThaiTimestamp(date = new Date()): string {
  return date.toLocaleString('th-TH', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function pickSupportedMimeType(): string {
  if (
    typeof MediaRecorder === 'undefined' ||
    typeof MediaRecorder.isTypeSupported !== 'function'
  ) {
    return '';
  }
  const candidates = [
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=vp9,opus',
    'video/webm',
    'video/mp4;codecs=avc1,mp4a.40.2',
    'video/mp4',
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) ?? '';
}

function waitNextFrame(): Promise<void> {
  return new Promise((resolve) => {
    window.requestAnimationFrame(() => resolve());
  });
}

function buildAudioConstraints(audioMode: AudioCaptureMode): MediaTrackConstraints {
  if (audioMode === 'engine') {
    // Disable browser noise suppression/AGC so diesel engine revving, knock,
    // and injector acoustics are NOT filtered out as background noise.
    return {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
      channelCount: 1,
    };
  }
  // Keep noise suppression enabled for driver voice clarity & sobriety check.
  return {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
  };
}

function configureAndAttachVideo(videoEl: HTMLVideoElement, stream: MediaStream): void {
  // Set mute & inline properties AND HTML attributes before assigning srcObject
  // so Chrome/Edge/Safari/iOS WebKit allow immediate autoplay without audio echo.
  videoEl.defaultMuted = true;
  videoEl.muted = true;
  videoEl.volume = 0;
  videoEl.autoplay = true;
  videoEl.playsInline = true;
  videoEl.setAttribute('muted', '');
  videoEl.setAttribute('autoplay', '');
  videoEl.setAttribute('playsinline', 'true');
  videoEl.setAttribute('webkit-playsinline', 'true');

  if (videoEl.srcObject !== stream) {
    videoEl.srcObject = stream;
  }
}

async function ensureVideoPlaying(videoEl: HTMLVideoElement): Promise<'playing' | 'blocked'> {
  try {
    await videoEl.play();
    return 'playing';
  } catch (err) {
    if (err instanceof DOMException && err.name === 'NotAllowedError') {
      return 'blocked';
    }
    return 'playing';
  }
}

function waitForFirstFrame(videoEl: HTMLVideoElement, timeoutMs: number): Promise<boolean> {
  if (videoEl.readyState >= 2 && videoEl.videoWidth > 0) {
    return Promise.resolve(true);
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = (ready: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      videoEl.removeEventListener('loadeddata', onReady);
      videoEl.removeEventListener('canplay', onReady);
      videoEl.removeEventListener('playing', onReady);
      videoEl.removeEventListener('resize', onReady);
      resolve(ready);
    };

    const onReady = () => {
      if (videoEl.videoWidth > 0 || videoEl.readyState >= 2) {
        finish(true);
      }
    };

    const timer = window.setTimeout(() => {
      finish(videoEl.videoWidth > 0 && videoEl.readyState >= 2);
    }, timeoutMs);

    videoEl.addEventListener('loadeddata', onReady);
    videoEl.addEventListener('canplay', onReady);
    videoEl.addEventListener('playing', onReady);
    videoEl.addEventListener('resize', onReady);
  });
}

async function requestCameraStream(
  facingMode: 'user' | 'environment',
  audioMode: AudioCaptureMode,
): Promise<MediaStream> {
  try {
    return await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: facingMode },
        width: { ideal: 854 },
        height: { ideal: 480 },
        frameRate: { ideal: 20, max: 24 },
      },
      audio: buildAudioConstraints(audioMode),
    });
  } catch (err) {
    if (
      err instanceof DOMException &&
      (err.name === 'OverconstrainedError' || err.name === 'NotFoundError')
    ) {
      try {
        return await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facingMode } },
          audio: true,
        });
      } catch {
        return await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: true,
        });
      }
    }
    throw err;
  }
}

function requestOptionalGps(onResolved: (coordsLabel: string) => void): void {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return;
  try {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(4);
        const lng = pos.coords.longitude.toFixed(4);
        onResolved(`${lat}, ${lng}`);
      },
      () => {
        // Ignore denied/unavailable GPS so recording is never blocked
      },
      { enableHighAccuracy: false, timeout: 4500, maximumAge: 60000 },
    );
  } catch {
    // Ignore geolocation errors in restricted contexts
  }
}

export function VideoCaptureCard({
  title,
  description,
  file,
  onFileChange,
  accept,
  allowLiveRecord = true,
  strictLiveOnly = false,
  audioMode = 'speech',
  sampleLabel,
  facingMode = 'environment',
}: VideoCaptureCardProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const nativeCameraRef = useRef<HTMLInputElement>(null);
  const liveVideoRef = useRef<HTMLVideoElement>(null);
  const audioMeterBarRef = useRef<HTMLDivElement>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioRafRef = useRef<number | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const gpsLabelRef = useRef<string | null>(null);
  const mountedRef = useRef(true);
  const abortOpeningRef = useRef(false);
  const isStoppingRef = useRef(false);
  const stopFallbackTimerRef = useRef<number | null>(null);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [captureProof, setCaptureProof] = useState<CaptureProof | null>(null);
  const [cameraPhase, setCameraPhase] = useState<CameraPhase>('idle');
  const [isPreviewReady, setIsPreviewReady] = useState(false);
  const [needsPlayTap, setNeedsPlayTap] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [countdownDelay, setCountdownDelay] = useState<number>(
    audioMode === 'engine' ? 5 : 0,
  );
  const [countdownLeft, setCountdownLeft] = useState(0);
  const [recordError, setRecordError] = useState<string | null>(null);
  const [showGuide, setShowGuide] = useState(true);
  const [lightingStatus, setLightingStatus] = useState<LightingStatus>('checking');
  const guideCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const isCameraActive = cameraPhase !== 'idle';
  const audioBadgeText =
    audioMode === 'engine'
      ? 'Raw Engine Audio (ปิดตัดเสียงรบกวน)'
      : 'Speech Clarity (เปิดตัดเสียงรบกวน)';

  const stopAudioMeter = useCallback(() => {
    if (audioRafRef.current !== null) {
      window.cancelAnimationFrame(audioRafRef.current);
      audioRafRef.current = null;
    }
    if (audioMeterBarRef.current) {
      audioMeterBarRef.current.style.width = '0%';
    }
    if (audioCtxRef.current) {
      const ctx = audioCtxRef.current;
      audioCtxRef.current = null;
      void ctx.close().catch(() => {});
    }
  }, []);

  const startAudioMeter = useCallback(
    (stream: MediaStream) => {
      stopAudioMeter();
      if (stream.getAudioTracks().length === 0) return;

      try {
        const AudioCtx =
          window.AudioContext ||
          (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;

        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.65;
        source.connect(analyser);

        const data = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          if (!audioCtxRef.current) return;
          analyser.getByteTimeDomainData(data);
          let sumSq = 0;
          for (let i = 0; i < data.length; i += 1) {
            const norm = (data[i] - 128) / 128;
            sumSq += norm * norm;
          }
          const rms = Math.sqrt(sumSq / data.length);
          const levelPct = Math.min(100, Math.round(rms * 340));
          if (audioMeterBarRef.current) {
            audioMeterBarRef.current.style.width = `${Math.max(4, levelPct)}%`;
          }
          audioRafRef.current = window.requestAnimationFrame(tick);
        };
        if (ctx.state === 'suspended') {
          void ctx.resume().catch(() => {});
        }
        audioRafRef.current = window.requestAnimationFrame(tick);
      } catch {
        // Never block recording if WebAudio meter is unavailable on a device
      }
    },
    [stopAudioMeter],
  );

  const releaseMedia = useCallback(() => {
    if (stopFallbackTimerRef.current !== null) {
      window.clearTimeout(stopFallbackTimerRef.current);
      stopFallbackTimerRef.current = null;
    }
    stopAudioMeter();
    if (liveVideoRef.current) {
      liveVideoRef.current.pause();
      liveVideoRef.current.srcObject = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    recorderRef.current = null;
    isStoppingRef.current = false;
  }, [stopAudioMeter]);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      setCaptureProof(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  // StrictMode-safe mount/unmount lifecycle
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortOpeningRef.current = true;
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.ondataavailable = null;
        recorderRef.current.onstop = null;
        try {
          recorderRef.current.stop();
        } catch {
          // Ignore recorder stop errors during unmount
        }
      }
      releaseMedia();
    };
  }, [releaseMedia]);

  // Ensure live <video> stays attached & playing whenever the preview box is visible
  useEffect(() => {
    if (!isCameraActive) return;
    const videoEl = liveVideoRef.current;
    const stream = streamRef.current;
    if (!videoEl || !stream) return;

    configureAndAttachVideo(videoEl, stream);
    if (videoEl.paused) {
      void ensureVideoPlaying(videoEl).then((status) => {
        if (!mountedRef.current) return;
        if (status === 'blocked') {
          setNeedsPlayTap(true);
        }
      });
    }
  }, [isCameraActive, cameraPhase]);

  useEffect(() => {
    if (!isCameraActive || !isPreviewReady || !showGuide) {
      setLightingStatus('checking');
      return;
    }

    const measureFrameBrightness = () => {
      const videoEl = liveVideoRef.current;
      if (!videoEl || videoEl.readyState < 2 || videoEl.videoWidth === 0) return;

      try {
        if (!guideCanvasRef.current) {
          guideCanvasRef.current = document.createElement('canvas');
          guideCanvasRef.current.width = 32;
          guideCanvasRef.current.height = 18;
        }
        const ctx = guideCanvasRef.current.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;

        ctx.drawImage(videoEl, 0, 0, 32, 18);
        const pixels = ctx.getImageData(0, 0, 32, 18).data;
        let sumLuma = 0;
        const totalPixels = pixels.length / 4;
        for (let i = 0; i < pixels.length; i += 4) {
          sumLuma += 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];
        }
        const avgLuma = totalPixels > 0 ? sumLuma / totalPixels : 120;
        if (avgLuma < 52) setLightingStatus('dark');
        else if (avgLuma > 218) setLightingStatus('bright');
        else setLightingStatus('good');
      } catch {
        setLightingStatus('good');
      }
    };

    measureFrameBrightness();
    const timer = window.setInterval(measureFrameBrightness, 500);
    return () => window.clearInterval(timer);
  }, [isCameraActive, isPreviewReady, showGuide]);

  const stopRecording = useCallback(() => {
    if (isStoppingRef.current) return;
    abortOpeningRef.current = true;
    isStoppingRef.current = true;

    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        releaseMedia();
        if (mountedRef.current) {
          setCameraPhase('idle');
          setIsPreviewReady(false);
          setNeedsPlayTap(false);
        }
        return;
      }

      // Safety fallback in case a browser fails to emit onstop
      stopFallbackTimerRef.current = window.setTimeout(() => {
        releaseMedia();
        if (mountedRef.current) {
          setCameraPhase('idle');
          setIsPreviewReady(false);
          setNeedsPlayTap(false);
        }
      }, 800);
      return;
    }

    releaseMedia();
    if (mountedRef.current) {
      setCameraPhase('idle');
      setIsPreviewReady(false);
      setNeedsPlayTap(false);
      setCountdownLeft(0);
    }
  }, [releaseMedia]);

  const beginMediaRecorder = useCallback(() => {
    const stream = streamRef.current;
    if (!mountedRef.current || abortOpeningRef.current || !stream || recorderRef.current) return;

    playCountdownBeep(true);
    startAudioMeter(stream);

    const chunks: BlobPart[] = [];
    const preferredMime = pickSupportedMimeType();
    const recorderOptions: MediaRecorderOptions = {
      videoBitsPerSecond: LIVE_VIDEO_BITRATE_BPS,
      audioBitsPerSecond:
        audioMode === 'engine' ? ENGINE_AUDIO_BITRATE_BPS : SPEECH_AUDIO_BITRATE_BPS,
      ...(preferredMime ? { mimeType: preferredMime } : {}),
    };
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream, recorderOptions);
    } catch {
      recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);
    }
    recorderRef.current = recorder;

    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        chunks.push(event.data);
      }
    };

    recorder.onstop = () => {
      const outputType = recorder.mimeType || preferredMime || 'video/webm';
      const ext = outputType.includes('mp4') ? 'mp4' : 'webm';
      const blob = new Blob(chunks, { type: outputType });
      const proofSnapshot: CaptureProof = {
        source: 'live',
        capturedAtLabel: formatThaiTimestamp(new Date()),
        gpsLabel: gpsLabelRef.current,
        audioMode,
      };
      releaseMedia();

      if (!mountedRef.current) return;
      setCameraPhase('idle');
      setIsPreviewReady(false);
      setNeedsPlayTap(false);
      setCountdownLeft(0);

      if (blob.size > 0) {
        const recordedFile = new File(
          [blob],
          `recorded_${facingMode}_${Date.now()}.${ext}`,
          { type: outputType },
        );
        setCaptureProof(proofSnapshot);
        onFileChange(recordedFile);
      } else {
        setRecordError('ไม่สามารถบันทึกข้อมูลวิดีโอได้ กรุณาลองใหม่อีกครั้ง');
      }
    };

    setRecordSeconds(0);
    setCountdownLeft(0);
    setCameraPhase('recording');
    recorder.start(RECORDER_TIMESLICE_MS);

    // Re-kick <video>.play() after recorder.start() for Safari/WebKit & mobile browsers
    window.setTimeout(() => {
      if (!mountedRef.current || !streamRef.current || !liveVideoRef.current) return;
      const el = liveVideoRef.current;
      if (el.srcObject !== streamRef.current) {
        configureAndAttachVideo(el, streamRef.current);
      }
      if (el.paused) {
        void ensureVideoPlaying(el).then((status) => {
          if (mountedRef.current && status === 'blocked') {
            setNeedsPlayTap(true);
          }
        });
      }
      if (el.videoWidth > 0 && el.readyState >= 2) {
        setIsPreviewReady(true);
      }
    }, 200);
  }, [audioMode, facingMode, onFileChange, releaseMedia, startAudioMeter]);

  useEffect(() => {
    if (cameraPhase !== 'countdown') return;
    if (countdownLeft <= 0) {
      beginMediaRecorder();
      return;
    }
    playCountdownBeep(false);
    const timer = window.setTimeout(() => {
      setCountdownLeft((prev) => prev - 1);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [cameraPhase, countdownLeft, beginMediaRecorder]);

  useEffect(() => {
    if (cameraPhase !== 'recording') return;
    if (recordSeconds >= RECORD_DURATION_SECONDS) {
      stopRecording();
      return;
    }
    const timer = window.setTimeout(() => {
      setRecordSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [cameraPhase, recordSeconds, stopRecording]);

  const handleResumePreviewClick = async () => {
    const videoEl = liveVideoRef.current;
    if (!videoEl) return;
    if (streamRef.current) {
      configureAndAttachVideo(videoEl, streamRef.current);
    }
    const status = await ensureVideoPlaying(videoEl);
    if (mountedRef.current && status === 'playing') {
      setNeedsPlayTap(false);
      if (videoEl.videoWidth > 0) {
        setIsPreviewReady(true);
      }
    }
  };

  const handleVideoFrameReady = (videoEl: HTMLVideoElement) => {
    if (videoEl.paused && streamRef.current) {
      void videoEl.play().catch(() => {});
    }
    if (videoEl.videoWidth > 0 && videoEl.readyState >= 2) {
      setIsPreviewReady(true);
      setNeedsPlayTap(false);
    }
  };

  const startRecording = async () => {
    if (cameraPhase !== 'idle') return;
    setRecordError(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setRecordError(
        strictLiveOnly
          ? 'เบราว์เซอร์ไม่รองรับการบันทึกจากกล้องโดยตรง กรุณาเปิดผ่าน Safari/Chrome บน HTTPS'
          : 'เบราว์เซอร์ไม่รองรับการบันทึกจากกล้องโดยตรง กรุณาอัปโหลดไฟล์วิดีโอ',
      );
      return;
    }
    if (typeof MediaRecorder === 'undefined') {
      setRecordError('เบราว์เซอร์ไม่รองรับ MediaRecorder กรุณาใช้ปุ่มเปิดแอปกล้องหรืออัปโหลดไฟล์');
      return;
    }

    abortOpeningRef.current = false;
    isStoppingRef.current = false;
    gpsLabelRef.current = null;
    setIsPreviewReady(false);
    setNeedsPlayTap(false);
    setRecordSeconds(0);
    // Mount & display the <video> element BEFORE requesting/attaching the stream
    // so it is never display:none when srcObject and play() execute.
    setCameraPhase('opening');

    // Fetch optional GPS coordinates in parallel for anti-spoofing audit proof
    requestOptionalGps((coords) => {
      gpsLabelRef.current = coords;
    });

    try {
      const stream = await requestCameraStream(facingMode, audioMode);

      if (!mountedRef.current || abortOpeningRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        if (mountedRef.current) {
          setCameraPhase('idle');
          setIsPreviewReady(false);
        }
        return;
      }

      streamRef.current = stream;

      // Ensure React has committed and laid out the visible <video> at non-zero size
      await waitNextFrame();
      await waitNextFrame();

      if (!mountedRef.current || abortOpeningRef.current) {
        releaseMedia();
        if (mountedRef.current) {
          setCameraPhase('idle');
          setIsPreviewReady(false);
        }
        return;
      }

      const videoEl = liveVideoRef.current;
      if (videoEl) {
        configureAndAttachVideo(videoEl, stream);
        const playStatus = await ensureVideoPlaying(videoEl);
        if (mountedRef.current && playStatus === 'blocked') {
          setNeedsPlayTap(true);
        }

        // Wait briefly for the first camera frame before starting MediaRecorder
        // to avoid WebKit/iOS Safari black-preview stalls and webcam dark warmup frames.
        const hasFrame = await waitForFirstFrame(videoEl, FIRST_FRAME_TIMEOUT_MS);
        if (mountedRef.current && hasFrame) {
          setIsPreviewReady(true);
          setNeedsPlayTap(false);
        }
      }

      if (!mountedRef.current || abortOpeningRef.current) {
        releaseMedia();
        if (mountedRef.current) {
          setCameraPhase('idle');
          setIsPreviewReady(false);
        }
        return;
      }

      if (countdownDelay > 0) {
        setCountdownLeft(countdownDelay);
        setCameraPhase('countdown');
      } else {
        beginMediaRecorder();
      }
    } catch {
      releaseMedia();
      if (mountedRef.current) {
        setCameraPhase('idle');
        setIsPreviewReady(false);
        setNeedsPlayTap(false);
        setRecordError(
          strictLiveOnly
            ? 'ไม่สามารถเข้าถึงกล้องหรือไมโครโฟนได้ กรุณาอนุญาตสิทธิ์กล้องในเบราว์เซอร์'
            : 'ไม่สามารถเข้าถึงกล้องหรือไมโครโฟนได้ กรุณาเลือกไฟล์วิดีโอจากเครื่อง',
        );
      }
    }
  };

  const progressPercent = Math.min(100, (recordSeconds / RECORD_DURATION_SECONDS) * 100);

  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-semibold text-[var(--color-ink)]">{title}</h3>
            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--color-border)] bg-[var(--color-surface-subtle)] px-2 py-0.5 text-xs font-medium text-[var(--color-muted)]">
              <Mic className="h-3 w-3 text-[var(--color-accent)]" />
              <span>{audioBadgeText}</span>
            </span>
            {strictLiveOnly && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F4EE] px-2 py-0.5 text-xs font-semibold text-[#0F6E4F]">
                <Lock className="h-3 w-3" />
                <span>ถ่ายสดเท่านั้น</span>
              </span>
            )}
            <button
              type="button"
              aria-pressed={showGuide}
              onClick={() => setShowGuide((prev) => !prev)}
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium transition-colors ${
                showGuide
                  ? 'border-[#0F6E4F]/40 bg-[#E6F4EE] text-[#0F6E4F]'
                  : 'border-[var(--color-border)] bg-[var(--color-surface-subtle)] text-[var(--color-muted)]'
              }`}
            >
              <Eye className="h-3 w-3" />
              <span>{showGuide ? 'เปิดไกด์มุม/แสง' : 'ปิดไกด์มุม/แสง'}</span>
            </button>
          </div>
          <p className="mt-1 text-sm text-[var(--color-muted)]">{description}</p>
        </div>
        {file && !isCameraActive && (
          <button
            type="button"
            onClick={() => onFileChange(null)}
            className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-sm font-medium text-[#B42318] transition-colors hover:bg-[#FDECEB]"
          >
            <Trash2 className="h-4 w-4" />
            <span>ลบไฟล์</span>
          </button>
        )}
      </div>

      {isCameraActive && (
        <div className="mt-3 overflow-hidden rounded-lg border border-[var(--color-border)] bg-[#111C18]">
          <div className="relative aspect-video w-full bg-black">
            <video
              ref={liveVideoRef}
              autoPlay
              muted
              playsInline
              onLoadedMetadata={(e) => handleVideoFrameReady(e.currentTarget)}
              onLoadedData={(e) => handleVideoFrameReady(e.currentTarget)}
              onCanPlay={(e) => handleVideoFrameReady(e.currentTarget)}
              onPlaying={(e) => handleVideoFrameReady(e.currentTarget)}
              onResize={(e) => handleVideoFrameReady(e.currentTarget)}
              onTimeUpdate={(e) => {
                if (!isPreviewReady && e.currentTarget.videoWidth > 0) {
                  setIsPreviewReady(true);
                  setNeedsPlayTap(false);
                }
              }}
              style={{
                transform: facingMode === 'user' ? 'scaleX(-1) translateZ(0)' : 'translateZ(0)',
              }}
              className="h-full w-full object-cover"
            />

            {cameraPhase === 'recording' && (
              <div className="pointer-events-none absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-full bg-black/65 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur-xs">
                <span className="h-2 w-2 animate-pulse rounded-full bg-[#EF4444]" />
                <span className="tabular-nums">
                  REC {recordSeconds} / {RECORD_DURATION_SECONDS} วิ
                </span>
              </div>
            )}

            {showGuide && isPreviewReady && (
              <>
                <div
                  className={`pointer-events-none absolute top-2.5 right-2.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold backdrop-blur-xs ${
                    lightingStatus === 'good'
                      ? 'bg-[#0F6E4F]/85 text-white'
                      : lightingStatus === 'dark'
                        ? 'bg-[#B42318]/85 text-white'
                        : lightingStatus === 'bright'
                          ? 'bg-[#D97706]/90 text-white'
                          : 'bg-black/60 text-white'
                  }`}
                >
                  <Sun className="h-3.5 w-3.5" />
                  <span>
                    {lightingStatus === 'good'
                      ? 'แสงเหมาะสม พร้อมถ่าย'
                      : lightingStatus === 'dark'
                        ? 'แสงมืดเกินไป — เพิ่มแสง/เปิดไฟ'
                        : lightingStatus === 'bright'
                          ? 'ย้อนแสง/จ้าเกินไป — ปรับมุม'
                          : 'กำลังเช็กสภาพแสง...'}
                  </span>
                </div>

                <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
                  {facingMode === 'environment' ? (
                    <div className="flex h-3/4 w-4/5 flex-col items-center justify-end rounded-xl border-2 border-dashed border-[#34D399]/80 bg-black/10 p-2.5">
                      <span className="rounded bg-black/70 px-2.5 py-1 text-center text-[11px] font-medium text-[#A7F3D0]">
                        วางปลายท่อไอเสียในกรอบ · ระยะ 1–1.5 ม. เยื้อง 45°
                      </span>
                    </div>
                  ) : (
                    <div className="flex h-4/5 w-44 flex-col items-center justify-end rounded-full border-2 border-dashed border-[#93C5FD]/85 bg-black/10 p-2.5">
                      <span className="rounded bg-black/70 px-2 py-0.5 text-center text-[11px] font-medium text-[#DBEAFE]">
                        วางใบหน้าในกรอบ · มองกล้องตรง
                      </span>
                    </div>
                  )}
                </div>
              </>
            )}

            {(!isPreviewReady || cameraPhase === 'opening') && !needsPlayTap && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/55 text-sm text-white">
                <Loader2 className="h-6 w-6 animate-spin" />
                <span>กำลังเปิดภาพจากกล้อง...</span>
              </div>
            )}

            {cameraPhase === 'countdown' && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/45 text-white">
                <div className="flex h-24 w-24 items-center justify-center rounded-full border-4 border-white/85 bg-[#0F6E4F]/85 text-6xl font-bold tabular-nums shadow-lg">
                  {countdownLeft}
                </div>
                <span className="mt-3 rounded-full bg-black/65 px-3 py-1 text-sm font-medium">
                  {audioMode === 'engine'
                    ? `วางมือถือแล้วเตรียมเร่งเครื่องใน ${countdownLeft} วินาที...`
                    : `เตรียมพูดยืนยันตัวตนใน ${countdownLeft} วินาที...`}
                </span>
              </div>
            )}

            {needsPlayTap && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/60">
                <button
                  type="button"
                  onClick={handleResumePreviewClick}
                  className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[var(--color-accent-hover)]"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>แตะเพื่อแสดงภาพกล้อง</span>
                </button>
              </div>
            )}
          </div>

          {cameraPhase === 'recording' && (
            <div className="h-1 w-full bg-white/15">
              <div
                className="h-full bg-[#EF4444] transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm text-white">
            <div className="flex flex-wrap items-center gap-3">
              <span className="tabular-nums">
                {cameraPhase === 'opening'
                  ? 'กำลังเตรียมกล้องและไมโครโฟน...'
                  : cameraPhase === 'countdown'
                    ? `นับถอยหลังเริ่มถ่าย ${countdownLeft} วินาที`
                    : `กำลังบันทึกวิดีโอ ${recordSeconds} / ${RECORD_DURATION_SECONDS} วินาที`}
              </span>
              {cameraPhase === 'recording' && (
                <div
                  className="inline-flex items-center gap-1.5 text-xs text-[#A7F3D0]"
                  aria-label="ระดับเสียงไมโครโฟน"
                >
                  <Mic className="h-3.5 w-3.5" />
                  <div className="h-2 w-16 overflow-hidden rounded-full bg-white/20">
                    <div
                      ref={audioMeterBarRef}
                      className="h-full rounded-full bg-[#34D399] transition-[width] duration-75"
                      style={{ width: '4%' }}
                    />
                  </div>
                </div>
              )}
            </div>
            <div className="flex items-center gap-2">
              {cameraPhase === 'countdown' && (
                <button
                  type="button"
                  onClick={beginMediaRecorder}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[var(--color-accent)] px-3 py-1 text-sm font-medium text-white transition-colors hover:bg-[var(--color-accent-hover)]"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>เริ่มทันที</span>
                </button>
              )}
              <button
                type="button"
                onClick={stopRecording}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#B42318] px-3 py-1 text-sm font-medium text-white transition-colors hover:bg-[#911C13]"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                <span>
                  {cameraPhase === 'opening' || cameraPhase === 'countdown'
                    ? 'ยกเลิก'
                    : 'หยุดบันทึก'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {!isCameraActive &&
        (previewUrl && file ? (
          <div className="mt-3 overflow-hidden rounded-lg border border-[var(--color-border)] bg-[#111C18]">
            <video
              src={previewUrl}
              controls
              playsInline
              className="aspect-video w-full bg-black object-contain"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 bg-[var(--color-surface-subtle)] px-3 py-2 text-sm text-[var(--color-ink)]">
              <span className="truncate font-medium">{file.name}</span>
              <span className="shrink-0 text-[var(--color-muted)] tabular-nums">
                {formatSize(file.size)}
              </span>
            </div>
            {captureProof && captureProof.source !== 'upload' && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[var(--color-border)] bg-[#E6F4EE] px-3 py-1.5 text-xs font-medium text-[#0F6E4F]">
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>
                    {captureProof.source === 'live'
                      ? 'ยืนยันถ่ายสดจากกล้อง'
                      : 'ถ่ายจากแอปกล้องมือถือ'}
                    {' · '}
                    {captureProof.capturedAtLabel}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1 text-[#1B6B50]">
                  <MapPin className="h-3.5 w-3.5" />
                  <span>
                    {captureProof.gpsLabel
                      ? `GPS ${captureProof.gpsLabel}`
                      : 'ไม่ได้เปิดแชร์พิกัด GPS'}
                  </span>
                </span>
              </div>
            )}
            {strictLiveOnly && (!captureProof || captureProof.source === 'upload') && (
              <div className="flex items-center gap-1.5 border-t border-[#F6D5A7] bg-[#FEF3E2] px-3 py-1.5 text-xs font-medium text-[#A15C07]">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>
                  ไฟล์นี้มาจากการอัปโหลดในโหมดทดสอบ — ในโหมดใช้งานจริงแนะนำให้ลบแล้วกดถ่ายสด 6 วินาทีเพื่อป้องกันการสวมคลิปเก่า
                </span>
              </div>
            )}
          </div>
        ) : (
          <div
            onDragOver={(e) => {
              if (!strictLiveOnly) e.preventDefault();
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (strictLiveOnly) return;
              const dropped = e.dataTransfer.files?.[0];
              if (dropped) {
                setCaptureProof({
                  source: 'upload',
                  capturedAtLabel: formatThaiTimestamp(new Date()),
                  gpsLabel: null,
                  audioMode,
                });
                onFileChange(dropped);
              }
            }}
            className="mt-3 flex flex-col items-center justify-center rounded-lg border border-dashed border-[var(--color-border)] bg-[var(--color-surface-subtle)]/65 px-4 py-6 text-center"
          >
            {strictLiveOnly ? (
              <ShieldCheck className="h-7 w-7 text-[var(--color-accent)]" />
            ) : (
              <Video className="h-7 w-7 text-[var(--color-accent)]" />
            )}
            <p className="mt-2 text-sm font-medium text-[var(--color-ink)]">
              {strictLiveOnly
                ? 'โหมดป้องกันการโกง: ปิดการอัปโหลดไฟล์เก่า บังคับถ่ายสดจากกล้องเท่านั้น'
                : 'ลากไฟล์วิดีโอมาวางที่นี่ หรือเลือกจากเครื่อง'}
            </p>
            {strictLiveOnly ? (
              <p className="mt-1 text-xs text-[var(--color-muted)]">
                ระบบจะฝังเวลาปัจจุบัน (Timestamp) และพิกัด GPS เพื่อเทียบกับใบเสร็จน้ำมันอัตโนมัติ
              </p>
            ) : (
              sampleLabel && (
                <p className="mt-1 text-sm text-[var(--color-muted)]">
                  ไฟล์ตัวอย่างพร้อมใช้เมื่อกดทดสอบจำลอง: {sampleLabel}
                </p>
              )
            )}
            {allowLiveRecord && (
              <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5 text-xs">
                <span className="inline-flex items-center gap-1 font-medium text-[var(--color-muted)]">
                  <Timer className="h-3.5 w-3.5 text-[var(--color-accent)]" />
                  <span>นับถอยหลังก่อนถ่าย:</span>
                </span>
                {COUNTDOWN_OPTIONS.map((sec) => {
                  const selected = countdownDelay === sec;
                  return (
                    <button
                      key={sec}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setCountdownDelay(sec)}
                      className={`rounded-full border px-2.5 py-0.5 font-medium transition-colors ${
                        selected
                          ? 'border-[var(--color-accent)] bg-[#E6F4EE] text-[#0F6E4F]'
                          : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-muted)] hover:text-[var(--color-ink)]'
                      }`}
                    >
                      {sec === 0 ? 'ถ่ายทันที' : `${sec} วิ`}
                    </button>
                  );
                })}
              </div>
            )}
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              {!strictLiveOnly && (
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-2 text-sm font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-surface-subtle)]"
                >
                  <Upload className="h-4 w-4" />
                  <span>อัปโหลดไฟล์ .mp4</span>
                </button>
              )}
              {allowLiveRecord && (
                <>
                  <button
                    type="button"
                    onClick={startRecording}
                    className={
                      strictLiveOnly
                        ? 'inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--color-accent-hover)]'
                        : 'inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-2 text-sm font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-surface-subtle)]'
                    }
                  >
                    <Camera className="h-4 w-4" />
                    <span>ถ่ายคลิปสด 6 วินาที</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      gpsLabelRef.current = null;
                      requestOptionalGps((coords) => {
                        gpsLabelRef.current = coords;
                      });
                      nativeCameraRef.current?.click();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-2 text-sm font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-surface-subtle)] md:hidden"
                  >
                    <Camera className="h-4 w-4" />
                    <span>เปิดแอปกล้องมือถือ</span>
                  </button>
                </>
              )}
            </div>
          </div>
        ))}

      {recordError && (
        <p className="mt-2 text-sm text-[#B42318]" role="alert">
          {recordError}
        </p>
      )}

      {!strictLiveOnly && (
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          onChange={(e) => {
            const picked = e.target.files?.[0] ?? null;
            if (picked) {
              setCaptureProof({
                source: 'upload',
                capturedAtLabel: formatThaiTimestamp(new Date()),
                gpsLabel: null,
                audioMode,
              });
            }
            onFileChange(picked);
            e.target.value = '';
          }}
          className="hidden"
        />
      )}
      {allowLiveRecord && (
        <input
          ref={nativeCameraRef}
          type="file"
          accept="video/*"
          capture={facingMode}
          onChange={(e) => {
            const picked = e.target.files?.[0] ?? null;
            if (picked) {
              setCaptureProof({
                source: 'native_camera',
                capturedAtLabel: formatThaiTimestamp(new Date()),
                gpsLabel: gpsLabelRef.current,
                audioMode,
              });
            }
            onFileChange(picked);
            e.target.value = '';
          }}
          className="hidden"
        />
      )}
    </div>
  );
}
