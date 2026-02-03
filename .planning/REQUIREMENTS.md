# Token Sniper Bot - Requirements

## v1 Requirements

### Bug Fixes
- [ ] **BUG-01**: Fix market cap calculation — currently multiplies by 4, should be 2 (2 × LP ETH × ETH price)
- [ ] **BUG-02**: Use configurable MIN_UNIQUE_BUYERS from config — currently hardcoded to 10 in buyerAnalyzer.js

### Security Analysis
- [ ] **SEC-01**: Detect honeypot patterns — check for hidden transfer fees, blacklist functions, mint functions, owner-only sell restrictions
- [ ] **SEC-02**: Check contract verification status — query BaseScan API to see if source code is verified
- [ ] **SEC-03**: Analyze top holder concentrations — identify if top wallets hold dangerous % of supply

### LP Lock Detection
- [ ] **LP-01**: Detect if LP tokens are locked — check common lock contracts (UNCX, Team Finance) and dead address burns

### Alert Enhancements
- [ ] **ALERT-01**: Include honeypot warnings in Telegram alerts — show risk flags when detected
- [ ] **ALERT-02**: Include contract verification status in alerts — "Verified ✓" or "Unverified ⚠"
- [ ] **ALERT-03**: Include top holder info in alerts — show concentration warnings

### Reliability
- [ ] **REL-01**: Fix memory leaks — cleanup old tracked tokens from pendingTokens, alertedTokens, processedPairs after threshold met or timeout
- [ ] **REL-02**: Add RPC reconnection logic — detect connection drops and automatically reconnect
- [ ] **REL-03**: Improve error handling — log errors properly instead of silent catch blocks

## v2 Requirements (Deferred)

- [ ] WebSocket support for faster detection
- [ ] Uniswap V3 pool detection
- [ ] Aerodrome DEX support
- [ ] Web dashboard for monitoring
- [ ] Docker deployment configuration
- [ ] Deep honeypot simulation (actual buy/sell tests)

## Out of Scope

- Cloud deployment — runs locally
- Sub-second detection — ~10s polling is acceptable
- Multiple DEX aggregation — focus on Uniswap V2
- Trading functionality — alerts only, no auto-buy

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| BUG-01 | 1 - Critical Bug Fixes | Pending |
| BUG-02 | 1 - Critical Bug Fixes | Pending |
| SEC-01 | 2 - Security Analysis Foundation | Pending |
| SEC-02 | 2 - Security Analysis Foundation | Pending |
| SEC-03 | 3 - Holder Analysis | Pending |
| LP-01 | 4 - LP Lock Detection | Pending |
| ALERT-01 | 5 - Enhanced Alerts | Pending |
| ALERT-02 | 5 - Enhanced Alerts | Pending |
| ALERT-03 | 5 - Enhanced Alerts | Pending |
| REL-01 | 6 - Reliability Improvements | Pending |
| REL-02 | 6 - Reliability Improvements | Pending |
| REL-03 | 6 - Reliability Improvements | Pending |

---
*12 v1 requirements across 5 categories*
