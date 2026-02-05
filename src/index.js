require('dotenv').config();
const { ethers } = require('ethers');
const TokenDetector = require('./tokenDetector');
const LiquidityTracker = require('./liquidityTracker');
const BuyerAnalyzer = require('./buyerAnalyzer');
const SecurityAnalyzer = require('./securityAnalyzer');
const ChannelBot = require('./channelBot');

const config = {
  botToken: process.env.BOT_TOKEN,
  channelId: process.env.CHANNEL_ID,
  rpcUrl: process.env.BASE_RPC_URL || 'https://mainnet.base.org',
  basescanApiKey: process.env.BASESCAN_API_KEY || '',
  minLiquidityEth: parseFloat(process.env.MIN_LIQUIDITY_ETH || '1'),
  minUniqueBuyers: parseInt(process.env.MIN_UNIQUE_BUYERS || '10'),
  minBuyAmountUsd: parseFloat(process.env.MIN_BUY_AMOUNT_USD || '10'),
};

if (!config.botToken || !config.channelId) {
  console.error('[ERROR] BOT_TOKEN and CHANNEL_ID required in .env');
  process.exit(1);
}

const pendingTokens = new Map();
const alertedTokens = new Set();
const TOKEN_EXPIRY_MS = 60 * 60 * 1000; // 1 hour

// REL-01: Cleanup old entries to prevent memory leaks
function cleanupMaps() {
  const now = Date.now();
  let pendingCleaned = 0;

  for (const [addr, data] of pendingTokens) {
    if (data.timestamp && now - data.timestamp > TOKEN_EXPIRY_MS) {
      pendingTokens.delete(addr);
      alertedTokens.delete(addr); // Also remove from alerted
      pendingCleaned++;
    }
  }

  // Cap alertedTokens size
  if (alertedTokens.size > 1000) {
    const toRemove = alertedTokens.size - 500;
    const iterator = alertedTokens.values();
    for (let i = 0; i < toRemove; i++) {
      alertedTokens.delete(iterator.next().value);
    }
    console.log(`[CLEANUP] Trimmed alertedTokens to 500`);
  }

  if (pendingCleaned > 0) {
    console.log(`[CLEANUP] Removed ${pendingCleaned} old pending tokens`);
  }
}

// Run cleanup every 10 minutes
setInterval(cleanupMaps, 10 * 60 * 1000);

class TokenSniperBot {
  constructor() {
    this.provider = new ethers.JsonRpcProvider(config.rpcUrl);
    this.detector = new TokenDetector(this.provider);
    this.liquidityTracker = new LiquidityTracker(this.provider);
    this.buyerAnalyzer = new BuyerAnalyzer(this.provider, config.minBuyAmountUsd, config.minUniqueBuyers);
    this.securityAnalyzer = new SecurityAnalyzer(this.provider, config.basescanApiKey);
    this.bot = new ChannelBot(config.botToken, config.channelId);
  }

  async start() {
    console.log('========================================');
    console.log('   Base Token Sniper Bot v2.0');
    console.log('========================================');
    console.log(`Min LP: ${config.minLiquidityEth} ETH`);
    console.log(`Min Buyers: ${config.minUniqueBuyers} (>$${config.minBuyAmountUsd})`);
    console.log('Security Analysis: ENABLED');
    console.log('========================================\n');

    const connected = await this.bot.testConnection();
    if (!connected) {
      console.error('[ERROR] Telegram connection failed');
      process.exit(1);
    }

    await this.bot.sendStartupMessage();
    await this.buyerAnalyzer.updateEthPrice();

    // Update price every 5 minutes
    setInterval(() => this.buyerAnalyzer.updateEthPrice(), 300000);

    this.setupEventHandlers();
    await this.detector.startMonitoring();

    console.log('[BOT] Running...\n');
  }

  async sendImmediateAlert(tokenAddress, pairAddress, tokenData, liquidityEth) {
    const tokenKey = tokenAddress.toLowerCase();
    if (alertedTokens.has(tokenKey)) return;

    console.log(`[ANALYZE] Running security checks for ${tokenData.symbol}...`);

    const [lpLockStatus, securityAnalysis, holderAnalysis] = await Promise.all([
      this.liquidityTracker.isLpLocked(pairAddress).catch(() => null),
      this.securityAnalyzer.analyzeToken(tokenAddress).catch(() => null),
      this.securityAnalyzer.analyzeHolders(tokenAddress).catch(() => null),
    ]);

    const marketCap = liquidityEth * 2 * this.buyerAnalyzer.ethPriceUsd;

    await this.bot.sendNewTokenAlert({
      symbol: tokenData.symbol,
      marketCap,
      liquidityEth,
      lpLockStatus,
      deployTimestamp: tokenData.deployTimestamp || Date.now(),
      contractAddress: tokenAddress,
      securityAnalysis,
      holderAnalysis,
    });

    alertedTokens.add(tokenKey);
  }

  setupEventHandlers() {
    this.detector.onNewToken(async (event) => {
      try {
        const { token, pairAddress } = event;
        console.log(`\n[NEW] ${token.symbol} (${token.address.slice(0, 12)}...)`);

        // Check liquidity
        const liquidityEth = await this.liquidityTracker.getLiquidityEth(pairAddress);
        console.log(`[LP] ${liquidityEth.toFixed(2)} ETH`);

        if (liquidityEth < config.minLiquidityEth) {
          console.log(`[SKIP] LP < ${config.minLiquidityEth} ETH`);
          return;
        }

        // Track this token
        pendingTokens.set(token.address.toLowerCase(), {
          ...token,
          liquidityEth,
          pairAddress,
          timestamp: Date.now(), // For cleanup tracking
        });

        // If MIN_UNIQUE_BUYERS is 0, alert immediately without waiting for buyers
        if (config.minUniqueBuyers === 0) {
          console.log(`[ALERT] Immediate alert (0 buyer threshold) for ${token.symbol}`);
          await this.sendImmediateAlert(token.address, pairAddress, token, liquidityEth);
        } else {
          // Start tracking buyers
          await this.buyerAnalyzer.startTracking(token.address, pairAddress);
        }

      } catch (error) {
        console.error(`[ERROR] ${error.message?.slice(0, 40)}`);
      }
    });

    this.buyerAnalyzer.onThresholdMet(async (event) => {
      const { tokenAddress, pairAddress } = event;
      const tokenKey = tokenAddress.toLowerCase();

      if (alertedTokens.has(tokenKey)) return;

      const tokenData = pendingTokens.get(tokenKey);
      if (!tokenData) return;

      console.log(`[ANALYZE] Running security checks for ${tokenData.symbol}...`);

      // Gather all analysis data in parallel
      const [liquidityEth, lpLockStatus, securityAnalysis, holderAnalysis] = await Promise.all([
        this.liquidityTracker.getLiquidityEth(pairAddress),
        this.liquidityTracker.isLpLocked(pairAddress).catch(() => null),
        this.securityAnalyzer.analyzeToken(tokenAddress).catch(() => null),
        this.securityAnalyzer.analyzeHolders(tokenAddress).catch(() => null),
      ]);

      const marketCap = liquidityEth * 2 * this.buyerAnalyzer.ethPriceUsd;

      // Log analysis results
      if (securityAnalysis) {
        console.log(`[SECURITY] Risk: ${securityAnalysis.honeypotRisk}, Verified: ${securityAnalysis.isVerified}`);
      }
      if (holderAnalysis) {
        console.log(`[HOLDERS] Concentration: ${holderAnalysis.concentrationRisk}`);
      }
      if (lpLockStatus) {
        console.log(`[LP LOCK] ${lpLockStatus.isLocked ? 'LOCKED' : 'UNLOCKED'} (${lpLockStatus.lockedPercent.toFixed(0)}%)`);
      }

      await this.bot.sendNewTokenAlert({
        symbol: tokenData.symbol,
        marketCap,
        liquidityEth,
        lpLockStatus,
        deployTimestamp: tokenData.deployTimestamp,
        contractAddress: tokenData.address,
        securityAnalysis,
        holderAnalysis,
      });

      alertedTokens.add(tokenKey);
    });
  }
}

// REL-03: Improved error handling with timestamps
function logError(type, error) {
  const timestamp = new Date().toISOString();
  const message = error?.message || String(error);
  const stack = error?.stack?.split('\n').slice(0, 3).join('\n') || '';
  console.error(`[${timestamp}] [${type}] ${message}`);
  if (stack && type === 'FATAL') {
    console.error(stack);
  }
}

process.on('SIGINT', () => {
  console.log(`\n[${new Date().toISOString()}] [BOT] Shutting down gracefully...`);
  process.exit(0);
});

process.on('uncaughtException', (error) => {
  logError('FATAL', error);
  // Don't exit - try to keep running
});

process.on('unhandledRejection', (error) => {
  logError('REJECT', error);
  // Don't exit - try to keep running
});

const bot = new TokenSniperBot();
bot.start().catch((error) => {
  console.error('[FATAL]', error.message);
  process.exit(1);
});
