"use client";

import { toast } from "sonner";
import SiteHeader from "@/app/components/SiteHeader";
import CollectionSwitcher from "@/app/components/CollectionSwitcher";
import { FAINT, GOLD, GREEN, HAIRLINE, INK, IVORY, MUTED, PLINTH, RED, SANS, SERIF, smallCaps } from "@/app/lib/theme";
import { EpochTimeline } from "@/app/components/EpochTimeline";
import Footer from "@/app/components/Footer";
import LotStats from "@/app/components/LotStats";
import { guardSignOrClaim } from "@/app/lib/signGuard";
import { bulkSignOrClaim, supportsAtomicBatch } from "@/app/lib/bulkSignOrClaim";
import { STOCK, buildStockSwapCall, exactClaimShare, formatStock, quoteStock, stockXMention } from "@/app/lib/claimAsStock";
import { awaitTx } from "@/app/lib/awaitTx";
import { batchApproveAndSell } from "@/app/lib/approveAndSell";
import WorkCard from "@/app/components/WorkCard";

import { useState, useCallback, useEffect, useMemo, useRef } from "react";
import { useConfig, useAccount, useSwitchChain } from "wagmi";
import { writeContract, readContract, getBalance, getPublicClient, sendCalls, sendTransaction, waitForCallsStatus } from "wagmi/actions";
import { base } from "wagmi/chains";
import {
  parseEther,
  formatEther,
  keccak256,
  encodePacked,
  namehash,
  toHex,
  isAddress,
  parseAbi,
  type Address,
} from "viem";
import { Attribution } from "ox/erc8021";
import { sdk } from "@farcaster/miniapp-sdk";
import { Playfair_Display, Inter } from "next/font/google";
import confetti from "canvas-confetti";

import LOOPERS_ABI from "@/app/abi/loopers.json";
import NFT_ABI from "@/app/abi/nft.json";
import { scanOwnedTokenIds } from "@/app/lib/scanOwnedTokenIds";
import { HoloFrame } from "@/app/components/HoloFrame";
import { MAX_LOG_BLOCK_RANGE } from "@/app/lib/logRange";
import { startVisibleInterval } from "@/app/lib/visibleInterval";

const playfair = Playfair_Display({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
  variable: "--font-serif",
});
const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-sans",
});

const BUILDER_CODE = "bc_uzb9vqpt";
const DATA_SUFFIX = Attribution.toDataSuffix({ codes: [BUILDER_CODE] });

const retryWithBackoff = async (
  fn: () => Promise<unknown>,
  maxRetries: number = 3,
  baseDelay: number = 1000,
): Promise<unknown> => {
  let lastError: Error;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error as Error;
      if (attempt === maxRetries) throw lastError;
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      const isRetryableError =
        errorMessage.includes("429") ||
        errorMessage.includes("Too Many Requests") ||
        errorMessage.includes("ERR_CONNECTION_RESET") ||
        errorMessage.includes("ERR_TIMED_OUT") ||
        errorMessage.includes("timeout");
      if (!isRetryableError) throw lastError;
      const delay = baseDelay * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  throw lastError!;
};

const isUserRejectedError = (error: unknown): boolean => {
  const message =
    (error instanceof Error ? error.message : String(error)).toLowerCase();
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? (error as { code?: unknown }).code
      : undefined;
  return (
    code === 4001 ||
    message.includes("user rejected") ||
    message.includes("user denied") ||
    message.includes("rejected the request") ||
    message.includes("action_rejected")
  );
};

// "1234567" -> "1.2M", "42000" -> "42K" — market cap rozetinde kısa gösterim
const formatCompactUsd = (n: number): string => {
  if (n >= 1_000_000) {
    const v = n / 1_000_000;
    return `${Number.isInteger(v) ? v.toFixed(0) : v.toFixed(1)}M`;
  }
  if (n >= 1_000) {
    const v = n / 1_000;
    return `${Number.isInteger(v) ? v.toFixed(0) : v.toFixed(1)}K`;
  }
  return n.toFixed(0);
};

// --- Bildirim sesi: Web Audio API ---
// Birincil yol <audio> elementi: iOS'ta "medya" sayıldığı için telefonun
// sessiz anahtarından ETKİLENMEZ (Web Audio sessiz modda tamamen susar).
// Yedek yol Web Audio buffer'ı. İkisinin de kilidi ilk kullanıcı
// dokunuşunda açılır ve oturum boyunca açık kalır.
let chimeMuted = true; // varsayılan kapalı — header'daki zil düğmesiyle senkron
let chimeEl: HTMLAudioElement | null = null;
let chimeElUnlocked = false;
let audioCtx: AudioContext | null = null;
let chimeBuffer: AudioBuffer | null = null;
let chimeBufferPromise: Promise<void> | null = null;

const ensureChimeEl = (): HTMLAudioElement | null => {
  if (typeof window === "undefined") return null;
  if (!chimeEl) {
    chimeEl = new Audio("/chime.mp3?v=2");
    chimeEl.preload = "auto";
    (chimeEl as unknown as { playsInline?: boolean }).playsInline = true;
  }
  return chimeEl;
};

const ensureAudioCtx = (): AudioContext | null => {
  if (typeof window === "undefined") return null;
  if (!audioCtx) {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return null;
    audioCtx = new Ctor();
  }
  return audioCtx;
};

const loadChimeBuffer = (ctx: AudioContext) => {
  if (!chimeBufferPromise) {
    chimeBufferPromise = fetch("/chime.mp3?v=2")
      .then((r) => r.arrayBuffer())
      .then((buf) => ctx.decodeAudioData(buf))
      .then((decoded) => {
        chimeBuffer = decoded;
      })
      .catch(() => {
        chimeBufferPromise = null; // sonraki denemede tekrar indirilsin
      });
  }
  return chimeBufferPromise;
};

// Her kullanıcı etkileşiminde çağrılır; iki yolun da kilidini açar.
// Açıldıktan sonra no-op.
const unlockChime = () => {
  // Ses kapalıyken audio elementini hiç çalmaya gerek yok — özellikle iOS
  // volume=0'ı yok saydığı için bu "sessiz" unlock denemesi orada kısa ama
  // GERÇEKTEN duyulabilir bir sese dönüşüyordu. Sadece ses açıkken kilit aç.
  if (chimeMuted) return;
  const el = ensureChimeEl();
  if (el && !chimeElUnlocked) {
    // Gesture içinde sessiz (volume=0) çal-durdur: elementi kilitten çıkarır.
    // iOS volume'u yok sayar — orada ilk dokunuşta kısa bir ses duyulabilir,
    // zararsız.
    try {
      el.volume = 0;
      const p = el.play();
      if (p) {
        p.then(() => {
          el.pause();
          el.currentTime = 0;
          el.volume = 1;
          chimeElUnlocked = true;
        }).catch(() => {
          el.volume = 1;
        });
      }
    } catch {
      // element kilidi açılamadı — Web Audio yolu hâlâ denenecek
    }
  }
  const ctx = ensureAudioCtx();
  if (ctx) {
    if (ctx.state === "suspended") void ctx.resume().catch(() => {});
    void loadChimeBuffer(ctx);
  }
};

const playViaWebAudio = (): boolean => {
  const ctx = ensureAudioCtx();
  if (ctx && ctx.state === "running" && chimeBuffer) {
    try {
      const src = ctx.createBufferSource();
      src.buffer = chimeBuffer;
      src.connect(ctx.destination);
      src.start();
      return true;
    } catch {
      // Web Audio çalamadı
    }
  }
  return false;
};

let pendingChime = false;

const playChime = () => {
  if (chimeMuted) return;
  if (typeof document !== "undefined" && document.hidden) {
    // Sayfa arka plandayken (örn. bid onayı için cüzdan uygulamasına
    // geçilmişken) tarayıcı sesi düşürür — öne dönüşte çalmak üzere beklet
    pendingChime = true;
    return;
  }
  // Önce <audio> elementi (iOS sessiz anahtarına takılmaz), olmazsa Web Audio
  const el = ensureChimeEl();
  if (el && chimeElUnlocked) {
    try {
      el.currentTime = 0;
      el.volume = 1;
      const p = el.play();
      if (p)
        p.catch(() => {
          playViaWebAudio();
        });
      return;
    } catch {
      // element yolu çalışmadı — Web Audio'ya düş
    }
  }
  if (!playViaWebAudio() && el) {
    // Son çare: kilit açılmamış olsa da dene; tarayıcı izin veriyorsa çalar
    try {
      el.currentTime = 0;
      void el.play().catch(() => {});
    } catch {
      // ses çalınamadı — kritik değil
    }
  }
};

// Sayfa öne dönünce bekleyen sesi çal
const flushPendingChime = () => {
  if (pendingChime && typeof document !== "undefined" && !document.hidden) {
    pendingChime = false;
    playChime();
  }
};

// Çoklu teklif kuyruklu market (bkz. contracts/mainnetcontracts/basquiat/loopers.sol):
// teklif placeBatchBid(qty, unitPrice), satış sellToHighest(tokenId, acceptedPrice)
const CONTRACT_ADDR = "0xA89A3c43d5C192603a3575a1770FD1185430e563" as const;
// Kontrattaki MAX_BID_QTY ile aynı
const MAX_BID_QTY = 100;
type QueuedBid = { bidder: string; unitPrice: bigint; qty: bigint };

// Önerilen teklif: kontratın nextMinBid'i (top × 1.02) üstüne ~%0.1 pay → top × ~1.021.
// 6 ondalığa YUKARI yuvarlanır (+1 adım); aşağı yuvarlama "Bid too low" revert'ine yol açardı.
function ceilTo6(wei: bigint): string {
  const step = BigInt(10) ** BigInt(12);
  const padded = wei + wei / BigInt(1000);
  return formatEther((padded / step + BigInt(1)) * step);
}
const COLLECTION_ADDR = "0x1649CD37f4748807b4882FC48765bA0B2aFfa94a" as const;
const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";
const IS_DEPLOYED = CONTRACT_ADDR.toLowerCase() !== ZERO_ADDRESS;

// Hisse butonu siyahı; sadece "Claim as <hisse>" butonunda
const STOCK_BLACK = "#000000";

// Loopers public mint (koleksiyon kontratı, LoopersUpgradeable). Mint açıkken
// bid kutusu yerine mint butonları gösterilir; kapanınca/bitince bid'e dönülür.
// publicMint msg.value == PUBLIC_PRICE * quantity tam eşitliği ister.
const MINT_ABI = parseAbi([
  "function publicMint(uint256 quantity) payable",
  "function PUBLIC_PRICE() view returns (uint256)",
  "function PUBLIC_WALLET_LIMIT() view returns (uint256)",
  "function remainingPaidPublicSupply() view returns (uint256)",
  "function publicMintClosed() view returns (bool)",
  "function publicSaleConfigured() view returns (bool)",
  "function publicSaleStart() view returns (uint64)",
  "function publicSaleEnd() view returns (uint64)",
  "function paused() view returns (bool)",
  "function mintedByWallet(address) view returns (uint256)",
]);
const MINT_QTY_OPTIONS = [1, 5, 10] as const;
// Mint başına flooor'a giden sabit hizmet ücreti (USD). ETH karşılığı anlık
// fiyattan hesaplanır; fiyat yoksa MINT_FEE_FALLBACK_ETH kullanılır.
// Koleksiyon kontratında referral yok, ücret ayrı bir ETH transferi olarak
// mint ile aynı batch'te (EIP-5792) gönderilir; batch desteklenmiyorsa
// mint sonrasında ikinci tx olarak istenir.
const MINT_FEE_ADDR = "0xa0Cf2260CA43252A3620e80A5CFE40968f042634" as const;
const MINT_FEE_USD = 1;
const MINT_FEE_FALLBACK_ETH = "0.0003";
type MintInfo = {
  active: boolean;
  price: bigint;
  walletLimit: number;
  remaining: number;
  mintedByWallet: number;
};

// Claim/sell başarılı olduğunda "Realistic Look" konfeti: farklı hız/yayılımda
// beş ardışık patlama, site paletiyle (mürekkep/yeşil/altın/fildişi).
// prefers-reduced-motion'da hiç tetiklenmez.
const fireConfetti = () => {
  if (typeof window === "undefined") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  const palette = [INK, GREEN, GOLD, IVORY];
  const count = 200;
  const defaults = { origin: { y: 0.7 }, colors: palette };
  const fire = (particleRatio: number, opts: confetti.Options) => {
    void confetti({
      ...defaults,
      ...opts,
      particleCount: Math.floor(count * particleRatio),
    });
  };
  fire(0.25, { spread: 26, startVelocity: 55 });
  fire(0.2, { spread: 60 });
  fire(0.35, { spread: 100, decay: 0.91, scalar: 0.8 });
  fire(0.1, { spread: 120, startVelocity: 25, decay: 0.92, scalar: 1.2 });
  fire(0.1, { spread: 120, startVelocity: 45 });
};

const BASENAME_L2_RESOLVER_ADDRESS = "0xC6d566A56A1aFf6508b41f6c90ff131615583BCD" as const;
const L2_RESOLVER_ABI = [
  {
    inputs: [{ name: "node", type: "bytes32" }],
    name: "name",
    outputs: [{ name: "", type: "string" }],
    stateMutability: "view",
    type: "function",
  },
] as const;

const convertChainIdToCoinType = (chainId: number): string => {
  const coinType = (0x80000000 | chainId) >>> 0;
  return coinType.toString(16).toUpperCase();
};

const convertReverseNodeToBytes = (address: Address, chainId: number) => {
  const addressFormatted = address.toLowerCase().substring(2);
  const addressNode = keccak256(toHex(addressFormatted));
  const baseReverseNode = namehash(`${convertChainIdToCoinType(chainId)}.reverse`);
  return keccak256(
    encodePacked(["bytes32", "bytes32"], [baseReverseNode, addressNode]),
  );
};


const LOOPERS_IMG =
  "https://i2c.seadn.io/collection/loopers-639312714/image_type_section_media/b5d3e9fbc1c2a0e09e40d824d2a9f5/37b5d3e9fbc1c2a0e09e40d824d2a9f5.png";


type PhaseInfo = {
  currentPhase: string;
  eid: bigint;
  elapsed: bigint;
  remaining: bigint;
};

// Token URI'den görsel çıkarımı — saf yardımcılar, bileşen dışında
const resolveUri = (uri: string): string => {
  if (uri.startsWith("ipfs://")) {
    return `https://ipfs.filebase.io/ipfs/${uri.replace("ipfs://", "")}`;
  }
  // Loopers metadata Arweave'de: tokenURI https, image alanı "ar://<txid>"
  if (uri.startsWith("ar://")) {
    return `https://arweave.net/${uri.replace("ar://", "")}`;
  }
  return uri;
};

const decodeTokenImage = (tokenURI: string): string | null => {
  try {
    if (tokenURI.startsWith("data:application/json;base64,")) {
      const jsonData = JSON.parse(atob(tokenURI.split(",")[1]));
      if (jsonData.image_data) {
        return `data:image/svg+xml;base64,${btoa(jsonData.image_data)}`;
      }
      if (jsonData.image) return resolveUri(jsonData.image);
      return null;
    }
    return resolveUri(tokenURI);
  } catch {
    return null;
  }
};


export default function LoopersPage() {
  const config = useConfig();

  useEffect(() => {
    document.title = "Loopers · flooor.fun — 5% royalty accumulates in the daily vault — 16-hour sign phase, 8-hour claim phase";
  }, []);
  const { address, chain: connectedChain } = useAccount();
  const { switchChainAsync } = useSwitchChain();

  const [bidInput, setBidInput] = useState("");
  // placeBatchBid adedi (kontrat: 1-MAX_BID_QTY); bidInput adet başı fiyat
  const [bidQty, setBidQty] = useState(1);
  // sellToHighest'e acceptedPrice olarak giden en yüksek teklif (wei)
  const currentBidWeiRef = useRef<bigint>(BigInt(0));
  const [bidQueue, setBidQueue] = useState<QueuedBid[]>([]);
  const [bidderNames, setBidderNames] = useState<Record<string, string>>({});
  const bidderNameRequested = useRef<Set<string>>(new Set());
  const [showAllBids, setShowAllBids] = useState(false);
  const [bidError, setBidError] = useState(false);
  const [phaseInfo, setPhaseInfo] = useState<PhaseInfo | null>(null);
  const [remainingTimeDisplay, setRemainingTimeDisplay] = useState<number>(0);
  const [dailySigners, setDailySigners] = useState<number>(0);
  const [dailyVault, setDailyVault] = useState<string>("0");
  const [currentBid, setCurrentBid] = useState<string>("0");
  const [activeBidder, setActiveBidder] = useState<string>("");
  const [activeBidderName, setActiveBidderName] = useState<string>("");
  const [userNFTs, setUserNFTs] = useState<bigint[]>([]);
  const [collectionSupply, setCollectionSupply] = useState<number | null>(null);
  const [nftImages, setNftImages] = useState<{ [key: string]: string }>({});
  const [nftApprovalStatus, setNftApprovalStatus] = useState<{ [key: string]: boolean }>({});
  const [nftSignedStatus, setNftSignedStatus] = useState<{ [key: string]: boolean }>({});
  const [nftClaimedStatus, setNftClaimedStatus] = useState<{ [key: string]: boolean }>({});
  const [nftBusy, setNftBusy] = useState<{ [key: string]: boolean }>({});
  const [bulkBusy, setBulkBusy] = useState<boolean>(false);
  const [bulkStage, setBulkStage] = useState<string>("");
  // "Claim as <hisse>" için ön izleme: bugünkü claim'in tamamı kaç hisse eder
  const [stockQuote, setStockQuote] = useState<bigint | null>(null);
  const [isBidding, setIsBidding] = useState<boolean>(false);
  const [mintInfo, setMintInfo] = useState<MintInfo | null>(null);
  const [mintingQty, setMintingQty] = useState<number | null>(null);
  const [pendingSendTokenId, setPendingSendTokenId] = useState<bigint | null>(null);
  const [sendAddressInput, setSendAddressInput] = useState("");
  const [sendAddressError, setSendAddressError] = useState(false);
  const [expandedCards, setExpandedCards] = useState<{ [key: string]: boolean }>({});
  const [armedSell, setArmedSell] = useState<{ [key: string]: boolean }>({});
  const armedSellTimers = useRef<{ [key: string]: ReturnType<typeof setTimeout> }>({});
  const [ethPrice, setEthPrice] = useState<number | null>(null);
  const [yieldPerSigner, setYieldPerSigner] = useState<string>("0");
  const [chainMinBid, setChainMinBid] = useState<string>("0");
  const [chainNextMinBid, setChainNextMinBid] = useState<string>("0");
  const [sharePrompt, setSharePrompt] = useState<{
    type: "sign" | "claim" | "bid" | "sell" | "mint";
    text: string;
  } | null>(null);
  // Token görselleri zincirde değişmediği için oturum boyunca cache'lenir
  const nftImageCache = useRef<{ [key: string]: string }>({});
  // fetchAllData turları üst üste binmesin — önceki tur bitmeden yenisi başlamaz
  const fetchInFlight = useRef(false);
  const [soundOn, setSoundOn] = useState(false);

  // Kaydedilmiş ses tercihini yükle — varsayılan kapalı, kullanıcı açtıysa hatırla
  useEffect(() => {
    try {
      if (localStorage.getItem("flooor-sound") === "on") {
        chimeMuted = false;
        setSoundOn(true);
      }
    } catch {
      // localStorage erişilemedi — varsayılan kapalı kalır
    }
  }, []);

  // Zil düğmesi: sesi aç/kapat. Açarken örneği hemen çalar — hem ses
  // kilidini garantili açar hem kullanıcı sistemin kurulduğunu duyar.
  const toggleSound = useCallback(() => {
    const next = chimeMuted; // kapalıysa açıyoruz
    chimeMuted = !next;
    setSoundOn(next);
    try {
      localStorage.setItem("flooor-sound", next ? "on" : "off");
    } catch {
      // tercih kaydedilemedi — oturum içinde yine geçerli
    }
    if (next) {
      // Gesture içindeyiz: elementi doğrudan çal (örnek + kilit tek adımda)
      const el = ensureChimeEl();
      if (el) {
        try {
          el.currentTime = 0;
          el.volume = 1;
          const p = el.play();
          if (p)
            p.then(() => {
              chimeElUnlocked = true;
            }).catch(() => {
              playViaWebAudio();
            });
        } catch {
          playViaWebAudio();
        }
      }
      const ctx = ensureAudioCtx();
      if (ctx) {
        if (ctx.state === "suspended") void ctx.resume().catch(() => {});
        void loadChimeBuffer(ctx);
      }
      toast.success("Bid sound on — you'll hear this chime on new bids.");
    } else {
      toast.info("Bid sound off.");
    }
  }, []);

  const fmtEth = useCallback((eth: string) => {
    const n = parseFloat(eth);
    if (!n || isNaN(n)) return "0";
    if (n >= 1) return n.toFixed(3);
    if (n >= 0.001) return n.toFixed(4);
    return n.toFixed(6);
  }, []);

  const fetchEthPrice = useCallback(async () => {
    try {
      const res = await fetch(
        "https://api.binance.com/api/v3/ticker/price?symbol=ETHUSDT",
      );
      const data = await res.json();
      setEthPrice(parseFloat(data.price));
    } catch {
      // sessizce geç, fiyat null kalır
    }
  }, []);

  useEffect(() => {
    fetchEthPrice();
    const interval = setInterval(fetchEthPrice, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, [fetchEthPrice]);

  const toUsd = useCallback(
    (eth: string) => {
      if (!ethPrice) return null;
      const val = parseFloat(eth) * ethPrice;
      if (isNaN(val) || val === 0) return null;
      return val < 0.01 ? `$${val.toFixed(4)}` : `$${val.toFixed(2)}`;
    },
    [ethPrice],
  );

  const ensureBase = useCallback(async () => {
    if (connectedChain?.id !== base.id) {
      try {
        await switchChainAsync({ chainId: base.id });
      } catch (error) {
        console.error("Failed to switch network:", error);
        toast.error("Couldn't switch to Base — please switch manually in your wallet.");
        throw new Error("Please switch to Base network to continue");
      }
    }
  }, [connectedChain, switchChainAsync]);

  const getPhaseInfo = useCallback(async () => {
    if (!IS_DEPLOYED) return;
    try {
      const info = (await retryWithBackoff(async () => {
        return (await readContract(config, {
          address: CONTRACT_ADDR,
          abi: LOOPERS_ABI,
          functionName: "getPhaseInfo",
          args: [],
        })) as [string, bigint, bigint, bigint];
      })) as [string, bigint, bigint, bigint];
      const [currentPhase, eid, elapsed, remaining] = info;
      setPhaseInfo({ currentPhase, eid, elapsed, remaining });
      setRemainingTimeDisplay(Number(remaining));
    } catch (error) {
      console.error("Error getting phase info:", error);
    }
  }, [config]);

  const getDailySigners = useCallback(async () => {
    if (!IS_DEPLOYED) return;
    try {
      const currentEpochStart = (await retryWithBackoff(async () => {
        return (await readContract(config, {
          address: CONTRACT_ADDR,
          abi: LOOPERS_ABI,
          functionName: "currentEpochStart",
          args: [],
        })) as bigint;
      })) as bigint;
      const signersCount = (await retryWithBackoff(async () => {
        return (await readContract(config, {
          address: CONTRACT_ADDR,
          abi: LOOPERS_ABI,
          functionName: "partCount",
          args: [currentEpochStart],
        })) as bigint;
      })) as bigint;
      setDailySigners(Number(signersCount));
    } catch (error) {
      console.error("Error getting daily signers:", error);
    }
  }, [config]);

  const getDailyVault = useCallback(async () => {
    if (!IS_DEPLOYED) return;
    try {
      // Claim fazında ilk claim, havuzu poolSnap[epoch]'a kilitleyip
      // poolAccrued'u sıfırlar. Vault olarak hep poolAccrued'u göstermek,
      // ilk claim'den sonra herkese 0 gösterir (ve paylaşım metnine $0
      // yazar). Doğrusu: snapshot alındıysa poolSnap, alınmadıysa poolAccrued.
      const [poolAccrued, epochStart] = (await Promise.all([
        retryWithBackoff(async () => {
          return (await readContract(config, {
            address: CONTRACT_ADDR,
            abi: LOOPERS_ABI,
            functionName: "poolAccrued",
            args: [],
          })) as bigint;
        }),
        retryWithBackoff(async () => {
          return (await readContract(config, {
            address: CONTRACT_ADDR,
            abi: LOOPERS_ABI,
            functionName: "currentEpochStart",
            args: [],
          })) as bigint;
        }),
      ])) as [bigint, bigint];
      const poolSnap = (await retryWithBackoff(async () => {
        return (await readContract(config, {
          address: CONTRACT_ADDR,
          abi: LOOPERS_ABI,
          functionName: "poolSnap",
          args: [epochStart],
        })) as bigint;
      })) as bigint;
      const effectivePool = poolSnap > BigInt(0) ? poolSnap : poolAccrued;
      setDailyVault(parseFloat(formatEther(effectivePool)).toFixed(8));
    } catch (error) {
      console.error("Error getting daily vault:", error);
    }
  }, [config]);

  const getChainMinBid = useCallback(async () => {
    if (!IS_DEPLOYED) return;
    try {
      const minBid = (await retryWithBackoff(async () => {
        return (await readContract(config, {
          address: CONTRACT_ADDR,
          abi: LOOPERS_ABI,
          functionName: "minbidAM",
          args: [],
        })) as bigint;
      })) as bigint;
      const nextMin = (await retryWithBackoff(async () => {
        return (await readContract(config, {
          address: CONTRACT_ADDR,
          abi: LOOPERS_ABI,
          functionName: "nextMinBid",
          args: [],
        })) as bigint;
      })) as bigint;
      setChainMinBid(formatEther(minBid));
      setChainNextMinBid(ceilTo6(nextMin));
    } catch (error) {
      console.error("Error getting chain min bid:", error);
    }
  }, [config]);

  const getBidQueue = useCallback(async () => {
    if (!IS_DEPLOYED) return;
    try {
      const rows = (await retryWithBackoff(async () => {
        return (await readContract(config, {
          address: CONTRACT_ADDR,
          abi: LOOPERS_ABI,
          functionName: "getAllBids",
          args: [],
          chainId: base.id,
        })) as readonly QueuedBid[];
      })) as readonly QueuedBid[];
      setBidQueue(rows.map((r) => ({ bidder: r.bidder, unitPrice: r.unitPrice, qty: r.qty })));
      // Basename'leri arka planda, adres başına bir kez çöz
      for (const r of rows) {
        const key = r.bidder.toLowerCase();
        if (bidderNameRequested.current.has(key)) continue;
        bidderNameRequested.current.add(key);
        void (async () => {
          try {
            const name = (await readContract(config, {
              address: BASENAME_L2_RESOLVER_ADDRESS,
              abi: L2_RESOLVER_ABI,
              functionName: "name",
              args: [convertReverseNodeToBytes(r.bidder as Address, base.id)],
              chainId: base.id,
            })) as string;
            if (name) setBidderNames((prev) => ({ ...prev, [key]: name }));
          } catch {
            // basename yok — kısaltılmış adres gösterilir
          }
        })();
      }
    } catch (error) {
      // Geçici RPC hatasında mevcut listeyi koru
      console.error("Error getting bid queue:", error);
    }
  }, [config]);

  const getCurrentBid = useCallback(async () => {
    if (!IS_DEPLOYED) return;
    void getBidQueue();
    try {
      const activeBidAmount = (await retryWithBackoff(async () => {
        return (await readContract(config, {
          address: CONTRACT_ADDR,
          abi: LOOPERS_ABI,
          functionName: "activebidAM",
          args: [],
        })) as bigint;
      })) as bigint;
      currentBidWeiRef.current = activeBidAmount;
      setCurrentBid(parseFloat(formatEther(activeBidAmount)).toFixed(8));
    } catch (error) {
      console.error("Error getting current bid:", error);
    }
  }, [config, getBidQueue]);

  const getActiveBidder = useCallback(async () => {
    if (!IS_DEPLOYED) return;
    try {
      const bidderAddress = (await retryWithBackoff(async () => {
        return (await readContract(config, {
          address: CONTRACT_ADDR,
          abi: LOOPERS_ABI,
          functionName: "activeBidder",
          args: [],
        })) as string;
      })) as string;
      setActiveBidder(bidderAddress);
      if (bidderAddress && bidderAddress !== ZERO_ADDRESS) {
        try {
          const baseName = (await retryWithBackoff(async () => {
            return (await readContract(config, {
              address: BASENAME_L2_RESOLVER_ADDRESS,
              abi: L2_RESOLVER_ABI,
              functionName: "name",
              args: [convertReverseNodeToBytes(bidderAddress as Address, base.id)],
              chainId: base.id,
            })) as string;
          })) as string;
          setActiveBidderName(
            baseName && baseName !== ""
              ? baseName
              : `${bidderAddress.slice(0, 6)}...${bidderAddress.slice(-4)}`,
          );
        } catch {
          setActiveBidderName(
            `${bidderAddress.slice(0, 6)}...${bidderAddress.slice(-4)}`,
          );
        }
      } else {
        setActiveBidderName("");
      }
    } catch (error) {
      // Geçici RPC hatasında mevcut bidder bilgisini koru — sıfırlamak flicker yaratıyor
      console.error("Error getting active bidder:", error);
    }
  }, [config]);

  // Loopers koleksiyonu ERC721Enumerable değil (tokenOfOwnerByIndex yok —
  // bkz. supportsInterface(0x780e9d63) === false) ve tokenId'ler ardışık da
  // değil (1..totalSupply aralığının çok dışında ID'ler mevcut — bkz.
  // scanOwnedTokenIds.ts). Bu yüzden sahiplik Alchemy'nin transfer
  // indeksinden (alchemy_getAssetTransfers) tespit ediliyor.
  const getCollectionSupply = useCallback(async () => {
    if (!config) return;
    try {
      const supply = (await retryWithBackoff(async () => {
        return (await readContract(config, {
          address: COLLECTION_ADDR,
          abi: NFT_ABI,
          functionName: "totalSupply",
          args: [],
        })) as bigint;
      })) as bigint;
      setCollectionSupply(Number(supply));
    } catch (error) {
      console.error("Error getting collection supply:", error);
    }
  }, [config]);

  // Mint durumu: fiyat, cüzdan limiti, kalan adet ve satışın açık olup olmadığı
  const getMintInfo = useCallback(async () => {
    if (!config) return;
    try {
      const rd = <T,>(functionName: string, args: unknown[] = []) =>
        retryWithBackoff(() =>
          readContract(config, {
            address: COLLECTION_ADDR,
            abi: MINT_ABI,
            functionName: functionName as never,
            args: args as never,
            chainId: base.id,
          }),
        ) as Promise<T>;
      const [price, limit, remaining, closed, configured, start, end, paused] =
        await Promise.all([
          rd<bigint>("PUBLIC_PRICE"),
          rd<bigint>("PUBLIC_WALLET_LIMIT"),
          rd<bigint>("remainingPaidPublicSupply"),
          rd<boolean>("publicMintClosed"),
          rd<boolean>("publicSaleConfigured"),
          rd<bigint>("publicSaleStart"),
          rd<bigint>("publicSaleEnd"),
          rd<boolean>("paused"),
        ]);
      const minted = address ? await rd<bigint>("mintedByWallet", [address]) : BigInt(0);
      const now = BigInt(Math.floor(Date.now() / 1000));
      const active =
        configured && !closed && !paused && remaining > BigInt(0) && now >= start && now < end;
      setMintInfo({
        active,
        price,
        walletLimit: Number(limit),
        remaining: Number(remaining),
        mintedByWallet: Number(minted),
      });
    } catch (error) {
      console.error("Error getting mint info:", error);
    }
  }, [config, address]);

  useEffect(() => {
    // Gizli sekmede durur (RPC tasarrufu)
    return startVisibleInterval(getMintInfo, 30_000, null);
  }, [getMintInfo]);

  const getUserNFTs = useCallback(async () => {
    if (!address || !config) {
      setUserNFTs((prev) => (prev.length === 0 ? prev : []));
      return;
    }
    try {
      const ids = await scanOwnedTokenIds({
        config,
        collectionAddress: COLLECTION_ADDR,
        abi: NFT_ABI,
        owner: address,
        retryWithBackoff,
      });

      // Liste değişmediyse referansı koru — downstream effect zincirini tetiklemez
      setUserNFTs((prev) =>
        prev.length === ids.length && prev.every((v, i) => v === ids[i])
          ? prev
          : ids,
      );
    } catch (error) {
      // Geçici RPC hatasında mevcut listeyi koru; sıfırlamak grid'i boşaltıp flicker yaratıyor
      console.error("Error getting user NFTs:", error);
    }
  }, [address, config]);


  const getNFTImages = useCallback(async () => {
    if (!userNFTs.length || !config) {
      setNftImages((prev) => (Object.keys(prev).length === 0 ? prev : {}));
      return;
    }
    const images: { [key: string]: string } = {};
    for (const id of userNFTs) {
      const idStr = id.toString();
      // Görseller zincirde değişmez — daha önce çekildiyse tekrar RPC'ye gitme
      const cached = nftImageCache.current[idStr];
      if (cached) {
        images[idStr] = cached;
        continue;
      }
      try {
        const tokenURI = (await retryWithBackoff(async () => {
          return (await readContract(config, {
            address: COLLECTION_ADDR,
            abi: NFT_ABI,
            functionName: "tokenURI",
            args: [id],
          })) as string;
        })) as string;
        if (tokenURI.startsWith("http") || tokenURI.startsWith("ipfs://")) {
          try {
            const res = await fetch(resolveUri(tokenURI));
            const meta = await res.json();
            if (meta.image) images[idStr] = resolveUri(meta.image);
          } catch {
            // metadata çekilemedi, görsel atlanır
          }
        } else {
          const image = decodeTokenImage(tokenURI);
          if (image) images[idStr] = image;
        }
        if (images[idStr]) nftImageCache.current[idStr] = images[idStr];
      } catch (error) {
        console.error(`Error getting image for token ${idStr}:`, error);
      }
    }
    // Yeni görselleri mevcutların üzerine ekle — hata alan token'ın eski görseli silinmesin
    setNftImages((prev) => ({ ...prev, ...images }));
  }, [userNFTs, config]);

  const checkApprovalStatus = useCallback(async () => {
    if (!address || userNFTs.length === 0) {
      setNftApprovalStatus({});
      return;
    }
    const approvalStatus: { [key: string]: boolean } = {};
    let isAllApproved = false;
    try {
      isAllApproved = (await retryWithBackoff(async () => {
        return await readContract(config, {
          address: COLLECTION_ADDR,
          abi: NFT_ABI,
          functionName: "isApprovedForAll",
          args: [address, CONTRACT_ADDR],
        });
      })) as boolean;
    } catch (error) {
      console.error("Error checking isApprovedForAll:", error);
    }
    if (isAllApproved) {
      for (const id of userNFTs) approvalStatus[id.toString()] = true;
    } else {
      for (const id of userNFTs) {
        const idStr = id.toString();
        try {
          const approvedAddress = (await retryWithBackoff(async () => {
            return await readContract(config, {
              address: COLLECTION_ADDR,
              abi: NFT_ABI,
              functionName: "getApproved",
              args: [id],
            });
          })) as string;
          approvalStatus[idStr] = approvedAddress.toLowerCase() === CONTRACT_ADDR.toLowerCase();
        } catch (error) {
          console.error(`Error checking approval for token ${idStr}:`, error);
          approvalStatus[idStr] = false;
        }
      }
    }
    setNftApprovalStatus(approvalStatus);
  }, [config, address, userNFTs]);

  const checkSignClaimStatus = useCallback(async () => {
    if (!IS_DEPLOYED || !userNFTs.length) {
      setNftSignedStatus({});
      setNftClaimedStatus({});
      return;
    }
    try {
      const currentEpochStart = (await retryWithBackoff(async () => {
        return (await readContract(config, {
          address: CONTRACT_ADDR,
          abi: LOOPERS_ABI,
          functionName: "currentEpochStart",
          args: [],
        })) as bigint;
      })) as bigint;
      const signed: { [key: string]: boolean } = {};
      const claimed: { [key: string]: boolean } = {};
      for (const id of userNFTs) {
        const idStr = id.toString();
        signed[idStr] = (await retryWithBackoff(async () => {
          return (await readContract(config, {
            address: CONTRACT_ADDR,
            abi: LOOPERS_ABI,
            functionName: "isTokenSigned",
            args: [currentEpochStart, id],
          })) as boolean;
        })) as boolean;
        claimed[idStr] = (await retryWithBackoff(async () => {
          return (await readContract(config, {
            address: CONTRACT_ADDR,
            abi: LOOPERS_ABI,
            functionName: "isTokenClaimed",
            args: [currentEpochStart, id],
          })) as boolean;
        })) as boolean;
      }
      setNftSignedStatus(signed);
      setNftClaimedStatus(claimed);
    } catch (error) {
      console.error("Error checking sign/claim status:", error);
    }
  }, [config, userNFTs]);

  useEffect(() => {
    const vaultAmount = parseFloat(dailyVault);
    if (dailySigners > 0 && vaultAmount > 0) {
      setYieldPerSigner((vaultAmount / dailySigners).toFixed(8));
    } else {
      setYieldPerSigner("0.00000000");
    }
  }, [dailyVault, dailySigners]);

  useEffect(() => {
    getUserNFTs();
  }, [getUserNFTs]);

  useEffect(() => {
    getNFTImages();
  }, [getNFTImages]);

  useEffect(() => {
    checkApprovalStatus();
    checkSignClaimStatus();
  }, [checkApprovalStatus, checkSignClaimStatus]);

  const fetchAllData = useCallback(async () => {
    if (fetchInFlight.current) return;
    fetchInFlight.current = true;
    try {
      await Promise.allSettled([
        getPhaseInfo(),
        getDailySigners(),
        getDailyVault(),
        getCurrentBid(),
        getActiveBidder(),
        getUserNFTs(),
        getChainMinBid(),
      ]);
    } finally {
      fetchInFlight.current = false;
    }
  }, [getPhaseInfo, getDailySigners, getDailyVault, getCurrentBid, getActiveBidder, getUserNFTs, getChainMinBid]);

  // Interval'i bir kez kurup fetchAllData'yi dogrudan yakalarsak, closure mount
  // anindaki surumu tutar — o surumde address henuz undefined oldugu icin her
  // tick "cuzdan yok" sanip Your Collection listesini bosaltiyordu. Ref ile
  // daima guncel surumu cagiriyoruz; interval yine tek sefer kuruluyor.
  const fetchAllDataRef = useRef(fetchAllData);
  useEffect(() => {
    fetchAllDataRef.current = fetchAllData;
  }, [fetchAllData]);

  useEffect(() => {
    // Gizli sekmede durur; geri gelince 2 dk geçtiyse hemen tazeler (RPC tasarrufu)
    return startVisibleInterval(() => fetchAllDataRef.current(), 2 * 60 * 1000, null);
  }, []);

  // Toplam arz zincirde neredeyse hiç değişmez — bir kez çekmek yeterli
  useEffect(() => {
    getCollectionSupply();
  }, [getCollectionSupply]);

  useEffect(() => {
    const countdownInterval = setInterval(() => {
      setRemainingTimeDisplay((prev) => {
        if (prev <= 0) return 0;
        if (prev === 1) getPhaseInfo();
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(countdownInterval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Kontrat event'lerini canlı izle — bid/satış/sign 2 dk'lık polling'i
  // beklemeden saniyeler içinde UI'a yansır. Mevcut RPC transport'u üzerinden
  // filtre polling'i kullanır; 15 sn aralık CU tüketimini düşük tutar.
  useEffect(() => {
    if (!IS_DEPLOYED) return;
    let cancelled = false;
    let lastBlock: bigint | null = null;
    let polling = false;
    const pollEvents = async () => {
      if (polling) return;
      polling = true;
      try {
        const client = getPublicClient(config, { chainId: base.id });
        if (!client) return;
        const latest = await client.getBlockNumber();
        if (lastBlock === null) {
          // İlk tur: sadece başlangıç noktasını al, geçmişi tarama
          lastBlock = latest;
          return;
        }
        if (latest <= lastBlock) return;
        if (latest - lastBlock > MAX_LOG_BLOCK_RANGE) {
          // Uyuyan sekme / zincir karışıklığı: geçmişi getLogs ile kovalama
          // (Alchemy aralık sınırı, bkz. lib/logRange.ts); 2 dk'lık okuma tazeler.
          lastBlock = latest;
          return;
        }
        const logs = await client.getContractEvents({
          address: CONTRACT_ADDR,
          abi: LOOPERS_ABI as never,
          fromBlock: lastBlock + BigInt(1),
          toBlock: latest,
        });
        lastBlock = latest;
        if (cancelled) return;
        if (logs.length) {
          // Teşhis: konsolda event akışını görünür kıl
          console.log(
            "[flooor] events:",
            logs.map((l) => (l as { eventName?: string }).eventName).join(", "),
          );
        }
        // Batch'i önce bütün olarak değerlendir, sonra TEK tutarlı güncelleme
        // yap. Aynı aralıkta hem satış hem yeni bid varsa, event arg'larıyla
        // anlık patch + asenkron zincir okuması yarışıp fiyatı karıştırabilir.
        let sawSale = false;
        let sawStake = false;
        let sawClaim = false;
        let sawMinBidUpdate = false;
        let shouldChime = false;
        let lastBid: { bidder?: string; amount?: bigint } | null = null;
        for (const log of logs) {
          const { eventName, args } = log as unknown as {
            eventName: string;
            args: {
              bidder?: string;
              amount?: bigint;
              refunded?: string;
              refundAmount?: bigint;
            };
          };
          if (eventName === "BidPlaced") {
            lastBid = { bidder: args.bidder, amount: args.amount };
            // Kendi bid'imiz handleBid'de anında çalıyor — çift çalmasın.
            // (Bilinçli tercih: aynı cüzdan başka cihazda bağlıysa orada da
            // kendi bid'in için ses çalmaz.)
            if (
              !address ||
              !args.bidder ||
              args.bidder.toLowerCase() !== address.toLowerCase()
            ) {
              shouldChime = true;
            }
            if (
              address &&
              args.refunded &&
              args.refunded.toLowerCase() === address.toLowerCase()
            ) {
              toast.warning(
                typeof args.refundAmount === "bigint"
                  ? `Your bid dropped out of the queue — Ξ${fmtEth(formatEther(args.refundAmount))} returned to your wallet.`
                  : "Your bid dropped out of the queue — your ETH has been returned.",
                { duration: 8000 },
              );
            }
          } else if (eventName === "SaleSettled") {
            sawSale = true;
          } else if (eventName === "Staked") {
            sawStake = true;
          } else if (eventName === "Claimed") {
            sawClaim = true;
          } else if (eventName === "MinBidUpdated") {
            sawMinBidUpdate = true;
          }
        }
        if (sawSale) {
          // Satış bid'i sıfırlar — event arg'larıyla patch'lemek yerine
          // zincirin son halini tek otorite olarak oku (yeni bid geldiyse
          // onu da bu okuma getirir)
          getCurrentBid();
          getActiveBidder();
          getDailyVault();
          getUserNFTs();
          getChainMinBid();
        } else if (lastBid) {
          // Yalnızca bid varsa son bid'in arg'ları anında yansıtılabilir
          // BidPlaced.amount toplam tutar (unitPrice × qty), birim fiyat
          // değil — çoklu adetli tekliflerde yanlış göstermesin diye zincirden oku
          getCurrentBid();
          if (lastBid.bidder) {
            setActiveBidder(lastBid.bidder);
            setActiveBidderName(
              `${lastBid.bidder.slice(0, 6)}...${lastBid.bidder.slice(-4)}`,
            );
          }
          getActiveBidder(); // basename çözümü için
          getChainMinBid(); // nextMinBid yeni bid'le değişir
        }
        if (sawStake) getDailySigners();
        if (sawClaim) getDailyVault();
        if (sawMinBidUpdate) getChainMinBid();
        if (shouldChime) playChime();
      } catch (error) {
        console.error("Event poll error:", error);
      } finally {
        polling = false;
      }
    };
    // Görünürken 15 sn, gizliyken 2 dk'da bir (bekleyen bid sesi kaçmasın)
    const stopPolling = startVisibleInterval(pollEvents, 15_000, 2 * 60 * 1000);
    return () => {
      cancelled = true;
      stopPolling();
    };
  }, [
    config,
    address,
    getActiveBidder,
    getCurrentBid,
    getDailyVault,
    getDailySigners,
    getUserNFTs,
    getChainMinBid,
    fmtEth,
  ]);

  // Kullanıcı etkileşimlerinde ses iznini aç — arka planda gelen bid
  // event'lerinin sesi tarayıcı autoplay engeline takılmasın. Kalıcı
  // dinleyici: ilk deneme başarısız olursa sonraki dokunuşta tekrar dener,
  // kilit açıldıktan sonra no-op.
  useEffect(() => {
    window.addEventListener("pointerdown", unlockChime);
    window.addEventListener("keydown", unlockChime);
    window.addEventListener("touchstart", unlockChime);
    // Cüzdan uygulamasından dönüşte bekleyen sesi çal
    document.addEventListener("visibilitychange", flushPendingChime);
    return () => {
      window.removeEventListener("pointerdown", unlockChime);
      window.removeEventListener("keydown", unlockChime);
      window.removeEventListener("touchstart", unlockChime);
      document.removeEventListener("visibilitychange", flushPendingChime);
    };
  }, []);

  const formatTimeRemaining = useCallback((seconds: number): string => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }, []);

  const isSignPhase = phaseInfo?.currentPhase.toLowerCase().includes("sign") ?? false;
  const isPhaseUrgent = remainingTimeDisplay > 0 && remainingTimeDisplay < 3600;

  const handleBidInputChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      let nextValue = event.target.value.replace(/,/g, ".").replace(/[^0-9.]/g, "");
      const firstDotIndex = nextValue.indexOf(".");
      if (firstDotIndex !== -1) {
        nextValue =
          nextValue.slice(0, firstDotIndex + 1) +
          nextValue.slice(firstDotIndex + 1).replace(/\./g, "");
      }
      if (nextValue.startsWith(".")) nextValue = `0${nextValue}`;
      setBidInput(nextValue);
      setBidError(false);
    },
    [],
  );

  const handleBid = useCallback(async () => {
    if (isBidding) return;
    if (!IS_DEPLOYED) {
      toast.info("Loopers contract is not live yet — stay tuned.");
      return;
    }
    if (!address) {
      toast.warning("Please connect your wallet first");
      return;
    }
    if (connectedChain?.id !== base.id) {
      toast.error("Please switch to Base network first.");
      return;
    }
    const trimmedInput = (bidInput || "").trim();
    // Göndermeden önce nextMinBid'i zincirden taze oku (araya başka bid girmiş olabilir), wei cinsinden karşılaştır.
    let minRequiredWei: bigint;
    try {
      minRequiredWei = (await readContract(config, {
        address: CONTRACT_ADDR,
        abi: LOOPERS_ABI,
        functionName: "nextMinBid",
        args: [],
        chainId: base.id,
      })) as bigint;
    } catch {
      minRequiredWei = parseEther((chainNextMinBid || "0") as `${string}`);
    }
    const minRequiredStr = ceilTo6(minRequiredWei);
    setChainNextMinBid(minRequiredStr);
    let effectiveBidInput = trimmedInput;
    if (!trimmedInput) {
      // No amount typed — auto-fill with the minimum required bid (rounded up).
      effectiveBidInput = minRequiredStr;
      setBidInput(effectiveBidInput);
    } else {
      let typedWei: bigint;
      try {
        typedWei = parseEther(trimmedInput as `${string}`);
      } catch {
        setBidError(true);
        return;
      }
      if (typedWei < minRequiredWei) {
        setBidInput(minRequiredStr);
        setBidError(true);
        return;
      }
    }
    setIsBidding(true);
    try {
      await ensureBase();
      const unitPrice = parseEther(effectiveBidInput as `${string}`);
      const qty = Math.min(Math.max(Math.floor(bidQty) || 1, 1), MAX_BID_QTY);
      const value = unitPrice * BigInt(qty); // msg.value = unitPrice × quantity
      const balance = await getBalance(config, { address });
      if (balance.value < value) {
        toast.error("Insufficient balance to place this bid.", {
          action: {
            label: "Check wallet",
            onClick: () =>
              window.open(`https://basescan.org/address/${address}`, "_blank"),
          },
          actionButtonStyle: {
            background: "#1A1A1A",
            color: "#fff",
          },
        });
        return;
      }
      const txHash = await writeContract(config, {
        address: CONTRACT_ADDR,
        abi: LOOPERS_ABI,
        functionName: "placeBatchBid",
        args: [BigInt(qty), unitPrice],
        value,
        dataSuffix: DATA_SUFFIX,
      });
      // Hash ≠ onay: iptal/revert'te başarı akışı (share, konfeti) çalışmasın
      if (!(await awaitTx(config, txHash, base.id))) return;
      toast.success("Bid placed successfully!");
      playChime();
      fireConfetti();
      setSharePrompt({
        type: "bid",
        text: `Just placed a bid of Ξ${fmtEth(effectiveBidInput)}${qty > 1 ? ` each on ${qty} Loopers` : " on a Looper"} at flooor.fun 🔨\n\nMy bid stays in the queue and earns a cut of every sale until it fills — no risk, no lockup.\n\nRoyalties to the community.`,
      });
      setBidInput("");
      setBidQty(1);
      setTimeout(() => {
        getCurrentBid();
        getActiveBidder();
        getChainMinBid();
      }, 2000);
    } catch (error) {
      if (isUserRejectedError(error)) {
        toast.info("Transaction cancelled.");
        return;
      }
      const errorMessage = error instanceof Error ? error.message : String(error);
      toast.error(`Transaction failed: ${errorMessage}`, {
        duration: 5000,
        action: { label: "Retry", onClick: () => handleBid() },
      });
    } finally {
      setIsBidding(false);
    }
  }, [config, ensureBase, bidInput, address, connectedChain, getCurrentBid, getActiveBidder, getChainMinBid, chainNextMinBid, fmtEth, isBidding, bidQty]);

  const handleMint = useCallback(
    async (qty: number) => {
      if (mintingQty !== null || !mintInfo?.active) return;
      if (!address) {
        toast.warning("Please connect your wallet first");
        return;
      }
      if (connectedChain?.id !== base.id) {
        toast.error("Please switch to Base network first.");
        return;
      }
      const allowance = mintInfo.walletLimit - mintInfo.mintedByWallet;
      if (qty > allowance) {
        toast.error(
          allowance <= 0
            ? `Wallet limit reached (${mintInfo.walletLimit} per wallet).`
            : `You can mint ${allowance} more from this wallet.`,
        );
        return;
      }
      if (qty > mintInfo.remaining) {
        toast.error(`Only ${mintInfo.remaining} left to mint.`);
        return;
      }
      setMintingQty(qty);
      try {
        await ensureBase();
        const value = mintInfo.price * BigInt(qty);
        const feeEth = ethPrice
          ? (MINT_FEE_USD / ethPrice).toFixed(8)
          : MINT_FEE_FALLBACK_ETH;
        const feeWei = parseEther(feeEth as `${string}`);
        const balance = await getBalance(config, { address });
        if (balance.value < value + feeWei) {
          toast.error("Insufficient balance to mint.", {
            action: {
              label: "Check wallet",
              onClick: () =>
                window.open(`https://basescan.org/address/${address}`, "_blank"),
            },
            actionButtonStyle: { background: "#1A1A1A", color: "#fff" },
          });
          return;
        }
        // Önce tek onaylı batch (mint + ücret) dene; cüzdan wallet_sendCalls
        // bilmiyorsa mint'i normal tx, ücreti ayrı tx olarak gönder.
        let batched = false;
        try {
          const { id } = await sendCalls(config, {
            chainId: base.id,
            forceAtomic: true,
            calls: [
              {
                to: COLLECTION_ADDR,
                abi: MINT_ABI,
                functionName: "publicMint",
                args: [BigInt(qty)],
                value,
              },
              { to: MINT_FEE_ADDR, value: feeWei },
            ],
          });
          batched = true;
          const status = await waitForCallsStatus(config, { id, timeout: 180_000 });
          if (status.status !== "success") {
            toast.error("Mint failed or was reverted.");
            return;
          }
        } catch (error) {
          if (batched || isUserRejectedError(error)) throw error;
          // Batch desteklenmiyor → klasik akış
          const txHash = await writeContract(config, {
            address: COLLECTION_ADDR,
            abi: MINT_ABI,
            functionName: "publicMint",
            args: [BigInt(qty)],
            value,
            chainId: base.id,
          });
          if (!(await awaitTx(config, txHash, base.id))) return;
          try {
            const feeHash = await sendTransaction(config, {
              to: MINT_FEE_ADDR,
              value: feeWei,
              chainId: base.id,
            });
            await awaitTx(config, feeHash, base.id);
          } catch (feeError) {
            // Mint zaten onaylandı; ücret reddedilse bile akışı bozma
            console.error("Mint fee transfer failed:", feeError);
          }
        }
        toast.success(`Minted ${qty} Looper${qty > 1 ? "s" : ""}!`);
        playChime();
        fireConfetti();
        setSharePrompt({
          type: "mint",
          text: `Just minted ${qty} Looper${qty > 1 ? "s" : ""} on flooor.fun 🌀\n\nSign daily, earn daily. Royalties to the community.`,
        });
        setTimeout(() => {
          getMintInfo();
          getUserNFTs();
        }, 2000);
      } catch (error) {
        if (isUserRejectedError(error)) {
          toast.info("Transaction cancelled.");
          return;
        }
        const errorMessage = error instanceof Error ? error.message : String(error);
        toast.error(`Mint failed: ${errorMessage}`, { duration: 5000 });
      } finally {
        setMintingQty(null);
      }
    },
    [config, ensureBase, address, connectedChain, mintInfo, mintingQty, getMintInfo, getUserNFTs, ethPrice],
  );

  const handleSignOrClaim = useCallback(
    async (tokenId: bigint) => {
      if (!IS_DEPLOYED) {
        toast.info("Loopers contract is not live yet — stay tuned.");
        return;
      }
      if (!address) {
        toast.warning("Please connect your wallet first");
        return;
      }
      const idStr = tokenId.toString();
      setNftBusy((prev) => ({ ...prev, [idStr]: true }));
      try {
        await ensureBase();
        // Cuzdani ancak simulasyon temiz gecerse aciyoruz; guard fail-closed —
        // dogrulanamazsa da durur, eskiden sessizce cuzdanda patliyordu.
        const guard = await guardSignOrClaim({
          config,
          contract: CONTRACT_ADDR,
          abi: LOOPERS_ABI,
          tokenId,
          account: address,
        });
        if (!guard.ok) {
          toast.warning(guard.message, { duration: 6000 });
          return;
        }
        const txHash = await writeContract(config, {
          address: CONTRACT_ADDR,
          abi: LOOPERS_ABI,
          functionName: "signOrClaim",
          args: [tokenId],
          // Simulasyon bu hesapla dogrulandi — gonderim de ayni hesaptan olmali
          account: address,
          dataSuffix: DATA_SUFFIX,
        });
        // Hash ≠ onay: iptal/revert'te başarı akışı (share, konfeti) çalışmasın
        if (!(await awaitTx(config, txHash, base.id))) return;
        toast.success(isSignPhase ? `Token #${idStr} signed!` : `Token #${idStr} claimed!`);
        playChime();
        fireConfetti();
        if (isSignPhase) {
          setNftSignedStatus((prev) => ({ ...prev, [idStr]: true }));
          setSharePrompt({
            type: "sign",
            text: `Just signed my Looper on flooor.fun 🖊️\n\n${dailySigners + 1} signers sharing today's vault of Ξ${fmtEth(dailyVault)}.\n\nSign daily, earn daily. Royalties to the community.`,
          });
        } else {
          setNftClaimedStatus((prev) => ({ ...prev, [idStr]: true }));
          const claimedUsd = toUsd(yieldPerSigner);
          setSharePrompt({
            type: "claim",
            text: `Claimed Ξ${fmtEth(yieldPerSigner)}${claimedUsd ? ` (${claimedUsd})` : ""} from today's vault on flooor.fun 💰\n\nMy Looper earns yield every single day — no lockup, no transfer.`,
          });
        }
        setTimeout(() => {
          checkSignClaimStatus();
          getPhaseInfo();
          getDailyVault();
        }, 2000);
      } catch (error) {
        if (isUserRejectedError(error)) {
          toast.info("Transaction cancelled.");
          return;
        }
        const errorMessage = error instanceof Error ? error.message : String(error);
        toast.error(`Sign/Claim failed: ${errorMessage}`, {
          duration: 5000,
          action: { label: "Retry", onClick: () => handleSignOrClaim(tokenId) },
        });
      } finally {
        setNftBusy((prev) => ({ ...prev, [idStr]: false }));
      }
    },
    [config, ensureBase, address, isSignPhase, checkSignClaimStatus, getPhaseInfo, getDailyVault, dailySigners, dailyVault, yieldPerSigner, fmtEth, toUsd],
  );

  // Butonun sayısı ile handler'ın işlediği küme aynı kaynaktan gelsin diye
  // uygunluk kuralı tek yerde: faz neyse ona göre filtre.
  const bulkEligible = useMemo(
    () =>
      userNFTs.filter((tokenId) => {
        const id = tokenId.toString();
        const signed = nftSignedStatus[id] === true;
        const claimed = nftClaimedStatus[id] === true;
        return isSignPhase ? !signed : signed && !claimed;
      }),
    [userNFTs, nftSignedStatus, nftClaimedStatus, isSignPhase],
  );
  const bulkEligibleCount = bulkEligible.length;

  // Kartlardaki tek tek sign/claim aynen duruyor; bu onların üstüne eklenen
  // toplu yol. Kontrat dizi almadığı için N ayrı signOrClaim çağrısını tek
  // wallet_sendCalls paketine koyuyoruz — tek imza, tek işlem.
  const handleBulkSignOrClaim = useCallback(async (asStock: boolean = false) => {
    if (!IS_DEPLOYED || !address) {
      toast.warning("Please connect your wallet first");
      return;
    }

    const candidates = bulkEligible;

    if (candidates.length === 0) {
      toast.info(isSignPhase ? "Every NFT is already signed." : "Nothing left to claim.");
      return;
    }

    setBulkBusy(true);
    try {
      await ensureBase();

      // Pakete koymadan önce her token'ı ayrı ayrı simüle ediyoruz. Tek bir
      // uygunsuz token atomik pakette hepsini geri sardırır; elemeyi burada
      // yapıp sadece geçenleri gönderiyoruz.
      setBulkStage("Checking");
      const checks = await Promise.all(
        candidates.map(async (tokenId) => ({
          tokenId,
          guard: await guardSignOrClaim({
            config,
            contract: CONTRACT_ADDR,
            abi: LOOPERS_ABI,
            tokenId,
            account: address,
            chainId: base.id,
          }),
        })),
      );
      const eligible = checks.filter((c) => c.guard.ok).map((c) => c.tokenId);
      const skipped = checks.length - eligible.length;

      if (eligible.length === 0) {
        const first = checks.find((c) => !c.guard.ok);
        toast.warning(
          first && !first.guard.ok
            ? first.guard.message
            : "None of these NFTs can be processed right now.",
          { duration: 6000 },
        );
        return;
      }

      const atomic = await supportsAtomicBatch({ config, account: address, chainId: base.id });

      setBulkStage(isSignPhase ? "Signing" : "Claiming");
      // Hisse olarak claim: claim'lerin getireceği tam ETH'i kontrattan
      // hesaplayıp o miktar için bir Uniswap swap call'ı paketin sonuna
      // ekliyoruz. Bir wei fazla istersek paket revert eder, o yüzden
      // frontend'deki yuvarlanmış "yield per signer" değil, kontratın bölmesi.
      let trailingCalls: { to: `0x${string}`; data: `0x${string}`; value: bigint }[] = [];
      let stockOut: bigint | null = null;
      if (asStock && !isSignPhase) {
        setBulkStage("Quoting");
        const share = await exactClaimShare({ config, contract: CONTRACT_ADDR, abi: LOOPERS_ABI, chainId: base.id });
        const amountIn = share * BigInt(eligible.length);
        if (amountIn === BigInt(0)) {
          toast.warning("Nothing to swap — today's share is zero.");
          return;
        }
        stockOut = await quoteStock({ config, chainId: base.id, amountInWei: amountIn });
        trailingCalls = [buildStockSwapCall({ recipient: address, amountInWei: amountIn, quotedOut: stockOut })];
      }

      const verb = isSignPhase ? "Signing" : "Claiming";
      const outcome = await bulkSignOrClaim({
        config,
        contract: CONTRACT_ADDR,
        abi: LOOPERS_ABI,
        tokenIds: eligible,
        account: address,
        chainId: base.id,
        dataSuffix: DATA_SUFFIX,
        onProgress: (done, total) => setBulkStage(`${verb} ${done + 1} of ${total}`),
        trailingCalls,
        onSequentialFallback: () => {
          const total = eligible.length + trailingCalls.length;
          setBulkStage(`${verb} 1 of ${total}`);
          if (total > 1) {
            toast.warning(
              `MetaMask and older wallets don't support batch transactions — you'll confirm ${total} transactions one by one.`,
              { duration: 8000 },
            );
          }
        },
      });

      if (!outcome.ok) {
        toast.error(outcome.message, { duration: 6000 });
        return;
      }

      const n = outcome.sequential ? (outcome.done ?? eligible.length) : eligible.length;
      const past = isSignPhase ? "signed" : "claimed";
      const stockNote = stockOut !== null ? ` — ≈${formatStock(stockOut)} ${STOCK.symbol} in your wallet` : "";
      toast.success(
        n === 1
          ? `Looper ${past}${stockNote}!`
          : `${n} NFTs ${past}${outcome.sequential ? "" : " in one transaction"}${stockNote}!` +
              (skipped > 0 ? ` (${skipped} skipped)` : "") +
              (atomic || outcome.sequential ? "" : " Your wallet ran them one by one — check each card."),
      );
      playChime();
      fireConfetti();
      if (isSignPhase) {
        setSharePrompt({
          type: "sign",
          text: `Just signed my Looper on flooor.fun 🖊️\n\n${dailySigners + n} signers sharing today's vault of Ξ${fmtEth(dailyVault)}.\n\nSign daily, earn daily. Royalties to the community.`,
        });
      } else {
        const totalEth = String((parseFloat(yieldPerSigner) || 0) * n);
        const claimedUsd = toUsd(totalEth);
        setSharePrompt({
          type: "claim",
          text:
            stockOut !== null
              ? `Claimed today's vault share on flooor.fun as ${formatStock(stockOut)} ${STOCK.symbol} (${STOCK.cashtag}) — ${STOCK.descriptor}, onchain on Base\n\nMy Looper earns yield every single day — no lockup, no transfer.`
              : `Claimed Ξ${fmtEth(totalEth)}${claimedUsd ? ` (${claimedUsd})` : ""} from today's vault on flooor.fun 💰\n\nMy Looper earns yield every single day — no lockup, no transfer.`,
        });
      }

      // Ekrandaki durumu tahmin etmiyoruz; doğru cevap zincirde.
      setBulkStage("");
      checkSignClaimStatus();
      getPhaseInfo();
      getDailyVault();
    } catch (error) {
      if (isUserRejectedError(error)) {
        toast.info("Transaction cancelled.");
        return;
      }
      const errorMessage = error instanceof Error ? error.message : String(error);
      toast.error(`Bulk ${isSignPhase ? "sign" : "claim"} failed: ${errorMessage}`, { duration: 5000 });
    } finally {
      setBulkBusy(false);
      setBulkStage("");
    }
  }, [
    config,
    address,
    ensureBase,
    bulkEligible,
    isSignPhase,
    checkSignClaimStatus,
    getPhaseInfo,
    getDailyVault,
    dailySigners,
    dailyVault,
    yieldPerSigner,
    fmtEth,
    toUsd,
  ]);

  // Claim hazırken ikinci seçeneğin altına "≈ X <hisse>" yazabilmek için quote.
  // Sadece gösterim; gerçek swap miktarı tıklama anında yeniden hesaplanıyor.
  const stockQuoteEligible = !isSignPhase && bulkEligibleCount > 0 && parseFloat(yieldPerSigner) > 0;
  useEffect(() => {
    if (!stockQuoteEligible) {
      setStockQuote(null);
      return;
    }
    let cancelled = false;
    const amountIn = parseEther(yieldPerSigner as `${string}`) * BigInt(bulkEligibleCount);
    quoteStock({ config, chainId: base.id, amountInWei: amountIn })
      .then((out) => { if (!cancelled) setStockQuote(out); })
      .catch(() => { if (!cancelled) setStockQuote(null); });
    return () => { cancelled = true; };
  }, [config, stockQuoteEligible, yieldPerSigner, bulkEligibleCount]);

  // Ana sayfadaki günlük imza butonunun metin/durum kuralları; tek fark
  // burada "kullanıcı" yerine "cüzdandaki uygun token sayısı" konuşuyor.
  const allSigned = userNFTs.length > 0 && userNFTs.every((t) => nftSignedStatus[t.toString()] === true);
  const allClaimed = userNFTs.length > 0 && userNFTs.every((t) => nftClaimedStatus[t.toString()] === true);
  const bulkEarnUsd = toUsd(String((parseFloat(yieldPerSigner) || 0) * Math.max(bulkEligibleCount, 1))) ?? "$0.00";
  const bulkButtonDisabled =
    !IS_DEPLOYED || !phaseInfo || !address || bulkBusy || bulkEligibleCount === 0 ||
    (isSignPhase && allSigned && remainingTimeDisplay < 30);
  const bulkButtonText = (() => {
    if (bulkBusy) return `${bulkStage || "Working"}…`;
    if (!phaseInfo || !address || userNFTs.length === 0) return `Daily Sign · Earn ${bulkEarnUsd}`;
    if (isSignPhase) {
      if (bulkEligibleCount > 0)
        return bulkEligibleCount > 1
          ? `Sign all ${bulkEligibleCount} · Earn ${bulkEarnUsd}`
          : `Daily Sign · Earn ${bulkEarnUsd}`;
      if (remainingTimeDisplay < 60) return "Refreshing...";
      return `Claim opens ${formatTimeRemaining(remainingTimeDisplay)}`;
    }
    if (bulkEligibleCount > 0)
      return bulkEligibleCount > 1 ? `Claim all ${bulkEligibleCount} · ${bulkEarnUsd}` : `Claim ${bulkEarnUsd}`;
    if (allClaimed) return `Next sign ${formatTimeRemaining(remainingTimeDisplay)}`;
    return `Sign ended ${formatTimeRemaining(remainingTimeDisplay)}`;
  })();
  const bulkClaimReady = !isSignPhase && bulkEligibleCount > 0;

  // Kuyruk likiditesi: duran tüm tekliflerde kilitli ETH (unitPrice × qty
  // toplamı — kontrattaki totalEscrow ile aynı)
  const queueLiquidityEth = formatEther(
    bidQueue.reduce((sum, b) => sum + b.unitPrice * b.qty, BigInt(0)),
  );
  const queueLiquidityUsd = toUsd(queueLiquidityEth);

  // Kuyruk satırı: sıra, teklif veren (basename/kısa adres), birim fiyat, kalan adet
  const renderBidRow = (b: QueuedBid, i: number) => {
    const key = b.bidder.toLowerCase();
    const isYou = !!address && key === address.toLowerCase();
    const label = bidderNames[key] || `${b.bidder.slice(0, 6)}…${b.bidder.slice(-4)}`;
    const unit = formatEther(b.unitPrice);
    return (
      <li
        key={`${key}-${i}`}
        className="flex items-center justify-between gap-3 py-3"
        style={{ borderTop: i === 0 ? "none" : `1px solid ${HAIRLINE}` }}
      >
        <div className="flex min-w-0 items-center gap-3">
          <span className="tabular-nums text-xs" style={{ color: FAINT, minWidth: "18px" }}>{i + 1}</span>
          <a
            href={`https://basescan.org/address/${b.bidder}`}
            target="_blank"
            rel="noopener noreferrer"
            className="truncate text-sm underline-offset-4 hover:underline"
            style={{ ...SANS, color: INK }}
          >
            {label}
          </a>
          {isYou && (
            <span className="shrink-0 px-1.5 py-0.5 text-[10px] uppercase tracking-wider" style={{ color: GOLD, border: `1px solid ${GOLD}` }}>
              You
            </span>
          )}
          {i === 0 && (
            <span className="hidden shrink-0 text-[10px] uppercase tracking-wider sm:inline" style={{ color: GREEN }}>
              Next to fill
            </span>
          )}
        </div>
        <div className="shrink-0 text-right">
          <span className="tabular-nums text-sm" style={{ ...SANS, color: INK, fontWeight: 600 }}>Ξ {fmtEth(unit)}</span>
          {b.qty > BigInt(1) && (
            <span className="ml-1.5 tabular-nums text-xs" style={{ color: MUTED }}>× {b.qty.toString()}</span>
          )}
        </div>
      </li>
    );
  };

  const handleShare = useCallback(
    async (platform: "x" | "farcaster") => {
      if (!sharePrompt) return;
      // Mention biçimleri platforma göre farklı: Farcaster'da @farcaster
      // hesabı + /flooor kanalı (ayrı token'lar), X'te genel üçlü + Loopers'a
      // özel @QuigleyNFT @loopersdao (X handle'ları; Farcaster'da başka birini
      // etiketleyebilir → orada yok — bkz. social-share-mentions memory)
      const mentions =
        platform === "farcaster"
          ? "@farcaster /flooor"
          : "@flooorfun @base @CoinbaseWallet @QuigleyNFT @loopersdao";
      const text = `${sharePrompt.text}\n\n${mentions}${stockXMention(platform, sharePrompt.text)}`;
      const url = "https://flooor.fun/loopers";
      setSharePrompt(null);
      if (platform === "farcaster") {
        // Mini app içinde native compose, web'de intent URL
        try {
          if (await sdk.isInMiniApp()) {
            await sdk.actions.composeCast({ text, embeds: [url] });
            return;
          }
        } catch {
          // fall through to web intent
        }
        window.open(
          `https://farcaster.xyz/~/compose?text=${encodeURIComponent(text)}&embeds[]=${encodeURIComponent(url)}`,
          "_blank",
        );
      } else {
        window.open(
          `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`,
          "_blank",
        );
      }
    },
    [sharePrompt],
  );

  const handleSellNFT = useCallback(
    async (tokenId: bigint) => {
      if (!IS_DEPLOYED) {
        toast.info("Loopers contract is not live yet — stay tuned.");
        return;
      }
      if (!address) {
        toast.warning("Please connect your wallet first");
        return;
      }
      const idStr = tokenId.toString();
      try {
        await ensureBase();
        if (parseFloat(currentBid) < parseFloat(chainMinBid)) {
          toast.error(`Current bid (${currentBid} ETH) is below minimum selling price of ${fmtEth(chainMinBid)} ETH.`);
          return;
        }
        setNftBusy((prev) => ({ ...prev, [idStr]: true }));
        const isApproved = nftApprovalStatus[idStr] === true;
        // Onaysız token: approve + satış tek pakette (EIP-5792); cüzdan
        // desteklemiyorsa null döner ve klasik iki adımlı akış çalışır
        const batched = isApproved
          ? null
          : await batchApproveAndSell({
              config,
              account: address,
              chainId: base.id,
              collection: COLLECTION_ADDR,
              market: CONTRACT_ADDR,
              tokenId,
              dataSuffix: DATA_SUFFIX,
              acceptedPrice: currentBidWeiRef.current,
            });
        if (batched === false) return;
        if (batched === null) {
          if (!isApproved) {
            toast.info(`Approving token #${idStr}...`);
            await retryWithBackoff(async () => {
              return await writeContract(config, {
                address: COLLECTION_ADDR,
                abi: NFT_ABI,
                functionName: "setApprovalForAll",
                args: [CONTRACT_ADDR, true],
                dataSuffix: DATA_SUFFIX,
              });
            }, 5, 2000);
            await new Promise((resolve) => setTimeout(resolve, 5000));
            await checkApprovalStatus();
          }
          const txHash = await writeContract(config, {
            address: CONTRACT_ADDR,
            abi: LOOPERS_ABI,
            functionName: "sellToHighest",
            args: [tokenId, currentBidWeiRef.current],
            dataSuffix: DATA_SUFFIX,
          });
          // Hash ≠ onay: iptal/revert'te başarı akışı (share, konfeti) çalışmasın
          if (!(await awaitTx(config, txHash, base.id))) return;
        }
        toast.success(`Token #${idStr} sold successfully!`);
        playChime();
        fireConfetti();
        const soldUsd = toUsd(currentBid);
        setSharePrompt({
          type: "sell",
          text: `Just sold my Looper for Ξ${fmtEth(currentBid)}${soldUsd ? ` (${soldUsd})` : ""} on flooor.fun 🤝\n\nInstant liquidity, any time. Every sale feeds the vault — distributed to holders daily.`,
        });
        setTimeout(() => {
          getCurrentBid();
          getActiveBidder();
          getDailyVault();
          getUserNFTs();
        }, 2000);
      } catch (error) {
        if (isUserRejectedError(error)) {
          toast.info("Transaction cancelled.");
          return;
        }
        const errorMessage = error instanceof Error ? error.message : String(error);
        toast.error(`Sell failed: ${errorMessage}`, {
          duration: 5000,
          action: { label: "Retry", onClick: () => handleSellNFT(tokenId) },
        });
      } finally {
        setNftBusy((prev) => ({ ...prev, [idStr]: false }));
      }
    },
    [config, ensureBase, address, nftApprovalStatus, checkApprovalStatus, currentBid, getCurrentBid, getActiveBidder, getDailyVault, getUserNFTs, chainMinBid, fmtEth, toUsd],
  );

  // Sell button uses a two-tap "arm/confirm" gesture — first tap arms it
  // (auto-disarms after 5s), second tap while armed triggers the sale.
  const armSell = useCallback(
    (tokenId: bigint) => {
      if (!address) {
        toast.warning("Please connect your wallet first");
        return;
      }
      if (parseFloat(currentBid) < parseFloat(chainMinBid)) {
        toast.error(`Current bid (${currentBid} ETH) is below minimum selling price of ${fmtEth(chainMinBid)} ETH.`);
        return;
      }
      const tokenIdStr = tokenId.toString();
      setArmedSell((prev) => ({ ...prev, [tokenIdStr]: true }));
      clearTimeout(armedSellTimers.current[tokenIdStr]);
      armedSellTimers.current[tokenIdStr] = setTimeout(() => {
        setArmedSell((prev) => ({ ...prev, [tokenIdStr]: false }));
      }, 5000);
    },
    [address, currentBid, chainMinBid, fmtEth],
  );

  const confirmSellNFT = useCallback(
    (tokenId: bigint) => {
      const tokenIdStr = tokenId.toString();
      clearTimeout(armedSellTimers.current[tokenIdStr]);
      setArmedSell((prev) => ({ ...prev, [tokenIdStr]: false }));
      handleSellNFT(tokenId);
    },
    [handleSellNFT],
  );

  const handleSellButtonClick = useCallback(
    (tokenId: bigint) => {
      const tokenIdStr = tokenId.toString();
      if (armedSell[tokenIdStr]) {
        confirmSellNFT(tokenId);
      } else {
        armSell(tokenId);
      }
    },
    [armedSell, armSell, confirmSellNFT],
  );

  const toggleCardExpanded = useCallback((tokenId: bigint) => {
    const tokenIdStr = tokenId.toString();
    setExpandedCards((prev) => ({ ...prev, [tokenIdStr]: !prev[tokenIdStr] }));
  }, []);

  const handleSendNFT = useCallback(
    async (tokenId: bigint, to: Address) => {
      if (!address) {
        toast.warning("Please connect your wallet first");
        return;
      }
      const idStr = tokenId.toString();
      setNftBusy((prev) => ({ ...prev, [idStr]: true }));
      try {
        await ensureBase();
        await writeContract(config, {
          address: COLLECTION_ADDR,
          abi: NFT_ABI,
          functionName: "transferFrom",
          args: [address, to, tokenId],
          dataSuffix: DATA_SUFFIX,
        });
        toast.success(`Token #${idStr} sent successfully!`);
        setTimeout(() => {
          getUserNFTs();
        }, 2000);
      } catch (error) {
        if (isUserRejectedError(error)) {
          toast.info("Transaction cancelled.");
          return;
        }
        const errorMessage = error instanceof Error ? error.message : String(error);
        toast.error(`Send failed: ${errorMessage}`, {
          duration: 5000,
          action: { label: "Retry", onClick: () => handleSendNFT(tokenId, to) },
        });
      } finally {
        setNftBusy((prev) => ({ ...prev, [idStr]: false }));
      }
    },
    [config, ensureBase, address, getUserNFTs],
  );

  const requestSendNFT = useCallback(
    (tokenId: bigint) => {
      if (!address) {
        toast.warning("Please connect your wallet first");
        return;
      }
      setSendAddressInput("");
      setSendAddressError(false);
      setPendingSendTokenId(tokenId);
    },
    [address],
  );

  const confirmSendNFT = useCallback(() => {
    const tokenId = pendingSendTokenId;
    const to = sendAddressInput.trim();
    if (!isAddress(to)) {
      setSendAddressError(true);
      return;
    }
    setPendingSendTokenId(null);
    if (tokenId !== null) handleSendNFT(tokenId, to as Address);
  }, [pendingSendTokenId, sendAddressInput, handleSendNFT]);

  const hasBid = activeBidder && activeBidder !== ZERO_ADDRESS && parseFloat(currentBid) > 0;
  const minOutbidAmount = parseFloat(chainNextMinBid) || 0;

  // Yıllık projeksiyon: günlük yield × 365. APR, giriş maliyeti olarak
  // zincirdeki bir sonraki minimum bid'i (şu anki alım fiyatı) baz alır.
  // Aktif bid yokken nextMinBid ~sıfır olduğundan (minbidAM = 10^8 wei)
  // anlamsız devasa APR üretmemek için makul bir taban şartı aranır.
  const annualYieldEth = (parseFloat(yieldPerSigner) || 0) * 365;
  const projectedApr =
    annualYieldEth > 0 && minOutbidAmount >= 0.000001
      ? (annualYieldEth / minOutbidAmount) * 100
      : 0;

  // Market cap = koleksiyondaki toplam adet × taban fiyat (min bid)
  const marketCapEth =
    collectionSupply !== null ? collectionSupply * (parseFloat(chainMinBid) || 0) : null;
  const marketCapUsd =
    marketCapEth !== null && ethPrice ? marketCapEth * ethPrice : null;
  const marketCapDisplay =
    marketCapUsd !== null ? `$${formatCompactUsd(marketCapUsd)}` : "—";
  const marketCapEthDisplay =
    marketCapEth !== null ? `Ξ${fmtEth(marketCapEth.toString())}` : "—";

  // TVS (Total Value Signed) = bu epoch'ta imzalayan sayısı × taban fiyat (min bid)
  const tvsEth = dailySigners * (parseFloat(chainMinBid) || 0);
  const tvsUsd = ethPrice ? tvsEth * ethPrice : null;
  const tvsUsdDisplay =
    tvsUsd !== null && tvsUsd > 0
      ? `$${Math.round(tvsUsd).toLocaleString("en-US")}`
      : "—";
  const tvsEthDisplay = tvsEth > 0 ? `Ξ ${fmtEth(tvsEth.toString())}` : null;

  return (
    <div
      className={`${playfair.variable} ${inter.variable}`}
      style={{ minHeight: "100vh", color: INK }}
    >
      {/* Header */}
      <SiteHeader collectionUrl="https://opensea.io/collection/loopers-639312714" soundOn={soundOn} onToggleSound={toggleSound} dailyTreasury={fmtEth(dailyVault)} />

      <main className="max-w-6xl mx-auto px-5 sm:px-8">
        <CollectionSwitcher current="loopers" className="pt-5 lg:pt-6" />
        {/* Lot hero */}
        <div className="grid grid-cols-1 lg:grid-cols-[1.12fr_1fr] gap-12 lg:gap-16 pt-7 lg:pt-10 items-start">
          {/* Artwork */}
          <div className="lg:sticky lg:top-28">
            <div className="flex items-center justify-center">
              {/* Lot plate — matches the "Your Collection" card design below */}
              <article
                className="w-full max-w-[560px] fade-in-soft overflow-hidden"
                style={{ border: `1px solid ${HAIRLINE}`, backgroundColor: "#F2ECE0" }}
              >
                {/* Lot line */}
                <div
                  className="flex items-center justify-between px-5 py-4"
                  style={{ borderBottom: `1px solid ${HAIRLINE}` }}
                >
                  <span className="flex items-center gap-1.5">
                    <svg width="15" height="15" viewBox="0 0 22 22" aria-hidden="true">
                      <path
                        fill={GOLD}
                        d="M11 0l2.2 1.6 2.6-.7 1.4 2.3 2.6.7.1 2.7 2.1 1.6-1.2 2.4 1.2 2.4-2.1 1.6-.1 2.7-2.6.7-1.4 2.3-2.6-.7L11 22l-2.2-1.6-2.6.7-1.4-2.3-2.6-.7-.1-2.7L0 13.8l1.2-2.4L0 9l2.1-1.6.1-2.7 2.6-.7L6.2.9 8.8 1.6 11 0z"
                      />
                      <path fill="#fff" d="M9.6 14.9L6.3 11.6l1.1-1.1 2.2 2.2 5-5 1.1 1.1z" />
                    </svg>
                    <span style={{ ...SERIF, fontWeight: 500, fontSize: 26, color: INK }}>
                      Loopers
                    </span>
                  </span>
                  <span style={{ ...smallCaps, fontSize: 9 }}>
                    {collectionSupply !== null ? `${collectionSupply.toLocaleString()} Editions` : "—"}
                  </span>
                </div>

                {/* Art plate — ana sayfadaki (VRNouns) kartla aynı: kart zemininde,
                    yuvarlatılmış HoloFrame çerçevesi, market cap görselin altında */}
                <div className="px-4 py-4">
                  <HoloFrame className="overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={LOOPERS_IMG}
                      alt="Loopers"
                      className="block w-full h-auto"
                    />
                  </HoloFrame>
                </div>
                <p className="px-5 pb-3" style={{ ...smallCaps, fontSize: 9 }}>Market cap {marketCapDisplay} · {marketCapEthDisplay}</p>
                {/* Günlük metrikler — katalog düzeninde (LotStats) */}
                <LotStats
                  treasury={`Ξ ${fmtEth(dailyVault)}`}
                  treasuryUsd={toUsd(dailyVault)}
                  metrics={[
                    { label: "Signers", value: dailySigners.toLocaleString() },
                    { label: "Per NFT", value: `Ξ ${fmtEth(yieldPerSigner)}`, sub: toUsd(yieldPerSigner) },
                    { label: "Projected APR", value: projectedApr > 0 ? `${projectedApr >= 10 ? projectedApr.toFixed(0) : projectedApr.toFixed(1)}%` : "—", green: true },
                    { label: "Total signed", value: tvsEthDisplay || "—", sub: tvsUsdDisplay },
                  ]}
                />

                {/* Meta strip */}
                <div className="px-3.5 py-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
                  <span style={{ ...smallCaps, fontSize: 9 }}>No. 001 · Base</span>
                  {/* Market durumu — sağ sütundan buraya taşındı, iki sütun aynı boyda kalsın */}
                  <span
                    className="order-last w-full text-center sm:order-none sm:w-auto"
                    style={{ ...smallCaps, fontSize: 9, color: GOLD }}
                  >
                    {IS_DEPLOYED && (
                      <span className="live-dot mr-1.5" style={{ width: 5, height: 5 }} aria-hidden />
                    )}
                    {!IS_DEPLOYED
                      ? "Coming Soon"
                      : `${isSignPhase ? "Sign Phase" : "Claim Phase"} · Epoch ${phaseInfo ? phaseInfo.eid.toString() : "—"}`}
                  </span>
                  <a
                    href="https://opensea.io/collection/loopers-639312714"
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ ...smallCaps, fontSize: 9 }}
                    className="hover:text-black transition-colors"
                  >
                    View Collection
                  </a>
                </div>
              </article>
            </div>
          </div>

          {/* Lot details */}
          <div>
            {!IS_DEPLOYED ? (
              <div
                className="px-8 py-6"
                style={{ backgroundColor: PLINTH, border: `1px solid ${HAIRLINE}` }}
              >
                <p style={{ ...smallCaps, marginBottom: "8px" }}>Royalties to the community</p>
                <p style={{ ...SANS, fontSize: "14px", color: MUTED, lineHeight: 1.6 }}>
                  The Loopers contract is being finalized and isn&apos;t live yet. Connect your wallet to be ready when it ships.
                </p>
              </div>
            ) : (
              <div>
                {/* Current bid — ana sayfadaki (VRNouns) kutulu kartın aynısı */}
                <section className="min-w-0 p-5 sm:p-7 lg:p-8" style={{ border: `1px solid ${HAIRLINE}`, backgroundColor: "rgba(255,255,255,0.22)" }}>
                  {/* Mint açıkken bid yerine mint fiyatı ve butonları; mint bitince bid geri gelir */}
                  {mintInfo?.active ? (
                  <>
                  <div>
                    <p style={smallCaps}>Mint Price</p>
                    <p
                      className="mt-2 tabular-nums"
                      style={{
                        ...SERIF,
                        fontWeight: 500,
                        fontSize: "clamp(28px, 3.4vw, 44px)",
                        lineHeight: 1.1,
                      }}
                    >
                      Ξ {fmtEth(formatEther(mintInfo.price))}
                    </p>
                    <p className="mt-1.5 text-sm" style={{ color: MUTED }}>
                      {toUsd(formatEther(mintInfo.price))
                        ? `${toUsd(formatEther(mintInfo.price))} each · `
                        : ""}
                      {mintInfo.remaining.toLocaleString()} left
                    </p>
                  </div>
                    {/* Mint buttons — bid kutusu mint bitince geri gelir */}
                    <div className="mt-8 grid gap-3" style={{ gridTemplateColumns: `repeat(${MINT_QTY_OPTIONS.filter((q) => q <= mintInfo.walletLimit).length}, minmax(0, 1fr))` }}>
                      {MINT_QTY_OPTIONS.filter((q) => q <= mintInfo.walletLimit).map((q) => {
                        const allowance = mintInfo.walletLimit - mintInfo.mintedByWallet;
                        const disabled =
                          mintingQty !== null || (address ? q > allowance : false) || q > mintInfo.remaining;
                        const busy = mintingQty === q;
                        return (
                          <button
                            key={q}
                            onClick={() => handleMint(q)}
                            disabled={disabled}
                            className="py-4 whitespace-nowrap transition-opacity hover:opacity-80 disabled:hover:opacity-100"
                            style={{
                              ...smallCaps,
                              fontSize: 12,
                              color: "#fff",
                              backgroundColor: INK,
                              border: `1px solid ${INK}`,
                              opacity: disabled ? 0.45 : 1,
                              cursor: disabled ? "not-allowed" : "pointer",
                            }}
                          >
                            {busy ? "Minting…" : `Mint ${q}`}
                          </button>
                        );
                      })}
                    </div>
                    <p className="mt-3 text-xs" style={{ color: FAINT }}>
                      Max {mintInfo.walletLimit} per wallet
                      {address ? ` · you have minted ${mintInfo.mintedByWallet}` : ""}
                      {" "}— minted directly from the Loopers contract, plus a ${MINT_FEE_USD} flooor fee per mint. Every sale on flooor feeds the vault.
                    </p>
                  </>
                  ) : (
                  <>
                  <div className={`min-w-0 ${hasBid ? "active-bid-aura" : ""}`}>
                    <p style={smallCaps}>Current Bid</p>
                    <p className={`mt-2 tabular-nums leading-tight ${hasBid ? "active-bid-amount" : ""}`} style={{ ...SERIF, fontSize: "clamp(30px, 4vw, 52px)", overflowWrap: "anywhere" }}>Ξ {fmtEth(currentBid)}</p>
                    {hasBid && toUsd(currentBid) && <p className="mt-1 text-xs" style={{ color: MUTED }}>{toUsd(currentBid)}</p>}
                    {hasBid && <a href={`https://basescan.org/address/${activeBidder}`} target="_blank" rel="noopener noreferrer"
                      className="text-xs underline underline-offset-4" style={{ color: MUTED }}>
                      {activeBidderName || `${activeBidder.slice(0, 6)}…${activeBidder.slice(-4)}`}
                    </a>}
                  </div>

                  {/* Top spot notice */}
                  {hasBid && (
                    <div className="mt-8 px-4 py-3 flex items-start gap-3" style={{ backgroundColor: PLINTH, border: `1px solid ${HAIRLINE}` }}>
                      <span style={{ color: MUTED, fontSize: "13px", lineHeight: 1.5, ...SANS }}>
                        Top bid is Ξ {fmtEth(currentBid)} — bid at least{" "}
                        <strong>Ξ {minOutbidAmount.toFixed(6)}</strong> to take the
                        top spot.
                      </span>
                    </div>
                  )}

                  {/* Bid box */}
                  <div
                    className={hasBid ? "mt-3 flex items-stretch" : "mt-5 flex items-stretch"}
                    style={{ border: `1px solid ${bidError ? "#9B1C1C" : INK}` }}
                  >
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder={
                        bidError
                          ? `Minimum Ξ ${minOutbidAmount.toFixed(6)}`
                          : `Ξ ${minOutbidAmount.toFixed(6)} or more`
                      }
                      className="flex-1 px-4 py-3.5 focus:outline-none min-w-0 text-lg tabular-nums"
                      style={{ ...SANS, color: INK, backgroundColor: "#F2ECE0", border: "none" }}
                      value={bidInput}
                      onChange={handleBidInputChange}
                      aria-label="Bid per NFT (ETH)"
                    />
                    {/* Adet — placeBatchBid(quantity, unitPrice) */}
                    <div className="flex shrink-0 items-center" style={{ backgroundColor: "#F2ECE0", borderLeft: `1px solid ${HAIRLINE}` }}>
                      <button
                        type="button"
                        onClick={() => setBidQty((q) => Math.max(1, q - 1))}
                        disabled={bidQty <= 1}
                        aria-label="Decrease quantity"
                        className="h-full px-2.5 text-lg disabled:opacity-30"
                        style={{ ...SANS, color: INK }}
                      >
                        −
                      </button>
                      <input
                        type="text"
                        inputMode="numeric"
                        aria-label="Quantity"
                        value={bidQty}
                        onChange={(e) => {
                          const n = parseInt(e.target.value.replace(/\D/g, ""), 10);
                          setBidQty(Number.isFinite(n) ? Math.min(Math.max(n, 1), MAX_BID_QTY) : 1);
                        }}
                        className="w-9 text-center text-lg tabular-nums focus:outline-none"
                        style={{ ...SANS, color: INK, backgroundColor: "transparent", border: "none" }}
                      />
                      <button
                        type="button"
                        onClick={() => setBidQty((q) => Math.min(MAX_BID_QTY, q + 1))}
                        disabled={bidQty >= MAX_BID_QTY}
                        aria-label="Increase quantity"
                        className="h-full px-2.5 text-lg disabled:opacity-30"
                        style={{ ...SANS, color: INK }}
                      >
                        +
                      </button>
                    </div>
                    <button
                      onClick={handleBid}
                      disabled={isBidding}
                      className="px-5 sm:px-10 whitespace-nowrap transition-opacity hover:opacity-80 disabled:hover:opacity-100"
                      style={{
                        ...smallCaps,
                        color: "#fff",
                        backgroundColor: INK,
                        opacity: isBidding ? 0.6 : 1,
                        cursor: isBidding ? "not-allowed" : "pointer",
                      }}
                    >
                      {isBidding ? "Placing…" : "Place Bid"}
                    </button>
                  </div>
                  {bidQty > 1 && (
                    <p className="mt-2 text-xs tabular-nums" style={{ color: MUTED }}>
                      {bidQty} NFTs × Ξ {fmtEth(bidInput || minOutbidAmount.toFixed(6))} ={" "}
                      <strong style={{ color: INK }}>
                        Ξ {fmtEth(String((parseFloat(bidInput) || minOutbidAmount) * bidQty))}
                      </strong>{" "}
                      held in the queue until filled
                    </p>
                  )}
                  <p className="mt-3 text-xs" style={{ color: FAINT }}>
                    {hasBid ? (
                      <>
                        Next bid at least Ξ{" "}
                        <button
                          type="button"
                          onClick={() => setBidInput(minOutbidAmount.toFixed(6))}
                          className="underline decoration-dotted underline-offset-2 hover:brightness-110 transition-[filter]"
                          style={{ color: GOLD, fontWeight: 600 }}
                        >
                          {minOutbidAmount.toFixed(6)}
                        </button>{" "}
                        — your bid earns a cut of every sale while it waits in the
                        queue.
                      </>
                    ) : (
                      <>
                        Minimum bid Ξ{" "}
                        <button
                          type="button"
                          onClick={() => setBidInput(minOutbidAmount.toFixed(6))}
                          className="underline decoration-dotted underline-offset-2 hover:brightness-110 transition-[filter]"
                          style={{ color: GOLD, fontWeight: 600 }}
                        >
                          {minOutbidAmount.toFixed(6)}
                        </button>{" "}
                        — your bid earns a cut of every sale while it waits in the
                        queue. Every sale feeds the vault.
                      </>
                    )}
                  </p>

                  {/* Kuyruktaki teklifler — ilk 3, tamamı modalda */}
                  {bidQueue.length > 0 && (
                    <div className="mt-8">
                      <div className="flex items-baseline justify-between gap-3">
                        <p className="shrink-0 whitespace-nowrap" style={smallCaps}>Bids in queue</p>
                        {/* Adet + kuyruktaki toplam likidite (ETH ve USD); dar ekranda
                            parçalar arasından kırılır, parçaların içi bölünmez */}
                        <span
                          className="tabular-nums text-right text-xs"
                          style={{ color: FAINT }}
                          title="Total ETH held in the bid queue"
                        >
                          <span className="whitespace-nowrap">
                            {bidQueue.length} {bidQueue.length === 1 ? "bid" : "bids"}
                          </span>{" "}
                          <span className="whitespace-nowrap">
                            · <span style={{ color: INK, fontWeight: 600 }}>Ξ {fmtEth(queueLiquidityEth)}</span>
                          </span>
                          {queueLiquidityUsd && (
                            <>
                              {" "}
                              <span className="whitespace-nowrap" style={{ color: MUTED }}>· {queueLiquidityUsd}</span>
                            </>
                          )}
                        </span>
                      </div>
                      <ul className="mt-2">{bidQueue.slice(0, 3).map(renderBidRow)}</ul>
                      {bidQueue.length > 3 && (
                        <button
                          type="button"
                          onClick={() => setShowAllBids(true)}
                          className="mt-2 text-xs underline underline-offset-4"
                          style={{ color: MUTED }}
                        >
                          View all {bidQueue.length} bids
                        </button>
                      )}
                    </div>
                  )}
                  </>
                  )}
                </section>

                {/* Sign & earn — vault metrikleri eser görselinin altındaki haplarda */}
                <section className="mt-6 min-w-0 p-5 sm:p-7" style={{ border: `1px solid ${HAIRLINE}`, backgroundColor: "rgba(255,255,255,0.22)" }}>
                  <p style={smallCaps}>{bulkClaimReady ? "Claim your daily share" : "Sign & earn"}</p>
                  <h2 className="mt-2 mb-5" style={{ ...SERIF, fontWeight: 500, fontSize: "20px", lineHeight: 1.3 }}>{bulkClaimReady ? "Your share is ready." : "Sign your NFTs. Claim daily ETH."}</h2>
                  {/* Faz geri sayımı + 24 saatlik döngü çizelgesi — ana sayfayla birebir */}
                  <div className="mb-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <span style={{ color: MUTED }}>{!phaseInfo ? "Loading phase" : isSignPhase ? "Sign closes in" : "Claim closes in"}</span>
                      <span className="tabular-nums" style={{ color: isPhaseUrgent ? RED : INK }}>{phaseInfo ? formatTimeRemaining(remainingTimeDisplay) : "Syncing…"}</span>
                    </div>
                    <EpochTimeline phase={phaseInfo ? isSignPhase ? "sign" : "claim" : null} remainingSeconds={remainingTimeDisplay} />
                  </div>
                  <button
                    onClick={() => handleBulkSignOrClaim(false)}
                    disabled={bulkButtonDisabled}
                    className="w-full px-12 py-4 transition-opacity enabled:hover:opacity-85"
                    style={{
                      ...smallCaps,
                      color: bulkButtonDisabled ? FAINT : "#fff",
                      backgroundColor: bulkButtonDisabled ? IVORY : bulkClaimReady ? GREEN : INK,
                      border: bulkButtonDisabled ? `1px solid ${HAIRLINE}` : "none",
                      cursor: bulkButtonDisabled ? "not-allowed" : "pointer",
                    }}
                  >
                    {bulkButtonText}
                  </button>
                  {/* İkinci claim yolu: aynı paket, sonunda Uniswap swap'ı.
                      Sadece claim hazırken görünür; sign fazında anlamı yok. */}
                  {bulkClaimReady && (
                    <button
                      onClick={() => handleBulkSignOrClaim(true)}
                      disabled={bulkButtonDisabled}
                      className="mt-2 w-full px-12 py-3 flex items-center justify-center gap-2.5 transition-opacity enabled:hover:opacity-85"
                      style={{
                        ...smallCaps,
                        color: bulkButtonDisabled ? FAINT : "#fff",
                        // Hisse siyahı — buton hangi hisseye gittiğini renkten söylesin
                        backgroundColor: bulkButtonDisabled ? IVORY : STOCK_BLACK,
                        border: bulkButtonDisabled ? `1px solid ${HAIRLINE}` : "none",
                        cursor: bulkButtonDisabled ? "not-allowed" : "pointer",
                      }}
                    >
                      {/* Roket — beyaz, tek çizgi */}
                  <svg width="14" height="18" viewBox="0 0 14 18" fill="none" aria-hidden="true" style={{ flexShrink: 0 }}>
                    <path d="M7 1c2.6 2 4 5.2 4 8.6V13H3V9.6C3 6.2 4.4 3 7 1z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
                    <path d="M3 10.5 1 13.5V15l2-1.2M11 10.5l2 3V15l-2-1.2M5.5 13v2.2L7 17l1.5-1.8V13" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                    <circle cx="7" cy="7.5" r="1.3" fill="currentColor" />
                  </svg>
                      <span>
                        {bulkBusy
                          ? `${bulkStage || "Working"}…`
                          : `Claim as ${STOCK.symbol}${stockQuote !== null ? ` · ≈${formatStock(stockQuote)}` : ""}`}
                      </span>
                    </button>
                  )}
                  <p className="mt-3 text-xs leading-relaxed text-center" style={{ color: MUTED }}>
                    {bulkClaimReady
                      ? `Take your share in ETH, or swap it into ${STOCK.symbol} — ${STOCK.descriptor} on Base — in the same transaction via ${STOCK.dex}.`
                      : ""}
                    {bulkClaimReady ? " " : ""}Hold Loopers? Daily sign to claim your share of the daily
                    vault — every NFT in your wallet, one tap. No lockup, no transfer.
                  </p>
                </section>
              </div>
            )}
          </div>
        </div>

        {IS_DEPLOYED && (
          <div className="mt-20 w-full" style={{ maxWidth: "1100px" }}>
            <div className="flex items-baseline justify-between gap-4">
              <p style={smallCaps}>Your Collection</p>
              <button
                onClick={fetchAllData}
                className="text-xs hover:text-black transition-colors shrink-0"
                style={{ ...smallCaps, color: MUTED }}
              >
                Refresh Data
              </button>
            </div>
            <h2
              className="mt-3"
              style={{ ...SERIF, fontWeight: 500, fontSize: "clamp(26px, 3vw, 36px)" }}
            >
              NFTs in your wallet
            </h2>
            <p className="mt-2 text-sm" style={{ color: MUTED }}>
              Sign daily from each card below, or tap More to send or sell.
            </p>

            {!address ? (
              <div className="mt-8 py-14 text-center" style={{ border: `1px solid ${HAIRLINE}` }}>
                <p style={{ ...SERIF, fontStyle: "italic", color: MUTED }} className="text-lg">
                  Connect your wallet to view your collection.
                </p>
              </div>
            ) : userNFTs.length === 0 ? (
              <div className="mt-8 py-14 text-center" style={{ border: `1px solid ${HAIRLINE}` }}>
                <p style={{ ...SERIF, fontStyle: "italic", color: MUTED }} className="text-lg">
                  No NFTs in your collection — acquire today&apos;s lot above.
                </p>
              </div>
            ) : (
              <div className="mt-8 works-grid grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {userNFTs.map((tokenId) => {
                  const idStr = tokenId.toString();
                  const signed = nftSignedStatus[idStr] === true;
                  const claimed = nftClaimedStatus[idStr] === true;
                  const busy = nftBusy[idStr] === true;
                  const image = nftImages[idStr];
                  const approved = nftApprovalStatus[idStr] === true;
                  const isExpanded = expandedCards[idStr] === true;
                  const isArmed = armedSell[idStr] === true;
                  const signClaimLabel = isSignPhase
                    ? signed ? "Signed" : "Sign In"
                    : signed && !claimed ? "Claim" : claimed ? "Claimed" : "Wait for Sign";
                  const signClaimDisabled =
                    busy || (isSignPhase ? signed : !signed || claimed);
                  const isClaimReady = !isSignPhase && signed && !claimed;
                  return (
                    <WorkCard
                      key={idStr}
                      tokenIdStr={idStr}
                      itemName="Looper"
                      image={image}
                      approved={approved}
                      primaryLabel={busy ? "..." : signClaimLabel}
                      primaryDisabled={signClaimDisabled}
                      primaryTone={isClaimReady ? "ready" : "default"}
                      onPrimaryClick={() => handleSignOrClaim(tokenId)}
                      isExpanded={isExpanded}
                      onToggleExpand={() => toggleCardExpanded(tokenId)}
                      busy={busy}
                      onSend={() => requestSendNFT(tokenId)}
                      hasBid={!!hasBid}
                      isArmed={isArmed}
                      currentBidDisplay={fmtEth(currentBid)}
                      onSellClick={() => handleSellButtonClick(tokenId)}
                    />
                  );
                })}
              </div>
            )}
          </div>
        )}

      </main>


      {/* Tüm kuyruk modalı */}
      {showAllBids && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center px-4"
          style={{ backgroundColor: "rgba(26,26,26,0.5)" }}
          onClick={() => setShowAllBids(false)}
        >
          <div
            className="w-full"
            style={{ maxWidth: "440px", backgroundColor: IVORY, border: `1px solid ${HAIRLINE}` }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-baseline justify-between px-6 pt-6">
              <p style={{ ...SERIF, fontSize: "20px" }}>Bids in queue</p>
              <button
                type="button"
                onClick={() => setShowAllBids(false)}
                aria-label="Close"
                style={{ ...SANS, fontSize: "18px", color: MUTED, lineHeight: 1 }}
              >
                ×
              </button>
            </div>
            <p className="px-6 pt-2" style={{ ...SANS, fontSize: "12px", color: MUTED, lineHeight: 1.6 }}>
              Highest first. Each sale fills the top bid; the rest stay in the queue.
            </p>
            <ul className="mt-3 overflow-y-auto px-6 pb-6" style={{ maxHeight: "60vh" }}>
              {bidQueue.map(renderBidRow)}
            </ul>
          </div>
        </div>
      )}

      {/* Send confirmation modal */}
      {pendingSendTokenId !== null && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center px-4"
          style={{ backgroundColor: "rgba(26,26,26,0.5)" }}
        >
          <div className="w-full" style={{ maxWidth: "360px", backgroundColor: IVORY, border: `1px solid ${HAIRLINE}` }}>
            <div className="px-6 py-6">
              <p style={{ ...SERIF, fontSize: "20px", marginBottom: "12px" }}>
                Send #{pendingSendTokenId.toString()}?
              </p>
              <p style={{ ...SANS, fontSize: "13px", color: MUTED, lineHeight: 1.6, marginBottom: "16px" }}>
                Enter the recipient&apos;s wallet address. This transfers the token directly — there is no way to undo it.
              </p>
              <input
                type="text"
                placeholder="0x..."
                value={sendAddressInput}
                onChange={(e) => {
                  setSendAddressInput(e.target.value);
                  setSendAddressError(false);
                }}
                style={{
                  ...SANS,
                  fontSize: "13px",
                  padding: "10px 12px",
                  border: `1px solid ${sendAddressError ? "#9B1C1C" : HAIRLINE}`,
                  backgroundColor: "#F2ECE0",
                  width: "100%",
                  outline: "none",
                }}
              />
              {sendAddressError && (
                <p style={{ ...SANS, fontSize: "12px", color: "#9B1C1C", marginTop: "6px" }}>
                  Enter a valid wallet address.
                </p>
              )}
              <div className="flex gap-3 mt-6">
                <button
                  onClick={() => setPendingSendTokenId(null)}
                  style={{
                    ...SANS,
                    fontSize: "12px",
                    fontWeight: 500,
                    letterSpacing: "0.06em",
                    textTransform: "uppercase",
                    padding: "10px 16px",
                    backgroundColor: "transparent",
                    color: INK,
                    border: `1px solid ${HAIRLINE}`,
                    cursor: "pointer",
                    flex: 1,
                  }}
                >
                  Cancel
                </button>
                <button
                  onClick={confirmSendNFT}
                  style={{
                    ...SANS,
                    fontSize: "12px",
                    fontWeight: 500,
                    letterSpacing: "0.06em",
                    textTransform: "uppercase",
                    padding: "10px 16px",
                    backgroundColor: INK,
                    color: IVORY,
                    border: "none",
                    cursor: "pointer",
                    flex: 1,
                  }}
                >
                  Confirm Send
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Share prompt modal — sign/claim sonrası */}
      {sharePrompt !== null && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center px-4"
          style={{ backgroundColor: "rgba(26,26,26,0.5)" }}
        >
          <div className="w-full" style={{ maxWidth: "400px", backgroundColor: IVORY, border: `1px solid ${HAIRLINE}` }}>
            <div className="px-6 py-6">
              <p style={{ ...SERIF, fontSize: "20px", marginBottom: "12px" }}>
                {sharePrompt.type === "sign"
                  ? "Signed — spread the word?"
                  : sharePrompt.type === "claim"
                    ? "Claimed — spread the word?"
                    : sharePrompt.type === "bid"
                      ? "Bid placed — spread the word?"
                      : sharePrompt.type === "mint"
                        ? "Minted — spread the word?"
                        : "Sold — spread the word?"}
              </p>
              <p
                style={{
                  ...SANS,
                  fontSize: "13px",
                  color: MUTED,
                  lineHeight: 1.6,
                  whiteSpace: "pre-line",
                  padding: "12px",
                  backgroundColor: "#F2ECE0",
                  border: `1px solid ${HAIRLINE}`,
                }}
              >
                {sharePrompt.text}
              </p>
              <div className="flex gap-3 mt-6">
                <button
                  onClick={() => handleShare("farcaster")}
                  style={{
                    ...SANS,
                    fontSize: "12px",
                    fontWeight: 500,
                    letterSpacing: "0.06em",
                    textTransform: "uppercase",
                    padding: "10px 16px",
                    backgroundColor: INK,
                    color: IVORY,
                    border: "none",
                    cursor: "pointer",
                    flex: 1,
                  }}
                >
                  Farcaster
                </button>
                <button
                  onClick={() => handleShare("x")}
                  style={{
                    ...SANS,
                    fontSize: "12px",
                    fontWeight: 500,
                    letterSpacing: "0.06em",
                    textTransform: "uppercase",
                    padding: "10px 16px",
                    backgroundColor: INK,
                    color: IVORY,
                    border: "none",
                    cursor: "pointer",
                    flex: 1,
                  }}
                >
                  Share on X
                </button>
              </div>
              <button
                onClick={() => setSharePrompt(null)}
                className="mt-3 w-full"
                style={{
                  ...SANS,
                  fontSize: "12px",
                  fontWeight: 500,
                  letterSpacing: "0.06em",
                  textTransform: "uppercase",
                  padding: "10px 16px",
                  backgroundColor: "transparent",
                  color: MUTED,
                  border: `1px solid ${HAIRLINE}`,
                  cursor: "pointer",
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      <Footer contractAddr={CONTRACT_ADDR} />
    </div>
  );
}
