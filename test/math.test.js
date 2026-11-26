/* Run: node test/math.test.js
 * Extracted formula checks only. Site preset and affiliate-link assertions
 * from the original local test file were omitted from this package.
 */
'use strict';
var assert = require('assert');
var M = require('../src/math.js');
var n = 0;
function near(a, b, eps, msg) { assert.ok(Math.abs(a - b) <= (eps || 1e-9), (msg || '') + ' expected ' + b + ' got ' + a); n++; }

// 1. Exchange fees
var f = M.exchangeFees({ tradeSize: 1000, tradesPerMonth: 20, makerPct: 0.1, takerPct: 0.1, makerSharePct: 50 });
near(f.feeMakerTrade, 1); near(f.feeTakerTrade, 1); near(f.roundTripTaker, 2);
near(f.monthlyVolume, 20000); near(f.monthlyFee, 20); near(f.annualFee, 240);
var mb = M.exchangeFees({ tradeSize: 1000, tradesPerMonth: 20, makerPct: 0.30, takerPct: 0.70, makerSharePct: 50 });
near(mb.blendedPct, 0.5); near(mb.monthlyFee, 100);
var allTaker = M.exchangeFees({ tradeSize: 5000, tradesPerMonth: 10, makerPct: 0.08, takerPct: 0.10, makerSharePct: 0 });
near(allTaker.monthlyFee, 50);
var clamp = M.exchangeFees({ tradeSize: 100, tradesPerMonth: 1, makerPct: 0.2, takerPct: 0.4, makerSharePct: 150 });
near(clamp.blendedPct, 0.2, 1e-12, 'share clamps to 100%');

// 2. Grid bot
var g = M.gridBot({ lower: 100, upper: 121, grids: 2, investment: 1000, feePct: 0, mode: 'geometric', subscription: 29 });
near(g.ratio, 1.1, 1e-12); near(g.minPct, 10, 1e-9); near(g.maxPct, 10, 1e-9); near(g.avgProfit, 50, 1e-9);
assert.strictEqual(g.cyclesToCover, 1); n++;
var gf = M.gridBot({ lower: 100, upper: 121, grids: 2, investment: 1000, feePct: 0.1, mode: 'geometric', subscription: 100 });
near(gf.avgPct, (1.1 * 0.999 * 0.999 - 1) * 100, 1e-9); near(gf.avgProfit, 500 * (1.1 * 0.999 * 0.999 - 1), 1e-9);
assert.strictEqual(gf.cyclesToCover, 3); n++; // 100 / 48.90 = 2.04 -> 3
var a = M.gridBot({ lower: 100, upper: 120, grids: 2, investment: 1000, feePct: 0, mode: 'arithmetic', subscription: 29 });
near(a.step, 10); near(a.maxPct, 10, 1e-9); near(a.minPct, 100 / 11, 1e-9);
near(a.avgProfit, 500 * ((0.1 + 1 / 11) / 2), 1e-9);
var exact = M.gridBot({ lower: 100, upper: 121, grids: 2, investment: 1000, feePct: 0, mode: 'geometric', subscription: 100 });
assert.strictEqual(exact.cyclesToCover, 2, 'exactly 2 cycles, no float overshoot'); n++;
var eat = M.gridBot({ lower: 100, upper: 101, grids: 10, investment: 1000, feePct: 0.1, mode: 'arithmetic', subscription: 29 });
assert.ok(eat.feesEatProfit, 'tiny spacing: fees > step'); assert.strictEqual(eat.cyclesToCover, null); n += 2;
assert.ok(M.gridBot({ lower: 120, upper: 100, grids: 5, investment: 1000, feePct: 0.1, mode: 'arithmetic' }).error); n++;
var lv = M.gridLevels(90000, 110000, 20, 'arithmetic');
near(lv.length, 21); near(lv[0], 90000); near(lv[20], 110000, 1e-6); near(lv[1] - lv[0], 1000, 1e-9);

// 3. Annual cost, cross-checked against "Save $X" lines on the official pages
var bs = M.annualCost(29, 23); near(bs.monthlyBilling, 348); near(bs.annualBilling, 276); near(bs.saving, 72); near(bs.savingPct, 72 / 348 * 100);
near(M.annualCost(20, 15).saving, 60);    // 3Commas page: "Save $60 annually"
near(M.annualCost(50, 38).saving, 144);   // 3Commas page: "Save $144 annually"
near(M.annualCost(140, 105).saving, 420); // 3Commas page: "Save $420 annually"
near(M.annualCost(29, 24.16).saving, 58.08, 1e-9);  // Cryptohopper page: "Save $58"
near(M.annualCost(69, 57.50).saving, 138, 1e-9);    // Cryptohopper page: "Save $138"
near(M.annualCost(129, 107.50).saving, 258, 1e-9);  // Cryptohopper page: "Save $258"
assert.strictEqual(M.annualCost(null, 10).saving, null); n++;

// 4a. Position size, crypto
var c = M.positionCrypto({ balance: 1000, riskPct: 1, entry: 100000, stop: 97000, leverage: 1 });
near(c.riskAmount, 10); near(c.stopDistance, 3000); near(c.units, 10 / 3000, 1e-15); near(c.notional, 1000 / 3, 1e-9); near(c.stopDistancePct, 3);
assert.strictEqual(c.side, 'long'); assert.strictEqual(c.exceedsBalance, false); n += 2;
var cs = M.positionCrypto({ balance: 500, riskPct: 2, entry: 2.0, stop: 2.02, leverage: 5 });
assert.strictEqual(cs.side, 'short'); n++;
near(cs.units, 10 / 0.02, 1e-6); near(cs.notional, 1000, 1e-6); near(cs.margin, 200, 1e-6);
var big = M.positionCrypto({ balance: 1000, riskPct: 2, entry: 100, stop: 99.5, leverage: 1 });
assert.ok(big.exceedsBalance, 'tight stop -> notional 4000 > balance'); n++;
assert.ok(M.positionCrypto({ balance: 1000, riskPct: 1, entry: 100, stop: 100 }).error); n++;

// 4b. Forex
near(M.pipValuePerLot('EUR/USD'), 10, 1e-9);
near(M.pipValuePerLot('USD/JPY', 150), 1000 / 150, 1e-9);
near(M.pipValuePerLot('USD/CAD', 1.25), 8, 1e-9);
var fx = M.positionForex({ balance: 1000, riskPct: 1, pair: 'EUR/USD', entry: 1.085, stop: 1.082 });
near(fx.stopPips, 30, 1e-6); near(fx.lots, 10 / 300, 1e-9); near(fx.units, 100000 / 30, 1e-6);
var jp = M.positionForex({ balance: 10000, riskPct: 1, pair: 'USD/JPY', entry: 150.00, stop: 149.50, rate: 150 });
near(jp.stopPips, 50, 1e-6); near(jp.lots, 0.3, 1e-9); near(jp.riskAmount, 100);
var gb = M.positionForex({ balance: 5000, riskPct: 2, pair: 'GBP/USD', entry: 1.2650, stop: 1.2600 });
near(gb.lots, 0.2, 1e-9); // 100 USD / (50 pips * 10)


console.log('OK: ' + n + ' assertions passed');

