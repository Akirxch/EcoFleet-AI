import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Loader2, Play, Square, Trash2, Upload, Video } from 'lucide-react';

interface VideoCaptureCardProps {
  title: string;
  description: string;
  file: File | null;
  onFileChange: (file: File | null) => void;
  accept: string;
  allowLiveRecord?: boolean;
  sampleLabel?: string;
  facingMode?: 'user' | 'environment';
}

type CameraPhase = 'idle' | 'opening' | 'recording';

const RECORD_DURATION_SECONDS = 6;
const FIRST_FRAME_TIMEOUT_MS = 1200;
const RECORDER_TIMESLICE_MS = 250;

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(0)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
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
): Promise<MediaStream> {
  try {
    return await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: facingMode },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
      audio: true,
    });
  } catch (err) {
    // Fallback if preferred resolution or facingMode is unsupported on this device
    if (
      err instanceof DOMException &&
      (err.name === 'OverconstrainedError' || err.name === 'NotFoundError')
    ) {
      return await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      });
    }
    throw err;
  }
}

export function VideoCaptureCard({
  title,
  description,
  file,
  onFileChange,
  accept,
  allowLiveRecord = true,
  sampleLabel,
  facingMode = 'environment',
}: VideoCaptureCardProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const nativeCameraRef = useRef<HTMLInputElement>(null);
  const liveVideoRef = useRef<HTMLVideoElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mountedRef = useRef(true);
  const abortOpeningRef = useRef(false);
  const isStoppingRef = useRef(false);
  const stopFallbackTimerRef = useRef<number | null>(null);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [cameraPhase, setCameraPhase] = useState<CameraPhase>('idle');
  const [isPreviewReady, setIsPreviewReady] = useState(false);
  const [needsPlayTap, setNeedsPlayTap] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [recordError, setRecordError] = useState<string | null>(null);

  const isCameraActive = cameraPhase !== 'idle';

  const releaseMedia = useCallback(() => {
    if (stopFallbackTimerRef.current !== null) {
      window.clearTimeout(stopFallbackTimerRef.current);
      stopFallbackTimerRef.current = null;
    }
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
  }, []);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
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
    }
  }, [releaseMedia]);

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
      setRecordError('เบราว์เซอร์ไม่รองรับการบันทึกจากกล้องโดยตรง กรุณาอัปโหลดไฟล์วิดีโอ');
      return;
    }
    if (typeof MediaRecorder === 'undefined') {
      setRecordError('เบราว์เซอร์ไม่รองรับ MediaRecorder กรุณาใช้ปุ่มเปิดแอปกล้องหรืออัปโหลดไฟล์');
      return;
    }

    abortOpeningRef.current = false;
    isStoppingRef.current = false;
    setIsPreviewReady(false);
    setNeedsPlayTap(false);
    setRecordSeconds(0);
    // Mount & display the <video> element BEFORE requesting/attaching the stream
    // so it is never display:none when srcObject and play() execute.
    setCameraPhase('opening');

    try {
      const stream = await requestCameraStream(facingMode);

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

      const chunks: BlobPart[] = [];
      const preferredMime = pickSupportedMimeType();
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);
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
        releaseMedia();

        if (!mountedRef.current) return;
        setCameraPhase('idle');
        setIsPreviewReady(false);
        setNeedsPlayTap(false);

        if (blob.size > 0) {
          const recordedFile = new File(
            [blob],
            `recorded_${facingMode}_${Date.now()}.${ext}`,
            { type: outputType },
          );
          onFileChange(recordedFile);
        } else {
          setRecordError('ไม่สามารถบันทึกข้อมูลวิดีโอได้ กรุณาลองใหม่อีกครั้ง');
        }
      };

      setRecordSeconds(0);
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
    } catch {
      releaseMedia();
      if (mountedRef.current) {
        setCameraPhase('idle');
        setIsPreviewReady(false);
        setNeedsPlayTap(false);
        setRecordError('ไม่สามารถเข้าถึงกล้องหรือไมโครโฟนได้ กรุณาเลือกไฟล์วิดีโอจากเครื่อง');
      }
    }
  };

  const progressPercent = Math.min(100, (recordSeconds / RECORD_DURATION_SECONDS) * 100);

  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-[var(--color-ink)]">{title}</h3>
          <p className="mt-0.5 text-sm text-[var(--color-muted)]">{description}</p>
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

            {(!isPreviewReady || cameraPhase === 'opening') && !needsPlayTap && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/55 text-sm text-white">
                <Loader2 className="h-6 w-6 animate-spin" />
                <span>กำลังเปิดภาพจากกล้อง...</span>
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

          <div className="flex items-center justify-between px-3 py-2 text-sm text-white">
            <span className="tabular-nums">
              {cameraPhase === 'opening'
                ? 'กำลังเตรียมกล้องและไมโครโฟน...'
                : `กำลังบันทึกวิดีโอ ${recordSeconds} / ${RECORD_DURATION_SECONDS} วินาที`}
            </span>
            <button
              type="button"
              onClick={stopRecording}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#B42318] px-3 py-1 text-sm font-medium text-white transition-colors hover:bg-[#911C13]"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              <span>{cameraPhase === 'opening' ? 'ยกเลิก' : 'หยุดบันทึก'}</span>
            </button>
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
            <div className="flex items-center justify-between bg-[var(--color-surface-subtle)] px-3 py-2 text-sm text-[var(--color-ink)]">
              <span className="truncate font-medium">{file.name}</span>
              <span className="shrink-0 pl-2 text-[var(--color-muted)] tabular-nums">
                {formatSize(file.size)}
              </span>
            </div>
          </div>
        ) : (
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const dropped = e.dataTransfer.files?.[0];
              if (dropped) onFileChange(dropped);
            }}
            className="mt-3 flex flex-col items-center justify-center rounded-lg border border-dashed border-[var(--color-border)] bg-[var(--color-surface-subtle)]/65 px-4 py-6 text-center"
          >
            <Video className="h-7 w-7 text-[var(--color-accent)]" />
            <p className="mt-2 text-sm font-medium text-[var(--color-ink)]">
              ลากไฟล์วิดีโอมาวางที่นี่ หรือเลือกจากเครื่อง
            </p>
            {sampleLabel && (
              <p className="mt-1 text-sm text-[var(--color-muted)]">
                ไฟล์ตัวอย่างพร้อมใช้เมื่อกดทดสอบจำลอง: {sampleLabel}
              </p>
            )}
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-2 text-sm font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-surface-subtle)]"
              >
                <Upload className="h-4 w-4" />
                <span>อัปโหลดไฟล์ .mp4</span>
              </button>
              {allowLiveRecord && (
                <>
                  <button
                    type="button"
                    onClick={startRecording}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-2 text-sm font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-surface-subtle)]"
                  >
                    <Camera className="h-4 w-4" />
                    <span>ถ่ายคลิป 6 วินาที</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => nativeCameraRef.current?.click()}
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

      <input
        ref={inputRef}
        type="file"
        accept={accept}
        onChange={(e) => {
          const picked = e.target.files?.[0] ?? null;
          onFileChange(picked);
          e.target.value = '';
        }}
        className="hidden"
      />
      {allowLiveRecord && (
        <input
          ref={nativeCameraRef}
          type="file"
          accept="video/*"
          capture={facingMode}
          onChange={(e) => {
            const picked = e.target.files?.[0] ?? null;
            onFileChange(picked);
            e.target.value = '';
          }}
          className="hidden"
        />
      )}
    </div>
  );
}
