# Token Sniper Bot - Codebase Concerns

## Technical Debt

### 1. Incomplete LP Lock Detection
**File:** `c:\Users\shewa\Downloads\algo_trading\token-sniper-bot\src\liquidityTracker.js`

The `isLpLocked()` method at lines 50-53 returns a hardcoded `false`:
```javascript
async isLpLocked(pairAddress) {
  // Simplified - return false, will check on demand
  return { isLocked: false, lockedPercent: 0 };
}
```
Despite the README claiming detection of UNCX, Team Finance, PinkLock, Mudra, and dead address burns, this functionality is not implemented.

### 2. Single Seed Wallet Verification Not Implemented
**File:** `c:\Users\shewa\Downloads\algo_trading\token-sniper-bot\src\liquidityTracker.js`

The `checkSingleSeedWallet()` method at lines 44-48 always returns `true`:
```javascript
async checkSingleSeedWallet(pairAddress) {
  // Simplified check - always return true to avoid RPC heavy calls
  return { isSingleSeed: true, seedWallet: null };
}
```
This bypasses an advertised security filter entirely.

### 3. V3 Pool Detection Disabled
**File:** `c:\Users\shewa\Downloads\algo_trading\token-sniper-bot\src\tokenDetector.js`

Comment at line 83 indicates V3 monitoring was intentionally skipped:
```javascript
// Query V2 PairCreated events only (skip V3 to reduce calls)
```
This means Uniswap V3 tokens are completely missed.

### 4. Silent Error Suppression
Multiple files silently catch and ignore errors:
- `c:\Users\shewa\Downloads\algo_trading\token-sniper-bot\src\tokenDetector.js` lines 152-154
- `c:\Users\shewa\Downloads\algo_trading\token-sniper-bot\src\buyerAnalyzer.js` lines 104-106, 132-134
- `c:\Users\shewa\Downloads\algo_trading\token-sniper-bot\src\liquidityTracker.js` lines 39-41

### 5. No LP Lock Monitoring Active
**File:** `c:\Users\shewa\Downloads\algo_trading\token-sniper-bot\src\liquidityTracker.js`

The `startMonitoringLpLock()` method at lines 55-62 only stores data but performs no active monitoring:
```javascript
async startMonitoringLpLock(tokenAddress, pairAddress) {
  // Simplified - no active monitoring to reduce RPC calls
  this.trackedPairs.set(pairAddress.toLowerCase(), {...});
}
```

---

## Known Issues or Bugs

### 1. Incorrect Market Cap Calculation
**File:** `c:\Users\shewa\Downloads\algo_trading\token-sniper-bot\src\index.js`

Line 100 contains a flawed market cap formula:
```javascript
const marketCap = liquidityEth * 2 * this.buyerAnalyzer.ethPriceUsd * 2;
```
The doubling factor `* 2 * ... * 2` (x4 total) is incorrect. For AMM pools, market cap typically equals `2 * liquidityEth * ethPriceUsd` (x2 for both sides of the pool).

### 2. Memory Leak - Unbounded Collections
**File:** `c:\Users\shewa\Downloads\algo_trading\token-sniper-bot\src\index.js`

Lines 22-23 define collections that grow indefinitely:
```javascript
const pendingTokens = new Map();
const alertedTokens = new Set();
```
No cleanup mechanism exists. Over days/weeks of operation, these will consume increasing memory.

### 3. Memory Leak - processedPairs Never Cleared
**File:** `c:\Users\shewa\Downloads\algo_trading\token-sniper-bot\src\tokenDetector.js`

Line 21: `this.processedPairs = new Set()` grows indefinitely with no cleanup.

### 4. Memory Leak - Buyer Data Retained Forever
**File:** `c:\Users\shewa\Downloads\algo_trading\token-sniper-bot\src\buyerAnalyzer.js`

The `trackedTokens` Map and inner `buyers` Maps (line 61) are never cleaned up, even after threshold is met.

### 5. Potential Integer Overflow in Time Formatting
**File:** `c:\Users\shewa\Downloads\algo_trading\token-sniper-bot\src\channelBot.js`

Lines 15-21: If `deployTimestamp` is invalid or zero, the time calculation produces incorrect results.

### 6. Missing Validation for Environment Variables
**File:** `c:\Users\shewa\Downloads\algo_trading\token-sniper-bot\src\index.js`

Lines 12-14 use `parseFloat` and `parseInt` without NaN checking:
```javascript
minLiquidityEth: parseFloat(process.env.MIN_LIQUIDITY_ETH || '1'),
minUniqueBuyers: parseInt(process.env.MIN_UNIQUE_BUYERS || '10'),
minBuyAmountUsd: parseFloat(process.env.MIN_BUY_AMOUNT_USD || '10'),
```

---

## Security Considerations

### 1. API Keys in Environment Variables
**File:** `c:\Users\shewa\Downloads\algo_trading\token-sniper-bot\.env.example`

Sensitive credentials stored in `.env`:
- `BOT_TOKEN` - Telegram bot token (full control of bot)
- `BASE_RPC_WSS` - May contain Alchemy/Infura API keys in URL

Risk: If `.env` is accidentally committed or exposed, attackers gain control of the Telegram bot and can burn RPC quotas.

### 2. No Input Sanitization for Telegram Messages
**File:** `c:\Users\shewa\Downloads\algo_trading\token-sniper-bot\src\channelBot.js`

Lines 33-42: Token symbols and addresses are directly interpolated into Telegram messages without sanitization:
```javascript
Ticker: $${symbol}
Contract: \`${contractAddress}\`
```
A malicious token could use a symbol containing Markdown injection characters.

### 3. Hardcoded Chainlink Price Feed Address
**File:** `c:\Users\shewa\Downloads\algo_trading\token-sniper-bot\src\buyerAnalyzer.js`

Line 27: `'0x71041dddad3595F9CEd3DcCFBe3D1F4b0a16Bb70'`
If this contract is upgraded or deprecated, price fetching silently fails.

### 4. No Rate Limiting on Telegram API
**File:** `c:\Users\shewa\Downloads\algo_trading\token-sniper-bot\src\channelBot.js`

If many tokens qualify simultaneously, the bot may hit Telegram's rate limits (30 messages/second to same chat).

### 5. Single Point of Failure - RPC Provider
**File:** `c:\Users\shewa\Downloads\algo_trading\token-sniper-bot\src\index.js`

Line 27: Only one provider instance, no fallback:
```javascript
this.provider = new ethers.JsonRpcProvider(config.rpcUrl);
```

---

## Performance Concerns

### 1. RPC Rate Limits with Public Endpoints
**Files:**
- `c:\Users\shewa\Downloads\algo_trading\token-sniper-bot\.env.example` (line 6: default public RPC)
- `c:\Users\shewa\Downloads\algo_trading\token-sniper-bot\src\tokenDetector.js`

The default `https://mainnet.base.org` has aggressive rate limiting. The 10-second polling interval (line 63) may still trigger limits under load.

### 2. Sequential Token Processing
**File:** `c:\Users\shewa\Downloads\algo_trading\token-sniper-bot\src\tokenDetector.js`

Lines 94-97: Logs are processed sequentially with 500ms delays:
```javascript
for (const log of logs) {
  await this.processV2PairCreated(log);
  await this.delay(500);
}
```
This creates latency proportional to number of events.

### 3. Polling Instead of WebSocket Subscriptions
**File:** `c:\Users\shewa\Downloads\algo_trading\token-sniper-bot\src\tokenDetector.js`

Despite `BASE_RPC_WSS` being in `.env.example`, the code uses HTTP polling exclusively. WebSocket subscriptions would provide:
- Lower latency detection
- Reduced RPC call volume
- Better rate limit compliance

### 4. Multiple Polling Intervals Creating Load
Multiple intervals run concurrently:
- `c:\Users\shewa\Downloads\algo_trading\token-sniper-bot\src\index.js` line 52: 5-minute ETH price update
- `c:\Users\shewa\Downloads\algo_trading\token-sniper-bot\src\tokenDetector.js` line 63: 10-second pair polling
- `c:\Users\shewa\Downloads\algo_trading\token-sniper-bot\src\buyerAnalyzer.js` line 77: 15-second swap polling

### 5. Inefficient Block Range Queries
**File:** `c:\Users\shewa\Downloads\algo_trading\token-sniper-bot\src\buyerAnalyzer.js`

Line 90: Block range of 100 per tracked token. With many tracked tokens, this creates significant load.

---

## Reliability Issues

### 1. No Reconnection Logic
**File:** `c:\Users\shewa\Downloads\algo_trading\token-sniper-bot\src\index.js`

If RPC connection drops, there's no reconnection mechanism. The bot continues running but stops detecting.

### 2. No Health Checks or Heartbeats
No monitoring to verify the bot is functioning correctly. Silent failures go undetected.

### 3. Error Handlers Don't Attempt Recovery
**File:** `c:\Users\shewa\Downloads\algo_trading\token-sniper-bot\src\index.js`

Lines 121-127 only log errors, no recovery:
```javascript
process.on('uncaughtException', (error) => {
  console.error('[FATAL]', error.message);
});
```

### 4. No Persistence - State Lost on Restart
All tracked tokens, pending tokens, and buyer data exist only in memory. A restart loses:
- Tokens being tracked for buyer threshold
- Buyer counts in progress
- Historical detection data

### 5. Interval References Not Properly Managed
**File:** `c:\Users\shewa\Downloads\algo_trading\token-sniper-bot\src\buyerAnalyzer.js`

The `pollInterval` (line 77) is created but never cleared, even if all tokens stop being tracked.

### 6. No Graceful Shutdown
**File:** `c:\Users\shewa\Downloads\algo_trading\token-sniper-bot\src\index.js`

The SIGINT handler (lines 116-119) exits immediately without:
- Stopping active intervals
- Completing pending RPC calls
- Notifying Telegram channel of shutdown

---

## Missing Features That Would Be Valuable

### 1. Database/Persistence Layer
Store token detections, buyer progress, and alerts for:
- Survival of restarts
- Historical analysis
- Deduplication across restarts

### 2. WebSocket Support
Implement WebSocket subscriptions for real-time event detection with lower latency than polling.

### 3. Multi-RPC Failover
Support multiple RPC endpoints with automatic failover when one fails or rate-limits.

### 4. Honeypot Detection
Analyze token contracts for:
- Hidden transfer fees
- Blacklist functions
- Mint functions
- Owner-only sell restrictions

### 5. DEX Aggregator Support
Beyond Uniswap V2, support:
- Uniswap V3 (partially documented but not implemented)
- Aerodrome (Base's primary DEX)
- Other Base DEXs

### 6. Token Contract Analysis
Check for:
- Verified source code
- Proxy patterns
- Owner privileges
- Supply manipulation risks

### 7. Alert Customization
Allow users to configure:
- Custom thresholds per channel
- Alert frequency limits
- Token filtering criteria

### 8. Monitoring Dashboard
Web interface showing:
- Bot status
- Detection statistics
- Recent alerts
- Error logs

### 9. Configurable MIN_UNIQUE_BUYERS Threshold
**File:** `c:\Users\shewa\Downloads\algo_trading\token-sniper-bot\src\buyerAnalyzer.js`

Line 157 hardcodes `10`:
```javascript
if (data.qualifiedBuyers >= 10 && !data.thresholdMet) {
```
Should use `config.minUniqueBuyers` instead.

### 10. Sell Detection
Track sells alongside buys to identify early dump patterns.

### 11. LP Token Tracking
Monitor LP token movements to detect:
- Impending rug pulls (LP removal)
- LP lock expirations

### 12. Testing Suite
No tests exist. Critical for:
- Event parsing logic
- Market cap calculations
- Threshold detection

### 13. Docker Deployment
No containerization support for consistent deployment.

### 14. Logging Framework
Replace `console.log/error` with structured logging (timestamps, levels, rotation).

---

## Summary Priority Matrix

| Priority | Category | Issue |
|----------|----------|-------|
| Critical | Bug | Market cap calculation x4 incorrect |
| Critical | Security | No Telegram message sanitization |
| High | Technical Debt | LP lock detection not implemented |
| High | Reliability | No RPC reconnection logic |
| High | Performance | No WebSocket support despite config |
| Medium | Memory | Unbounded collection growth |
| Medium | Technical Debt | V3 pool detection disabled |
| Medium | Reliability | No state persistence |
| Low | Missing | Honeypot detection |
| Low | Missing | Testing suite |
