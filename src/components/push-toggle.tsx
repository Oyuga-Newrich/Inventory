"use client";

import { useEffect, useRef, useState } from "react";
import { removePushSubscription, savePushSubscription } from "@/actions/push";

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = window.atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; ++i) output[i] = raw.charCodeAt(i);
  return output;
}

function isIos() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
}

function canAskPermission() {
  return "Notification" in window && Notification.permission === "default";
}

async function currentSubscription() {
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) return null;
  const registration = await navigator.serviceWorker.ready;
  return registration.pushManager.getSubscription();
}

async function registerWorker() {
  return Promise.race([
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }),
    new Promise<never>((_, reject) => {
      window.setTimeout(() => reject(new Error("timeout")), 8000);
    }),
  ]);
}

export async function dropPushSubscription() {
  const subscription = await currentSubscription().catch(() => null);
  if (!subscription) return;
  await removePushSubscription(subscription.endpoint).catch(() => {});
  await subscription.unsubscribe().catch(() => {});
}

async function subscribePhone(publicKey: string, registration?: ServiceWorkerRegistration | null) {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error(permission === "denied" ? "denied" : "dismissed");
  }
  const ready = registration ?? (await registerWorker());
  const subscription = await ready.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(publicKey),
  });
  const saved = await savePushSubscription(subscription.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } });
  if (!saved.ok) throw new Error("save");
  return ready;
}

export function PushPrompt({ publicKey }: { publicKey: string }) {
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => {
    if (!publicKey) return;
    const ios = isIos();
    const standalone = isStandalone();
    const canPush = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
    if (!canPush || (ios && !standalone) || !canAskPermission()) return;
    setShow(true);
  }, [publicKey]);

  if (!show) return null;

  async function allow() {
    setBusy(true);
    setNote("");
    try {
      await subscribePhone(publicKey);
      setShow(false);
    } catch (error) {
      const reason = error instanceof Error ? error.message : "";
      setNote(reason === "denied" ? "Notifications are blocked in the phone settings." : "Notifications were not allowed.");
      if (reason === "denied") setShow(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mb-4 rounded-xl border border-line bg-card px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink">Allow phone notifications so a job assignment can reach this phone.</p>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            void allow();
          }}
          className="inline-flex min-h-11 items-center justify-center rounded-md bg-pine px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
        >
          Allow notifications
        </button>
      </div>
      {note ? <p className="mt-2 text-sm text-ink-soft">{note}</p> : null}
    </div>
  );
}

export function PushToggle({ publicKey }: { publicKey: string }) {
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const [supported, setSupported] = useState(true);
  const [needsHomeScreen, setNeedsHomeScreen] = useState(false);
  const [needsPermission, setNeedsPermission] = useState(false);
  const [blocked, setBlocked] = useState(publicKey ? "" : "This server is not set up to send phone notifications yet.");
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const ios = isIos();
      const standalone = isStandalone();
      const canPush = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
      if (ios && !standalone) {
        if (!cancelled) {
          setNeedsHomeScreen(true);
          setSupported(false);
        }
        return;
      }
      if (!publicKey) {
        if (!cancelled) setSupported(false);
        return;
      }
      if (!canPush) {
        if (!cancelled) {
          setBlocked("This browser cannot turn on phone notifications.");
          setSupported(false);
        }
        return;
      }
      if (!cancelled) setNeedsPermission(canAskPermission());
      const registration = await registerWorker();
      registrationRef.current = registration;
      const existing = await registration.pushManager.getSubscription();
      if (existing && Notification.permission === "granted") {
        const saved = await savePushSubscription(existing.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } });
        if (!cancelled) {
          setOn(saved.ok);
          setNeedsPermission(false);
        }
      }
    })().catch(() => {
      if (!cancelled) {
        setBlocked("Notifications could not start on this phone.");
        setSupported(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [publicKey]);

  if (needsHomeScreen || !supported || !publicKey) {
    return (
      <div className="px-3 py-3 md:px-1 md:py-2">
        <p className="text-sm text-white/75">Phone notifications</p>
        <p className="mt-1 text-xs leading-5 text-white/60">
          {needsHomeScreen ? "Add Kodi Stock to the Home Screen, then open it from that icon." : blocked}
        </p>
      </div>
    );
  }

  async function allow() {
    setBusy(true);
    setNote("");
    try {
      const registration = await subscribePhone(publicKey, registrationRef.current);
      registrationRef.current = registration;
      setOn(true);
      setNeedsPermission(false);
    } catch (error) {
      const reason = error instanceof Error ? error.message : "";
      setNote(reason === "denied" ? "Notifications are blocked in the phone settings." : reason === "save" ? "Could not save notifications on this phone." : "Notifications were not allowed.");
      setOn(false);
      setNeedsPermission(canAskPermission());
    } finally {
      setBusy(false);
    }
  }

  async function stop() {
    setBusy(true);
    setNote("");
    try {
      await dropPushSubscription();
      setOn(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        disabled={busy}
        onClick={() => {
          void (on ? stop() : allow());
        }}
        className="flex w-full touch-manipulation items-center justify-between gap-3 rounded-md px-3 py-3 text-left text-sm text-white/75 hover:bg-white/5 hover:text-white disabled:opacity-60 md:px-1 md:py-2"
      >
        <span>Phone notifications</span>
        <span className={`relative h-6 w-11 shrink-0 rounded-full ${on ? "bg-pine" : "bg-white/25"}`}>
          <span className={`absolute top-0.5 left-0.5 size-5 rounded-full bg-white transition-transform ${on ? "translate-x-5" : "translate-x-0"}`} />
        </span>
      </button>
      {needsPermission && !on ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            void allow();
          }}
          className="mx-3 mb-2 inline-flex min-h-11 items-center justify-center rounded-md bg-pine px-3 py-2 text-sm font-medium text-white disabled:opacity-60 md:mx-1"
        >
          Allow notifications
        </button>
      ) : null}
      {note ? <p className="px-3 pb-2 text-xs leading-5 text-white/60 md:px-1">{note}</p> : null}
    </div>
  );
}
