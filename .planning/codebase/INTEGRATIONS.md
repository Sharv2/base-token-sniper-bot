# External Integrations

## Blockchain RPC (Base Network)

### HTTP RPC

- **Configuration**: `BASE_RPC_URL` environment variable
- **Default**: `https://mainnet.base.org`
- **Library**: `ethers` v6.9.0
- **Purpose**: Query blockchain state, token contracts, liquidity pools

### WebSocket RPC

- **Configuration**: `BASE_RPC_WSS` environment variable
- **Example**: `wss://base-mainnet.g.alchemy.com/v2/your_api_key`
- **Purpose**: Real-time event subscriptions for new token deployments and pair creations

### Recommended RPC Providers

Per `c:\Users\shewa\Downloads\algo_trading\token-sniper-bot\README.md`:

| Provider | URL | Notes |
|----------|-----|-------|
| Alchemy | https://alchemy.com | Free tier available, recommended for production |
| QuickNode | https://quicknode.com | Premium provider |
| Infura | https://infura.io | Enterprise-grade |
| Base Public | https://mainnet.base.org | Rate-limited, development only |

### Blockchain Data Accessed

- **Token deployments** - New ERC-20 contract creations on Base
- **DEX pair creations** - Uniswap V2 and V3 pair factory events
- **Liquidity events** - LP token mints, burns, and transfers
- **LP locker contracts** - Monitoring known locker addresses:
  - UNCX
  - Team Finance
  - PinkLock
  - Mudra
  - Dead address (0x000...dead for burns)

## Price Feed Integration

- **Source**: On-chain DEX data via `ethers`
- **Method**: Reading reserves from Uniswap V2/V3 pools
- **Currency**: ETH-based pricing for liquidity calculations
- **USD Conversion**: Required for `MIN_BUY_AMOUNT_USD` threshold (implementation-dependent)

## Telegram Integration

### Bot API

- **Library**: `node-telegram-bot-api` v0.64.0
- **API Endpoint**: `https://api.telegram.org/bot<token>/`
- **Configuration**:
  - `BOT_TOKEN` - Obtained from [@BotFather](https://t.me/BotFather)
  - `CHANNEL_ID` - Target channel (e.g., `@channelname` or `-100xxxxxxxxxxxx`)

### Setup Requirements

1. Create bot via [@BotFather](https://t.me/BotFather) on Telegram
2. Create a Telegram channel
3. Add bot as administrator to the channel
4. Configure `BOT_TOKEN` and `CHANNEL_ID` in `.env`

### Message Types

**New Token Alert**:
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

**LP Lock Alert**:
```
LP Locked!

Ticker: $SYMBOL
LP: X.XX ETH
LP Lock: YES

Contract: 0x...
BaseScan: https://basescan.org/token/0x...
```

## Database Connections

**No database integration detected.**

The bot appears to be designed as a stateless monitor:
- Token state tracked in-memory during runtime
- No persistence layer for historical data
- No caching mechanism beyond runtime variables

### Potential Future Integrations

If persistence is needed, common choices for similar bots include:
- SQLite (lightweight, file-based)
- Redis (in-memory, fast caching)
- PostgreSQL (production-grade)

## External Services Summary

| Service | Type | Configuration | Required |
|---------|------|---------------|----------|
| Base RPC (HTTP) | Blockchain | `BASE_RPC_URL` | Yes |
| Base RPC (WSS) | Blockchain | `BASE_RPC_WSS` | Optional (for real-time) |
| Telegram Bot API | Messaging | `BOT_TOKEN` | Yes |
| Telegram Channel | Messaging | `CHANNEL_ID` | Yes |
| BaseScan | Block Explorer | Hardcoded URLs | No (links only) |

## Rate Limiting Considerations

- **Base Public RPC**: Subject to rate limits, not recommended for production
- **Telegram Bot API**: 30 messages/second to same chat, 1 message/second to same user
- **Premium RPC**: Higher limits with paid tiers from Alchemy, QuickNode, Infura
