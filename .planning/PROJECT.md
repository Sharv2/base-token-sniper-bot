# Token Sniper Bot - Project Context

## What This Is

A cutting-edge Telegram bot that detects new token launches on the Base blockchain and sends alerts when tokens meet quality criteria (liquidity, buyer activity, security checks).

## Core Value

**The ONE thing that must work:** Detect promising tokens early with accurate information and security warnings, so users can make informed decisions before tokens pump or rug.

## Vision

Transform the current basic detection bot into a professional-grade token intelligence system that provides:
- Accurate market data (fix current calculation bugs)
- Security analysis (honeypot detection, contract verification)
- Holder concentration analysis
- LP lock status detection
- Reliable 24/7 operation

## Target Users

Crypto traders and degens who want early alerts on Base token launches with quality filters to avoid obvious scams.

## Constraints

- **Runtime:** Local machine (npm start), not cloud deployment
- **Detection speed:** ~10 seconds is acceptable (polling-based)
- **RPC:** Public endpoints with rate limit awareness
- **Complexity:** Pragmatic implementation over over-engineering

## Technical Context

- **Stack:** Node.js, ethers.js v6, node-telegram-bot-api
- **Blockchain:** Base (Layer 2)
- **DEX:** Uniswap V2 Factory (V3 secondary priority)
- **Existing code:** 5 modules (index, tokenDetector, liquidityTracker, buyerAnalyzer, channelBot)

## Requirements

### Validated (Existing Capabilities)

- ✓ Monitor Base blockchain for new V2 pair creations — existing
- ✓ Filter tokens by minimum liquidity (configurable ETH threshold) — existing
- ✓ Track unique buyers who spend minimum USD amount — existing
- ✓ Send Telegram alerts with token info — existing
- ✓ Configurable thresholds via environment variables — existing

### Active (v1 Enhancements)

- [ ] **BUG-01**: Fix market cap calculation (currently 4x, should be 2x)
- [ ] **SEC-01**: Add honeypot detection (hidden fees, blacklists, mint functions)
- [ ] **SEC-02**: Check if contract source is verified on BaseScan
- [ ] **SEC-03**: Analyze top holder concentrations
- [ ] **LP-01**: Detect if LP tokens are locked (any method)
- [ ] **ALERT-01**: Include honeypot warnings in alerts
- [ ] **ALERT-02**: Include contract verification status in alerts
- [ ] **ALERT-03**: Include top holder info in alerts
- [ ] **REL-01**: Fix memory leaks (cleanup old tracked tokens)
- [ ] **REL-02**: Add RPC reconnection logic
- [ ] **REL-03**: Improve error handling (don't silently swallow errors)
- [ ] **CODE-01**: Use configurable MIN_UNIQUE_BUYERS (currently hardcoded to 10)

### Out of Scope

- WebSocket implementation — polling at ~10s is acceptable
- Uniswap V3 pools — V2 covers most new launches
- Aerodrome DEX — focus on Uniswap
- Web dashboard — Telegram is the interface
- Docker deployment — local npm start is fine
- Deep honeypot simulation — standard pattern checks only
- Cloud deployment — runs locally

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Polling over WebSocket | User accepts ~10s latency, simpler implementation | Pending |
| Standard honeypot checks | Deep simulation is overkill for user's needs | Pending |
| Any LP lock detection | User doesn't care which service, just wants to know if locked | Pending |
| V2 focus | Most new tokens launch on V2, V3 adds complexity | Pending |

## Success Metrics

1. **Accuracy:** Market cap displayed matches actual (2x LP value)
2. **Security:** Obvious honeypots flagged before user interacts
3. **Reliability:** Bot runs for hours without memory issues
4. **Information:** Alerts contain actionable security data

---
*Last updated: 2026-02-03 after initialization*
