# Contributing

Thanks for looking. Small pull requests are the easiest to review.

```
npm install
npm run dev
npm run typecheck
npm test
```

## One rule for signals

A new indicator, feature or strategy needs an out-of-sample test. Fix the rule before looking at the result, include costs, and report it even if it fails. A negative result is a welcome contribution.

## Good first issues

- **English interface.** All text is currently Bulgarian and sits inside the components. Moving it into a dictionary is the most useful thing anyone could do.
- **Interest (swap) costs in the forex tests.** They are missing, which flatters high-interest currencies.
- **Prices for delisted S&P 500 companies.** 279 historical tickers have none.
- **Alerts on macOS and Linux.** Desktop notifications only work on Windows.

## Security problems

Please use "Report a vulnerability" in the Security tab if it is available. Otherwise open an issue that asks for a private contact, without the details.
