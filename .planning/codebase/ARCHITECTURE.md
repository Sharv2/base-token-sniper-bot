# Token Sniper Bot - Architecture

## Overall Pattern

The bot follows an **Event-Driven Architecture** with a **Polling-Based Data Collection** model. The system consists of loosely-coupled components that communicate through callback-based event emission patterns (Observer pattern).

### Architectural Style
- **Event-Driven**: Components emit events that trigger actions in other components
- **Polling-Based**: Uses interval-based polling to query blockchain state (avoids WebSocket complexity)
- **Modular Monolith**: Single process with well-separated responsibilities in distinct modules

---

## Component Layers and Relationships

```
+--------------------------------------------------+
|                   Entry Point                     |
|              `src/index.js`                       |
|        (TokenSniperBot orchestrator)              |
+--------------------------------------------------+
                        |
           +------------+------------+
           |            |            |
           v            v            v
+----------------+  +----------------+  +----------------+
| TokenDetector  |  | BuyerAnalyzer  |  | LiquidityTracker|
| (Detection)    |  | (Validation)   |  | (Monitoring)    |
+----------------+  +----------------+  +----------------+
           |                 |                 |
           +--------+--------+---------+-------+
                    |
                    v
           +----------------+
           |  ChannelBot    |
           |  (Output)      |
           +----------------+
                    |
                    v
           +----------------+
           | Telegram API   |
           +----------------+
```

### Layer Descriptions

**1. Orchestration Layer** (`src/index.js`)
- `TokenSniperBot` class: Central coordinator
- Manages component lifecycle and wiring
- Handles configuration loading from environment
- Maintains shared state (`pendingTokens`, `alertedTokens`)

**2. Detection Layer** (`src/tokenDetector.js`)
- `TokenDetector` class: Monitors Base blockchain for new pair creations
- Polls Uniswap V2 Factory contract for `PairCreated` events
- Retrieves ERC20 token metadata (name, symbol, decimals)

**3. Analysis Layer** (`src/buyerAnalyzer.js`, `src/liquidityTracker.js`)
- `BuyerAnalyzer` class: Tracks swap events and counts qualified buyers
- `LiquidityTracker` class: Queries pair reserves for ETH liquidity amounts
- Both use polling to collect on-chain data

**4. Output Layer** (`src/channelBot.js`)
- `ChannelBot` class: Formats and sends Telegram messages
- Non-polling mode (one-way push only)

---

## Data Flow Between Components

### Token Detection Flow
```
1. TokenDetector polls V2 Factory (every 10s)
       |
       v
2. PairCreated event found
       |
       v
3. Extract token/pair addresses, fetch ERC20 info
       |
       v
4. Emit 'NEW_TOKEN' event via onNewToken callbacks
       |
       v
5. TokenSniperBot receives event in setupEventHandlers()
       |
       v
6. Check liquidity via LiquidityTracker.getLiquidityEth()
       |
       +-- If < MIN_LIQUIDITY_ETH --> SKIP
       |
       v
7. Add to pendingTokens Map
       |
       v
8. Start buyer tracking via BuyerAnalyzer.startTracking()
```

### Buyer Qualification Flow
```
1. BuyerAnalyzer polls pair for Swap events (every 15s)
       |
       v
2. Parse swap to determine ETH spent and recipient
       |
       v
3. Track cumulative USD spend per buyer wallet
       |
       v
4. When buyer exceeds $10 threshold, increment qualifiedBuyers
       |
       v
5. When qualifiedBuyers >= 10:
       |
       v
6. Emit 'THRESHOLD_MET' via onThresholdMet callbacks
       |
       v
7. TokenSniperBot receives, calculates market cap
       |
       v
8. Send alert via ChannelBot.sendNewTokenAlert()
```

### Price Data Flow
```
1. On startup: BuyerAnalyzer.updateEthPrice()
       |
       v
2. Query Chainlink price feed on Base
       |
       v
3. Store ethPriceUsd (default fallback: $2500)
       |
       v
4. Refresh every 5 minutes via setInterval
```

---

## Entry Points

### Primary Entry Point
- **File**: `src/index.js`
- **Execution**: `node src/index.js` or `npm start`
- **Process**: Creates `TokenSniperBot` instance, calls `bot.start()`

### Startup Sequence
```javascript
1. Load environment variables via dotenv
2. Validate BOT_TOKEN and CHANNEL_ID exist
3. Instantiate TokenSniperBot
   - Create ethers JsonRpcProvider
   - Create TokenDetector, LiquidityTracker, BuyerAnalyzer, ChannelBot
4. Call bot.start():
   a. Test Telegram connection
   b. Send startup message to channel
   c. Update ETH price from Chainlink
   d. Set up price refresh interval (5 min)
   e. Wire event handlers between components
   f. Start TokenDetector polling
```

### Process Lifecycle Handlers
- `SIGINT`: Graceful shutdown
- `uncaughtException`: Log and continue
- `unhandledRejection`: Log and continue

---

## Key Design Decisions

### Polling vs WebSockets
The system uses HTTP polling instead of WebSocket subscriptions to:
- Avoid WebSocket connection management complexity
- Work with rate-limited public RPC endpoints
- Simplify error recovery (just retry on next poll)

### Event Emission Pattern
Components use a simple callback registration pattern:
```javascript
// Registration
detector.onNewToken(callback);
analyzer.onThresholdMet(callback);

// Emission
this.listeners.forEach(cb => cb(eventData));
```

### State Management
- **Local Maps/Sets**: `pendingTokens`, `alertedTokens`, `detectedTokens`, `trackedTokens`, `processedPairs`
- **No persistence**: All state is in-memory, lost on restart
- **Deduplication**: Uses address/hash keys to prevent duplicate processing

### Rate Limit Mitigation
- 10-second polling interval for pair detection
- 15-second polling interval for swap tracking
- 500ms delay between processing individual logs
- 1-second delay between tracking different tokens
- Block range limits (50-100 blocks per query)
