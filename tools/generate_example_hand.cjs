'use strict';

// Rebuild with Node.js. Uses the installed chart file and no network or solver session.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { parseCards, parseRange, cardText, rank } = require('../cards.js');
const root = path.join(__dirname, '..');
const chartFile = 'charts/river-notes-preflop.json';
const pack = JSON.parse(fs.readFileSync(path.join(root, chartFile), 'utf8'));
const digits = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const ranks = [...'AKQJT98765432'];
const hands = ranks.flatMap((a, i) => ranks.map((b, j) => {
  if (i === j) return a + b;
  return i < j ? a + b + 's' : b + a + 'o';
}));
const packedOrder = [...hands].sort();

function stage(position, history, selected) {
  const matches = pack.spots.filter(s => s[4] === 40 && s[8] === position &&
    s[13] === history && s[14] === '2.5bb' && s[1] === '리버 노트 · 3인 캐시');
  assert.equal(matches.length, 1);
  const record = matches[0];
  // Range Lab stores actions separately in ASCII-sorted class order.
  // Normalize each column after 64-level quantization, as its chart viewer does.
  const columns = hands.map(hand => {
    const i = packedOrder.indexOf(hand);
    const weights = record[10].map(row => digits.indexOf(row[i]));
    assert.ok(weights.every(w => w >= 0));
    const sum = weights.reduce((a, b) => a + b, 0);
    assert.ok(sum > 0);
    return weights.map(w => w / sum);
  });
  const actions = record[9].map(([code], a) => {
    const byHand = columns.map(column => column[a]);
    // Each of the three positions acts for the first time on this line.
    const mass = byHand.reduce((sum, w, i) => sum + w * classSize(hands[i]), 0);
    return { code, frequency: mass / 1326, byHand };
  });
  assert.ok(actions.some(a => a.code === selected));
  return { position, selected, actions };
}

function classSize(hand) {
  if (hand.length === 2) return 6;
  return hand.endsWith('s') ? 4 : 12;
}

// The Range Lab export handed to the postflop engine rounds partial weights
// to three decimals and drops negligible classes (rangelab.rs, export).
function reachCombos(action) {
  return action.byHand.flatMap((frequency, i) => {
    if (frequency <= 0.005) return [];
    const weight = frequency > 0.995 ? 1000 : Math.round(frequency * 1000);
    return parseRange(hands[i]).combos.map(({ a, b }) => ({ a, b, weight }));
  });
}

function showdown(hero, flop, reach) {
  const known = new Set([...hero, ...flop]);
  assert.equal(known.size, 5);
  const opponents = reach.filter(({ a, b }) => !known.has(a) && !known.has(b));
  const deck = Array.from({ length: 52 }, (_, i) => i).filter(i => !known.has(i));
  let wins = 0, ties = 0, losses = 0;
  const board = [...flop, 0, 0];
  // Future actions are all checks, so the order of turn and river cannot
  // change the payout. Every compatible opponent combo has C(45,2) runouts.
  for (let i = 0; i < deck.length; i++) {
    board[3] = deck[i];
    for (let j = i + 1; j < deck.length; j++) {
      board[4] = deck[j];
      const heroScore = rank([...hero, ...board]);
      for (const { a, b, weight } of opponents) {
        if (a === deck[i] || b === deck[i] || a === deck[j] || b === deck[j]) continue;
        const score = rank([a, b, ...board]);
        if (heroScore > score) wins += weight;
        else if (heroScore === score) ties += weight;
        else losses += weight;
      }
    }
  }
  const runoutsPerCombo = 45 * 44 / 2;
  const total = wins + ties + losses;
  assert.equal(total, runoutsPerCombo * opponents.reduce((mass, h) => mass + h.weight, 0));
  return { equity: (wins + ties / 2) / total, win: wins / total, tie: ties / total,
    loss: losses / total, combos: opponents.length, runoutsPerCombo };
}

const stages = [stage('BTN', '', 'R2.5'), stage('SB', 'R2.5', 'F'), stage('BB', 'R2.5-F', 'C')];
const chosen = stages.map(s => s.actions.find(a => a.code === s.selected));
const bbReach = reachCombos(chosen[2]);
const hero = parseCards('Qh Jh');
const flop = parseCards('9s 7d 2c');
const villain = parseCards('Kc 9h');
const runout = parseCards('4c Qd');
const board = [...flop, ...runout];
assert.equal(new Set([...hero, ...villain, ...board]).size, 9);
function includesCards(range, two) {
  return range.some(({ a, b }) => two.includes(a) && two.includes(b));
}
assert.ok(includesCards(reachCombos(chosen[0]), hero));
assert.ok(includesCards(bbReach, villain));

const heroScore = rank([...hero, ...board]);
const villainScore = rank([...villain, ...board]);
// The final board is an illustrative, legal call branch. Verify the two Korean
// hand descriptions against the evaluator's category and paired rank.
assert.equal(heroScore >>> 20, 1);
assert.equal(villainScore >>> 20, 1);
assert.equal((heroScore >>> 16) & 15, 12);
assert.equal((villainScore >>> 16) & 15, 9);
assert.ok(heroScore > villainScore);
const { config, engine_revision: engineRevision } = pack.metadata;
assert.deepEqual(config.positions, ['BTN', 'SB', 'BB']);
assert.deepEqual(config.posts, [0, 0.5, 1]);
assert.equal(config.ante, 0);
assert.equal(config.rake_pct, 0);
const open = config.open_raises[0];
assert.equal(chosen[0].code, 'R' + open);
const pot = open * 2 + config.posts[1];
const data = {
  heroCards: hero.map(cardText), heroClass: 'QJs', flop: flop.map(cardText),
  stack: 40, pot, bet: pot / 2, remainingStack: 40 - open,
  chart: { hands, stages },
  showdown: showdown(hero, flop, bbReach),
  result: {
    villainCards: villain.map(cardText), turn: cardText(runout[0]), river: cardText(runout[1]),
    winner: 'hero', heroHand: '퀸 한 쌍', villainHand: '9 한 쌍',
  },
  source: { engineRevision, chartFile },
};

const output = path.join(root, 'example-hand-data.js');
// Keep primitive arrays compact and the surrounding data readable.
const body = JSON.stringify(data, null, 2).replace(/\[[^\[\]{}]*\]/g, s => JSON.stringify(JSON.parse(s)));
const content = '// Generated by tools/generate_example_hand.cjs from the bundled GTOpen chart.\n' +
  'globalThis.RiverExampleHand = ' + body + ';\n' +
  "if (typeof module !== 'undefined' && module.exports) module.exports = globalThis.RiverExampleHand;\n";
if (process.argv.includes('--check')) assert.equal(fs.readFileSync(output, 'utf8'), content);
else fs.writeFileSync(output, content);
