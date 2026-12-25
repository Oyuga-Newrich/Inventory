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

async function currentSubscription() {
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) return null;
  const registration = await navigator.serviceWorker.ready;
  return registration.pushManager.getSubscription();
}

export async function dropPushSubscription() {
  const subscription = await currentSubscription().catch(() => null);
  if (!subscription) return;
  await removePushSubscription(subscription.endpoint).catch(() => {});
  await subscription.unsubscribe().catch(() => {});
}

export function PushToggle({ publicKey }: { publicKey: string }) {
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const [ready, setReady] = useState(false);
  const [supported, setSupported] = useState(false);
  const [needsHomeScreen, setNeedsHomeScreen] = useState(false);
  const [blocked, setBlocked] = useState("");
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
          setReady(true);
        }
        return;
      }
      if (!canPush || !publicKey) {
        if (!cancelled) {
          setBlocked("This browser cannot turn on phone notifications.");
          setReady(true);
        }
        return;
      }
      const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
      registrationRef.current = registration;
      const existing = await registration.pushManager.getSubscription();
      if (existing && Notification.permission === "granted") {
        const saved = await savePushSubscription(existing.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } });
        if (!cancelled) setOn(saved.ok);
      }
      if (!cancelled) {
        setSupported(true);
        setReady(true);
      }
    })().catch(() => {
      if (!cancelled) {
        setBlocked("Notifications could not start on this phone.");
        setReady(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [publicKey]);

  if (!ready) return null;
  if (needsHomeScreen || !supported) {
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
      const registration = registrationRef.current ?? (await navigator.serviceWorker.ready);
      registrationRef.current = registration;
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
      const saved = await savePushSubscription(subscription.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } });
      if (!saved.ok) {
        setNote("Could not save notifications on this phone.");
        setOn(false);
        return;
      }
      setOn(true);
    } catch {
      setNote(Notification.permission === "denied" ? "Notifications are blocked in the phone settings." : "Notifications were not allowed.");
      setOn(false);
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
      {note ? <p className="px-3 pb-2 text-xs leading-5 text-white/60 md:px-1">{note}</p> : null}
    </div>
  );
}
