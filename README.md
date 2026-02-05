# Base Token Sniper Bot

Telegram channel bot that detects new token launches on Base blockchain with quality filters.

## Features

- Monitors Base blockchain for new token deployments
- Tracks UniswapV2 and V3 pair creations
- Filters by minimum liquidity (1 ETH default)
- Requires 10+ unique buyers spending >$10 each
- Verifies single seed wallet LP provision
- Detects LP lock events
- Clean Telegram channel notifications

## Alert Criteria

All conditions must be met before alerting:

1. New token deployed on Base
2. Minimum 1 ETH starting liquidity
3. At least 10 unique wallets have bought
4. Each buyer spent minimum $10
5. Liquidity provided by single seed wallet

## Setup

### 1. Create Telegram Bot & Channel

1. Message [@BotFather](https://t.me/BotFather) on Telegram
2. Send `/newbot` and follow prompts
3. Save the bot token
4. Create a new channel
5. Add your bot as admin to the channel
6. Get channel ID:
   - For public channels: `@channelname`
   - For private channels: Forward a message to [@userinfobot](https://t.me/userinfobot)

### 2. Install Dependencies

```bash
cd token-sniper-bot
npm install
```

### 3. Configure Environment

```bash
cp .env.example .env
```

Edit `.env`:

```env
BOT_TOKEN=your_telegram_bot_token
CHANNEL_ID=@your_channel_or_-100xxxxxxxxxx
BASE_RPC_URL=https://mainnet.base.org

# Optional: Adjust thresholds
MIN_LIQUIDITY_ETH=1
MIN_UNIQUE_BUYERS=10
MIN_BUY_AMOUNT_USD=10
```

### 4. Run the Bot

```bash
npm start
```

For development with auto-restart:

```bash
npm run dev
```

## Message Format

### New Token Alert

```
New Token Detected!

Ticker: $SYMBOL
Market Cap: $X,XXX
LP: X.XX ETH
LP Lock: YES/NO
Time Since Deploy: X mins, Y seconds

Contract: 0x...
BaseScan: https://basescan.org/token/0x...
```

### LP Lock Alert

```
LP Locked!

Ticker: $SYMBOL
LP: X.XX ETH
LP Lock: YES

Contract: 0x...
BaseScan: https://basescan.org/token/0x...
```

## RPC Recommendations

For production use, consider premium RPC providers:

- [Alchemy](https://alchemy.com) - Free tier available
- [QuickNode](https://quicknode.com)
- [Infura](https://infura.io)

The default Base public RPC may have rate limits.

## Architecture

```
src/
├── index.js           # Main entry, orchestration
├── tokenDetector.js   # Monitors new pair creations
├── liquidityTracker.js # Tracks LP amounts and locks
├── buyerAnalyzer.js   # Counts qualified buyers
└── channelBot.js      # Telegram channel posting
```

## Known LP Lockers

The bot monitors these locker contracts:

- UNCX
- Team Finance
- PinkLock
- Mudra
- Dead address (burns)

## Disclaimer

This bot is for informational purposes only. Always DYOR before trading. New tokens carry significant risk.
