# Token Sniper Bot - Project Structure

## Directory Layout

```
token-sniper-bot/
|-- .env.example              # Environment variable template
|-- .gitignore                # Git ignore rules
|-- package.json              # Project manifest and dependencies
|-- README.md                 # Project documentation
|-- node_modules/             # Installed dependencies (gitignored)
|-- src/                      # Source code directory
|   |-- index.js              # Main entry point and orchestrator
|   |-- tokenDetector.js      # Blockchain pair detection
|   |-- liquidityTracker.js   # Liquidity monitoring
|   |-- buyerAnalyzer.js      # Buyer qualification tracking
|   |-- channelBot.js         # Telegram channel integration
|-- .planning/                # Planning and documentation
    |-- codebase/
        |-- ARCHITECTURE.md   # Architecture documentation
        |-- STRUCTURE.md      # This file
```

---

## Key File Locations

### Entry Point
| File | Purpose |
|------|---------|
| `src/index.js` | Application entry point, TokenSniperBot class |

### Core Modules
| File | Purpose |
|------|---------|
| `src/tokenDetector.js` | Monitors Uniswap V2 Factory for new pair creations |
| `src/liquidityTracker.js` | Queries pair contracts for ETH liquidity reserves |
| `src/buyerAnalyzer.js` | Tracks swap events and counts qualified buyers |
| `src/channelBot.js` | Telegram bot wrapper for channel notifications |

### Configuration
| File | Purpose |
|------|---------|
| `.env.example` | Template for required environment variables |
| `package.json` | NPM dependencies and scripts |

### Documentation
| File | Purpose |
|------|---------|
| `README.md` | Setup instructions and usage guide |

---

## Module Organization

### `src/index.js` - Main Orchestrator
**Exports**: None (entry point)
**Class**: `TokenSniperBot`
**Responsibilities**:
- Load and validate configuration from environment
- Instantiate all component classes
- Wire event handlers between components
- Start monitoring loops
- Manage shared state (`pendingTokens`, `alertedTokens`)

**Key Methods**:
- `constructor()` - Initialize provider and components
- `start()` - Boot sequence: connect, configure, start monitoring
- `setupEventHandlers()` - Wire component events together

---

### `src/tokenDetector.js` - Pair Detection
**Exports**: `TokenDetector` class, `WETH_ADDRESS` constant
**Dependencies**: `ethers`
**Responsibilities**:
- Poll Uniswap V2 Factory for `PairCreated` events
- Extract token addresses from new WETH pairs
- Fetch ERC20 metadata (name, symbol, decimals, totalSupply)
- Emit new token events to registered listeners

**Key Methods**:
- `onNewToken(callback)` - Register listener for new token events
- `startMonitoring()` - Begin polling loop
- `pollForNewPairs()` - Query blockchain for new pairs
- `processV2PairCreated(log)` - Parse and emit pair creation events
- `getTokenInfo(address)` - Fetch ERC20 contract metadata
- `stopMonitoring()` - Halt polling loop

**Constants**:
- `UNISWAP_V2_FACTORY`: `0x8909Dc15e40173Ff4699343b6eB8132c65e18eC6`
- `WETH_ADDRESS`: `0x4200000000000000000000000000000000000006`

---

### `src/liquidityTracker.js` - Liquidity Monitoring
**Exports**: `LiquidityTracker` class
**Dependencies**: `ethers`, `tokenDetector` (for WETH_ADDRESS)
**Responsibilities**:
- Query Uniswap V2 pair reserves
- Calculate ETH liquidity amounts
- Stub methods for LP lock detection (simplified)

**Key Methods**:
- `getLiquidityEth(pairAddress)` - Get WETH reserve amount
- `checkSingleSeedWallet(pairAddress)` - Stub: always returns true
- `isLpLocked(pairAddress)` - Stub: returns false
- `startMonitoringLpLock(tokenAddress, pairAddress)` - Stub
- `onLpLock(callback)` - Register LP lock listener

---

### `src/buyerAnalyzer.js` - Buyer Qualification
**Exports**: `BuyerAnalyzer` class
**Dependencies**: `ethers`, `tokenDetector` (for WETH_ADDRESS)
**Responsibilities**:
- Track swap events on token pairs
- Calculate USD value of buys using ETH price
- Count wallets exceeding minimum spend threshold
- Emit threshold-met events when 10+ qualified buyers

**Key Methods**:
- `onThresholdMet(callback)` - Register listener for threshold events
- `updateEthPrice()` - Fetch ETH/USD from Chainlink oracle
- `startTracking(tokenAddress, pairAddress)` - Begin monitoring swaps
- `pollForSwaps()` - Query pair for Swap events
- `processSwapLog(tokenAddress, log, isToken0Weth)` - Parse swap details
- `recordBuy(tokenAddress, buyer, ethAmount)` - Track buyer spending
- `getBuyerStats(tokenAddress)` - Get current buyer counts
- `stopTracking(tokenAddress)` - Stop monitoring token

**Constants**:
- Chainlink ETH/USD feed: `0x71041dddad3595F9CEd3DcCFBe3D1F4b0a16Bb70`

---

### `src/channelBot.js` - Telegram Integration
**Exports**: `ChannelBot` class
**Dependencies**: `node-telegram-bot-api`
**Responsibilities**:
- Connect to Telegram Bot API
- Format token alert messages
- Send messages to configured channel

**Key Methods**:
- `testConnection()` - Verify bot credentials work
- `sendStartupMessage()` - Announce bot is online
- `sendNewTokenAlert(tokenData)` - Post new token notification
- `sendLpLockAlert(tokenData)` - Post LP lock notification
- `buildMessage(tokenData)` - Format new token message
- `buildLpLockMessage(tokenData)` - Format LP lock message
- `formatNumber(num)` - Human-readable number formatting
- `formatTime(timestamp)` - Time elapsed formatting

---

## Dependencies

### Production Dependencies (from `package.json`)
| Package | Version | Purpose |
|---------|---------|---------|
| `ethers` | ^6.9.0 | Ethereum/Base blockchain interaction |
| `node-telegram-bot-api` | ^0.64.0 | Telegram Bot API client |
| `dotenv` | ^16.3.1 | Environment variable loading |

### Runtime Requirements
- Node.js >= 18.0.0

---

## Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `BOT_TOKEN` | Yes | - | Telegram bot token from BotFather |
| `CHANNEL_ID` | Yes | - | Telegram channel ID or @username |
| `BASE_RPC_URL` | No | `https://mainnet.base.org` | Base blockchain RPC endpoint |
| `BASE_RPC_WSS` | No | - | WebSocket RPC (unused currently) |
| `MIN_LIQUIDITY_ETH` | No | `1` | Minimum ETH in liquidity pool |
| `MIN_UNIQUE_BUYERS` | No | `10` | Minimum qualified buyers to alert |
| `MIN_BUY_AMOUNT_USD` | No | `10` | Minimum USD spend to count buyer |
| `POLL_INTERVAL_MS` | No | - | Unused in current implementation |

---

## NPM Scripts

| Script | Command | Description |
|--------|---------|-------------|
| `start` | `node src/index.js` | Run the bot |
| `dev` | `node --watch src/index.js` | Run with auto-restart on changes |
