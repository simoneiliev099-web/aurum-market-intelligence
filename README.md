# AURUM

[![CI](https://github.com/simoneiliev099-web/aurum-market-intelligence/actions/workflows/ci.yml/badge.svg)](https://github.com/simoneiliev099-web/aurum-market-intelligence/actions/workflows/ci.yml) [![MIT license](https://img.shields.io/badge/license-MIT-d4af37)](LICENSE)

**A self-hosted market dashboard that tells you when it has no edge.**

AURUM follows 245 stocks, currencies, cryptocurrencies, commodities and indices. It calls a signal reliable only if the edge survives testing on data the model has never seen. Right now none does, and the front page says so.

It runs on your own PC and needs no account, API key or subscription. The interface is in English and Bulgarian: press **EN** or **BG** at the top right.

![Front page: no reliable signals today, strongest and weakest stocks](docs/today.jpg)

## A 34% strategy that really makes 9%

Buy the 10 strongest S&P 500 stocks, rebalance monthly, pay 0.1% per trade. The same rule, tested from January 2005 to December 2026:

| Which companies could it choose from? | Per year | Worst drop | Sharpe |
|---|---|---|---|
| *Today's* index members | **33.7%** | -63% | 1.02 |
| Members *at that time* | **9.2%** | -66% | 0.43 |
| No choosing, just hold SPY | **10.3%** | -55% | 0.61 |

The difference is survivorship bias: today's list already knows who won. Many published backtests make this mistake, so AURUM shows both versions side by side.

Even the fair version has gaps. Free prices exist for 698 of the 977 historical tickers, which covers 56% of members in 2005 and 98% in 2026.

![Strategy page: growth of $10,000 against the S&P 500](docs/strategy.jpg)

## Quick start

You need [Node.js](https://nodejs.org) 20.9 or newer.

```
git clone https://github.com/simoneiliev099-web/aurum-market-intelligence
cd aurum-market-intelligence
npm install
npm run build
npm start
```

Open http://localhost:3000. The first run spends a minute or two downloading ten years of prices and training. On Windows you can double-click `start.bat` instead.

Optional: install [Ollama](https://ollama.com) and run `ollama pull gemma3:4b` to have a local AI sort and summarise the news.

## What you get

- **Asset page:** chart, 20+ indicators, model outlook, earnings date, P/E, interest rates, crypto futures data and news
- **Position size calculator:** account, risk % and stop in; shares, forex lots or coins out, always rounded down
- **Portfolio:** live profit and loss in EUR or USD, with concentration warnings
- **Alerts:** Windows and Telegram messages for stops, targets, earnings and new reliable signals
- **Signal journal:** predictions are stored before the outcome is known, then scored, mistakes included
- **Paper account:** €10,000 of play money that trades every journal signal by itself (10% per trade, at most 10 open, costs included) and is compared with the S&P 500 over the same days
- **Phone access:** optional, password protected, private networks only

![Asset page for Tesla with the position size calculator](docs/asset.jpg)

## Does the model work?

Not so far. It is a walk-forward logistic regression with 19 features, tested from June 2019 to December 2026. The numbers are percentage points above or below the expected hit rate, with a 99% interval clustered by month. An interval that includes zero may be pure chance.

| | 5 days ahead | 20 days ahead |
|---|---|---|
| Stocks | +0.9 (-0.5 to 2.4) | +2.2 (-0.3 to 4.7) |
| Crypto | -0.8 (-2.8 to 1.2) | +1.1 (-2.5 to 4.7) |
| Forex | -0.5 (-2.0 to 1.0) | 0.0 (-2.7 to 2.7) |
| Commodities | +1.1 (-0.6 to 2.8) | +1.5 (-1.2 to 4.1) |
| Indices | +0.5 (-2.3 to 3.3) | +2.0 (-2.7 to 6.7) |

An early version looked brilliant on forex. The cause was a look-ahead bug: Yahoo's daily forex "close" is really a price from near the start of the day, while the high and low cover all of it. If you use that data, see the fix in [`lib/market.ts`](lib/market.ts).

## How it is built

Next.js 16, React 19 and TypeScript. There is no database: your data stays in JSON files under `data/`, which git ignores.

| Part | Files |
|---|---|
| Features, training, walk-forward test | `lib/model.ts`, `lib/brain.ts` |
| Strategy backtest | `lib/strategyCore.ts`, `lib/strategy.ts` |
| Position sizing and alert rules | `lib/sizing.ts`, `lib/alertRules.ts` |
| Journal | `lib/journal.ts` |
| Paper account | `lib/paper.ts` |
| Languages | `lib/i18n/` |
| Launcher and phone access | `run.cjs` |

`npm test` runs 48 checks, most of them against made-up prices with known answers. They cover look-ahead, delisting, costs, sizing, alerts, phone access and missing translations.

The site listens on localhost only. Phone access is off until you set a password. It uses plain HTTP, so use it only on a network you trust or through a VPN such as Tailscale.

## Data and credits

Prices come from Yahoo Finance through an unofficial interface that can change or stop at any time. Check each provider's terms before using the data for anything beyond personal study. Other sources are Nasdaq, BIS, Binance, Google News, GDELT, alternative.me and the Forex Factory calendar.

Historical index membership is from [fja05680/sp500](https://github.com/fja05680/sp500) (MIT). Charts use [TradingView Lightweight Charts™](https://www.tradingview.com/) (Apache 2.0). Built with the help of Claude Code.

**Not financial advice.** AURUM is a learning project. It never places trades, and past results do not predict future ones.

[MIT license](LICENSE)
