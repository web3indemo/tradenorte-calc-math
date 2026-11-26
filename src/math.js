/* Shared calculator math. Pure functions, no DOM. Inlined into each calculator
 * at build time and tested by test/math.test.js (node). */
var CalcMath = (function () {
  'use strict';

  function num(x) { return typeof x === 'number' && isFinite(x); }

  /* 1. Exchange fees. Rates are in PERCENT (0.1 = 0.1%). */
  function exchangeFees(o) {
    // o: tradeSize, tradesPerMonth, makerPct, takerPct, makerSharePct (0-100)
    var share = Math.min(Math.max(o.makerSharePct, 0), 100) / 100;
    var feeMakerTrade = o.tradeSize * o.makerPct / 100;
    var feeTakerTrade = o.tradeSize * o.takerPct / 100;
    var blendedPct = share * o.makerPct + (1 - share) * o.takerPct;
    var monthlyVolume = o.tradeSize * o.tradesPerMonth;
    var monthlyFee = monthlyVolume * blendedPct / 100;
    return {
      feeMakerTrade: feeMakerTrade,
      feeTakerTrade: feeTakerTrade,
      roundTripTaker: 2 * feeTakerTrade,
      blendedPct: blendedPct,
      monthlyVolume: monthlyVolume,
      monthlyFee: monthlyFee,
      annualFee: monthlyFee * 12
    };
  }

  /* 2. Grid bot. feePct per side in percent. Returns per-grid profit for one
   * completed cycle (buy at level i, sell at level i+1), fees on both legs.
   * Investment is split equally (in quote currency) across N grids. */
  function gridLevels(lower, upper, n, mode) {
    var levels = [];
    for (var i = 0; i <= n; i++) {
      levels.push(mode === 'geometric'
        ? lower * Math.pow(upper / lower, i / n)
        : lower + (upper - lower) * i / n);
    }
    return levels;
  }

  function gridBot(o) {
    // o: lower, upper, grids, investment, feePct, mode ('arithmetic'|'geometric'), subscription
    if (!(o.upper > o.lower && o.lower > 0 && o.grids >= 1 && o.investment > 0)) {
      return { error: 'invalid' };
    }
    var n = Math.floor(o.grids);
    var f = o.feePct / 100;
    var lv = gridLevels(o.lower, o.upper, n, o.mode);
    var perGrid = o.investment / n;
    var pcts = [];
    for (var i = 0; i < n; i++) {
      pcts.push((lv[i + 1] / lv[i]) * (1 - f) * (1 - f) - 1);
    }
    var minPct = Math.min.apply(null, pcts);
    var maxPct = Math.max.apply(null, pcts);
    var avgPct = pcts.reduce(function (a, b) { return a + b; }, 0) / n;
    var avgProfit = perGrid * avgPct;
    var cycles = null;
    if (o.subscription > 0 && avgProfit > 0) cycles = Math.ceil(o.subscription / avgProfit - 1e-9);
    return {
      levels: lv,
      perGrid: perGrid,
      step: o.mode === 'geometric' ? null : (o.upper - o.lower) / n,
      ratio: o.mode === 'geometric' ? Math.pow(o.upper / o.lower, 1 / n) : null,
      minPct: minPct * 100,
      maxPct: maxPct * 100,
      avgPct: avgPct * 100,
      minProfit: perGrid * minPct,
      maxProfit: perGrid * maxPct,
      avgProfit: avgProfit,
      cyclesToCover: cycles,
      feesEatProfit: minPct <= 0
    };
  }

  /* 3. Bot subscription annual cost. Prices are per month. */
  function annualCost(monthlyPrice, annualPerMonth) {
    var m = num(monthlyPrice) ? monthlyPrice * 12 : null;
    var a = num(annualPerMonth) ? annualPerMonth * 12 : null;
    return {
      monthlyBilling: m,
      annualBilling: a,
      saving: (m !== null && a !== null) ? m - a : null,
      savingPct: (m && a !== null) ? (m - a) / m * 100 : null
    };
  }

  /* 4a. Position size, crypto/spot or any linear instrument. */
  function positionCrypto(o) {
    // o: balance, riskPct, entry, stop, leverage (optional, >=1)
    var dist = Math.abs(o.entry - o.stop);
    if (!(dist > 0 && o.entry > 0 && o.balance > 0)) return { error: 'invalid' };
    var risk = o.balance * o.riskPct / 100;
    var units = risk / dist;
    var notional = units * o.entry;
    var lev = o.leverage && o.leverage >= 1 ? o.leverage : 1;
    return {
      riskAmount: risk,
      stopDistance: dist,
      stopDistancePct: dist / o.entry * 100,
      units: units,
      notional: notional,
      margin: notional / lev,
      exceedsBalance: notional / lev > o.balance,
      side: o.stop < o.entry ? 'long' : 'short'
    };
  }

  /* 4b. Forex, account in USD. Standard lot = 100,000 units of base.
   * pipSize 0.0001, or 0.01 for JPY quote.
   * quoteToUsd: how many USD one unit of the QUOTE currency is worth.
   *   XXX/USD -> 1; USD/JPY at 150 -> 1/150. */
  var FX_PAIRS = {
    'EUR/USD': { pip: 0.0001, usdQuote: true },
    'GBP/USD': { pip: 0.0001, usdQuote: true },
    'AUD/USD': { pip: 0.0001, usdQuote: true },
    'NZD/USD': { pip: 0.0001, usdQuote: true },
    'USD/JPY': { pip: 0.01, usdBase: true },
    'USD/CHF': { pip: 0.0001, usdBase: true },
    'USD/CAD': { pip: 0.0001, usdBase: true }
  };

  function pipValuePerLot(pair, rate) {
    var p = FX_PAIRS[pair];
    if (!p) return null;
    var inQuote = p.pip * 100000;
    if (p.usdQuote) return inQuote;
    if (!(rate > 0)) return null;
    return inQuote / rate; // USD base: convert quote to USD at the pair's own rate
  }

  function positionForex(o) {
    // o: balance (USD), riskPct, pair, entry, stop, rate (current pair rate; defaults to entry)
    var p = FX_PAIRS[o.pair];
    if (!p || !(o.balance > 0)) return { error: 'invalid' };
    var dist = Math.abs(o.entry - o.stop);
    if (!(dist > 0)) return { error: 'invalid' };
    var pips = dist / p.pip;
    var rate = o.rate > 0 ? o.rate : o.entry;
    var pv = pipValuePerLot(o.pair, rate);
    if (!pv) return { error: 'invalid' };
    var risk = o.balance * o.riskPct / 100;
    var lots = risk / (pips * pv);
    return {
      riskAmount: risk,
      stopPips: pips,
      pipValuePerLot: pv,
      lots: lots,
      units: lots * 100000,
      miniLots: lots * 10,
      microLots: lots * 100
    };
  }

  return {
    exchangeFees: exchangeFees,
    gridLevels: gridLevels,
    gridBot: gridBot,
    annualCost: annualCost,
    positionCrypto: positionCrypto,
    positionForex: positionForex,
    pipValuePerLot: pipValuePerLot,
    FX_PAIRS: FX_PAIRS
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = CalcMath;
