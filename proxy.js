#!/usr/bin/env node
/**
 * Kalshi Railway Proxy — Bypasses Vercel IP block
 * 
 * Railway deploys from this directory. Runs: node proxy.js
 * Port: process.env.PORT || 3000 (Railway sets PORT automatically)
 * 
 * Endpoints:
 *   GET /                      -> health check
 *   GET /markets               -> all open markets (public, no auth)
 *   GET /markets?status=closed -> filtered markets
 *   GET /events                -> all open events
 *   GET /event/:ticker          -> single event
 */

const http = require('http');
const https = require('https');

const KALSHI_BASE = 'trading-api.kalshi.com';
const KALSHI_PATH = '/trade-api/v2';

// Helper: proxy a request to Kalshi
function proxyRequest(path, res) {
  const options = {
    hostname: KALSHI_BASE,
    path: `${KALSHI_PATH}${path}`,
    method: 'GET',
    headers: {
      'User-Agent': 'KalshiProxy/1.0 (Farvis-Alfred; contact@example.com)',
      'Accept': 'application/json',
    }
  };

  const proxyReq = https.request(options, (proxyRes) => {
    // Pass through status
    res.writeHead(proxyRes.statusCode, {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
    });

    proxyRes.pipe(res, { end: true });
  });

  proxyReq.on('error', (err) => {
    console.error(`[proxy] Kalshi error: ${err.message}`);
    res.writeHead(502, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'upstream_error', message: err.message }));
  });

  proxyReq.end();
}

// Helper: transform Kalshi market -> our schema
function transformMarket(m) {
  // Kalshi prices are in cents (1-99), convert to "Yes: XX¢" format
  const yesAsk = m.yes_ask !== undefined ? `${m.yes_ask}¢` : '?¢';
  const yesBid = m.yes_bid !== undefined ? `${m.yes_bid}¢` : '?¢';
  const noAsk = m.no_ask !== undefined ? `${m.no_ask}¢` : '?¢';
  const noBid = m.no_bid !== undefined ? `${m.no_bid}¢` : '?¢';
  const lastPrice = m.last_price !== undefined ? `${m.last_price}¢` : null;

  return {
    ticker: m.ticker,
    title: m.title || m.subtitle || m.yes_sub_title || '',
    status: m.status,
    end_date: m.close_time,
    yes_bid: m.yes_bid,
    yes_ask: m.yes_ask,
    no_bid: m.no_bid,
    no_ask: m.no_ask,
    last_price: m.last_price,
    volume: m.volume,
    volume_24h: m.volume_24h,
    open_interest: m.open_interest,
    liquidity: m.liquidity,
    // Friendly display fields
    yes_display: `${yesAsk}`,
    no_display: `${noAsk}`,
    last_display: lastPrice ? `${lastPrice}` : null,
    // URL
    url: `https://kalshi.com/market/${m.ticker}`,
  };
}

// Enhanced /markets endpoint — fetches full data + transforms
function getMarkets(query, res) {
  const params = new URLSearchParams(query);
  params.set('limit', '500');
  if (!params.has('status')) params.set('status', 'open');

  const path = `/markets?${params.toString()}`;
  console.log(`[proxy] GET /markets -> ${path}`);

  const options = {
    hostname: KALSHI_BASE,
    path: `${KALSHI_PATH}${path}`,
    method: 'GET',
    headers: {
      'User-Agent': 'KalshiProxy/1.0 (Farvis-Alfred; contact@example.com)',
      'Accept': 'application/json',
    }
  };

  const proxyReq = https.request(options, (proxyRes) => {
    let body = '';
    proxyRes.on('data', chunk => body += chunk);
    proxyRes.on('end', () => {
      try {
        const data = JSON.parse(body);
        const markets = (data.markets || []).map(transformMarket);
        const response = {
          timestamp: new Date().toISOString(),
          source: 'kalshi-proxy',
          total: markets.length,
          markets,
        };
        res.writeHead(proxyRes.statusCode, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(response, null, 2));
      } catch (e) {
        console.error(`[proxy] Parse error: ${e.message}`);
        res.writeHead(502);
        res.end(JSON.stringify({ error: 'parse_error', message: e.message }));
      }
    });
  });

  proxyReq.on('error', (err) => {
    console.error(`[proxy] Kalshi error: ${err.message}`);
    res.writeHead(502, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'upstream_error', message: err.message }));
  });

  proxyReq.end();
}

// Main server
const PORT = process.env.PORT || 3000;

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = url.pathname;
  const query = url.search.slice(1); // strip leading ?

  console.log(`[proxy] ${req.method} ${pathname}`);

  // Health
  if (pathname === '/' || pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok', upstream: KALSHI_BASE, ts: new Date().toISOString() }));
    return;
  }

  // Proxy /events
  if (pathname === '/events') {
    proxyRequest(`/events?${query}`, res);
    return;
  }

  // Proxy single event
  if (pathname.startsWith('/event/')) {
    const eventTicker = pathname.slice(7);
    proxyRequest(`/events/${encodeURIComponent(eventTicker)}?${query}`, res);
    return;
  }

  // Enhanced /markets (transforms response)
  if (pathname === '/markets') {
    getMarkets(query, res);
    return;
  }

  // Proxy raw /markets/:ticker
  if (pathname.startsWith('/market/')) {
    const ticker = pathname.slice(8);
    proxyRequest(`/markets/${encodeURIComponent(ticker)}?${query}`, res);
    return;
  }

  // Proxy everything else to Kalshi
  proxyRequest(pathname + (url.search || ''), res);
});

server.listen(PORT, () => {
  console.log(`[kalshi-proxy] Running on port ${PORT}`);
  console.log(`[kalshi-proxy] Proxied endpoints:`);
  console.log(`[kalshi-proxy]   GET /markets          -> all open markets (transformed)`);
  console.log(`[kalshi-proxy]   GET /markets?status=closed`);
  console.log(`[kalshi-proxy]   GET /events`);
  console.log(`[kalshi-proxy]   GET /event/:ticker`);
  console.log(`[kalshi-proxy]   GET /market/:ticker    -> single market`);
});

module.exports = server;
