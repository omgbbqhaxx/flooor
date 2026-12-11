import Link from "next/link";
import { HAIRLINE, INK, PAPER, SANS } from "@/app/lib/theme";

// Basquiat kuyruk kontratındaki koleksiyonlar arası geçiş: NetworkSwitcher ile
// aynı ince, köşeli kutucuklar. Ana sayfada ağ kutularının hemen altında,
// koleksiyon sayfalarında en üstte durur — yeni gelen kullanıcı diğer
// koleksiyonları ilk ekranda görsün. Bulunulan koleksiyon koyu kenarlı
// (aktif), diğerleri o koleksiyonun sayfasına link verir.
// Görsel kutunun soluna yaslı kare; üstünde rozet/zincir etiketi yok.
export type CollectionKey = "pixie-chess" | "loopers" | "warplets";

type Collection = {
  key: CollectionKey;
  label: string;
  href: string;
  img: string;
  // Şeffaf görseller için zemin ve figürü kareye yaklaştırma (ölçek + odak)
  bg?: string;
  fit?: { scale: number; origin: string };
};

const COLLECTIONS: readonly Collection[] = [
  {
    key: "pixie-chess",
    label: "Pixie Chess",
    href: "/pixie-chess",
    img: "https://assets.pixiechess.xyz/images/electroKnight",
    // 1080² şeffaf görselde at, x %30–64 / y %36–100 aralığında küçük kalıyor;
    // tabana yaslı büyütülür, zemin sayfadaki holo kartın pastel tonları
    bg: "linear-gradient(135deg, #DCE8EC 0%, #EFD9E3 55%, #F4E5CE 100%)",
    fit: { scale: 1.5, origin: "47% 100%" },
  },
  {
    key: "loopers",
    label: "Loopers",
    href: "/loopers",
    img: "https://i2c.seadn.io/collection/loopers-639312714/image_type_section_media/b5d3e9fbc1c2a0e09e40d824d2a9f5/37b5d3e9fbc1c2a0e09e40d824d2a9f5.png?w=200",
  },
  {
    key: "warplets",
    label: "Warplets",
    href: "/warplets",
    img: "https://i2c.seadn.io/base/0x699727f9e01a822efdcf7333073f0461e5914b4e/c4dd77598815bd89610930ca12be02/a2c4dd77598815bd89610930ca12be02.jpeg?w=200",
  },
];

export default function CollectionSwitcher({
  current,
  className = "",
}: {
  current?: CollectionKey;
  className?: string;
}) {
  return (
    // Telefonda 40px, geniş ekranda NetworkSwitcher'la aynı 56px yükseklik.
    // <360px telefonlarda (örn. 320) isimler kırpılmasın diye görsel daralır.
    <nav
      aria-label="Collections"
      className={`grid grid-cols-3 gap-2 [--tile-h:40px] [--thumb:38px] max-[359px]:[--thumb:28px] sm:[--tile-h:56px] sm:[--thumb:54px] ${className}`}
    >
      {COLLECTIONS.map((c) => {
        const active = c.key === current;
        const tile = (
          <>
            {/* Kare görsel: kutu yüksekliği kadar (kenarlar hariç), sola yaslı */}
            <span
              aria-hidden
              className="shrink-0 self-stretch overflow-hidden"
              style={{ width: "var(--thumb)", borderRight: `1px solid ${HAIRLINE}`, background: c.bg }}
            >
              {/* Ölçek sarmalayıcıda: img'nin kendi transform'u hover yakınlaşmasına (card-zoom) kalır */}
              <span
                className="block h-full w-full"
                style={c.fit ? { transform: `scale(${c.fit.scale})`, transformOrigin: c.fit.origin } : undefined}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={c.img} alt="" decoding="async" className="h-full w-full" style={{ objectFit: "cover" }} />
              </span>
            </span>
            {/* Telefonda dar kutuda iki satıra inebilir ("Pixie / Chess") */}
            <span
              className="min-w-0 pl-2 pr-1.5 text-[11.5px] leading-tight max-[359px]:pl-1.5 max-[359px]:pr-1 max-[359px]:text-[10.5px] sm:truncate sm:pl-4 sm:pr-3 sm:text-[13px]"
              style={{ ...SANS, fontWeight: 600, letterSpacing: "0.01em", color: INK }}
            >
              {c.label}
            </span>
          </>
        );
        const base = "relative flex items-center overflow-hidden min-w-0 border";
        const style = { height: "var(--tile-h)", borderRadius: 2, backgroundColor: PAPER } as const;
        return active ? (
          <div key={c.key} aria-current="page" className={`${base} border-[#1A1A1A]`} style={style}>
            {tile}
          </div>
        ) : (
          // Pasif kutuların kenarı class'ta — hover'da koyulaşsın, görsel hafifçe yaklaşsın
          <Link
            key={c.key}
            href={c.href}
            className={`${base} card-zoom border-[#D9D4CA] hover:border-[#1A1A1A] transition-colors duration-200`}
            style={style}
          >
            {tile}
          </Link>
        );
      })}
    </nav>
  );
}
