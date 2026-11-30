'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { prepare } = require('../simulation.js');

function seat(range, overrides = {}) {
  return {
    range,
    stack: 100,
    committed: 10,
    street: 0,
    status: 'active',
    fold: 0,
    raise: 0,
    bet: 0,
    size: 50,
    ...overrides,
  };
}
function spot(overrides = {}) {
  return {
    hero: 'Ac Ad',
    board: '2c 4d 7h 9c Ts',
    dead: '',
    button: 1,
    bb: 2,
    minRaise: 2,
    seats: [seat('random'), seat('Kh Kd')],
    raises: [10],
    allIn: false,
    future: 'policy',
    behavior: 'fixed',
    seed: 15,
    ...overrides,
  };
}
function simulate(c, n = 2, options = {}) {
  const sim = prepare(c, options);
  sim.run(n);
  return sim.result();
}
const outcome = (result, id) => result.actions.find((a) => a.id === id);
const near = (actual, expected, tolerance = 1e-8) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, actual + ' vs ' + expected);

test('known river decisions separate new investments from sunk chips', () => {
  const r = simulate(spot());
  assert.equal(r.equity, 1);
  assert.equal(outcome(r, 'check').ev, 20);
  assert.equal(outcome(r, 'to-10').ev, 30);
  assert.equal(outcome(r, 'to-10').se, 0);
  assert.equal(r.comparisons[0].delta, -10);
});

test('fold wins contributions but returned overbet is never raked', () => {
  const r = simulate(
    spot({ rake: 10, seats: [seat('random'), seat('KhKd', { fold: 100 })], allIn: true }),
  );
  near(outcome(r, 'to-100').ev, 18);
  assert.equal(outcome(r, 'to-100').foldThrough, 1);
  assert.equal(outcome(r, 'check').foldThrough, null);
});

test('returns unmatched chips, side pots, and splits exactly when short stack holds winning hand', () => {
  const c = spot({
    seats: [
      seat('random', { stack: 40, committed: 10, street: 0 }),
      seat('KhKd', { stack: 0, committed: 110, street: 100, status: 'acted' }),
      seat('7s7d', { stack: 0, committed: 30, street: 20, status: 'acted' }),
    ],
    allIn: true,
  });
  // Hero wins the side pot of 40, while the short set wins 90. The deep king
  // receives its 60 uncalled. EV of the new 40 investment is zero.
  const got = [];
  const r = simulate(c, 1, {
    utility: (stacks) => {
      got.push(stacks);
      return stacks[0];
    },
    baseline: 40,
  });
  assert.deepEqual(
    r.actions.map((a) => a.id),
    ['fold', 'call'],
  );
  assert.deepEqual(got[1], [40, 60, 90]);
  assert.equal(outcome(r, 'call').ev, 0);
  assert.equal(outcome(r, 'fold').icmEV, 0);
  const tied = simulate(spot({ board: '2s 3s 4s 5s 6s' }));
  assert.equal(tied.equity, 0.5);
  assert.equal(outcome(tied, 'to-10').ev, 10);
});

test('orphan dead excess belongs to deepest live claim, not short all-in', () => {
  const c = spot({
    hero: '7s7d',
    seats: [
      seat('random', { stack: 5, committed: 15 }),
      seat('KhKd', { stack: 0, committed: 60, street: 5, status: 'acted' }),
      seat('QcQd', { stack: 10, committed: 100, status: 'folded' }),
      seat('JhJd', { stack: 20, committed: 100, status: 'folded' }),
    ],
    raises: [],
  });
  const finals = [];
  simulate(c, 1, {
    utility: (stacks) => {
      finals.push(stacks);
      return stacks[0];
    },
  });
  assert.deepEqual(finals[1], [80, 200, 10, 20]);
});

test('rake applies once across contested layers, capped; no flop no drop', () => {
  const c = spot({
    board: '',
    rake: 30,
    rakeCap: 3,
    noFlopNoDrop: true,
    raises: [20],
    seats: [
      seat('random', { committed: 5, street: 0 }),
      seat('KhKd', { fold: 100, committed: 10, street: 5 }),
    ],
  });
  assert.equal(outcome(simulate(c), 'to-20').ev, 15);
  assert.equal(outcome(simulate({ ...c, noFlopNoDrop: false }), 'to-20').ev, 12);
});

test('cumulative short all-ins reopen previously acted players at exactly a full raise', () => {
  function example(thirdTo) {
    return spot({
      seats: [
        seat('random', { committed: 10, street: 10, raise: 100 }),
        seat('KhKd', { stack: 5, street: 10, committed: 10, raise: 100, bet: 100 }),
        seat('QhQd', { stack: thirdTo - 10, street: 10, committed: 10, raise: 100 }),
        seat('JhJd', { stack: 100, street: 10, committed: 10 }),
      ],
      raises: [],
      minRaise: 10,
    });
  }
  assert.equal(outcome(simulate(example(19)), 'check').ev, 63);
  // At 20 the cumulative raise has reopened hero: hero raises and the deep
  // opponent pays that raise, yielding more than just the 65-chip call EV.
  assert.ok(outcome(simulate(example(20)), 'check').ev > 65);
});

test('a short all-in raise allowed; even an all-in cannot raise if betting is closed', () => {
  const c = spot({
    seats: [seat('random', { stack: 13 }), seat('KhKd', { committed: 10, street: 10 })],
    raises: [],
    minRaise: 10,
    allIn: true,
  });
  assert.equal(outcome(simulate(c), 'to-13').ev, 23);
  assert.deepEqual(
    prepare({ ...c, heroCanRaise: false }).actions.map((a) => a.id),
    ['fold', 'call'],
  );
  assert.throws(() => prepare({ ...c, raises: [12] }), /레이즈/);
});

test('checkdown closes current betting first; per-street overrides drive later bets', () => {
  const seats = [seat('random'), seat('KhKd', { bet: 100, streets: { river: { bet: 0 } } })];
  const c = spot({ seats, board: '2c 4d 7h', dead: '', raises: [], button: 0 });
  const seen = [];
  for (const future of ['checkdown', 'policy']) {
    simulate({ ...c, future }, 1, {
      utility: (stacks) => {
        seen.push(stacks);
        return 0;
      },
    });
  }
  // Hand strengths may change, but another street of betting must increase
  // the difference between the two terminal stacks.
  const spread = (s) => Math.abs(s[0] - s[1]);
  assert.ok(spread(seen[1]) > spread(seen[0]));
  near(
    seen[0].reduce((a, b) => a + b),
    220,
  );
  near(
    seen[1].reduce((a, b) => a + b),
    220,
  );
});

test('button controls who opens postflop when further betting is enabled', () => {
  const c = spot({
    board: '2c 4d 7h 9c',
    seats: [
      seat('random', { status: 'active', bet: 100, fold: 100 }),
      seat('KhKd', { status: 'acted', bet: 100, fold: 100 }),
    ],
    raises: [],
  });
  assert.equal(outcome(simulate({ ...c, button: 0 }), 'check').ev, 0);
  assert.equal(outcome(simulate({ ...c, button: 1 }), 'check').ev, 20);
});

test('independent fixed frequencies, paired sampling, seeded chunks and ICM utility', () => {
  const c = spot({
    seats: [seat('random'), ...['KhKd', 'QhQd', 'JhJd', '8h8d'].map((h) => seat(h, { fold: 50 }))],
  });
  const a = prepare(c),
    b = prepare(c);
  a.run(5000);
  b.run(1000);
  b.run(4000);
  assert.deepEqual(a.result(), b.result());
  near(outcome(a.result(), 'to-10').foldThrough, 1 / 16, 0.015);
  const z = simulate(c, 8, { utility: (stacks) => stacks[0] * 2, baseline: 200 });
  for (const action of z.actions) {
    near(action.icmEV, action.ev * 2);
    near(action.icmSE, action.se * 2);
  }
});

test('multiway rake cap is shared between main and side pots', () => {
  const setup = spot({
    rake: 10,
    rakeCap: 3,
    seats: [
      seat('random', { stack: 40, committed: 10 }),
      seat('KhKd', { stack: 0, committed: 110, street: 100, status: 'acted' }),
      seat('7s7d', { stack: 0, committed: 30, street: 20, status: 'acted' }),
    ],
    raises: [],
  });
  const terminal = [];
  simulate(setup, 1, {
    utility(stacks) {
      terminal.push(stacks);
      return stacks[0];
    },
  });
  const [hero, deep, short] = terminal[1];
  near(deep, 60);
  near(hero, 40 * (127 / 130));
  near(short, 90 * (127 / 130));
  near(hero + deep + short, 187);
});

test('short blind preserves the full bring-in while both deep opponents have chips', () => {
  const setup = spot({
    board: '',
    bb: 10,
    minRaise: 10,
    raises: [15],
    seats: [seat('random'), seat('KhKd'), seat('QhQd', { committed: 5, street: 5, stack: 0 })],
  });
  assert.throws(() => prepare(setup), /최소 20칩/);
  assert.ok(prepare({ ...setup, raises: [20] }).actions.some((a) => a.to === 20));
  // Heads up, no opponent can match the full bring-in. Only the 5 is at risk.
  const headsUp = { ...setup, seats: [seat('random', { committed: 0 }), setup.seats[2]] };
  const all = simulate(headsUp, 30);
  assert.equal(all.actions.length, 2);
  near(outcome(all, 'call').ev, all.equity * 10 - 5);
});

test('ten-seat adaptive policy conserves every chip across fold/call/raises over all streets', () => {
  const seats = Array.from({ length: 10 }, (_, i) =>
    seat('random', {
      stack: 100 + 10 * i,
      street: i === 9 ? 4 : 0,
      committed: 10 + (i === 9 ? 4 : 0),
      raise: 30,
      fold: 30,
      bet: 50,
    }),
  );
  const setup = spot({
    board: '',
    behavior: 'adaptive',
    seats,
    button: 9,
    raises: [10, 50],
    allIn: true,
    deadPot: 3,
  });
  const total = seats.reduce((sum, s) => sum + s.stack + s.committed, 3);
  const result = simulate(setup, 200, {
    utility(stacks) {
      near(
        stacks.reduce((sum, stack) => sum + stack, 0),
        total,
        1e-7,
      );
      assert.ok(stacks.every((stack) => stack >= 0 && Number.isFinite(stack)));
      return stacks[0];
    },
    baseline: seats[0].stack,
  });
  for (const a of result.actions) near(a.icmEV, a.ev);
});

test('first matching hand/price rule overrides base behavior only at a matching decision', () => {
  const rules = [
    { street: 'turn', range: 'KK', fold: 100 },
    { street: 'river', facing: 'free', range: 'KK', fold: 100, bet: 0 },
    { street: 'river', facing: 'bet', range: 'KK+:2%', minPrice: 25, maxPrice: 25, fold: 100 },
    { street: 'river', facing: 'bet', range: 'random', fold: 0 },
  ];
  const setup = spot({
    behavior: 'adaptive',
    raises: [5, 10],
    seats: [seat('random'), seat('KhKd', { rules })],
  });
  const r = simulate(setup, 20);
  assert.equal(outcome(r, 'to-5').foldThrough, 0);
  assert.equal(outcome(r, 'to-5').ev, 25);
  assert.equal(outcome(r, 'to-10').foldThrough, 1);
  assert.equal(outcome(r, 'to-10').ev, 20);
  assert.equal(outcome(r, 'check').ev, 20);
  const nonmatch = simulate({ ...setup, seats: [seat('random'), seat('QdQh', { rules })] });
  assert.equal(outcome(nonmatch, 'to-10').ev, 30);
  const differentOrder = [rules[3], rules[2]];
  const precedence = simulate({
    ...setup,
    seats: [seat('random'), seat('KhKd', { rules: differentOrder })],
  });
  assert.equal(outcome(precedence, 'to-10').ev, 30);
});

test('a matched rule uses exact frequencies under adaptive mode, regardless of hand strength', () => {
  // 7s7d flops a set on this runout. Even for that strong hand, the matched
  // policy folds to a river wager half the time without a strength adjustment.
  const setup = spot({
    behavior: 'adaptive',
    seats: [
      seat('random'),
      seat('7s7d', {
        rules: [{ range: '7s7d', facing: 'bet', fold: 50, raise: 0 }],
      }),
    ],
  });
  const r = simulate(setup, 6000);
  near(outcome(r, 'to-10').foldThrough, 0.5, 0.022);
});

test('rule parser identifies the seat, rule, bounds, and invalid ranges', () => {
  for (const invalid of [
    { minPrice: 31, maxPrice: 30 },
    { range: 'ABC' },
    { fold: 90, raise: 11 },
    { facing: 'shove' },
    { street: 'showdown' },
    { size: -1 },
  ]) {
    assert.throws(
      () => prepare(spot({ seats: [seat('random'), seat('KhKd', { rules: [{}, invalid] })] })),
      /상대 1 규칙 2/,
    );
  }
});

test('a short defender faces the same effective price for 100 and 1,000 when only 100 can be called', () => {
  const scenario = spot({
    behavior: 'adaptive',
    raises: [100, 1000],
    seats: [seat('random', { stack: 1000 }), seat('KhKd', { stack: 100, fold: 45, raise: 5 })],
  });
  const r = simulate(scenario, 3000);
  const capped = outcome(r, 'to-100'),
    excess = outcome(r, 'to-1000');
  assert.equal(excess.foldThrough, capped.foldThrough);
  assert.equal(excess.ev, capped.ev);
  assert.equal(r.comparisons.find((p) => p.a === 'to-100' && p.b === 'to-1000').se, 0);
  scenario.seats[1].rules = [{ facing: 'bet', minPrice: 45, maxPrice: 46, fold: 100, raise: 0 }];
  const fixed = simulate(scenario, 10);
  assert.equal(outcome(fixed, 'to-100').foldThrough, 1);
  assert.equal(outcome(fixed, 'to-1000').foldThrough, 1);
});
