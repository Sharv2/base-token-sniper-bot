# Code Conventions - Token Sniper Bot

## Code Style and Formatting

### Language and Runtime
- **Language**: JavaScript (ES6+)
- **Runtime**: Node.js >= 18.0.0 (specified in `package.json` engines)
- **Module System**: CommonJS (`require`/`module.exports`)

### Indentation and Spacing
- 2-space indentation throughout all source files
- Single blank line between logical sections within classes
- No trailing whitespace

### Quotes and Strings
- Single quotes for strings: `'string value'`
- Template literals for string interpolation: `` `[DETECTOR] V2 Pair created: ${pairAddress.slice(0, 20)}...` ``
- Backticks for Telegram message formatting with multi-line strings

### Semicolons
- Semicolons used consistently at end of statements

### Line Length
- No strict limit observed, but console log messages are often truncated with `.slice()` for readability:
  ```javascript
  console.error(`[ERROR] ${error.message?.slice(0, 40)}`);
  ```

## Naming Conventions

### Files
- **Pattern**: camelCase for all source files
- **Examples**: `tokenDetector.js`, `liquidityTracker.js`, `buyerAnalyzer.js`, `channelBot.js`
- **Location**: All source files in `src/` directory

### Classes
- **Pattern**: PascalCase
- **Examples**: `TokenDetector`, `LiquidityTracker`, `BuyerAnalyzer`, `ChannelBot`, `TokenSniperBot`
- One class per file, class name matches filename (e.g., `TokenDetector` in `tokenDetector.js`)

### Variables and Properties
- **Pattern**: camelCase for variables and object properties
- **Examples**: `minLiquidityEth`, `ethPriceUsd`, `pairAddress`, `tokenAddress`
- **Boolean properties**: Use `is` or `was` prefix: `isToken0Weth`, `wasLocked`, `thresholdMet`
- **Maps/Sets**: Use plural nouns: `pendingTokens`, `alertedTokens`, `detectedTokens`, `trackedTokens`

### Constants
- **Pattern**: SCREAMING_SNAKE_CASE for module-level constants
- **Examples**:
  ```javascript
  const UNISWAP_V2_FACTORY = '0x8909Dc15e40173Ff4699343b6eB8132c65e18eC6';
  const WETH_ADDRESS = '0x4200000000000000000000000000000000000006';
  const PAIR_CREATED_TOPIC = ethers.id('PairCreated(address,address,address,uint256)');
  const SWAP_TOPIC = ethers.id('Swap(address,uint256,uint256,uint256,uint256,address)');
  ```

### Methods
- **Pattern**: camelCase with action verbs
- **Public methods**: `startMonitoring()`, `stopMonitoring()`, `getLiquidityEth()`, `getBuyerStats()`
- **Event handlers**: `onNewToken()`, `onThresholdMet()`, `onLpLock()`
- **Internal/private methods**: Same naming (no underscore prefix), e.g., `processV2PairCreated()`, `processSwapLog()`

### ABI Definitions
- Defined as arrays of human-readable function signatures:
  ```javascript
  const ERC20_ABI = [
    'function name() view returns (string)',
    'function symbol() view returns (string)',
    'function decimals() view returns (uint8)',
    'function totalSupply() view returns (uint256)',
  ];
  ```

## Error Handling Patterns

### Silent Error Handling
The codebase uses a silent/graceful degradation approach for most errors:

```javascript
// Pattern 1: Empty catch block for non-critical failures
try {
  const tokenInfo = await this.getTokenInfo(tokenAddress);
} catch (error) {
  // Silently ignore processing errors
}

// Pattern 2: Fallback values on failure
async getTokenInfo(tokenAddress) {
  try {
    const [name, symbol, decimals, totalSupply] = await Promise.all([
      token.name().catch(() => 'Unknown'),
      token.symbol().catch(() => '???'),
      token.decimals().catch(() => 18),
      token.totalSupply().catch(() => 0n),
    ]);
    return { name, symbol, decimals, totalSupply };
  } catch (error) {
    return { name: 'Unknown', symbol: '???', decimals: 18, totalSupply: 0n };
  }
}

// Pattern 3: Return zero/false for failed operations
async getLiquidityEth(pairAddress) {
  try {
    // ... operation
  } catch (error) {
    return 0;
  }
}
```

### Conditional Error Logging
Only log certain types of errors:
```javascript
if (!error.message?.includes('rate limit')) {
  console.error('[DETECTOR] Poll error:', error.message?.slice(0, 50));
}
```

### Critical Error Handling
For startup/critical operations, exit the process:
```javascript
if (!config.botToken || !config.channelId) {
  console.error('[ERROR] BOT_TOKEN and CHANNEL_ID required in .env');
  process.exit(1);
}
```

### Process-Level Error Handlers
Global handlers in `src/index.js`:
```javascript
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
```

## Common Patterns Used

### Event Emitter Pattern (Custom Implementation)
Each module implements its own lightweight event system:
```javascript
class TokenDetector {
  constructor() {
    this.listeners = [];
  }

  onNewToken(callback) {
    this.listeners.push(callback);
  }

  emit(eventData) {
    this.listeners.forEach(cb => cb(eventData));
  }
}
```

### Polling Pattern
Instead of WebSocket subscriptions, uses interval-based polling:
```javascript
this.pollInterval = setInterval(() => this.pollForNewPairs(), 10000);

// With cleanup
stopMonitoring() {
  this.polling = false;
  if (this.pollInterval) {
    clearInterval(this.pollInterval);
  }
}
```

### State Tracking with Maps
Track entities using Map/Set data structures:
```javascript
this.detectedTokens = new Map();    // Key: address (lowercase)
this.processedPairs = new Set();    // Deduplication
this.trackedPairs = new Map();
```

### Address Normalization
Always normalize addresses to lowercase for comparisons and map keys:
```javascript
const tokenKey = tokenAddress.toLowerCase();
this.detectedTokens.set(tokenAddress.toLowerCase(), tokenData);
if (this.detectedTokens.has(tokenAddress.toLowerCase())) return;
```

### Configuration Pattern
Environment-based configuration with defaults:
```javascript
const config = {
  botToken: process.env.BOT_TOKEN,
  channelId: process.env.CHANNEL_ID,
  rpcUrl: process.env.BASE_RPC_URL || 'https://mainnet.base.org',
  minLiquidityEth: parseFloat(process.env.MIN_LIQUIDITY_ETH || '1'),
  minUniqueBuyers: parseInt(process.env.MIN_UNIQUE_BUYERS || '10'),
  minBuyAmountUsd: parseFloat(process.env.MIN_BUY_AMOUNT_USD || '10'),
};
```

### Async/Await with Promise.all
Parallel blockchain calls for performance:
```javascript
const [reserves, token0] = await Promise.all([
  pair.getReserves(),
  pair.token0(),
]);
```

### Delay Utility
Rate limiting between operations:
```javascript
delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Usage
await this.delay(500);
```

### Console Logging with Tags
Consistent tagged logging format:
```javascript
console.log('[DETECTOR] Starting token detection...');
console.log('[LP] 1.5 ETH');
console.log('[SKIP] LP < 1 ETH');
console.error('[ERROR] Failed to send Telegram message:', error.message);
console.log(`[BUYERS] #${count} qualified ($${amount.toFixed(0)})`);
```

### Threshold/Qualification Pattern
Track progressive qualification states:
```javascript
const wasQualified = currentSpent >= this.minBuyAmountUsd;
const nowQualified = newTotal >= this.minBuyAmountUsd;

if (!wasQualified && nowQualified) {
  data.qualifiedBuyers++;
}

if (data.qualifiedBuyers >= 10 && !data.thresholdMet) {
  data.thresholdMet = true;
  this.emit({ /* event data */ });
}
```

### Module Exports
Single class export with optional constants:
```javascript
module.exports = TokenDetector;
module.exports.WETH_ADDRESS = WETH_ADDRESS;
```

## File Structure

```
token-sniper-bot/
├── src/
│   ├── index.js           # Main entry point, orchestration
│   ├── tokenDetector.js   # Monitors new pair creations
│   ├── liquidityTracker.js # Tracks LP amounts and locks
│   ├── buyerAnalyzer.js   # Counts qualified buyers
│   └── channelBot.js      # Telegram channel posting
├── package.json
├── .env.example
├── .gitignore
└── README.md
```
