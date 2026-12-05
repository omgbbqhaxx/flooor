// Tek onayla approve + sellToHighest (EIP-5792).
//
// Onaysız bir token'ı satmak normalde iki işlem: önce koleksiyonda onay,
// sonra market'te sellToHighest. Market kontratlarının hepsi (v1 genesis,
// v2 vrnouns ve token bazlı aile) onayı iki yoldan kabul ediyor:
// getApproved(tokenId) == market || isApprovedForAll(sahip, market). Burada
// ikisini wallet_sendCalls ile tek atomik pakete koyuyoruz: aynı hesap,
// aynı msg.sender, tek imza.
//
// Pakette setApprovalForAll yerine sadece o token için approve kullanıyoruz:
// satış zaten aynı pakette gerçekleşiyor, koleksiyonun tamamına açık onay
// bırakmaya gerek yok. Satış revert ederse atomik paket onayı da geri alır.
//
// Dönüş: true → satıldı, false → paket zincirde başarısız (toast gösterildi),
// null → cüzdan atomik batch desteklemiyor; çağıran klasik iki adımlı akışa
// geçmeli. Kullanıcı reddederse hata fırlatılır (sayfanın "cancelled" akışı).
import { sendCalls, waitForCallsStatus } from "wagmi/actions";
import type { Config } from "wagmi";
import { encodeFunctionData, parseAbi, type Address, type Hex } from "viem";
import { toast } from "sonner";

const APPROVE_ABI = parseAbi(["function approve(address to, uint256 tokenId)"]);
const SELL_ABI = parseAbi(["function sellToHighest(uint256 tokenId)"]);
// Çoklu teklif kuyruklu kontratlar (pixiechess): satıcının gördüğü birim
// fiyat taban olarak gönderilir; arada fiyat düşerse satış revert eder
const SELL_ACCEPTED_ABI = parseAbi(["function sellToHighest(uint256 tokenId, uint256 acceptedPrice)"]);
// CryptoPunks ERC721 değil: onay yerine punk sadece market'e 0 fiyatla teklif edilir
const PUNK_OFFER_ABI = parseAbi(["function offerPunkForSaleToAddress(uint256 punkIndex, uint256 minSalePriceInWei, address toAddress)"]);

const isUserRejected = (error: unknown): boolean => {
  const message = (error instanceof Error ? error.message : String(error)).toLowerCase();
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

export const batchApproveAndSell = async (opts: {
  config: Config;
  account: Address;
  chainId: number;
  collection: Address;
  market: Address;
  tokenId: bigint;
  // writeContract'taki builder attribution'ı batch'te de koruyoruz; sendCalls
  // dataSuffix almadığı için calldata'nın sonuna elle ekliyoruz.
  dataSuffix?: Hex;
  // true → collection CryptoPunks; approve yerine offerPunkForSaleToAddress
  punks?: boolean;
  // Verilirse sellToHighest(tokenId, acceptedPrice) imzası kullanılır (wei)
  acceptedPrice?: bigint;
}): Promise<boolean | null> => {
  const { config, account, chainId, collection, market, tokenId, dataSuffix, punks, acceptedPrice } = opts;
  const suffix = dataSuffix ? dataSuffix.slice(2) : "";
  const approveData = punks
    ? encodeFunctionData({ abi: PUNK_OFFER_ABI, functionName: "offerPunkForSaleToAddress", args: [tokenId, BigInt(0), market] })
    : encodeFunctionData({ abi: APPROVE_ABI, functionName: "approve", args: [market, tokenId] });

  let id: string;
  try {
    const result = await sendCalls(config, {
      account,
      chainId,
      // Atomik değilse approve ile satış ayrı işlemlere bölünebilir; o
      // durumda klasik akış daha öngörülebilir
      forceAtomic: true,
      calls: [
        {
          to: collection,
          data: (approveData + suffix) as Hex,
        },
        {
          to: market,
          data: ((acceptedPrice !== undefined
            ? encodeFunctionData({ abi: SELL_ACCEPTED_ABI, functionName: "sellToHighest", args: [tokenId, acceptedPrice] })
            : encodeFunctionData({ abi: SELL_ABI, functionName: "sellToHighest", args: [tokenId] })) + suffix) as Hex,
        },
      ],
    });
    id = result.id;
  } catch (error) {
    if (isUserRejected(error)) throw error;
    // wallet_sendCalls yok ya da atomik değil → klasik akış
    return null;
  }

  // Paket kabul edildi ≠ zincirde başarılı (bkz. awaitTx)
  const pending = toast.loading("Sent — waiting for confirmation…");
  try {
    const { status } = await waitForCallsStatus(config, { id, timeout: 180_000 });
    if (status !== "success") {
      toast.error(
        status === "failure"
          ? "Transaction reverted on-chain — nothing was changed."
          : "Couldn't confirm the transaction — check your wallet activity.",
      );
      return false;
    }
    return true;
  } catch {
    toast.error("Couldn't confirm the transaction — check your wallet activity.");
    return false;
  } finally {
    toast.dismiss(pending);
  }
};
