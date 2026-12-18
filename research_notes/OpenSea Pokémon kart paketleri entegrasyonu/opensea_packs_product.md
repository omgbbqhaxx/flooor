# OpenSea Trading Cards / Pokémon Card Packs ("Pack Rips"), state as of 18 December 2026

Research date: 2026-12-18. Method notes: OpenSea pages render mostly client-side. WebFetch of https://opensea.io/trading-cards/packs?category=pokemon returned the whole 46-pack list, because the `category=pokemon` filter is applied client-side. Pack odds load dynamically (the HTML only contains a `pack-odds-loading` skeleton). So pack-level numbers come from (a) the server-rendered HTML of https://opensea.io/trading-cards/packs/eospoke25, which I downloaded and parsed (it embeds a `CollectorCryptPack` object and OpenSea feature flags), and (b) Collector Crypt's public machines API, https://gacha.collectorcrypt.com/api/machines, which I downloaded and parsed on 2026-12-18. The API lists 292 machines, 46 of them with `menuCategory: "OpenSea"`, and their codes match the OpenSea pack URLs (for example `eospoke25`). The API numbers are a live snapshot taken on 2026-12-18 and will drift.

## 1. What is the product, when did it launch, and what documents describe it?

### Takeaway
OpenSea added a "Trading Cards" vertical: a search and aggregation marketplace for tokenized graded cards. On **4 December 2026** it added **"Packs" (pack ripping, in beta)**. These are digital packs priced at $25 to $1,000, each yielding **one** NFT that is backed by a professionally graded physical card vaulted by **Collector Crypt**, the sole pack supplier. It runs on web, iOS and Android. The OpenSea blog post is the only first-party document found. No OpenSea help-center article on packs was found.

### Cited Findings
- OpenSea's blog post "OpenSea Launches New Trading Card Experience Including Packs" is dated **December 4, 2026**. It describes "a new way to find, inspect, and buy cards using OpenSea" covering sports, Pokémon, One Piece and more, with card search, cross-marketplace listing comparison, comparison by grade and grader, and filters by slab. — [OpenSea blog](https://opensea.io/blog/articles/opensea-launches-new-trading-card-experience-including-packs)
- Per the same post, packs are sold by Collector Crypt. Ripping one "randomly reveals a collectible trading card" backed by "a real, professionally graded physical card", and "a matching digital version, an NFT, goes to your wallet." OpenSea "does not store or ship the physical cards." — [OpenSea blog](https://opensea.io/blog/articles/opensea-launches-new-trading-card-experience-including-packs)
- The press release (FF News, Dec 4, 2026) says the feature is in **beta** and available on **iOS, Android and web**. Packs cost **$25 to $1,000** and cover Pokémon, One Piece, basketball, football, baseball and soccer. The cards are "pre-authenticated". OpenSea "displays pull rates and identifies the 'top cards' available in a set before a user commits to a purchase." The release names OpenSea CEO Devin Finzer but carries no executive quotes. — [FF News](https://ffnews.com/news/opensea-launches-trading-card-pack-ripping-2b2d0691)
- Pre-launch reports said OpenSea would start selling Collector Crypt packs on **Dec. 2**. The Defiant reported the integration would "show buyers the odds before they pay" and let buyers list drawn cards on OpenSea. — [TheCryptoUpdates](https://www.thecryptoupdates.com/opensea-will-sell-pokemon-and-sports-card-packs-starting-dec-2/); [The Defiant](https://thedefiant.io/news/nfts-and-web3/opensea-plans-pok-mon-and-sports-card-pack-openings); [Cryptonomist, 2026-12-04](https://en.cryptonomist.ch/2026/12/04/opensea-card-pack-openings/)
- OpenSea's trading-card marketplace aggregates listings from **Courtyard, Collector Crypt, Phygitals, Dyli, Beezie and Mudwater**, across EVM chains and Solana. — [FF News](https://ffnews.com/news/opensea-launches-trading-card-pack-ripping-2b2d0691)
- The OpenSea packs index page (fetched 2026-12-18) says: "Card Packs contain a surprise selection of physical trading cards. Available packs can be opened on OpenSea to reveal the cards inside." It lists **46 packs, all "Available", priced in USD**. — [OpenSea packs page](https://opensea.io/trading-cards/packs?category=pokemon)
- The pack page HTML (2026-12-18) shows these OpenSea feature flags: `pack_ripping_enabled`, `pack_ripping_collector_crypt`, `pack_ripping_cc_buyback`, `pack_ripping_cc_buyback_item_sell_back`, `pack_ripping_redemption`, `pack_ripping_relay_checkout`, `pack_ripping_gas_sponsorship`, `pack_ripping_recommended_embedded_wallet`, `pack_ripping_embedded_wallet_nonce_pinning`, `pack_ripping_public_pulls`, `pack_ripping_history`, `pack_ripping_pack_contents`, `pack_ripping_share_on_x(_public)`, `pack_ripping_skip_pill`, plus `pack_sellback_activity_label` and `redemption_activity_label`. A `card_catalog_visible_sets` flag has the value `"pokemon,mudwater"`. — [OpenSea pack page eospoke25](https://opensea.io/trading-cards/packs/eospoke25) (from the raw HTML)
- Collector Crypt cards were already trading on OpenSea before packs launched, reportedly by Aug 31, 2026. This comes from a search-result summary and was not verified at the primary source. — [cryptonews.net](https://cryptonews.net/news/nft/33841053/)
- One third-party analysis calls OpenSea Pack Rips "white-label front-end distribution for Collector Crypt's underlying issuance". It says the pages display "Powered by Collector Crypt". — [KKDEMIAN, Dec 6, 2026](https://kkdemian.com/en/blog/opensea-pack-rips-vs-courtyard-pack-models-en)

### Inferences
- OpenSea is the storefront, checkout and marketplace layer. Inventory, odds, randomness, custody, buyback and redemption all sit with Collector Crypt. The OpenSea pack object's GraphQL type is literally `CollectorCryptPack`, and each content item is a `CollectorCryptPackContent`.
- Flag names point to features that are not documented publicly: Relay cross-chain checkout, gas sponsorship, an embedded-wallet recommendation for rippers, a public pulls feed, and X sharing. These are rollout flags, not confirmed live features.

### Gaps
- I found no support.opensea.io or docs.opensea.io article on packs or trading cards.
- No primary X/Twitter announcement text was retrieved.
- The exact go-live date conflicts. Pre-launch reports said Dec 2, while OpenSea's blog and the press release date the launch to Dec 4.

## 2. Providers and the Pokémon packs shown, with price, chain and odds

### Takeaway
**Every pack on OpenSea is a Collector Crypt "gacha machine."** No packs from Courtyard, Phygitals, Beezie or Arena Club appear on the packs page. Those platforms show up only in the secondary card marketplace. The Pokémon category has **6 core packs** ($25, $50, $100, $250, $500, $1,000) and **2 to 3 specials**: "Collector.Club Poke Hall of Fame" ($100), "PSA 10 Pokemon pack" ($250), and possibly "Water Pack" ($50). Each pack contains **1 card**. All packs use the same odds: **75% common / 20% uncommon / 4% rare / 1% epic**. **Expected value by insured value is about 92.9–95.7% of price**, and **instant buyback is 100% of insured value**. The cards are **Solana** assets.

### Cited Findings
- The full OpenSea list (2026-12-18) has 46 packs. At $25: Pokémon, One Piece, Sports, Basketball, Football, Baseball, Soccer. At $50: the same seven plus "Water Pack". At $100: the same plus "Collector.Club Poke Hall of Fame". At $250: the same plus "Gacha Sports GOAT Pack" and "PSA 10 Pokemon pack". At $500 and $1,000: the seven core categories. — [OpenSea packs page](https://opensea.io/trading-cards/packs?category=pokemon)
- The pack detail page for "Pokémon $250 Pack" shows Status: Available, Price $250 USD, **Cards per pack: 1**, and the description "Pull a card from the Pokémon collection." — [OpenSea eospoke250](https://opensea.io/trading-cards/packs/eospoke250)
- The eospoke25 page embeds JSON-LD `"sku":"eospoke25"` with `"price":"25","priceCurrency":"USD"` and `InStock` availability. It also embeds a `CollectorCryptPack` object (`machineCode:"eospoke25"`, `priceUsd:"25"`, `status:"AVAILABLE"`) listing 40 sample `contents`. Examples:
  - "1999 #11 Nidoking-Holo Shadowless", PSA 9
  - "2025 #166 Zekrom EX", PSA 10, Special Illustration Rare
  - "2019 #SM226 Charizard-Holo", PSA 9, Fall 2019 Collector Chest
  - "1997 #94 Gengar-Holo", PSA 8, Japanese

  Each item's `id` is a base58 Solana address, for example `DLCLCRmBKdmjGriNGFEs7WWBk7dja9ETM8mkE5jCWtef`. — [OpenSea eospoke25](https://opensea.io/trading-cards/packs/eospoke25) (raw HTML)
- **Collector Crypt machines API snapshot (2026-12-18), OpenSea category, Pokémon-related machines.** All have `contains: 1`, odds of 75% common / 20% uncommon / 4% rare / 1% epic, `instantBuyback: 100`, `turboMode: true`, `public: false` (not listed on Collector Crypt's own site), `isPartner: false`, `adoptable: false`, and owner wallet `By8ZMDk9pt3sY2vuKiwcYhzrTTH8bw648iH8nmbnh5wY`. — [CC machines API](https://gacha.collectorcrypt.com/api/machines)

  | OpenSea pack | Machine code | Price (USD) | EV (insured value) | EV/price | Tier value bands (common / uncommon / rare / epic) | Stock C/U/R/E (total) | Points mult. |
  |---|---|---|---|---|---|---|---|
  | Pokémon $25 | eospoke25 | 25 | $23.49 | 0.940 | $12.5–25 / 25–50 / 50–125 / 125–2,501 | 2524/2836/822/85 (6,267) | 0.5 |
  | Pokémon $50 | eospoke50 | 50 | $46.93 | 0.939 | $25–50 / 50–100 / 100–250 / 250–5,001 | 3521/426/1244/143 (5,334) | 1 |
  | Water Pack ("Under The Sea 50") | eoswater50 | 50 | $47.48 | 0.950 | same as $50 | 312/116/85/227 (740) | 1 |
  | Pokémon $100 | eospoke100 | 100 | $94.09 | 0.941 | $50–100 / 100–200 / 200–500 / 500–10,001 | 596/1065/514/158 (2,333) | 2 |
  | Collector.Club Poke Hall of Fame | eccphof100 | 100 | $94.28 | 0.943 | same as $100 | 286/227/100/203 (816) | — |
  | PSA 10 Pokemon pack | epsa10pokemon250 | 250 | $239.22 | 0.957 | $125–250 / 250–500 / 500–1,250 / 1,250–25,001 | 431/123/165/352 (1,071) | 5 |
  | Pokémon $250 | eospoke250 | 250 | $233.28 | 0.933 | same as $250 | 602/208/522/184 (1,516) | 5 |
  | Pokémon $500 | eospoke500 | 500 | $468.46 | 0.937 | $250–500 / 500–1,000 / 1,000–2,500 / 2,500–50,001 | 355/411/416/97 (1,279) | 10 |
  | Pokémon $1000 | eospoke1000 | 1,000 | $929.33 | 0.929 | $500–1,000 / 1,000–2,000 / 2,000–5,000 / 5,000–100,001 | 576/298/326/37 (1,237) | 20 |

- Across all 46 OpenSea-category machines on 2026-12-18, EV/price ranged from **0.915 to 0.957 (median 0.922)**, with **93,928 cards** in total listed stock. These are my calculations from the [CC machines API](https://gacha.collectorcrypt.com/api/machines). They are consistent with a Dec 6 third-party reading of 0.915–0.927x (median 0.920x), an embedded edge of about 7.3–8.5%. — [KKDEMIAN](https://kkdemian.com/en/blog/opensea-pack-rips-vs-courtyard-pack-models-en)
- For comparison, Collector Crypt's own public Pokémon machines on the same date:

  | Machine | Price | EV | EV/price | Instant buyback |
  |---|---|---|---|---|
  | pokemon_25 "Starter" | $25 | $27.55 | ≈110% | 85% |
  | pokemon_50 "Elite" | $50 | $54.98 | ≈110% | 85% |
  | pokemon_100 "Bronze" | $100 | $105.03 | — | 90% |
  | pokemon_250 "Legendary" | $250 | $262.52 | ≈105% | 90% |
  | pokemon_500 "Hyper" | $500 | $524.98 | — | 90% |
  | pokemon_1000 "Grail" | $1,000 | $1,020.69 | — | 93% |
  | pokemon_2500 "Mythic" | $2,500 | $2,491.65 | — | 93% |
  | pokemon_5000 "Celestial" | $5,000 | $5,082.19 | — | 93% |

  pokemon_50 and pokemon_100 use 80/15/4/1 odds. The API also lists other private white-label Pokémon machines: "Infinex Pokemon 200", "Solflare Pokemon 69", `bf_poke25`/`bf_poke50`, and an "Omni Pokemon" `eopoke_*` series with 94% buyback and EV of about 100%. — [CC machines API](https://gacha.collectorcrypt.com/api/machines)
- A separate review read Collector Crypt's own Pokémon packs at $25–$5,000 with EV of 99–111% on 21 Nov 2026, measured against the platform's own valuations, "not cash you get back." — [CSDB.gg](https://csdb.gg/pack-opening-sites/collector-crypt/)

### Inferences
- **Cash-back expectation if you sell back every pull** (EV/price × buyback %):
  - OpenSea Pokémon packs: about **0.929–0.941** of the pack price.
  - Collector Crypt's native Pokémon packs: about **0.935–0.949** (for example, 1.102 × 0.85 = 0.937 for the $25 pack, and 1.021 × 0.93 = 0.949 for the $1,000 pack).

  OpenSea's packs therefore show a lower headline EV but 100% buyback, and land at roughly the same or a slightly worse cash-out than buying directly from Collector Crypt.
- On every pack, the 75% "common" tier is valued between 50% and 100% of the pack price. So about 3 in 4 pulls are worth at most the pack price by insured value, and the EV is driven by the 4% rare and 1% epic tails.
- All 46 machines are owned by the same wallet (`By8Z…`), which also owns many of Collector Crypt's own machines. They are not "adopted" partner machines (`isPartner: false`). This suggests OpenSea's revenue arrangement is a bespoke deal, not the public partner-fee API.
- The "Water Pack" maps to `eoswater50` ("Under The Sea 50"). It is not certain this is a Pokémon-only pack, though it appears in a Pokémon-adjacent position.

### Gaps
- I could not see the OpenSea UI's own odds widget, "top cards" list or EV display, because they load dynamically. The odds above come from Collector Crypt's API, not OpenSea's rendered page.
- The stock figures may represent shared or pooled inventory, not packs remaining. "Packs sold" counts are not exposed.
- The `category=pokemon` filter membership could not be confirmed from a static fetch.

## 3. Buyer flow: payment, opening, what the buyer receives, buyback, redemption and shipping

### Takeaway
The buyer pays the USD-denominated price, settled in USDC per Collector Crypt's API. The pull is decided by a **VRF roll seeded by the buyer's payment signature**, which picks a rarity tier, followed by a "provable selection" of the card within that tier. An **existing vaulted-card NFT is transferred** from Collector Crypt's prize wallet; nothing is minted per pack. The buyer then has **72 hours** to accept an instant sell-back. On OpenSea machines that sell-back is **100% of insured value**, paid in USDC and funded by third-party liquidity providers under Collector Crypt's terms. Otherwise the buyer can keep the card, list it on OpenSea, or redeem the physical card from Collector Crypt by paying shipping and any duties.

### Cited Findings
- **Payment:** Collector Crypt's partner API prices packs in **USDC by default** (`/api/generatePack` takes a `token` parameter, and unknown values silently fall back to USDC). The call returns a partially signed transaction moving the price "from the player to the gacha wallet." Partner fees from both Solana and EVM settle in **Solana USDC**. — [Collector Crypt API docs](https://docs.collectorcrypt.com/gacha/api)
- **Open window and refunds:** An unopened pack must be opened within **2 hours**. Paid but unopened packs are **auto-refunded from 2h10m**. `/api/openPack` returns `WAITING_FOR_WEBHOOK` until payment is seen onchain. — [CC API docs](https://docs.collectorcrypt.com/gacha/api)
- **Randomness:** The pull is "VRF-based". The VRF roll picks the tier from the machine's rarity weights, then a "provable selection" picks the card. The buyer's payment signature seeds the roll and commits to the pool version and odds through the `payMemo`. Responses include `roll` and `vrfProof`, verifiable via `/api/vrf/verify?memo=` and `/verify-selection/<memo>`. Machines are either "Fixed EV" (odds re-solved per pack) or "Dynamic EV" (odds fixed, EV drifts within a band). All OpenSea machines show `fixedEv: false`. — [CC API docs](https://docs.collectorcrypt.com/gacha/api); [CC machines API](https://gacha.collectorcrypt.com/api/machines)
- **Mint or transfer:** "The NFT is transferred to the player" from a prize wallet. Cards come from existing inventory and are not minted per pack. The token standard is not stated. — [CC API docs](https://docs.collectorcrypt.com/gacha/api)
- **What the buyer receives:** An NFT backed by a graded physical card held in a Collector Crypt vault. The physical card stays with Collector Crypt. — [OpenSea blog](https://opensea.io/blog/articles/opensea-launches-new-trading-card-experience-including-packs)
- **Post-rip options (OpenSea):**
  - **Keep** the card.
  - **Sell** it by listing on OpenSea.
  - **Redeem** it: Collector Crypt ships the physical card and "may charge shipping, delivery, and any customs or duties that may apply."
  - **Sell back**: for "a limited time after opening," at "a set percentage of its value," governed by Collector Crypt's terms.

  For redemption through other issuing platforms, the NFT "is retired afterward." — [OpenSea blog](https://opensea.io/blog/articles/opensea-launches-new-trading-card-experience-including-packs)
- **Buyback mechanics:** `/api/buyback` builds a transaction that returns the NFT to the prize wallet and pays USDC to the player.
  - Window: **72 hours from the NFT leaving the gacha**, with one buyback per NFT.
  - Amount: `instantBuyback` × insured value. The docs' example is $50 × 85% = 42.5 USDC.
  - Floor 0.01 USDC; cap **280,000 USDC**.
  - "Turbo mode" auto-sells common wins at opening.

  Source: [CC API docs](https://docs.collectorcrypt.com/gacha/api). All 46 OpenSea machines have `instantBuyback: 100` and `turboMode: true`. — [CC machines API](https://gacha.collectorcrypt.com/api/machines)
- **Who funds the buyback:** Collector Crypt's terms say buybacks are made by "independent third-party liquidity providers" and that Collector Crypt "is not a counterparty, dealer, or market maker." — [CSDB.gg](https://csdb.gg/pack-opening-sites/collector-crypt/); [KKDEMIAN](https://kkdemian.com/en/blog/opensea-pack-rips-vs-courtyard-pack-models-en) citing [CC TOS](https://collectorcrypt.com/terms-of-service)
- **Buyback on non-pack cards:** this is an offer made on request: "an OpenSea bid for EVM cards, a marketplace offer for Solana cards" (Collector Crypt change log, Nov 9, 2026). The FAQ rate on Collector Crypt's own gacha packs is "85% of its insured value". — [RipReceipts](https://ripreceipts.com/operators/collector-crypt)
- **Shipping and redemption costs:** Collector Crypt states only that "shipping fees apply." No figure was found. For context, Courtyard's US redemption costs about $16 for shipping. — [CSDB.gg](https://csdb.gg/pack-opening-sites/collector-crypt/); [KKDEMIAN](https://kkdemian.com/en/blog/opensea-pack-rips-vs-courtyard-pack-models-en)
- **Wallet and UX hints:** OpenSea flags include `pack_ripping_recommended_embedded_wallet`, `pack_ripping_gas_sponsorship` and `pack_ripping_relay_checkout`. OpenSea's item routes include `item/:chain/:address/:tokenId/redeem`. — [OpenSea eospoke25 raw HTML](https://opensea.io/trading-cards/packs/eospoke25)

### Inferences
- The flags suggest OpenSea abstracts the Solana and USDC mechanics behind an embedded wallet, sponsored gas and Relay-based checkout, so a buyer could pay from another chain or asset. This is not confirmed in any public doc.
- With 100% insured-value buyback and turbo mode available, a buyer can treat a pack as a near-instant cash lottery, at roughly a 6–7% expected loss per pack.

### Gaps
- Exact payment tokens and chains accepted at OpenSea checkout were not confirmed, for example whether ETH or USDC on Base can be used via Relay.
- Whether OpenSea's UI exposes turbo mode is unknown.
- Redemption fee amounts and vault location or insurer were not found.
- Whether buyback payouts land as withdrawable USDC in the user's wallet on OpenSea specifically was not confirmed.

## 4. Blockchains involved, and whether anything is on Base

### Takeaway
The pack cards are **Solana** NFTs: Collector Crypt's chain, with base58 mint IDs in OpenSea's own pack data, settled in Solana USDC. Collector Crypt's API also supports an EVM path (an ERC-721 backed by a Solana card), but no source identifies which EVM chain, and **I found no confirmation that anything in OpenSea's pack product is on Base**. A single user-blog claim of "Base + USDC" is unverified.

### Cited Findings
- OpenSea's pack content IDs are Solana base58 addresses, for example `DLCLCRmBKdmjGriNGFEs7WWBk7dja9ETM8mkE5jCWtef`. — [OpenSea eospoke25](https://opensea.io/trading-cards/packs/eospoke25)
- A third-party analysis gives the chain as **Solana (via Collector Crypt)**. — [KKDEMIAN](https://kkdemian.com/en/blog/opensea-pack-rips-vs-courtyard-pack-models-en)
- On Collector Crypt itself, packs are paid from a Solana wallet and cards are Solana NFTs. Solana purchases "cannot be refunded or reversed." — [CSDB.gg](https://csdb.gg/pack-opening-sites/collector-crypt/)
- Collector Crypt's API has `/api/evm/generatePack` with `chain_id`, `evm_contract_address` and `evm_token_id` fields. EVM packs "pay out an ERC-721 backed by a Solana card." — [CC API docs](https://docs.collectorcrypt.com/gacha/api)
- The OpenSea "Collector Crypt" collection is priced in SOL: floor 0.0544 SOL, total supply **210,544** items, **21,674** owners, 24h volume **$116,121**, 7d volume **$183,005**, as fetched 2026-12-18. — [OpenSea collection](https://opensea.io/collection/collector-crypt)
- A Publish0x user post claims the pack feature runs "on Base network using USDC". The page returned HTTP 403 to my fetch, and no other source corroborates the claim. — [Publish0x](https://www.publish0x.com/darknet/opensea-launches-tcg-packs-why-web3-could-change-pokemon-col-xzrjgjg)
- The OpenSea blog post names no blockchain for packs. — [OpenSea blog](https://opensea.io/blog/articles/opensea-launches-new-trading-card-experience-including-packs)

### Inferences
- If Base is involved at all, it is most plausibly as a payment source routed through Relay checkout, or as the target of the EVM ERC-721 wrapper path. Neither is confirmed.
- Related lead, not researched: The Defiant lists separate coverage, "Coinbase teases Pokémon card packs backed by physical collectibles." — [The Defiant](https://thedefiant.io/news/nfts-and-web3/opensea-plans-pok-mon-and-sports-card-pack-openings)

### Gaps
- No primary statement from OpenSea or Collector Crypt names the payment chain for OpenSea checkout.
- Which EVM chain(s) Collector Crypt's ERC-721 wrappers live on is unknown.

## 5. Fees on packs and on secondary trades; creator royalties

### Takeaway
OpenSea has not disclosed its cut of pack sales. The economics appear to be embedded in the roughly 5–8% gap between pack price and EV. Secondary trades of card NFTs fall under OpenSea's standard schedule (1% seller fee on secondary, with creator earnings "required" or "optional" per collection), but Solana fees "work differently." I found no royalty percentage for Collector Crypt cards.

### Cited Findings
- OpenSea's fee article (dated Oct 23, 2026) sets out the following:
  - **1%** seller fee on secondary sales.
  - **10%** on primary drop mints.
  - 0.5% on token swaps.
  - Creator earnings are either required, in which case every listing or offer pays the set percentage, or optional, in which case the seller decides.
  - Solana fees "work differently", via a separate article.
  - Fees are "subject to change at any time."

  The article does not mention packs. — [OpenSea Help: fees](https://support.opensea.io/en/articles/8867091-what-fees-do-i-pay-on-opensea)
- The Pack Rips revenue split is undisclosed. One analyst warns against assuming the 10% primary fee applies. — [KKDEMIAN](https://kkdemian.com/en/blog/opensea-pack-rips-vs-courtyard-pack-models-en)
- Collector Crypt's public partner model lets a storefront "adopt" a machine and add a per-pack fee. The fee is capped at the lower of **10% of pack price** and the amount that keeps EV at or above the pool floor, and it comes out of EV. By default, half the fee is earned at completion and half only if the card is bought back. Payouts are in µUSDC and released manually by a CC admin. — [CC API docs](https://docs.collectorcrypt.com/gacha/api)
- Redemption: Collector Crypt "may charge shipping, delivery, and any customs or duties." — [OpenSea blog](https://opensea.io/blog/articles/opensea-launches-new-trading-card-experience-including-packs)

### Inferences
- OpenSea's packs have an EV/price about 7–8 percentage points lower than Collector Crypt's own public Pokémon machines (about 0.93 versus about 1.02–1.10). This suggests that margin funds OpenSea's take and the 100% buyback, but the split is undisclosed.

### Gaps
- OpenSea's pack fee or revenue share was not found.
- The Solana-specific OpenSea fee was not retrieved.
- Whether creator earnings are set, or enforced, on Collector Crypt card collections on OpenSea was not found.

## 6. Traction: sales, buyers, volume, dashboards and press figures

### Takeaway
**No OpenSea-specific pack sales, buyer count or volume figure is public**, and I found no Dune dashboard. Only Collector Crypt-level metrics exist, and these mix storefronts. Collector Crypt's fees fell sharply from October to November 2026, before the OpenSea launch.

### Cited Findings
- DeFiLlama, on Collector Crypt: 30-day "DEX volume" of about **$110.09M**. DeFiLlama counts gacha pack sales across Collector Crypt **and integrated storefronts**, so this is not OpenSea-specific. The figure is from a search summary of the DeFiLlama page. — [DefiLlama Collector Crypt](https://defillama.com/protocol/collector-crypt)
- DeFiLlama tracked about **$116M** in pack purchases across Collector Crypt and storefronts in a 30-day tally as of Dec 1, 2026, gross of buybacks. This is search-summary level and not verified at source. — [DefiLlama](https://defillama.com/protocol/collector-crypt)
- 30-day fees as of 2026-12-06 per DeFiLlama: **Collector Crypt $6.34M** (net of buybacks) and **Courtyard $1.95M** (before buybacks). — [KKDEMIAN](https://kkdemian.com/en/blog/opensea-pack-rips-vs-courtyard-pack-models-en)
- Casino.org (Dec 17, 2026), using DeFiLlama data:
  - Collector Crypt fees fell **64%**, from **$18.84M in October to $6.86M in November 2026**.
  - Courtyard's fees peaked at $6.73M in May and were $1.9M in November.
  - The two combined fell from $21.19M to $8.76M.
  - Bank of America estimates that digital rips generate **$2B annualized revenue**.

  The article does not mention OpenSea. — [Casino.org](https://www.casino.org/news/crypto-rips-fees-slump-as-gambling-giants-muscle-into-card-packs/)
- OpenSea "Collector Crypt" collection (2026-12-18): 210,544 items, 21,674 owners, 24h volume $116,121, 7d volume $183,005. An earlier search snippet showed total volume of $11.3M, with no date. — [OpenSea collection](https://opensea.io/collection/collector-crypt)
- These older or undated Collector Crypt records were not verified and their dates are unclear. Treat them as pre-OpenSea context:
  - "$127M in weekly trading volume" with "$65M in pack openings" — [Crypto Briefing](https://cryptobriefing.com/collector-crypt-record-127m-weekly-volume/)
  - "Record 24.3 Million USD Day" with "123,000-plus packs" — [Bitcoins News](https://bitcoinsnews.com/solana-card-platform-collector-crypt-notches-record-24-3-million-usd-day-as-collectors-rip-open-123000-plus-packs-106067)
  - "Solana Pokémon Packs Rake In $18.3M" — [Coindoo](https://coindoo.com/solana-pokemon-packs-rake-in-18-3m-cards-keep-spinning/)
- For comparison, Courtyard (Polygon) sold **12M packs** from 2026-01-01 to 2026-11-23. — [KKDEMIAN](https://kkdemian.com/en/blog/opensea-pack-rips-vs-courtyard-pack-models-en) citing [Courtyard Unwrapped 2026](https://courtyard.io/blog/post/courtyard-unwrapped-2026)

### Inferences
- OpenSea's pack sales could be estimated onchain by tracking transfers out of Collector Crypt's prize wallet for the `eos*` machine memos. No public dashboard does this yet.

### Gaps
- No OpenSea pack volume, pack count or buyer count was found.
- No Dune dashboard was found.
- No post-launch press figures were found.

## 7. What users and critics say

### Takeaway
Criticism targets the category more than OpenSea specifically. Critics frame digital rips as gambling: New York regulators say rips are "masquerading as harmless entertainment", and gambling operators are entering the space. They also point to a built-in negative EV of about 7–8% on OpenSea's packs, valuations set by the platform itself, and buyback by third-party LPs. I found no substantial OpenSea-specific user reviews.

### Cited Findings
- The **New York State Gaming Commission** said digital rips appear to be an online gambling trend "masquerading as harmless entertainment." — [Casino.org](https://www.casino.org/news/crypto-rips-fees-slump-as-gambling-giants-muscle-into-card-packs/)
- Nick Jarman, CEO of the Certified Trading Card Association, said "consumer protection cannot be optional." He also said the industry must distinguish experiences "that may introduce gambling-like characteristics", and that 2027 will be "a defining year for digital rips." — [Casino.org](https://www.casino.org/news/crypto-rips-fees-slump-as-gambling-giants-muscle-into-card-packs/)
- **Fanatics, PrizePicks, Betr and Underdog** sell or are pushing into digital packs. FanDuel is "looking closely," and its users can open Arena Club packs through its rewards program. BetMGM and DraftKings are reportedly weighing moves in 2027. — [Casino.org](https://www.casino.org/news/crypto-rips-fees-slump-as-gambling-giants-muscle-into-card-packs/)
- A review of Collector Crypt says "Most pulls are worth less than the pack". It notes that EV is measured against the platform's own valuations, "not cash you get back", and that buyback "usually pays less." It says most people would describe a fixed-price random card purchase as gambling, and flags that the buyback is run by third parties. — [CSDB.gg](https://csdb.gg/pack-opening-sites/collector-crypt/)
- One analysis quantifies OpenSea's player-side edge at about **7.3–8.5% (median 8.0%)**. Its example: a $100 pack has $92.20 EV, or about −7.8%. — [KKDEMIAN](https://kkdemian.com/en/blog/opensea-pack-rips-vs-courtyard-pack-models-en)
- Insured value is a reference figure that Collector Crypt assigns at its discretion. Buyback is a payout on an operator-set value, not a guaranteed resale price. This is from a search summary of review sites. — [investalternative.com](https://investalternative.com/reviews/collector-crypt-review); [verifiedrepack.com](https://www.verifiedrepack.com/review/collector-crypt)
- An APA PsycNet survey found spending on physical card packs, loot boxes and virtual card packs all associated with problem gambling, at different strengths. — [APA PsycNet](https://psycnet.apa.org/fulltext/2026-54526-001.html)
- Pre-launch coverage presented pre-purchase odds disclosure as a transparency feature. — [Cryptonomist](https://en.cryptonomist.ch/2026/12/04/opensea-card-pack-openings/)

### Inferences
- OpenSea's 100% buyback blunts the usual "buyback fairness" complaint, since you get the full insured value. It moves the question to whether Collector Crypt's insured valuations are accurate, and to the low EV/price.

### Gaps
- No OpenSea-specific user complaints (Reddit, X) or Trustpilot reviews were found. CSDB notes that Collector Crypt has no Trustpilot profile with reviews.
- I found no regulatory action aimed at OpenSea's packs.
