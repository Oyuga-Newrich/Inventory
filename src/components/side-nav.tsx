"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

type NavItem = { href: string; label: string; group?: string };

export function SideNav({
  items,
  leading,
  trailing,
}: {
  items: NavItem[];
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
          className="relative z-30 inline-flex size-10 shrink-0 touch-manipulation items-center justify-center rounded-lg border border-white/15 text-white md:hidden"
          aria-expanded={open}
          aria-controls="app-menu"
          aria-label={open ? "Close" : "Menu"}
          onClick={() => {
            const bar = headerRef.current?.parentElement;
            if (bar) setTop(bar.getBoundingClientRect().bottom);
            setOpen((value) => !value);
          }}
        >
          <MenuIcon open={open} />
        </button>
      </div>
      <nav className="hidden min-h-0 flex-1 flex-col overflow-y-auto md:flex">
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
                className="fixed inset-x-0 bottom-0 z-[80] flex flex-col bg-sidebar px-3 pt-2 text-white"
                style={{ top }}
              >
                <div className="min-h-0 flex-1 overflow-y-auto">
                  <NavLinks items={items} pathname={pathname} scroll />
                </div>
                {trailing ? <div className="shrink-0 border-t border-white/10 pt-1 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{trailing}</div> : null}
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
}: {
  items: NavItem[];
  pathname: string;
  scroll?: boolean;
}) {
  let previous = "";
  return (
    <div className="flex min-h-0 flex-col gap-0.5 md:flex-1">
      {items.map((item) => {
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        const group = item.group && item.group !== previous ? item.group : "";
        if (item.group) previous = item.group;
        return (
          <Fragment key={item.href}>
            {group ? <p className="px-3 pt-4 pb-1 text-[11px] font-medium tracking-[0.14em] text-white/40 uppercase first:pt-1">{group}</p> : null}
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex touch-manipulation items-center gap-3 rounded-lg px-3 py-2.5 text-sm md:py-2 ${
                active ? "bg-white/10 text-white" : "text-white/75 hover:bg-white/5 hover:text-white"
              }`}
            >
              <NavIcon href={item.href} />
              <span className="min-w-0 flex-1">{item.label}</span>
              {active ? <span className="size-1.5 shrink-0 rounded-full bg-kodi-orange" /> : null}
            </Link>
          </Fragment>
        );
      })}
    </div>
  );
}

function NavIcon({ href }: { href: string }) {
  return (
    <svg viewBox="0 0 18 18" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
      {iconPath(href)}
    </svg>
  );
}

function iconPath(href: string) {
  if (href === "/dashboard") {
    return (
      <>
        <rect x="3" y="3" width="5" height="5" rx="1" />
        <rect x="10" y="3" width="5" height="5" rx="1" />
        <rect x="3" y="10" width="5" height="5" rx="1" />
        <rect x="10" y="10" width="5" height="5" rx="1" />
      </>
    );
  }
  if (href === "/schedule") {
    return (
      <>
        <rect x="4.5" y="2.5" width="6" height="3" rx="1" />
        <rect x="3.5" y="4.5" width="11" height="11" rx="1.5" />
      </>
    );
  }
  if (href === "/customers") {
    return (
      <>
        <circle cx="9" cy="6" r="2.2" />
        <path d="M4.5 14.5c.8-2.2 2.4-3.3 4.5-3.3s3.7 1.1 4.5 3.3" strokeLinecap="round" />
      </>
    );
  }
  if (href === "/hotspots") {
    return (
      <>
        <path d="M4 8a7 7 0 0 1 10 0" strokeLinecap="round" />
        <path d="M6.2 10.4a4 4 0 0 1 5.6 0" strokeLinecap="round" />
        <circle cx="9" cy="13.2" r="0.9" fill="currentColor" stroke="none" />
      </>
    );
  }
  if (href === "/service-charges") {
    return (
      <>
        <path d="M3 3.5h5.5l6.5 6.5-5 5L3.5 8.5z" strokeLinejoin="round" />
        <circle cx="6.3" cy="6.3" r="0.9" fill="currentColor" stroke="none" />
      </>
    );
  }
  if (href === "/products") {
    return (
      <>
        <path d="M3.5 6.5 9 3.5l5.5 3v7L9 16.5l-5.5-3z" strokeLinejoin="round" />
        <path d="M3.5 6.5 9 9.5l5.5-3M9 9.5V16" strokeLinejoin="round" />
      </>
    );
  }
  if (href === "/warehouses") {
    return <path d="M3 8.5 9 3.5l6 5V15a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" strokeLinejoin="round" />;
  }
  if (href === "/vehicles") {
    return (
      <>
        <path d="M3.5 11.5h11" strokeLinecap="round" />
        <path d="M5 11.5 6.3 8.2A1 1 0 0 1 7.2 7.5h3.6a1 1 0 0 1 .9.7l1.3 3.3" strokeLinejoin="round" />
        <circle cx="6" cy="13.2" r="1" />
        <circle cx="12" cy="13.2" r="1" />
      </>
    );
  }
  if (href === "/receive") {
    return (
      <>
        <path d="M9 3v8" strokeLinecap="round" />
        <path d="M6 8.2 9 11.2 12 8.2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M4 15h10" strokeLinecap="round" />
      </>
    );
  }
  if (href === "/issue") {
    return (
      <>
        <path d="M9 12V4" strokeLinecap="round" />
        <path d="M6 6.8 9 3.8 12 6.8" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M4 15h10" strokeLinecap="round" />
      </>
    );
  }
  if (href === "/returns") {
    return (
      <>
        <path d="M6 7H3.8V4.8" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M4.2 6.4a5.4 5.4 0 1 1-1.1 3.8" strokeLinecap="round" />
      </>
    );
  }
  if (href === "/installed") return <path d="M3.8 9.2 7.2 12.6 14.2 5.2" strokeLinecap="round" strokeLinejoin="round" />;
  if (href === "/history") {
    return (
      <>
        <circle cx="9" cy="9" r="5.5" />
        <path d="M9 6.2V9l2.2 1.6" strokeLinecap="round" strokeLinejoin="round" />
      </>
    );
  }
  if (href === "/team") {
    return (
      <>
        <circle cx="6.5" cy="6.8" r="1.7" />
        <circle cx="12" cy="7.4" r="1.4" />
        <path d="M3.2 14c.6-1.8 1.8-2.7 3.3-2.7S9.2 12.2 9.8 14" strokeLinecap="round" />
        <path d="M10.4 11.5c1 .1 1.9.7 2.5 1.8" strokeLinecap="round" />
      </>
    );
  }
  if (href === "/settings") {
    return (
      <>
        <path d="M3.5 6h11M3.5 12h11" strokeLinecap="round" />
        <circle cx="7" cy="6" r="1.5" fill="currentColor" />
        <circle cx="11.5" cy="12" r="1.5" fill="currentColor" />
      </>
    );
  }
  return (
    <>
      <path d="M4 15.5V4.5h5.5v11" strokeLinejoin="round" />
      <path d="M9.5 8H14v7.5" strokeLinejoin="round" />
      <path d="M6 7.2h1.6M6 10h1.6M6 12.8h1.6" strokeLinecap="round" />
    </>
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
