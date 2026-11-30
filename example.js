(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const hand = globalThis.RiverExampleHand;
  const math = globalThis.ExampleEV;
  if (!hand || !math) {
    $('loadError').textContent = '예제 자료를 열 수 없어요. 예제 페이지와 함께 제공된 자바스크립트 파일을 같은 폴더에 두고 다시 열어 주세요.';
    $('loadError').hidden = false;
    return;
  }

  const {chart, showdown, result, pot, bet} = hand;
  const preflopSteps = [
    {title: '내 패로 먼저 금액을 올려요', position: '버튼', action: '레이즈', defaultHand: hand.heroClass,
      lead: '공개 카드가 나오기 전을 프리플롭이라고 해요. 세 명이 40bb씩 들고 시작해요. 내 차례에 2.5bb까지 올리는 선택을 차트에서 확인해 보세요.',
      button: '2.5bb로 올리고 다음 자리 보기'},
    {title: '스몰블라인드가 패를 버려요', position: '스몰블라인드', action: '폴드', defaultHand: '72o',
      lead: '내가 2.5bb로 올렸어요. 미리 0.5bb를 낸 스몰블라인드는 여기서 패를 버려요. 이 사람의 실제 패는 비공개예요.',
      button: '폴드 후 빅블라인드 보기'},
    {title: '빅블라인드가 금액을 맞춰요', position: '빅블라인드', action: '콜', defaultHand: '87s',
      lead: '미리 1bb를 낸 빅블라인드가 1.5bb를 더 내서 내 금액에 맞춰요. 이 콜을 선택할 수 있는 패들과 각 패의 빈도가 플롭 계산에 이어져요.',
      button: '콜 후 플롭 카드 열기'}
  ];
  const baseline = 50;
  let step = 0;
  let selectedIndex = 0;
  let callPercent = baseline;
  let heroAction = 'bet';
  let response = 'call';
  const chartButtons = [];
  const pct = (fraction, digits = 1) => (fraction * 100).toLocaleString('ko-KR', {maximumFractionDigits: digits}) + '%';
  const chips = amount => Number(amount.toFixed(2)).toLocaleString('ko-KR') + 'bb';
  const evChips = amount => amount.toFixed(2) + 'bb';
  const signed = amount => Math.abs(amount) < .005 ? '0.00bb' : (amount > 0 ? '+' : '−') + evChips(Math.abs(amount));
  const cardsKorean = {A: '에이스', K: '킹', Q: '퀸', J: '잭', T: '10'};
  const suits = {h: '하트', d: '다이아몬드', c: '클로버', s: '스페이드'};
  const rankName = rank => cardsKorean[rank] || rank;
  const cardName = card => suits[card[1]] + ' ' + rankName(card[0]);

  function cardImage(card) {
    const img = document.createElement('img');
    img.src = 'assets/cards/' + card + '.png';
    img.alt = cardName(card);
    img.width = 75;
    img.height = 113;
    return img;
  }

  function showCards(id, cards) {
    $(id).replaceChildren(...cards.map(cardImage));
  }

  function chartAction(code) {
    if (code === 'F') return '폴드';
    if (code === 'C') return '콜';
    if (code === 'RAI') return '올인';
    if (code.startsWith('R')) return code.slice(1) + 'bb 레이즈';
    if (code === 'X') return '체크';
    return code;
  }

  function handDescription(code) {
    if (code[0] === code[1]) return rankName(code[0]) + ' 한 쌍';
    return rankName(code[0]) + '·' + rankName(code[1]) + (code[2] === 's' ? ' 같은 무늬' : ' 다른 무늬');
  }

  function showChartSelection(index) {
    const old = chartButtons[selectedIndex];
    old.tabIndex = -1;
    old.setAttribute('aria-pressed', 'false');
    selectedIndex = index;
    const button = chartButtons[index];
    button.tabIndex = 0;
    button.setAttribute('aria-pressed', 'true');
    $('handPicker').selectedIndex = index;
    const code = chart.hands[index];
    const tag = step === 0 && code === hand.heroClass ? '내 패' : '선택한 칸';
    $('selectedHand').textContent = tag + ' ' + code + ' · ' + handDescription(code);
    $('selectedActions').textContent = chart.stages[step].actions
      .map(action => chartAction(action.code) + ' ' + pct(action.byHand[index]))
      .join(' · ');
  }

  function buildChart() {
    const cells = document.createDocumentFragment();
    const options = document.createDocumentFragment();
    for (const [index, code] of chart.hands.entries()) {
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.textContent = code;
      cell.tabIndex = -1;
      cell.addEventListener('click', () => showChartSelection(index));
      cells.append(cell);
      chartButtons.push(cell);
      options.append(new Option(code, code));
    }
    $('rangeChart').append(cells);
    $('handPicker').append(options);
    $('handPicker').addEventListener('change', () => showChartSelection($('handPicker').selectedIndex));
    const offsets = {ArrowLeft: -1, ArrowRight: 1, ArrowUp: -13, ArrowDown: 13};
    $('rangeChart').addEventListener('keydown', event => {
      if (!(event.key in offsets)) return;
      event.preventDefault();
      const index = Math.max(0, Math.min(168, selectedIndex + offsets[event.key]));
      showChartSelection(index);
      chartButtons[index].focus();
    });
  }

  function drawPreflop() {
    const info = preflopSteps[step];
    const stage = chart.stages[step];
    const action = stage.actions.find(item => item.code === stage.selected);
    $('stepTitle').textContent = info.title;
    $('stepLead').textContent = info.lead;
    $('chartTitle').textContent = info.position + '의 ' + info.action + ' 차트';
    $('chartKey').textContent = info.action + ' 0%';
    $('chartExplanation').textContent = '진한 초록색일수록 이 결정을 자주 선택해요. 이 자리에 도달하는 모든 패를 합치면 ' + info.action + ' 빈도는 ' + pct(action.frequency) + '예요. 50%인 칸은 같은 패로 두 번 중 한 번꼴로 그 행동을 한다는 뜻이에요.';
    $('nextPreflop').textContent = info.button + ' →';
    for (const [index, cell] of chartButtons.entries()) {
      const frequency = action.byHand[index];
      const low = [238, 241, 233];
      const high = [48, 116, 80];
      const rgb = low.map((start, i) => Math.round(start + frequency * (high[i] - start)));
      cell.style.backgroundColor = 'rgb(' + rgb.join(',') + ')';
      cell.style.color = frequency > .89 ? '#fff' : '#000';
      cell.setAttribute('aria-label', chart.hands[index] + ', ' + handDescription(chart.hands[index]) + ', ' + info.action + ' ' + pct(frequency));
    }
    showChartSelection(chart.hands.indexOf(info.defaultHand));
  }

  function calculate() {
    return math.calculate({pot, bet, equity: showdown.equity, callRate: callPercent / 100, baselineCallRate: baseline / 100});
  }

  function updateEv() {
    const ev = calculate();
    $('callOutput').value = callPercent + '%';
    $('callExplanation').textContent = '같은 상황이 100번이면 평균 ' + callPercent + '번 콜하고 ' + (100 - callPercent) + '번 폴드해요. 어떤 패를 들었든 같은 비율을 적용해요.';
    $('betEv').textContent = evChips(ev.betEV);
    $('checkEv').textContent = evChips(ev.checkEV);
    $('vsBaseline').textContent = signed(ev.changeFromBaseline);
    $('vsCheck').textContent = signed(ev.advantage);
    const direction = ev.advantage >= 0 ? '베팅' : '체크';
    const other = ev.advantage >= 0 ? '체크' : '베팅';
    $('baselineLabel').textContent = '콜 빈도 50%일 때의 베팅(' + evChips(ev.baselineBetEV) + ')과 비교';
    $('evInterpretation').textContent = '콜 빈도 ' + callPercent + '%에서는 ' + direction + '하면 ' + other + '할 때보다 한 판에 평균 ' + evChips(Math.abs(ev.advantage)) + ' 더 남아요.';
    $('whyBetChanges').textContent = '상대가 폴드하면 ' + evChips(ev.foldValue) + '를 얻지만 콜을 받으면 평균 ' + evChips(ev.calledValue) + '를 얻어요. 그래서 이 패는 콜을 자주 받을수록 베팅 기댓값이 줄어요.';
    const equalAt = ev.indifferenceCallRate;
    $('equityNote').textContent = '끝까지 패를 열면 내 평균 팟 지분은 ' + pct(showdown.equity, 2) + '예요. 상대의 콜 빈도를 바꿔도 이 예제의 내 지분은 그대로예요.' +
      (equalAt !== null ? ' 상대가 약 ' + pct(equalAt) + '의 빈도로 콜할 때 체크와 베팅의 기댓값이 같아져요.' : '');
    $('branchMath').textContent = '상대가 폴드하면 기존 팟 ' + chips(pot) + '를 얻어요. 콜하면 최종 팟 ' + chips(pot + 2 * bet) + ' × 내 지분 ' + pct(showdown.equity, 2) + ' − 지금 낸 ' + chips(bet) + ' = 평균 ' + evChips(ev.calledValue) + '예요. 베팅 EV는 ' + chips(pot) + ' × 폴드 빈도 ' + (100 - callPercent) + '% + ' + evChips(ev.calledValue) + ' × 콜 빈도 ' + callPercent + '%예요. 체크 EV는 기존 팟 ' + chips(pot) + ' × 내 지분이에요.';
    $('equityMath').textContent = '내 패·플롭과 겹치지 않는 상대 패 ' + showdown.combos + '개에 프리플롭 콜 가중치를 적용했어요. 각 조합에서 남은 턴·리버 ' + showdown.runoutsPerCombo + '가지를 모두 비교해요. 승리하면 팟 전부를, 무승부면 절반을 받아요. 이기기 ' + pct(showdown.win, 2) + ', 비기기 ' + pct(showdown.tie, 2) + ', 지기 ' + pct(showdown.loss, 2) + '예요.';
  }

  function drawFlop() {
    $('stepTitle').textContent = '상대가 자주 콜하면 베팅이 유리할까요?';
    $('stepLead').textContent = '공개 카드 세 장이 깔렸어요. 빅블라인드가 칩을 더 내지 않고 차례를 넘겼어요(체크). 나도 체크하거나 팟의 절반을 베팅할 수 있어요. 어느 쪽이든 턴과 리버에는 둘 다 체크한다고 가정해요.';
    $('callRate').value = callPercent;
    updateEv();
  }

  function buildStreet(label, card, copy) {
    const row = document.createElement('p');
    const strong = document.createElement('strong');
    strong.textContent = label;
    row.append(strong);
    if (card) {
      const img = cardImage(card);
      img.className = 'street-card';
      row.append(img);
    }
    row.append(copy);
    return row;
  }

  function endedByFold() {
    return heroAction === 'bet' && response === 'fold';
  }

  function finalPot() {
    return heroAction === 'bet' && !endedByFold() ? pot + 2 * bet : pot;
  }

  function drawEnding() {
    const isBet = heroAction === 'bet';
    const folded = endedByFold();
    const ev = calculate();
    const rows = [];
    $('stepTitle').textContent = folded ? '상대가 폴드해 팟을 가져왔어요' : '리버까지 열고 두 패를 비교해요';
    $('stepLead').textContent = isBet
      ? '내가 ' + chips(bet) + '를 베팅했어요. 설정한 콜 빈도는 ' + callPercent + '%예요. 아래에서 가능한 반응의 결말을 볼 수 있어요.'
      : '나도 체크를 선택했어요. 두 사람 모두 칩을 더 넣지 않고 턴과 리버를 열어요.';
    $('responseBranches').hidden = !isBet;
    $('showCall').disabled = callPercent === 0;
    $('showFold').disabled = callPercent === 100;
    $('showCall').textContent = '상대가 콜한 경우 (' + callPercent + '%)';
    $('showFold').textContent = '상대가 폴드한 경우 (' + (100 - callPercent) + '%)';
    $('showCall').setAttribute('aria-pressed', String(!folded));
    $('showFold').setAttribute('aria-pressed', String(folded));
    $('showdownLine').hidden = folded;
    let profit = pot;
    if (folded) {
      rows.push(buildStreet('플롭', null, '상대가 패를 버리면서 판이 끝나요. 내가 막 베팅한 ' + chips(bet) + '는 돌아와요.'));
    } else {
      showCards('villainCards', result.villainCards);
      $('villainDescription').textContent = result.villainCards.map(cardName).join(' · ');
      rows.push(buildStreet('플롭', null, isBet ? '상대가 ' + chips(bet) + '를 콜해요.' : '두 사람 모두 체크해요.'));
      rows.push(buildStreet('턴', result.turn, '네 번째 공개 카드. 두 사람 모두 체크해요.'));
      rows.push(buildStreet('리버', result.river, '마지막 공개 카드. 두 사람 모두 체크해요.'));
      const outcome = {hero: '내가 이겼어요.', villain: '상대가 이겼어요.', tie: '비겨서 팟을 나눠요.'};
      rows.push(buildStreet('쇼다운', null, '내 ' + result.heroHand + ', 상대의 ' + result.villainHand + '. ' + outcome[result.winner]));
      const share = {hero: 1, villain: 0, tie: .5}[result.winner];
      profit = finalPot() * share - (isBet ? bet : 0);
    }
    $('streetRecap').replaceChildren(...rows);
    $('actualProfit').textContent = signed(profit);
    $('endTakeaway').textContent = '이 결말에서 얻은 순이익은 ' + chips(profit) + '예요. 같은 조건을 여러 번 반복하면 다른 패와 결말도 나오고, ' + (isBet ? '베팅' : '체크') + '의 평균 순이익은 ' + evChips(isBet ? ev.betEV : ev.checkEV) + '예요.';
  }

  function updateNotes() {
    let currentPot = [1.5, 4, 4, pot, pot][step];
    const log = ['스몰블라인드 0.5bb, 빅블라인드 1bb'];
    if (step >= 1) log.push('내가 버튼에서 2.5bb로 레이즈');
    if (step >= 2) log.push('스몰블라인드 폴드');
    if (step >= 3) log.push('빅블라인드 콜 · 플롭에서 체크');
    const board = step >= 3 ? hand.flop.slice() : [];
    if (step === 4) {
      log.push(heroAction === 'bet' ? '내가 2.75bb 베팅 · 상대 ' + (endedByFold() ? '폴드' : '콜') : '나도 체크');
      if (!endedByFold()) {
        board.push(result.turn, result.river);
        log.push('턴과 리버 모두 체크 · 쇼다운');
      }
      currentPot = finalPot();
    }
    $('potValue').textContent = chips(currentPot);
    $('boardArea').hidden = board.length === 0;
    showCards('boardCards', board);
    $('actionLog').replaceChildren(...log.map(line => {
      const li = document.createElement('li');
      li.textContent = line;
      return li;
    }));
  }

  function goTo(nextStep, focus = true) {
    step = nextStep;
    const phase = step < 3 ? 0 : step - 2;
    document.querySelectorAll('.lesson-path li').forEach((item, index) => {
      if (phase === index) item.setAttribute('aria-current', 'step');
      else item.removeAttribute('aria-current');
    });
    $('preflop').hidden = step >= 3;
    $('flop').hidden = step !== 3;
    $('ending').hidden = step !== 4;
    $('backStep').hidden = step === 0;
    $('restart').hidden = step === 0;
    if (step < 3) drawPreflop();
    else if (step === 3) drawFlop();
    else drawEnding();
    updateNotes();
    if (focus) {
      $('stepTitle').focus({preventScroll: true});
      const anchor = window.matchMedia('(max-width: 48rem)').matches ? document.querySelector('.hand-felt') : $('stepTitle');
      const top = anchor.getBoundingClientRect().top;
      if (top < 0 || top > window.innerHeight / 2) anchor.scrollIntoView({block: 'start'});
    }
  }

  $('nextPreflop').addEventListener('click', () => goTo(step + 1));
  $('backStep').addEventListener('click', () => goTo(step - 1));
  $('restart').addEventListener('click', () => {
    callPercent = baseline;
    heroAction = 'bet';
    response = 'call';
    goTo(0);
  });
  $('callRate').addEventListener('input', event => {
    callPercent = Number(event.target.value);
    updateEv();
  });
  $('finishBet').addEventListener('click', () => {
    heroAction = 'bet';
    response = callPercent === 0 ? 'fold' : 'call';
    goTo(4);
  });
  $('finishCheck').addEventListener('click', () => {
    heroAction = 'check';
    goTo(4);
  });
  $('returnFlop').addEventListener('click', () => goTo(3));
  for (const [id, selected] of [['showCall', 'call'], ['showFold', 'fold']]) {
    $(id).addEventListener('click', () => {
      response = selected;
      drawEnding();
      updateNotes();
    });
  }
  buildChart();
  showCards('heroCards', hand.heroCards);
  $('pocketCaption').textContent = hand.heroCards.map(cardName).join(' · ');
  $('handRecord').open = window.matchMedia('(min-width: 48.01rem)').matches;
  $('review').hidden = false;
  goTo(0, false);
  $('handSummary').open = false;
})();
