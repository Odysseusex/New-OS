"use client";

import { useEffect, useRef, useState } from "react";
import { Flashlight, X } from "lucide-react";

// The phone's camera instead of the till's scanner: the customer's QR, a product's barcode, our own labels, a gift
// certificate. It hands over the digits exactly as the scanner would type them. The reader (zxing, WebAssembly, served
// by us) loads only when the camera is first opened; iPhones have no reader of their own in the browser.
const SCAN_EVERY_MS = 120;
// The same code counts again only after it has been out of sight this long: one product held in view is one product.
const SAME_CODE_REST_MS = 1300;

let reader: Promise<(image: ImageData) => Promise<string | null>> | null = null;
function loadReader() {
  reader ??= import("zxing-wasm/reader")
    .then(async ({ prepareZXingModule, readBarcodes }) => {
      const wasm = new URL("zxing-wasm/reader/zxing_reader.wasm", import.meta.url).href;
      await prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? wasm : prefix + path) }, fireImmediately: true });
      return async (image: ImageData) => {
        const found = await readBarcodes(image, {
          formats: ["QRCode", "EAN13", "EAN8", "UPCA", "Code128"],
          tryHarder: true,
          maxNumberOfSymbols: 1,
        });
        return found.find((r) => r.isValid && r.text)?.text ?? null;
      };
    })
    .catch((err) => {
      reader = null; // the next opening tries again
      throw err;
    });
  return reader;
}

function beep() {
  navigator.vibrate?.(40);
  try {
    const ctx = new AudioContext();
    const tone = ctx.createOscillator();
    const volume = ctx.createGain();
    tone.frequency.value = 1400;
    volume.gain.value = 0.12;
    tone.connect(volume).connect(ctx.destination);
    tone.start();
    tone.stop(ctx.currentTime + 0.08);
    tone.onended = () => void ctx.close();
  } catch {
    // No sound: the line under the picture says what was read.
  }
}

function cameraProblem(err: unknown): string {
  const name = err instanceof DOMException ? err.name : "";
  if (name === "NotAllowedError") return "Нет доступа к камере. Разрешите её для этого сайта в настройках браузера и откройте ещё раз.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "Камера на этом устройстве не найдена.";
  if (name === "NotReadableError") return "Камера занята другой программой. Закройте её и попробуйте ещё раз.";
  return "Не удалось включить камеру. Проверьте интернет и попробуйте ещё раз.";
}

export function CameraScan({ onCode, onClose, children }: { onCode: (code: string) => void; onClose: () => void; children?: React.ReactNode }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const onCodeRef = useRef(onCode);
  onCodeRef.current = onCode;
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [torch, setTorch] = useState<boolean | null>(null); // null = this camera has no light
  const [hit, setHit] = useState(false);

  useEffect(() => {
    let alive = true;
    let timer = 0;
    let stream: MediaStream | null = null;
    const canvas = document.createElement("canvas");
    const last = { code: "", at: 0 };
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new DOMException("", "NotFoundError");
        const loading = loadReader();
        // A failed download is reported below, after the camera: not as an unhandled error meanwhile.
        loading.catch(() => undefined);
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
        });
        const video = videoRef.current;
        if (!alive || !video) return stream.getTracks().forEach((t) => t.stop());
        const track = stream.getVideoTracks()[0];
        trackRef.current = track;
        if ((track.getCapabilities?.() as { torch?: boolean } | undefined)?.torch) setTorch(false);
        video.srcObject = stream;
        await video.play();
        const read = await loading;
        if (!alive) return;
        setReady(true);
        const context = canvas.getContext("2d", { willReadFrequently: true })!;
        const look = async () => {
          if (!alive) return;
          try {
            if (video.videoWidth > 0 && document.visibilityState === "visible") {
              const scale = Math.min(1, 1000 / Math.max(video.videoWidth, video.videoHeight));
              canvas.width = Math.round(video.videoWidth * scale);
              canvas.height = Math.round(video.videoHeight * scale);
              context.drawImage(video, 0, 0, canvas.width, canvas.height);
              const code = await read(context.getImageData(0, 0, canvas.width, canvas.height));
              if (code && alive) {
                const now = Date.now();
                const fresh = code !== last.code || now - last.at > SAME_CODE_REST_MS;
                last.code = code;
                last.at = now;
                if (fresh) {
                  beep();
                  setHit(true);
                  window.setTimeout(() => alive && setHit(false), 350);
                  onCodeRef.current(code);
                }
              }
            }
          } catch {
            // One unreadable frame: the next one is along in a moment.
          }
          if (alive) timer = window.setTimeout(look, SCAN_EVERY_MS);
        };
        look();
      } catch (err) {
        if (alive) setProblem(cameraProblem(err));
      }
    })();
    return () => {
      alive = false;
      window.clearTimeout(timer);
      trackRef.current = null;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return (
    <div className="fixed inset-0 z-40 flex touch-manipulation flex-col bg-black text-white print:hidden">
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <video ref={videoRef} playsInline muted autoPlay className="absolute inset-0 h-full w-full object-cover" />
        {!problem && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-5">
            <div
              className="h-56 w-72 max-w-[85vw] rounded-3xl border-4 transition-colors"
              style={{ borderColor: hit ? "#34d399" : "rgba(255,255,255,0.9)", boxShadow: "0 0 0 200vmax rgba(0,0,0,0.45)" }}
            />
            <p className="relative rounded-full bg-black px-4 py-2 text-base font-medium">{ready ? "QR клиента или штрихкод товара" : "Включаю камеру…"}</p>
          </div>
        )}
        {problem && <p className="absolute inset-x-6 top-1/3 rounded-2xl bg-white px-5 py-4 text-center text-base font-medium text-black">{problem}</p>}
        <button
          type="button"
          onClick={onClose}
          aria-label="Закрыть камеру"
          className="absolute left-4 flex h-12 w-12 items-center justify-center rounded-full bg-black"
          style={{ top: "calc(1rem + env(safe-area-inset-top))" }}
        >
          <X className="h-6 w-6" />
        </button>
        {torch !== null && (
          <button
            type="button"
            aria-label="Фонарик"
            onClick={() => {
              const next = !torch;
              trackRef.current
                ?.applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] })
                .then(() => setTorch(next))
                .catch(() => undefined);
            }}
            className={`absolute right-4 flex h-12 w-12 items-center justify-center rounded-full ${torch ? "bg-white text-black" : "bg-black"}`}
            style={{ top: "calc(1rem + env(safe-area-inset-top))" }}
          >
            <Flashlight className="h-6 w-6" />
          </button>
        )}
      </div>
      {children}
    </div>
  );
}
