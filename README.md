# Kalshi Railway Proxy

Bypasses Vercel IP block by running a proxy on Railway (clean IP ranges).

## Deploy (5 min)

```bash
# 1. Git init and push
cd ~/kalshi-proxy
git init
git add .
git commit -m "kalshi proxy"
gh repo create kalshi-proxy --private --source=. --push
# or push to existing repo

# 2. Connect to Railway
# - Go to railway.app
# - New Project -> Deploy from GitHub repo
# - Select kalshi-proxy repo
# - Railway auto-detects Node.js, uses port 3000

# 3. Set environment (optional)
# PORT=3000 is set automatically by Railway

# 4. Get your proxy URL
# Railway gives: https://kalshi-proxy.up.railway.app
```

## Test locally first

```bash
cd ~/kalshi-proxy
PORT=3000 node proxy.js
# In another terminal:
curl http://localhost:3000/markets | head -50
curl http://localhost:3000/markets?status=open | python3 -m json.tool | grep -E '"ticker"|"yes_ask"|"volume"' | head -30
```

## Update your scanner

Once deployed, set env var:
```
KALSHI_PROXY_URL=https://kalshi-proxy.up.railway.app
```

Or update the scanner to use the proxy URL instead of hitting kalshi.com directly.

## Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/` | Health check |
| GET | `/markets` | All open markets (transformed, with prices) |
| GET | `/markets?status=closed` | Closed markets |
| GET | `/events` | All open events |
| GET | `/event/:ticker` | Single event |
| GET | `/market/:ticker` | Single market (raw Kalshi format) |

## Response format (GET /markets)

```json
{
  "timestamp": "2026-04-14T19:25:12.395Z",
  "source": "kalshi-proxy",
  "total": 150,
  "markets": [
    {
      "ticker": "KXMVESPORTSMULTIGAMEEXTENDED-...",
      "title": "yes Stephen Curry: 2+,yes Charlotte",
      "status": "open",
      "end_date": "2026-04-30T02:00:00Z",
      "yes_bid": 72,
      "yes_ask": 74,
      "no_bid": 26,
      "no_ask": 28,
      "last_price": 73,
      "volume": 1250000,
      "volume_24h": 320000,
      "open_interest": 890000,
      "liquidity": 1500000,
      "yes_display": "74¢",
      "no_display": "28¢",
      "last_display": "73¢",
      "url": "https://kalshi.com/market/..."
    }
  ]
}
```

## Cost

Railway free tier: **$0** — 500 hours/month, 1GB RAM, 10GB bandwidth
Proxy uses ~10 req/min during scans = ~0.4GB/day = well within free tier.
