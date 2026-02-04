const { ethers } = require('ethers');
const { WETH_ADDRESS } = require('./tokenDetector');

const SWAP_TOPIC = ethers.id('Swap(address,uint256,uint256,uint256,uint256,address)');

class BuyerAnalyzer {
  constructor(provider, minBuyAmountUsd = 10, minUniqueBuyers = 10) {
    this.provider = provider;
    this.minBuyAmountUsd = minBuyAmountUsd;
    this.minUniqueBuyers = minUniqueBuyers;
    this.ethPriceUsd = 2500;
    this.trackedTokens = new Map();
    this.listeners = [];
    this.pollInterval = null;
    this.cleanupInterval = null;
    this.TOKEN_EXPIRY_MS = 60 * 60 * 1000; // 1 hour
  }

  // REL-01: Cleanup old tokens to prevent memory leaks
  startCleanupTimer() {
    if (this.cleanupInterval) return;
    this.cleanupInterval = setInterval(() => this.cleanupOldTokens(), 5 * 60 * 1000); // Every 5 mins
  }

  cleanupOldTokens() {
    const now = Date.now();
    let cleaned = 0;
    for (const [addr, data] of this.trackedTokens) {
      // Remove if threshold met or older than expiry time
      if (data.thresholdMet || (data.startTime && now - data.startTime > this.TOKEN_EXPIRY_MS)) {
        this.trackedTokens.delete(addr);
        cleaned++;
      }
    }
    if (cleaned > 0) {
      console.log(`[CLEANUP] Removed ${cleaned} old tokens, ${this.trackedTokens.size} still tracked`);
    }
  }

  onThresholdMet(callback) {
    this.listeners.push(callback);
  }

  emit(data) {
    this.listeners.forEach(cb => cb(data));
  }

  async updateEthPrice() {
    try {
      const priceFeed = new ethers.Contract(
        '0x71041dddad3595F9CEd3DcCFBe3D1F4b0a16Bb70',
        ['function latestRoundData() view returns (uint80, int256, uint256, uint256, uint80)'],
        this.provider
      );
      const [, price] = await priceFeed.latestRoundData();
      this.ethPriceUsd = Number(price) / 1e8;
      console.log(`[PRICE] ETH: $${this.ethPriceUsd.toFixed(0)}`);
    } catch {
      // Use fallback price silently
    }
  }

  async startTracking(tokenAddress, pairAddress) {
    if (this.trackedTokens.has(tokenAddress.toLowerCase())) return;

    console.log(`[BUYERS] Tracking ${tokenAddress.slice(0, 10)}...`);

    let isToken0Weth = false;
    try {
      const pair = new ethers.Contract(
        pairAddress,
        ['function token0() view returns (address)'],
        this.provider
      );
      const token0 = await pair.token0();
      isToken0Weth = token0.toLowerCase() === WETH_ADDRESS.toLowerCase();
    } catch {
      // Default assumption
    }

    const tokenData = {
      address: tokenAddress,
      pairAddress,
      isToken0Weth,
      buyers: new Map(),
      qualifiedBuyers: 0,
      thresholdMet: false,
      lastCheckedBlock: 0,
      startTime: Date.now(), // For cleanup tracking
    };

    try {
      tokenData.lastCheckedBlock = await this.provider.getBlockNumber();
    } catch {
      tokenData.lastCheckedBlock = 0;
    }

    this.trackedTokens.set(tokenAddress.toLowerCase(), tokenData);

    // Start polling if not already
    if (!this.pollInterval) {
      this.pollInterval = setInterval(() => this.pollForSwaps(), 15000);
      this.startCleanupTimer(); // REL-01: Start cleanup timer
    }
  }

  async pollForSwaps() {
    for (const [tokenAddr, data] of this.trackedTokens) {
      if (data.thresholdMet) continue;

      try {
        const currentBlock = await this.provider.getBlockNumber();
        if (currentBlock <= data.lastCheckedBlock) continue;

        const fromBlock = data.lastCheckedBlock + 1;
        const toBlock = Math.min(currentBlock, fromBlock + 100);

        const logs = await this.provider.getLogs({
          address: data.pairAddress,
          topics: [SWAP_TOPIC],
          fromBlock,
          toBlock,
        });

        data.lastCheckedBlock = toBlock;

        for (const log of logs) {
          this.processSwapLog(tokenAddr, log, data.isToken0Weth);
        }
      } catch {
        // Silently handle errors
      }

      // Delay between tokens
      await new Promise(r => setTimeout(r, 1000));
    }
  }

  processSwapLog(tokenAddress, log, isToken0Weth) {
    try {
      const iface = new ethers.Interface([
        'event Swap(address indexed sender, uint256 amount0In, uint256 amount1In, uint256 amount0Out, uint256 amount1Out, address indexed to)',
      ]);
      const decoded = iface.parseLog({ topics: log.topics, data: log.data });

      const amount0In = decoded.args[1];
      const amount1In = decoded.args[2];
      const amount0Out = decoded.args[3];
      const amount1Out = decoded.args[4];
      const to = decoded.args[5];

      const ethIn = isToken0Weth ? amount0In : amount1In;
      const tokenOut = isToken0Weth ? amount1Out : amount0Out;

      if (ethIn > 0n && tokenOut > 0n) {
        this.recordBuy(tokenAddress, to, ethIn);
      }
    } catch {
      // Ignore decode errors
    }
  }

  recordBuy(tokenAddress, buyer, ethAmount) {
    const data = this.trackedTokens.get(tokenAddress.toLowerCase());
    if (!data) return;

    const buyerLower = buyer.toLowerCase();
    const ethValue = parseFloat(ethers.formatEther(ethAmount));
    const usdValue = ethValue * this.ethPriceUsd;

    const currentSpent = data.buyers.get(buyerLower) || 0;
    const newTotal = currentSpent + usdValue;
    data.buyers.set(buyerLower, newTotal);

    const wasQualified = currentSpent >= this.minBuyAmountUsd;
    const nowQualified = newTotal >= this.minBuyAmountUsd;

    if (!wasQualified && nowQualified) {
      data.qualifiedBuyers++;
      console.log(`[BUYERS] #${data.qualifiedBuyers} qualified ($${newTotal.toFixed(0)})`);
    }

    if (data.qualifiedBuyers >= this.minUniqueBuyers && !data.thresholdMet) {
      data.thresholdMet = true;
      console.log(`[BUYERS] THRESHOLD MET! ${data.qualifiedBuyers} buyers`);

      this.emit({
        tokenAddress,
        pairAddress: data.pairAddress,
        qualifiedBuyers: data.qualifiedBuyers,
        totalBuyers: data.buyers.size,
      });
    }
  }

  getBuyerStats(tokenAddress) {
    const data = this.trackedTokens.get(tokenAddress.toLowerCase());
    if (!data) return null;

    return {
      totalBuyers: data.buyers.size,
      qualifiedBuyers: data.qualifiedBuyers,
      thresholdMet: data.thresholdMet,
    };
  }

  stopTracking(tokenAddress) {
    this.trackedTokens.delete(tokenAddress.toLowerCase());
  }
}

module.exports = BuyerAnalyzer;
