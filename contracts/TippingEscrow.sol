// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

contract TippingEscrow is ReentrancyGuard {
    struct Tip {
        address sender;
        address creator;
        uint256 amount;
        uint256 createdAt;
        bool processed; // true jika sudah diambil atau di-refund
    }

    IERC20 public immutable token;
    uint256 public constant EXPIRATION_TIME = 24 hours;
    uint256 public tipCounter;

    mapping(uint256 => Tip) public tips;
    mapping(address => uint256[]) public tipsByCreator;

    event TipSent(
        uint256 indexed tipId,
        address indexed sender,
        address indexed creator,
        uint256 amount
    );
    event TipClaimed(
        uint256 indexed tipId,
        address indexed creator,
        uint256 amount
    );
    event TipRefunded(
        uint256 indexed tipId,
        address indexed sender,
        uint256 amount
    );

    constructor(address _token) {
        token = IERC20(_token);
    }

    // User mengirim tip ke creator
    function sendTip(address _creator, uint256 _amount) external nonReentrant {
        require(_amount > 0, "Tip harus lebih dari 0");
        require(_creator != address(0), "Alamat creator tidak valid");
        require(
            _creator != msg.sender,
            "Tidak bisa memberi tip ke diri sendiri"
        );

        bool success = token.transferFrom(msg.sender, address(this), _amount);
        require(success, "Transfer token gagal");

        tips[tipCounter] = Tip({
            sender: msg.sender,
            creator: _creator,
            amount: _amount,
            createdAt: block.timestamp,
            processed: false
        });

        tipsByCreator[_creator].push(tipCounter);

        emit TipSent(tipCounter, msg.sender, _creator, _amount);
        tipCounter++;
    }

    // Creator mengambil tip (sebelum 24 jam)
    function claimTip(uint256 _tipId) external nonReentrant {
        Tip storage tip = tips[_tipId];

        require(msg.sender == tip.creator, "Hanya creator yang bisa ambil");
        require(!tip.processed, "Tip sudah diproses");
        require(
            block.timestamp <= tip.createdAt + EXPIRATION_TIME,
            "Waktu klaim sudah habis"
        );

        tip.processed = true;
        require(
            token.transfer(tip.creator, tip.amount),
            "Transfer ke creator gagal"
        );

        emit TipClaimed(_tipId, tip.creator, tip.amount);
    }

    // User (follower) mengambil kembali uangnya jika sudah lewat 24 jam
    function requestRefund(uint256 _tipId) external nonReentrant {
        Tip storage tip = tips[_tipId];

        require(!tip.processed, "Tip sudah diproses");
        require(
            block.timestamp > tip.createdAt + EXPIRATION_TIME,
            "Belum lewat 24 jam"
        );

        tip.processed = true;
        require(token.transfer(tip.sender, tip.amount), "Refund gagal");

        emit TipRefunded(_tipId, tip.sender, tip.amount);
    }

    function getTipsByCreator(
        address _creator
    ) external view returns (uint256[] memory) {
        return tipsByCreator[_creator];
    }
}
