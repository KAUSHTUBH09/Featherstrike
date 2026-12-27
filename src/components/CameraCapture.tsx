import { useEffect, useRef, useState, ChangeEvent } from 'react';
import { Camera, RotateCcw, Upload, CheckCircle2, AlertCircle } from 'lucide-react';

interface CameraCaptureProps {
  value: string;
  onChange: (dataUrl: string) => void;
  theme?: 'light' | 'dark';
}

function compressImageToDataUrl(source: HTMLVideoElement | HTMLImageElement): string {
  const canvas = document.createElement('canvas');
  const targetSize = 240;
  canvas.width = targetSize;
  canvas.height = targetSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const srcW = source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
  const srcH = source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;
  const side = Math.min(srcW, srcH);
  const sx = (srcW - side) / 2;
  const sy = (srcH - side) / 2;

  ctx.fillStyle = '#06284a';
  ctx.fillRect(0, 0, targetSize, targetSize);
  ctx.drawImage(source, sx, sy, side, side, 0, 0, targetSize, targetSize);

  let quality = 0.72;
  let result = canvas.toDataURL('image/jpeg', quality);
  while (result.length > 55000 && quality > 0.3) {
    quality -= 0.1;
    result = canvas.toDataURL('image/jpeg', quality);
  }
  return result;
}

export function CameraCapture({ value, onChange, theme = 'light' }: CameraCaptureProps) {
  const isDark = theme === 'dark';
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');

  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => stopStream();
  }, []);

  const startCamera = async () => {
    setError('');
    setStarting(true);
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Live camera is not supported in this browser.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
    } catch (err) {
      const msg =
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'Camera permission was blocked. Allow camera access or upload a clear selfie below.'
          : 'Could not open your live camera. You can upload a clear headshot instead.';
      setError(msg);
      stopStream();
    } finally {
      setStarting(false);
    }
  };

  const captureFrame = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const dataUrl = compressImageToDataUrl(video);
    if (dataUrl) {
      onChange(dataUrl);
      stopStream();
    }
  };

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    if (!file.type.startsWith('image/')) {
      setError('Please choose a valid image file.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const dataUrl = compressImageToDataUrl(img);
        if (dataUrl) {
          onChange(dataUrl);
          stopStream();
        }
      };
      img.onerror = () => setError('Could not read the selected image.');
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
        <div
          className={`relative h-36 w-36 shrink-0 overflow-hidden rounded-2xl border-2 flex items-center justify-center ${
            isDark
              ? 'border-academy-lime/45 bg-[#030f22] shadow-[0_0_24px_rgba(216,255,62,0.12)]'
              : 'border-academy-blue/30 bg-academy-navy'
          }`}
        >
          <video
            ref={videoRef}
            playsInline
            muted
            className={`h-full w-full object-cover scale-x-[-1] ${cameraActive ? 'block' : 'hidden'}`}
          />
          {!cameraActive && value && (
            <img
              src={value}
              alt="Captured ID portrait"
              className="h-full w-full object-cover"
            />
          )}
          {!cameraActive && !value && (
            <div className="flex flex-col items-center gap-1.5 px-3 text-center text-sky-200/80">
              <Camera className="h-7 w-7" />
              <span className="text-[11px] font-medium">Live ID Photo</span>
            </div>
          )}
        </div>

        <div className="flex-1 space-y-2.5">
          <p className={`text-sm font-medium ${isDark ? 'text-white' : 'text-academy-navy'}`}>
            Capture your live photo for your digital Academy ID card
          </p>
          <p className={`text-xs ${isDark ? 'text-sky-200/75' : 'text-academy-muted'}`}>
            Center your face in good lighting. Your photo is resized and stored privately on your ID profile.
          </p>

          <div className="flex flex-wrap gap-2">
            {!cameraActive && (
              <button
                type="button"
                onClick={startCamera}
                disabled={starting}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition disabled:opacity-60 cursor-pointer ${
                  isDark
                    ? 'bg-academy-lime text-academy-navy hover:bg-lime-300'
                    : 'bg-academy-blue text-white hover:bg-blue-700'
                }`}
              >
                <Camera className="h-3.5 w-3.5" />
                {starting ? 'Opening camera...' : value ? 'Retake live photo' : 'Open live camera'}
              </button>
            )}

            {cameraActive && (
              <>
                <button
                  type="button"
                  onClick={captureFrame}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-academy-navy px-3.5 py-2 text-xs font-semibold text-academy-lime border border-academy-lime/40 transition hover:bg-slate-800 cursor-pointer"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Capture photo
                </button>
                <button
                  type="button"
                  onClick={stopStream}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                    isDark
                      ? 'border-white/20 bg-white/5 text-white hover:bg-white/10'
                      : 'border-sky-200 bg-white text-academy-navy hover:bg-sky-50'
                  }`}
                >
                  Cancel
                </button>
              </>
            )}

            {!cameraActive && value && (
              <button
                type="button"
                onClick={() => {
                  onChange('');
                  startCamera();
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                  isDark
                    ? 'border-white/20 bg-white/5 text-white hover:bg-white/10'
                    : 'border-sky-200 bg-white text-academy-navy hover:bg-sky-50'
                }`}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            )}

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                isDark
                  ? 'border-white/20 bg-white/5 text-sky-100 hover:border-academy-lime/60 hover:text-white'
                  : 'border-sky-200 bg-white text-academy-muted hover:border-academy-blue hover:text-academy-navy'
              }`}
            >
              <Upload className="h-3.5 w-3.5" />
              Upload photo
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="user"
              onChange={handleFileUpload}
              className="hidden"
            />
          </div>
        </div>
      </div>

      {error && (
        <div
          className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${
            isDark
              ? 'border-amber-400/35 bg-amber-500/15 text-amber-200'
              : 'border-amber-200 bg-amber-50 text-amber-900'
          }`}
        >
          <AlertCircle className={`h-4 w-4 shrink-0 mt-0.5 ${isDark ? 'text-amber-300' : 'text-amber-600'}`} />
          <span>{error}</span>
        </div>
      )}

      {value && !cameraActive && (
        <div
          className={`flex items-center gap-1.5 text-xs font-medium ${
            isDark ? 'text-emerald-300' : 'text-emerald-700'
          }`}
        >
          <CheckCircle2 className="h-4 w-4" />
          Live photo captured and ready for your Academy ID.
        </div>
      )}
    </div>
  );
}
