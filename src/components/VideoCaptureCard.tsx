import { useEffect, useRef, useState } from 'react';
import { Camera, Square, Trash2, Upload, Video } from 'lucide-react';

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

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(0)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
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

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [recordError, setRecordError] = useState<string | null>(null);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  useEffect(() => {
    if (!isRecording) return;
    if (recordSeconds >= 6) {
      stopRecording();
      return;
    }
    const timer = window.setTimeout(() => {
      setRecordSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [isRecording, recordSeconds]);

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    if (liveVideoRef.current) {
      liveVideoRef.current.pause();
      liveVideoRef.current.srcObject = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setIsRecording(false);
  };

  const startRecording = async () => {
    setRecordError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setRecordError('เบราว์เซอร์ไม่รองรับการบันทึกจากกล้องโดยตรง กรุณาอัปโหลดไฟล์วิดีโอ');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode },
        audio: true,
      });
      streamRef.current = stream;

      if (liveVideoRef.current) {
        const videoEl = liveVideoRef.current;
        videoEl.muted = true;
        videoEl.playsInline = true;
        videoEl.setAttribute('playsinline', 'true');
        videoEl.setAttribute('webkit-playsinline', 'true');
        videoEl.srcObject = new MediaStream(stream.getVideoTracks());
        videoEl.play().catch(() => {});
      }

      const chunks: BlobPart[] = [];
      const preferredMime = MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
        ? 'video/webm;codecs=vp8,opus'
        : MediaRecorder.isTypeSupported('video/webm')
          ? 'video/webm'
          : '';

      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      };

      recorder.onstop = () => {
        const outputType = recorder.mimeType || preferredMime || 'video/webm';
        const ext = outputType.includes('mp4') ? 'mp4' : 'webm';
        const blob = new Blob(chunks, { type: outputType });
        const recordedFile = new File(
          [blob],
          `recorded_${facingMode}_${Date.now()}.${ext}`,
          { type: outputType },
        );
        onFileChange(recordedFile);
      };

      setRecordSeconds(0);
      setIsRecording(true);
      recorder.start();
    } catch {
      setRecordError('ไม่สามารถเข้าถึงกล้องหรือไมโครโฟนได้ กรุณาเลือกไฟล์วิดีโอจากเครื่อง');
    }
  };

  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-[var(--color-ink)]">{title}</h3>
          <p className="mt-0.5 text-sm text-[var(--color-muted)]">{description}</p>
        </div>
        {file && (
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

      <div
        className={
          isRecording
            ? 'mt-3 overflow-hidden rounded-lg border border-[var(--color-border)] bg-[#111C18]'
            : 'hidden'
        }
      >
        <video
          ref={liveVideoRef}
          autoPlay
          muted
          playsInline
          onLoadedMetadata={(e) => {
            e.currentTarget.play().catch(() => {});
          }}
          className="aspect-video w-full bg-black object-cover"
        />
        <div className="flex items-center justify-between px-3 py-2 text-sm text-white">
          <span className="tabular-nums">กำลังบันทึกวิดีโอ {recordSeconds} / 6 วินาที</span>
          <button
            type="button"
            onClick={stopRecording}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#B42318] px-3 py-1 text-sm font-medium text-white transition-colors hover:bg-[#911C13]"
          >
            <Square className="h-3.5 w-3.5 fill-current" />
            <span>หยุดบันทึก</span>
          </button>
        </div>
      </div>

      {!isRecording && previewUrl && file ? (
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
      )}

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
