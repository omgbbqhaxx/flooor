// Ağlar: header'daki ağ seçicinin (components/NetworkNav.tsx) tek kaynağı.
// art: menüdeki satırın sağına yaslanan görsel (public/networks/).
export const NETWORKS = [
  { key: "base", label: "/base", href: "/", dot: "#0052FF", art: "/networks/base.jpg" },
  { key: "robinhood", label: "/robinhood", href: "/robinhood", dot: "#00C805", art: "/networks/robinhood.jpg" },
  { key: "ethereum", label: "/ethereum", href: "/ethereum", dot: "#627EEA", art: "/networks/ethereum.jpg" },
] as const;

export type NetworkKey = (typeof NETWORKS)[number]["key"];

/** Bulunulan ağ adresten: /ethereum… → ethereum, /robinhood… → robinhood, geri kalan her şey Base. */
export const networkFromPath = (pathname: string): NetworkKey =>
  pathname.startsWith("/ethereum") ? "ethereum" : pathname.startsWith("/robinhood") ? "robinhood" : "base";
