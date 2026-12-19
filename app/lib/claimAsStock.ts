// Claim'i ETH yerine tokenize bir varlık olarak alma yolu. Önceki kampanyalar
// AMZNc, SPCXc, AAPLc, AMDc, TSLAc, ANTc, PAXG idi (AMDc havuzu boşalınca
// swap revert etti). Varlıklar aşağıdaki ASSETS'te; aktif olanı STOCK seçer —
// kampanya değiştirmek tek satır. 2026-12-19'dan beri NVDAc (NVIDIA).
//
// Kontrat claim'de ETH'i cüzdana yollar; biz aynı wallet_sendCalls paketinin
// sonuna bir swap call'ı ekliyoruz. Paket atomik cüzdanda tek işlemde koşar:
// claim'ler ETH'i getirir, son call o ETH'i varlığa çevirir.
//
// Base app'in kendi swap'ı CDP Trade API'ye (0x) gidiyor (sunucu anahtarı
// ister, statik siteye konmaz). Onun yerine doğrudan zincirdeki v3
// havuzlarını kullanıyoruz: ETH → USDC → varlık, tek exactInput. Uniswap
// SwapRouter02 ile PancakeSwap SmartRouter aynı exactInput imzasını taşıyor
// (SmartRouter, SwapRouter02 fork'u), o yüzden varlık başına router değişir,
// kod değişmez.
//
// Neden Aerodrome değil (2026-12-14): Slipstream'in yeni CLFactory'sindeki
// (0x9CB2…7a76) havuzların hepsinde DynamicSwapFeeHook (0xC0ed…e434) var.
// Hook afterSwap'ta `require(gasleft() > recordCallGasLimit /* 250k */, 'IG')`
// yapıyor: 250k'yı ister ama ~30k harcar. Base Account'un bundler'ı
// callGasLimit'i harcanan gas'a yakın tahmin ettiği için bu rezerv sınırda
// kalıyor ve claim + swap paketi "IG" ile revert ediyordu (örn. 0xc957…9757,
// 0x98ce…f033). wallet_sendCalls gas alanı taşımadığı için frontend'den pay
// eklenemiyor; hook'suz rota tek temiz çözüm. PAXG'nin Aerodrome havuzu
// (0x108c…A591) da aynı fabrikada → PancakeSwap. NVDAc'ninkiler de
// (0xF668…C8EC, 0xCe56…1156) → Uniswap.
import { simulateContract, readContract } from "wagmi/actions";
import type { Config } from "wagmi";
import { encodeFunctionData, encodePacked, parseAbi, type Abi, type Address, type Hex } from "viem";

type ClaimAsset = {
  address: Address;
  symbol: string;
  name: string;
  decimals: number;
  // Paylaşım metninde hep yazılır ("$ANT", "$PAXG")
  cashtag: string;
  // X paylaşımında ek olarak etiketlenir (Farcaster'da değil)
  xHandle: string;
  // Metinlerde: "swap it into PAXG — tokenized gold on Base"
  descriptor: string;
  // "Claim as gold" / "Claim as stock"
  kind: string;
  // Katalog etiketi: "Lot · Tokenized gold"
  lotLabel: string;
  // Duyuru kartı başlığı: "Gold is live"
  headline: string;
  // Bilgi kartındaki ikincil link
  info: { href: string; label: string };
  // Swap'ın gittiği DEX (metinlerde "via PancakeSwap")
  dex: string;
  router: Address;
  // v3 path'i: WETH -[wethUsdcFee]- USDC -[usdcAssetFee]- varlık (pips; 100 = %0,01)
  wethUsdcFee: number;
  usdcAssetFee: number;
};

const UNISWAP_SWAP_ROUTER02: Address = "0x2626664c2603336E57B271c5C0b26F421741e481";
// PancakeSwap v3 SmartRouter (Base). factory() = 0x0BFb…1865, WETH9() = WETH.
const PANCAKE_SMART_ROUTER: Address = "0x678Aa4bF4E210cf2166753e054d5b7c31cc7fa86";

const ASSETS = {
  // Coinbase'in Base'deki tokenize Anthropic hissesi. Uniswap v3: WETH/USDC
  // %0,05 (0xd0b5…F224) → USDC/ANTc %1 (0x04EC…e7A1).
  ANTc: {
    address: "0xb20000000000000000000016e38fd364d271ba28",
    symbol: "ANTc",
    name: "Anthropic",
    decimals: 8,
    cashtag: "$ANT",
    xHandle: "@AnthropicAI",
    descriptor: "tokenized Anthropic stock",
    kind: "stock",
    lotLabel: "Tokenized equity",
    headline: "Anthropic is live",
    info: { href: "https://www.base.org/markets/stocks", label: "View Base Markets →" },
    dex: "Uniswap",
    router: UNISWAP_SWAP_ROUTER02,
    wethUsdcFee: 500,
    usdcAssetFee: 10000,
  },
  // Paxos Gold: 1 PAXG = 1 ons fiziki altın, 18 decimals, transfer ücreti
  // yok (fork'ta quote = alınan, 2026-12-18). Uniswap'te havuzu boş (~$20),
  // Aerodrome'unki hook'lu → PancakeSwap v3: WETH/USDC %0,01 (0x72AB…2D38,
  // ~1,5k WETH) → USDC/PAXG %0,05 (0x57Db…cc2c, ~$900k). Toplam ~%0,06 ücret,
  // swap ~265k gas.
  PAXG: {
    address: "0xe904aea5e1b110c9174728fa2effc8aed19e98ef",
    symbol: "PAXG",
    name: "Paxos Gold",
    decimals: 18,
    cashtag: "$PAXG",
    xHandle: "@Paxos",
    descriptor: "tokenized gold",
    kind: "gold",
    lotLabel: "Tokenized gold",
    headline: "Gold is live",
    info: { href: "https://www.paxos.com/assets/paxg", label: "About PAX Gold →" },
    dex: "PancakeSwap",
    router: PANCAKE_SMART_ROUTER,
    wethUsdcFee: 100,
    usdcAssetFee: 500,
  },
  // Coinbase'in Base'deki tokenize NVIDIA hissesi. Uniswap v3: WETH/USDC
  // %0,05 → USDC/NVDAc %0,3 (0x6066…d33B, ~$73k, 2026-12-19). 1 ETH'e kadar
  // kayma ~%0,4; swap ~240k gas. Diğer fee kademelerindeki havuzlar boş.
  // Bu havuz boşalırsa yedek: doğrudan WETH/NVDAc %0,3 (0x8e74…4f70, ~$259k),
  // ama PATH'in tek hop'u desteklemesi gerekir.
  NVDAc: {
    address: "0xb20000000000000000000078ee7ce2fe4908108c",
    symbol: "NVDAc",
    name: "NVIDIA",
    decimals: 8,
    cashtag: "$NVDA",
    xHandle: "@nvidia",
    descriptor: "tokenized NVIDIA stock",
    kind: "stock",
    lotLabel: "Tokenized equity",
    headline: "NVIDIA is live",
    info: { href: "https://www.base.org/markets/stocks", label: "View Base Markets →" },
    dex: "Uniswap",
    router: UNISWAP_SWAP_ROUTER02,
    wethUsdcFee: 500,
    usdcAssetFee: 3000,
  },
} satisfies Record<string, ClaimAsset>;

// Aktif kampanya. Altına dönmek için: ASSETS.PAXG
export const STOCK: ClaimAsset = ASSETS.NVDAc;

const WETH: Address = "0x4200000000000000000000000000000000000006";
const USDC: Address = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
const SWAP_ROUTER: Address = STOCK.router;
// Quote için router'ın swap'ını eth_call ile simüle ediyoruz (Quoter yerine
// aynı call'ı koşturmak, paketteki swap'la birebir aynı sonucu verir).
// Simülasyonun "from"u bol ETH'li bir adres olmalı —
// kullanıcının ETH'i claim'den sonra geleceği için onun cüzdanı yetmeyebilir.
// WETH kontratı her zaman yüklü ETH tutar; sadece okuma, işlem atılmaz.
const QUOTE_FROM: Address = WETH;
const QUOTE_SINK: Address = "0x000000000000000000000000000000000000dEaD";

// Kaymaya tolerans — havuz ücreti quote'un içinde, bu sadece quote ile
// gerçekleşme arasındaki fiyat hareketi için.
const SLIPPAGE_BPS = BigInt(300);

// v3 path'i: token, uint24 fee, token, uint24 fee, token.
const PATH: Hex = encodePacked(
  ["address", "uint24", "address", "uint24", "address"],
  [WETH, STOCK.wethUsdcFee, USDC, STOCK.usdcAssetFee, STOCK.address],
);

// SwapRouter02 / SmartRouter exactInput'unda deadline alanı yok; fiyat
// koruması amountOutMinimum (SLIPPAGE_BPS) ile.
const ROUTER_ABI = parseAbi([
  "struct ExactInputParams { bytes path; address recipient; uint256 amountIn; uint256 amountOutMinimum; }",
  "function exactInput(ExactInputParams params) payable returns (uint256 amountOut)",
]);

export type StockCall = { to: Address; data: Hex; value: bigint };

// Bu kadar ETH kaç birim varlık eder? (STOCK.decimals)
export const quoteStock = async (opts: {
  config: Config;
  chainId: number;
  amountInWei: bigint;
}): Promise<bigint> => {
  const { config, chainId, amountInWei } = opts;
  const { result } = await simulateContract(config, {
    account: QUOTE_FROM,
    address: SWAP_ROUTER,
    abi: ROUTER_ABI,
    functionName: "exactInput",
    value: amountInWei,
    args: [{
      path: PATH,
      recipient: QUOTE_SINK,
      amountIn: amountInWei,
      amountOutMinimum: BigInt(0),
    }],
    chainId,
  });
  return result;
};

export const formatStock = (units: bigint): string => {
  const n = Number(units) / 10 ** STOCK.decimals;
  if (n === 0) return "0";
  if (n < 0.0001) return n.toFixed(8);
  // PAXG gibi pahalı varlıklarda günlük pay 0,000x mertebesinde; 5 hane
  // ondalıkta 2 anlamlı basamak kalıyordu.
  if (n < 0.01) return n.toFixed(6);
  if (n < 1) return n.toFixed(5);
  return n.toFixed(3);
};

// Paketin sonuna eklenecek swap call'ı. Router ETH'i kendisi sarar (pay()
// bakiyesi yetiyorsa WETH9.deposit); tam miktar gönderdiğimiz için
// refundETH'e gerek yok. Çıktı doğrudan cüzdana.
export const buildStockSwapCall = (opts: {
  recipient: Address;
  amountInWei: bigint;
  quotedOut: bigint;
}): StockCall => {
  const { recipient, amountInWei, quotedOut } = opts;
  const minOut = (quotedOut * (BigInt(10_000) - SLIPPAGE_BPS)) / BigInt(10_000);
  return {
    to: SWAP_ROUTER,
    value: amountInWei,
    data: encodeFunctionData({
      abi: ROUTER_ABI,
      functionName: "exactInput",
      args: [{ path: PATH, recipient, amountIn: amountInWei, amountOutMinimum: minOut }],
    }),
  };
};

// Bir token'ın claim'de alacağı tam ETH. Frontend'in "vault / signers"
// yuvarlaması swap için yetmez: bir wei fazla istersek paket revert eder.
// Kontrat mantığının aynısı: snapshot alınmışsa poolSnap, alınmamışsa (ilk
// claimer biziz) poolAccrued; bölü partCount, tam sayı bölmesi.
export const exactClaimShare = async (opts: {
  config: Config;
  contract: Address;
  abi: Abi | readonly unknown[];
  chainId: number;
}): Promise<bigint> => {
  const { config, contract, abi, chainId } = opts;
  const read = <T,>(functionName: string, args: readonly unknown[] = []) =>
    readContract(config, { address: contract, abi: abi as Abi, functionName, args, chainId }) as Promise<T>;
  const epochStart = await read<bigint>("currentEpochStart");
  const [snap, accrued, count] = await Promise.all([
    read<bigint>("poolSnap", [epochStart]),
    read<bigint>("poolAccrued"),
    read<bigint>("partCount", [epochStart]),
  ]);
  if (count === BigInt(0)) return BigInt(0);
  const pool = snap > BigInt(0) ? snap : accrued;
  return pool / count;
};

// X paylaşımında varlık claim'i ise varlığın hesabını da etiketle
// (STOCK.xHandle). Varlık metni her zaman cashtag'i içerir; ETH claim
// metni içermez. Farcaster'da X handle'ı başka birini etiketleyebilir → eklenmez.
export const stockXMention = (platform: "x" | "farcaster", text: string): string =>
  platform === "x" && text.includes(STOCK.cashtag) ? ` ${STOCK.xHandle}` : "";
