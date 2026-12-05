// SPDX-License-Identifier: MIT
pragma solidity ^0.8.34;
// Pixie Chess (Base) — 0x15f3b4d6b019d506d719a02ee97121bd95f6b6a6
// 	0x4200000000000000000000000000000000000006 BASE WETH!

interface IERC721Like {
    function safeTransferFrom(address from, address to, uint256 tokenId) external;
    function transferFrom(address from, address to, uint256 tokenId) external; // <<< EKLENDI (grief fix)
    function getApproved(uint256 tokenId) external view returns (address);
    function isApprovedForAll(address owner, address operator) external view returns (bool);
    function ownerOf(uint256 tokenId) external view returns (address);
    function balanceOf(address owner) external view returns (uint256);
}

interface IERC20Minimal {
    function transfer(address to, uint256 amount) external returns (bool);
    function balanceOf(address account) external view returns (uint256);
}

interface IWETH {
    function deposit() external payable;
    function transfer(address to, uint256 amount) external returns (bool);
}

contract flooordotfunpixiechess {
    address payable private owner;
    bool private locked;
    address public immutable WETH;
    modifier onlyOwner(){ require(msg.sender==owner,"owner"); _; }
    uint256 public  constant rBLOCKS   = 1440 minutes; 
    uint256 public constant sDURATION  = 960 minutes;  
    address public constant collectionId = 0x15f3B4d6B019D506D719a02Ee97121Bd95f6b6a6;
    IERC721Like private constant nft = IERC721Like(collectionId);
    uint256 public minbidAM  = 10**8;
    // ===== ÇOKLU TEKLİF KUYRUĞU =====
    uint8   public constant MAX_IMAGINARY = 50;
    uint8   public imaginary = 50;               // aynı anda duran max teklif sayısı (1-50, owner değiştirir)
    uint256 public constant MAX_BID_QTY = 100;   // tek teklifte max adet

    struct Bid { address bidder; uint256 unitPrice; uint256 qty; }
    mapping(uint256 => Bid) private _bids;       // [bidHead, bidTail) ; eski = ucuz, yeni = pahalı
    uint256 public bidHead;                      // en eski / en ucuz teklif
    uint256 public bidTail;                      // bir sonraki boş slot (en yeni = bidTail-1)
    uint256 public totalEscrow;                  // tüm duran tekliflerde kilitli ETH
    uint8 public minBidIncrementPercentage = 2;
    uint256 public poolAccrued;

    uint256 public epochId;                               
    mapping(uint256 => uint256) public epochStartById;     
    mapping(bytes32 => bool) private _signed;      // ("T",epochStart,tokenId)
    mapping(bytes32 => bool) private _claimed;     // ("C",epochStart,tokenId)
    mapping(uint256 => uint256) public partCount;  // epochStart => kaç token signed
    mapping(uint256 => uint256) public poolSnap;   // epochStart => bu epoch'ta dağıtılacak havuz
    mapping(uint256 => uint256) public claimedCount; // epochStart => kaç token claim etti
    uint256 private lastEpochRoll;

    constructor(address _weth) {
        require(_weth != address(0), "zero WETH");
        owner = payable(msg.sender);
        WETH = _weth;
    }

    event BidPlaced(address indexed bidder, uint256 amount, address indexed refunded, uint256 refundAmount);
    event SaleSettled(address indexed seller, address indexed buyer, uint256 indexed tokenId, uint256 amount);
    event Staked(address indexed user, uint256 indexed tokenId, uint256 epochStart);
    event Claimed(address indexed user, uint256 epochStart, uint256 share);
    event BidQuantity(address indexed bidder, uint256 unitPrice, uint256 quantity);
    event BidRefunded(address indexed bidder, uint256 unitPrice, uint256 quantity, uint256 amount);
    event ImaginaryUpdated(uint8 oldValue, uint8 newValue);
    event ContractFlushed(uint256 bidsRefunded);
    event BidRewardPaid(address indexed bidder, uint256 indexed tokenId, uint256 amount);

    modifier nonReentrant() {
        require(!locked, "Reentrancy");
        locked = true;
        _;
        locked = false;
    }

    modifier onlyNFTOwnerWrite(uint256 tokenId) {
        require(nft.ownerOf(tokenId) == msg.sender, "Not owner of tokenId");
        _;
    }


    function _safeTransferETHWithFallback(address to, uint256 amount) private {
        if (amount == 0 || to == address(0)) return;
        bool success;
        // 50k gas limiti + returndata kopyalanmaz (gas-griefing / returnbomb fix)
        assembly { success := call(50000, to, amount, 0, 0, 0, 0) }
        if (!success) {
            IWETH(WETH).deposit{value: amount}();
            bool ok = IWETH(WETH).transfer(to, amount);
            require(ok, "WETH transfer failed");
        }
    }

    function signOrClaim(uint256 tokenId) external nonReentrant onlyNFTOwnerWrite(tokenId) {
        uint256 modTime    = block.timestamp % rBLOCKS;
        uint256 epochStart = block.timestamp - modTime;

        // === epoch rollover + leftover DEVİR ===
        // Yeni bir sign fazına ilk girişte: önceki epoch'un dağıtılmayan bakiyesini poolAccrued'a iade et
        if (modTime < sDURATION && epochStart > lastEpochRoll) {
            if (lastEpochRoll != 0 && poolSnap[lastEpochRoll] > 0 && partCount[lastEpochRoll] > 0) {
                uint256 perShare    = poolSnap[lastEpochRoll] / partCount[lastEpochRoll];
                uint256 distributed = perShare * claimedCount[lastEpochRoll];
                uint256 leftover    = poolSnap[lastEpochRoll] - distributed;
                if (leftover > 0) {
                    poolAccrued += leftover; // bir sonraki epoch'lara devret
                }
            }
            lastEpochRoll = epochStart; // bu sign fazını işaretle

            // >>> Human-readable ID köprüsü
            epochStartById[epochId] = epochStart; // id -> start
            epochId += 1;                         // bir sonraki id
        }

        // === token bazlı anahtarlar ===
        bytes32 kTok  = keccak256(abi.encodePacked("T", epochStart, tokenId));
        bytes32 kClm  = keccak256(abi.encodePacked("C", epochStart, tokenId));

        if (modTime < sDURATION) {
            // -------- SIGN --------
            require(!_signed[kTok], "token already signed");

            _signed[kTok]  = true;   // token bu epoch'ta kullanildi
            unchecked { partCount[epochStart] += 1; }

            emit Staked(msg.sender, tokenId, epochStart);
            return;
        }

        // -------- CLAIM --------
        // İlk claimer snapshot alır: o anda havuzda ne varsa bu epoch'a kilitlenir
        if (poolSnap[epochStart] == 0 && poolAccrued > 0 && partCount[epochStart] > 0) {
            poolSnap[epochStart] = poolAccrued;
            poolAccrued = 0;
        }

        require(_signed[kTok], "token not signed");
        require(!_claimed[kClm], "already claimed");
        uint256 n = partCount[epochStart];
        require(n > 0, "no participants");

        uint256 share = poolSnap[epochStart] / n;
        require(share > 0, "zero share");

        _claimed[kClm] = true;
        claimedCount[epochStart] += 1;

        _safeTransferETHWithFallback(msg.sender, share);
        emit Claimed(msg.sender, epochStart, share);
    }

    // ===== BID =====
    // Teklifler yan yana durur. Her yeni teklif en yüksek teklifi %inc geçmeli,
    // bu yüzden kuyruk her zaman eski=ucuz -> yeni=pahalı sıralı.
    // Kuyruk doluysa (imaginary) en eski/en ucuz teklif iade edilip çıkarılır.
    // Satış her zaman en yeni/en yüksek teklife gider.
    // Tek giriş noktası placeBatchBid; receive/fallback yok, düz ETH transferi revert eder.
    // Teklif: msg.value = unitPrice * quantity (tek adet için quantity = 1, örn. 10 x 20$ = 200$)
    function placeBatchBid(uint256 quantity, uint256 unitPrice) external payable nonReentrant {
        _placeBid(quantity, unitPrice);
    }

    function _placeBid(uint256 quantity, uint256 unitPrice) private {
        require(msg.sender != owner, "Owner cannot bid");
        require(quantity >= 1 && quantity <= MAX_BID_QTY, "qty 1-100");
        require(msg.value == unitPrice * quantity, "value mismatch");
        require(unitPrice >= nextMinBid(), "Bid too low");

        // Yer aç: kuyruk doluysa en eskiyi çıkar (imaginary düşürüldüyse birden fazla)
        address firstRefunded;
        uint256 firstRefund;
        while (bidTail - bidHead >= imaginary) {
            Bid memory old = _bids[bidHead];
            delete _bids[bidHead];
            bidHead += 1;
            uint256 amt = old.unitPrice * old.qty;
            totalEscrow -= amt;
            if (firstRefunded == address(0)) { firstRefunded = old.bidder; firstRefund = amt; }
            _safeTransferETHWithFallback(old.bidder, amt);
            emit BidRefunded(old.bidder, old.unitPrice, old.qty, amt);
        }

        _bids[bidTail] = Bid(msg.sender, unitPrice, quantity);
        bidTail += 1;
        totalEscrow += msg.value;

        emit BidPlaced(msg.sender, msg.value, firstRefunded, firstRefund);
        emit BidQuantity(msg.sender, unitPrice, quantity);
    }

    // Owner: duran tüm teklifleri sahiplerine iade eder ve kuyruğu boşaltır (max 50 iade)
    function flushContract() external onlyOwner nonReentrant {
        uint256 head = bidHead;
        uint256 tail = bidTail;
        require(tail > head, "No bids");

        bidHead = 0;
        bidTail = 0;

        for (uint256 i = head; i < tail; i++) {
            Bid memory b = _bids[i];
            delete _bids[i];
            uint256 amt = b.unitPrice * b.qty;
            totalEscrow -= amt;
            _safeTransferETHWithFallback(b.bidder, amt);
            emit BidRefunded(b.bidder, b.unitPrice, b.qty, amt);
        }
        emit ContractFlushed(tail - head);
    }

    function setImaginary(uint8 v) external onlyOwner {
        require(v >= 1 && v <= MAX_IMAGINARY, "imaginary 1-50");
        emit ImaginaryUpdated(imaginary, v);
        imaginary = v;
    }

    // acceptedPrice: satıcının kabul ettiği (cüzdanda gördüğü) birim fiyat = taban.
    // Arada üstteki teklif dolup fiyat bunun altına düşerse satış revert olur.
    //
    // Fee (toplam %5): %95 satıcı | %1 protokol | %2 daily treasury |
    // %2 diğer aktif bid sahiplerine anında (kilitli tutar ağırlıklı, satışı alan bid hariç).
    // Başka aktif bid yoksa o %2 de treasury'ye gider (%4).
    function sellToHighest(uint256 tokenId, uint256 acceptedPrice) external nonReentrant onlyNFTOwnerWrite(tokenId) {
        require(bidTail > bidHead, "No active bid");
        require(
            nft.getApproved(tokenId) == address(this) || nft.isApprovedForAll(msg.sender, address(this)),
            "Approve token to contract first"
        );

        uint256 topIdx = bidTail - 1;
        uint256 price  = _bids[topIdx].unitPrice;
        address buyer  = _bids[topIdx].bidder;
        require(price >= acceptedPrice, "price below accepted");

        uint256 bidderCut = (price * 200) / 10_000;    // %2

        // Diğer bid'lerin payları (state değişmeden önce hesaplanır)
        (address[] memory rAddr, uint256[] memory rAmt, uint256 distributed) =
            _computeBidRewards(topIdx, price, bidderCut);

        // Önce state (CEI), sonra dış çağrılar
        _consumeTopBid(topIdx, price);
        // treasury: %2 + dağıtılmayan kısım (bid yoksa %2'nin tamamı, varsa yuvarlama tozu)
        poolAccrued += (price * 200) / 10_000 + (bidderCut - distributed);

        nft.transferFrom(msg.sender, buyer, tokenId);

        _safeTransferETHWithFallback(msg.sender, price - (price * 100) / 10_000 - 2 * bidderCut); // %95
        _safeTransferETHWithFallback(owner, (price * 100) / 10_000);              // %1
        _payBidRewards(rAddr, rAmt, tokenId);                                      // %2

        emit SaleSettled(msg.sender, buyer, tokenId, price);
    }

    function _consumeTopBid(uint256 topIdx, uint256 price) private {
        totalEscrow -= price;
        if (_bids[topIdx].qty == 1) {
            delete _bids[topIdx];
            bidTail = topIdx;                    // sıradaki en yüksek teklif öne geçer
            if (bidTail == bidHead) { bidHead = 0; bidTail = 0; } // kuyruk boşaldı, sıfırla
        } else {
            _bids[topIdx].qty -= 1;
        }
    }

    // Satışı alan bid (topIdx) hariç, duran bid'lerin %2'den payı: kilitli tutar ağırlıklı
    function _computeBidRewards(uint256 topIdx, uint256 price, uint256 bidderCut)
        private view returns (address[] memory rAddr, uint256[] memory rAmt, uint256 distributed)
    {
        uint256 others = topIdx - bidHead;
        rAddr = new address[](others);
        rAmt  = new uint256[](others);
        uint256 otherWeight = totalEscrow - price * _bids[topIdx].qty;
        if (otherWeight == 0) return (rAddr, rAmt, 0);
        for (uint256 i = 0; i < others; i++) {
            Bid storage b = _bids[bidHead + i];
            uint256 amt = (bidderCut * (b.unitPrice * b.qty)) / otherWeight;
            rAddr[i] = b.bidder;
            rAmt[i]  = amt;
            distributed += amt;
        }
    }

    function _payBidRewards(address[] memory rAddr, uint256[] memory rAmt, uint256 tokenId) private {
        for (uint256 i = 0; i < rAddr.length; i++) {
            if (rAmt[i] > 0) {
                _safeTransferETHWithFallback(rAddr[i], rAmt[i]);
                emit BidRewardPaid(rAddr[i], tokenId, rAmt[i]);
            }
        }
    }

    function setMinBidIncrementPercentage(uint8 p) external onlyOwner {
        require(p >= 1 && p <= 50, "out of range");
        minBidIncrementPercentage = p;
    }


    function setMinBid(uint256 newMin) external onlyOwner {
        require(newMin > 0, "zero min");
        emit MinBidUpdated(minbidAM, newMin);
        minbidAM = newMin;
    }

    event MinBidUpdated(uint256 oldMin, uint256 newMin);

    function transferOwnership(address newOwner) external onlyOwner {
        require(newOwner != address(0), "zero owner");
        emit OwnershipTransferred(owner, newOwner);
        owner = payable(newOwner);
    }

    event OwnershipTransferred(address indexed oldOwner, address indexed newOwner);


    function sweepERC20(address token, uint256 amt) external onlyOwner nonReentrant {
        require(token != address(0), "zero token");
        require(amt > 0, "zero amount");

        uint256 bal = IERC20Minimal(token).balanceOf(address(this));
        require(bal >= amt, "insufficient token balance");

        (bool ok, bytes memory data) =
            token.call(abi.encodeWithSelector(IERC20Minimal.transfer.selector, owner, amt));
        require(ok && (data.length == 0 || abi.decode(data, (bool))), "sweep fail");
    }

    function sweepETH(uint256 amt) external onlyOwner nonReentrant {
    // Borçlar: havuz (claim edecekler) + aktif teklif (escrow)
    uint256 poolLiab = poolAccrued;
    uint256 cur  = currentEpochStart();
    uint256 snap = poolSnap[cur];
    if (snap > 0) {                                   // snap>0 ⇒ partCount[cur]>0 garanti
        uint256 perShare  = snap / partCount[cur];
        uint256 remaining = snap - perShare * claimedCount[cur];
        poolLiab += remaining;
    }

    uint256 liabilities = poolLiab + totalEscrow;     // <<< duran tüm teklifler korunuyor
    uint256 bal     = address(this).balance;
    uint256 surplus = bal > liabilities ? bal - liabilities : 0;
    require(amt <= surplus, "exceeds surplus");        // <<< sadece serbest fazlalık

    (bool ok, ) = owner.call{value: amt}("");
    require(ok, "sweep fail");
}

    // === Views ===
    function currentEpochStart() public view returns (uint256) {
        uint256 modTime = block.timestamp % rBLOCKS;
        return block.timestamp - modTime;
    }

    function currentEpochId() public view returns (uint256) {
        return currentEpochStart() / rBLOCKS;
    }

    // ===== Bid views =====
    function bidCount() public view returns (uint256) { return bidTail - bidHead; }

    // Eski ABI uyumu: en yüksek (en yeni) teklif
    function activeBidder() public view returns (address) { return bidTail > bidHead ? _bids[bidTail - 1].bidder : address(0); }
    function activebidAM()  public view returns (uint256) { return bidTail > bidHead ? _bids[bidTail - 1].unitPrice : 0; }
    function activeBidQty() public view returns (uint256) { return bidTail > bidHead ? _bids[bidTail - 1].qty : 0; }

    // En yüksek teklif: kim, birim fiyat, kalan adet, bu teklifte kilitli tutar
    function getActiveBid() external view returns (
        address bidder,
        uint256 unitPrice,
        uint256 quantity,
        uint256 escrow
    ) {
        if (bidTail == bidHead) return (address(0), 0, 0, 0);
        Bid storage b = _bids[bidTail - 1];
        return (b.bidder, b.unitPrice, b.qty, b.unitPrice * b.qty);
    }

    // Tüm duran teklifler, en yüksekten en düşüğe. Her satır: {bidder, unitPrice, qty}
    function getAllBids() external view returns (Bid[] memory bids) {
        uint256 n = bidTail - bidHead;
        bids = new Bid[](n);
        for (uint256 i = 0; i < n; i++) {
            bids[i] = _bids[bidTail - 1 - i];
        }
    }

    function nextMinBid() public view returns (uint256) {
        uint256 top = activebidAM();
        return top == 0 ? minbidAM : top + (top * minBidIncrementPercentage) / 100;
    }

    function isSignPhase() public view returns (bool) {
        return (block.timestamp % rBLOCKS) < sDURATION;
    }

    function epochShare(uint256 epochStart) public view returns (uint256) {
        uint256 n = partCount[epochStart];
        return n == 0 ? 0 : poolSnap[epochStart] / n;
    }

    function isTokenSigned(uint256 epochStart, uint256 tokenId) public view returns (bool) {
        bytes32 k = keccak256(abi.encodePacked("T", epochStart, tokenId));
        return _signed[k];
    }

    function isTokenClaimed(uint256 epochStart, uint256 tokenId) public view returns (bool) {
        bytes32 k = keccak256(abi.encodePacked("C", epochStart, tokenId));
        return _claimed[k];
    }
    function getPhaseInfo() external view returns (
            string memory currentPhase,
            uint256 eid,
            uint256 elapsed,
            uint256 remaining
        ) {
            uint256 mod = block.timestamp % rBLOCKS;
            eid = epochId; // kontrattaki gerçek epoch sayacı
            if (mod < sDURATION) {
                currentPhase = "SIGN";
                elapsed = mod;
                remaining = sDURATION - mod;
            } else {
                currentPhase = "CLAIM";
                elapsed = mod - sDURATION;
                remaining = rBLOCKS - mod;
            }
    }
}