"use client";

// Aralık teması — galeri estetiğini bozmadan: header'ın alt kenarından sarkan
// ince bir ışık dizisi ve seyrek, yavaş kar. Emoji, gradient, renkli kart yok.
// Aç/kapa: app/lib/theme.ts → HOLIDAY_THEME + SiteHeader `holiday` prop (şimdilik
// yalnızca ana sayfa geçiyor).
// prefers-reduced-motion açıksa kar hiç çizilmez, ampuller yanıp sönmez.

import { useEffect, useRef, useState } from "react";

// Kağıt zemin üzerinde okunan, doygunluğu düşük üç ton: bordo, altın, çam yeşili
const BULBS_LIGHT = ["#8E2A33", "#B08D3E", "#2F5E43"] as const;
// Koyu (Robinhood) zeminde aynı üçlünün parlak hali
const BULBS_DARK = ["#E05A66", "#E8C46A", "#5FBF84"] as const;
// Kar taneleri de aynı üçlü: krem zeminde beyaz kar görünmüyor (rgb, alfa ayrı)
const SNOW_LIGHT = ["142,42,51", "176,141,62", "47,94,67"] as const;

const SWAG = 112; // iki askı noktası arası (px)
const SWAGS = 30; // 3360px — en geniş ekranı da kaplar, fazlası kırpılır
const DIP = 15; // quadratic kontrol noktasının y'si; tel ortada ~8px sarkar
const BULB_TS = [0.25, 0.5, 0.75] as const;
const TWINKLE_S = 3.6;

const quadY = (t: number) => (1 - t) * (1 - t) * 1 + 2 * (1 - t) * t * DIP + t * t * 1;

/** Header'ın alt kenarına asılan ışık dizisi. Header'ın içinde, absolute. */
export function HolidayLights({ dark = false }: { dark?: boolean }) {
  const colors = dark ? BULBS_DARK : BULBS_LIGHT;
  const wire = dark ? "#5C5C55" : "#A8A39B";
  let n = 0;
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute left-0 right-0 overflow-hidden"
      style={{ top: "100%", height: 22 }}
    >
      <svg width={SWAG * SWAGS} height={22} style={{ display: "block" }}>
        {Array.from({ length: SWAGS }, (_, i) => {
          const x0 = i * SWAG;
          return (
            <g key={i}>
              <path
                d={`M${x0} 1 Q${x0 + SWAG / 2} ${DIP} ${x0 + SWAG} 1`}
                fill="none"
                stroke={wire}
                strokeWidth={0.8}
              />
              {BULB_TS.map((t) => {
                const k = n++;
                const cx = x0 + SWAG * t;
                const cy = quadY(t);
                const color = colors[k % colors.length];
                // Komşular aynı anda sönmesin: altın oran adımıyla dağıt
                const delay = -((k * 0.618 * TWINKLE_S) % TWINKLE_S);
                return (
                  <g key={t} className="holiday-bulb" style={{ animationDelay: `${delay.toFixed(2)}s` }}>
                    <line x1={cx} y1={cy} x2={cx} y2={cy + 2.4} stroke={wire} strokeWidth={0.8} />
                    <circle cx={cx} cy={cy + 5.6} r={6} fill={color} opacity={dark ? 0.24 : 0.16} />
                    <circle cx={cx} cy={cy + 5.6} r={2.9} fill={color} />
                  </g>
                );
              })}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

type Flake = { x: number; y: number; r: number; vy: number; amp: number; freq: number; phase: number; a: number; rgb: string };

/** Sayfanın üstünde (header ve modal'ların altında) seyrek kar. */
export function HolidaySnow({ dark = false }: { dark?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [enabled, setEnabled] = useState(false);

  // Hareket azaltma tercihi → hiç kar yok. SSR'da da çizmiyoruz.
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setEnabled(!mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    let w = 0;
    let h = 0;
    let flakes: Flake[] = [];
    const spawn = (anywhere: boolean): Flake => {
      const r = 1 + Math.pow(Math.random(), 1.6) * 2.2; // çoğu küçük, azı iri
      return {
        x: Math.random() * w,
        y: anywhere ? Math.random() * h : -r - Math.random() * 40,
        r,
        vy: 14 + r * 9 + Math.random() * 8, // px/s — iri taneler biraz hızlı
        amp: 6 + Math.random() * 16,
        freq: 0.15 + Math.random() * 0.25,
        phase: Math.random() * Math.PI * 2,
        a: 0.55 + Math.random() * 0.35,
        rgb: SNOW_LIGHT[Math.floor(Math.random() * SNOW_LIGHT.length)],
      };
    };
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const target = Math.round(Math.min(70, Math.max(22, (w * h) / 28000)));
      flakes = flakes.slice(0, target);
      while (flakes.length < target) flakes.push(spawn(true));
    };
    resize();
    window.addEventListener("resize", resize);

    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      ctx.clearRect(0, 0, w, h);
      const t = now / 1000;
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.y += f.vy * dt;
        if (f.y - f.r > h) {
          flakes[i] = spawn(false);
          continue;
        }
        const x = f.x + Math.sin(t * f.freq * Math.PI * 2 + f.phase) * f.amp;
        ctx.beginPath();
        ctx.arc(x, f.y, f.r, 0, Math.PI * 2);
        if (dark) {
          ctx.fillStyle = `rgba(242,242,237,${f.a * 0.8})`;
          ctx.fill();
        } else {
          // Kağıt zeminde beyaz kaybolur → ışık dizisinin bordo/altın/yeşili
          ctx.fillStyle = `rgba(${f.rgb},${f.a})`;
          ctx.fill();
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, [enabled, dark]);

  if (!enabled) return null;
  return (
    <canvas
      ref={ref}
      aria-hidden
      className="pointer-events-none fixed inset-0"
      // Header 100, modal'lar 100/200 → kar içeriğin üstünde, onların altında
      style={{ zIndex: 90, width: "100vw", height: "100vh" }}
    />
  );
}
