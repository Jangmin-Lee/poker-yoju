/* Korean study terms for the local advanced solver. No changes to its inputs or game state. */
(() => {
  'use strict';

  const terms = {
    range: {
      name: '레인지', english: 'Range',
      meaning: '한 플레이어가 지금까지의 행동을 거쳐 들고 올 수 있는 패들의 모음이에요. 자주 들고 오는 패에 더 큰 가중치를 줄 수 있어요.',
      example: 'QQ+, AKs는 QQ·KK·AA와 같은 무늬의 AK를 포함해요. GTOpen에서 AKs:0.5는 같은 무늬 AK의 각 조합을 절반의 가중치로 넣어요.'
    },
    notation: {
      name: '패 표기 · s, o, +', english: 'Suited / Offsuit / Higher',
      meaning: 's는 두 장이 같은 무늬, o는 서로 다른 무늬예요. 페어 뒤의 +는 그 페어와 더 높은 모든 페어를 포함해요.',
      example: 'A♠K♠는 AKs에, A♠K♥는 AKo에 들어가요. QQ+는 QQ, KK, AA를 뜻해요.'
    },
    street: {
      name: '프리플롭·플롭·턴·리버', english: 'Preflop / Flop / Turn / River',
      meaning: '공용 카드가 나오기 전이 프리플롭이에요. 공용 카드 세 장이 열리면 플롭, 네 번째가 턴, 다섯 번째가 리버예요. 플롭부터 리버까지를 포스트플롭이라고 해요.',
      example: '보드에 K♠ 7♥ 2♦가 있고 3♣가 추가로 나오면 턴이에요. 솔버에서 턴까지의 행동을 따라가면 가능한 리버 카드를 고를 수 있어요.'
    },
    blinds: {
      name: '블라인드·bb', english: 'Small blind / Big blind',
      meaning: '블라인드는 핸드를 시작할 때 지정된 자리가 의무적으로 내는 칩이에요. BB는 빅블라인드 자리, 금액 뒤의 bb는 빅블라인드 한 개를 기준으로 한 단위예요.',
      example: '스몰블라인드가 50칩, 빅블라인드가 100칩이라면 2.5bb는 250칩이에요. 20bb 스택은 2,000칩이에요.'
    },
    gto: {
      name: 'GTO·솔버', english: 'Game theory optimal / Solver',
      meaning: 'GTO는 상대가 내 전략을 알고 최선으로 대응해도 일방적으로 이득을 얻기 어려운 균형 전략을 뜻해요. 솔버는 입력한 패의 범위와 허용한 베팅 크기 안에서 전략을 반복 계산해요.',
      example: '팟 100칩에서 50칩 베팅만 허용하면 체크와 50칩 베팅을 섞는 전략을 구해요. 100칩 베팅까지 비교하려면 그 크기를 설정에 넣고 다시 계산하세요.'
    },
    combo: {
      name: '콤보', english: 'Combination',
      meaning: '랭크와 무늬를 모두 정한 두 장짜리 패 하나예요. 격자 한 칸에는 여러 콤보가 들어갈 수 있어요.',
      example: 'AKs 한 칸에는 A♠K♠, A♥K♥, A♦K♦, A♣K♣가 들어가요. 보드에 K♠가 깔리면 세 콤보만 남아요.'
    },
    players: {
      name: '헤즈업·멀티웨이', english: 'Heads-up / Multiway',
      meaning: '한 팟을 두 명이 다투면 헤즈업(HU), 세 명 이상이 다투면 멀티웨이예요.',
      example: '6인 테이블에서 네 명이 폴드하고 버튼과 빅블라인드만 플롭을 보면 그 팟은 헤즈업이에요.'
    },
    position: {
      name: 'OOP·IP', english: 'Out of position / In position',
      meaning: '포스트플롭의 같은 베팅 라운드에서 상대보다 먼저 행동하는 쪽이 OOP, 나중에 행동하는 쪽이 IP예요.',
      example: '버튼과 빅블라인드가 둘이 플롭을 보면 빅블라인드가 먼저 체크나 베팅을 정해요. 빅블라인드가 OOP이고 버튼이 IP예요.'
    },
    node: {
      name: '노드·게임 트리', english: 'Node / Game tree',
      meaning: '보드와 앞선 행동이 정해져 누구 차례인지 특정할 수 있는 지점이 결정 노드예요. 각 행동 뒤 이어지는 지점들을 연결하면 게임 트리가 돼요.',
      example: '같은 리버에서도 상대 체크를 본 내 차례와 상대 40칩 베팅을 본 내 차례는 서로 다른 노드예요. 전자에서는 체크할 수 있고 후자에서는 콜 비용이 생겨요.'
    },
    ev: {
      name: '기댓값', english: 'EV · Expected value',
      meaning: '지금 이 행동을 하고 이후 설정된 전략을 따를 때 기대하는 평균 가치예요. 같은 자리·노드·핸드의 선택들을 같은 단위로 비교하세요.',
      example: '상대 베팅을 포함한 팟이 90칩이고 마지막 콜 비용이 30칩이에요. 에퀴티 30%, 레이크 0이면 콜 EV는 120 × 0.30 − 30 = +6칩이에요.'
    },
    equity: {
      name: '쇼다운 에퀴티', english: 'EQ · Equity',
      meaning: '지금 남은 플레이어가 끝까지 카드를 연다고 가정할 때 내가 가져가는 팟의 평균 비율이에요. 동점이면 나누어 받는 몫을 포함해요.',
      example: '두 사람이 100번 쇼다운해서 내가 40번 이기고 10번 비기면 내 에퀴티는 40% + 10% ÷ 2 = 45%예요.'
    },
    frequency: {
      name: '액션 빈도', english: 'Action frequency / Strategy',
      meaning: '그 결정 지점에서 특정 핸드가 체크·베팅처럼 각각의 행동을 선택하는 비율이에요. 레인지 전체 보기에서는 여러 핸드의 비중을 반영해요.',
      example: 'A♥K♥의 베팅 빈도 30%는 같은 노드를 만난 이 조합으로 열 번 중 대략 세 번 베팅한다는 뜻이에요. 쇼다운에서 이길 확률은 EQ에서 확인해요.'
    },
    reach: {
      name: '도달 비중', english: 'Reach',
      meaning: '시작 레인지의 한 조합이 앞선 행동을 거친 뒤 해당 지점까지 남는 비중이에요. 앞선 차례에서 거의 선택하지 않은 경로의 결과는 해석에 주의가 필요해요.',
      example: '시작 가중치가 1인 조합으로 플롭에서 40%만 콜하고 그 뒤 턴에서 절반만 콜하면, 두 번 콜한 경로에 남는 내 조합의 비중은 1 × 0.4 × 0.5 = 0.2예요.'
    },
    blocker: {
      name: '블로커', english: 'Blocker / Card removal',
      meaning: '이미 알려진 카드 때문에 상대가 가질 수 있는 특정 패의 조합 수가 줄어드는 효과예요.',
      example: '다른 에이스가 보이지 않을 때 AA는 6콤보예요. 내가 A♠를 들고 있으면 상대의 AA는 남은 에이스 3장에서 2장을 고르는 3콤보로 줄어요.'
    },
    stack: {
      name: '유효 스택·SPR', english: 'Effective stack / Stack-to-pot ratio',
      meaning: '헤즈업에서 지금 서로 추가로 걸 수 있는 최대 칩은 적게 남은 쪽의 스택이에요. 유효 스택을 현재 팟으로 나눈 비율이 SPR이에요.',
      example: '남은 칩이 300 대 120이고 팟이 60이면 유효 스택은 120칩, SPR은 120 ÷ 60 = 2예요.'
    },
    sizing: {
      name: '팟 대비 베팅 크기', english: 'Pot sizing',
      meaning: '팟에 대한 비율로 베팅액을 표현해요. 레이즈 설정이 ‘콜 후 팟의 %’라면 먼저 콜했을 때 만들어질 팟을 기준으로 증가분을 구해요.',
      example: '팟 60의 75% 베팅은 45칩이에요. 그 베팅을 받은 쪽이 콜하면 팟은 150이므로, 100% 팟 레이즈는 콜 45에 150을 더해 총 195칩을 내요. 두 사람의 스택이 충분하다고 가정해요.'
    },
    rake: {
      name: '레이크·캡', english: 'Rake / Cap',
      meaning: '레이크는 운영자가 팟에서 거두는 수수료이고, 캡은 한 팟에서 거둘 수 있는 최대 금액이에요.',
      example: '과금 대상 팟이 200칩이고 레이크율이 5%, 캡이 3칩이면 10칩 중 상한인 3칩만 거둬 197칩을 나눠요.'
    },
    icm: {
      name: '토너먼트 ICM', english: 'Independent Chip Model',
      meaning: '현재 스택 분포와 남은 순위별 상금으로 각 참가자의 예상 상금을 추정해요. 버블이나 파이널 테이블에서는 칩이 늘어도 상금 기준으로 불리한 승부가 생겨요.',
      example: '상금이 100·60·0이고 세 사람의 스택이 같으면 각자의 예상 상금은 약 53.33이에요. 한 명이 탈락하면 남은 두 사람은 최소 60씩 확보해요.'
    },
    locking: {
      name: '노드락 (전략 고정)', english: 'Node locking',
      meaning: '특정 결정 지점에서 고른 핸드들이 어떤 행동을 얼마나 자주 쓸지 정해 두고 대응을 살피는 기능이에요. 대상은 한 조합이나 핸드 종류, 레인지 전체가 될 수 있어요.',
      example: '리버 베팅을 받은 상대가 80% 콜하고 20% 폴드한다고 고정해 보세요. 최선응답은 고정된 상대에 대한 대응을 보여 주고, 재계산은 이 조건을 넣어 양쪽 전략을 다시 풀어요.'
    },
    gap: {
      name: '익스플로잇 가능성', english: 'Exploitability',
      meaning: '현재 전략의 허점을 상대가 최선의 대응으로 얼마나 이용할 수 있는지 보는 수렴 지표예요. 시작 팟의 비율로 표시하면 서로 다른 팟에서도 정밀도를 비교할 수 있어요.',
      example: '시작 팟이 100칩일 때 0.3% pot은 0.3칩 규모예요. 개별 핸드의 EV 오차폭은 이 수치에서 곧바로 읽을 수 없어요.'
    },
    reports: {
      name: '플롭 리포트', english: 'Flop report',
      meaning: '같은 시작 레인지와 스택으로 여러 플롭을 계산해 보드 종류에 따라 전략이 어떻게 달라지는지 비교해요.',
      example: '플롭 묶음에서 OOP 체크 후 IP의 작은 베팅 빈도를 비교하면 높은 카드가 깔린 보드와 낮은 보드에서 빈도가 얼마나 다른지 볼 수 있어요.'
    }
  };

  function start(guide) {
    if (document.getElementById('rn-term-dialog')) return;
    const dialog = document.createElement('dialog');
    dialog.id = 'rn-term-dialog';
    dialog.lang = 'ko';
    dialog.setAttribute('aria-labelledby', 'rn-term-title');
    dialog.innerHTML = `<div class="rn-term-head"><h2 id="rn-term-title">포커 용어 뜻</h2>
      <button type="button" class="rn-term-close">닫기</button></div>
      <label class="rn-term-label" for="rn-term-select">용어 찾기</label>
      <select id="rn-term-select"></select>
      <div class="rn-term-entry" aria-live="polite" aria-atomic="true">
        <h3 id="rn-term-name"></h3>
        <p id="rn-term-meaning"></p><h4>예를 들어</h4><p id="rn-term-example"></p>
        <details><summary>영문 표기</summary><p id="rn-term-english" lang="en"></p></details>
      </div>`;
    document.body.append(dialog);
    const select = dialog.querySelector('select');
    for (const [id, term] of Object.entries(terms)) select.add(new Option(term.name, id));

    function showTerm(key) {
      const term = terms[key];
      select.value = key;
      for (const field of ['name', 'english', 'meaning', 'example']) {
        dialog.querySelector('#rn-term-' + field).textContent = term[field];
      }
    }
    let returnTo;
    function makeButton(key, text) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'rn-term-trigger';
      button.textContent = text;
      button.lang = 'ko';
      button.dataset.rnTerm = key;
      button.setAttribute('aria-haspopup', 'dialog');
      button.setAttribute('aria-controls', dialog.id);
      button.setAttribute('aria-label', text === '용어 찾기' ? '포커 용어 찾기' : terms[key].name + ' 뜻 보기');
      button.addEventListener('click', event => {
        event.stopPropagation();
        returnTo = button;
        showTerm(key);
        dialog.showModal();
        select.focus();
      });
      return button;
    }
    const directory = makeButton('range', '용어 찾기');
    directory.classList.add('rn-term-directory');
    (guide.querySelector('nav') || guide).append(directory);
    select.addEventListener('change', () => showTerm(select.value));
    dialog.querySelector('.rn-term-close').addEventListener('click', () => dialog.close());
    dialog.addEventListener('keydown', event => event.stopPropagation());
    dialog.addEventListener('close', () => {
      (returnTo?.isConnected && returnTo.getClientRects().length ? returnTo : directory).focus({preventScroll: true});
    });

    // Attach siblings outside labels and controls. Upstream owns control text and delegated events.
    function place(target, key, caption = '뜻') {
      if (target && target.nextElementSibling?.dataset.rnTerm !== key) {
        const button = makeButton(key, caption);
        target.after(button);
        const short = {range: '이 자리에서 들고 있을 수 있는 패들의 범위예요.', locking: '이 결정에서 상대가 각 행동을 얼마나 자주 할지 정해요.'};
        if (short[key]) {
          const note = document.createElement('span');
          note.className = 'rn-term-inline';
          note.textContent = short[key];
          button.after(note);
        }
      }
    }
    for (const [selector, key, text] of [
      ['#pfl-source-hint', 'range', '레인지 뜻'],
      ['#seg-players', 'players', '인원 뜻'],
      ['#panel-ranges > h2', 'range', '레인지 뜻'],
      ['#range-combo-count', 'combo'],
      ['#panel-money > h2', 'stack', '유효 스택 뜻'],
      ['#panel-sizes > h2', 'sizing', '베팅 크기 뜻'],
      ['#exploit-now', 'gap'],
      ['#seg-player', 'position', 'OOP·IP 뜻'],
      ['#seg-mode', 'ev', 'EV 뜻'],
      ['#matrix-legend', 'reach', '도달 비중 뜻'],
      ['#panel-eqchart .eqchart-wrap', 'equity', '에퀴티 뜻'],
      ['#panel-hands .hands-tabs', 'blocker', '블로커 뜻'],
      ['.rep-library-heading', 'reports', '리포트 뜻']
    ]) place(document.querySelector(selector), key, text);

    // These controls are built or replaced by the application, including when browsing another node.
    function watch(container, selector, key, caption) {
      if (!container) return;
      const attach = () => container.querySelectorAll(selector).forEach(target => place(target, key, caption));
      attach();
      new MutationObserver(records => {
        if (records.some(record => Array.from(record.addedNodes).some(el =>
          el.nodeType === 1 && !el.classList.contains('rn-term-trigger')))) attach();
      }).observe(container, {childList: true, subtree: true});
    }
    watch(document.getElementById('action-list'), '.lock-toggle', 'locking', '뜻');
    watch(document.getElementById('action-list'), '.act-sumbar', 'frequency', '전략 빈도 뜻');
    watch(document.getElementById('panel-money'), '.postflop-icm-on > .info-dot', 'icm', '뜻');
    watch(document.getElementById('pfl-solve-setup'), '.pfl-icm-on > .info-dot', 'icm', '뜻');
  }

  function ready() {
    const guide = document.getElementById('rn-engine-guide');
    if (guide) return start(guide);
    const observer = new MutationObserver(() => {
      const addedGuide = document.getElementById('rn-engine-guide');
      if (addedGuide) { observer.disconnect(); start(addedGuide); }
    });
    observer.observe(document.body, {childList: true});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready, {once: true});
  else ready();
})();
