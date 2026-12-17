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

- **Another language.** Copy `lib/i18n/en.ts`, translate the right-hand side, then add the language in `lib/i18n/index.ts` and to the switch in `components/Lang.tsx`. Keep the `{0}` placeholders.
- **Interest (swap) costs in the forex tests.** They are missing, which flatters high-interest currencies.
- **Prices for delisted S&P 500 companies.** 279 historical tickers have none.
- **Alerts on macOS and Linux.** Desktop notifications only work on Windows.

## Text in the app

The Bulgarian text in the code is also the dictionary key: `tr("Днес")`, or ``tr`преди ${n} дни` `` for text with values. Add the English version to `lib/i18n/en.ts`. `npm test` fails if one is missing.

## Security problems

Please use "Report a vulnerability" in the Security tab if it is available. Otherwise open an issue that asks for a private contact, without the details.
