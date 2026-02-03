require('dotenv').config();
const { ethers } = require('ethers');
const TokenDetector = require('./tokenDetector');
const LiquidityTracker = require('./liquidityTracker');
const BuyerAnalyzer = require('./buyerAnalyzer');
const ChannelBot = require('./channelBot');

const config = {
  botToken: process.env.BOT_TOKEN,
  channelId: process.env.CHANNEL_ID,
  rpcUrl: process.env.BASE_RPC_URL || 'https://mainnet.base.org',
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

class TokenSniperBot {
  constructor() {
    this.provider = new ethers.JsonRpcProvider(config.rpcUrl);
    this.detector = new TokenDetector(this.provider);
    this.liquidityTracker = new LiquidityTracker(this.provider);
    this.buyerAnalyzer = new BuyerAnalyzer(this.provider, config.minBuyAmountUsd, config.minUniqueBuyers);
    this.bot = new ChannelBot(config.botToken, config.channelId);
  }

  async start() {
    console.log('========================================');
    console.log('   Base Token Sniper Bot');
    console.log('========================================');
    console.log(`Min LP: ${config.minLiquidityEth} ETH`);
    console.log(`Min Buyers: ${config.minUniqueBuyers} (>$${config.minBuyAmountUsd})`);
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
        });

        // Start tracking buyers
        await this.buyerAnalyzer.startTracking(token.address, pairAddress);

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

      const liquidityEth = await this.liquidityTracker.getLiquidityEth(pairAddress);
      const marketCap = liquidityEth * 2 * this.buyerAnalyzer.ethPriceUsd;

      await this.bot.sendNewTokenAlert({
        symbol: tokenData.symbol,
        marketCap,
        liquidityEth,
        lpLocked: false,
        deployTimestamp: tokenData.deployTimestamp,
        contractAddress: tokenData.address,
      });

      alertedTokens.add(tokenKey);
    });
  }
}

process.on('SIGINT', () => {
  console.log('\n[BOT] Shutting down...');
  process.exit(0);
});

process.on('uncaughtException', (error) => {
  console.error('[FATAL]', error.message);
});

process.on('unhandledRejection', (error) => {
  console.error('[REJECT]', error.message);
});

const bot = new TokenSniperBot();
bot.start().catch((error) => {
  console.error('[FATAL]', error.message);
  process.exit(1);
});
