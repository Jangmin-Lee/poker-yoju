(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const compact = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 2 });
  const pct = x => compact.format(x * 100) + '%';
  function number(x) {
    if (x && Math.abs(x) < 0.005) return x.toExponential(1);
    return compact.format(x);
  }
  const signed = x => x > 0 ? '+' + number(x) : number(x);
  const storeKey = 'river-notes-hand-v1';
  let running = false, currentWorker = null, revision = 0, last = null;
  let metric = 'chip', inputs, presetInProgress = false;
  const panelKeys = ['hand', 'seats', 'bets', 'settings'];
  let activePanel = 'hand';
  let errorField = '';
  function syncPanels() {
    const panels = el('labInputs').querySelectorAll(':scope > .lab-block');
    panels.forEach((panel, index) => {
      const key = panelKeys[index];
      panel.id = 'panel-' + key;
      panel.setAttribute('role', 'tabpanel');
      panel.setAttribute('aria-labelledby', 'tab-' + key);
      panel.hidden = key !== activePanel;
      const tab = el('tab-' + key);
      tab.setAttribute('aria-selected', String(!panel.hidden));
      tab.tabIndex = panel.hidden ? -1 : 0;
    });
  }
  function choosePanel(key, updateUrl = true) {
    if (!panelKeys.includes(key)) return;
    activePanel = key;
    syncPanels();
    if (updateUrl && location.hash !== '#panel-' + key) {
      try { history.replaceState(null, '', '#panel-' + key); } catch { /* Local files may disallow history edits. */ }
    }
  }
  function panelFromHash() {
    const key = location.hash.replace(/^#panel-/, '');
    if (panelKeys.includes(key)) choosePanel(key, false);
  }
  el('sectionTabs').addEventListener('click', e => choosePanel(e.target.closest('[data-panel]')?.dataset.panel));
  el('sectionTabs').addEventListener('keydown', e => {
    const index = panelKeys.indexOf(e.target.dataset.panel);
    if (index === -1) return;
    const next = { ArrowLeft: (index + 3) % 4, ArrowRight: (index + 1) % 4, Home: 0, End: 3 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    choosePanel(panelKeys[next]);
    el('tab-' + activePanel).focus();
  });
  window.addEventListener('hashchange', panelFromHash);
  document.addEventListener('river:edit-seat', () => choosePanel('seats'));

  function stop() {
    revision++;
    currentWorker?.terminate();
    currentWorker = null;
    running = false;
    el('progress').hidden = el('cancel').hidden = true;
    el('run').disabled = false;
    el('labOutcome').setAttribute('aria-busy', 'false');
  }
  function clearResult(title, message) {
    last = null;
    el('topAction').textContent = title;
    el('topEv').textContent = el('equity').textContent = '—';
    el('equityFill').style.width = '0%';
    el('topUnit').textContent = '';
    el('certainty').textContent = message;
    el('unitMarker').textContent = '칩 EV';
    el('metricSwitch').hidden = true;
    el('metricHeading').textContent = '칩 EV';
    el('actionRows').replaceChildren();
  }
  function onEdit() {
    stop();
    syncPanels();
    el('labError').hidden = true;
    el('errorJump').hidden = true;
    clearResult('조건이 바뀌었어요', 'EV 계산하기를 누르면 새 조건으로 비교해요.');
    el('runStatus').textContent = '새 조건으로 계산할 수 있어요.';
    el('mobileRun').textContent = 'EV 계산 · 결과 보기';
    if (!presetInProgress) el('labPreset').value = 'custom';
    try { localStorage.setItem(storeKey, JSON.stringify({ key: el('labPreset').value, state: inputs.serialize() })); }
    catch { /* Storage may be unavailable in private or file browsing. */ }
  }
  function display() {
    if (!last) return;
    const prize = metric === 'icm';
    const key = prize ? 'icmEV' : 'ev';
    const se = prize ? 'icmSE' : 'se';
    const formatted = prize ? number : signed;
    const sorted = [...last.actions].sort((a,b) => b[key] - a[key]);
    const [winner, second] = sorted;
    const tied = sorted.filter(a => Math.abs(winner[key]-a[key]) <= 1e-9);
    el('topAction').textContent = tied.length > 1 ? tied.map(a => a.label).join(' / ') : winner.label;
    el('topEv').textContent = formatted(winner[key]);
    el('unitMarker').textContent = prize ? 'ICM' : '칩 EV';
    el('topUnit').textContent = prize ? '상금 단위' : '칩 / 핸드';
    const pair = second && last.comparisons.find(p =>
      (p.a === winner.id && p.b === second.id) || (p.a === second.id && p.b === winner.id));
    let note = '현재 조건에서 가능한 액션이 하나예요.';
    if (tied.length > 1) note = '표본에서 이 선택들의 평균 결과가 같아요.';
    else if (pair) {
      const gap = winner[key] - second[key];
      const margin = 1.96 * pair[prize ? 'icmSE' : 'se'];
      note = second.label + ' 대비 ' + signed(gap) + (prize ? ' 상금 단위' : '칩') +
        ' (±' + number(margin) + ').' + (gap <= margin ? ' 이 표본에서는 우열이 불확실해요.' : '');
    }
    el('certainty').textContent = note;
    el('metricSwitch').hidden = !('icmEV' in winner);
    for (const button of el('metricSwitch').querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.dataset.metric === metric));
    }
    el('metricHeading').textContent = prize ? '예상 상금' : '칩 EV';
    const rows = last.actions.map(a => {
      const row = document.createElement('tr');
      if (tied.includes(a)) row.className = 'top-row';
      const label = document.createElement('th');
      label.scope = 'row'; label.textContent = a.label;
      row.append(label);
      for (const value of [formatted(a[key]), '±' + number(1.96*a[se]), a.foldThrough == null ? '—' : pct(a.foldThrough)]) {
        const cell = document.createElement('td'); cell.textContent = value; row.append(cell);
      }
      return row;
    });
    el('actionRows').replaceChildren(...rows);
    el('equity').textContent = pct(last.equity);
    el('equityFill').style.width = (100 * last.equity) + '%';
  }
  function failed(error) {
    stop();
    clearResult('입력을 확인해 주세요', '입력값을 수정한 뒤 다시 계산하세요.');
    el('labError').textContent = error.message || String(error);
    el('labError').hidden = false;
    el('runStatus').textContent = '계산을 완료하지 못했어요.';
    errorField = error.inputId || '';
    el('errorJump').hidden = !errorField;
  }
  el('errorJump').addEventListener('click', () => {
    const field = errorField && el(errorField);
    if (field) {
      const panel = field.closest('[role=tabpanel]');
      if (panel) choosePanel(panel.id.slice(6));
      for (let parent = field.parentElement; parent; parent = parent.parentElement) {
        if (parent.tagName === 'DETAILS') parent.open = true;
      }
      field.focus();
    }
  });
  function launch() {
    stop();
    const id = revision;
    let cfg;
    try { cfg = inputs.getConfig(); }
    catch (error) { failed(error); return; }
    running = true;
    clearResult('계산 중', '같은 핸드와 보드에서 각 선택의 결과를 비교하고 있어요.');
    el('labError').hidden = true;
    el('errorJump').hidden = true;
    el('run').disabled = true;
    el('cancel').hidden = el('progress').hidden = false;
    el('progress').value = 0;
    el('runStatus').textContent = '범위에서 표본을 뽑고 있어요.';
    el('labOutcome').setAttribute('aria-busy', 'true');
    function receive(data) {
      if (id !== revision) return;
      if (data.error) { failed(new Error(data.error)); return; }
      el('progress').value = 100 * data.completed / data.total;
      if (!data.result) {
        el('runStatus').textContent = compact.format(data.completed) + ' / ' + compact.format(data.total) + '회';
        return;
      }
      stop();
      last = data.result;
      metric = cfg.prizes?.length ? 'icm' : 'chip';
      display();
      el('runStatus').textContent = compact.format(last.samples) + '회 완료 · 시드 ' + cfg.seed;
      el('mobileRun').textContent = '계산 결과 보기';
    }
    function localRun() {
      let next;
      function tick() {
        if (revision !== id) return;
        try {
          next ??= HoldemRun.create(cfg);
          const update = next(13);
          receive(update);
          if (!update.result) setTimeout(tick, 0);
        } catch (e) { failed(e); }
      }
      setTimeout(tick, 0);
    }
    if (location.protocol === 'file:' || typeof Worker === 'undefined') { localRun(); return; }
    try {
      currentWorker = new Worker('lab-worker.js');
      currentWorker.onmessage = e => receive(e.data);
      currentWorker.onerror = () => {
        if (id !== revision) return;
        currentWorker.terminate(); currentWorker = null;
        localRun();
      };
      currentWorker.postMessage(cfg);
    } catch { currentWorker?.terminate(); currentWorker = null; localRun(); }
  }
  inputs = LabInputs.mount(el('labInputs'), onEdit);
  syncPanels();
  panelFromHash();
  try {
    const saved = JSON.parse(localStorage.getItem(storeKey));
    if (saved?.state) {
      const select = el('labPreset');
      if ([...select.options].some(o => o.value === saved.key)) select.value = saved.key;
      presetInProgress = true;
      if (saved.key === select.value && saved.key !== 'custom') inputs.loadPreset(saved.key);
      else inputs.restore(saved.state);
    }
  } catch { /* Fresh examples work independently of saved state. */ }
  finally { presetInProgress = false; }
  el('labPreset').addEventListener('change', e => {
    presetInProgress = true;
    try { inputs.loadPreset(e.target.value); }
    finally { presetInProgress = false; }
    launch();
  });
  el('run').addEventListener('click', launch);
  el('cancel').addEventListener('click', () => {
    stop();
    clearResult('계산 중단', '다시 계산하면 같은 시드로 처음부터 시작해요.');
    el('runStatus').textContent = '계산을 중단했어요.';
  });
  el('mobileRun').addEventListener('click', () => {
    if (!running && !last) launch();
    el('labOutcome').scrollIntoView({ block: 'start' });
  });
  el('metricSwitch').addEventListener('click', e => {
    if (e.target.dataset.metric && last) { metric = e.target.dataset.metric; display(); }
  });
  launch();
})();
