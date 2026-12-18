# Tokenized physical Pokémon card platforms (vaulted, graded cards as onchain collectibles): status as of 2026-12-18

Method note: web research plus my own onchain checks on 2026-12-18. I called `eth_call` (name, symbol, totalSupply, `getTransferValidator()`, `owner()`, ERC-165 ERC-721) and read the EIP-1967 implementation slot through public RPCs: base-rpc.publicnode.com, polygon-bor-rpc.publicnode.com, ethereum-rpc.publicnode.com, arbitrum-one-rpc.publicnode.com and rpc.mainnet.chain.robinhood.com. I also pulled DefiLlama data from `https://api.llama.fi/summary/fees/<slug>`. Rows marked "RPC-verified" come from those calls. Blockscout APIs and several review sites blocked automated fetches (403 or 429), so a few claims come only from search-result summaries. Those are labelled.

## Q1. Which platforms exist, and which chains and contracts do they use? Is any of it on Base? Are the contracts ERC721-C or otherwise transfer-restricted?

### Takeaway
Three platforms account for nearly all onchain Pokémon card volume: Courtyard (Polygon), Collector Crypt (Solana, plus an ERC-721 on six EVM chains including Base) and Phygitals (Solana). Beezie was on Base with an ERC721-C contract but shut Base down on 2026-10-27 and consolidated on Solana. As of December 2026, the only live Base contract for tokenized Pokémon slabs is Collector Crypt's `0x1FFd5353aE2F29758B811fa9F9146c1F59E6e9e7`. It powers Coinbase Collect (launched 2026-12-16) and very likely OpenSea's pack ripping (beta launched 2026-12-04). It is not ERC721-C.

### Cited Findings

**Courtyard (courtyard.io)**
- Courtyard moved from Ethereum mainnet to Polygon. The migration was planned for 2023-08-03, "to continue scaling Courtyard.io" — [Courtyard docs: Polygon Migration](https://docs.courtyard.io/courtyard/resources/polygon-migration.md)
- DefiLlama lists Courtyard on Polygon only, with no Base deployment — [DefiLlama API](https://api.llama.fi/summary/fees/courtyard?dataType=dailyFees)
- Courtyard's "Useful Links" docs page is stale. It still calls Ethereum current and Polygon "deprecated starting October 30th, 2022". It lists the Ethereum Courtyard Registry (ERC-721) at `0xd4ac3CE8e1E14CD60666D49AC34Ff2d2937cF6FA`, Checkout/minter at `0xaD510490474d835606DB31602AE987a115f298b2`, Sneaks Registry at `0x3eA68344480890d582Ce7Fd7cBf3e7fD7Fc23C20` and a legacy Polygon contract at `0x581425C638882bd8169dAe6F2995878927C9fE70`. The 2023 migration page above contradicts it — [Courtyard docs: Useful Links](https://docs.courtyard.io/courtyard/resources/useful-links)
- An NFT aggregator lists the current Polygon collection at `0x251be3a17af4892035c37ebf5890f4a4d889dcad`, created 2023-07-24, which fits the 2023 migration — [egamers.io](https://egamers.io/nft-collections/courtyard-nft/)
- **RPC-verified (Polygon, 2026-12-18)** for `0x251be3a17af4892035c37ebf5890f4a4d889dcad`:
  - name "Courtyard", symbol "COURTYARD", supports ERC-721.
  - EIP-1967 proxy; implementation `0xc3a7066bb38689be976321914a303ceefcccfb22`; `owner()` = `0x0725d2b69e107a7404c98c98aab7ec9dbf7af3c4`.
  - `totalSupply()` = 490,171 (0x77abb).
  - `getTransferValidator()` reverts, so there is no Limit Break ERC721-C validator getter.
  - Source: own RPC call to polygon-bor-rpc.publicnode.com.
- **RPC-verified (Ethereum)** for `0xd4ac3CE8…F6FA`: name "Courtyard", same owner `0x0725d2b6…f3c4`, `totalSupply()` = 1,524, so a residual legacy supply remains. No `getTransferValidator()` — own RPC call.
- A third-party technical write-up says all Courtyard NFTs live in one access-controlled CourtyardRegistry, only minter-role addresses can mint, and token IDs are non-sequential (older post) — [0xkowloon Substack](https://0xkowloon.substack.com/p/dissecting-courtyard-nft?open=false)
- A burn can't be done by calling the contract or sending to the null address. Redemption must go through the website — [Courtyard docs: Redemption & Shipping](https://docs.courtyard.io/courtyard/logistics-and-legal/asset-redemption-and-shipping.md)

**Collector Crypt (collectorcrypt.com)**
- Solana collections:
  - `CCryptWBYktukHDQ2vHGtVcmtjXxYzvw8XNVY64YN2Yf`: symbol COLLECTOR, pNFTs and standard NFTs.
  - `CCryptUfeFSZ3Fgc9FLeKrhLVAP67FSqi1GuVoj9CRac`: MPL Core assets and cNFTs.
  - Source: [Collector Crypt docs: Official Addresses](https://docs.collectorcrypt.com/official-addresses)
- Solana programs, from the same page:
  - Marketplace `CcmRKTuZCGJBWQwMHvDYApBRvSZNHqGJXkznqpDTSQUr`
  - Swap `CCSwaptcDXtfjyRMYBqavqBwiW162yXFAJrXN53UuENC`
  - Metadata registry `CCmEta6YVdnaXJTwAhREyBELuqKVHxhGXD5fuqfXPSKM`
  - Buyback `CcBuyM7sDhedBGLZxivBvgZVdqzrQAG66KYHgnTTEpLF`
  - VRF `ccvrfu3fSpbnPLiUqdWAt85Zn9nq96ekwGTbHqGtdgQ`
  - Delegate `CCgATEbadTFJZGdwkHDmMWXWExvEhfXud4xJzvGETq5F`
- EVM NFT contract "CollectorCrypt" / COLLECTOR:
  - `0x1FFd5353aE2F29758B811fa9F9146c1F59E6e9e7` on Ethereum (1), **Base (8453)**, ApeChain (33139) and Monad (143).
  - `0x455f3238Af0A4eC866Af8A93a16f923d8DcCB4d2` on Arbitrum One.
  - `0xb47a306bD89E8b6fA2b14f553E534AdcD7Cc337F` on Robinhood Chain (4663).
  - The docs warn that any "Collector Crypt" NFT at another address is untrusted.
  - Sources: [Supported Chains & Contracts](https://docs.collectorcrypt.com/cross-chain/supported-chains); [Official Addresses](https://docs.collectorcrypt.com/official-addresses)
- The EVM contract is upgradeable (UUPS proxy) with a mandatory 2-day onchain delay on admin changes. Cards bridge by burn-and-mint. Bridging from EVM to Solana is "Planned" because the Solana receiving program is devnet-only. Arbitrum and Robinhood have no bridge lane. EVM cards trade on OpenSea for now; in-app EVM trading is "in development" — [Collector Crypt docs: Cross-Chain Overview](https://docs.collectorcrypt.com/cross-chain)
- **RPC-verified (2026-12-18)** for the EVM contracts:
  - name "CollectorCrypt", symbol COLLECTOR, ERC-721 on every chain checked.
  - Same `owner()` everywhere: `0x31ab271efc5eafbbb19c0352b137e499b8542313`.
  - `getTransferValidator()` reverts on all of them (not ERC721-C).
  - `totalSupply()`: **Base 9,370**, Robinhood 1,320, Ethereum 0, Arbitrum 0.
  - Implementation: `0xdc2e8bd222e23933c08ecdf64237b10732c56302` on Base, Arbitrum and Robinhood; `0x0fae0300033a6c841336516d93424c77b4cc1e37` on Ethereum.
  - Source: own RPC calls.
- **RPC-verified Base activity**: in roughly 43,200 blocks (about 24h) up to Base block 72,043,475, the Base contract logged **573 mints** (Transfer from 0x0) and **563 burns** (Transfer to 0x0). Source: own `eth_getLogs` scan.
- DefiLlama lists Collector Crypt on Solana, Base, Robinhood Chain and Arbitrum — [DefiLlama API](https://api.llama.fi/summary/fees/collector-crypt?dataType=dailyRevenue)

**Phygitals (phygitals.com)**
- Phygitals runs on Solana, and its cards are Solana NFTs — [Jupiter docs: Gacha Providers](https://docs.jup.ag/user-docs/trade/gacha/providers); DefiLlama chains: Solana only — [DefiLlama API](https://api.llama.fi/summary/fees/phygitals?dataType=dailyFees)
- The company is Phygitals, Inc., a Delaware corporation. Its own docs don't name a chain, NFT standard or collection address — [Phygitals docs](https://docs.phygitals.com/)

**Beezie (beezie.com)**
- Chain history: started on Flow, moved to Base, expanded to Solana on 2026-05-12, then announced on 2026-10-16 that it would wind down Base. Base Claws paused on Oct 18/19, the migration tool opened on Oct 20, and on **Oct 27** Base trading ended and the remaining collectibles auto-migrated to Solana — [Solana Compass](https://solanacompass.com/news/beezie-winds-down-base-and-consolidates-its-claws-and-collectibles-marketplace-on-solana); [Beezie docs: Migrating from Base to Solana](https://docs.beezie.com/user-guides/migrating-from-base-to-solana.md)
- Beezie's official links list two OpenSea collections: "Beezie - Base" (opensea.io/collection/beezie-base) and "Beezie - Flow" (opensea.io/collection/beezie-collectibles) — [Beezie docs: Official Links](https://docs.beezie.com/additional-information/official-links.md)
- The OpenSea beezie-base page embeds `"address":"0xbb5ec6fd4b61723bd45c399840f1d868840ca16f"` in its page data — [OpenSea collection page](https://opensea.io/collection/beezie-base). A DEX indexer also labels that address "CCLT (Beezie Collectibles)" on Base — [Bitquery DEXrabbit](https://dexrabbit.bitquery.io/base/token/0xbb5ec6fd4b61723bd45c399840f1d868840ca16f)
- **RPC-verified (Base, 2026-12-18)** for `0xbb5ec6fd…ca16f`:
  - name "Beezie Collectibles", symbol "CCLT", ERC-721.
  - EIP-1967 proxy; implementation `0x386fa12d090355c4bc1b97c6de3d80726c260393`.
  - **`getTransferValidator()` returns `0x721C002B0059009a671D00aD1700c9748146cd1B`.** Contract code exists at that address (24,240 bytes).
  - `totalSupply()` = 0.
  - Source: own RPC call.
- Beezie's Solana marketplace enforces its 6% fee through the Metaplex Core royalties plugin — [DefiLlama Beezie methodology](https://api.llama.fi/summary/fees/beezie?dataType=dailyRevenue)

**Arena Club and Alt**
- Arena Club: I found no confirmed onchain or tokenized product. One review says it logs cards on the Flow blockchain. Arena Club's own press release mentions "blockchain transparency" without naming a chain. Its core product is graded slabs in an insured physical vault plus digital packs — [PR Newswire, Arena Club](https://www.prnewswire.com/news-releases/derek-jeter-giannis-antetokounmpo-and-joe-burrow-join-the-chase-in-arena-clubs-new-national-campaign-302845022.html); summary of [Rotowire review](https://www.rotowire.com/sports-cards/arena-club) and [BriefGlance](https://briefglance.com/articles/arena-clubs-all-star-gambit-betting-on-tech-to-win-the-collectibles-war) (search-result summaries)
- Alt (alt.xyz): a custody and trading platform for graded cards. Ownership moves on Alt's **internal ledger**, and cards are stored at the Atelier vault in Delaware (RootData, updated 2026-10-30) — [RootData](https://www.rootdata.com/projects/detail/Alt?k=NDU1Mw%3D%3D). An older product, "Alt Mint", let users mint NFTs from vaulted cards and list them on OpenSea; its current status is unknown — [Cult of Money review](https://www.cultofmoney.com/alt-review/). Alt Vault is also one of Phygitals' vault partners — [Jupiter docs](https://docs.jup.ag/user-docs/trade/gacha/providers)

**Coinbase and Base initiatives**
- **Coinbase Collect** launched on 2026-12-16 with Collector Crypt as partner:
  - Packs are paid in USDC, iOS only, for eligible US customers excluding New York.
  - Pull probabilities and estimated values are shown upfront.
  - Pulls can stay in an insured vault, ship, or be sold back within 72 hours.
  - Sources: [Bitcoin.com News](https://news.bitcoin.com/defi/coinbase-enters-2-3b-onchain-trading-card-market-pokemon-packs/); [Collector Crypt on X](https://x.com/Collector_Crypt/status/2133623386949742771) ("Coinbase Collect is here, powered by Collector Crypt", free $25 pack promo)
- The Defiant headlined it "Coinbase Launches Pokémon Card Packs on Base" — [The Defiant](https://thedefiant.io/news/nfts-and-web3/coinbase-launches-pok-mon-card-packs-on-base). Covers.com quotes Coinbase saying packs are "verifiably randomized with proof published onchain". It also lists the teaser tiers from Coinbase's 2026-09-28 post: 01 blue, 02 silver, 03 bronze, 04 gold, 05 black — [Covers.com](https://www.covers.com/industry/coinbase-begins-rolling-out-pokemon-card-ripping-dec-17-2026)
- Coinbase's own blog post returned 403 to automated fetch — [Coinbase blog](https://www.coinbase.com/blog/your-next-favorite-rip-is-on-coinbase)
- Coinbase Wallet integrated with Courtyard in May 2024 (older; from a search summary) — [Crypto Briefing](https://cryptobriefing.com/coinbase-pokemon-card-packs-physical-collectibles/)
- Coinbase listed Collector Crypt's token under ticker CARD on 2026-11-06 — [TradingView/CoinMarketCal](https://www.tradingview.com/news/coinmarketcal:94c3a9bda094b:0-collector-crypt-coinbase-lists-token-under-card-ticker-06-nov-2026/)

**OpenSea**
- On 2026-12-04, OpenSea launched onchain pack ripping (beta on iOS, Android and web) with Collector Crypt:
  - Packs cost $25 to $1,000 and cover Pokémon, One Piece, basketball, football, baseball and soccer.
  - Pull rates and top cards are shown before purchase.
  - Pulls can be kept, listed on OpenSea's physical-collectibles marketplace, or sold back through Collector Crypt.
  - Courtyard, Phygitals, Dyli, Beezie and Mudwater are named as listing providers on the wider marketplace.
  - Source: [FF News](https://ffnews.com/news/opensea-launches-trading-card-pack-ripping-2b2d0691)
- The opensea.io page HTML (fetched 2026-12-18) carries these feature toggles: `pack_ripping_enabled`, `pack_ripping_collector_crypt`, `pack_ripping_cc_buyback`, `pack_ripping_cc_buyback_item_sell_back`, `pack_ripping_gas_sponsorship`, `pack_ripping_redemption`, `pack_ripping_relay_checkout`, `pack_ripping_recommended_embedded_wallet`, `pack_ripping_embedded_wallet_nonce_pinning`, `pack_ripping_public_pulls` and `pack_ripping_share_on_x` — [opensea.io page source](https://opensea.io/collection/beezie-base)

**Other entrants found**
- Deadstock (ATH Labs, Abu Dhabi) is running a closed beta on **Arbitrum**:
  - Focus is PSA 10 cards matched 1:1 with tokens.
  - It has an exclusive tokenization agreement with Japan Trading Card Center (JTCC).
  - Bullish Capital (venture arm of CoinDesk's parent) has invested.
  - Source: [CoinDesk, 2026-08-11](https://www.coindesk.com/business/2026/08/11/pokemon-cards-are-becoming-multibillion-dollar-market-crypto-wants-to-fix-how-they-trade)
- MemeStrategy (Asia) launched a tokenized Pokémon card fund for professional investors (PSA 10 "Pikachu with Grey Felt Hat") — [CoinDesk](https://www.coindesk.com/business/2026/08/11/pokemon-cards-are-becoming-multibillion-dollar-market-crypto-wants-to-fix-how-they-trade)
- Distribution storefronts for Collector Crypt and Phygitals packs:
  - Trust Wallet Pokémon Gacha, from 2026-11-25. Its page says packs, buybacks and redemptions are "provided by Collector Crypt Corp." — [Trust Wallet](https://trustwallet.com/pokemon-card-packs); [egamers](https://egamers.io/trust-wallet-launches-pokemon-gacha-experience-bringing-trading-card-games-onchain/)
  - Jupiter Gacha, with both Collector Crypt and Phygitals packs — [Jupiter docs](https://docs.jup.ag/user-docs/trade/gacha/providers)
  - Rarible Gacha Station on Solana, from 2026-06-22, on Collector Crypt infrastructure (search summary) — [Solana Compass](https://solanacompass.com/news/rarible-gacha-station-goes-live-on-solana-powered-by-collector-crypt)

**Official or licensed Pokémon onchain launch**
- None found. The Pokémon Company said it "has not developed or approved" NFT projects, a statement made around the 2024 TCG Pocket launch, and it took down an unofficial Pokémon NFT project in 2022 — [VGC](https://www.videogameschronicle.com/news/pokemon-trading-card-game-pocket-wont-feature-nfts/); [GamesRadar](https://gamesradar.com/crypto-bros-lie-about-pokemon-nfts-get-smacked-down-by-the-real-pokemon-company)
- I found no 2026 TPC statement about Courtyard, Collector Crypt or Coinbase Collect (search found none).

### Inferences
- Beezie's Base contract was ERC721-C. `0x721C002B0059009a671D00aD1700c9748146cd1B` is, to my knowledge, Limit Break's Creator Token Transfer Validator (v3) address; that identification is mine and I did not confirm it against Limit Break docs in this session. Its `totalSupply()` of 0 fits a burn-on-migrate move to Solana.
- Collector Crypt (Base), Courtyard (Polygon) and the Ethereum registry show no standard ERC721-C validator getter, so marketplace allowlisting via Limit Break is unlikely on them. Other hooks such as an OpenSea operator filter, pausable transfers or freeze roles were **not** checked.
- About 573 mints a day on Base, Collector Crypt's Base supply of 9,370, and DefiLlama's Base revenue jumping in December (Q5) all point the same way. Base is now the settlement chain for Coinbase Collect, and probably for OpenSea's Collector Crypt pack ripping, since the EVM gacha API defaults to Base Sepolia (84532) and OpenSea's flags mention gas sponsorship and relay checkout.
- Burns nearly equal mints on Base. That suggests most EVM pulls are sold back within the 72h window, with the NFT burned and the card returned to the machine pool, rather than held. This is an inference from counts, not decoded transactions.

### Gaps
- Phygitals' Solana collection or verified-creator address and program IDs were not found in its docs or search results.
- Beezie's Solana collection address and its Flow contract were not found in Beezie's docs.
- Courtyard's docs don't publish the Polygon registry address. I matched it via an aggregator plus onchain name/symbol/owner, not via an official Courtyard page.
- Whether OpenSea pack ripping settles on Base, Solana or both is not stated in any source found.
- Arena Club's onchain status is unconfirmed.
- Base Blockscout and basescan pages could not be fetched (blocked), so holder counts and contract-verification status are missing.

## Q2. How does a card become an NFT ("minting" = vaulting)? Can individuals send in their own graded cards?

### Takeaway
On paper, Collector Crypt, Phygitals and Beezie accept user-submitted graded cards. Courtyard's self-serve "Vault Your Cards" is currently paused (US-only when it ran). Vault custody is consolidating. Collector Crypt's own Omni Vault in Montana now also holds Beezie's inventory. Courtyard moved from Brink's to its own dedicated vault, and Phygitals relies on PSA, Fanatics and Alt vaults.

### Cited Findings
- **Courtyard**:
  - The Vault Your Cards page says it is "currently paused".
  - When open, it accepted only "graded cards and comics shipped from within the US".
  - Storage and insurance are free; the user pays inbound shipping (USPS label or a "ship direct" option from other marketplaces).
  - Turnaround is 1–2 weeks (authentication, 3D render, mint).
  - Source: [Courtyard docs: Vault Your Cards](https://docs.courtyard.io/courtyard/about-courtyard.io/vault-your-cards.md)
- A third-party 2026 guide says Courtyard has not accepted new cards since April 2026 (search summary; the page returned 403) — [AltStreet](https://altstreet.investments/guides/alt-vs-courtyard)
- Courtyard vault:
  - Collectibles are "stored in a secured vault and insured at market value". Courtyard reimburses the insured value on loss or damage — [Courtyard docs: Storage & Insurance](https://docs.courtyard.io/courtyard/logistics-and-legal/asset-storage-and-insurance.md)
  - Courtyard launched its "own dedicated vault" and paused redemptions for up to two weeks from March 6. The year isn't stated; "week of March 17" suggests 2025 — [Courtyard docs: Vault Transition](https://docs.courtyard.io/courtyard/resources/courtyard-vault-transition.md)
  - The redemption page still says redemptions "cannot go to alternate Brink's locations", which implies Brink's was the historical custodian — [Courtyard docs: Redemption](https://docs.courtyard.io/courtyard/logistics-and-legal/asset-redemption-and-shipping.md)
  - Courtyard has a "Courtyard.io x CGC" docs page (CGC grading tie-in; content not fetched) — [Courtyard docs index](https://docs.courtyard.io/courtyard/llms.txt)
- **Collector Crypt**:
  - Users start a deposit on site and ship cards. The team inspects and vaults them, then the user receives an NFT.
  - "Your cards must be graded — we do not accept sealed submissions." No deposit fee.
  - Source: [Collector Crypt docs: Depositing](https://docs.collectorcrypt.com/vault/deposit)
- Collector Crypt vaulting partners include "PSA Vault, OmniVault, and others" — [Jupiter docs](https://docs.jup.ag/user-docs/trade/gacha/providers)
- Omni Vault is Collector Crypt's facility in Montana, US — [Beezie docs: Vault Transition](https://docs.beezie.com/user-guides/vault-transition-and-redemption-update.md)
- On EVM, a card can be held on any supported chain. The metadata (name, images, traits) travels with burn-and-mint bridging — [Collector Crypt docs: Cross-Chain](https://docs.collectorcrypt.com/cross-chain)
- **Phygitals**:
  - "Users can submit their own physical cards to the Phygitals vault to digitize and trade them." Cards are held in "professionally managed, insured vault facilities" — [Phygitals docs](https://docs.phygitals.com/)
  - Its US vault partners are PSA Vault, Fanatics Vault and Alt Vault, and cards in custody are insured against loss, theft and damage — [Jupiter docs](https://docs.jup.ag/user-docs/trade/gacha/providers)
  - A Blockworks piece reportedly says Phygitals relies partly on "dropshipping" procurement when users claim cards. This conflicts with the 1:1 vault claim and comes from a search summary — [Blockworks](https://blockworks.co/news/gachapon-on-blockchain)
- **Beezie**:
  - Tokenizing requires a completed submission form, and ungraded trading cards are returned at the sender's cost.
  - Tokenization takes 7–14 business days after the item enters the vault, and Beezie is liable only once the item arrives — [Beezie docs: Tokenizing](https://docs.beezie.com/our-offerings/tokenizing-your-collectibles.md)
  - Vault moved from **Brink's → Omni Vault** (Collector Crypt, Montana) as part of a "collaboration with Collector Crypt" — [Beezie docs: Vault Transition](https://docs.beezie.com/user-guides/vault-transition-and-redemption-update.md)
- **Alt**: cards are photographed, checked against their grade and stored at the Atelier vault in Delaware — [RootData](https://www.rootdata.com/projects/detail/Alt?k=NDU1Mw%3D%3D). Vaulted cards are insured to their "Alt Value" — [alt.xyz/borrow](https://www.alt.xyz/borrow)
- **Deadstock**: focuses on high-value graded cards (mainly PSA 10) held in a vault and matched 1:1 with tokens. The physical card moves only on redemption — [CoinDesk](https://www.coindesk.com/business/2026/08/11/pokemon-cards-are-becoming-multibillion-dollar-market-crypto-wants-to-fix-how-they-trade)

### Inferences
- House of Chimera notes that "many platforms rely on the same grading and storage providers" ([CoinDesk](https://www.coindesk.com/business/2026/08/11/pokemon-cards-are-becoming-multibillion-dollar-market-crypto-wants-to-fix-how-they-trade)). Given that, and Omni Vault now holding Beezie's inventory, Collector Crypt is becoming a B2B vault, issuance and gacha backend, not only a consumer app.
- Today the realistic route for an individual to tokenize their own Pokémon slab is Collector Crypt deposit (free, graded only) or Phygitals. Courtyard's intake is paused.

### Gaps
- None of the platform docs fetched name the accepted grading companies (PSA, CGC, BGS, SGC), minimum values or KYC for deposits. Collector Crypt and Beezie deposit turnaround is only partly given (Beezie 7–14 business days).
- I found no third-party vault audit or proof-of-reserve publication for any platform.

## Q3. How do buying, packs, buybacks and secondary markets work?

### Takeaway
Every major platform is gacha-first: buy a digital pack priced in USD/USDC, reveal a vaulted graded card, then hold, list, redeem, or take an instant buyback at about 85–93% of the platform's own valuation. Collector Crypt's randomness is an ECVRF committed on Solana. Phygitals uses commit-reveal. Courtyard's randomness source was not documented in any page I could fetch. Secondary trading happens on in-house markets plus OpenSea (EVM) or Magic Eden (Solana).

### Cited Findings
- **Collector Crypt** packs, as listed on Jupiter: Pokémon tiers "Silver to Immortal" (all graded slabs), plus One Piece and others. Odds are shown per pack and fixed. Buyback is available **within 3 days at 85%–93% of insured value**, set per pack. "Turbo" is mandatory when a machine runs low on commons — [Jupiter docs](https://docs.jup.ag/user-docs/trade/gacha/providers)
- **Collector Crypt EVM gacha** (same machines, odds and buyback as Solana):
  - Example pack `pokemon_50` costs $50 in USDC.
  - Prize tiers run 1 epic, 2 rare, 3 uncommon, 4 common.
  - Randomness is ECVRF-EDWARDS25519-SHA512-TAI, with outputs committed via the cc-vrf Solana program in 5-minute batches. The seed is `sha256(memo + payTxHash)`.
  - Buyback pays "typically 85%" of insured value with a 72h window. Quotes are valid for 10 minutes, and settlement is atomic via `sellBack`. "EVM payments are final."
  - One-signature buys work via EIP-3009.
  - After the window, Collector Crypt may bid via OpenSea Seaport in USDC (USDG on Robinhood Chain).
  - Partner fees settle in Solana USDC.
  - Source: [Collector Crypt docs: EVM API](https://docs.collectorcrypt.com/gacha/evm-api)
  - The same page lists **Base Sepolia testnet** example contracts: payment/vault `0x751E5E9590e4b11b01399ceBd84083F22449f815`, card `0x34684f2392259D87339f0F7c1601D46A4d47B142`, mint guard `0xd503576f63c2deD4Bf110a9e3ac9ca07187a6C19`. These are testnet only, and the docs say "Don't hardcode them".
- Collector Crypt pack prices are reported at $25 up to $5,000 on Jupiter ([Coindoo](https://coindoo.com/solana-pokemon-packs-rake-in-18-3m-cards-keep-spinning/)) and $25 to $1,000 as of September 2026 ([Investalternative](https://investalternative.com/reviews/collector-crypt-review)). OpenSea's packs run $25 to $1,000 ([FF News](https://ffnews.com/news/opensea-launches-trading-card-pack-ripping-2b2d0691)).
- Cards sold back go into the pull pool of the pack machine they came from — [Coindoo](https://coindoo.com/solana-pokemon-packs-rake-in-18-3m-cards-keep-spinning/)
- **Coinbase Collect**: pull rates, value ranges and buyback terms are shown before opening. After a reveal: Ship, Vault ("online locker"), or Sell at fair market value — [Covers.com](https://www.covers.com/industry/coinbase-begins-rolling-out-pokemon-card-ripping-dec-17-2026). Buyback is 72h for eligible cards — [Bitcoin.com](https://news.bitcoin.com/defi/coinbase-enters-2-3b-onchain-trading-card-market-pokemon-packs/)
- **Phygitals**:
  - Randomness is commit-reveal, "a provably fair cryptographic algorithm".
  - Payments by card, or USDC/USDT wallet balance; buybacks are paid in USDC.
  - Buyback is "a percentage of fair market value".
  - Source: [Phygitals docs](https://docs.phygitals.com/)
  - On Jupiter: Pokémon Trainer pack $10, which mixes slabs with ungraded NM/LP cards. Buyback within **7 days**, and currently **100%** of card value on every Phygitals pack listed there — [Jupiter docs](https://docs.jup.ag/user-docs/trade/gacha/providers)
  - Third-party reviews cite an 85–90% buyback and "public VRF". This conflicts with Phygitals' own commit-reveal description — [Esports Insider](https://esportsinsider.com/card-rips/phygitals-review); [Alchemy dapp listing](https://www.alchemy.com/dapps/phygitals)
- **Courtyard** (all third-party reviews; Courtyard's own pages fetched don't state these):
  - Buyback is 90% of FMV with a 7-day window, valued with CardLadder data.
  - Watch packs pay 95%.
  - Packs start at $15.
  - Seller fee is 0% since 2025-06-03.
  - Ripstation instead reports a 6% fee that makes the net about 84.6%.
  - Sources (search summaries): [Rotowire](https://www.rotowire.com/sports-cards/courtyard); [Ripstation](https://ripstation.io/blog/best-pack-ripping-sites-2026-comparison); [Ripster](https://www.ripster.gg/blog/courtyard-io-review); [Gamereactor](https://www.gamereactor.eu/card-rips/courtyard-promo-code/)
  - Courtyard's docs describe bids on unlisted items, accepting offers without listing, and payment by credit card or crypto — [Courtyard docs: What is Courtyard](https://docs.courtyard.io/courtyard/about-courtyard.io/what-is-courtyard.md)
- **Beezie Claw**:
  - Odds are available via a "View Odds" button, with unlimited plays.
  - "Swap" buyback returns a revealed item to Claw inventory at the displayed value **minus a 6% fee**, credited in about 30 seconds — [Beezie docs: Claw FAQ](https://docs.beezie.com/our-offerings/the-claw/the-claw-faq.md)
  - Company figures from May 2026: about 90% buyback rate, more than 540,000 claw pulls and more than 530,000 instant buybacks — [Solana Compass](https://solanacompass.com/news/beezie-winds-down-base-and-consolidates-its-claws-and-collectibles-marketplace-on-solana)
- **Secondary markets**:
  - Collector Crypt runs its own Solana marketplace (2% fee per Jupiter docs), plus Magic Eden ([Magic Eden help](https://help.magiceden.io/en/articles/8498560-magic-eden-x-collector-crypt)) and OpenSea for EVM cards ([Cross-Chain docs](https://docs.collectorcrypt.com/cross-chain)).
  - Courtyard runs its own marketplace and its NFTs also list on OpenSea. Beezie's Base and Flow collections were on OpenSea ([Beezie Official Links](https://docs.beezie.com/additional-information/official-links.md)).
- **Industry pattern**: "much of the tokenized-card volume comes from gamified pack openings and instant buybacks, not collectors trading individual cards" (House of Chimera) — [CoinDesk](https://www.coindesk.com/business/2026/08/11/pokemon-cards-are-becoming-multibillion-dollar-market-crypto-wants-to-fix-how-they-trade). About **93.9%** of October 2026 gross pack-opening volume across the sector was returned through buybacks (Gate Research) — [Bitcoin.com](https://news.bitcoin.com/defi/coinbase-enters-2-3b-onchain-trading-card-market-pokemon-packs/)

### Inferences
- Buyback percentages are set against each platform's own "insured value" or FMV model (Courtyard's model is undisclosed per Ripster). The headline percentage therefore isn't directly comparable across platforms.
- None of the platforms uses Chainlink VRF as far as I found. Collector Crypt runs its own ECVRF plus a Solana commitment, and Phygitals uses commit-reveal.

### Gaps
- Courtyard's official pack prices, odds pages and randomness method were not retrieved (Courtyard's help-center "technology" article returned 404).
- Exact Coinbase Collect pack prices and the buyback percentage are not public in the sources found.

## Q4. How does redemption work (burn to receive the physical card): fees, KYC, geography?

### Takeaway
Every platform burns the token on physical redemption. Collector Crypt publishes the clearest fee schedule ($5.99 US first card). Courtyard requires KYC and charges shipping and taxes. Beezie redemptions are paused from 2026-12-08 during its vault move.

### Cited Findings
- **Collector Crypt**: "There is no withdrawal fee, only shipping." The NFT is burned and the card ships.
  - First card / each additional card: US $5.99 / $3.00; Canada $20.99 / $3.00; Europe $29.99 / $3.00; AU/NZ and rest of world $34.99 / $3.00.
  - Signature: $3 for US packages worth $500 or more. Insurance: 0.5% of declared value above $5,000.
  - Import duties can be prepaid. Example: one $10,000 card to the US costs $58.99.
  - Source: [Collector Crypt docs: Withdrawing](https://docs.collectorcrypt.com/vault/withdraw)
  - Redemption works on all six EVM networks and burns the NFT — [Cross-Chain docs](https://docs.collectorcrypt.com/cross-chain)
- **Courtyard**:
  - Redeem button, then **KYC required**. The user pays shipping and taxes.
  - US sales tax is based on the last sale value; outside the US, customs and import tax apply.
  - A temporary "$2 fee per card" applies during high demand.
  - About 10 business days in the US. Ships to "most countries worldwide" with some exceptions.
  - Burn must go through the website. Redemptions can't go to alternate Brink's locations.
  - Source: [Courtyard docs: Redemption & Shipping](https://docs.courtyard.io/courtyard/logistics-and-legal/asset-redemption-and-shipping.md)
- **Beezie**: new physical redemption requests are "temporarily paused beginning December 8, 2026, at 5 PM EST". The resume date is TBA, and earlier requests are processed as usual — [Beezie docs: Vault Transition](https://docs.beezie.com/user-guides/vault-transition-and-redemption-update.md). Base redemptions had already paused on Oct 20 for the Solana migration — [Solana Compass](https://solanacompass.com/news/beezie-winds-down-base-and-consolidates-its-claws-and-collectibles-marketplace-on-solana)
- **Phygitals**: users can claim and ship the physical card at any time, and redemption "retires" the digital card. Fees are not stated in its docs — [Phygitals docs](https://docs.phygitals.com/)
- **Coinbase Collect**: a "Ship" option sends the card to the user's address. US iOS only, excluding NY — [Covers.com](https://www.covers.com/industry/coinbase-begins-rolling-out-pokemon-card-ripping-dec-17-2026); [Bitcoin.com](https://news.bitcoin.com/defi/coinbase-enters-2-3b-onchain-trading-card-market-pokemon-packs/)

### Inferences
- A redemption pause is a recurring operational risk (Courtyard during its vault move, and Beezie twice in late 2026). Tokens trade freely while the physical card can't be retrieved.

### Gaps
- Collector Crypt's KYC rules and excluded countries for withdrawals were not found.
- Phygitals' redemption fees were not found.

## Q5. Fees, traction, funding and public dashboards

### Takeaway
By net revenue (pack sales minus buybacks, per DefiLlama), Collector Crypt is now the clear leader. Its revenue fell from about $18.8M in October 2026 to about $7.3M in November, and December so far shows a Base-driven uptick (Coinbase Collect, OpenSea). Courtyard's net fees have shrunk steadily from about $6.7M in May 2026 to about $1.9M in November. Phygitals has run at about zero or negative net revenue since August 2026. Beezie's monthly fees fell from about $2.0M in June to about $0.27M in November.

### Cited Findings

**DefiLlama "fees" (pulled 2026-12-18; December = Dec 1–18 partial)**

| Platform | Chains (DefiLlama) | All-time | Last 1y | Last 30d | May-26 | Jun-26 | Jul-26 | Aug-26 | Sep-26 | Oct-26 | Nov-26 | Dec-26 (partial) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Collector Crypt | Solana, Base, Robinhood, Arbitrum | $133.1M | $111.5M | $7.79M | $9.42M | $16.12M | $11.47M | $10.75M | $12.53M | $18.84M | $7.29M | $4.97M |
| Courtyard | Polygon | $68.4M | $45.5M | $1.67M | $6.73M | $4.36M | $2.50M | $2.96M | $2.17M | $2.35M | $1.90M | $0.92M |
| Phygitals | Solana | $15.5M | $7.24M | -$0.05M | $2.93M | $1.52M | $0.78M | -$0.08M | $0.20M | $0.003M | -$0.09M | -$0.02M |
| Beezie | Base, Flow, Solana | $13.9M | $13.9M | $0.24M | $1.81M | $1.99M | $1.11M | $0.70M | $0.75M | $0.48M | $0.27M | $0.13M |

Sources: [Collector Crypt](https://api.llama.fi/summary/fees/collector-crypt?dataType=dailyFees); [Courtyard](https://api.llama.fi/summary/fees/courtyard?dataType=dailyFees); [Phygitals](https://api.llama.fi/summary/fees/phygitals?dataType=dailyFees); [Beezie](https://api.llama.fi/summary/fees/beezie?dataType=dailyFees). Methodology for each is quoted below.

- **Collector Crypt revenue by chain** (DefiLlama dailyRevenue breakdown):
  - Oct-26: Solana $18.01M, Base $0.04M, Robinhood $0.78M.
  - Nov-26: Solana $6.59M, Base $0.64M, Robinhood $0.06M.
  - **Dec 1–18: Base $1.82M, Solana $3.13M, Robinhood $0.02M.**
  - Methodology: "Gacha card pack sales (on-chain on Solana, Base, Robinhood Chain and Arbitrum, and fiat/credit-card) and marketplace royalties, net of gacha pack buybacks, plus the LP fees the treasury claims from the CARDS/USDC pool". Volume includes integrated storefronts such as Jupiter Gacha.
  - Source: [DefiLlama API](https://api.llama.fi/summary/fees/collector-crypt?dataType=dailyRevenue)
- **Courtyard methodology**: Fees = "Total fees from nfts (card pack sales) and marketplace transactions". ProtocolRevenue = "Net revenue after accounting for nfts buyback expenses" — [DefiLlama API](https://api.llama.fi/summary/fees/courtyard?dataType=dailyRevenue)
- **Beezie methodology and fees**:
  - "6% on every BidRouter swap-back and marketplace sale, plus (until 2026-07-23) 5% of each claw pull taken by V1/V2 machines at play time. ClawMachineV3 no longer takes a pull-time cut".
  - On Solana, the marketplace's 6% is paid via the Metaplex Core royalties plugin. Beezie keeps 100%.
  - Monthly revenue by chain: Oct-26 Base $130K and Solana $349K; Base $0 from November.
  - Source: [DefiLlama API](https://api.llama.fi/summary/fees/beezie?dataType=dailyRevenue)
- **CoinDesk, 2026-08-11** (DefiLlama-based):
  - Courtyard: about $139M 30-day volume, about $48M annualized fees.
  - Collector Crypt: $77.8M 30-day volume, $148.2M annualized fees.
  - Phygitals: $7.4M 30-day volume, $15.2M annualized fees.
  - Source: [CoinDesk](https://www.coindesk.com/business/2026/08/11/pokemon-cards-are-becoming-multibillion-dollar-market-crypto-wants-to-fix-how-they-trade)
- **Blockworks Analytics** (recent 30-day, cited December 2026): Collector Crypt about $102M gross pack sales and about $7.07M revenue after buybacks; Courtyard $61.6M gross pack sales and $12.3M revenue — [Bitcoin.com](https://news.bitcoin.com/defi/coinbase-enters-2-3b-onchain-trading-card-market-pokemon-packs/)
- **Sector totals (Gate Research)**: $2.32B combined pack-opening and secondary volume on onchain trading-card platforms, January–October 2026; $343M in October alone — [Bitcoin.com](https://news.bitcoin.com/defi/coinbase-enters-2-3b-onchain-trading-card-market-pokemon-packs/). Tokenized Pokémon cards drove $324M of onchain spending in June 2026 (headline only) — [KuCoin News](https://www.kucoin.com/news/flash/tokenized-pok-mon-cards-drive-324m-in-june-2026-on-chain-spending-surpassing-2025-by-over-fivefold)
- **Collector Crypt, other figures**:
  - Pine Analytics: Q3 2026 revenue $433.5M, of which $433.1M from packs. This looks like gross pack sales and conflicts with DefiLlama's net numbers — [Solana Compass](https://solanacompass.com/news/beezie-winds-down-base-and-consolidates-its-claws-and-collectibles-marketplace-on-solana)
  - Token Terminal: record $18.3M October fees — [Coindoo](https://coindoo.com/solana-pokemon-packs-rake-in-18-3m-cards-keep-spinning/)
  - Lifetime volume above $1B by end of May 2026, and about 64% of Solana tokenized-TCG activity (search summary) — [Collector Crypt reviews via search](https://blog.web3wagmi.com/collector-crypt-review)
- **Older (January 2026) cohort data from Alea Research**:
  - Gacha unique wallets: 14,181 (Dune). 36 wallets (<0.3%) each spent over $1M and made up 34.6% of revenue.
  - Total gacha spend: Collector Crypt $250M, Courtyard $370M, Phygitals $65M.
  - Gross revenue net of buybacks: Collector Crypt $26.87M, Courtyard $86.2M, Phygitals $9.47M.
  - Collector Crypt operating margin is about 4%.
  - Source: [Alea Research](https://alearesearch.substack.com/p/collector-crypt-tcg-markets-reloaded)
- **Courtyard**:
  - $30M Series A in July 2025 led by Forerunner Ventures; NEA, Y Combinator and others are also reported; about $37.5M raised in total — [Fortune](https://fortune.com/2025/07/24/exclusive-forerunner-leads-30-million-round-in-collectibles-marketplace-courtyard/); [Courtyard blog](https://courtyard.io/blog/post/courtyard-io-raises-30-million-series-a-to-reimagine-collecting-71e8c1e9ef05); [FinTech Global](https://fintech.global/2025/07/29/collectibles-platform-courtyard-io-lands-30m-series-a/)
  - Peak month: August 2025, about $78.4M in Pokémon NFT secondary volume per Dune (search summary; older) — [CryptoTimes](https://www.cryptotimes.io/2025/09/04/tokenized-pokemon-tcg-volume-goes-parabolic-on-marketplaces/)
  - Market share in a May 2026 newsletter: Courtyard 46%, Collector Crypt 27%, Phygitals 26% (search summary) — [The Crypto Fire](https://www.thecryptofire.com/p/pokemon-tokenized-cards-hit-7-4m-trading-boom)
  - **RPC-verified**: 490,171 tokens currently in supply on the Polygon registry.
- **Beezie**:
  - Above $100M volume on Base and above $142M ARR (company figures, May 2026) — [Solana Compass](https://solanacompass.com/news/beezie-winds-down-base-and-consolidates-its-claws-and-collectibles-marketplace-on-solana)
  - $4M round in July 2026 led by Psalion VC Fund III; the company is 150TRE, Inc. (search summary of CardWire; that page returned 429) — [CardWire](https://cardwire.com/article/beezie-review)
  - A $1M onchain sale of a 1999 Base Set 1st Edition Charizard PSA 10 in September 2026 — [StreetInsider/GlobeNewswire](https://www.streetinsider.com/Globe+Newswire/Beezie+Sets+World+Record+With+%241+Million+Sale+of+Pok%C3%A9mons+Most+Iconic+Card/27119388.html?classic=1)
- **Phygitals**:
  - No VC round; growth funded from revenue (search summaries) — [RootData](https://www.rootdata.com/projects/detail/phygitals?k=MjAzMDE%3D); [TechFlow](https://www.techflowpost.com/en-US/article/28164)
  - RootData (October): 175,408 cards across 18,376 holders (search summary) — [RootData](https://www.rootdata.com/projects/detail/phygitals?k=MjAzMDE%3D)
- **Dashboards**:
  - DefiLlama: slugs courtyard, collector-crypt, phygitals, beezie.
  - Dune "tcg_gacha competitive dashboard" — [Bitcoin.com](https://news.bitcoin.com/defi/coinbase-enters-2-3b-onchain-trading-card-market-pokemon-packs/)
  - Blockworks Analytics pages for Collector Crypt buybacks and Phygitals financials — [Blockworks Phygitals](https://blockworks.com/analytics/phygitals/phygitals-financials/phygitals-gacha-spend-vs-buyback-cost); [Blockworks CC](https://blockworks.com/analytics/collector-crypt/collector-crypt-cards-token/collector-crypt-total-buybacks)
  - Token Terminal is cited by Coindoo.
- **Fee summary**:
  - Collector Crypt marketplace fee: 2% ([Jupiter docs](https://docs.jup.ag/user-docs/trade/gacha/providers)). Jupiter charges no fee on pack opening (same source).
  - Beezie: 6% on marketplace and 6% on swap-back.
  - Courtyard: 0% seller fee per reviews, with a conflicting 6% claim (Q3).
  - Pack margin, implied: roughly 7–15% of gross pack sales is kept, using Blockworks' 30-day figures ($7.07M of $102M ≈ 6.9% for Collector Crypt; $12.3M of $61.6M ≈ 20% for Courtyard). Gate's 93.9% sector buyback-return figure implies about 6% overall.

### Inferences
- Different "revenue" definitions (gross pack sales vs net of buybacks) explain most conflicting numbers, for example Pine's $433.5M Q3 vs DefiLlama's about $42M Q3 net for Collector Crypt.
- Base went from about 0% to about 37% of Collector Crypt's December net revenue in roughly two weeks, which lines up with the Coinbase Collect and OpenSea launches.
- Phygitals' negative net months suggest it is paying out more in buybacks than it takes in from packs, consistent with the 100% buyback offers on Jupiter.

### Gaps
- No reliable monthly unique-user counts per platform for 2026. The 14,181-wallet figure is from January 2026.
- I did not pull CryptoSlam data.
- The DefiLlama "fees" definition differs per adapter (Courtyard may be closer to gross). Treat the cross-platform comparison as indicative.
- One search summary claimed Courtyard's "floor price crashed about 96% from a February 2026 peak". I could not trace a primary source, so I excluded it.

## Q6. Notable incidents, disputes and regulatory issues

### Takeaway
I found no hacks or vault-audit failures. The main risks in late 2026 are regulatory (New York calling digital rips gambling; securities-classification ambiguity), operational (paused intake and redemptions, chain migrations) and concentration risk (a few whales and Collector Crypt as shared backend).

### Cited Findings
- The New York State Gaming Commission told Barron's that digital rips "appear to be the latest online gambling trend masquerading as harmless entertainment". This is a statement, not an order.
- Assemblyman Clyde Vanel plans to reintroduce a ban bill in the 2027–28 session. His earlier bill, A9044 (instant-payout loot boxes), is stalled. Proposed fines reach $100,000 per violation, and the AG is reportedly looking at the proposal.
- Sources (search summaries; the sbcamericas and thelines pages were blocked): [SBC Americas, 2026-12-07](https://sbcamericas.com/2026/12/07/digital-rips-new-york-legislation/); [Legal Sports Report](https://www.legalsportsreport.com/290896/new-york-could-be-first-to-act-on-digital-rips/); [TheLines](https://www.thelines.com/card-rips/news/are-digital-card-rips-gambling-see-where-ny-ca-and-rip-platforms-stand/)
- Coinbase Collect excludes New York — [Bitcoin.com](https://news.bitcoin.com/defi/coinbase-enters-2-3b-onchain-trading-card-market-pokemon-packs/). Bitcoin.com also notes that New York authorities have questioned whether pack-opening resembles gambling (same source).
- US securities classification of tokenized collectibles is still an open question (September 2026 analysis, search summary) — [Crypto Briefing](https://cryptobriefing.com/coinbase-pokemon-card-packs-physical-collectibles/)
- Operational events:
  - Beezie wound down Base on Oct 27, and wallet funds had to be bridged manually.
  - Beezie paused redemptions from Dec 8 for the Brink's → Omni Vault move.
  - Courtyard paused Vault Your Cards and had a redemption pause during its vault transition.
  - Sources: [Solana Compass](https://solanacompass.com/news/beezie-winds-down-base-and-consolidates-its-claws-and-collectibles-marketplace-on-solana); [Beezie docs](https://docs.beezie.com/user-guides/vault-transition-and-redemption-update.md); [Courtyard docs](https://docs.courtyard.io/courtyard/about-courtyard.io/vault-your-cards.md)
- Concentration: 36 wallets produced 34.6% of Collector Crypt revenue (January 2026) — [Alea Research](https://alearesearch.substack.com/p/collector-crypt-tcg-markets-reloaded). Investalternative flags platform risk because Collector Crypt combines vaulting, issuance, marketplace and gacha — [Investalternative](https://investalternative.com/reviews/collector-crypt-review)
- IP: The Pokémon Company has not approved Pokémon NFTs (2024 statement), and no platform claims a TPC license — [VGC](https://www.videogameschronicle.com/news/pokemon-trading-card-game-pocket-wont-feature-nfts/)

### Inferences
- An integrator building on Base today would depend almost entirely on Collector Crypt: its contract, vault and buyback liquidity. That backend also serves Coinbase, OpenSea, Trust Wallet, Jupiter, Rarible and Beezie custody, so an outage or regulatory action there would propagate widely.

### Gaps
- I found no public vault audit, proof-of-reserve or hack report for any platform.
- No lawsuits against these platforms were found.
- California's position is referenced in headlines but its content could not be fetched.
