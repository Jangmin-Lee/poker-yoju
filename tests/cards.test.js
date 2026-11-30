'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { parseCard, cardText, parseCards, parseRange, rank, createDealer } = require('../cards.js');

function reproducible(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

test('card text and blocked-card validation', () => {
  for (let id = 0; id < 52; id++) assert.equal(parseCard(cardText(id)), id);
  assert.deepEqual(parseCards('10♣, 2♥ AS'), parseCards('Tc2hAs'));
  assert.throws(() => parseCards('Ks K♠'), /두 번/);
  assert.throws(() => parseCards('AsX'));
  assert.throws(() => rank(parseCards('As Ks Qs Js')));
  assert.throws(() => rank([0,1,2,3,0]), /중복/);
});

test('all 2,598,960 five-card hands match standard category cardinalities', () => {
  const counts = Array(9).fill(0);
  for (let a = 0; a < 48; a++)
    for (let b = a + 1; b < 49; b++)
      for (let c = b + 1; c < 50; c++)
        for (let d = c + 1; d < 51; d++)
          for (let e = d + 1; e < 52; e++)
            counts[rank([a,b,c,d,e]) >> 20]++;
  assert.deepEqual(counts, [1302540,1098240,123552,54912,10200,5108,3744,624,40]);
});

test('best five of seven handles ties, wheel, kickers, three pairs and double sets', () => {
  const s = cards => rank(parseCards(cards));
  assert.equal(s('Ah Kh Qh Jh Th 3d 3s'), s('Ah Kh Qh Jh Th As Ad'));
  assert.ok(s('2s 3s 4s 5s 6s Qh 9d') > s('As 2s 3s 4s 5s Qh 9d'));
  assert.ok(s('As Ad Qs Js 8h 5s 2h') > s('As Ad Qs Js 7h 5s 2h'));
  assert.ok(s('Qd Qs Qh As 9d 8d 2h') > s('Qd Qs Qh As 8d 7d 2h'));
  assert.ok(s('As Ah Ac Qs Qh Qc Jd') > s('Qs Qh Qc Ah Ad Kh 9h'));
  assert.ok(s('As Ah Kc Kh Qc Qh 2s') > s('As Ah Kc Kh Jc Jh 9s'));
  assert.ok(s('As Js 9s 8s 7s') > s('Ah Jh 9h 8h 6h'));
  assert.ok(s('2c 2h 2d 2s Ks') > s('2c 2h 2d 2s Qs'));
  assert.ok(s('As 2d 3c 4h 5h') < s('2d 3c 4h 5h 6s'));
  const deal = createDealer({ hero: parseCards('3d 9h'), ranges: ['random'] });
  const rng = reproducible(1);
  for (let trial = 0; trial < 1000; trial++) {
    const world = deal(rng);
    const seven = world.hands[0].concat(world.board);
    let best = -1;
    for (let i=0; i<7; i++) for (let j=i+1; j<7; j++) {
      best = Math.max(best, rank(seven.filter((_, k) => k !== i && k !== j)));
    }
    assert.equal(rank(seven), best);
  }
});

test('ranges expand exactly and combine overlapping tokens once', () => {
  for (const [text, size] of Object.entries({
    random: 1326, 'As Kh': 1, 'As??': 51, 'TT+': 30, AKo: 12, 'AQs+': 8, AK: 16,
    'A5s-A2s': 16, '98s-65s': 16, '77-99': 18, 'KK+, AcAd:30%': 12,
  })) assert.equal(parseRange(text).combos.length, size, text);
  assert.deepEqual(parseRange('AsKh:25%').combos[0].weight, 25);
  for (const text of ['B8','AAs','JAs','AA:0%','KK:105%', 'AA, KsKs','22-','AKs-AQo']) {
    assert.throws(() => parseRange(text), Error, text);
  }
});

test('weighted joint sampler conditions on compatibility, preserving relative weights', () => {
  // Five product-weight units are possible: (AcAd,KcKd) contributes 1,
  // (QcQd,AcAh) and (QcQd,KcKd) each contribute 2.
  const deal = createDealer({ hero: parseCards('2s3s'), ranges: ['AcAd:50%, QcQd', 'AcAh, KcKd'] });
  const rng = reproducible(42);
  let aces = 0;
  for (let i = 0; i < 20000; i++) {
    const world = deal(rng);
    if (world.hands[0].includes(parseCard('Ac'))) aces++;
    assert.equal(new Set([...world.hands.flat(), ...world.board, ...parseCards('2s3s')]).size, 11);
  }
  assert.ok(Math.abs(aces / 20000 - 0.2) < 0.012);
});

test('runouts respect known board, dead cards, random seats and fixed hands', () => {
  const hero = parseCards('AsKh'), board = parseCards('TsTd2h'), dead = parseCards('QcJc');
  const deal = createDealer({hero, board, dead, ranges: ['random', '99+', 'KdAd', '*']});
  const rng = reproducible(985);
  for (let i=0; i<200; i++) {
    const world = deal(rng);
    assert.deepEqual(world.board.slice(0,3), board);
    assert.deepEqual(new Set(world.hands[2]), new Set(parseCards('KdAd')));
    const all = [...hero, ...world.board, ...world.hands.flat(), ...dead];
    assert.equal(new Set(all).size, all.length);
  }
  assert.throws(() => createDealer({hero, board, dead, ranges:['AsAc']}));
  assert.throws(() => createDealer({hero, board, dead, ranges:['KK', 'KK']}));
  assert.throws(() => createDealer({hero, board:[hero[0], ...board.slice(0,2)], ranges:['random']}));
});

test('high-collision ranges use valid completion weights and detect impossible tuples', () => {
  const hero = parseCards('AsKh'), board = parseCards('Js7h6s4d3c');
  const feasible = createDealer({ hero, board, ranges: Array(5).fill('QQ,TT,99') });
  // Constant zero repeatedly proposes a collision until the exact fallback starts.
  const draw = feasible(() => 0);
  assert.equal(new Set(draw.hands.flat()).size, 10);
  const infeasible = createDealer({ hero, board, ranges: Array(5).fill('QQ,TT') });
  assert.throws(() => infeasible(reproducible(8)), /함께 배분/);
});
