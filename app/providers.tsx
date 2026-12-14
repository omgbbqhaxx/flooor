"use client";

import { base, mainnet } from "wagmi/chains";
import { defineChain } from "viem";
import type { ReactNode } from "react";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { WagmiProvider, http, fallback, createConfig } from "wagmi";
import { reconnect } from "wagmi/actions";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  RainbowKitProvider,
  connectorsForWallets,
} from "@rainbow-me/rainbowkit";
import {
  metaMaskWallet,
  walletConnectWallet,
  phantomWallet,
  baseAccount,
} from "@rainbow-me/rainbowkit/wallets";

import { Toaster } from "sonner";
import "@rainbow-me/rainbowkit/styles.css";
import { farcasterMiniApp } from "@farcaster/miniapp-wagmi-connector";
import { sdk } from "@farcaster/miniapp-sdk";
import { Attribution } from "ox/erc8021";

const DATA_SUFFIX = Attribution.toDataSuffix({
  codes: ["bc_uzb9vqpt"],
});

const rpcTransports = fallback([
  http("https://base-mainnet.g.alchemy.com/v2/R11AN4bze2Uyhg3V6KZ7m"),
  http(
    "https://lb.drpc.live/base/AoBzi9hc10ZYuXKhr5g4Uz-ksgFoq00R8LjmQrxF2MGT"
  ),
]);

// Robinhood Chain — yeni eklenen ağ, kontratlar henüz deploy edilmedi
export const robinhoodChain = defineChain({
  id: 4663,
  name: "Robinhood Chain",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: {
    default: {
      http: ["https://robinhood-mainnet.g.alchemy.com/v2/R11AN4bze2Uyhg3V6KZ7m"],
    },
  },
  // Canonical Multicall3 is deployed on Robinhood Chain. Without this entry
  // wagmi's readContracts falls back to one eth_call per token, which turns
  // the RH Machines ownership scan (10,000 ownerOf calls) into thousands of
  // requests and the owned-token grid never fills in.
  contracts: {
    multicall3: { address: "0xcA11bde05977b3631167028862bE2a173976CA11" },
  },
});

const robinhoodTransport = http(
  "https://robinhood-mainnet.g.alchemy.com/v2/R11AN4bze2Uyhg3V6KZ7m",
);

// Ethereum mainnet — /ethereum sayfaları. Alchemy app'inde ETH_MAINNET
// 2026-11-17'de açıldı; Alchemy önde (alchemy_getAssetTransfers ile hızlı
// sahiplik taraması), public RPC'ler yedek. chains[0] Base kalmalı:
// chainId verilmeyen çağrılar oraya düşüyor.
const mainnetTransport = fallback([
  http("https://eth-mainnet.g.alchemy.com/v2/R11AN4bze2Uyhg3V6KZ7m"),
  http("https://ethereum-rpc.publicnode.com"),
  // llamarpc (525) ve cloudflare-eth (Internal error) 2026-11-17'de çalışmıyordu.
  http("https://eth.drpc.org"),
]);

// 1️⃣ Project ID
const projectId =
  process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID ||
  "f4be81876ed5bc310bbc1b67612831c3";

// 2️⃣ Wallet connectors
const connectors = connectorsForWallets(
  [
    {
      groupName: "Popular",
      wallets: [
        metaMaskWallet,
        walletConnectWallet,
        baseAccount,
        phantomWallet,
      ],
    },
  ],
  {
    appName: "flooor.fun",
    projectId,
  }
);

// 3️⃣ Wagmi config
const config = createConfig({
  chains: [base, robinhoodChain, mainnet],
  connectors: [...connectors, farcasterMiniApp()],
  transports: { [base.id]: rpcTransports, [robinhoodChain.id]: robinhoodTransport, [mainnet.id]: mainnetTransport },
  // Aynı anda fırlayan eth_call'ları tek Multicall3 çağrısında toplar —
  // RPC compute unit tüketimini ve 429 burst'lerini ciddi azaltır
  batch: { multicall: { wait: 16 } },
  dataSuffix: DATA_SUFFIX,
  ssr: true,
});

// Base Account: sessiz yeniden bağlanma.
// wagmi'nin baseAccount connector'ı (@wagmi/connectors 6.2.0) connect()'te
// isReconnecting'i yok sayıp her seferinde wallet_connect gönderiyor. Base
// Account SDK'sı oturum açıkken bile wallet_connect'i popup'a yolluyor
// (Signer.js); sayfa yüklenirken kullanıcı hareketi olmadığı için tarayıcı
// popup'ı engelliyor ve SDK her yenilemede "flooor.fun wants to continue in
// Base Account" penceresini açıyor. Reconnect sırasında wallet_connect'i
// kayıtlı oturumdan (eth_accounts + eth_chainId — ikisi de popup'sız)
// cevaplıyoruz. Listener kurulumu ve geri kalan her şey connector'ın kendi
// connect()'inde kalıyor; kullanıcının bilerek yaptığı bağlanma değişmiyor.
// Oturum yoksa eth_accounts [] döner → isAuthorized false → buraya hiç gelinmez.
type Eip1193Like = { request: (args: { method: string; params?: unknown }) => Promise<unknown> };
for (const connector of config.connectors) {
  if (connector.type !== "baseAccount") continue;
  const connect = connector.connect.bind(connector);
  connector.connect = (async (params?: { isReconnecting?: boolean }) => {
    if (!params?.isReconnecting) return connect(params as never);
    const provider = (await connector.getProvider()) as Eip1193Like;
    const hadOwnRequest = Object.prototype.hasOwnProperty.call(provider, "request");
    const request = provider.request;
    provider.request = async (args) => {
      if (args.method !== "wallet_connect") return request.call(provider, args);
      const accounts = (await request.call(provider, { method: "eth_accounts" })) as string[];
      const chainId = (await request.call(provider, { method: "eth_chainId" })) as string;
      return { accounts: accounts.map((address) => ({ address, capabilities: {} })), chainIds: [chainId] };
    };
    try {
      return await connect(params as never);
    } finally {
      if (hadOwnRequest) provider.request = request;
      else delete (provider as Partial<Eip1193Like>).request;
    }
  }) as typeof connector.connect;
}

const queryClient = new QueryClient();

export function Providers({ children }: { children: ReactNode }) {
  // /robinhood Robinhood Chain'e bağlı — o rotada RainbowKit'in cüzdana
  // önereceği/zorlayacağı ağ Base değil Robinhood Chain olmalı, diğer tüm
  // sayfalarda olduğu gibi "direkt doğru ağa bağlan" davranışı için.
  const pathname = usePathname();
  const initialChain = pathname?.startsWith("/robinhood")
    ? robinhoodChain
    : pathname?.startsWith("/ethereum")
      ? mainnet
      : base;

  // Farcaster/Base mini-app splash ekranını kapat. Render sırasında değil,
  // içerik gerçekten BOYANDIKTAN sonra çağırıyoruz — erken çağrılırsa host
  // splash'i kaldırır ama native WebView'lar CSS/font yüklenene kadar
  // varsayılan olarak SİYAH gösterdiği için bu, (yavaş bağlantıda uzayabilen)
  // bir siyah ekran olarak görünür. Sadece 2 rAF beklemek CSS/font'un fiilen
  // uygulandığını garanti etmiyor; bu yüzden font yüklenmesini de bekliyoruz
  // — yine de sonsuza kadar takılı kalmasın diye 3sn'lik bir üst sınır var.
  useEffect(() => {
    let cancelled = false;
    const callReady = () => {
      if (cancelled) return;
      cancelled = true;
      clearTimeout(fallbackTimer);
      try {
        sdk?.actions?.ready?.();
      } catch {
        // mini-app bağlamı dışında (normal web) — sorun değil
      }
    };
    (async () => {
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      });
      try {
        if (typeof document !== "undefined" && "fonts" in document) {
          await Promise.race([
            document.fonts.ready,
            new Promise((resolve) => setTimeout(resolve, 1500)),
          ]);
        }
      } catch {
        // font durumu okunamadı — yine de devam et
      }
      // fonts.ready resolve olması, tarayıcının o fontu bir frame'e fiilen
      // BOYADIĞI anlamına gelmez — aradaki gecikme cihaza/ağa göre değişir
      // ve bazı açılışlarda host splash'i kapatırken içerik hâlâ boyanmamış
      // olabilir. Bir frame daha bekleyip garantiye alıyoruz.
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      callReady();
    })();
    const fallbackTimer = setTimeout(callReady, 3000);
    return () => {
      cancelled = true;
      clearTimeout(fallbackTimer);
    };
  }, []);

  // <WagmiProvider>'ın varsayılan reconnectOnMount'u TÜM bağlayıcıları
  // (storage'da kayıtlı olan her connector'ı) sessizce reconnect etmeye
  // çalışır — bu yüzden normal masaüstü tarayıcıda MetaMask'e zaten bağlıyken
  // farcasterMiniApp connector'ı da eth_accounts ister ve miniapp SDK
  // köprüsü üzerinden istenmeyen bir Base App bağlanma denemesi/popup'ı
  // tetikler. Bunu kapatıp reconnect'i kendimiz kontrollü şekilde yapıyoruz:
  // gerçekten bir mini-app içinde değilsek farcasterMiniApp'i hariç tutuyoruz.
  //
  // DİKKAT — reconnect, wagmi'nin hydration'ı bittikten SONRA çalışmalı.
  // ssr: true iken <Hydrate> store'u async rehydrate ediyor ve EIP-6963 ile
  // keşfedilen cüzdan connector'larını (MetaMask "io.metamask", Rabby,
  // Coinbase eklentisi…) config.connectors'a ancak bu bittikten sonra
  // ekliyor; hemen ardından da storage'dan gelen connections'ı sıfırlıyor.
  // Erken reconnect edersek bu connector'lar listede olmuyor ve kullanıcı her
  // sayfa yenilemesinde cüzdanı yeniden bağlamak zorunda kalıyor (window.ethereum
  // MetaMask değilken RainbowKit MetaMask'e io.metamask üzerinden bağlanıyor).
  useEffect(() => {
    (async () => {
      // wagmi'nin store tipi buradaki zustand sürümüyle `never` çözülüyor;
      // kullandığımız iki persist metodunu yerel olarak tipliyoruz.
      const persist = (
        config._internal.store as unknown as {
          persist?: {
            hasHydrated: () => boolean;
            onFinishHydration: (fn: () => void) => () => void;
          };
        }
      ).persist;
      if (persist && !persist.hasHydrated()) {
        await new Promise<void>((resolve) => {
          // Storage okunamazsa hydration listener'ı hiç tetiklenmeyebilir —
          // reconnect sonsuza kadar beklemesin.
          const timer = setTimeout(done, 3000);
          const unsubscribe = persist.onFinishHydration(done);
          function done() {
            clearTimeout(timer);
            unsubscribe();
            resolve();
          }
        });
      }
      // onFinishHydration, <Hydrate>'in onMount'u EIP-6963 connector'larını
      // eklemeden ve connections'ı sıfırlamadan hemen önce tetikleniyor —
      // onun da bitmesi için bir makro-tick bekle.
      await new Promise((resolve) => setTimeout(resolve, 0));

      let isMiniApp = false;
      try {
        isMiniApp = await sdk.isInMiniApp();
      } catch {
        isMiniApp = false;
      }
      const connectorsToReconnect = isMiniApp
        ? config.connectors
        : config.connectors.filter((c) => c.type !== farcasterMiniApp.type);
      try {
        await reconnect(config, { connectors: connectorsToReconnect });
      } catch {
        // reconnect denemesi başarısız olsa da uygulamayı bloklamaz
      }
    })();
  }, []);

  return (
    <WagmiProvider config={config} reconnectOnMount={false}>
      <QueryClientProvider client={queryClient}>
        <RainbowKitProvider
          initialChain={initialChain}
          appInfo={{
            appName: "flooor.fun",
            learnMoreUrl: "https://flooor.fun",
          }}
        >
          <Toaster position="top-right" richColors closeButton />
          {children}
        </RainbowKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
