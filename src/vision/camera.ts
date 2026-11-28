import { HudError } from '../core/errors';

const CAMERA_ERRORS: Record<string, string> = {
  NotAllowedError: 'CAM_DENIED',
  SecurityError: 'CAM_INSECURE_CTX',
  NotFoundError: 'CAM_NOT_FOUND',
  OverconstrainedError: 'CAM_NOT_FOUND',
  NotReadableError: 'CAM_BUSY',
  AbortError: 'CAM_ABORTED',
};

/**
 * Opens the rear (environment) camera at up to 720p and binds it to `video`.
 * Throws HudError with a HUD status code on any failure.
 */
export async function startCamera(video: HTMLVideoElement): Promise<MediaStream> {
  if (!window.isSecureContext) throw new HudError('CAM_INSECURE_CTX');
  if (!navigator.mediaDevices?.getUserMedia) throw new HudError('CAM_UNSUPPORTED');

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: { ideal: 'environment' },
        width: { ideal: 1280 },
        height: { ideal: 720 },
        frameRate: { ideal: 30 },
      },
    });
  } catch (err) {
    const name = err instanceof DOMException ? err.name : '';
    throw new HudError(CAMERA_ERRORS[name] ?? 'CAM_FAULT');
  }

  video.muted = true;
  video.playsInline = true;
  video.srcObject = stream;

  try {
    await video.play();
    if (video.videoWidth === 0) {
      await new Promise<void>((resolve, reject) => {
        const t = window.setTimeout(() => reject(new HudError('CAM_NO_FRAMES')), 4000);
        video.addEventListener(
          'loadeddata',
          () => {
            window.clearTimeout(t);
            resolve();
          },
          { once: true },
        );
      });
    }
  } catch (err) {
    stopCamera(stream);
    throw err instanceof HudError ? err : new HudError('CAM_PLAYBACK_FAIL');
  }
  return stream;
}

export function stopCamera(stream: MediaStream | null, video?: HTMLVideoElement | null): void {
  stream?.getTracks().forEach((t) => t.stop());
  if (video) video.srcObject = null;
}
