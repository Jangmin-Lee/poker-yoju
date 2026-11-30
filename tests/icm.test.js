'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {createPayout} = require('../icm.js');

test('three-way ICM agrees with independently enumerated first and second places', () => {
  const stacks = [60,30,10];
  const payout = createPayout([70,30], stacks);
  const second = .3 * 60/70 + .1 * 60/90;
  assert.ok(Math.abs(payout(stacks) - (.6 * 70 + second * 30)) < 1e-10);
  const fromOtherTable = createPayout([70,30], [60,30], [10]);
  assert.equal(fromOtherTable([60,30]), payout(stacks));
});

test('eliminated players are placed by starting stacks and equal stacks split prizes', () => {
  const prizes = [50,30,20,10];
  assert.equal(createPayout(prizes,[20,10,100],[50])([0,0,130]),20);
  assert.equal(createPayout(prizes,[10,20,100],[50])([0,0,130]),10);
  assert.equal(createPayout(prizes,[20,20,100],[50])([0,0,140]),15);
  assert.equal(createPayout(prizes,[30,20,100],[50])([0,20,130]),10);
});

test('winner-take-all uses stack share for all field sizes', () => {
  const payouts = createPayout([100],[100,50],Array(15).fill(10));
  assert.equal(payouts([75,75], 1),25);
});

test('large-field paired ICM placements match equal-stack expectation', () => {
  const prizes = [60,30,10];
  const utility = createPayout(prizes,[100,100],Array(10).fill(100),17);
  let total = 0;
  for (let i = 1; i <= 30000; i++) {
    const payout = utility([100,100],i);
    assert.equal(utility([100,100],i),payout);
    total += payout;
  }
  assert.ok(Math.abs(total / 30000 - 100/12) < .35);
});
