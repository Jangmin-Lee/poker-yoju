const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { calculate } = require("../example-ev.js");
const hand = require("../example-hand-data.js");

const spot = { pot: 5.5, bet: 2.75, equity: 0.375 };
const evaluate = (callRate, overrides) => calculate({ ...spot, callRate, ...overrides });

test("folds return the existing pot, calls pay a share of the final pot net of the bet", () => {
  assert.equal(evaluate(0).betEV, 5.5);
  assert.equal(evaluate(1).betEV, 1.375);
  assert.equal(evaluate(1).checkEV, 2.0625);
  assert.equal(evaluate(1, { equity: 0 }).betEV, -2.75);
  assert.equal(evaluate(1, { equity: 1 }).betEV, 8.25);
  assert.equal(evaluate(1, { equity: 0.5 }).advantage, 0);
});

test("a change from the baseline and the advantage over checking answer different questions", () => {
  const baseline = evaluate(0.5);
  assert.equal(baseline.betEV, 3.4375);
  assert.equal(baseline.changeFromBaseline, 0);
  assert.equal(baseline.advantage, 1.375);
  const adjusted = evaluate(0.75);
  assert.equal(adjusted.changeFromBaseline, -1.03125);
  assert.equal(adjusted.advantage, 0.34375);
  assert.equal(evaluate(0.75, { baselineCallRate: 0.75 }).changeFromBaseline, 0);
});

test("checking overtakes betting at the reported call frequency", () => {
  const rate = evaluate(0).indifferenceCallRate;
  assert.ok(Math.abs(evaluate(rate).advantage) < 1e-12);
  assert.ok(evaluate(rate - 0.01).advantage > 0);
  assert.ok(evaluate(rate + 0.01).advantage < 0);
  assert.equal(evaluate(0, { equity: 0.5 }).indifferenceCallRate, 1);
  assert.equal(evaluate(0, { equity: 0.75 }).indifferenceCallRate, null);
  assert.equal(evaluate(0, { equity: 1 }).indifferenceCallRate, 0);
});

test("invalid chip values or percentages cannot silently produce an EV", () => {
  for (const bad of [{ pot: 0 }, { bet: -1 }, { equity: 1.01 }, { callRate: 50 }, { baselineCallRate: NaN }]) {
    assert.throws(() => evaluate(0.5, bad), RangeError);
  }
});

test("the bundled lesson reproduces from the chart and switches preferred action between 83% and 84%", () => {
  execFileSync(process.execPath, [require.resolve("../tools/generate_example_hand.cjs"), "--check"]);
  const decision = { pot: hand.pot, bet: hand.bet, equity: hand.showdown.equity };
  const baseline = calculate({ ...decision, callRate: 0.5 });
  assert.equal(baseline.betEV.toFixed(2), "3.46");
  assert.equal(baseline.checkEV.toFixed(2), "2.09");
  assert.ok(calculate({ ...decision, callRate: 0.83 }).advantage > 0);
  assert.ok(calculate({ ...decision, callRate: 0.84 }).advantage < 0);
});
