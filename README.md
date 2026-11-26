# TradeNorte calculator math

Small, dependency-free JavaScript functions used by the live TradeNorte educational calculators. This package is the **pure calculation layer only**. The code is published in this repository; a LICENSE file has not been added yet.

Live demos (same formulas, with a web interface):

- Tools hub: https://tradenorte.com/en/tools/
- Exchange fee calculator: https://tradenorte.com/en/tools/exchange-fee-calculator/
- Grid bot simulator: https://tradenorte.com/en/tools/grid-bot-simulator/
- Trading bot cost comparison: https://tradenorte.com/en/tools/trading-bot-cost-comparison/
- Position size calculator: https://tradenorte.com/en/tools/position-size-calculator/

Brazilian Portuguese versions are under https://tradenorte.com/pt-br/ferramentas/.

These pages are for education. They are not financial advice and not a trading signal.

## What is included

| File | Role |
| --- | --- |
| `src/math.js` | Pure functions. No DOM, no network, no API keys. |
| `test/math.test.js` | Standalone checks of the formulas with Node's built-in `assert`. |

Functions:

- `exchangeFees` — maker/taker fee per trade, blended rate, monthly and annual fee
- `gridLevels` / `gridBot` — arithmetic or geometric grid levels, profit per completed cycle after fees on both sides, cycles needed to cover a subscription (or a flag when fees eat the step)
- `annualCost` — monthly vs annual billing and the saving
- `positionCrypto` — position size from balance, risk percent, entry, stop and leverage
- `positionForex` / `pipValuePerLot` — lot size for a small set of major USD pairs (account assumed in USD)

You pass in your own rates and prices. This package does **not** ship vendor fee tables, affiliate links, or WordPress embed code.

## How to use

Needs Node.js. No `npm install`.

```bash
node test/math.test.js
```

Example:

```js
var M = require('./src/math.js');

var fees = M.exchangeFees({
  tradeSize: 1000,
  tradesPerMonth: 20,
  makerPct: 0.1,   // 0.1 means 0.1%
  takerPct: 0.1,
  makerSharePct: 50
});
// fees.monthlyFee === 20

var grid = M.gridBot({
  lower: 100,
  upper: 121,
  grids: 2,
  investment: 1000,
  feePct: 0.1,
  mode: 'geometric',
  subscription: 100
});

var pos = M.positionCrypto({
  balance: 1000,
  riskPct: 1,
  entry: 100000,
  stop: 97000,
  leverage: 1
});
```

In a browser, load `src/math.js` as a script: it also assigns `CalcMath`.

Limits already documented on the live pages: token-discount and withdrawal fees are not modelled; forex examples assume a USD account and a 100,000-unit lot, and a broker's contract size may differ. A positive grid step is not a net profit after slippage or inventory risk.

## Provenance

Extracted from the calculation layer of the TradeNorte educational calculators. `src/math.js` unchanged; tests retain formula checks and omit site-specific integrations.

There are no npm packages and no third-party libraries in these two files. The small `FX_PAIRS` table is a conventional pip-size map for a few major pairs, not copied from a third-party SDK.

Vendor list prices mentioned in some tests (for example public “Save $X annually” figures) are numeric fixtures only, taken from official pricing pages at the time the tests were written. They are not a live fee feed and not a claim of current prices.

## License

**No LICENSE file is included yet.** If the author confirms this is original TradeNorte code, MIT is the proposed license for that code. That is a decision for the author, not a grant. Do not treat this folder as already open-sourced.

## Disclaimer

Educational arithmetic only. Not financial advice. Trading crypto and forex involves a high risk of loss.
