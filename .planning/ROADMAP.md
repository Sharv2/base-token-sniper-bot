# Token Sniper Bot - Roadmap

## Overview

**6 phases** | **12 requirements** | Standard depth

## Phases

### Phase 1: Critical Bug Fixes
**Goal:** Fix data accuracy issues that affect every alert

**Requirements:**
- BUG-01: Fix market cap calculation
- BUG-02: Use configurable MIN_UNIQUE_BUYERS

**Success Criteria:**
1. Market cap displays as 2 × LP ETH × ETH price (not 4×)
2. Buyer threshold reads from config.minUniqueBuyers
3. Existing functionality unchanged

---

### Phase 2: Security Analysis Foundation
**Goal:** Build honeypot detection and contract analysis modules

**Requirements:**
- SEC-01: Detect honeypot patterns
- SEC-02: Check contract verification status

**Success Criteria:**
1. New `securityAnalyzer.js` module created
2. Detects hidden fees, blacklists, mint functions
3. Queries BaseScan API for verification status
4. Returns structured risk assessment object

---

### Phase 3: Holder Analysis
**Goal:** Analyze token holder concentrations for rug risk

**Requirements:**
- SEC-03: Analyze top holder concentrations

**Success Criteria:**
1. Fetches top holders from token contract
2. Calculates concentration percentages
3. Flags dangerous concentrations (>50% single holder, >80% top 10)
4. Integrates with security analyzer module

---

### Phase 4: LP Lock Detection
**Goal:** Implement actual LP lock detection (currently stubbed)

**Requirements:**
- LP-01: Detect if LP tokens are locked

**Success Criteria:**
1. Checks UNCX Network lock contract
2. Checks Team Finance lock contract
3. Checks if LP sent to dead addresses (0x000...dead)
4. Returns lock status and percentage locked
5. `liquidityTracker.isLpLocked()` returns real data

---

### Phase 5: Enhanced Alerts
**Goal:** Integrate all new data into Telegram alerts

**Requirements:**
- ALERT-01: Include honeypot warnings
- ALERT-02: Include verification status
- ALERT-03: Include top holder info

**Success Criteria:**
1. Alerts show honeypot risk flags (if any)
2. Alerts show "Verified ✓" or "Unverified ⚠"
3. Alerts show top holder concentration warning
4. Message format remains clean and readable
5. All new info is optional (doesn't break if analysis fails)

---

### Phase 6: Reliability Improvements
**Goal:** Fix memory leaks and improve error resilience

**Requirements:**
- REL-01: Fix memory leaks
- REL-02: Add RPC reconnection logic
- REL-03: Improve error handling

**Success Criteria:**
1. Old tokens cleaned from maps after 1 hour or threshold met
2. Provider reconnects automatically on connection drop
3. Errors logged with timestamps and context
4. Bot can run for 24+ hours without memory growth

---

## Phase Summary

| # | Phase | Requirements | Success Criteria |
|---|-------|--------------|------------------|
| 1 | Critical Bug Fixes | BUG-01, BUG-02 | 3 |
| 2 | Security Analysis Foundation | SEC-01, SEC-02 | 4 |
| 3 | Holder Analysis | SEC-03 | 4 |
| 4 | LP Lock Detection | LP-01 | 5 |
| 5 | Enhanced Alerts | ALERT-01, ALERT-02, ALERT-03 | 5 |
| 6 | Reliability Improvements | REL-01, REL-02, REL-03 | 4 |

---
*All v1 requirements mapped to phases*
