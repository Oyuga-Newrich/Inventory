"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export function SideNav({
  items,
  leading,
  trailing,
}: {
  items: { href: string; label: string }[];
  leading: React.ReactNode;
  trailing?: React.ReactNode;
}) {
  const pathname = usePathname();
  const headerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [top, setTop] = useState(0);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const bar = headerRef.current?.parentElement;
    const place = () => {
      if (!bar) return;
      setTop(bar.getBoundingClientRect().bottom);
    };
    place();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("resize", place);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("resize", place);
    };
  }, [open]);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 768px)");
    const close = () => {
      if (media.matches) setOpen(false);
    };
    media.addEventListener("change", close);
    return () => media.removeEventListener("change", close);
  }, []);

  return (
    <>
      <div ref={headerRef} className="relative z-30 flex items-center gap-2">
        <div className="min-w-0 flex-1">{leading}</div>
        <button
          type="button"
          className="relative z-30 inline-flex min-h-11 shrink-0 touch-manipulation items-center gap-2 rounded-md border border-white/20 px-3 text-sm text-white md:hidden"
          aria-expanded={open}
          aria-controls="app-menu"
          onClick={() => {
            const bar = headerRef.current?.parentElement;
            if (bar) setTop(bar.getBoundingClientRect().bottom);
            setOpen((value) => !value);
          }}
        >
          <MenuIcon open={open} />
          {open ? "Close" : "Menu"}
        </button>
      </div>
      <nav className="hidden min-h-0 flex-1 flex-col gap-1 overflow-hidden md:flex">
        <NavLinks items={items} pathname={pathname} />
      </nav>
      {mounted && open
        ? createPortal(
            <div className="md:hidden">
              <button
                type="button"
                aria-label="Close menu"
                className="fixed inset-x-0 bottom-0 z-[70] bg-black/50"
                style={{ top }}
                onClick={() => setOpen(false)}
              />
              <nav
                id="app-menu"
                className="fixed inset-x-0 bottom-0 z-[80] flex flex-col bg-sidebar px-3 pt-2 text-white pb-[max(0.75rem,env(safe-area-inset-bottom))]"
                style={{ top }}
              >
                <NavLinks items={items} pathname={pathname} scroll />
                {trailing ? <div className="mt-1 shrink-0 border-t border-white/10 pt-1">{trailing}</div> : null}
              </nav>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

function NavLinks({
  items,
  pathname,
  scroll = false,
}: {
  items: { href: string; label: string }[];
  pathname: string;
  scroll?: boolean;
}) {
  return (
    <div className={`flex min-h-0 flex-1 flex-col gap-1 md:gap-1.5 ${scroll ? "overflow-y-auto" : "overflow-hidden"}`}>
      {items.map((item) => {
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`touch-manipulation rounded-md px-3 py-3 text-sm md:py-2 ${
              active
                ? "bg-white/10 text-white shadow-[inset_3px_0_0_#f58220]"
                : "text-white/75 hover:bg-white/5 hover:text-white"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </div>
  );
}

function MenuIcon({ open }: { open: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
      {open ? (
        <path d="M4 4l10 10M14 4L4 14" strokeLinecap="round" />
      ) : (
        <path d="M3 5h12M3 9h12M3 13h12" strokeLinecap="round" />
      )}
    </svg>
  );
}
