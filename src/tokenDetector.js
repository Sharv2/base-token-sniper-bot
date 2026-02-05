const { ethers } = require('ethers');

// Base Uniswap V2 Factory
const UNISWAP_V2_FACTORY = '0x8909Dc15e40173Ff4699343b6eB8132c65e18eC6';
// WETH on Base
const WETH_ADDRESS = '0x4200000000000000000000000000000000000006';

const PAIR_CREATED_TOPIC = ethers.id('PairCreated(address,address,address,uint256)');

const ERC20_ABI = [
  'function name() view returns (string)',
  'function symbol() view returns (string)',
  'function decimals() view returns (uint8)',
  'function totalSupply() view returns (uint256)',
];

class TokenDetector {
  constructor(provider) {
    this.provider = provider;
    this.detectedTokens = new Map();
    this.processedPairs = new Set();
    this.listeners = [];
    this.lastBlock = 0;
    this.polling = false;
    this.pollInterval = null;
    this.consecutiveErrors = 0;
    this.MAX_CONSECUTIVE_ERRORS = 5;
  }

  // REL-01: Cleanup old entries to prevent memory leaks
  cleanupOldEntries() {
    // Keep processedPairs from growing too large
    if (this.processedPairs.size > 5000) {
      const toKeep = Array.from(this.processedPairs).slice(-2500);
      this.processedPairs = new Set(toKeep);
      console.log('[DETECTOR] Trimmed processedPairs to 2500');
    }
    // Keep detectedTokens from growing too large
    if (this.detectedTokens.size > 500) {
      const entries = Array.from(this.detectedTokens.entries());
      const toKeep = entries.slice(-250);
      this.detectedTokens = new Map(toKeep);
      console.log('[DETECTOR] Trimmed detectedTokens to 250');
    }
  }

  onNewToken(callback) {
    this.listeners.push(callback);
  }

  emit(eventData) {
    this.listeners.forEach(cb => cb(eventData));
  }

  async getTokenInfo(tokenAddress) {
    try {
      const token = new ethers.Contract(tokenAddress, ERC20_ABI, this.provider);

      // Try to get symbol with retry
      let symbol = '???';
      for (let i = 0; i < 3; i++) {
        try {
          symbol = await token.symbol();
          if (symbol && symbol !== '???') break;
        } catch (e) {
          if (i < 2) await this.delay(500); // Wait before retry
        }
      }

      const [name, decimals, totalSupply] = await Promise.all([
        token.name().catch(() => 'Unknown'),
        token.decimals().catch(() => 18),
        token.totalSupply().catch(() => 0n),
      ]);

      return { name, symbol, decimals, totalSupply };
    } catch (error) {
      return { name: 'Unknown', symbol: '???', decimals: 18, totalSupply: 0n };
    }
  }

  async startMonitoring() {
    console.log('[DETECTOR] Starting token detection on Base (polling mode)...');

    try {
      this.lastBlock = await this.provider.getBlockNumber();
    } catch {
      this.lastBlock = 0;
    }

    this.polling = true;

    // Poll every 10 seconds to avoid rate limits
    this.pollInterval = setInterval(() => this.pollForNewPairs(), 10000);

    console.log('[DETECTOR] Monitoring V2 factory (10s interval)...');
  }

  async pollForNewPairs() {
    if (!this.polling) return;

    try {
      const currentBlock = await this.provider.getBlockNumber();

      // Ensure valid block range
      if (currentBlock <= this.lastBlock) {
        return;
      }

      // Limit range to avoid large queries
      const fromBlock = this.lastBlock + 1;
      const toBlock = Math.min(currentBlock, fromBlock + 50);

      // Query V2 PairCreated events only (skip V3 to reduce calls)
      const logs = await this.provider.getLogs({
        address: UNISWAP_V2_FACTORY,
        topics: [PAIR_CREATED_TOPIC],
        fromBlock,
        toBlock,
      });

      this.lastBlock = toBlock;

      // Process each log with delay
      for (const log of logs) {
        await this.processV2PairCreated(log);
        await this.delay(500); // 500ms delay between processing
      }
    // Reset error count on success
      this.consecutiveErrors = 0;

      // Periodic cleanup
      if (Math.random() < 0.1) { // ~10% of polls
        this.cleanupOldEntries();
      }
    } catch (error) {
      this.consecutiveErrors++;
      const errMsg = error.message?.slice(0, 50) || 'Unknown error';

      // REL-02 & REL-03: Better error handling with reconnection hints
      if (this.consecutiveErrors >= this.MAX_CONSECUTIVE_ERRORS) {
        console.error(`[DETECTOR] ${this.consecutiveErrors} consecutive errors - RPC may be down: ${errMsg}`);
        // Reset lastBlock to retry from current
        try {
          this.lastBlock = await this.provider.getBlockNumber() - 10;
          this.consecutiveErrors = 0;
          console.log('[DETECTOR] Reset block pointer, continuing...');
        } catch {
          console.error('[DETECTOR] Failed to reset, will retry next poll');
        }
      } else if (!errMsg.includes('rate limit')) {
        console.error(`[DETECTOR] Poll error (${this.consecutiveErrors}/${this.MAX_CONSECUTIVE_ERRORS}): ${errMsg}`);
      }
    }
  }

  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  async processV2PairCreated(log) {
    try {
      // Skip if already processed
      const logKey = `${log.transactionHash}-${log.logIndex}`;
      if (this.processedPairs.has(logKey)) return;
      this.processedPairs.add(logKey);

      const iface = new ethers.Interface([
        'event PairCreated(address indexed token0, address indexed token1, address pair, uint256)',
      ]);
      const decoded = iface.parseLog({ topics: log.topics, data: log.data });

      const token0 = decoded.args[0];
      const token1 = decoded.args[1];
      const pairAddress = decoded.args[2];

      const tokenAddress = token0.toLowerCase() === WETH_ADDRESS.toLowerCase() ? token1 : token0;
      const isWethPair =
        token0.toLowerCase() === WETH_ADDRESS.toLowerCase() ||
        token1.toLowerCase() === WETH_ADDRESS.toLowerCase();

      if (!isWethPair) return;
      if (this.detectedTokens.has(tokenAddress.toLowerCase())) return;

      console.log(`[DETECTOR] V2 Pair created: ${pairAddress.slice(0, 20)}...`);

      const tokenInfo = await this.getTokenInfo(tokenAddress);

      this.detectedTokens.set(tokenAddress.toLowerCase(), {
        address: tokenAddress,
        pairAddress,
        pairType: 'V2',
        ...tokenInfo,
        deployTimestamp: Date.now(),
        deployBlock: log.blockNumber,
      });

      this.emit({
        type: 'NEW_TOKEN',
        token: this.detectedTokens.get(tokenAddress.toLowerCase()),
        pairAddress,
      });
    } catch (error) {
      // Silently ignore processing errors
    }
  }

  getTrackedToken(address) {
    return this.detectedTokens.get(address.toLowerCase());
  }

  stopMonitoring() {
    this.polling = false;
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
    }
    console.log('[DETECTOR] Stopped monitoring');
  }
}

module.exports = TokenDetector;
module.exports.WETH_ADDRESS = WETH_ADDRESS;
