// ============================================================================
// MINIMUM PRICE CONFIGURATION (in ETH)
//
// VRNouns (/) ve Genesis (/genesis) taban fiyatı TEK yerden gelir — ikisi
// her zaman aynı olmalı. Genesis geride kalırsa daha ucuz bir arka kapı
// açılıyor.
//
// Tek kaynak zincir: ana sayfanın kullandığı VRNouns market kontratının
// `minbidAM` değeri (owner `setMinBid` ile değiştirir). İki sayfa da onu
// buradan okur. 2026-12-13'ten beri kaynak kuyruklu market 0x82E2…4E59
// (önceki v2/Altai 0xD532…6044 bırakıldı). Aşağıdaki sabit yalnızca okuma
// başarısız olursa / ilk render'da kullanılan yedektir — kontrattaki değerle
// aynı tutulmalı.
// ============================================================================
import { readContract } from "wagmi/actions";
import type { Config } from "wagmi";
import { formatEther, parseAbi } from "viem";

export const MINIMUM_BID_FOR_SELL = 0.01;

export const VRNOUNS_MARKET = "0x82E26ADBA6e89079E1451dd6a6596cA5ef5D4E59" as const;
const MIN_BID_ABI = parseAbi(["function minbidAM() view returns (uint256)"]);

// Zincirdeki taban fiyat (ETH). Hata durumunda null — çağıran mevcut değeri korur.
export const readVrnounsMinBid = async (config: Config): Promise<number | null> => {
  try {
    const wei = await readContract(config, {
      address: VRNOUNS_MARKET,
      abi: MIN_BID_ABI,
      functionName: "minbidAM",
      chainId: 8453,
    });
    const eth = parseFloat(formatEther(wei));
    return eth > 0 ? eth : null;
  } catch (error) {
    console.error("Error reading VRNouns min bid:", error);
    return null;
  }
};
