// RPC uç noktaları — tek kaynak. Sıra = deneme sırası (viem fallback).
//
// Alchemy ücretli (compute unit); ücretsiz RPC'ler öne, Alchemy en sona yedek
// olarak kondu (2026-12-18). Ücretsiz RPC'lerin limiti istemci IP'si
// başına; istekler kullanıcıların tarayıcılarından gittiği için her kullanıcı
// kendi kotasını harcıyor. Hepsi flooor.fun'a CORS açık (2026-12-18 test).
//
// Alchemy'ye özgü metotlar (alchemy_getAssetTransfers) ücretsiz RPC'lerde
// -32601 döner; viem fallback bu hatada sıradakine geçer, ama sahiplik
// taraması gereksiz deneme yapmasın diye doğrudan ALCHEMY_URLS'i kullanır.

const ALCHEMY_KEY = "R11AN4bze2Uyhg3V6KZ7m";

export const ALCHEMY_URLS: Record<number, string> = {
  8453: `https://base-mainnet.g.alchemy.com/v2/${ALCHEMY_KEY}`,
  4663: `https://robinhood-mainnet.g.alchemy.com/v2/${ALCHEMY_KEY}`,
  1: `https://eth-mainnet.g.alchemy.com/v2/${ALCHEMY_KEY}`,
};

// Base: publicnode getLogs'u destekliyor (3k blok test edildi);
// mainnet.base.org eth_call için iyi ama getLogs'ta "request limit reached"
// verebiliyor → ikinci. dRPC anahtarı kontrat allowlist'li (warplets yok →
// 403, sıradakine geçer). Ücretsiz base.drpc.org 100 bloktan geniş getLogs'u
// reddettiği için listede yok.
export const BASE_RPC_URLS = [
  "https://base-rpc.publicnode.com",
  "https://mainnet.base.org",
  "https://lb.drpc.live/base/AoBzi9hc10ZYuXKhr5g4Uz-ksgFoq00R8LjmQrxF2MGT",
  ALCHEMY_URLS[8453],
];

// Robinhood Chain: resmi RPC eth_call + getLogs destekliyor. dRPC'nin
// robinhood uç noktası eth_call desteklemiyor (2026-09-09).
export const ROBINHOOD_PUBLIC_RPC = "https://rpc.mainnet.chain.robinhood.com";
export const ROBINHOOD_RPC_URLS = [ROBINHOOD_PUBLIC_RPC, ALCHEMY_URLS[4663]];

// Ethereum mainnet: llamarpc (525) ve cloudflare-eth (Internal error)
// 2026-11-17'de çalışmıyordu.
export const MAINNET_RPC_URLS = [
  "https://ethereum-rpc.publicnode.com",
  "https://eth.drpc.org",
  ALCHEMY_URLS[1],
];
