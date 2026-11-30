// EV is the change in the bettor's stack from the current flop decision, in bb.
// A call samples the same weighted range as a check; both players then check down.
(function (root) {
  "use strict";

  function calculate({ pot, bet, equity, callRate, baselineCallRate = 0.5 }) {
    if (!Number.isFinite(pot) || pot <= 0 || !Number.isFinite(bet) || bet <= 0) {
      throw new RangeError("팟과 베팅액은 0보다 큰 유한한 숫자여야 해요.");
    }
    for (const value of [equity, callRate, baselineCallRate]) {
      if (!Number.isFinite(value) || value < 0 || value > 1) {
        throw new RangeError("에퀴티와 콜 빈도는 0에서 1 사이여야 해요.");
      }
    }

    const foldValue = pot;
    const checkEV = equity * pot;
    const calledValue = equity * (pot + 2 * bet) - bet;
    const betEV = (1 - callRate) * foldValue + callRate * calledValue;
    const baselineBetEV = (1 - baselineCallRate) * foldValue + baselineCallRate * calledValue;
    // Solve betEV = checkEV for the opponent's call frequency.
    const valueDifference = foldValue - calledValue;
    const crossing = valueDifference === 0 ? null : (foldValue - checkEV) / valueDifference;
    const indifferenceCallRate = crossing !== null && crossing >= 0 && crossing <= 1 ? Math.abs(crossing) : null;

    return { checkEV, betEV, foldValue, calledValue, changeFromBaseline: betEV - baselineBetEV,
      baselineBetEV, advantage: betEV - checkEV, indifferenceCallRate };
  }

  root.ExampleEV = { calculate };
  if (typeof module !== "undefined" && module.exports) module.exports = root.ExampleEV;
})(globalThis);
