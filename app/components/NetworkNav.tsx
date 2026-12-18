"use client";

// Header'ın sağ üstündeki ağ seçici.
//  - lg ve üstü: ses ve Connect butonlarının solunda ince, köşeli sekme
//    satırı (NetworkTabs). Bulunulan ağın altında ağ renginde 2px çizgi.
//  - lg altı (telefon/tablet): hamburger butonu (NetworkMenu). Açılınca
//    header'ın altından tam genişlik panel iner: ağ satırları görselleriyle;
//    telefonda (sm altı) header'da yer kalmadığı için ses aç/kapa da burada.
// Panel header'a göre konumlanır (header sticky → absolute çocukların
// referansı o). Link'e tıklayınca, Escape'te ve dışarı tıklayınca kapanır.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { NETWORKS, type NetworkKey } from "@/app/lib/networks";
import { DARK, HAIRLINE, INK, MUTED, PAPER, SANS, smallCapsFor } from "@/app/lib/theme";

// Menü satırındaki görselin sabit genişliği ve sol kenar erimesi
const ART_W = 200;
const ART_MASK = "linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.35) 30%, #000 65%)";

const palette = (dark: boolean) =>
  dark
    ? { ink: DARK.INK, muted: DARK.MUTED, line: DARK.HAIRLINE, panel: DARK.IVORY, tile: DARK.PLINTH }
    : { ink: INK, muted: MUTED, line: HAIRLINE, panel: PAPER, tile: PAPER };

/** lg ve üstü: header içinde satır halinde ağ sekmeleri. */
export function NetworkTabs({ current, dark = false }: { current: NetworkKey; dark?: boolean }) {
  const p = palette(dark);
  return (
    <nav
      aria-label="Networks"
      className="hidden lg:flex items-stretch h-10"
      style={{ border: `1px solid ${p.line}`, borderRadius: 2 }}
    >
      {NETWORKS.map((n, i) => {
        const active = n.key === current;
        const inner = (
          <>
            <span aria-hidden style={{ width: 6, height: 6, backgroundColor: n.dot }} />
            <span style={{ ...SANS, fontSize: 12, fontWeight: 600, letterSpacing: "0.01em" }}>{n.label}</span>
            {active && (
              <span aria-hidden className="absolute left-0 right-0 bottom-0" style={{ height: 2, backgroundColor: n.dot }} />
            )}
          </>
        );
        const cls = "relative flex items-center gap-2 px-3.5";
        const style = { color: active ? p.ink : p.muted, borderLeft: i === 0 ? "none" : `1px solid ${p.line}` };
        return active ? (
          <span key={n.key} aria-current="page" className={cls} style={style}>
            {inner}
          </span>
        ) : (
          <Link
            key={n.key}
            href={n.href}
            className={`${cls} transition-colors ${dark ? "hover:!text-[#F2F2ED]" : "hover:!text-[#1A1A1A]"}`}
            style={style}
          >
            {inner}
          </Link>
        );
      })}
    </nav>
  );
}

/** lg altı: hamburger butonu + header'ın altından inen panel. */
export function NetworkMenu({
  current,
  dark = false,
  soundOn,
  onToggleSound,
}: {
  current: NetworkKey;
  dark?: boolean;
  soundOn: boolean;
  onToggleSound: () => void;
}) {
  const p = palette(dark);
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  // Sayfa değişince kapan
  useEffect(() => setOpen(false), [pathname]);

  // Escape ve dışarı tıklama
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (panelRef.current?.contains(t) || buttonRef.current?.contains(t)) return;
      setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="network-menu"
        aria-label={open ? "Close menu" : "Open menu"}
        className={`lg:hidden p-3 transition-colors ${dark ? "hover:opacity-70" : "hover:text-black"}`}
        style={{ color: p.ink, border: `1px solid ${p.line}`, backgroundColor: "transparent" }}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" aria-hidden>
          {open ? (
            <>
              <line x1="5" y1="5" x2="19" y2="19" />
              <line x1="19" y1="5" x2="5" y2="19" />
            </>
          ) : (
            <>
              <line x1="3" y1="6" x2="21" y2="6" />
              <line x1="3" y1="12" x2="21" y2="12" />
              <line x1="3" y1="18" x2="21" y2="18" />
            </>
          )}
        </svg>
      </button>

      {open && (
        <div
          ref={panelRef}
          id="network-menu"
          className="lg:hidden absolute left-0 right-0 top-full"
          style={{
            // Işık dizisinin (HolidayLights) ve sayfa içeriğinin üstünde
            zIndex: 5,
            backgroundColor: p.panel,
            borderBottom: `1px solid ${p.line}`,
            boxShadow: dark ? "0 18px 30px -18px rgba(0,0,0,0.8)" : "0 18px 30px -18px rgba(26,26,26,0.35)",
          }}
        >
          <div className="max-w-6xl mx-auto px-5 sm:px-8 pt-4 pb-5">
            <p style={{ ...smallCapsFor(p.muted), fontSize: 10 }}>Networks</p>
            <nav aria-label="Networks" className="mt-3 grid gap-2">
              {NETWORKS.map((n) => {
                const active = n.key === current;
                const inner = (
                  <>
                    <span
                      aria-hidden
                      className="pointer-events-none absolute inset-y-0 right-0"
                      style={{
                        width: ART_W,
                        maxWidth: "60%",
                        backgroundImage: `url(${n.art})`,
                        backgroundSize: "auto 100%",
                        backgroundPosition: "right center",
                        backgroundRepeat: "no-repeat",
                        WebkitMaskImage: ART_MASK,
                        maskImage: ART_MASK,
                      }}
                    />
                    <span aria-hidden className="relative shrink-0" style={{ width: 6, height: 6, backgroundColor: n.dot }} />
                    <span className="relative" style={{ ...SANS, fontSize: 14, fontWeight: 600, letterSpacing: "0.01em", color: p.ink }}>
                      {n.label}
                    </span>
                    {active && (
                      <span aria-hidden className="absolute left-0 right-0 bottom-0" style={{ height: 2, backgroundColor: n.dot }} />
                    )}
                  </>
                );
                const cls = "relative overflow-hidden flex items-center gap-2.5 px-4 h-14 border";
                const style = {
                  borderRadius: 2,
                  backgroundColor: p.tile,
                  borderColor: active ? p.ink : p.line,
                } as const;
                return active ? (
                  <div key={n.key} aria-current="page" className={cls} style={style}>
                    {inner}
                  </div>
                ) : (
                  <Link key={n.key} href={n.href} onClick={() => setOpen(false)} className={cls} style={style}>
                    {inner}
                  </Link>
                );
              })}
            </nav>

            {/* Telefonda ses butonu header'dan buraya taşınıyor */}
            <button
              type="button"
              onClick={onToggleSound}
              className="sm:hidden mt-4 w-full flex items-center justify-between px-4 h-12"
              style={{ border: `1px solid ${p.line}`, borderRadius: 2, backgroundColor: "transparent", color: p.ink }}
            >
              <span style={{ ...smallCapsFor(p.ink), fontSize: 10 }}>Bid sound</span>
              <span style={{ ...smallCapsFor(soundOn ? p.ink : p.muted), fontSize: 10 }}>{soundOn ? "On" : "Off"}</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
}
