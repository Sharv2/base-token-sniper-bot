# Technology Stack

## Language and Runtime

- **Language**: JavaScript (ES6+)
- **Runtime**: Node.js >= 18.0.0
- **Module System**: CommonJS (main entry: `src/index.js`)

## Frameworks and Key Dependencies

### Core Dependencies

| Package | Version | Purpose |
|---------|---------|---------|
| `ethers` | ^6.9.0 | Ethereum/EVM blockchain interaction library for Base chain connectivity |
| `node-telegram-bot-api` | ^0.64.0 | Telegram Bot API wrapper for channel notifications |
| `dotenv` | ^16.3.1 | Environment variable management from `.env` files |

### Notable Sub-dependencies

- `@noble/curves` and `@noble/hashes` - Cryptographic primitives (via ethers)
- `ws` - WebSocket support for real-time blockchain event streaming
- `@cypress/request` - HTTP client (via node-telegram-bot-api)

## Configuration Files

### `package.json`
- Location: `c:\Users\shewa\Downloads\algo_trading\token-sniper-bot\package.json`
- Defines project metadata, dependencies, and npm scripts
- Scripts:
  - `npm start` - Production run via `node src/index.js`
  - `npm run dev` - Development mode with `--watch` flag for auto-restart

### `.env` (from `.env.example`)
- Location: `c:\Users\shewa\Downloads\algo_trading\token-sniper-bot\.env.example`
- Environment-based configuration for:
  - Telegram bot credentials
  - Base blockchain RPC endpoints
  - Detection thresholds (liquidity, buyers, amounts)
  - Polling intervals

### `.gitignore`
- Location: `c:\Users\shewa\Downloads\algo_trading\token-sniper-bot\.gitignore`
- Excludes: `node_modules/`, `.env`, `*.log`, `.DS_Store`

## Configuration Approach

The project uses a **environment variable** approach for configuration:

1. **Secrets** (bot tokens, API keys) - Stored in `.env` file, never committed
2. **Thresholds** - Configurable via environment variables with sensible defaults
3. **Runtime settings** - Polling intervals and monitoring parameters

### Environment Variables

```
# Credentials
BOT_TOKEN          - Telegram bot token from BotFather
CHANNEL_ID         - Target Telegram channel ID

# Blockchain
BASE_RPC_URL       - Base mainnet HTTP RPC endpoint
BASE_RPC_WSS       - Base mainnet WebSocket RPC endpoint (for real-time events)

# Detection Thresholds
MIN_LIQUIDITY_ETH  - Minimum liquidity in ETH (default: 1)
MIN_UNIQUE_BUYERS  - Minimum unique buyer count (default: 10)
MIN_BUY_AMOUNT_USD - Minimum buy amount per buyer (default: $10)

# Monitoring
POLL_INTERVAL_MS   - Polling frequency in milliseconds (default: 3000)
```

## Planned Source Structure

According to `c:\Users\shewa\Downloads\algo_trading\token-sniper-bot\README.md`:

```
src/
  index.js           # Main entry, orchestration
  tokenDetector.js   # Monitors new pair creations
  liquidityTracker.js # Tracks LP amounts and locks
  buyerAnalyzer.js   # Counts qualified buyers
  channelBot.js      # Telegram channel posting
```

**Note**: Source files are not yet implemented - the project contains only configuration and documentation.
