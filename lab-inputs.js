/* Editable no-limit Hold'em decision, expressed in chips from the current seat's turn. */
(function () {
  'use strict';

  const ranks = '23456789TJQKA';
  const suits = { s: '♠', h: '♥', d: '♦', c: '♣' };
  const deck = Object.keys(suits).flatMap(suit => [...ranks].reverse().map(rank => rank + suit));
  const positionCodes = {
    2: ['BTN/SB', 'BB'],
    3: ['BTN', 'SB', 'BB'],
    4: ['BTN', 'SB', 'BB', 'CO'],
    5: ['BTN', 'SB', 'BB', 'UTG', 'CO'],
    6: ['BTN', 'SB', 'BB', 'UTG', 'HJ', 'CO'],
    7: ['BTN', 'SB', 'BB', 'UTG', 'LJ', 'HJ', 'CO'],
    8: ['BTN', 'SB', 'BB', 'UTG', 'UTG+1', 'LJ', 'HJ', 'CO'],
    9: ['BTN', 'SB', 'BB', 'UTG', 'UTG+1', 'MP', 'LJ', 'HJ', 'CO'],
    10: ['BTN', 'SB', 'BB', 'UTG', 'UTG+1', 'UTG+2', 'MP', 'LJ', 'HJ', 'CO'],
  };
  const statusLabels = { active: '행동 대기', acted: '이미 행동', folded: '폴드' };
  const profileLabels = { balanced: '기본형', passive: '콜 위주', tight: '타이트', aggressive: '공격적' };
  const profiles = {
    balanced: { fold: 35, raise: 10, bet: 35, size: 60 },
    passive: { fold: 20, raise: 4, bet: 18, size: 42 },
    tight: { fold: 56, raise: 7, bet: 24, size: 55 },
    aggressive: { fold: 23, raise: 22, bet: 58, size: 76 },
  };
  const cardLabels = { hero: '내 패', board: '보드', dead: '제외 카드' };
  const streetNames = { preflop: '프리플롭', flop: '플롭', turn: '턴', river: '리버' };
  const policyNames = { fold: '폴드 %', raise: '레이즈 %', bet: '베팅 %', size: '크기 (팟 %)' };
  const seatName = index => index === 0 ? '나' : '상대 ' + index;
  const ruleDefaults = { street: 'any', range: 'random', facing: 'any', minPrice: 0, maxPrice: 100, fold: '', raise: '', bet: '', size: '' };
  const facings = { any: '모두', free: '체크 가능', bet: '콜 금액 있음' };

  function seat(overrides = {}) {
    const streetFields = {};
    for (const street of Object.keys(streetNames)) {
      for (const action of Object.keys(policyNames)) streetFields[street + '-' + action] = '';
    }
    return { stack: 100, prior: 10, street: 0, status: 'acted', range: 'random', ...profiles.balanced, ...streetFields, rules: [], ...overrides };
  }

  function preset(key) {
    const state = {
      hero: 'As Qs', board: 'Ks 9s 2d', dead: '', button: 4, bb: 2, minRaise: 12,
      heroCanRaise: true, deadPot: 0, raises: '30, 50', allIn: true, future: 'policy',
      rake: 0, rakeCap: 0, noFlopNoDrop: false, behavior: 'adaptive', seed: 42, samples: 1000, prizes: '', offTable: '',
      seats: [
        seat({ status: 'active' }),
        seat({ ...profiles.passive, range: '22-JJ, A2s+, K7s+, Q9s+, J9s+, T9s-65s, ATo+, KJo+, QJo' }),
        seat({ ...profiles.tight, range: '66+, ATs+, KJs+, QJs, JTs, AJo+, KQo' }),
        seat({ range: '22-QQ, A5s+, KTs+, QTs+, JTs, T9s, 98s, AJo+, KQo' }),
        seat({ ...profiles.aggressive, stack: 88, street: 12, range: '55+, A2s+, KTs+, QTs+, JTs, T9s, 98s, ATo+, KJo+' }),
      ],
    };
    if (key === 'headsup') {
      Object.assign(state, { hero: 'Jc Tc', board: 'Qc 9h 6d 3s 2c', button: 1, minRaise: 10, raises: '25, 40',
        seats: [seat({ status: 'active', prior: 20 }), seat({ prior: 20, stack: 90, street: 10 })] });
    } else if (key === 'sidepot') {
      Object.assign(state, { hero: 'Ah Ad', board: 'Kd 9h 6s 4c', button: 3, minRaise: 10, raises: '25, 45',
        seats: [seat({ status: 'active', prior: 25, stack: 75 }), seat({ prior: 25, stack: 75 }),
          seat({ prior: 10, stack: 0, range: '66+, ATs+, KQs, AQo+' }), seat({ prior: 25, street: 10, stack: 65 })] });
    } else if (key === 'fourbluff') {
      const hands = ['random', 'AcAd', 'KcKd', '9c9d', 'AsKs'];
      Object.assign(state, { hero: '2c 3d', board: '8s 8d Kh 9h 5c', button: 0, minRaise: 2, raises: '50',
        allIn: false, future: 'checkdown', behavior: 'fixed',
        seats: hands.map((range, i) => seat({ range, prior: 20, status: i ? 'acted' : 'active', fold: 50, raise: 0, bet: 0 })) });
    }
    return state;
  }

  function normalizeCards(text) {
    return String(text).replace(/10/g, 'T').replace(/[♠♥♦♣]/g, suit => ({ '♠':'s', '♥':'h', '♦':'d', '♣':'c' })[suit])
      .replace(/[,;]+/g, ' ').trim();
  }

  function cardTokens(value) {
    const text = normalizeCards(value).replace(/\s+/g, '');
    if (!text) return [];
    const matches = text.match(/(?:[2-9TJQKA][shdc])/gi);
    if (!matches || matches.join('').length !== text.length) return null;
    return matches.map(card => card[0].toUpperCase() + card[1].toLowerCase());
  }

  function currentPrice(seats, preflop, blind) {
    const bets = seats.map(s => String(s.street).trim() !== '' && Number(s.street) >= 0 ? Number(s.street) : NaN);
    const current = Math.max(...bets);
    const playersWithChips = seats.filter(s => s.status !== 'folded' && Number(s.stack) > 1e-9);
    return preflop && current > 0 && playersWithChips.length > 1 ? Math.max(current, Number(blind)) : current;
  }

  function node(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function mount(container, onChange = () => {}) {
    let state = preset('multiway');
    const controls = new Map();
    let tableView, seatSummaries = [], seatTitles = [], profileSelects = [];
    let spotInfo, pendingInfo, spotStats, picker, pickerGrid, pickerMessage, pickerModes, pickerContents;
    let pickerTitle, revealNote, revealActions, revealApply, revealDraft = [];
    let pickerTrigger, pickerReturnSelector;
    let target = 'hero';

    function tracked(scope, key) { return scope === null ? state[key] : state.seats[scope][key]; }
    function set(scope, key, value) {
      if (scope === null) state[key] = value;
      else state.seats[scope][key] = value;
    }
    function controlKey(scope, key) { return scope === null ? key : scope + '-' + key; }
    function field(parent, title, key, options = {}) {
      const { scope = null, choices, type = 'number', help, min = 0, max, step = 'any', placeholder } = options;
      const { record, prefix = '', context = '' } = options;
      const wrap = node('div', 'lab-field');
      const control = controlKey(scope, prefix + key);
      const id = 'lab-' + control;
      const label = node('label', 'field-label', title);
      label.htmlFor = id;
      const input = node(choices ? 'select' : 'input');
      input.id = id;
      if (scope !== null) input.setAttribute('aria-label', seatName(scope) + ' ' + context + title);
      if (choices) {
        for (const [value, caption] of choices) input.add(new Option(caption, value));
      } else {
        input.type = type;
        if (type === 'number') {
          input.min = min; input.step = step;
          if (max !== undefined) input.max = max;
        }
        if (type === 'text') { input.spellcheck = false; input.autocapitalize = 'off'; input.autocomplete = 'off'; }
        if (placeholder) input.placeholder = placeholder;
      }
      if (type === 'checkbox') {
        input.checked = !!tracked(scope, key);
        wrap.classList.add('check-field');
        wrap.append(input, label);
      } else {
        input.value = (record ? record[key] : tracked(scope, key)) ?? '';
        wrap.append(label, input);
      }
      if (help) {
        const hint = node('small', 'field-hint', help);
        hint.id = id + '-hint';
        input.setAttribute('aria-describedby', hint.id);
        wrap.append(hint);
      }
      controls.set(control, input);
      const event = choices || type === 'checkbox' ? 'change' : 'input';
      input.addEventListener(event, () => {
        const value = type === 'checkbox' ? input.checked : input.value;
        if (record) record[key] = value;
        else set(scope, key, value);
        input.removeAttribute('aria-invalid');
        update();
        onChange();
      });
      parent.append(wrap);
      return wrap;
    }

    function section(title, hint) {
      const section = node('section', 'lab-block');
      const head = node('div', 'block-head');
      head.append(node('h2', '', title));
      section.append(head);
      if (hint) section.append(node('p', 'helper', hint));
      container.append(section);
      return { section, head };
    }
    function details(parent, title, explanation) {
      const box = node('details', 'lab-disclosure');
      box.append(node('summary', '', title));
      if (explanation) box.append(node('p', 'helper', explanation));
      parent.append(box);
      return box;
    }
    function grid(parent, extra = '') {
      const grid = node('div', 'input-grid' + (extra ? ' ' + extra : ''));
      parent.append(grid);
      return grid;
    }
    function position(index) {
      const n = state.seats.length;
      return positionCodes[n][(index - Number(state.button) + n) % n];
    }
    function makeResponseRules(parent, person, i) {
      const editor = details(parent, '조건별 행동 규칙', '위에서 처음 일치하는 규칙의 행동 확률을 그대로 사용해요. 일치하는 규칙이 없으면 좌석의 행동 모델로 돌아가요. 범위는 조합 포함 여부로 판정해요.');
      const list = node('div', 'rule-list');
      const add = node('button', 'picker-clear rule-add', '규칙 추가'); add.type = 'button';
      add.setAttribute('aria-label', seatName(i) + ' 규칙 추가');
      editor.append(list, add);
      function showRules() {
        list.replaceChildren();
        for (const key of controls.keys()) {
          if (key.startsWith(i + '-rule-')) controls.delete(key);
        }
        for (const [r, record] of person.rules.entries()) {
          const prefix = 'rule-' + r + '-';
          const context = '규칙 ' + (r + 1) + ' ';
          const settings = { scope: i, record, prefix, context };
          const box = node('fieldset', 'street-policy-row response-rule');
          box.append(node('legend', '', '규칙 ' + (r + 1)));
          const fields = grid(box, 'rule-fields');
          field(fields, '적용 스트리트', 'street', { ...settings, choices: [['any', '모든 스트리트'], ...Object.entries(streetNames)] });
          field(fields, '행동 상황', 'facing', { ...settings, choices: Object.entries(facings) });
          field(fields, '이 좌석의 핸드 범위', 'range', { ...settings, type: 'text', placeholder: '예: AKs, QQ+' });
          field(fields, '최소 콜 비용 비율 (%)', 'minPrice', { ...settings, max: 100 });
          field(fields, '최대 콜 비용 비율 (%)', 'maxPrice', { ...settings, max: 100 });
          for (const [key, caption] of Object.entries(policyNames)) {
            field(fields, caption, key, { ...settings, max: key === 'size' ? 100000 : 100, placeholder: '스트리트 설정' });
          }
          const actions = node('div', 'rule-actions');
          const up = node('button', 'picker-clear', '우선순위 올리기');
          const remove = node('button', 'picker-clear', '규칙 삭제');
          up.type = remove.type = 'button'; up.disabled = r === 0;
          up.setAttribute('aria-label', seatName(i) + ' ' + context + '우선순위 올리기');
          remove.setAttribute('aria-label', seatName(i) + ' ' + context + '삭제');
          up.addEventListener('click', () => {
            [person.rules[r - 1], person.rules[r]] = [record, person.rules[r - 1]];
            showRules(); controls.get(controlKey(i, 'rule-' + (r - 1) + '-street')).focus(); onChange();
          });
          remove.addEventListener('click', () => {
            person.rules.splice(r, 1); showRules(); add.focus(); onChange();
          });
          actions.append(up, remove); box.append(actions); list.append(box);
        }
      }
      editor.append(node('p', 'helper', '콜 비용 비율은 낼 금액을 콜 후 내가 받을 수 있는 팟으로 나눈 값이에요. 받을 수 있는 팟이 지금 100칩이고 콜이 25칩이면 20%예요. 행동 확률과 크기를 비워 두면 해당 스트리트 설정을 물려받아요.'));
      add.addEventListener('click', () => {
        person.rules.push({ ...ruleDefaults }); showRules();
        controls.get(controlKey(i, 'rule-' + (person.rules.length - 1) + '-street')).focus();
        onChange();
      });
      showRules();
    }
    function makeSeatEditors(parent) {
      const list = node('div', 'seat-list');
      for (const [i, person] of state.seats.entries()) {
        const box = node('details', 'seat-editor');
        const head = node('summary', 'seat-head');
        const name = node('strong', 'seat-title');
        const info = node('span', 'seat-summary');
        seatTitles[i] = name;
        seatSummaries[i] = info;
        head.append(name, info);
        box.append(head);
        const chips = grid(box, 'seat-chip-fields');
        field(chips, '남은 스택', 'stack', { scope: i });
        field(chips, '이전 투자액과 앤티', 'prior', { scope: i });
        field(chips, '이번 스트리트에 낸 칩', 'street', { scope: i });
        if (i !== 0) {
          const hand = grid(box);
          field(hand, '현재 상태', 'status', { scope: i, choices: Object.entries(statusLabels) });
          const rangeField = field(hand, '핸드 범위', 'range', { scope: i, type: 'text', placeholder: 'QQ+, AJs+, KQo' });
          const showCards = node('button', 'seat-card-picker', '공개 패 선택');
          showCards.type = 'button';
          showCards.setAttribute('aria-label', seatName(i) + ' 공개 패 선택');
          showCards.setAttribute('aria-haspopup', 'dialog');
          showCards.addEventListener('click', () => openPicker(i));
          rangeField.append(showCards);
        }
        const policy = details(box, i === 0 ? '내 이후 대응 성향' : '상대 행동 성향', '베팅을 받으면 폴드·레이즈 확률의 나머지는 콜이에요. 현재 스트리트 이후에도 이 성향을 사용해요.');
        const policyFields = grid(policy);
        const profileGroup = node('div', 'lab-field');
        const label = node('label', 'field-label', '성향 불러오기');
        label.htmlFor = 'lab-profile-' + i;
        const profile = node('select'); profile.id = label.htmlFor;
        profile.setAttribute('aria-label', seatName(i) + ' 성향 불러오기');
        for (const [key, caption] of Object.entries(profileLabels)) profile.add(new Option(caption, key));
        const custom = new Option('직접 설정', 'custom'); custom.disabled = true; profile.add(custom);
        profile.addEventListener('change', () => {
          if (!Object.hasOwn(profiles, profile.value)) return;
          Object.assign(person, profiles[profile.value]);
          for (const key of Object.keys(profiles.balanced)) controls.get(controlKey(i, key)).value = person[key];
          update(); onChange();
        });
        profileSelects[i] = profile;
        profileGroup.append(label, profile); policyFields.append(profileGroup);
        field(policyFields, '베팅을 받으면 폴드 (%)', 'fold', { scope: i, max: 100 });
        field(policyFields, '베팅을 받으면 레이즈 (%)', 'raise', { scope: i, max: 100 });
        field(policyFields, '체크 가능할 때 베팅 (%)', 'bet', { scope: i, max: 100 });
        field(policyFields, '베팅·레이즈 크기 (팟 %)', 'size', { scope: i, min: 0.01 });
        const overrides = details(policy, '스트리트별 성향 조정', '변경할 값만 입력하세요. 빈칸에는 위의 기본 성향을 적용해요.');
        for (const [street, name] of Object.entries(streetNames)) {
          const row = node('fieldset', 'street-policy-row');
          row.append(node('legend', '', name));
          const fields = grid(row, 'street-policy-fields');
          for (const [key, caption] of Object.entries(policyNames)) {
            const slot = street + '-' + key;
            field(fields, caption, slot, { scope: i, max: key === 'size' ? undefined : 100, placeholder: '기본' });
            controls.get(controlKey(i, slot)).setAttribute('aria-label', seatName(i) + ' ' + name + ' ' + caption);
          }
          overrides.append(row);
        }
        makeResponseRules(policy, person, i);
        list.append(box);
      }
      parent.append(list);
    }

    function render() {
      container.replaceChildren(); controls.clear();
      seatSummaries = []; seatTitles = []; profileSelects = [];
      const { section: hand, head } = section('내 패와 보드');
      hand.classList.add('hand-section');
      const pick = node('button', 'card-picker-open', '카드 선택'); pick.type = 'button';
      pick.setAttribute('aria-haspopup', 'dialog');
      pick.addEventListener('click', () => openPicker('hero'));
      head.append(pick);
      const tableMount = node('div', 'live-table-mount');
      hand.append(tableMount);
      tableView = globalThis.RiverTable.mount(tableMount, {
        editCards: openPicker,
        editSeat(index) {
          container.dispatchEvent(new CustomEvent('river:edit-seat', { bubbles: true, detail: { index } }));
          const summary = seatTitles[index]?.closest('summary');
          if (!summary) return;
          summary.closest('details').open = true;
          summary.focus({ preventScroll: true });
          summary.scrollIntoView({ block: 'nearest' });
        },
      });
      const summary = node('dl', 'spot-summary');
      hand.append(summary);
      const directEntry = details(hand, '카드 직접 입력');
      directEntry.classList.add('card-notation');
      const notation = grid(directEntry);
      for (const key of ['hero', 'board']) {
        field(notation, key === 'hero' ? '내 패 · 2장' : '공개된 보드 · 0, 3, 4, 5장', key, { type: 'text', placeholder: key === 'hero' ? 'As Qs' : '프리플롭이면 비워 두기' });
      }
      const layout = grid(hand, 'position-fields');
      const countBox = node('div', 'lab-field');
      const countLabel = node('label', 'field-label', '상대 인원');
      countLabel.htmlFor = 'lab-opponents';
      const count = node('select'); count.id = countLabel.htmlFor;
      for (let i = 1; i <= 9; i++) count.add(new Option(i + '명', i));
      count.value = state.seats.length - 1;
      count.addEventListener('change', () => {
        const n = Number(count.value) + 1;
        const priorCount = state.seats.length;
        const oldPosition = position(0);
        if (n < priorCount) state.seats.length = n;
        else while (state.seats.length < n) state.seats.push(seat({ prior: 0, status: 'active' }));
        const pos = positionCodes[n].indexOf(oldPosition);
        state.button = pos < 0 ? Math.min(n - 1, Number(state.button)) : (n - pos) % n;
        render(); document.getElementById(countLabel.htmlFor)?.focus(); onChange();
      });
      countBox.append(countLabel, count); layout.append(countBox);
      const n = state.seats.length;
      const buttonOptions = positionCodes[n].map((name, offset) => [(n - offset) % n, name]);
      field(layout, '내 포지션', 'button', { choices: buttonOptions });
      spotInfo = node('p', 'position-readout');
      pendingInfo = node('p', 'helper pending-info');
      spotStats = ['현재 팟', '콜 비용', '남은 상대'].map(caption => {
        const entry = node('div');
        const amount = node('dd'); entry.append(node('dt', '', caption), amount); summary.append(entry);
        return amount;
      });
      const order = node('div', 'order-line');
      order.append(spotInfo, pendingInfo);
      tableMount.after(order);

      const { section: history } = section('좌석별 스택과 범위', '좌석을 열어 스택과 투자액을 입력하세요. 남은 스택이 0인 참가자는 올인 상태예요.');
      makeSeatEditors(history);
      const rangeHelp = details(history, '핸드 범위 입력 방법');
      rangeHelp.append(node('p', 'helper', 'random은 모든 핸드, AcKd는 지정한 두 장, As??는 스페이드 에이스 한 장만 알려진 핸드예요. QQ+, AJs+, KQo, 98s-65s처럼 여러 조합을 쉼표로 나눌 수 있어요. AcKd:50%는 해당 조합에 절반의 가중치를 줘요. 폴드한 좌석도 입력한 범위에서 두 장을 받아 다른 플레이어의 카드 조합에 영향을 줘요.'));
      rangeHelp.append(node('p', 'helper', '이번 스트리트의 블라인드와 스트래들은 이번 투자액에 포함해요. 이미 체크·콜·베팅했다면 ‘이미 행동’을 선택하세요. 그 뒤 다른 사람이 올려서 맞출 금액이 남은 좌석은 다시 행동해요. 계산은 지금 내 차례에서 시작해요.'));

      const { section: actions } = section('비교할 액션');
      const candidates = grid(actions);
      field(candidates, '베팅·레이즈 목표액 (칩)', 'raises', { type: 'text', placeholder: '예: 30, 50', help: '이번 스트리트에 넣을 총액. 여러 크기는 쉼표로 구분해요.' });
      field(candidates, '이후 스트리트', 'future', { choices: [['policy', '좌석별 성향으로 계속 베팅'], ['checkdown', '다음 스트리트부터 체크다운']] });
      field(actions, '상대와 내 후속 행동 모델', 'behavior', { choices: [['adaptive', '카드 강도·가격·순서에 따라 확률 조정'], ['fixed', '입력한 행동 확률 고정']] });
      const toggles = grid(actions, 'inline-fields');
      field(toggles, '올인도 비교', 'allIn', { type: 'checkbox' });
      field(toggles, '현재 레이즈 권리 있음', 'heroCanRaise', { type: 'checkbox' });

      const { section: advanced } = section('게임 및 계산 설정');
      const rules = details(advanced, '블라인드·최소 레이즈·추가 팟');
      const ruleFields = grid(rules);
      field(ruleFields, '빅블라인드 (칩)', 'bb', { min: 0.001 });
      field(ruleFields, '직전 풀 레이즈 증가분 (칩)', 'minRaise', { min: 0.001, help: '첫 베팅 전에는 빅블라인드 금액이에요.' });
      field(ruleFields, '추가 데드머니 (칩)', 'deadPot', { help: '좌석 투자액에 포함하지 않은 공동 팟 금액이에요.' });
      field(ruleFields, '알고 있는 제외 카드', 'dead', { type: 'text', placeholder: '예: 7h 2s' });
      const fees = details(advanced, '레이크 및 토너먼트 상금');
      const feeFields = grid(fees);
      field(feeFields, '레이크 (%)', 'rake', { max: 100 });
      field(feeFields, '레이크 한도 (칩)', 'rakeCap', { help: '0이면 한도 없음' });
      field(fees, '플롭 전에 끝나면 레이크 면제', 'noFlopNoDrop', { type: 'checkbox' });
      field(fees, '다른 테이블에 남은 스택 (칩)', 'offTable', { type: 'text', placeholder: '예: 160, 220, 85', help: '다른 테이블의 참가자당 하나씩 입력하세요. 이 스택은 이번 핸드 동안 고정돼요. 최종 테이블이면 비워 두세요.' });
      field(fees, '남은 순위별 상금', 'prizes', { type: 'text', placeholder: '예: 50, 30, 20', help: '1위부터 내림차순으로 입력하세요. 상금 구조를 비워 두면 칩 EV만 계산해요.' });
      const settings = details(advanced, '시뮬레이션 횟수와 시드');
      const run = grid(settings);
      field(run, '반복 횟수', 'samples', { min: 100, max: 50000, step: 1 });
      field(run, '난수 시드', 'seed', { min: 0, max: 4294967295, step: 1, help: '조건과 시드가 같으면 같은 결과를 얻어요.' });
      makePicker();
      update();
    }

    function openPicker(key) {
      target = key;
      const opponent = Number.isInteger(target);
      pickerTrigger = document.activeElement;
      pickerReturnSelector = key === 'board' ? '[data-board]' : '[data-cards-for="' + (opponent ? key : 0) + '"]';
      revealDraft = opponent ? globalThis.RiverTable.exposedCards(state.seats[target].range) : [];
      pickerTitle.textContent = opponent ? seatName(target) + ' 공개 패 선택' : '카드 선택';
      pickerModes.hidden = opponent;
      revealNote.hidden = revealActions.hidden = !opponent;
      pickerMessage.textContent = '';
      refreshPicker();
      picker.showModal();
      const first = opponent ? pickerGrid.querySelector('button:not(:disabled)') : pickerModes.querySelector('[aria-pressed=true]');
      first?.focus({ preventScroll: true });
    }

    function makePicker() {
      picker = node('dialog', 'card-picker'); picker.setAttribute('aria-labelledby', 'lab-picker-title');
      picker.addEventListener('close', () => {
        if (picker.open) return;
        // A changed board can replace the table button that opened this dialog.
        const trigger = pickerTrigger?.isConnected && pickerTrigger !== document.body
          ? pickerTrigger : container.querySelector(pickerReturnSelector);
        trigger?.focus({ preventScroll: true });
      });
      const body = node('div', 'guide-inner');
      const head = node('div', 'guide-head');
      pickerTitle = node('h2', '', '카드 선택'); pickerTitle.id = 'lab-picker-title';
      const done = node('button', 'picker-close', '×'); done.type = 'button'; done.setAttribute('aria-label', '카드 선택 닫기');
      done.addEventListener('click', () => picker.close());
      head.append(pickerTitle, done); body.append(head);
      pickerModes = node('div', 'picker-modes');
      for (const [key, text] of Object.entries(cardLabels)) {
        const mode = node('button', '', text); mode.type = 'button'; mode.dataset.target = key;
        mode.addEventListener('click', () => { target = key; pickerMessage.textContent = ''; refreshPicker(); });
        pickerModes.append(mode);
      }
      pickerContents = node('p', 'helper');
      pickerGrid = node('div', 'card-deck');
      for (const [suit, symbol] of Object.entries(suits)) {
        const suitRow = node('div', 'deck-suit');
        suitRow.setAttribute('role', 'group');
        suitRow.setAttribute('aria-label', { s: '스페이드', h: '하트', d: '다이아몬드', c: '클럽' }[suit]);
        for (const card of deck.filter(item => item[1] === suit)) {
          const choice = node('button', 'deck-card');
          choice.type = 'button'; choice.dataset.card = card; choice.dataset.red = String('hd'.includes(suit));
          choice.append(node('span', 'deck-rank', card[0].replace('T', '10')), node('span', 'deck-pip', symbol));
          choice.addEventListener('click', () => chooseCard(card));
          suitRow.append(choice);
        }
        pickerGrid.append(suitRow);
      }
      pickerMessage = node('p', 'helper'); pickerMessage.setAttribute('role', 'status');
      const clear = node('button', 'picker-clear', '선택 영역 비우기'); clear.type = 'button';
      clear.addEventListener('click', () => {
        pickerMessage.textContent = '';
        if (Number.isInteger(target)) { revealDraft = []; refreshPicker(); return; }
        state[target] = ''; controls.get(target).value = ''; update(); onChange();
      });
      revealNote = node('p', 'helper reveal-note', '적용하면 이 좌석의 범위가 선택한 공개 패로 바뀌어요. 비워서 적용하면 모든 핸드를 허용해요.');
      revealActions = node('div', 'reveal-actions');
      const cancel = node('button', 'picker-clear', '취소'); cancel.type = 'button';
      cancel.addEventListener('click', () => picker.close());
      revealApply = node('button', 'reveal-apply', '공개 패 적용'); revealApply.type = 'button';
      revealApply.addEventListener('click', () => {
        const range = revealDraft.length === 0 ? 'random' : revealDraft.length === 1 ? revealDraft[0] + '??' : revealDraft.join('');
        const field = controls.get(controlKey(target, 'range'));
        picker.close();
        if (state.seats[target].range === range) return;
        state.seats[target].range = range;
        field.value = range;
        field.removeAttribute('aria-invalid');
        update(); onChange();
      });
      revealActions.append(cancel, revealApply);
      body.append(pickerModes, pickerContents, revealNote, pickerGrid, pickerMessage, clear, revealActions);
      picker.append(body); container.append(picker);
    }

    function chooseCard(card) {
      const opponent = Number.isInteger(target);
      const selected = opponent ? revealDraft : cardTokens(state[target]) || [];
      if (selected.includes(card)) selected.splice(selected.indexOf(card), 1);
      else {
        const limit = opponent ? 2 : { hero: 2, board: 5, dead: 50 }[target];
        if (selected.length >= limit) {
          pickerMessage.textContent = '기존 카드를 눌러 빼고 새 카드를 고르세요.';
          return;
        }
        selected.push(card);
      }
      pickerMessage.textContent = '';
      if (opponent) { refreshPicker(); return; }
      state[target] = selected.join(' '); controls.get(target).value = state[target];
      update(); onChange();
    }
    function refreshPicker() {
      const cards = Object.fromEntries(Object.keys(cardLabels).map(key => [key, cardTokens(state[key]) || []]));
      const opponent = Number.isInteger(target);
      const selected = opponent ? revealDraft : cards[target];
      for (const button of pickerModes.children) button.setAttribute('aria-pressed', button.dataset.target === target);
      pickerContents.textContent = (opponent ? '공개 패' : cardLabels[target]) + '  ' + (selected.map(textCard).join('  ') || '선택한 카드 없음');
      const blocked = new Set(Object.keys(cards).filter(k => k !== target).flatMap(k => cards[k]));
      for (let i = 1; i < state.seats.length; i++) {
        if (i !== target) {
          for (const card of globalThis.RiverTable.exposedCards(state.seats[i].range)) blocked.add(card);
        }
      }
      for (const button of pickerGrid.querySelectorAll('[data-card]')) {
        const card = button.dataset.card;
        const chosen = selected.includes(card);
        button.setAttribute('aria-pressed', chosen);
        button.disabled = blocked.has(card) && !chosen;
        button.setAttribute('aria-label', textCard(card));
      }
      revealApply.disabled = opponent && selected.some(card => blocked.has(card));
      if (revealApply.disabled) pickerMessage.textContent = '다른 곳에도 입력된 카드를 빼 주세요.';
    }

    function textCard(card) { return card[0].replace('T','10') + suits[card[1]]; }

    function update() {
      const board = cardTokens(state.board);
      const count = state.seats.length;
      const stage = { 0: '프리플롭', 3: '플롭', 4: '턴', 5: '리버' }[board?.length] || '보드 입력 중';
      const start = (Number(state.button) + (!board?.length ? (count === 2 ? 0 : 3) : 1)) % count;
      const actionable = state.seats.filter(s => s.status !== 'folded' && Number(s.stack) > 0);
      const order = [];
      for (let k = 0; k < count; k++) {
        const i = (start + k) % count;
        if (!actionable.includes(state.seats[i])) continue;
        order.push(i);
      }
      const orderIndex = order.indexOf(0);
      tableView.update({
        seats: state.seats.map((s, i) => ({
          name: seatName(i), position: position(i), status: s.status,
          stack: s.stack, street: s.street, range: s.range,
        })),
        button: Number(state.button), hero: cardTokens(state.hero) || [], board: board || [], order, stage,
      });
      spotInfo.textContent = orderIndex < 0 ? stage + ' 행동 순서' : stage + '에서 나는 ' + (orderIndex + 1) + '번째로 행동해요.';
      const chips = raw => String(raw).trim() === '' || Number(raw) < 0 ? NaN : Number(raw);
      const amount = n => Number.isFinite(n) ? n.toLocaleString('ko-KR', {maximumFractionDigits: 3}) + '칩' : '–';
      const pot = state.seats.reduce((p,s) => p + chips(s.prior) + chips(s.street), chips(state.deadPot));
      const currentBet = currentPrice(state.seats, board?.length === 0, state.bb);
      const flat = currentBet > chips(state.seats[0].street) ? '콜' : '체크';
      const pending = [];
      for (let i = 1; i < count; i++) {
        const s = state.seats[i];
        if (actionable.includes(s) && (s.status === 'active' || Number(s.street) < currentBet)) {
          pending.push(position(i));
        }
      }
      pendingInfo.textContent = '내가 ' + flat + '하면 ' + (pending.length
        ? pending.join(' → ') + ' 순으로 차례가 남아요.'
        : '이번 베팅 라운드가 끝나요.');
      spotStats[0].textContent = amount(pot);
      spotStats[1].textContent = amount(Math.min(chips(state.seats[0].stack), currentBet - chips(state.seats[0].street)));
      spotStats[2].textContent = state.seats.slice(1).filter(s => s.status !== 'folded').length + '명';
      controls.get('raises').disabled = !state.heroCanRaise;
      controls.get('allIn').disabled = !state.heroCanRaise;
      for (const [i, s] of state.seats.entries()) {
        seatTitles[i].textContent = seatName(i) + '  ' + position(i);
        const status = s.status === 'folded' ? '폴드' : (String(s.stack).trim() !== '' && Number(s.stack) === 0 ? '올인' : '');
        seatSummaries[i].textContent = [status, '잔여 ' + (s.stack === '' ? '–' : s.stack) + '칩', '현재 ' + (s.street === '' ? '–' : s.street) + '칩'].filter(Boolean).join(' / ');
        const profile = Object.keys(profiles).find(key => Object.entries(profiles[key]).every(([field, value]) => String(s[field]).trim() !== '' && Number(s[field]) === value));
        profileSelects[i].value = profile || 'custom';
      }
      if (picker?.open) refreshPicker();
    }

    function getConfig() {
      function invalid(inputKey, message) {
        const input = controls.get(inputKey);
        input?.setAttribute('aria-invalid', 'true');
        const error = new Error(message);
        error.inputId = input?.id;
        throw error;
      }
      function numeric(scope, key, label, min = 0, max = Infinity) {
        const raw = tracked(scope, key);
        const n = Number(raw);
        if (raw === null || String(raw).trim() === '' || !Number.isFinite(n) || n < min || n > max) {
          invalid(controlKey(scope, key), (scope === null ? '' : seatName(scope) + '의 ') + label + ' 값을 확인하세요.');
        }
        return n;
      }
      function numberList(key, label) {
        if (!String(state[key]).trim()) return [];
        const groups = String(state[key]).trim().split(',');
        if (groups.some(group => !group.trim())) invalid(key, label + '의 빈 항목을 지워 주세요.');
        const values = groups.flatMap(group => group.trim().split(/\s+/)).map(Number);
        if (values.some(x => !Number.isFinite(x) || x < 0)) invalid(key, label + '에 0 이상의 숫자를 입력하세요.');
        return values;
      }
      for (const input of controls.values()) input.removeAttribute('aria-invalid');
      const used = new Set();
      const cards = {};
      for (const key of Object.keys(cardLabels)) {
        const tokens = cardTokens(state[key]);
        if (!tokens) invalid(key, cardLabels[key] + '의 표기를 확인하세요. 예: As Kd');
        if (key === 'hero' && tokens.length !== 2) invalid(key, '내 패 두 장을 입력하세요.');
        if (key === 'board' && ![0,3,4,5].includes(tokens.length)) invalid(key, '보드에는 0장, 3장, 4장 또는 5장을 입력하세요.');
        for (const card of tokens) {
          if (used.has(card)) invalid(key, textCard(card) + ' 카드가 두 번 입력됐어요.');
          used.add(card);
        }
        cards[key] = tokens.join(' ');
      }
      const seats = state.seats.map((s, i) => {
        const stack = numeric(i, 'stack', '남은 스택');
        const street = numeric(i, 'street', '이번 스트리트 투자액');
        const prior = numeric(i, 'prior', '이전 스트리트 투자액');
        const fold = numeric(i, 'fold', '폴드 확률', 0, 100);
        const raise = numeric(i, 'raise', '레이즈 확률', 0, 100);
        if (fold + raise > 100) invalid(controlKey(i, 'raise'), seatName(i) + '의 폴드와 레이즈 확률 합이 100%를 넘어요.');
        if (i === 0 && stack <= 0) invalid('0-stack', '현재 행동할 내 스택은 0보다 커야 해요.');
        if (i !== 0 && !String(s.range).trim()) invalid(controlKey(i, 'range'), seatName(i) + '의 범위를 입력하세요. 모르면 random을 쓰세요.');
        if (i !== 0 && globalThis.HoldemCards) {
          try { globalThis.HoldemCards.parseRange(String(s.range).trim()); }
          catch (error) { invalid(controlKey(i, 'range'), seatName(i) + '의 ' + error.message); }
          for (const card of globalThis.RiverTable.exposedCards(s.range)) {
            if (used.has(card)) invalid(controlKey(i, 'range'), seatName(i) + '의 ' + textCard(card) + ' 카드가 다른 곳에도 입력됐어요.');
            used.add(card);
          }
        }
        const size = numeric(i, 'size', '베팅 크기');
        if (size <= 0) invalid(controlKey(i, 'size'), seatName(i) + '의 베팅 크기는 0보다 커야 해요.');
        const streets = {};
        for (const [stage, name] of Object.entries(streetNames)) {
          const policy = {};
          for (const [action, label] of Object.entries(policyNames)) {
            const key = stage + '-' + action;
            if (String(s[key] ?? '').trim() === '') continue;
            const value = numeric(i, key, name + ' ' + label, 0, action === 'size' ? Infinity : 100);
            if (action === 'size' && value <= 0) invalid(controlKey(i, key), seatName(i) + '의 ' + name + ' 베팅 크기는 0보다 커야 해요.');
            policy[action] = value;
          }
          if ((policy.fold ?? fold) + (policy.raise ?? raise) > 100) invalid(controlKey(i, stage + '-raise'), seatName(i) + '의 ' + name + ' 폴드와 레이즈 확률 합이 100%를 넘어요.');
          if (Object.keys(policy).length) streets[stage] = policy;
        }
        const rules = s.rules.map((raw, r) => {
          const label = seatName(i) + ' 규칙 ' + (r + 1) + '의 ';
          const error = (key, message) => invalid(controlKey(i, 'rule-' + r + '-' + key), label + message);
          function value(key, min, max) {
            const n = Number(raw[key]);
            if (String(raw[key]).trim() === '' || !Number.isFinite(n) || n < min || n > max) {
              error(key, (policyNames[key] || '콜 비용 비율') + ' 값을 확인하세요.');
            }
            return n;
          }
          if (raw.street !== 'any' && !Object.hasOwn(streetNames, raw.street)) error('street', '스트리트를 선택하세요.');
          if (!Object.hasOwn(facings, raw.facing)) error('facing', '행동 상황을 확인하세요.');
          const minPrice = value('minPrice', 0, 100), maxPrice = value('maxPrice', 0, 100);
          if (maxPrice < minPrice) error('maxPrice', '최대 콜 비용 비율은 최소값 이상이어야 해요.');
          const range = String(raw.range).trim();
          if (!range) error('range', '핸드 범위를 입력하세요.');
          if (globalThis.HoldemCards) {
            try { globalThis.HoldemCards.parseRange(range); }
            catch (e) { error('range', e.message); }
          }
          const rule = {street: raw.street, facing: raw.facing, range, minPrice, maxPrice};
          for (const key of Object.keys(policyNames)) {
            if (String(raw[key]).trim() === '') continue;
            rule[key] = value(key, key === 'size' ? .001 : 0, key === 'size' ? 100000 : 100);
          }
          const applicable = raw.street === 'any' ? Object.keys(streetNames) : [raw.street];
          for (const stage of applicable) {
            const f = rule.fold ?? streets[stage]?.fold ?? fold;
            const a = rule.raise ?? streets[stage]?.raise ?? raise;
            if (f + a > 100) error('raise', streetNames[stage] + ' 폴드와 레이즈 확률 합이 100%를 넘어요.');
          }
          return rule;
        });
        return { stack, committed: prior + street, street, status: i === 0 ? 'active' : s.status, range: String(s.range).trim(),
          fold, raise, bet: numeric(i, 'bet', '베팅 확률', 0, 100), size, streets, rules };
      });
      if (cards.dead.split(' ').filter(Boolean).length + 2 * seats.length + 5 > 52) invalid('dead', '모든 참가자의 패와 리버까지 나눠 줄 카드를 남겨 주세요.');
      if (seats.slice(1).every(s => s.status === 'folded')) invalid('1-status', '폴드하지 않은 상대가 한 명 이상 필요해요.');
      const bb = numeric(null, 'bb', '빅블라인드');
      if (bb <= 0) invalid('bb', '빅블라인드는 0보다 커야 해요.');
      const minRaise = numeric(null, 'minRaise', '직전 풀 레이즈 증가분', bb);
      const samples = numeric(null, 'samples', '반복 횟수', 100, 50000);
      const seed = numeric(null, 'seed', '난수 시드', 0, 4294967295);
      if (!Number.isInteger(samples)) invalid('samples', '반복 횟수는 정수로 입력하세요.');
      if (!Number.isInteger(seed)) invalid('seed', '시드는 정수로 입력하세요.');
      const offTable = numberList('offTable', '다른 테이블의 스택');
      if (offTable.length > 1000 || offTable.some(stack => stack <= 0)) invalid('offTable', '다른 테이블의 스택은 1,000명까지 0보다 큰 숫자로 입력하세요.');
      const prizes = numberList('prizes', '순위별 상금');
      if (prizes.length > seats.length + offTable.length || prizes.some((v, i) => i > 0 && v > prizes[i - 1]) || (prizes.length && prizes[0] === 0)) invalid('prizes', '남은 인원 이내의 순위별 상금을 1위부터 내림차순으로 입력하세요.');
      const raises = state.heroCanRaise ? [...new Set(numberList('raises', '레이즈 목표액'))] : [];
      if (raises.length > 12) invalid('raises', '비교할 레이즈 목표액은 12개까지 입력하세요.');
      const price = currentPrice(seats, cards.board === '', bb);
      const maxTo = seats[0].street + seats[0].stack;
      const eps = 1e-9;
      const hasResponder = seats.slice(1).some(s => s.status !== 'folded' && s.stack > eps && s.street + s.stack > price + eps);
      if (hasResponder && maxTo > price + eps && raises.some(to =>
        to <= price + eps || to > maxTo + eps || (to < price + minRaise - eps && Math.abs(to - maxTo) > eps))) {
        invalid('raises', '레이즈 목표액은 ' + (price + minRaise) + '칩 이상이고 내 총 ' + maxTo + '칩 이하여야 해요. 최소보다 작은 금액은 내 올인만 가능해요.');
      }
      return { ...cards, button: Number(state.button), bb, minRaise, seats, deadPot: numeric(null, 'deadPot', '추가 데드머니'),
        heroCanRaise: state.heroCanRaise, raises,
        allIn: state.allIn && state.heroCanRaise, future: state.future, behavior: state.behavior,
        rake: numeric(null, 'rake', '레이크', 0, 100), noFlopNoDrop: state.noFlopNoDrop,
        rakeCap: numeric(null, 'rakeCap', '레이크 한도'), samples, seed, prizes, offTable };
    }

    function serialize() { return JSON.parse(JSON.stringify(state)); }
    function restore(saved) {
      if (!saved || !Array.isArray(saved.seats) || saved.seats.length < 2 || saved.seats.length > 10) return false;
      if (!Number.isInteger(Number(saved.button)) || Number(saved.button) < 0 || Number(saved.button) >= saved.seats.length) return false;
      // Saved drafts may contain partial numeric text; preserve it until the user calculates.
      function restoreFields(defaults, values) {
        return Object.fromEntries(Object.entries(defaults).map(([key, fallback]) => {
          const value = values?.[key];
          return [key, ['string','number','boolean'].includes(typeof value) ? value : fallback];
        }));
      }
      state = restoreFields(preset('multiway'), saved);
      state.seats = saved.seats.map((s, i) => {
        const result = restoreFields(seat({ status: i === 0 ? 'active' : 'acted' }), s);
        result.rules = Array.isArray(s?.rules) ? s.rules.map(rule => restoreFields(ruleDefaults, rule)) : [];
        return result;
      });
      render(); onChange(); return true;
    }
    function loadPreset(key) { state = preset(key); render(); onChange(); }
    render();
    return { getConfig, loadPreset, serialize, restore };
  }

  globalThis.LabInputs = { mount };
})();
