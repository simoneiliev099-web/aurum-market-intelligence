# AURUM

A market dashboard for stocks, crypto, forex, commodities and indices that runs entirely on your own PC. The interface is in Bulgarian. No paid API is needed.

Its main idea: **it only calls a signal reliable when the edge survives testing on data the model has never seen.** At the moment no signal passes, and the app says so instead of inventing one.

![Strategy backtest page](docs/strategy.jpg)

## What it does

- **Today page**: reliable signals (if any), the strongest and weakest assets, and world news
- **Asset page**: chart, 20+ indicators, model outlook, earnings date, P/E, interest rates, crypto futures data and news
- **Position size calculator**: turns account size, risk % and stop into shares, forex lots or coins, always rounded down
- **Portfolio**: live profit and loss in EUR or USD, concentration warnings and money at risk
- **Alerts**: Windows and Telegram messages for a stop, a target, upcoming earnings or a new reliable signal
- **Signal journal**: every prediction is stored before the outcome is known and is scored later
- **Phone access**: optional, password protected, private networks only

## What the tests showed

**Buying the 10 strongest S&P 500 stocks every month (January 2005 to December 2026)**

| Version | Per year | Worst drop | Sharpe |
|---|---|---|---|
| Choosing from companies in the index *at that time* | 9.2% | -66% | 0.43 |
| S&P 500 fund (SPY) | 10.3% | -55% | 0.61 |
| Choosing from *today's* index members | 33.7% | -63% | 1.02 |

The last row is survivorship bias. A list of today's winners turns an ordinary strategy into a spectacular one. Prices were available for 698 of the 977 historical tickers (56% of members in 2005, 98% in 2026), so the early years are less certain.

**Prediction model.** Walk-forward logistic regression, tested from June 2019 on 245 assets. No asset class has an edge that can be told apart from chance once uncertainty is clustered by month (99% interval).

**A look-ahead bug found on the way.** Yahoo's daily forex "close" is really the price near the start of the day, while the high and low cover the whole day. Indicators could therefore see the future. `lib/market.ts` corrects it.

## Run it

Requires Node.js 20.9 or newer. On Windows, double-click `start.bat`. Otherwise:

```
npm install
npm run build
npm start
```

Then open http://localhost:3000. `autostart-on.bat` starts it at Windows sign-in, `autostart-off.bat` undoes that, and `stop.bat` stops it.

For local AI news reading, install [Ollama](https://ollama.com) and run `ollama pull gemma3:4b`. Without it, everything else still works.

## How it is built

Next.js 16, React 19 and TypeScript, with no database. Data lives in JSON files under `data/`, which is never committed.

| Part | Files |
|---|---|
| Features, training and walk-forward test | `lib/model.ts`, `lib/brain.ts` |
| Strategy backtest | `lib/strategyCore.ts`, `lib/strategy.ts` |
| Position sizing and alert rules | `lib/sizing.ts`, `lib/alertRules.ts` |
| Journal | `lib/journal.ts` |
| Launcher and phone access | `run.cjs` |
| Local request guard | `proxy.ts` |

`npm test` checks the backtest, journal, sizing, alerts and phone access with made-up prices whose answers are known.

**Security.** The site listens on localhost only. Phone access is a separate, off-by-default door with a scrypt-hashed password, an attempt limit, and a short list of things a phone may change. On plain Wi-Fi the connection is not encrypted.

## Data sources

Yahoo Finance, Nasdaq, BIS, Binance, Google News, GDELT, alternative.me, and historical index membership from [fja05680/sp500](https://github.com/fja05680/sp500) (MIT).

Built with the help of Claude Code. This is a learning project, not financial advice.
