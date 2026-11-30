/* Standard 52-card no-limit Hold'em cards, ranges, and showdown evaluation. */
(function () {
  'use strict';

  const ranks = '23456789TJQKA';
  const suits = 'cdhs';
  const suitLetters = { '♣': 'c', '♦': 'd', '♥': 'h', '♠': 's' };
  const deck = Array.from({ length: 52 }, (_, card) => card);
  const allRanks = (1 << 13) - 1;
  const rankScore = 0x100000;

  function normalize(text) {
    return String(text ?? '').replace(/10/g, 'T').replace(/[♣♦♥♠]/g, suit => suitLetters[suit]);
  }

  function parseCard(text) {
    const match = /^([2-9TJQKA])([cdhs])$/i.exec(normalize(text).trim());
    if (!match) throw new Error('카드를 As, Td처럼 숫자·무늬 순서로 입력하세요.');
    return ranks.indexOf(match[1].toUpperCase()) * 4 + suits.indexOf(match[2].toLowerCase());
  }

  function validId(card) { return Number.isInteger(card) && card >= 0 && card < 52; }

  function cardText(card) {
    if (!validId(card)) throw new Error('52장 덱에 없는 카드예요.');
    return ranks[card >> 2] + suits[card & 3];
  }

  function parseCards(text) {
    const compact = normalize(text).replace(/[\s,]+/g, '');
    if (compact.length % 2) throw new Error('각 카드의 숫자와 무늬를 모두 입력하세요. 예: As Kd');
    const cards = [];
    for (let i = 0; i < compact.length; i += 2) cards.push(parseCard(compact.slice(i, i + 2)));
    if (new Set(cards).size !== cards.length) throw new Error('같은 카드가 두 번 입력됐어요.');
    return cards;
  }

  // Rank masks have only 8,192 possible values. Precompute common operations once.
  const topFive = new Int32Array(allRanks + 1);
  const count = new Uint8Array(allRanks + 1);
  const straightHigh = new Int8Array(allRanks + 1).fill(-1);
  const highest = mask => 31 - Math.clz32(mask);
  for (let mask = 1; mask <= allRanks; mask++) {
    const top = highest(mask);
    const rest = mask ^ (1 << top);
    count[mask] = count[rest] + 1;
    topFive[mask] = ((top + 2) << 16) | (topFive[rest] >> 4);
    for (let high = 12; high >= 4; high--) {
      if (((mask >> (high - 4)) & 31) === 31) { straightHigh[mask] = high; break; }
    }
    if (straightHigh[mask] < 0 && (mask & 0x100f) === 0x100f) straightHigh[mask] = 3;
  }

  function rank(cards) {
    if (cards.length < 5 || cards.length > 7) throw new Error('쇼다운 평가는 카드 5~7장이 필요해요.');
    const suitMasks = [0, 0, 0, 0];
    let seen = 0, pairs = 0, trips = 0, quads = 0;
    for (const card of cards) {
      if (!validId(card)) throw new Error('52장 덱에 없는 카드예요.');
      const bit = 1 << (card >> 2);
      const suit = card & 3;
      if (suitMasks[suit] & bit) throw new Error('쇼다운 카드가 중복됐어요.');
      suitMasks[suit] |= bit;
      quads |= trips & bit;
      trips |= pairs & bit;
      pairs |= seen & bit;
      seen |= bit;
    }
    const flush = suitMasks.find(mask => count[mask] >= 5);
    if (flush && straightHigh[flush] >= 0) return 8 * rankScore + straightHigh[flush];
    if (quads) return 7 * rankScore + ((highest(quads) + 2) << 16) + highest(seen ^ quads);
    if (trips) {
      const set = highest(trips);
      const restPairs = pairs ^ (1 << set);
      if (restPairs) return 6 * rankScore + ((set + 2) << 16) + highest(restPairs);
    }
    if (flush) return 5 * rankScore + topFive[flush];
    if (straightHigh[seen] >= 0) return 4 * rankScore + straightHigh[seen];
    if (trips) return 3 * rankScore + ((highest(trips) + 2) << 16) + ((topFive[seen ^ trips] >> 4) & 0xff00);
    if (pairs && (pairs & (pairs - 1))) {
      const first = highest(pairs);
      const second = highest(pairs ^ (1 << first));
      const kicker = highest(seen ^ (1 << first) ^ (1 << second));
      return 2 * rankScore + ((first + 2) << 16) + ((second + 2) << 12) + kicker;
    }
    if (pairs) return rankScore + ((highest(pairs) + 2) << 16) + ((topFive[seen ^ pairs] >> 4) & 0xfff0);
    return topFive[seen];
  }

  function handClass(text) {
    const match = /^([2-9TJQKA])([2-9TJQKA])([so]?)$/i.exec(text);
    if (!match) throw new Error('핸드 범위 표기를 확인하세요: ' + text);
    const first = ranks.indexOf(match[1].toUpperCase());
    const second = ranks.indexOf(match[2].toUpperCase());
    const type = match[3].toLowerCase();
    if (first < second || (first === second && type)) throw new Error('높은 랭크를 먼저 쓰고, 페어에는 s/o를 붙이지 마세요: ' + text);
    return { first, second, type };
  }

  function expandClass(start, end, visit) {
    const df = end.first - start.first, ds = end.second - start.second;
    if (start.type !== end.type || (start.first === start.second) !== (end.first === end.second) ||
        (df && ds && df !== ds)) throw new Error('같은 종류의 핸드로 구간을 입력하세요. 예: 99-66, A5s-A2s, 98s-65s');
    for (let i = 0; i <= Math.max(Math.abs(df), Math.abs(ds)); i++) {
      const first = start.first + i * Math.sign(df), second = start.second + i * Math.sign(ds);
      for (let s = 0; s < 4; s++) {
        for (let t = 0; t < 4; t++) {
          if (first === second && s >= t) continue;
          if ((start.type === 's' && s !== t) || (start.type === 'o' && s === t)) continue;
          visit(first * 4 + s, second * 4 + t);
        }
      }
    }
  }

  function parseRange(text) {
    const source = normalize(text).trim().replace(/([2-9TJQKA][cdhs])\s+([2-9TJQKA][cdhs])(?=\s|:|,|$)/gi, '$1$2');
    if (!source) throw new Error('상대 핸드 범위를 입력하세요. 모두 허용하려면 random을 입력하세요.');
    const weights = new Float64Array(52 * 52);
    for (const part of source.split(/[,\s]+/).filter(Boolean)) {
      const segments = part.split(':');
      const token = segments[0];
      const weightText = segments[1];
      const weight = weightText === undefined ? 100 : Number(weightText.replace(/%$/, ''));
      if (segments.length > 2 || !Number.isFinite(weight) || weight <= 0 || weight > 100) {
        throw new Error('범위 가중치는 0 초과 100 이하로 입력하세요. 예: AKs:50%');
      }
      const visit = (a, b) => {
        const key = Math.min(a, b) * 52 + Math.max(a, b);
        weights[key] = Math.max(weights[key], weight);
      };
      if (/^(random|any|\*)$/i.test(token)) {
        for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) visit(a, b);
      } else if (/^[2-9TJQKA][cdhs](?:\?\??|\*)$/i.test(token)) {
        const known = parseCard(token.slice(0, 2));
        for (const card of deck) if (card !== known) visit(known, card);
      } else if (/^(?:[2-9TJQKA][cdhs]){2}$/i.test(token)) {
        const [a, b] = parseCards(token);
        visit(a, b);
      } else {
        const [first, last, extra] = token.replace(/\+$/, '').split('-');
        if (!first || extra !== undefined || (last !== undefined && (!last || token.endsWith('+')))) throw new Error('핸드 범위 구간을 확인하세요: ' + token);
        const start = handClass(first);
        let end = last ? handClass(last) : start;
        if (token.endsWith('+')) {
          end = start.first === start.second ? { first: 12, second: 12, type: '' }
            : { first: start.first, second: start.first - 1, type: start.type };
        }
        expandClass(start, end, visit);
      }
    }
    const combos = [];
    for (let a = 0; a < 52; a++) {
      for (let b = a + 1; b < 52; b++) {
        const weight = weights[a * 52 + b];
        if (weight) combos.push({ a, b, weight });
      }
    }
    if (!combos.length) throw new Error('상대 범위에 가능한 조합이 없어요.');
    return { combos, random: combos.length === 1326 && combos.every(c => c.weight === combos[0].weight) };
  }

  function sampler(choices) {
    const cumulative = [];
    let mass = 0;
    for (const choice of choices) { mass += choice.weight; cumulative.push(mass); }
    return rng => {
      const pick = rng() * mass;
      let lo = 0, hi = choices.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (pick < cumulative[mid]) hi = mid;
        else lo = mid + 1;
      }
      return choices[lo];
    };
  }

  // Strongly overlapping ranges can make rejection impractical. When that
  // happens, cache the total product-weight of the legal continuations at
  // each state, so each draw can pick a branch in proportion to its mass.
  function conditionalSampler(seats, impossible) {
    const choices = seats.map(seat => {
      const largest = Math.max(...seat.combos.map(combo => combo.weight));
      return seat.combos.map(combo => ({
        ...combo, weight: combo.weight / largest,
        mask: (1n << BigInt(combo.a)) | (1n << BigInt(combo.b)),
      }));
    });
    const memo = choices.map(() => new Map());
    let operations = 0;
    const limit = Symbol('state budget');
    function mass(index, used) {
      if (index === seats.length) return 1;
      const stored = memo[index].get(used);
      if (stored !== undefined) return stored;
      operations += choices[index].length;
      if (operations > 1000000) throw limit;
      let total = 0;
      for (const combo of choices[index]) {
        if (!(combo.mask & used)) total += combo.weight * mass(index + 1, used | combo.mask);
      }
      memo[index].set(used, total);
      return total;
    }
    try {
      if (!mass(0, 0n)) impossible();
    } catch (error) {
      if (error === limit) return null;
      throw error;
    }
    return (rng, hands, occupied) => {
      let used = 0n;
      for (let index = 0; index < seats.length; index++) {
        let ticket = rng() * mass(index, used);
        let selected;
        for (const combo of choices[index]) {
          if (combo.mask & used) continue;
          const weight = combo.weight * mass(index + 1, used | combo.mask);
          if (weight <= 0) continue;
          selected = combo;
          ticket -= weight;
          if (ticket < 0) break;
        }
        used |= selected.mask;
        occupied[selected.a] = occupied[selected.b] = 1;
        hands[seats[index].seat] = [selected.a, selected.b];
      }
    };
  }

  function createDealer({ hero, board = [], dead = [], ranges }) {
    if (hero.length !== 2 || ![0,3,4,5].includes(board.length)) throw new Error('내 패는 2장, 보드는 0·3·4·5장이어야 해요.');
    const known = [...hero, ...board, ...dead];
    if (!known.every(validId) || new Set(known).size !== known.length) throw new Error('내 패·보드·제외 카드에 잘못됐거나 중복된 카드가 있어요.');
    if (known.length + ranges.length * 2 + 5 - board.length > 52) throw new Error('남은 덱으로 모든 플레이어와 보드에 카드를 배분할 수 없어요.');
    const occupied = new Uint8Array(52);
    for (const card of known) occupied[card] = 1;
    const shuffledSeats = [], fixed = [], restricted = [];
    ranges.forEach((source, seat) => {
      const range = typeof source === 'string' ? parseRange(source) : source;
      if (range.random) shuffledSeats.push(seat);
      else restricted.push({ seat, combos: range.combos });
    });
    function impossible() { throw new Error('상대 범위와 알려진 카드가 충돌해 함께 배분할 수 없어요. 범위를 확인하세요.'); }
    // Propagate forced hands before sampling to avoid rejecting on known blockers.
    let changed;
    do {
      changed = false;
      for (let i = restricted.length - 1; i >= 0; i--) {
        const seat = restricted[i];
        seat.combos = seat.combos.filter(({ a, b }) => !occupied[a] && !occupied[b]);
        if (!seat.combos.length) impossible();
        if (seat.combos.length === 1) {
          const { a, b } = seat.combos[0];
          occupied[a] = occupied[b] = 1;
          fixed.push({ seat: seat.seat, a, b });
          restricted.splice(i, 1);
          changed = true;
        }
      }
    } while (changed);
    restricted.sort((a, b) => a.combos.length - b.combos.length);
    const allRestricted = restricted.slice();
    const available = deck.filter(card => !occupied[card]);

    // Precondition the smallest ranges together. Sampling compatible tuples by
    // product weight exactly preserves the joint law, even with shared blockers.
    let groupSize = 0, combinations = 1;
    while (groupSize < restricted.length && (combinations *= restricted[groupSize].combos.length) <= 40000) groupSize++;
    const grouped = restricted.splice(0, groupSize);
    let drawGroup = null;
    if (grouped.length) {
      const tuples = [], partial = [];
      function enumerate(index, weight) {
        if (index === grouped.length) { tuples.push({ hands: partial.slice(), weight }); return; }
        for (const combo of grouped[index].combos) {
          if (occupied[combo.a] || occupied[combo.b]) continue;
          occupied[combo.a] = occupied[combo.b] = 1;
          partial.push(combo);
          enumerate(index + 1, weight * combo.weight / 100);
          partial.pop();
          occupied[combo.a] = occupied[combo.b] = 0;
        }
      }
      enumerate(0, 1);
      if (!tuples.length) impossible();
      drawGroup = sampler(tuples);
    }
    for (const seat of restricted) seat.draw = sampler(seat.combos);
    let drawConditional;
    return function deal(rng = Math.random) {
      const hands = Array(ranges.length);
      for (const fixedSeat of fixed) hands[fixedSeat.seat] = [fixedSeat.a, fixedSeat.b];
      let used;
      for (let attempt = 0; ; attempt++) {
        if (attempt >= 5000) throw new Error('상대 범위가 지나치게 겹쳐 표본을 만들기 어려워요. 고정 패·좁은 범위를 확인하거나 넓혀 주세요.');
        used = occupied.slice();
        if (attempt === 100 && drawConditional === undefined) {
          drawConditional = conditionalSampler(allRestricted, impossible);
        }
        if (drawConditional) { drawConditional(rng, hands, used); break; }
        if (drawGroup) {
          const { hands: chosen } = drawGroup(rng);
          for (let i = 0; i < grouped.length; i++) {
            const { a, b } = chosen[i];
            hands[grouped[i].seat] = [a, b];
            used[a] = used[b] = 1;
          }
        }
        let collision = false;
        for (const seat of restricted) {
          const { a, b } = seat.draw(rng);
          if (used[a] || used[b]) { collision = true; break; }
          used[a] = used[b] = 1;
          hands[seat.seat] = [a, b];
        }
        if (!collision) break;
      }
      // Unrestricted seats can be drawn last since the number of available
      // uniform combinations is identical for every compatible restricted deal.
      const left = available.filter(card => !used[card]);
      function draw() {
        const index = Math.floor(rng() * left.length);
        const card = left[index];
        left[index] = left[left.length - 1];
        left.pop();
        return card;
      }
      for (const seat of shuffledSeats) hands[seat] = [draw(), draw()];
      const runout = board.slice();
      while (runout.length < 5) runout.push(draw());
      return { hands, board: runout };
    };
  }

  const api = { parseCard, parseCards, cardText, rank, parseRange, createDealer };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof globalThis !== 'undefined') globalThis.HoldemCards = api;
})();
