/* GTOpen exposes a single local postflop session, shared with its full interface. */
(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const fmt = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 3 });
  const number = x => Number.isFinite(x) ? fmt.format(x) : '—';
  function percent(x) {
    if (!Number.isFinite(x)) return '—';
    const value = x * 100;
    return value > 0 && number(value) === '0' ? '0.001% 미만' : number(value) + '%';
  }
  const players = ['OOP', 'IP'];
  const storageKey = 'river-notes-gtopen-hu-v1';
  const fields = [...el('spotFields').querySelectorAll('input, textarea')];
  let request = null, node = null, path = [], pathVersion = 0, busy = false, stopping = false;
  let foreignSession = false;
  const selected = ['', ''];
  const cardName = card => card.replace(/([2-9TJQKA])([cdhs])/g, (_, rank, suit) => (rank === 'T' ? '10' : rank) + ({ c: '♣', d: '♦', h: '♥', s: '♠' })[suit]);
  const replaceNotice = '기존 GTOpen 포스트플롭 계산을 현재 설정으로 교체할까요? 저장하지 않은 이전 계산은 사라져요.';

  function serverMessage(detail) {
    const messages = [
      [/no combos left|mutually impossible|zero compatible/i, '보드와 양쪽 레인지의 카드가 겹쳐요. 두 사람이 동시에 가질 수 있는 조합을 남겨 주세요.'],
      [/invalid weight|weight out of range/i, '가중치를 KQs:0.5처럼 입력해 주세요. 0.5는 50%예요.'],
      [/range|invalid item|duplicate card|suitedness/i, '핸드 범위를 확인해 주세요. AA, AKs, AhKd처럼 쉼표로 구분해요.'],
      [/tree too large|tree.*(limit|budget)|memory|too many nodes/i, '트리가 메모리 한도를 넘었어요. 베팅 크기의 수를 줄이거나 턴·리버부터 계산해 주세요.'],
      [/already running|busy/i, '다른 계산이 진행 중이에요. 완료되거나 중단된 뒤 다시 계산해 주세요.'],
      [/no spot built/i, '이 서버에 열린 계산이 없어요. 핸드 설정에서 전략을 다시 계산해 주세요.']
    ];
    const found = messages.find(([pattern]) => pattern.test(detail));
    return (found?.[1] || '솔버가 요청을 처리하지 못했어요.') + (detail ? ' (' + detail + ')' : '');
  }
  async function api(route, data) {
    if (location.protocol === 'file:') throw new Error('로컬 엔진에 연결해 주세요.');
    const response = await fetch('/api/' + route, data === undefined ? { cache: 'no-store' } : {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data), cache: 'no-store'
    });
    if (!response.ok) {
      const message = await response.text();
      throw new Error(/^\s*</.test(message) ? '솔버 API에 연결할 수 없어요.' : serverMessage(message));
    }
    if (!response.headers.get('content-type')?.includes('application/json')) throw new Error('솔버 API에 연결할 수 없어요.');
    return response.json();
  }
  function tell(message) { el('status').textContent = message; }
  function error(message) { el('error').textContent = message; el('error').hidden = !message; }
  function clearInspector(message) {
    pathVersion++;
    node = null;
    path = [];
    el('empty').textContent = message;
    el('empty').hidden = false;
    el('inspector').hidden = true;
    el('solveStats').textContent = '';
  }
  function pending(value) {
    busy = value;
    el('spotFields').disabled = el('solve').disabled = value;
    if (!value) { el('stop').hidden = true; stopping = false; }
  }
  function remember() {
    const values = Object.fromEntries(fields.map(f => [f.id, f.value]));
    try { sessionStorage.setItem(storageKey, JSON.stringify({ values, request })); } catch { /* Offline storage is optional. */ }
  }
  function restore() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey));
      if (!saved?.values) return;
      for (const f of fields) if (typeof saved.values[f.id] === 'string') f.value = saved.values[f.id];
      request = saved.request;
    } catch { /* Fresh defaults remain usable. */ }
  }
  function makeRequest() {
    const board = el('board').value.trim().replace(/[\s,]/g, '').replace(/10/g, 'T')
      .replace(/[♣♦♥♠]/g, s => ({ '♣': 'c', '♦': 'd', '♥': 'h', '♠': 's' })[s]);
    const cards = board.match(/[2-9TJQKA][cdhs]/gi) || [];
    if (board.length !== cards.length * 2 || ![3,4,5].includes(cards.length) || new Set(cards.map(c => c.toLowerCase())).size !== cards.length) {
      el('board').focus(); throw new Error('겹치지 않는 보드 3~5장을 입력해 주세요. 예: Ks 7h 2d');
    }
    for (const id of ['rangeOop', 'rangeIp']) {
      if (!el(id).value.trim()) { el(id).focus(); throw new Error('각 자리의 레인지를 입력해 주세요. 예: AA, AKs, AhKd'); }
    }
    function sizes(id) {
      const list = el(id).value.trim().split(/[\s,]+/).filter(Boolean);
      if (list.some(s => !/^\d+(?:\.\d+)?$/.test(s) || Number(s) <= 0 || !Number.isFinite(Number(s)))) {
        el(id).focus(); throw new Error('베팅·레이즈 크기는 0보다 큰 팟 비율을 쉼표로 구분해 입력해 주세요.');
      }
      return list.join(',');
    }
    const bet = sizes('betSizes'), raise = sizes('raiseSizes');
    const sizesByStreet = Array.from({ length: 3 }, () => ({ bet, raise, donk: bet }));
    const val = id => Number(el(id).value);
    return {
      spot: { board: cards.map(c => c[0].toUpperCase() + c[1].toLowerCase()).join(''),
        range_oop: el('rangeOop').value.trim(), range_ip: el('rangeIp').value.trim(), starting_pot: val('pot'),
        effective_stack: val('stack'), rake_pct: val('rake'), rake_cap: val('rakeCap'), allin_threshold: 67,
        add_allin: false, max_raises: 1, oop: sizesByStreet, ip: sizesByStreet },
      solve: { max_iterations: val('iterations'), target_exploit_pct: val('accuracy'), check_every: Math.min(10, val('iterations')), algorithm: 'dcfr' }
    };
  }
  // Status echoes the server's SpotRequest. Object property order need not match our POST body.
  function sameSpot(status) {
    const actual = status.spot_request;
    if (!request || !actual || actual.icm || actual.positions) return false;
    return Object.entries(request.spot).every(([key, expected]) => {
      if (key === 'ip' || key === 'oop') return Array.isArray(actual[key]) && expected.length === actual[key].length &&
        expected.every((street, i) => Object.keys(street).every(k => actual[key][i]?.[k] === street[k]));
      return actual[key] === expected;
    });
  }
  async function requireCurrent() {
    const status = await api('status');
    if (!sameSpot(status) || status.state === 'ready' || status.state === 'idle') {
      foreignSession = true;
      clearInspector('엔진에 다른 계산이 열려 있어요. 현재 설정으로 다시 계산해 주세요.');
      throw new Error('서버의 계산이 바뀌었어요.');
    }
    return status;
  }
  function actionName(action) {
    const name = /^All-in/i.test(action.label) ? '올인' : ({ fold: '폴드', check: '체크', call: '콜', bet: '베팅', raise: '레이즈' })[action.kind];
    if (action.kind === 'call' || !action.amount) return name;
    return name + (action.kind === 'raise' ? ' 총 ' : ' ') + number(action.amount) + '칩';
  }
  function interpret(hand, actor) {
    let frequency = '';
    let value = '';
    if (!hand) {
      frequency = '이 경로에서 양쪽 레인지가 함께 가질 수 있는 도달 조합이 없어 빈도와 EV를 비교할 수 없어요.';
    } else if (!actor) {
      frequency = node.node_type === 'action'
        ? '지금은 ' + players[node.player] + '의 차례예요. 그 자리를 고르면 각 행동의 빈도와 EV를 비교할 수 있어요.'
        : node.node_type === 'chance' ? '다음 보드 카드를 고르면 이후의 결정을 볼 수 있어요.'
        : '이 경로의 베팅은 끝났어요. 한 단계 뒤로 가면 직전 액션을 비교할 수 있어요.';
    } else {
      const actions = node.actions.map((a, i) => ({ name: actionName(a), freq: hand.strategy[i], ev: hand.evs[i] }));
      const maxFreq = Math.max(...actions.map(a => a.freq));
      const common = actions.filter(a => a.freq === maxFreq).map(a => a.name);
      frequency = cardName(hand.combo) + '의 전략에서 ' + common.join(' · ') + '의 선택 빈도는 ' +
        (common.length > 1 ? '각각 ' : '') + percent(maxFreq) + '입니다.';
      if (Number.isFinite(hand.eq)) {
        frequency += ' 같은 조합이 상대 레인지와 쇼다운할 때 가져가는 평균 팟 지분은 ' + percent(hand.eq) + '입니다.';
      }
      const ranked = actions.filter(a => Number.isFinite(a.ev)).sort((a, b) => b.ev - a.ev);
      if (actions.length === 1) value = '여기서 가능한 액션은 ' + actions[0].name + ' 하나예요.';
      else if (ranked.length < 2) value = '비교에 필요한 두 액션의 EV가 아직 없어요.';
      else {
        const [first, second] = ranked;
        const gap = first.ev - second.ev;
        if (gap === 0) value = first.name + '와 ' + second.name + '의 계산된 EV가 ' + number(first.ev) + '칩으로 같아요.';
        else {
          const diff = gap < 0.001 ? '0.001칩 미만' : number(gap) + '칩';
          value = '이 지점에서 EV는 ' + first.name + ' 쪽이 ' + second.name + '보다 높아요. 차이는 ' + diff + '입니다.';
          if (ranked.length > 2) value += ' EV가 가장 높은 두 액션을 비교한 값이에요.';
        }
      }
    }
    el('frequencyReading').textContent = frequency;
    el('valueReading').textContent = value;
  }
  function showHand() {
    const player = Number(el('seat').value);
    const hand = node.players[player].hands.find(h => h.combo === el('combo').value);
    const actor = node.node_type === 'action' && player === node.player;
    el('actionSection').hidden = !actor || !hand;
    interpret(hand, actor);
    if (!hand) { el('comboSummary').textContent = '이 경로에 도달하는 핸드 조합이 없어요.'; return; }
    selected[player] = hand.combo;
    el('comboSummary').textContent = '평균 EV ' + number(hand.ev) + '칩 · 쇼다운 에퀴티 ' + percent(hand.eq);
    el('actions').replaceChildren(...(actor ? node.actions.map((a, i) => {
      const row = document.createElement('tr');
      const name = document.createElement('th'); name.scope = 'row'; name.textContent = actionName(a); row.append(name);
      row.insertCell().textContent = percent(hand.strategy[i]); row.insertCell().textContent = number(hand.evs[i]);
      return row;
    }) : []));
  }
  function showPlayer() {
    const p = Number(el('seat').value);
    const cards = new Set(node.board.map(c => c.toLowerCase()));
    const hands = node.players[p].hands.filter(h => h.reach > 0 && h.valid > 0 &&
      ![h.combo.slice(0,2), h.combo.slice(2)].some(c => cards.has(c.toLowerCase())));
    el('combo').replaceChildren(...hands.map(h => new Option(cardName(h.combo), h.combo)));
    if (hands.some(h => h.combo === selected[p])) el('combo').value = selected[p];
    showHand();
  }
  function display(next, steps) {
    node = next; path = steps;
    el('empty').hidden = true; el('inspector').hidden = false;
    const street = ['플롭', '턴', '리버'][node.street];
    const nodeNames = { chance: '다음 카드', terminal_fold: '폴드로 종료', terminal_showdown: '쇼다운' };
    el('nodeTitle').textContent = street + ' · ' + (node.node_type === 'action' ? players[node.player] + '의 차례' : nodeNames[node.node_type]);
    el('nodePot').textContent = '팟 ' + number(node.pot) + '칩';
    el('boardCards').replaceChildren(...node.board.map(c => {
      const image = document.createElement('img'); image.src = 'assets/cards/' + c + '.png'; image.alt = cardName(c); return image;
    }));
    el('back').disabled = !path.length;
    const encodedPath = path.map(step => step.type === 'action' ? 'a' + step.index : 'c' + step.card).join(',');
    el('advancedNode').href = encodedPath ? 'advanced.html#line=' + encodedPath : 'advanced.html#browse';
    el('pathText').textContent = ['시작', ...node.history.flatMap(step => {
      if (step.kind === 'action' && step.chosen != null) return [players[step.player] + ' ' + actionName(step.actions[step.chosen])];
      return step.card ? [cardName(step.card)] : [];
    })].join(' › ');
    el('nextActions').replaceChildren(...node.actions.map((a, index) => {
      const button = document.createElement('button'); button.type = 'button'; button.textContent = actionName(a) + ' →';
      button.addEventListener('click', () => browse([...path, { type: 'action', index }])); return button;
    }));
    el('chancePanel').hidden = node.node_type !== 'chance';
    el('nextCard').replaceChildren(...(node.available_cards || []).map(c => new Option(cardName(c), c)));
    if (node.player != null && node.node_type === 'action') el('seat').value = String(node.player);
    showPlayer();
  }
  async function browse(steps) {
    const order = ++pathVersion;
    try {
      await requireCurrent();
      if (order !== pathVersion) return;
      const view = await api('node', { path: steps });
      if (order !== pathVersion) return;
      await requireCurrent();
      if (order === pathVersion) { error(''); display(view, steps); }
    } catch (e) { if (order === pathVersion || foreignSession) error(e.message); }
  }
  function progress(status) {
    const measured = status.history?.length > 0 && Number.isFinite(status.exploit_pct) && status.exploit_pct >= 0;
    el('solveStats').textContent = number(status.iteration) + '회' + (measured ? ' · 익스플로잇 가능성 ' + number(status.exploit_pct) + '% (시작 팟)' : '');
  }
  async function monitor() {
    for (;;) {
      const status = await requireCurrent();
      if (status.error) throw new Error(status.error);
      progress(status);
      if (status.state === 'done' || status.state === 'stopped') {
        const reached = status.exploit_pct <= request.solve.target_exploit_pct;
        tell(status.state === 'stopped' ? '계산을 중단했어요. 마지막 전략을 확인할 수 있어요.' :
          reached ? '목표 오차에 도달했어요.' : '최대 반복 횟수에 도달했어요. 마지막 전략을 표시해요.');
        await browse([]); return;
      }
      if (status.state !== 'running') throw new Error('현재 엔진 상태를 확인해 주세요.');
      tell(stopping ? '중단 요청을 처리하고 있어요.' : '전략 계산 중 · ' + number(status.iteration) + '회 반복');
      await new Promise(resolve => setTimeout(resolve, 400));
    }
  }
  async function connect() {
    if (location.protocol === 'file:') throw new Error('로컬 엔진에 연결해 주세요.');
    const v = await api('version');
    if (!Number.isFinite(v.server_level)) throw new Error('GTOpen 엔진을 찾을 수 없어요.');
    el('engineVersion').textContent = 'GTOpen ' + (v.version || '');
    el('launchHelp').hidden = true;
    el('advanced').href = 'advanced.html';
    return api('status');
  }
  function offline() {
    el('launchHelp').hidden = false; el('advanced').href = 'http://127.0.0.1:3737/river-notes/advanced.html';
    tell('솔버 서버에 연결할 수 없어요.');
  }
  async function submit(event) {
    event.preventDefault(); if (busy) return;
    let next;
    try { next = makeRequest(); } catch (e) { error(e.message); return; }
    pending(true); error('');
    try {
      let previous;
      try { previous = await connect(); }
      catch { offline(); return; }
      const multiway = await api('mw/status');
      const replacingAnother = multiway.state !== 'idle' || (previous.tree && (previous.state === 'running' || !sameSpot(previous)));
      if (replacingAnother &&
          !window.confirm(replaceNotice)) { tell('현재 계산을 유지했어요.'); return; }
      clearInspector('게임 트리를 만들고 있어요.'); tell('보드와 레인지로 게임 트리를 만들고 있어요.');
      await api('spot', next.spot);
      request = next; foreignSession = false; remember();
      await api('solve', next.solve);
      el('stop').disabled = false; el('stop').hidden = false;
      await monitor();
    } catch (e) { tell('계산을 마치지 못했어요.'); error(e.message); if (!node) el('empty').textContent = '설정과 엔진 상태를 확인한 뒤 다시 계산하세요.'; }
    finally { pending(false); }
  }
  async function cancel() {
    if (!busy || stopping) return;
    stopping = true; el('stop').disabled = true;
    try { await requireCurrent(); await api('stop', {}); }
    catch (e) { error(e.message); stopping = false; el('stop').disabled = false; }
  }
  el('spotForm').addEventListener('submit', submit);
  el('spotFields').addEventListener('invalid', e => {
    const panel = e.target.closest('details');
    if (panel) panel.open = true;
  }, true);
  el('spotFields').addEventListener('input', () => {
    clearInspector('설정이 바뀌었어요. 다시 계산하면 새 결과가 나타나요.');
    if (el('launchHelp').hidden) tell('새 설정으로 계산할 수 있어요.');
    error(''); remember();
  });
  el('stop').addEventListener('click', cancel);
  el('seat').addEventListener('change', showPlayer); el('combo').addEventListener('change', showHand);
  el('back').addEventListener('click', () => browse(path.slice(0, -1)));
  el('dealCard').addEventListener('click', () => browse([...path, { type: 'card', card: el('nextCard').value }]));
  async function init() {
    restore(); pending(true);
    try {
      const status = await connect();
      if (sameSpot(status) && ['running','done','stopped'].includes(status.state) && JSON.stringify(makeRequest()) === JSON.stringify(request)) {
        if (status.state === 'running') { el('stop').hidden = false; el('stop').disabled = false; }
        await monitor();
      } else {
        foreignSession = !!status.tree;
        tell(foreignSession ? '엔진에 이전 계산이 열려 있어요. 전체 GTOpen에서 확인하거나 현재 설정으로 계산할 수 있어요.' : '엔진 연결됨 · 리버 예제 또는 원하는 보드를 계산하세요.');
      }
    } catch { offline(); }
    finally { pending(false); }
  }
  init();
})();
