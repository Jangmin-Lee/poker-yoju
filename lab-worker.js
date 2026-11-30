/* Shared entry point for the background worker and the offline file preview. */
(() => {
  'use strict';
  const workerScope = typeof importScripts === 'function' && typeof document === 'undefined';
  if (workerScope) importScripts('cards.js', 'simulation.js', 'icm.js');

  function create(config) {
    if (!Number.isInteger(config.samples) || config.samples < 100 || config.samples > 50000) {
      throw new Error('반복 횟수를 100~50,000 사이 정수로 입력하세요.');
    }
    const options = {};
    if (config.prizes?.length) {
      options.utility = HoldemICM.createPayout(config.prizes, config.seats.map(s => s.stack + s.committed), config.offTable, config.seed);
      options.baseline = 0; // Display absolute expected payout, including the fold alternative.
    }
    const simulation = HoldemSim.prepare(config, options);
    let completed = 0;
    return function step(budgetMs) {
      const started = performance.now();
      do {
        const n = Math.min(8, config.samples - completed);
        simulation.run(n);
        completed += n;
      } while (completed < config.samples && performance.now() - started < budgetMs);
      return { completed, total: config.samples, result: completed === config.samples ? simulation.result() : null };
    };
  }
  if (workerScope) {
    self.onmessage = ({data}) => {
      try {
        const next = create(data);
        let progress;
        do {
          progress = next(100);
          self.postMessage(progress);
        } while (!progress.result);
      } catch (error) {
        self.postMessage({ error: error.message });
      }
    };
  } else globalThis.HoldemRun = { create };
})();
