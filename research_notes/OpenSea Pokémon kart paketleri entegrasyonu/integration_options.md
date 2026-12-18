# Integration options: buying and "minting" (opening packs of) tokenized Pokémon cards from flooor.fun (static Next.js, Base-first, wagmi/viem, Base Account), as of 2026-12-18

Method note: web sources were collected with search and fetch on 2026-12-18. Live API and onchain checks were run by the researcher on the same day: public GET requests to `gacha.collectorcrypt.com`, `eth_call`/`eth_getCode`/`eth_getStorageAt` via public RPCs (`https://mainnet.base.org`, `https://arb1.arbitrum.io/rpc`, `https://polygon-bor-rpc.publicnode.com`), and CORS preflight requests sent with `Origin: https://flooor.fun`. No pack was generated or bought. Items labeled "(live check)" come from those calls. They are snapshots and can change.

## 1. OpenSea API: are there pack endpoints, does fulfillment need an API key, can it run client-side, is there an affiliate program?

### Takeaway
OpenSea launched packs on 2026-12-04, sold by Collector Crypt. The public API exposes packs read-only (pull history and recent pulls). No documented endpoint buys or opens ("rips") a pack. Individual cards can be bought through the standard listing-fulfillment endpoints. Those require an `x-api-key`, though OpenSea's CORS policy does allow browser calls from any origin. OpenSea documents no affiliate or referral program; its fulfillment response includes an attribution suffix that credits fills to OpenSea, not to the integrator.

### Cited Findings
- OpenSea's blog says "Packs join the trading card experience on December 4, 2026." It names Collector Crypt as the only partner: "Packs are sold by Collector Crypt." Each card is "a real, professionally graded physical card that Collector Crypt keeps in a vault." After a rip, users can keep, sell, redeem, or sell the card back, and the time-limited buyback is governed by Collector Crypt's terms. The post names no chain and mentions no API or developer access. — [OpenSea blog](https://opensea.io/blog/articles/opensea-launches-new-trading-card-experience-including-packs)
- Press coverage says pack prices range from $25 to $1,000 across Pokémon, One Piece and several sports. Reports give the launch as Dec 2 (planned) or Dec 4. — [The Defiant](https://thedefiant.io/news/nfts-and-web3/opensea-plans-pok-mon-and-sports-card-pack-openings); [FF News](https://ffnews.com/news/opensea-launches-trading-card-pack-ripping-2b2d0691); [TheCryptoUpdates](https://www.thecryptoupdates.com/opensea-will-sell-pokemon-and-sports-card-packs-starting-dec-2/)
- OpenSea's docs index lists only two pack endpoints, both read-only: "Get pack rip history" (`get_account_pack_rips`) and "Get recent pack pulls" (`get_pack_pulls`). — [docs.opensea.io/llms.txt](https://docs.opensea.io/llms.txt)
- `GET https://api.opensea.io/api/v2/packs/pulls` requires `x-api-key`. Its parameters are `window` (day/week/month/all), `pack_id`, `category[]`, `limit` (1–24) and `cursor`. It returns `pack_id`, `pack_name`, `price_paid_usd`, `ripped_at`, `share_url`, and `card{name, image_url, grade}`. The response has no chain or contract fields, and the endpoint has no purchase or rip action. — [Get recent pack pulls](https://docs.opensea.io/reference/get_pack_pulls.md)
- The trading-card search API is `GET /api/v2/nfts/group/trading_cards`, with facets at `/api/v2/nfts/group/{group}/facets`. Filters include `franchise`, `grader`, `grade`, `set`, `year`, `language`, `product_type` and others. The docs name Courtyard (Polygon) and Phygitals (Solana) as issuers, and the example shows the `collector-crypt` collection on Solana (`metaplex_core`). An API key is required. Packs are not covered; buying points to the "Buy and sell NFTs" guide. The guide requires `@opensea/sdk` ≥12.12.0 and Node ≥22. — [Search trading cards](https://docs.opensea.io/docs/search-trading-cards.md)
- Listing fulfillment is `POST https://api.opensea.io/api/v2/listings/fulfillment_data`. It uses the security scheme `ApiKeyAuth` ("API key required for authentication", `x-api-key` header). The request body takes `fulfiller.address`, `listing{chain, hash, protocol_address}`, and optional `recipient`, `units_to_fill` and `include_optional_creator_fees`. The response contains `fulfillment_data.transaction{to, value, input_data, function, chain}` plus `orders[]`, and an optional 4-byte `calldata_suffix` that "attributes the fill to OpenSea; omitting it does not affect execution." The endpoint is EVM-only: a non-EVM chain returns 400. — [Fulfill a listing](https://docs.opensea.io/reference/generate_listing_fulfillment_data_v2)
- The 2023 changelog says the `/v2/listings/fulfillment_data` and `/v2/offers/fulfillment_data` endpoints are the only sanctioned source of fulfillment data. — [OpenSea changelog: Fulfillment Endpoints](https://docs.opensea.io/changelog/fulfillment-endpoints)
- Solana orders go through the "actions" flow (`create_listing_fulfillment_actions`) rather than Seaport calldata. Other endpoints: sweep (`sweep_collection`), cross-chain fulfillment (`generate_cross_chain_listing_fulfillment_data`), and cross-chain drop mint. — [docs.opensea.io/llms.txt](https://docs.opensea.io/llms.txt)
- API keys: a full key comes from opensea.io Settings > Developer and needs email verification, an organization, a website and the intended use, with up to 3 keys per account. An "instant" key comes from `POST https://api.opensea.io/api/v2/auth/keys` with no account or wallet. It is free tier and expires after 7 days; the sample limits are read 600/h, write 30/h and fulfillment 5/min. The page gives no guidance on browser or client-side use and no terms about exposing keys. — [API keys](https://docs.opensea.io/reference/api-keys.md)
- Wallet authentication (scoped PAT → short-lived wallet JWT; SIWE for server-side agents) covers eligibility checks, favorites, follows and order create/cancel. The page says "OpenSea API keys still provide API access and quota." It does not say this removes the need for a developer key in a browser front end, and it does not mention fulfillment. — [Changelog: Wallet authentication for REST and MCP](https://docs.opensea.io/changelog/wallet-authentication-for-rest-and-mcp.md)
- The docs index has no referral or affiliate page; the only related pages cover fees and creator-fee enforcement. — [docs.opensea.io/llms.txt](https://docs.opensea.io/llms.txt)
- (live check) CORS preflight with `Origin: https://flooor.fun` against `POST /api/v2/listings/fulfillment_data` returned 200 with `access-control-allow-origin: https://flooor.fun` and `access-control-allow-headers: content-type, x-api-key`. Against `POST /api/v2/auth/keys` it returned 200 with the origin echoed. — researcher curl preflight to [api.opensea.io](https://api.opensea.io/api/v2/listings/fulfillment_data), 2026-12-18

### Inferences
- A static flooor.fun can rebuild OpenSea's pack experience only as a link-out or a read-only feed (recent pulls, rip history). There is no documented way to sell or rip OpenSea packs from a third-party UI through the OpenSea API.
- A static site can technically call fulfillment from the browser, because OpenSea's CORS reflects arbitrary origins. That route either ships a key in the bundle (anyone can extract it and use its quota) or mints an instant key per session (5 fulfillments per minute, 7-day expiry, ToS position unknown). A small serverless proxy holding a full key (for example a Cloudflare Worker) is cleaner, but it adds a server component that the current architecture does not have.
- flooor earns nothing from OpenSea fills by default: OpenSea documents no affiliate program, and the `calldata_suffix` attributes the fill to OpenSea.

### Gaps
- Which chain or chains OpenSea pack purchases settle on, and with which payment token: the blog does not say. Live data (section 4) shows Collector Crypt's EVM pack system defaults to Base, but no source confirms that OpenSea's packs use it.
- Whether OpenSea's API terms of service allow shipping an API key in client-side code: not found.
- No "OpenSea for builders" partner or affiliate program was found in the docs.

## 2. Buying individual tokenized card NFTs from a third-party UI

### Takeaway
The OpenSea API is now the main maintained aggregator route for EVM card listings (Courtyard on Polygon; Collector Crypt cards on Base, Robinhood Chain and Arbitrum). Reservoir's NFT API was shut down on 2025-10-15. Magic Eden closed its EVM and Bitcoin NFT marketplaces in March 2026 and kept only Solana. Solana-native cards (Collector Crypt Solana, Phygitals, Beezie) can only be bought with a Solana wallet, through OpenSea's actions flow, Magic Eden Solana, or the providers' own marketplaces.

### Cited Findings
- Reservoir: "we've decided to sunset Reservoir NFT, the API, and associated services on October 15th, 2025." Reservoir open-sourced the codebase and now focuses on the Relay cross-chain protocol. — [Reservoir on X](https://x.com/reservoir0x/status/1912207186941313091); [crypto.news](https://crypto.news/reservoir-infra-provider-for-coinbase-and-metamask-shuts-down-nft-services/)
- Magic Eden announced on 2026-02-27 that support for its EVM and Bitcoin (Ordinals/Runes) marketplaces would end on March 9, 2026. The Solana marketplace stays open. The closed EVM chains reportedly include Ethereum, Polygon and Avalanche. — [Invezz](https://invezz.com/ca/news/2026/02/27/magic-eden-shuts-bitcoin-and-evm-nft-markets-to-refocus-on-solana/); [crypto.news](https://crypto.news/nft-marketplace-magic-eden-exits-bitcoin-evm-trading/); [Cryptonews](https://cryptonews.com/news/magic-eden-winds-down-evm-bitcoin-nft-markets/)
- OpenSea's listing fulfillment returns ready-to-send Seaport calldata (`to`, `value`, `input_data`) for EVM listings. Solana listings use the actions endpoint instead. — [Fulfill a listing](https://docs.opensea.io/reference/generate_listing_fulfillment_data_v2); [docs.opensea.io/llms.txt](https://docs.opensea.io/llms.txt)
- Collector Crypt runs its own non-custodial Solana marketplace program, `CcmRKTuZCGJBWQwMHvDYApBRvSZNHqGJXkznqpDTSQUr`. It has `list_*`, `buy_*` and `accept_offer_for_*` instruction families, supports pNFT/cNFT/standard/MPL Core assets, and charges a configurable 0–2% fee. The article says "No official SDK exists yet." (article dated 2026-06-29) — [devrels.xyz](https://devrels.xyz/articles/collector-crypt-developer-api)
- Collector Crypt's EVM post-window buyback offer is placed as an OpenSea (Seaport) bid that stays open for 3 days, so Collector Crypt EVM cards are designed to trade on Seaport. — [Collector Crypt Gacha EVM API](https://docs.collectorcrypt.com/gacha/evm-api)
- Phygitals is a Solana marketplace, and OpenSea lists Phygitals cards on Solana. — [OpenSea: Search trading cards](https://docs.opensea.io/docs/search-trading-cards.md); [Alchemy dapp listing](https://www.alchemy.com/dapps/phygitals)

### Inferences
- For a Base-first static site, the realistic way to buy single cards is a "Buy" button that calls OpenSea's fulfillment endpoint, through a proxy or with an exposed or instant key, and then sends the returned transaction with wagmi. Cards on Base, from Collector Crypt's EVM issuance, can be filled natively on Base. Courtyard cards on Polygon need either a Polygon transaction or OpenSea's cross-chain endpoint (section 6).
- A team that wants no third-party API could index Seaport orders itself, but OpenSea does not publish its orderbook other than through its API, so in practice this still depends on OpenSea.

### Gaps
- No maintained, keyless, CORS-open EVM NFT aggregator replacing Reservoir was found. Alchemy and Sequence were named as Reservoir migration partners, but whether they offer order fulfillment was not verified.
- Whether Magic Eden's Solana API is still open to third parties in December 2026 was not verified.

## 3. Provider APIs, SDKs and partner programs (Courtyard, Collector Crypt, Phygitals, Beezie, Arena Club)

### Takeaway
Collector Crypt is the only provider found with a public, documented pack API for third parties. It has three variants: a Solana gacha API, an EVM gacha API (live on Base, Robinhood Chain and Arbitrum), and a custodial "Invoiced" partner API. Partners can attach a fee of up to 10% to packs. Phygitals offers a partner-key IFrame embed API. No public API or partner program was found for Courtyard, Beezie or Arena Club.

### Cited Findings
**Collector Crypt (Solana + EVM)**
- Collector Crypt on X (about May 2026): "Collector Crypt is the default on Solana. Our APIs are open. Come chat with our team about hosting our Gachas on your site." — [Collector Crypt on X](https://x.com/Collector_Crypt/status/2056580754692510175)
- Solana Gacha API. Base URLs: mainnet `https://gacha.collectorcrypt.com`, devnet `https://dev-gacha.collectorcrypt.com`. The docs say to send `x-api-key` on every request, but play endpoints do not reject a missing key: the request is treated as unauthenticated and the memo prefix falls back to `cc-`. Only `/api/v1/machines` and `/api/v1/stock` return 401 without a key. Flow:
  - `POST /api/generatePack {playerAddress, packType, token}` returns a base64 Solana transaction that moves the pack price in USDC to the gacha wallet.
  - The user signs it, then `POST /api/submitTransaction` and `POST /api/openPack {memo}`.
  - Also available: buyback (`/api/buyback`, `/api/buyback/bulk`), `generateYoloPacks`, `generateGift`, and the winners feeds.
  - Gacha wallet: `GachaNgyXTU3zFogQ8Z5jR2BLXs8215X2AtEH18VxJq3`.
  — [Gacha Machine API](https://docs.collectorcrypt.com/gacha/api)
- Partner economics (Solana and EVM). Per-key capabilities `can_adopt`, `can_build_machines` and `can_edit_hashlists` are off by default; you ask Collector Crypt to enable them. Adopting a machine sets "your machine's EV equals ours minus your fee". The fee is capped at 10% of pack price or the pool's EV floor, whichever is lower. Fees accrue in µUSDC to a treasury wallet and "A CollectorCrypt admin releases payouts manually." — [Gacha Machine API](https://docs.collectorcrypt.com/gacha/api)
- EVM Gacha API, under `/api/evm/`. Endpoints:
  - `GET /api/evm/chains`
  - `POST /api/evm/generatePack {playerAddress, packType, chainId?, token?}`
  - `POST /api/evm/pay`
  - `POST /api/evm/openPack {memo, payTxHash?}`
  - `GET /api/evm/pack/status`
  - buyback endpoints
  - `GET /api/evm/vrf/verify`

  Purchase flow:
  - `generatePack` returns `memo`, `payMemo`, `amount`, `paymentContract` and `token`.
  - The buyer calls `approve`, then `pay(token, amount, payMemo)` on the payment contract.
  - `openPack` "verifies payment and mints the ERC-721 to `playerAddress`".
  - A one-signature alternative uses EIP-3009 `ReceiveWithAuthorization`, "for EOAs only".
  - Packs must be opened within 2 hours of generation.
  - "Partner machines require the key. Other machines work without it."
  - "Partner fees on EVM packs accrue as they do on Solana and settle in Solana USDC."
  - Buyback window: 72 h; payout is typically 85% of insured value, in the same token as the purchase.
  — [Gacha EVM API](https://docs.collectorcrypt.com/gacha/evm-api)
- Invoiced (custodial) partner API, at `https://gacha.collectorcrypt.com/api/v1`, for partners who "sell CollectorCrypt gacha packs to its own users through its own accounts, payments, and storefront". Collector Crypt holds the won cards. Key endpoints: `POST /packs`, `POST /packs/{memo}/open`, `POST /packs/instant`, plus `/users/{playerRef}/cards`. Billing: monthly invoices paid in USDC on Solana, a starting credit limit of $50,000, and kept cards billed at insured value. Deal terms are set by Collector Crypt and "may include a % of each pack's price, a % of profit, or none". Keys are managed in a partner panel. — [Gacha Invoiced API](https://docs.collectorcrypt.com/gacha/invoiced-api)
- Community starter repo: the developer API key is obtained from Collector Crypt via Discord, and Privy credentials are needed for wallet login. (Third-party repo, not official.) — [gacha-starter (GitHub)](https://github.com/daxherrera/gacha-starter)
- (live check) `GET https://gacha.collectorcrypt.com/api/machines` (no key) listed public machines, including Pokémon `pokemon_25` ($25, instant buyback 85%), `pokemon_50` ($50, 85%), `pokemon_100` ($100, 90%), `pokemon_151` ($151, 90%), `pokemon_250` ($250, 90%), `pokemon_500`, `pokemon_1000` ($1,000, 93%), `pokemon_2500` and `pokemon_5000`. Machine objects carry `isPartner`, `adoptable`, `odds`, `ev`, `stock` and `instantBuyback`. — [gacha.collectorcrypt.com/api/machines](https://gacha.collectorcrypt.com/api/machines); status at [gacha.collectorcrypt.com/api/status](https://gacha.collectorcrypt.com/api/status)
- (live check) CORS: `GET /api/evm/chains` with `Origin: https://flooor.fun` returned 200 but no `access-control-allow-origin` header. The preflight for `POST /api/evm/generatePack` returned 204 with no allow-origin. The same requests with `Origin: https://collectorcrypt.com` returned `access-control-allow-origin: https://collectorcrypt.com` and `vary: Origin`, so the API uses an origin allowlist. — researcher curl to [gacha.collectorcrypt.com/api/evm/chains](https://gacha.collectorcrypt.com/api/evm/chains), 2026-12-18

**Phygitals (Solana)**
- An official "Phygitals IFrame API" embeds the pack-opening experience in a partner product. A launch call mints a per-player iframe URL using the partner's `X-API-Key`. Wallet calls carry an `X-API-Signature`, a base64 RSA-SHA256 signature over the request body. The server is `api.phygitals.com`, and keys appear to be partner-issued. (Read from search-result extracts only; a direct fetch was blocked by a Vercel bot checkpoint and an HTTP 429, so details are unverified.) — [Phygitals IFrame API docs](https://www.phygitals.com/docs/iframe)
- Phygitals' X profile advertises "APIs • SDKs • White-Label" for B2B partners. — [phygitals on X](https://x.com/phygitals)
- Packs use "provably fair pulls powered by public VRF". Sell-back is up to 90% per the official site; third-party reviews cite 85% to 92%. Phygitals opened a storefront on Fanatics Collect in April 2026. — [phygitals.com](https://www.phygitals.com/); [BoxVerdict review](https://boxverdict.com/reviews/phygitals/)

**Courtyard (Polygon)**
- No Courtyard developer API or partner pack program was found. The only third-party programs found are referral links (Vending Machine referral program, June 2024) and co-branded machines such as CGC comics (2025-06-17). — [Comics & Crypto on X](https://x.com/ComicsandCrypto/status/1801323619848712401); [CGC news](https://www.cgccomics.com/news/article/14191/courtyard-io/)
- Courtyard's "Useful Links" page says that when minting, users should "always use the provided web frontend". It warns that direct contract interaction may lose gas or funds. The page is older and lists Ethereum contracts as current and Polygon as deprecated (see the conflict in section 4). — [Courtyard docs: Useful Links](https://docs.courtyard.io/courtyard/resources/useful-links)
- Buyback is reportedly 90% of FMV, priced with CardLadder API data (review-site claim). — [Ripster review](https://www.ripster.gg/blog/courtyard-io-review)

**Beezie**
- Beezie announced on 2026-10-16 that it is winding down Base. Base Claws paused on 19 Oct, a migration tool opened on 20 Oct, and Base trading ended on 27 Oct, after which remaining eligible collectibles migrated to Solana automatically. The page mentions no Beezie API. — [Solana Compass](https://solanacompass.com/news/beezie-winds-down-base-and-consolidates-its-claws-and-collectibles-marketplace-on-solana)
- Beezie's Claw costs $30–$500 per pull, has published odds, and offers instant sell-back. Beezie started on Flow, then moved to Base, then Solana. — [Invezz](https://invezz.com/news/2026/05/12/beezie-brings-tokenized-collectibles-to-solana/)
- A community Solana gacha ("VGacha", program `VGacha7NWJ7bmy5RN4F2UhW1sbUugBKjyftr6RbmaRc`) bundles Collector Crypt, Beezie and Rip Cars collectibles. It is not official. — [vgacha (GitHub)](https://github.com/vollectorid/vgacha)

**Arena Club**
- Arena Club sells digital "Slab Packs" ($25–$10,000) and a marketplace for vaulted graded cards with a "Digital Proof of Claim". Its chain was not identified. — [RotoWire review (Nov 2026)](https://www.rotowire.com/sports-cards/arena-club); [Fast Company](https://www.fastcompany.com/90842614/derek-jeter-arena-club)

### Inferences
- Collector Crypt's EVM gacha on Base is the only path found where flooor users could buy and open Pokémon packs inside flooor's UI with their Base Account, onchain, on Base. It can work without an API key on public machines. To earn a fee, flooor needs a partner key plus `can_adopt` enabled by Collector Crypt.
- Because of CORS, a pure static site cannot call the Collector Crypt API from the browser today. Two fixes: (a) ask Collector Crypt to allowlist `https://flooor.fun`, which fits their "hosting our Gachas on your site" offer, or (b) put a minimal proxy in front of it. Option (b) also keeps a partner `x-api-key` secret, which matters because partner machines require the key.
- The Invoiced API is custodial and billed to the partner, so it needs a backend, user accounts and credit risk. It does not fit flooor's architecture.
- Phygitals' IFrame embed needs a partner key and signed server calls, so it probably needs a backend and a business agreement. It is also Solana-only.

### Gaps
- Collector Crypt's API terms of service and the commercial terms for EVM partner fees beyond the 10% cap were not found.
- Whether a Collector Crypt partner key may be used client-side: not documented.
- Phygitals' IFrame API endpoints, payment flow and revenue share: not read directly (blocked).
- Courtyard, Beezie (Solana) and Arena Club developer or partner programs: none found. Arena Club's chain: unverified.

## 4. Onchain pack contracts: public buy/open, or gated by the provider backend? Chains? Anything on Base?

### Takeaway
No provider exposes a fully permissionless `buyPack()`/`openPack()` contract. Collector Crypt EVM is a hybrid. Anyone can call the payment contract, but the pay memo comes from the provider's API, and the card is minted to the buyer by Collector Crypt's backend after `openPack` (an API call), using ECVRF randomness committed on Solana. Collector Crypt is live on Base (chain 8453, the default), Robinhood Chain (4663) and Arbitrum (42161). Courtyard packs are sold only in its own web UI and settle on Polygon. Phygitals and Beezie are Solana-only (Beezie left Base in October 2026).

### Cited Findings
- (live check) `GET https://gacha.collectorcrypt.com/api/evm/chains` returned `"defaultChainId":8453`, `allPaused:false`, with these chains:

  | Chain | chainId | Payment token | `paymentContract` / `vaultContract` | `cardContract` | `mintGuardContract` | `gasSponsored` | `ready` |
  |---|---|---|---|---|---|---|---|
  | Base | 8453 | USDC `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913` | `0xcAf560ff1Df73ab51FdB5eEDB834581cbc82611f` | `0x1FFd5353aE2F29758B811fa9F9146c1F59E6e9e7` | `0x934EdB099Ff7d5B861dd65b64dc735ac986C0956` | true | true |
  | Robinhood Chain | 4663 | USDG `0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168` (also returned in the `usdc` field) | same `0xcAf5…611f` | `0xb47a306bD89E8b6fA2b14f553E534AdcD7Cc337F` | `0x934E…0956` | true | true |
  | Arbitrum One | 42161 | USDC `0xaf88d065e77c8cC2239327C5EDb3A432268e5831` | same `0xcAf5…611f` | `0x455f3238Af0A4eC866Af8A93a16f923d8DcCB4d2` | — | — | — |

  — [gacha.collectorcrypt.com/api/evm/chains](https://gacha.collectorcrypt.com/api/evm/chains)
- (live check, Base RPC) Card contract `0x1FFd…e9e7`:
  - `name()` "CollectorCrypt", `symbol()` "COLLECTOR"
  - `totalSupply()` 9,370
  - `owner()` `0x31ab271efc5eafbbb19c0352b137e499b8542313`
  - an ERC-1967 proxy whose implementation is `0xdc2e8bd222e23933c08ecdf64237b10732c56302`
  - supports ERC-721; does not report ERC-2981

  The payment contract `0xcAf5…611f` has bytecode (10,599 bytes), as does the mint guard (2,504 bytes). — [Basescan: card contract](https://basescan.org/address/0x1FFd5353aE2F29758B811fa9F9146c1F59E6e9e7), checked via eth_call on https://mainnet.base.org
- (live check, Arbitrum RPC) The Arbitrum card contract has the same name and symbol, `totalSupply()` 0 (no mints yet), and the same owner `0x31ab…2313`. — [Arbiscan: card contract](https://arbiscan.io/address/0x455f3238Af0A4eC866Af8A93a16f923d8DcCB4d2)
- Collector Crypt EVM docs: the buyer pays gas on the standard `approve` + `pay` path. On the one-signature path, Collector Crypt relays `payWithAuthorization` through `/api/evm/pay`, EOAs only. The roll is seeded by `sha256(memo + payTxHash)` and uses ECVRF-EDWARDS25519-SHA512-TAI. Commitments are batched to Solana's cc-vrf program every 5 minutes, and results are verifiable at `/api/evm/vrf/verify`. Base Sepolia test contracts: payment `0x751E5E9590e4b11b01399ceBd84083F22449f815`, card `0x34684f2392259D87339f0F7c1601D46A4d47B142`, mint guard `0xd503576f63c2deD4Bf110a9e3ac9ca07187a6C19`. — [Gacha EVM API](https://docs.collectorcrypt.com/gacha/evm-api)
- Collector Crypt Solana VRF program: `ccvrfu3fSpbnPLiUqdWAt85Zn9nq96ekwGTbHqGtdgQ`. — [devrels.xyz](https://devrels.xyz/articles/collector-crypt-developer-api)
- (live check, Polygon RPC) Courtyard's live collection `0x251be3a17af4892035c37ebf5890f4a4d889dcad`:
  - `name()` "Courtyard", `symbol()` "COURTYARD"
  - `totalSupply()` 490,188
  - an ERC-1967 proxy whose implementation is `0xc3a7066bb38689be976321914a303ceefcccfb22`
  - `owner()` `0x0725d2b69e107a7404c98c98aab7ec9dbf7af3c4`

  Polygonscan labels it "Courtyard: COURTYARD Token" and lists burn-batch transactions. — [Polygonscan](https://polygonscan.com/address/0x251be3a17af4892035c37ebf5890f4a4d889dcad)
- Conflict on Courtyard's chain: Courtyard's own "Useful Links" page lists Polygon as "deprecated starting October 30th, 2022". It lists Ethereum contracts: Checkout `0xaD510490474d835606DB31602AE987a115f298b2` and Registry `0xd4ac3CE8e1E14CD60666D49AC34Ff2d2937cF6FA`. However, OpenSea's 2026 docs say Courtyard is on Polygon, and the Polygon contract above shows 490k supply with recent activity. The docs page looks stale; Courtyard later returned to Polygon, and a Polygon–Courtyard partnership has been reported. — [Courtyard docs](https://docs.courtyard.io/courtyard/resources/useful-links); [OpenSea: Search trading cards](https://docs.opensea.io/docs/search-trading-cards.md); [Crypto News Flash](https://www.crypto-news-flash.com/polygon-and-courtyard-partner-to-transform-pokemon-card-collecting-with-blockchain-trading/)
- Phygitals: "provably fair pulls powered by public VRF" on Solana. — [phygitals.com](https://www.phygitals.com/)
- Beezie: Base operations ended on 2026-10-27 and everything moved to Solana. — [Solana Compass](https://solanacompass.com/news/beezie-winds-down-base-and-consolidates-its-claws-and-collectibles-marketplace-on-solana)

### Inferences
- On Base, a flooor "Open pack" flow with Collector Crypt would look like this:
  1. Call the API: `generatePack(playerAddress=user Base Account, packType, chainId=8453)`.
  2. Have the user sign one `wallet_sendCalls` batch: `USDC.approve(0xcAf5…611f, amount)` plus `pay(USDC, amount, payMemo)`.
  3. Call the API: `openPack(memo, payTxHash)`.
  4. Poll `/api/evm/pack/status` until `evm_token_id` is set.
  5. Show the card and verify it with `/api/evm/vrf/verify`.

  A Base Account is a smart wallet, so the EIP-3009 one-signature path ("EOAs only") would not apply. The approve-and-pay batch matches flooor's existing batch pattern. The exact ABI of `pay(...)` (whether `payMemo` is bytes32 or a string) was not verified, because the contracts were not checked for verification on Basescan.
- The 9,370 cards already minted on Base suggest the Base lane is in real use. Whether OpenSea's own pack checkout runs on this lane is unconfirmed.
- The Robinhood Chain lane (USDG, card `0xb47a…337F`) could serve flooor's Robinhood pages with the same flow. Those addresses come only from the API response and were not checked onchain by the researcher.

### Gaps
- Verified source code and ABI for `0xcAf5…611f` (payment/vault) and the card implementation `0xdc2e…6302`: not checked, because the Blockscout API was behind a Cloudflare challenge.
- Courtyard's vending-machine purchase contract on Polygon: not identified; payment is believed to happen in the Courtyard web UI.
- Whether OpenSea pack purchases use Collector Crypt's Solana lane, Base lane, or both: unknown.

## 5. Vaulting/minting a user's own physical card: any API or public flow?

### Takeaway
No provider was found that offers a public, self-serve API for a third-party site to submit a user's physical card for vaulting and tokenization. Collector Crypt has a vault/shipping API surface aimed at redemption and partner-held inventory. Courtyard, Arena Club and Beezie handle intake through their own UIs and processes.

### Cited Findings
- Collector Crypt has a "Shipping / Vault API [that] handles deposit and withdrawal of physical cards". Redemption ships from a Delaware vault. — [devrels.xyz](https://devrels.xyz/articles/collector-crypt-developer-api)
- The Invoiced API lets partner users ship cards through a separate "Invoiced Shipping" page (`/vault/invoiced-shipping`) and transfer cards between a partner's users. — [Gacha Invoiced API](https://docs.collectorcrypt.com/gacha/invoiced-api)
- OpenSea says it "does not store or ship the physical cards". The partner platform authenticates and stores them, and redemption retires the NFT. — [OpenSea blog](https://opensea.io/blog/articles/opensea-launches-new-trading-card-experience-including-packs)
- Arena Club grades cards in-house (about $15 per card, about 30 business days) and vaults them. Intake is through its own service. — [RotoWire review](https://www.rotowire.com/sports-cards/arena-club); [arenaclub.com/grading](https://arenaclub.com/grading)

### Inferences
- For flooor, "mint" realistically means opening a pack, where the provider mints the card NFT to the user. Tokenizing a user's own card means linking out to the provider's deposit flow.

### Gaps
- The details of Collector Crypt's vault deposit API (whether it is open to third parties, which endpoints, and whether a key is needed) were not read directly.
- Courtyard's "ship to vault" intake process and API: not found.

## 6. Cross-chain: buying Polygon or Solana cards and packs from a Base-centric site

### Takeaway
EVM listings on Polygon (Courtyard), Arbitrum or Ethereum can be bought with Base funds through OpenSea's cross-chain fulfillment endpoint, which is backed by Relay. Solana assets cannot go through that endpoint, which is EVM-only. They need a Solana wallet and a Solana transaction, and Base Account cannot provide either. The simplest route avoids cross-chain entirely: Collector Crypt's Base lane.

### Cited Findings
- `POST /api/v2/listings/cross_chain_fulfillment_data` (requires `x-api-key`) takes `fulfiller`, `listings[]{chain, hash, protocol_address}`, and `payment{chain (e.g., base, ethereum), token_address}`, using the zero address for native tokens. It returns an ordered `transactions[]` list of approvals, swaps and buys to execute in sequence, "via the Relay protocol". The docs state: "Listings on EVM chains only; a listing on any other chain is rejected." — [Fulfill a listing using a different token](https://docs.opensea.io/reference/generate_cross_chain_listing_fulfillment_data.md)
- Solana orders on OpenSea use the actions flow, and the actions response carries an `svm` field for SVM chains. — [docs.opensea.io/llms.txt](https://docs.opensea.io/llms.txt); [cross-chain fulfillment page](https://docs.opensea.io/reference/generate_cross_chain_listing_fulfillment_data.md)
- Reservoir pivoted to Relay (cross-chain swaps and bridges). — [crypto.news](https://crypto.news/reservoir-infra-provider-for-coinbase-and-metamask-shuts-down-nft-services/)
- Collector Crypt's Solana and EVM packs share the same VRF key and scheme, and EVM partner fees settle in Solana USDC. — [Gacha EVM API](https://docs.collectorcrypt.com/gacha/evm-api)

### Inferences
- Courtyard on Polygon from a Base Account works like this: call the cross-chain endpoint with `payment.chain=base` and USDC, then send the returned `transactions[]` as one `wallet_sendCalls` batch on Base, if every step runs on Base. The card goes to the `recipient` on Polygon. Base Account addresses are counterfactual smart accounts; whether the same address is deployed and usable on Polygon has to be checked before setting `recipient` to the user's Base Account. If it is not, ask the user for a Polygon address.
- Solana packs or cards (Collector Crypt Solana, Phygitals, Beezie) would need a second wallet connector, such as Phantom or Coinbase Wallet's Solana support. That is a significant scope increase and was not verified for Base Account.
- Supported source and destination pairs for OpenSea cross-chain fulfillment (for example Base → Polygon) are not listed in the docs and must be tested.

### Gaps
- Whether OpenSea's cross-chain route supports Base → Polygon specifically: not documented.
- Whether Base Account smart-wallet addresses work as NFT recipients on Polygon: not verified.

## 7. Transfer restrictions: are card NFTs ERC721-C (or otherwise restricted) in ways that block non-allowlisted marketplaces?

### Takeaway
Neither the Collector Crypt Base/Arbitrum card contracts nor Courtyard's Polygon contract shows signs of ERC721-C. `getTransferValidator()` reverts, the ICreatorToken interfaces are unsupported, the implementation bytecode contains no validator selectors, and neither OpenSea's OperatorFilterRegistry nor known Limit Break validator addresses are embedded. Both contracts are upgradeable proxies with pause functions, however, so the provider can pause or change transfer behavior at any time.

### Cited Findings
- (live check) Collector Crypt Base card `0x1FFd…e9e7`:
  - `getTransferValidator()` (`0x098144d4`) reverts
  - `supportsInterface(0xad0d7f6c)` and `(0xa07d229a)` return false; ERC-721 (`0x80ac58cd`) returns true; ERC-2981 is not supported
  - the implementation `0xdc2e…6302` bytecode contains no `getTransferValidator`/`setTransferValidator` selectors and no OperatorFilterRegistry `0x000000000000AAeB6D7670E522A718067333cd4E`
  - it does contain the `pause()`/`paused()` selectors

  — [Basescan](https://basescan.org/address/0x1FFd5353aE2F29758B811fa9F9146c1F59E6e9e7), eth_call via https://mainnet.base.org
- (live check) The Collector Crypt Arbitrum card `0x455f…B4d2` gives the same results for `getTransferValidator` and the interfaces. — [Arbiscan](https://arbiscan.io/address/0x455f3238Af0A4eC866Af8A93a16f923d8DcCB4d2)
- (live check) Courtyard Polygon `0x251b…dcad`: `getTransferValidator()` reverts, the ICreatorToken interfaces are unsupported, and ERC-2981 is unsupported. The implementation `0xc3a7…fb22` has no validator selectors and no OperatorFilterRegistry address, but does have the `pause()`/`paused()` selectors. — [Polygonscan](https://polygonscan.com/address/0x251be3a17af4892035c37ebf5890f4a4d889dcad), eth_call via https://polygon-bor-rpc.publicnode.com
- Collector Crypt uses OpenSea Seaport bids for EVM buybacks after the buyback window, which is consistent with cards trading freely on Seaport. — [Gacha EVM API](https://docs.collectorcrypt.com/gacha/evm-api)

### Inferences
- A flooor Seaport purchase or a flooor-specific market contract (`batchApproveAndSell` pattern) should not be blocked by an ERC721-C validator on these contracts today. Two caveats: an owner-controlled upgrade could add restrictions, and the selector scan is a heuristic, not a source-code audit.
- Solana cards (Collector Crypt `metaplex_core`, and Phygitals) can have royalty-enforcement or freeze plugins at the asset level; these were not checked.

### Gaps
- Verified source for the implementations was not reviewed, because the Blockscout API returned a Cloudflare challenge. A custom transfer hook not matching standard selectors cannot be ruled out.
- Metaplex Core plugins (royalty enforcement or freeze) on Collector Crypt and Phygitals Solana assets were not checked.
- Restrictions on the Collector Crypt Robinhood Chain card contract `0xb47a…337F` were not checked onchain.
