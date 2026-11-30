'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
require('../engine-ko-locale.js');
require('../engine-ko-common.js');
require('../engine-ko-postflop.js');
require('../engine-ko-preflop.js');
require('../engine-ko-models.js');

const {translate} = globalThis.RiverKorean;

test('UI translations cover four tabs, range errors and decisions after a solve', () => {
  for (const input of ['0 · PREFLOP LAB', '1 · SETUP/SOLVE POSTFLOP', '2 · BROWSE POSTFLOP',
    '3 · POSTFLOP REPORTS', 'All-in 100', 'NODE LOCKING', 'OOP range is empty', 'No flops match this filter.']) {
    assert.match(translate(input), /[가-힣]/, input);
  }
  assert.match(translate('All-in 100'), /100/);
  assert.match(translate('invalid range token: "K9z"'), /K9z/);
});

test('status fragments retain quantities, and notices retain the entered save name', () => {
  const status = translate('done · iter 3,000 · 0.02%');
  assert.doesNotMatch(status, /done|iter/);
  assert.match(status, /3,000/);
  assert.match(status, /0\.02%/);
  const name = 'River Study 2';
  const message = translate('"' + name + '" already exists — overwrite it?');
  assert.ok(message.includes(name));
  assert.match(message, /덮어/);
});

test('card, range and algorithm notation remain valid display strings', () => {
  for (const value of ['AKs', 'QcJc9c3d2d', 'AhKh', 'QQ:0.5,AKo', '6.25%', 'PCFR+']) {
    assert.equal(translate(value), value);
  }
});

test('precomputed chart captions translate game, depth, stage and situation together', () => {
  assert.equal(translate("'s pre-solved GTO chart at this point (Live cash · 8-max · 10% rake · 2.5x open · 100 bb):"),
    '의 프리플롭 전략 (라이브 캐시 · 8인 · 레이크 10% · 오픈 레이즈 2.5배 · 100bb) ·');
  assert.equal(translate('Pre-solved GTO charts · Tournament · 8-max · chip EV and ICM stages · In the money, 10% left · 40 bb'),
    '미리 계산한 GTO 차트 · 토너먼트 · 8인 · 칩 기대값과 ICM 단계 · 상금권 · 참가자의 10% 생존 · 40bb');
  assert.equal(translate(', BTN vs Seat 5 + CO call.'), ', BTN 대 5번 자리 + CO 콜.');
});

test('chart hand frequencies and exported lines retain actions, amounts and seats', () => {
  assert.equal(translate('AKs — 80% of combos still in range\nFold  12.5%\n3-bet 7.5 bb (3x)  87.5%'),
    'AKs — 해당 콤보의 80%가 레인지에 남아요\n폴드 12.5%\n3벳 7.5bb (3배) 87.5%');
  assert.equal(translate('BB vs BTN · 5.5bb pot · Pre-solved GTO charts · BTN Raise 2.5 bb · BB Call 1.5 bb'),
    'BB 대 BTN · 팟 5.5bb · 미리 계산한 GTO 차트 · BTN 레이즈 2.5bb · BB 콜 1.5bb');
  const tip = translate("BB: All-in 40 bb 0% of the time. Click to take this action. Never played here, so the spots after it may not be solved. 16 times SB's raise to 2.5 bb.");
  assert.doesNotMatch(tip, /click|never|times|raise/i);
  assert.match(tip, /SB의 레이즈 2\.5bb의 16배/);
});

test('all 169 hand labels keep their rank and suitedness, including numeric suited hands', () => {
  const ranks = 'AKQJT98765432';
  for (let i = 0; i < ranks.length; i++) {
    for (let j = 0; j < ranks.length; j++) {
      const hand = ranks[Math.min(i, j)] + ranks[Math.max(i, j)] + (i < j ? 's' : i > j ? 'o' : '');
      assert.equal(translate(hand), hand);
    }
  }
});
