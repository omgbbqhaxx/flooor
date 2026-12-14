// Claim'i ETH yerine ANTc (Coinbase'in Base'deki tokenize Anthropic hissesi)
// olarak alma yolu. Önceki kampanyalar AMZNc, SPCXc, AAPLc, AMDc, TSLAc idi
// (AMDc havuzu boşalınca swap revert etti); token adresi/sembolü/havuzu tek yerde.
//
// Kontrat claim'de ETH'i cüzdana yollar; biz aynı wallet_sendCalls paketinin
// sonuna bir swap call'ı ekliyoruz. Paket atomik cüzdanda tek işlemde koşar:
// claim'ler ETH'i getirir, son call o ETH'i ANTc'ye çevirir.
//
// Base app'in kendi swap'ı CDP Trade API'ye (0x) gidiyor (sunucu anahtarı
// ister, statik siteye konmaz). Onun yerine doğrudan zincirdeki havuzları
// kullanıyoruz: Uniswap v3, ETH → USDC (fee 500, en derin WETH/USDC
// havuzu 0xd0b5…F224) → ANTc (fee 10000, USDC/ANTc 0x04EC…e7A1).
//
// Neden Aerodrome değil (2026-12-14): ANTc'nin en derin havuzu Aerodrome
// Slipstream'in yeni CLFactory'sinde (0x9CB2…7a76) ama oradaki havuzların
// hepsinde DynamicSwapFeeHook (0xC0ed…e434) var. Hook afterSwap'ta
// `require(gasleft() > recordCallGasLimit /* 250k */, 'IG')` yapıyor:
// 250k'yı ister ama ~30k harcar. Base Account'un bundler'ı callGasLimit'i
// harcanan gas'a yakın tahmin ettiği için bu rezerv sınırda kalıyor ve
// claim + swap paketi "IG" ile revert ediyordu (örn. 0xc957…9757,
// 0x98ce…f033: verilen limit gerekenin ~%0–0,7 altında). wallet_sendCalls
// gas alanı taşımadığı için frontend'den pay eklenemiyor; hook'suz rota
// tek temiz çözüm. Bedeli: aynı ETH'e ~%0,55–0,7 daha az ANTc (%1 havuz
// ücreti). Karşılığında paket ~1/3 gas'la koşuyor (~310k vs ~910k).
import { simulateContract, readContract } from "wagmi/actions";
import type { Config } from "wagmi";
import { encodeFunctionData, encodePacked, parseAbi, type Abi, type Address, type Hex } from "viem";

export const STOCK: {
  address: Address;
  symbol: string;
  name: string;
  decimals: number;
  cashtag: string;
  xHandle: string;
  // Uniswap v3 USDC/ANTc havuzunun fee tier'ı (pips; 10000 = %1)
  poolFee: number;
} = {
  address: "0xb20000000000000000000016e38fd364d271ba28",
  symbol: "ANTc",
  // Metinlerde "tokenized Anthropic stock"
  name: "Anthropic",
  decimals: 8,
  // Paylaşım metninde hep $ANT yazılır
  cashtag: "$ANT",
  // X paylaşımında stock claim'inde ek olarak etiketlenir (Farcaster'da değil)
  xHandle: "@AnthropicAI",
  poolFee: 10000,
};

const WETH: Address = "0x4200000000000000000000000000000000000006";
const USDC: Address = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
// Uniswap v3 WETH/USDC %0.05 havuzu (0xd0b5…F224) en derini
const WETH_USDC_FEE = 500;
// Uniswap v3 SwapRouter02 (Base). factory() = 0x3312…FDfD, WETH9() = WETH.
const SWAP_ROUTER: Address = "0x2626664c2603336E57B271c5C0b26F421741e481";
// Quote için router'ın swap'ını eth_call ile simüle ediyoruz (QuoterV2 yerine
// aynı call'ı koşturmak, paketteki swap'la birebir aynı sonucu verir).
// Simülasyonun "from"u bol ETH'li bir adres olmalı —
// kullanıcının ETH'i claim'den sonra geleceği için onun cüzdanı yetmeyebilir.
// WETH kontratı her zaman yüklü ETH tutar; sadece okuma, işlem atılmaz.
const QUOTE_FROM: Address = WETH;
const QUOTE_SINK: Address = "0x000000000000000000000000000000000000dEaD";

// Kaymaya tolerans — havuz ücreti quote'un içinde, bu sadece quote ile
// gerçekleşme arasındaki fiyat hareketi için.
const SLIPPAGE_BPS = BigInt(300);

// Uniswap v3 path'i: token, uint24 fee, token, uint24 fee, token.
const PATH: Hex = encodePacked(
  ["address", "uint24", "address", "uint24", "address"],
  [WETH, WETH_USDC_FEE, USDC, STOCK.poolFee, STOCK.address],
);

// SwapRouter02'nin exactInput'unda deadline alanı yok; fiyat koruması
// amountOutMinimum (SLIPPAGE_BPS) ile.
const ROUTER_ABI = parseAbi([
  "struct ExactInputParams { bytes path; address recipient; uint256 amountIn; uint256 amountOutMinimum; }",
  "function exactInput(ExactInputParams params) payable returns (uint256 amountOut)",
]);

export type StockCall = { to: Address; data: Hex; value: bigint };

// Bu kadar ETH kaç ANTc eder? (8 decimals)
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

// X paylaşımında stock claim'i ise hissenin şirketini de etiketle
// (@AnthropicAI). Stock metni her zaman cashtag'i ($ANT) içerir; ETH claim
// metni içermez. Farcaster'da X handle'ı başka birini etiketleyebilir → eklenmez.
export const stockXMention = (platform: "x" | "farcaster", text: string): string =>
  platform === "x" && text.includes(STOCK.cashtag) ? ` ${STOCK.xHandle}` : "";
