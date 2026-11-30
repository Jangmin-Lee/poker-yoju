/* Expected tournament payout in the units of the prize list. */
(() => {
  'use strict';
  function createPayout(prizes, startingStacks, offTable = [], seed = 42) {
    const field = startingStacks.concat(offTable);
    const n = field.length;
    if (!Array.isArray(prizes) || !prizes.length || prizes.length > n ||
        prizes.some((p, i) => !Number.isFinite(p) || p < 0 || (i > 0 && p > prizes[i - 1])) ||
        prizes[0] === 0) {
      throw new Error('상금을 1위부터 내림차순으로 입력하세요. 지급 순위는 남은 인원 이하여야 해요.');
    }
    if (field.some(stack => !Number.isFinite(stack) || stack <= 0)) {
      throw new Error('ICM에서는 모든 참가자의 핸드 시작 스택이 0보다 커야 해요.');
    }
    const states = n <= 10 ? 1 << (n - 1) : 0;
    const popcount = new Uint8Array(states);
    for (let i = 1; i < states; i++) popcount[i] = 1 + popcount[i & (i - 1)];
    const remainingChips = new Float64Array(states);
    const value = new Float64Array(states);
    const cache = new Map();

    const outsideTotal = offTable.reduce((a, b) => a + b, 0);
    let sampleIndex = -1;
    const clocks = new Float64Array(n);
    let outsideTimes = [];
    function sampledPlacement(stacks, sample) {
      // Independent exponential clocks with rates equal to stack sizes
      // produce the ICM finishing order. Reuse the same clocks for all actions.
      if (sample !== sampleIndex) {
        sampleIndex = sample;
        let state = ((seed ^ 0x37edbd51) + Math.imul(sample, 0x9e3779b9)) >>> 0;
        for (let i = 0; i < n; i++) {
          state = (state + 0x6d2b79f5) >>> 0;
          let v = Math.imul(state ^ state >>> 15, state | 1);
          v ^= v + Math.imul(v ^ v >>> 7, v | 61);
          const uniform = (((v ^ v >>> 14) >>> 0) + 0.5) / 4294967296;
          clocks[i] = -Math.log(uniform);
        }
        outsideTimes = offTable.map((s,i) => clocks[stacks.length+i] / s).sort((a,b)=>a-b);
      }
      const heroTime = clocks[0] / stacks[0];
      let lo = 0, hi = outsideTimes.length;
      while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (outsideTimes[mid] < heroTime) lo = mid + 1;
        else hi = mid;
      }
      let ahead = lo;
      for (let i = 1; i < stacks.length; i++) {
        if (stacks[i] > 0 && clocks[i] / stacks[i] < heroTime) ahead++;
      }
      return prizes[ahead] || 0;
    }
    function calculate(stacks, sample) {
      const hero = stacks[0];
      if (hero === 0) {
        let ahead = offTable.length, tied = 1;
        for (let i = 1; i < stacks.length; i++) {
          if (stacks[i] > 0 || startingStacks[i] > startingStacks[0]) ahead++;
          else if (startingStacks[i] === startingStacks[0]) tied++;
        }
        let payout = 0;
        for (let rank = ahead; rank < ahead + tied; rank++) payout += prizes[rank] || 0;
        return payout / tied;
      }
      if (prizes.length === 1) return prizes[0] * (hero / (outsideTotal + stacks.reduce((a,b) => a+b,0)));
      if (n > 10) return sampledPlacement(stacks, sample);
      const others = stacks.slice(1).concat(offTable).filter(stack => stack > 0);
      if (others.length === 0) return prizes[0];
      const full = (1 << others.length) - 1;
      // mask holds opponents still in contention for the next place.
      remainingChips[0] = hero;
      value[0] = prizes[others.length] || 0;
      for (let mask = 1; mask <= full; mask++) {
        const bit = mask & -mask;
        remainingChips[mask] = remainingChips[mask ^ bit] + others[31 - Math.clz32(bit)];
        const rank = others.length - popcount[mask];
        if (rank >= prizes.length) { value[mask] = 0; continue; }
        const total = remainingChips[mask];
        let payout = (hero / total) * prizes[rank];
        for (let candidates = mask; candidates; candidates &= candidates - 1) {
          const next = candidates & -candidates;
          payout += (others[31 - Math.clz32(next)] / total) * value[mask ^ next];
        }
        value[mask] = payout;
      }
      return value[full];
    }
    return (stacks, sample) => {
      if (n > 10) return calculate(stacks, sample);
      const key = stacks.join(',');
      if (cache.has(key)) return cache.get(key);
      const payout = calculate(stacks, sample);
      if (cache.size >= 4096) cache.clear();
      cache.set(key, payout);
      return payout;
    };
  }
  globalThis.HoldemICM = { createPayout };
  if (typeof module !== 'undefined' && module.exports) module.exports = { createPayout };
})();
