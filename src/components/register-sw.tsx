"use client";

import { useEffect } from "react";

export function RegisterServiceWorker() {
  useEffect(() => {
    let cancelled = false;
    let loadedVersion = "";
    let reloading = false;
    let cleanup = () => {};

    function reload() {
      if (reloading) return;
      reloading = true;
      window.location.reload();
    }

    async function readVersion() {
      const response = await fetch("/app-version", { cache: "no-store" });
      if (!response.ok) return "";
      const data = (await response.json()) as { version?: string };
      return typeof data.version === "string" ? data.version : "";
    }

    async function checkVersion() {
      try {
        const version = await readVersion();
        if (!version || version === "dev") return;
        if (!loadedVersion) {
          loadedVersion = version;
          return;
        }
        if (version !== loadedVersion) reload();
      } catch {
        // Keep the current page if the version check cannot run.
      }
    }

    async function checkWorker(registration: ServiceWorkerRegistration) {
      try {
        await registration.update();
      } catch {
        // The next time the app opens, it will check again.
      }
    }

    const hadController = "serviceWorker" in navigator && Boolean(navigator.serviceWorker.controller);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (hadController) reload();
      });
    }

    (async () => {
      await checkVersion();
      if (cancelled || !("serviceWorker" in navigator)) return;
      const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
      await checkWorker(registration);
      if (cancelled) return;

      const onVisible = () => {
        if (document.visibilityState !== "visible") return;
        void checkVersion();
        void checkWorker(registration);
      };
      document.addEventListener("visibilitychange", onVisible);
      window.addEventListener("pageshow", onVisible);
      const timer = window.setInterval(() => {
        void checkVersion();
      }, 20000);
      cleanup = () => {
        document.removeEventListener("visibilitychange", onVisible);
        window.removeEventListener("pageshow", onVisible);
        window.clearInterval(timer);
      };
    })().catch(() => {});

    return () => {
      cancelled = true;
      cleanup();
    };
  }, []);

  return null;
}
