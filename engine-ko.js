/* The Lab identifies its step controls on startup using their original captions. */
import '/js/app.js';
(() => {
  'use strict';

  const workflows = [
    { name: '프리플롭 레인지', tab: 'preflop', target: '#pfl-source', help: '인원·스택·블라인드와 오픈 크기를 설정하고 계산하세요. 액션을 따라 플롭에 2~3명이 남으면 해당 레인지와 팟을 포스트플롭으로 보낼 수 있어요.' },
    { name: '플롭·턴·리버 풀기', tab: 'setup', target: '#panel-ranges', help: '양쪽이 들고 올 수 있는 패의 범위(레인지)와 보드, 팟, 유효 스택, 스트리트별 베팅 크기를 입력하세요. 전략 계산을 누르면 트리를 만들고 지정한 오차 또는 반복 한도까지 계산해요.' },
    { name: '3인 팟', tab: 'setup', target: '#seg-players', help: '인원에서 3을 선택하세요. 행동 순서대로 세 레인지와 각 스택을 넣고 공통 베팅 크기를 정해요. 결과의 EV와 갭은 좌석별로 읽으며, 3인 기능은 베타예요.' },
    { name: '토너먼트 ICM', tab: 'setup', target: '.postflop-icm-on', help: '‘토너먼트 상금(ICM)’을 켜고 남은 상금과 핸드 밖 플레이어의 스택을 입력하세요. ICM에서는 레이크가 0이어야 해요. 프리플롭부터 분석하려면 프리플롭 탭의 같은 설정을 사용하세요.' },
    { name: '액션별 EV', tab: 'browse', target: '#seg-mode', help: '트리를 만든 뒤 화면 위 행동 기록에서 결정과 보드 카드를 선택하세요. 칩으로 계산한 EV는 해당 행동에서 기대하는 평균 가치이고 EQ는 추가 베팅 없이 쇼다운까지 갔을 때의 지분이에요. 핸드를 선택해 콤보별 액션을 비교하세요.' },
    { name: '노드락 · 상대 전략 고정', tab: 'browse', target: '.lock-toggle', help: '상대가 특정 상황에서 얼마나 자주 폴드하거나 콜하는지 정하는 기능이에요. 두 명이 남은 팟에서 상대 차례를 선택해 빈도를 고정한 뒤, ‘최선응답’으로 내 전략이 어떻게 달라지는지 보세요.' },
    { name: '플레이어 모델', tab: 'preflop', target: '#pfl-model', help: '프리플롭 게임을 만든 뒤 내 좌석과 각 상대의 성향을 정하고 모델을 적용하세요. 관찰을 얼마나 신뢰할지 조절할 수 있어요. 플롭으로 보낸 뒤 결과 탐색에서도 이 모델로 플레이할 수 있어요.' },
    { name: '플롭 리포트·사이징 비교', tab: 'reports', target: '.rep-create > summary', help: '먼저 헤즈업 포스트플롭 설정을 준비하세요. 새 리포트에서 플롭 집합을 선택해 실행하고, 한 베팅 크기의 EV를 비교하려면 베팅 크기 비교를 켜세요. 저장한 리포트에서 결과를 다시 열 수 있어요.' },
    { name: '저장·이어 풀기', tab: 'setup', target: '#save-name', help: '저장한 계산에서 이름을 입력해 저장하거나 목록에서 불러오세요. 불러오면 서버에 열려 있던 포스트플롭 세션이 교체돼요. 프리플롭 게임은 프리플롭 탭의 저장한 게임에서 관리해요.' }
  ];

  function explainInstalledCharts() {
    const data = document.getElementById('rn-chart-meta');
    const game = document.getElementById('pfl-canon-game');
    const depth = document.getElementById('pfl-canon-depth');
    if (!data || !game || !depth) return;
    const pack = JSON.parse(data.textContent);
    const details = document.createElement('details');
    details.className = 'rn-chart-info';
    const summary = document.createElement('summary');
    summary.textContent = '이 차트의 계산 조건';
    const model = document.createElement('p');
    const result = document.createElement('p');
    details.append(summary, model, result);
    document.getElementById('pfl-canon-note').after(details);
    function update() {
      details.hidden = game.value !== pack.tag;
      if (details.hidden) return;
      const run = pack.metadata.solutions.find(entry => entry.depth === Number(depth.value));
      if (!run) return;
      model.textContent = '버튼(BTN), 스몰블라인드(SB), 빅블라인드(BB)가 참여하는 3인 캐시게임이에요. 블라인드는 0.5/1bb, 앤티와 레이크는 0이에요. 리버 노트가 GTOpen에서 오픈 2.5bb와 3벳 7.5bb, 올인을 허용하고 오픈 림프를 제외해 계산했어요. 두 명이 플롭에 남으면 학습 모델로 이후 가치를 추정하고, 세 명이 남으면 같은 덱에서 패를 뽑아 쇼다운 지분을 추정해요.';
      result.textContent = `각자 ${run.depth}bb일 때 결정 지점 ${run.chart_count}개를 ${run.iteration}회 반복해 계산했어요. 각 좌석이 혼자 전략을 바꿔 더 얻을 수 있는 값의 합은 핸드당 ${run.gap_total_bb_per_hand.toFixed(4)}bb였어요. 169가지 시작 패의 행동 빈도는 64단계로 반올림해 저장해요.`;
    }
    game.addEventListener('change', update);
    depth.addEventListener('change', update);
    const axes = new MutationObserver(update);
    for (const select of [game, depth]) axes.observe(select, {childList: true});
    update();
  }

  function start() {
    if (document.querySelector('#rn-engine-guide')) return;
    const guide = document.createElement('section');
    guide.id = 'rn-engine-guide';
    guide.lang = 'ko';
    guide.setAttribute('aria-label', '고급 솔버 한국어 안내');
    guide.innerHTML = `<div class="rn-engine-head"><h1>고급 GTO 솔버</h1>
      <nav aria-label="River Notes"><a href="/river-notes/example.html">예제 핸드 복기</a><a href="/river-notes/solver.html">한국어 솔버</a><a href="/river-notes/guide.html">사용 안내</a><a href="/">영문 원본</a></nav></div>
      <div class="rn-engine-workflows" role="group" aria-label="분석할 작업"></div>
      <div class="rn-engine-foot"><p class="rn-engine-hint" aria-live="polite" aria-atomic="true"></p>
      <button type="button" class="rn-engine-locate">설정 위치 보기</button>
      </div>`;
    document.body.prepend(guide);
    RiverKorean.start();
    explainInstalledCharts();
    // These persistent read-only grid cells share the original hover tooltip.
    for (const cell of document.querySelectorAll('#pfl-grid .cell')) cell.setAttribute('data-tip-click', '');
    const hint = guide.querySelector('.rn-engine-hint');
    const group = guide.querySelector('.rn-engine-workflows');
    const options = [];
    let current;
    const locate = guide.querySelector('.rn-engine-locate');
    locate.addEventListener('click', () => {
      if (!current) return;
      const target = document.querySelector(current.target);
      if (!target || !target.getClientRects().length) {
        hint.textContent = `${current.help} 현재 단계에서는 이 설정이 열려 있지 않아요.`;
        return;
      }
      target.scrollIntoView({block: 'center'});
      if (!target.matches('button, input, select, summary, [tabindex]')) target.tabIndex = -1;
      target.focus({preventScroll: true});
    });
    function describe(workflow) {
      current = workflow;
      hint.textContent = workflow.help;
      for (const [button, item] of options) button.setAttribute('aria-pressed', String(workflow === item));
    }
    for (const workflow of workflows) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = workflow.name;
      button.addEventListener('click', () => {
        const tab = document.querySelector(`#tabs [data-tab="${workflow.tab}"]`);
        if (!tab) {
          hint.textContent = '이 버전에서는 해당 탭을 찾을 수 없어요. 상단 탭에서 설정을 확인하세요.';
          return;
        }
        describe(workflow);
        tab.click();
      });
      options.push([button, workflow]);
      group.append(button);
    }
    function syncTab() {
      const activeTab = document.querySelector('#tabs .active')?.dataset.tab;
      if (activeTab === current?.tab && current) return;
      const first = workflows.find(item => item.tab === activeTab);
      if (first) describe(first);
      else hint.textContent = '먼저 분석할 작업을 선택하세요.';
    }
    if (location.hash === '#browse') document.querySelector('#tabs [data-tab="browse"]')?.click();
    syncTab();
    const tabs = document.querySelector('#tabs');
    if (tabs) new MutationObserver(syncTab).observe(tabs, {attributeFilter: ['class'], subtree: true});
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, {once: true});
  else start();
})();
