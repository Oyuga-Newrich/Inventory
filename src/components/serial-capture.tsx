"use client";

import { flushSync } from "react-dom";
import { useEffect, useRef, useState } from "react";
import { inputClass } from "@/components/ui";
import { codesFromScan } from "@/lib/form";

const MAX_SERIALS = 200;
const MAX_LENGTH = 64;

type NativeDetector = {
  detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]>;
};

async function nativeBarcodeDetector(): Promise<NativeDetector | null> {
  const Detector = (
    window as Window & {
      BarcodeDetector?: {
        new (options?: { formats?: string[] }): NativeDetector;
        getSupportedFormats?: () => Promise<string[]>;
      };
    }
  ).BarcodeDetector;
  if (!Detector) return null;
  const wanted = [
    "code_128",
    "code_39",
    "code_93",
    "qr_code",
    "data_matrix",
    "pdf417",
    "itf",
    "codabar",
    "ean_13",
    "ean_8",
    "upc_a",
    "upc_e",
    "aztec",
  ];
  try {
    const supported = Detector.getSupportedFormats ? await Detector.getSupportedFormats() : wanted;
    const formats = wanted.filter((format) => supported.includes(format));
    if (formats.length === 0) return null;
    return new Detector({ formats: formats.length > 0 ? formats : wanted });
  } catch {
    return null;
  }
}

export function SerialCapture() {
  const [serials, setSerials] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [notice, setNotice] = useState("");
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const videoRef = useRef<HTMLVideoElement>(null);
  const controlsRef = useRef<{ stop: () => void } | null>(null);
  const readerMod = useRef<{
    browser: typeof import("@zxing/browser");
    library: typeof import("@zxing/library");
  } | null>(null);
  const addRef = useRef<(raw: string) => void>(() => {});
  const recent = useRef({ code: "", at: 0 });

  function addRaw(raw: string) {
    const parts = raw.split(/[\n,]+/).flatMap((part) => codesFromScan(part));
    if (parts.length === 0) return;

    setSerials((current) => {
      const next = [...current];
      const seen = new Set(current);
      let message = "";
      for (const part of parts) {
        if (part.length > MAX_LENGTH) {
          message = "Serial numbers must be 64 characters or fewer";
          continue;
        }
        if (seen.has(part)) continue;
        if (next.length >= MAX_SERIALS) {
          message = "Receive up to 200 serial numbers at a time";
          break;
        }
        seen.add(part);
        next.unshift(part);
      }
      setNotice(message);
      return next;
    });
    setDraft("");
  }

  addRef.current = addRaw;

  useEffect(() => {
    let active = true;
    Promise.all([import("@zxing/browser"), import("@zxing/library")]).then(([browser, library]) => {
      if (active) readerMod.current = { browser, library };
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    // Android Chrome rejects an internal camera call with this message while a
    // preview is running. It does not stop the preview, but the dev overlay
    // treats the rejection as a crash.
    function ignorePhotoOptions(event: PromiseRejectionEvent) {
      const reason = event.reason;
      const message = reason instanceof Error ? reason.message : String(reason ?? "");
      if (message.includes("setPhotoOptions")) event.preventDefault();
    }
    window.addEventListener("unhandledrejection", ignorePhotoOptions);
    return () => {
      window.removeEventListener("unhandledrejection", ignorePhotoOptions);
      controlsRef.current?.stop();
    };
  }, []);

  function stopCamera() {
    controlsRef.current?.stop();
    controlsRef.current = null;
    const video = videoRef.current;
    const stream = video?.srcObject;
    if (stream instanceof MediaStream) {
      for (const track of stream.getTracks()) track.stop();
    }
    if (video) video.srcObject = null;
    setCameraOpen(false);
  }

  function cameraFailure(error: unknown) {
    const name = error instanceof DOMException || error instanceof Error ? error.name : "";
    if (name === "NotAllowedError" || name === "PermissionDeniedError") {
      return "Allow camera access in the browser to scan.";
    }
    if (name === "NotFoundError" || name === "OverconstrainedError") {
      return "No camera was found on this phone.";
    }
    if (name === "NotReadableError" || name === "TrackStartError") {
      return "The camera is already in use by another app. Close that app and try again.";
    }
    if (!window.isSecureContext || name === "SecurityError" || name === "TypeError") {
      const link = `https://${window.location.hostname}${window.location.port ? `:${window.location.port}` : ""}`;
      return `The phone camera needs a secure link. Open ${link}, continue past the certificate warning, then scan again.`;
    }
    return "The camera could not be started.";
  }

  async function openCamera() {
    setCameraError("");
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      const link = `https://${window.location.hostname}${window.location.port ? `:${window.location.port}` : ""}`;
      setCameraError(
        `The phone camera needs a secure link. Open ${link}, continue past the certificate warning, then scan again.`,
      );
      return;
    }
    const mod = readerMod.current;
    if (!mod) {
      setCameraError("The camera is still loading. Tap the button again.");
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: "environment" },
      });
    } catch (error) {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: true });
      } catch {
        setCameraError(cameraFailure(error));
        return;
      }
    }
    // Reading capabilities asks Android for photo options and rejects with
    // "setPhotoOptions failed". The preview does not need those options.
    for (const track of stream.getVideoTracks()) {
      track.getCapabilities = () => ({});
    }

    flushSync(() => setCameraOpen(true));
    const video = videoRef.current;
    if (!video) {
      for (const track of stream.getTracks()) track.stop();
      setCameraError("The camera could not be started.");
      return;
    }

    video.srcObject = stream;
    try {
      await video.play();
      if (video.videoWidth === 0) {
        await new Promise<void>((resolve, reject) => {
          const timer = window.setTimeout(() => reject(new Error("timeout")), 5000);
          video.addEventListener(
            "loadeddata",
            () => {
              window.clearTimeout(timer);
              resolve();
            },
            { once: true },
          );
        });
      }
    } catch (error) {
      for (const track of stream.getTracks()) track.stop();
      video.srcObject = null;
      setCameraError(cameraFailure(error));
      return;
    }

    // Scan the preview directly. decodeFromStream asks the phone for photo
    // options, and Android Chrome rejects that with "setPhotoOptions failed".
    // Code 128 is the barcode printed on MAC labels.
    const hints = new Map();
    hints.set(mod.library.DecodeHintType.TRY_HARDER, true);
    hints.set(mod.library.DecodeHintType.POSSIBLE_FORMATS, [
      mod.browser.BarcodeFormat.CODE_128,
      mod.browser.BarcodeFormat.CODE_39,
      mod.browser.BarcodeFormat.CODE_93,
      mod.browser.BarcodeFormat.QR_CODE,
      mod.browser.BarcodeFormat.DATA_MATRIX,
      mod.browser.BarcodeFormat.PDF_417,
      mod.browser.BarcodeFormat.ITF,
      mod.browser.BarcodeFormat.CODABAR,
      mod.browser.BarcodeFormat.EAN_13,
      mod.browser.BarcodeFormat.UPC_A,
    ]);
    const reader = new mod.browser.BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 200 });
    const detector = await nativeBarcodeDetector();
    let stopped = false;
    const timer =
      detector &&
      window.setInterval(() => {
        if (stopped || !videoRef.current) return;
        detector.detect(videoRef.current).then((codes) => {
          if (!stopped) for (const code of codes) remember(code.rawValue);
        }).catch(() => {});
      }, 250);
    function remember(raw: string) {
      const key = codesFromScan(raw).join("\n");
      if (!key) return;
      const now = Date.now();
      if (recent.current.code === key && now - recent.current.at < 2000) return;
      recent.current = { code: key, at: now };
      addRef.current(raw);
    }
    try {
      const controls = reader.scan(video, (result) => {
        if (!result) return;
        remember(result.getText());
      });
      if (!videoRef.current) {
        controls.stop();
        if (timer) window.clearInterval(timer);
        return;
      }
      controlsRef.current = {
        stop() {
          stopped = true;
          if (timer) window.clearInterval(timer);
          controls.stop();
        },
      };
    } catch (error) {
      stopped = true;
      if (timer) window.clearInterval(timer);
      for (const track of stream.getTracks()) track.stop();
      video.srcObject = null;
      setCameraError(cameraFailure(error));
    }
  }

  return (
    <div>
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium">Scan a barcode</span>
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              addRaw(event.currentTarget.value);
              return;
            }
            if (event.key === "Tab" && event.currentTarget.value.trim()) {
              event.preventDefault();
              addRaw(event.currentTarget.value);
            }
          }}
          onPaste={(event) => {
            const text = event.clipboardData.getData("text");
            if (!/[\n,]/.test(text)) return;
            event.preventDefault();
            addRaw(text);
          }}
          autoComplete="off"
          autoCapitalize="characters"
          placeholder="Scan a serial or MAC, or type one and press Enter"
          className={`${inputClass} font-mono`}
        />
      </label>
      <p className="mt-1.5 text-xs text-ink-soft">
        Use a barcode scanner, the phone camera, or type a serial or MAC and press Enter. A MAC is saved as AA:BB:CC:DD:EE:FF.
      </p>
      {cameraOpen ? (
        <div className="mt-3 overflow-hidden rounded-lg border border-line bg-black">
          <video ref={videoRef} className="aspect-[4/3] w-full bg-black object-cover" muted playsInline autoPlay />
          <div className="flex items-center justify-between gap-3 px-3 py-2">
            <p className="text-sm text-white">Point the camera at the serial or MAC barcode.</p>
            <button type="button" className="shrink-0 text-sm font-medium text-kodi-orange" onClick={stopCamera}>
              Close
            </button>
          </div>
          {cameraError ? <p className="px-3 pb-3 text-sm text-white">{cameraError}</p> : null}
        </div>
      ) : (
        <button
          type="button"
          className="mt-3 inline-flex min-h-11 items-center justify-center rounded-md border border-line bg-white px-4 py-2.5 text-base font-medium text-ink md:min-h-0 md:py-2 md:text-sm"
          onClick={openCamera}
        >
          Scan with phone camera
        </button>
      )}
      {cameraError && !cameraOpen ? <p className="mt-2 text-sm text-danger">{cameraError}</p> : null}
      {notice ? <p className="mt-2 text-sm text-danger">{notice}</p> : null}
      <input type="hidden" name="serials" value={serials.join("\n")} />
      {serials.length === 0 ? (
        <p className="mt-3 text-sm text-ink-soft">No serials yet.</p>
      ) : (
        <>
          <p className="mt-3 text-sm font-medium">{serials.length === 1 ? "1 serial" : `${serials.length} serials`}</p>
          <ul className="mt-2 grid max-h-64 gap-1 overflow-y-auto">
            {serials.map((serial) => (
              <li key={serial} className="flex items-center justify-between gap-3 rounded-md border border-line px-3 py-2">
                <span className="min-w-0 truncate font-mono text-sm">{serial}</span>
                <button
                  type="button"
                  className="shrink-0 text-sm text-ink-soft"
                  onClick={() => setSerials((current) => current.filter((item) => item !== serial))}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
