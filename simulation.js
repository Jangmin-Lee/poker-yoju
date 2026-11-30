/* No-limit hold'em decision EV under explicitly supplied player policies. */
(function () {
  'use strict';
  const cards =
    typeof module === 'object' && module.exports ? require('./cards.js') : globalThis.HoldemCards;
  const streetNames = ['preflop', 'flop', 'turn', 'river'];
  const boardCounts = [0, 3, 4, 5];
  const eps = 1e-9;

  function numeric(value, label, min = 0, max = 1e12) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
      throw new Error(label + ' 입력 범위를 확인해 주세요.');
    }
    return value;
  }

  function makeRng(seed) {
    let n = seed >>> 0;
    return () => {
      n = (n + 0x6d2b79f5) >>> 0;
      let h = Math.imul(n ^ (n >>> 15), 1 | n);
      h ^= h + Math.imul(h ^ (h >>> 7), h | 61);
      return ((h ^ (h >>> 14)) >>> 0) / 4294967296;
    };
  }

  function profile(p, label) {
    const fold = numeric(p.fold ?? 35, label + ' 폴드율', 0, 100);
    const raise = numeric(p.raise ?? 10, label + ' 레이즈율', 0, 100);
    if (fold + raise > 100 + eps)
      throw new Error(label + ' 폴드율과 레이즈율의 합은 100% 이하여야 해요.');
    return {
      fold: fold / 100,
      raise: raise / 100,
      call: Math.max(0, 100 - fold - raise) / 100,
      bet: numeric(p.bet ?? 35, label + ' 베팅률', 0, 100) / 100,
      size: numeric(p.size ?? 60, label + ' 베팅 크기', 0.001, 100000) / 100,
    };
  }

  function comboKey(a, b) {
    return Math.min(a, b) * 52 + Math.max(a, b);
  }

  // Build a list for each street once. Within a list the UI's rule order is
  // preserved. A combo's weight controls dealing, never rule membership.
  function compileRules(seat, label) {
    const byStreet = streetNames.map(() => []);
    if (seat.rules === undefined) return byStreet;
    if (!Array.isArray(seat.rules)) throw new Error(label + ' 행동 규칙 목록을 확인해 주세요.');
    seat.rules.forEach((rule, index) => {
      const name = label + ' 규칙 ' + (index + 1);
      if (!rule || typeof rule !== 'object') throw new Error(name + ' 입력값을 확인해 주세요.');
      const street = rule.street ?? 'any';
      const facing = rule.facing ?? 'any';
      if (street !== 'any' && !streetNames.includes(street))
        throw new Error(name + ' 스트리트를 선택해 주세요.');
      if (!['any', 'free', 'bet'].includes(facing))
        throw new Error(name + ' 베팅을 마주한 조건을 확인해 주세요.');
      const minPrice = numeric(rule.minPrice ?? 0, name + ' 최소 콜 팟오즈', 0, 100);
      const maxPrice = numeric(rule.maxPrice ?? 100, name + ' 최대 콜 팟오즈', minPrice, 100);
      let handKeys;
      try {
        const { combos } = cards.parseRange(rule.range ?? 'random');
        handKeys = combos.length === 1326 ? null : new Set(combos.map(({ a, b }) => comboKey(a, b)));
      } catch (error) {
        throw new Error(name + ' 핸드 범위 — ' + error.message);
      }
      streetNames.forEach((streetName, round) => {
        if (street !== 'any' && street !== streetName) return;
        byStreet[round].push({
          facing,
          minPrice,
          maxPrice,
          handKeys,
          policy: profile({ ...seat, ...seat.streets?.[streetName], ...rule }, name),
        });
      });
    });
    return byStreet;
  }

  function parseSpot(cfg) {
    if (!Array.isArray(cfg.seats) || cfg.seats.length < 2 || cfg.seats.length > 10)
      throw new Error('좌석 수는 나를 포함해 2~10명이어야 해요.');
    const button = numeric(cfg.button, '버튼 위치', 0, cfg.seats.length - 1);
    if (!Number.isInteger(button)) throw new Error('버튼 위치를 확인해 주세요.');
    const hero = cards.parseCards(cfg.hero);
    const board = cards.parseCards(cfg.board || '');
    const dead = cards.parseCards(cfg.dead || '');
    if (hero.length !== 2 || !boardCounts.includes(board.length))
      throw new Error('내 패 2장과 보드 0·3·4·5장을 입력하세요.');
    const bb = numeric(cfg.bb, '빅 블라인드', 0.000001);
    const increment = numeric(cfg.minRaise ?? bb, '최소 레이즈 증가분', bb);
    const seats = cfg.seats.map((s, i) => {
      const label = i ? '상대 ' + i : '내 좌석';
      const stack = numeric(s.stack, label + ' 남은 스택');
      const total = numeric(s.committed, label + ' 총 투입액');
      const street = numeric(s.street, label + ' 스트리트 투입액', 0, total);
      const status = s.status || 'active';
      if (!['active', 'acted', 'folded'].includes(status))
        throw new Error(label + ' 행동 상태를 확인해 주세요.');
      const policies = streetNames.map((key) => profile({ ...s, ...s.streets?.[key] }, label));
      return {
        stack,
        total,
        street,
        status,
        policies,
        rules: compileRules(s, label),
        range: s.range || 'random',
      };
    });
    if (!seats[0].stack || seats[0].status === 'folded')
      throw new Error('내가 행동할 수 있는 상황을 입력하세요.');
    const others = seats.slice(1).filter((s) => s.status !== 'folded');
    if (!others.length) throw new Error('핸드에 남아 있는 상대가 한 명 이상 필요해요.');
    let current = Math.max(...seats.map((s) => s.street));
    // A short all-in big blind does not lower the preflop bring-in for two
    // remaining players who still have chips to contest that amount.
    const withChips = seats.filter((s) => s.status !== 'folded' && s.stack > eps);
    if (!board.length && current > 0 && withChips.length > 1) current = Math.max(current, bb);
    const call = Math.max(0, current - seats[0].street);
    const maxTo = seats[0].street + seats[0].stack;
    const opponentCanRespond = others.some((s) => s.stack > eps && s.street + s.stack > current + eps);
    const canRaise = cfg.heroCanRaise !== false && maxTo > current + eps && opponentCanRespond;
    const actions = [];
    if (call > eps) actions.push({ id: 'fold', kind: 'fold', label: '폴드' });
    const flat = call > eps ? 'call' : 'check';
    actions.push({ id: flat, kind: flat, label: call > eps ? '콜' : '체크' });
    if (canRaise) {
      const targets = new Set(cfg.raises || []);
      if (cfg.allIn) targets.add(maxTo);
      for (const target of [...targets].sort((a, b) => a - b)) {
        numeric(target, '레이즈 투입 총액');
        if (
          target <= current + eps ||
          target > maxTo + eps ||
          (target < current + increment - eps && Math.abs(maxTo - target) > eps)
        ) {
          throw new Error(
            '레이즈 총액은 최소 ' +
              (current + increment) +
              '칩, 최대 ' +
              maxTo +
              '칩이에요. 최소 미만은 내 올인만 가능해요.',
          );
        }
        const shove = Math.abs(maxTo - target) <= eps;
        const kind = current > eps ? 'raise' : 'bet';
        const verb = kind === 'raise' ? '레이즈' : '베팅';
        actions.push({
          id: 'to-' + target,
          kind,
          label: (shove ? '올인' : verb) + ' ' + target,
          to: target,
        });
      }
    }
    const deal = cards.createDealer({ hero, board, dead, ranges: seats.slice(1).map((s) => s.range) });
    const future = cfg.future ?? 'policy';
    if (!['policy', 'checkdown'].includes(future))
      throw new Error('이후 스트리트 행동 모형을 선택해 주세요.');
    return {
      hero,
      board,
      seats,
      deal,
      actions,
      button,
      bb,
      increment,
      current,
      startRound: boardCounts.indexOf(board.length),
      future,
      adaptive: cfg.behavior !== 'fixed',
      deadPot: numeric(cfg.deadPot ?? 0, '데드 머니'),
      rake: numeric(cfg.rake ?? 0, '레이크', 0, 100) / 100,
      rakeCap: numeric(cfg.rakeCap ?? 0, '레이크 상한'),
      noFlopNoDrop: !!cfg.noFlopNoDrop,
      seed: numeric(cfg.seed ?? 42, '난수 시드', 0, 0xffffffff),
    };
  }

  // Coarse policy feature, based solely on cards visible to this player now.
  // The actual showdown evaluator never uses this heuristic.
  function handFeature(hole, board) {
    const hi = Math.max(hole[0] >> 2, hole[1] >> 2);
    const lo = Math.min(hole[0] >> 2, hole[1] >> 2);
    if (!board.length) {
      return Math.min(
        1,
        hi === lo
          ? 0.55 + hi / 27
          : 0.12 + (hi + lo) / 40 + (hole[0] % 4 === hole[1] % 4 ? 0.09 : 0) + (hi - lo <= 2 ? 0.04 : 0),
      );
    }
    const combined = hole.concat(board);
    const score = cards.rank(combined);
    const kind = Math.floor(score / 0x100000);
    const boardRankCounts = Array(13).fill(0);
    const suits = [0, 0, 0, 0];
    let mask = 0;
    for (const c of combined) {
      suits[c % 4]++;
      mask |= 1 << (c >> 2);
    }
    for (const c of board) boardRankCounts[c >> 2]++;
    // Shared board pairs/trips should not make every player a value bettors' favorite.
    let boardMade = boardRankCounts.includes(4)
      ? 7
      : boardRankCounts.includes(3)
        ? boardRankCounts.includes(2)
          ? 6
          : 3
        : Math.min(2, boardRankCounts.filter((n) => n === 2).length);
    if (board.length === 5) boardMade = Math.floor(cards.rank(board) / 0x100000);
    const madeScale = [0.17, 0.42, 0.64, 0.75, 0.83, 0.88, 0.95, 0.98, 0.995];
    const kicker = (hi + lo - 12) / 70;
    let feature = kind <= boardMade ? 0.32 + kicker : madeScale[kind] + kicker / (kind + 1);
    if (board.length < 5) {
      if (suits.includes(4)) feature += 0.1;
      for (const run of [0x100f, 31, 62, 124, 248, 496, 992, 1984, 3968, 7936]) {
        const overlap = mask & run;
        const missing = run ^ overlap;
        if (missing && !(missing & (missing - 1))) {
          feature += 0.065;
          break;
        }
      }
    }
    return Math.max(0.02, Math.min(0.99, feature));
  }

  function gameState(spot) {
    const seats = spot.seats;
    return {
      stacks: seats.map((s) => s.stack),
      totals: seats.map((s) => s.total),
      streets: seats.map((s) => s.street),
      folded: seats.map((s) => s.status === 'folded'),
      last: seats.map((s) => (s.status === 'acted' ? s.street : null)),
      live: seats.filter((s) => s.status !== 'folded').length,
      price: spot.current,
      increment: spot.increment,
    };
  }

  function act(state, i, kind, target) {
    if (kind === 'fold') {
      state.folded[i] = true;
      state.live--;
      return;
    }
    const prev = state.price;
    const desired = target ?? prev;
    const cost = Math.max(0, Math.min(state.stacks[i], desired - state.streets[i]));
    state.stacks[i] -= cost;
    state.streets[i] += cost;
    state.totals[i] += cost;
    if (state.streets[i] > prev + eps) {
      state.price = state.streets[i];
      if (state.price - prev >= state.increment - eps) state.increment = state.price - prev;
    }
    state.last[i] = state.streets[i];
  }

  function pending(s, i) {
    return !s.folded[i] && s.stacks[i] > eps && (s.last[i] === null || s.streets[i] < s.price - eps);
  }

  function response(spot, s, i, round, world, rng) {
    const cost = Math.max(0, Math.min(s.stacks[i], s.price - s.streets[i]));
    const maxTo = s.stacks[i] + s.streets[i];
    const eligibilityCap = s.totals[i] + cost;
    let contestablePot = spot.deadPot + eligibilityCap;
    let foldedExcess = 0;
    let highestLive = true;
    let opponentsCanBet = false;
    let pendingCount = 0;
    for (let j = 0; j < s.stacks.length; j++) {
      if (i === j) continue;
      contestablePot += Math.min(s.totals[j], eligibilityCap);
      if (s.folded[j]) {
        foldedExcess += Math.max(0, s.totals[j] - eligibilityCap);
        continue;
      }
      if (s.totals[j] > eligibilityCap) highestLive = false;
      if (s.stacks[j] > eps && s.stacks[j] + s.streets[j] > s.price + eps) opponentsCanBet = true;
      if (pending(s, j)) pendingCount++;
    }
    // A layer left entirely by folded contributors goes to the deepest
    // surviving claim. Other excess, including an uncallable overbet, is
    // unavailable to this player when deciding whether to pay this price.
    if (highestLive) contestablePot += foldedExcess;
    const reopened = s.last[i] === null || s.price - s.last[i] >= s.increment - eps;
    const canRaise = opponentsCanBet && maxTo > s.price + eps && reopened;
    if (cost <= eps && !canRaise) return 'check';
    const seat = spot.seats[i];
    const potOdds = cost > eps ? cost / contestablePot : 0;
    const facing = cost > eps ? 'bet' : 'free';
    const matched = seat.rules[round].find(
      (rule) =>
        (rule.facing === 'any' || rule.facing === facing) &&
        potOdds * 100 + eps >= rule.minPrice &&
        potOdds * 100 - eps <= rule.maxPrice &&
        (!rule.handKeys || rule.handKeys.has(world.holeKeys[i])),
    );
    const p = matched ? matched.policy : seat.policies[round];
    const adaptive = spot.adaptive && !matched;
    const strength = adaptive ? world.features[round][i] - 0.5 : 0;
    const position = adaptive ? 0.5 - pendingCount / Math.max(1, s.live - 1) : 0;
    const draw = rng();
    let aggressive;
    if (cost <= eps) {
      const weight = p.bet * Math.exp(2.3 * strength + 0.7 * position);
      aggressive = draw * (weight + 1 - p.bet) < weight;
      if (!aggressive) return 'check';
    } else {
      const pricePressure = adaptive ? potOdds - 0.25 : 0;
      const foldW = p.fold * Math.exp(-2.6 * strength + 1.4 * pricePressure - 0.35 * position);
      const raiseW = p.raise * Math.exp(2.5 * strength + 0.45 * position);
      const point = draw * (foldW + p.call + raiseW);
      if (point < foldW) return 'fold';
      aggressive = canRaise && point >= foldW + p.call;
      if (!aggressive) return 'call';
    }
    return Math.min(maxTo, s.price + Math.max(s.increment, contestablePot * p.size));
  }

  function finishRound(spot, s, start, round, world, rng, trackFolds) {
    const n = s.stacks.length;
    let cursor = start,
      quiet = 0,
      foldedToHero = trackFolds;
    while (s.live > 1 && quiet < n) {
      const i = cursor;
      cursor = (cursor + 1) % n;
      if (!pending(s, i)) {
        quiet++;
        continue;
      }
      const choice = response(spot, s, i, round, world, rng);
      if (i !== 0 && choice !== 'fold') foldedToHero = false;
      if (typeof choice === 'number') act(s, i, 'raise', choice);
      else act(s, i, choice);
      quiet = 0;
    }
    return foldedToHero && s.live === 1 && !s.folded[0];
  }

  function settle(s, scores, deadPot, rake, cap) {
    const levels = [...new Set(s.totals.filter((x) => x > 0))].sort((a, b) => a - b);
    const stacks = s.stacks.slice();
    const pots = [];
    const live = s.folded.map((f, i) => (f ? -1 : i)).filter((i) => i >= 0);
    const deepest = Math.max(...live.map((i) => s.totals[i]));
    const deepestLive = live.filter((i) => s.totals[i] === deepest);
    if (deadPot > 0) pots.push({ size: deadPot, eligible: live });
    let previous = 0;
    for (const level of levels) {
      const contributors = [];
      for (let i = 0; i < s.totals.length; i++) if (s.totals[i] >= level) contributors.push(i);
      const size = (level - previous) * contributors.length;
      previous = level;
      if (contributors.length === 1 && !s.folded[contributors[0]]) {
        stacks[contributors[0]] += size;
        continue;
      }
      const eligible = contributors.filter((i) => !s.folded[i]);
      // Dead contributions cannot receive any share. A remaining live player
      // always wins unopposed, even when all other contributors folded.
      pots.push({ size, eligible: eligible.length ? eligible : deepestLive });
    }
    const amount = pots.reduce((sum, p) => sum + p.size, 0);
    const share = amount ? 1 - Math.min(amount * rake, cap || Infinity) / amount : 1;
    for (const p of pots) {
      const best = Math.max(...p.eligible.map((i) => scores[i]));
      const winners = p.eligible.filter((i) => scores[i] === best);
      const prize = (share * p.size) / winners.length;
      for (const i of winners) stacks[i] += prize;
    }
    return stacks;
  }

  function play(spot, world, action, seed, icm) {
    // Without prize utility later opponent actions cannot change a folded hero's chips.
    if (action.kind === 'fold' && !icm) return { value: 0, foldThrough: false };
    const state = gameState(spot);
    const rng = makeRng(seed);
    act(state, 0, action.kind, action.to);
    const foldThrough = finishRound(
      spot,
      state,
      1,
      spot.startRound,
      world,
      rng,
      action.to !== undefined,
    );
    const sawFlop = spot.startRound > 0 || state.live > 1;
    if (spot.future === 'policy') {
      for (let round = spot.startRound + 1; round < 4 && state.live > 1; round++) {
        const accessible = state.stacks.filter((stack, i) => !state.folded[i] && stack > eps).length;
        if (accessible < 2 || (!icm && state.folded[0])) break;
        state.streets.fill(0);
        state.last.fill(null);
        state.price = 0;
        state.increment = spot.bb;
        finishRound(spot, state, (spot.button + 1) % state.stacks.length, round, world, rng, false);
      }
    }
    if (!icm && state.folded[0]) return { value: state.stacks[0] - spot.seats[0].stack, foldThrough };
    const stacks = settle(
      state,
      world.scores,
      spot.deadPot,
      spot.noFlopNoDrop && !sawFlop ? 0 : spot.rake,
      spot.rakeCap,
    );
    return { value: stacks[0] - spot.seats[0].stack, stacks, foldThrough };
  }

  function moments() {
    return { n: 0, mean: 0, m2: 0 };
  }
  function add(m, x) {
    const d = x - m.mean;
    m.n++;
    m.mean += d / m.n;
    m.m2 += d * (x - m.mean);
  }
  function stderr(m) {
    return m.n > 1 ? Math.sqrt(Math.max(0, m.m2) / (m.n - 1) / m.n) : 0;
  }

  function prepare(cfg, options = {}) {
    const spot = parseSpot(cfg);
    const utility = options.utility;
    const baseline = options.baseline ?? 0;
    const rng = makeRng(spot.seed);
    const actions = spot.actions;
    const stats = actions.map(() => ({ chip: moments(), icm: moments(), folds: 0 }));
    const pairs = [];
    actions.forEach((a, i) =>
      actions
        .slice(i + 1)
        .forEach((b, j) => pairs.push({ i, j: i + j + 1, chip: moments(), icm: moments() })),
    );
    const equity = moments();
    function run(count) {
      if (!Number.isSafeInteger(count) || count < 0) throw new Error('시뮬레이션 횟수를 확인해 주세요.');
      for (let sample = 0; sample < count; sample++) {
        const dealt = spot.deal(rng);
        const hands = [spot.hero, ...dealt.hands];
        const scores = hands.map((hole) => cards.rank(hole.concat(dealt.board)));
        const live = spot.seats.map((s, i) => (s.status === 'folded' ? -1 : i)).filter((i) => i >= 0);
        const max = Math.max(...live.map((i) => scores[i]));
        add(equity, scores[0] === max ? 1 / live.filter((i) => scores[i] === max).length : 0);
        const features = [];
        const end = spot.future === 'policy' ? 3 : spot.startRound;
        for (let round = spot.startRound; spot.adaptive && round <= end; round++) {
          const visible = dealt.board.slice(0, boardCounts[round]);
          features[round] = hands.map((hole) => handFeature(hole, visible));
        }
        const world = { scores, features, holeKeys: hands.map(([a, b]) => comboKey(a, b)) };
        const responseSeed = Math.floor(rng() * 4294967296);
        const outcomes = actions.map((action) => play(spot, world, action, responseSeed, !!utility));
        for (let i = 0; i < stats.length; i++) {
          const o = outcomes[i],
            a = stats[i];
          add(a.chip, o.value);
          if (o.foldThrough) a.folds++;
          if (utility) {
            o.money = utility(o.stacks, equity.n) - baseline;
            add(a.icm, o.money);
          }
        }
        for (const p of pairs) {
          add(p.chip, outcomes[p.i].value - outcomes[p.j].value);
          if (utility) add(p.icm, outcomes[p.i].money - outcomes[p.j].money);
        }
      }
    }
    function result() {
      return {
        samples: equity.n,
        equity: equity.mean,
        equitySE: stderr(equity),
        actions: actions.map((a, i) => ({
          ...a,
          ev: stats[i].chip.mean,
          se: stderr(stats[i].chip),
          foldThrough: a.to !== undefined && equity.n ? stats[i].folds / equity.n : null,
          ...(utility ? { icmEV: stats[i].icm.mean, icmSE: stderr(stats[i].icm) } : {}),
        })),
        comparisons: pairs.map((p) => ({
          a: actions[p.i].id,
          b: actions[p.j].id,
          delta: p.chip.mean,
          se: stderr(p.chip),
          ...(utility ? { icmDelta: p.icm.mean, icmSE: stderr(p.icm) } : {}),
        })),
      };
    }
    return { actions, run, result };
  }

  const api = { prepare };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else globalThis.HoldemSim = api;
})();
