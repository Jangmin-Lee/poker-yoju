/* SPDX-License-Identifier: Apache-2.0
 * River Notes adapted and translated GTOpen's player model, policy and evidence labels. */
(() => {
  'use strict';
  const names = {
    Nit: '극도로 타이트한 유형', 'Tight-passive': '타이트·수동형',
    TAG: '타이트·공격형(TAG)', 'Loose-passive fish': '루즈·수동형', LAG: '루즈·공격형(LAG)',
    Whale: '매우 넓게 참여하는 수동형', Maniac: '매우 넓게 참여하는 공격형',
    Pool: '전체 참가자', 'Moderate-mixed': '중간 참여율·혼합형', 'Loose-mixed': '높은 참여율·혼합형',
    'Very loose-passive': '매우 높은 참여율·수동형', 'Very loose-mixed': '매우 높은 참여율·혼합형',
    Sticky: '쉽게 폴드하지 않는 유형', station: '콜 위주', folder: '폴드 위주'
  };
  function modelName(name) {
    return name.replace(/^Data · /, '실측 · ').replace(/^CP (NL\d+)/, 'CoinPoker $1')
      .replace(/NL10 regular/g, 'NL10 일반 테이블')
      .split(' · ').map(part => names[part] || part).join(' · ');
  }
  const actions = {raise:'레이즈', jam:'올인', 'all-in':'올인', call:'콜', check:'체크', fold:'폴드'};
  function actionMix(text) {
    return text.replace(/\b(raise|jam|all-in|call|check|fold)\b/gi, name => actions[name.toLowerCase()]);
  }
  function situation(text) {
    return text.replace(/UNOPENED|VS LIMPS|VS RAISE|SQUEEZE|VS 3-BET\+/gi,
      key => ({UNOPENED:'첫 진입', 'VS LIMPS':'림프 대응', 'VS RAISE':'레이즈 대응', SQUEEZE:'스퀴즈', 'VS 3-BET+':'3벳 이상 대응'})[key.toUpperCase()])
      .replace(/last blind/g, '마지막 블라인드').replace(/first in/g, '첫 자발적 진입')
      .replace(/one raise/g, '앞선 레이즈 1회').replace(/raise \+ callers/g, '앞선 레이즈와 콜')
      .replace(/(\d\+?) limpers?/g, '림퍼 $1명').replace(/check free/g, '무료 체크').replace(/call \/ complete/g, '콜 또는 블라인드 완성')
      .replace(/no voluntary entry/g, '첫 자발적 진입 전').replace(/after limp \/ call/g, '림프·콜 후').replace(/after raising/g, '레이즈 후').replace(/4-bet\+/g, '4벳 이상').replace(/3-bet/g, '3벳')
      .replace(/after entering/g, '자발적 진입 후').replace(/after entry/g, '자발적 진입 후').replace(/\bcold\b/g, '첫 자발적 진입 전');
  }
  const descriptions = {
    'Nit': '전체 핸드의 14% 미만에 참여하고 거의 림프하지 않으며, 참여할 때는 대부분 레이즈해요.',
    'Tight-passive': '전체 핸드의 14~24%에 참여하고 레이즈보다 림프·콜을 더 많이 해요.',
    'TAG': '전체 핸드의 14~24%에 참여하며, 참여 핸드 중 60% 이상을 레이즈하고 전체의 약 2%를 오픈 림프해요.',
    'Loose-passive fish': '전체 핸드의 24~48%에 참여하며 주로 림프하거나 콜해요.',
    'LAG': '전체 핸드의 24~48%에 참여하고 그중 60% 이상을 레이즈해요.',
    'Whale': '전체 핸드의 절반 이상에 참여하며 주로 림프하거나 콜해요.',
    'Maniac': '전체 핸드의 절반 이상에 참여하고 참여 핸드 대부분을 레이즈해요.'
  };

  const labels = {
    'CP Pool (anon avg)':'CoinPoker 익명 참가자 평균', 'CP Reg (raise-first)':'CoinPoker 레이즈 위주 단골',
    'CP Sticky Limper':'CoinPoker 콜을 잘 포기하지 않는 림퍼', 'CP Aggro 3-Bettor':'CoinPoker 공격적 3벳 유형',
    'HandHQ · 25–50NL · measured (2009)':'HandHQ · 25–50NL · 실측(2009)',
    'Ignition · NL10 regular · measured openings':'Ignition · NL10 일반 테이블 · 실측 오픈',
    'saved profiles':'저장한 프로필', 'Frozen (as solved)':'계산된 전략으로 고정',
    'Who sits here. Solver: plays the solved strategy. Frozen: stays on what it played at the last solve. Or choose a player type or a saved player to make this seat play like that person.':
      '이 좌석에 적용할 전략을 골라요. 솔버는 새로 계산한 전략을 따르고, 고정은 직전 계산의 전략을 유지해요. 플레이어 유형이나 저장한 프로필도 선택할 수 있어요.',
    'What this seat’s ranges come to: VPIP / PFR / 3-bet, in percent.':'현재 좌석의 레인지에서 계산한 자발적 참여율 / 프리플롭 레이즈율 / 3벳률(%)이에요.',
    'The numbers this player was built from: VPIP / PFR / 3-bet, in percent.':'모델 생성에 사용한 자발적 참여율 / 프리플롭 레이즈율 / 3벳률(%)이에요.',
    'solve the unlocked game first — profiles distort that equilibrium':'먼저 프로필을 적용하지 않은 게임의 균형 전략을 계산하세요. 프로필을 적용하면 상대 전략이 달라져요.',
    'applied with this solve':'이번 계산에 적용함', 'applied':'적용됨', 'table applied':'테이블 설정 적용됨',
    'table applied — the next solve converges fresh':'테이블 설정을 적용했어요. 다음 계산은 새 조건에서 시작해요.',
    'hero off — the table plays as solved':'내 좌석 지정을 해제했어요. 모든 좌석이 계산된 전략을 따라요.',
    'Shown for reference only. This player’s bets without the initiative are estimated for each street and pot type instead.':'기존 설정의 참고값이에요. 이 모델의 주도권 없는 베팅은 스트리트와 팟 유형별로 추정해요.',
    'Bets without the initiative are estimated for each street and pot type. Where there is little data they stay close to the solver’s play.':'주도권 없는 베팅은 스트리트와 팟 유형별로 추정해요. 표본이 적으면 솔버 전략에 가까운 값을 써요.',
    'Click Generate from stats to replace painted ranges for the selected position.':'선택한 포지션에서 직접 칠한 레인지를 교체하려면 ‘통계로 생성’을 누르세요.',
    'Build and solve a Preflop game first to generate this model’s positional ranges.':'모델의 포지션별 레인지를 생성하려면 먼저 프리플롭 게임을 만들고 계산하세요.',
    'No voluntary entry yet':'자발적 진입 전', 'Previously limped / called':'앞서 림프 또는 콜', 'Previously raised':'앞서 레이즈함',
    'Facing a re-raise cold':'첫 자발적 진입 전에 리레이즈를 받음', 'After already entering':'이미 진입한 뒤',
    'After already limping, calling or raising. Each number is how often they do it once they get here, not a share of all hands dealt.':'앞서 림프·콜·레이즈한 뒤의 상황이에요. 비율의 기준은 이 지점에 도달한 핸드예요.',
    'No money in yet: for example, an open and a 3-bet before the big blind acts.':'아직 자발적으로 칩을 넣기 전이에요. 빅블라인드가 행동하기 전에 오픈과 3벳이 나온 상황이 해당해요.',
    'Calculating contextual frequencies…':'상황별 행동 빈도를 계산하고 있어요…', 're-raise responses vary with the situation':'리레이즈 대응은 상황에 따라 달라요.',
    'Reading evidence for this situation…':'이 상황의 산출 근거를 읽고 있어요…', 'Evidence unavailable':'산출 근거 확인 불가', 'The source could not be checked.':'자료 출처를 확인하지 못했어요.',
    'Hands':'핸드', 'Sizing':'베팅 크기', 'Checking source':'근거 확인 중', 'Ranges not generated':'레인지 생성 전',
    'Generate from stats to create this model.':'통계값을 바탕으로 레인지를 생성하세요.', 'Reading evidence for this range.':'이 레인지의 산출 근거를 읽고 있어요.',
    'Checking is free here, so no hand folds.':'추가 비용 없이 체크할 수 있어 모든 패가 계속 진행해요.',
    'Checks whatever the raises leave. Click CHECK for a brush that only checks.':'레이즈하고 남은 빈도는 체크예요. 체크를 누르면 체크 100%로 칠해요.',
    'The colours of the grid.':'색상별로 표시한 행동이에요.', 'No pre-paint copy in this session.':'이번 세션에는 칠하기 전으로 돌릴 사본이 없어요.',
    'Each hand keeps how often it raises, goes all-in and calls (a call is a limp in UNOPENED and VS LIMPS).':'각 패의 레이즈·올인·콜 빈도를 유지해요. 첫 진입과 림프 대응에서는 콜이 림프예요.',
    'Checking is free here, so the folding share checks.':'체크 비용이 없어 폴드 비중을 체크로 옮겨요.', 'Undo takes it back.':'실행 취소로 되돌릴 수 있어요.',
    'What this grid adds up to, as a share of all hands dealt.':'전체 시작 핸드 중 이 격자의 각 행동이 차지하는 비율이에요.',
    'TRUST THE READ':'상대 성향 신뢰도', 'Trust the read, percent':'상대 성향 신뢰도(%)', 'How the trust level works':'성향 신뢰도 계산 방법',
    'Close trust the read':'성향 신뢰도 창 닫기', 'Close (Esc). The level stays on the chip.':'Esc로 닫아요. 선택한 신뢰도는 위 표시에서 확인할 수 있어요.',
    '100% max exploit · 0% GTO':'100%는 상대 모델에 최대로 대응 · 0%는 균형 전략',
    'How far to trust your reads on the other players. At 100% you exploit them fully. Lower it to play safer in case a read is wrong; you win a little less when the read is right.':'상대 성향 모델에 둘 신뢰도예요. 100%에서는 가정한 상대에 최대한 대응해요. 수치를 낮추면 추정이 틀릴 때의 위험과 맞을 때의 기대 수익이 함께 줄어요.',
    'SWEEP':'신뢰도별 비교', 'Solve 100%, 90%, 80%, 70%, 50%, 25% and 0% and chart EV against the read versus the worst case.':'신뢰도를 100·90·80·70·50·25·0%로 바꿔 풀고, 상대가 모델대로 할 때와 최선으로 역대응할 때의 EV를 비교해요.',
    'RE-SOLVE to see what this level buys and costs':'재계산하면 이 신뢰도에서 얻을 수익과 감수할 손실을 확인할 수 있어요.',
    'the hero plays the max exploit':'내 좌석이 모델 상대의 허점을 최대한 이용해요.',
    'EV vs the reads':'상대 모델에 대한 EV', 'EV vs the read':'상대 모델에 대한 EV', 'EV vs read':'모델 상대 EV',
    'vs the mix':'혼합 모델 상대 EV', 'if they adapt':'상대가 적응할 때 EV', 'worst case':'최악의 경우',
    'villain BR EV':'상대 최선응답 EV', 'villain best response':'상대의 최선응답', 'worst case (villain best responds)':'최악의 경우(상대가 최선으로 대응)',
    'chips · x = trust in the read':'세로축은 칩, 가로축은 성향 신뢰도예요.', 'Trust sweep: hero EV against the read and worst case by trust level':'신뢰도별로 본 내 좌석의 모델 상대 EV와 최악의 경우 EV',
    'trust':'신뢰도', 'click to use this level':'눌러서 이 신뢰도 적용', 'Evidence':'산출 근거',
    'measured':'실측', 'extrapolated':'관측 범위 밖 추정', 'fallback':'대체값', 'contextual':'상황별 추정',
    'from stats':'통계 기반', 'saved policy':'저장한 행동 전략', 'adaptive':'상황에 맞춰 학습', 'manual lock':'수동 고정',
    'frozen solver':'계산된 전략 고정', 'unavailable':'확인 불가', 'pending':'확인 중', 'Raise sizing':'레이즈 크기',
    'Source not recorded':'출처 기록 없음', 'This says where the play comes from, not how sure it is.':'이 표시는 전략을 산출한 출처를 알려 줘요. 정확도나 신뢰 확률은 별도의 지표예요.',
    'Min/max rule':'최소·최대 크기 규칙','Stored sizes':'저장된 크기','Jam assumption':'올인 가정','Extrapolated sizes':'관측 범위 밖 크기 추정',
    'Pooled sizes':'합산 표본의 크기','History-backed sizes':'핸드 기록 기반 크기','Pooled fallback':'합산 표본 대체값',
    'Stored policy':'저장된 행동 전략','Sizing assumption':'크기 가정','Contextual estimate':'상황별 추정','Frozen strategy':'고정한 전략',
    'Adaptive solver':'상황 적응형 솔버','Contextual fallback':'상황별 추정의 대체값','Cold-response fallback':'첫 진입 전 리레이즈 대응 대체값',
    'No ordinary raise':'일반 레이즈 없음','Strategy unavailable':'전략을 확인할 수 없음','Point lock':'이 노드의 전략 고정'
  };
  labels['measured = real decisions · extrapolated = beyond the sample · fallback = a default fills in · contextual = this situation’s model · from stats = generated from HUD numbers · saved policy = a stored range set · solver = solved equilibrium · adaptive = responds to the solve · manual lock = hand-edited · frozen solver = pinned strategy · unavailable, pending = transient states.'] =
    '실측은 실제 행동 기록, 외삽은 표본 범위 밖 추정, 대체값은 자료가 없을 때 쓰는 기본값이에요. 상황별 추정은 해당 조건의 모델값, 통계 기반은 HUD 수치에서 생성한 값, 저장 전략은 보관 중인 레인지예요. 솔버는 균형 전략을 계산하고 적응형은 현재 계산에 맞춰 대응해요. 수동 고정은 직접 편집한 값, 계산 전략 고정은 기존 솔버 해를 고정한 값이에요. 확인 불가·확인 중은 현재 조회 상태예요.';

  // Match complete, known source templates. Their sample sizes, dates and observed rates vary by profile.
  function handHqNote(text) {
    const [type] = text.split(':');
    const details = text.slice(text.indexOf('Measured from '));
    const modifier = text.includes('; FOLDER:') ? ' 플롭 베팅에 65% 넘게 폴드하는 하위 집단이에요.'
      : text.includes('; STATION:') ? ' 플롭 베팅에 폴드하는 빈도가 45% 미만인 하위 집단이에요.' : '';
    return descriptions[type] + modifier + ' ' + details
      .replace(/Measured from ([\d,]+) real players \/ ([\d,]+) hands of 25–50NL online cash, all table sizes \(HandHQ July 2009 via the U of Toronto PHH dataset\)\./,
        '토론토 대학교 PHH 자료의 HandHQ 2009년 7월 25~50NL 온라인 캐시 표본이에요. 모든 테이블 규모를 합산한 $1명의 $2핸드를 집계했어요.')
      .replace(/First-in: raises ([-.\d]+)% \/ limps ([-.\d]+)%; vs limpers: iso-raises ([-.\d]+)% \/ limps behind ([-.\d]+)%; folds to a raise ([-.\d]+)% cold \/ ([-.\d]+%|n\/a) after limping; folds to a 3-bet as the raiser ([-.\d]+)%; c-bets the flop ([-.\d]+)% and folds to a flop bet ([-.\d]+)%\./,
        '첫 진입은 레이즈 $1%, 림프 $2%예요. 림퍼가 앞에 있으면 고립 레이즈 $3%, 뒤따라 림프 $4%예요. 레이즈에 폴드하는 비율은 첫 자발적 진입 전 $5%, 림프 후 $6예요. 처음 레이즈한 사람이 3벳에 폴드하는 비율은 $7%, 플롭 연속 베팅은 $8%, 플롭 베팅에 폴드하는 비율은 $9%예요.').replace('림프 후 n/a예요.', '림프 후에는 자료가 없어요.');
  }
  function coinPokerNote(text) {
    const [name, data] = text.split('. HHDealer ');
    const sparse = data.includes('Sparse fields borrow pool estimates.');
    return modelName(name) + '. HHDealer ' + data.replace('Sparse fields borrow pool estimates. ', '')
      .replace(/([^;]+); 7-max ante tables, 5–7 players dealt\./, '$1 기간의 7인 앤티 테이블에서 5~7명이 패를 받은 기록이에요.')
      .replace(/([\d,]+) player names \/ ([\d,]+) player-hands\./, '플레이어 이름 $1개, 플레이어별 핸드 합계 $2건이에요.')
      .replace(/VPIP\/PFR\/3-bet ([\d./]+)%; fold to flop bet ([\d.]+)%\./, '자발적 참여율/프리플롭 레이즈율/3벳률은 각각 $1%, 플롭 베팅에 폴드한 비율은 $2%예요.')
      .replace('Opportunity-weighted, smoothed toward the stake pool. 2025 sample; entry frequencies fitted by position and player count, stacks pooled. Outside 5–7 players is extrapolation. Hand-range ordering and size-menu mapping remain model assumptions. Full sample counts and validation: docs/coinpoker_models.md.',
        '행동 기회 수로 가중하고 같은 금액대 참가자 전체 평균을 반영해 보정했어요. 2025년 표본에서 포지션과 인원별로 진입 빈도를 맞추고 스택 크기는 합산했어요. 5~7명 밖의 인원은 외삽이에요. 핸드의 순서와 허용된 베팅 크기 배정에는 모델 가정이 들어가요. ' + (sparse ? '표본이 부족한 항목은 전체 참가자 추정치를 활용해요. ' : '') + '전체 표본 수와 검증은 docs/coinpoker_models.md에서 확인할 수 있어요.');
  }
  labels['Ignition NL10 regular · anonymous opponent pool, excluding your hands. 2025-08-20–2025-12-02; 34,466 validated hands, 555 sessions. Known-card preflop policies, including folds, learned separately by situation and position/player count. Sparse cells smoothed; source 3–6 players, no ante, stacks pooled. See docs/ignition_models.md for per-situation validation and limitations. Vs limps includes separately validated legal-action and limper-count contexts. The refinement reuses the historical evaluation period; new-period validation is still needed. Early opening positions beyond six-handed coverage are position-adjusted estimates, not direct observations. Response smoothing: same and similar hands replace population-wide action priors where validation supports the change; see per-bucket notes.'] =
    'Ignition NL10 일반 테이블에서 내 패를 제외한 익명 상대 표본이에요. 2025-08-20~2025-12-02의 검증된 34,466핸드, 555세션을 사용했어요. 공개된 패에서 폴드를 포함한 프리플롭 행동을 상황·포지션·인원별로 학습했어요. 3~6인 무앤티 스택을 합산했으며 표본이 적은 조합은 보정했어요. 림퍼 수와 가능한 행동별 대응도 따로 검증했어요. 개선판이 같은 검증 기간을 재사용했으므로 다른 기간의 검증이 필요해요. 6인보다 이른 포지션의 오픈은 포지션 보정 추정치예요. 검증으로 뒷받침된 곳에서는 전체 평균 대신 같거나 비슷한 패의 행동을 사용해요. 상황별 근거와 한계는 docs/ignition_models.md에서 확인할 수 있어요.';

  Object.assign(labels, {
    'Use 1 to 100, or blank for fixed responses':'1~100을 입력하세요. 빈칸은 고정된 대응을 사용해요.',
    'Give the model a name before saving':'저장할 모델의 이름을 입력하세요.',
    'Hand ranges inferred from aggregate stats and reference ordering.':'집계 통계와 기준 핸드 순서에서 레인지를 추정했어요.',
    'Stored probabilities; their hand-history origin is not verified.':'저장한 확률이에요. 핸드 기록에서 얻은 값인지는 검증되지 않았어요.',
    'Generation stats are retained, but this range may have been edited or copied.':'생성 당시 통계를 보관하고 있어요. 이후 레인지를 직접 편집하거나 복사했을 수도 있어요.',
    'These probabilities are not a sample count or a confidence estimate.':'수치는 행동할 확률을 뜻해요. 표본 수와 신뢰도는 별도로 확인하세요.',
    'Saved dataset metadata is invalid; no measured provenance claim is made.':'저장한 데이터셋의 설명 정보가 올바르지 않아 실측 출처를 확인할 수 없어요.',
    'Stored non-jam size weights; their historical origin is not verified.':'저장된 일반 레이즈 크기별 가중치예요. 핸드 기록 출처는 확인되지 않았어요.',
    'Values are multiples of the actual faced raise-to amount, excluding antes; they are not multiples of the incremental call or pot.':'표시값은 상대가 올린 총액에서 앤티를 제외한 금액의 배수예요. 콜할 추가 금액이나 팟의 배수와는 기준이 달라요.',
    "Values are absolute raise-to amounts in big blinds, including the player's existing investment and excluding antes.":'이미 투자한 칩을 포함하고 앤티를 제외한 레이즈 총액을 bb로 표시해요.',
    'Ordinary size weights map to the nearest legal non-jam option in log space; ties go smaller. Sizes are independent of the hand, conditional on an ordinary raise. Weights are not sample counts.':'일반 레이즈는 로그 척도에서 가장 가까운 허용 크기에 배정해요. 거리가 같으면 작은 쪽을 택해요. 일반 레이즈를 택한 뒤에는 패에 관계없이 같은 크기 가중치를 써요. 가중치는 상대적 비중이에요.',
    'Jams use the separate action probability. If no ordinary raise is legal, the existing fallback routing applies.':'올인은 별도의 액션 확률로 처리해요. 일반 레이즈가 불가능하면 설정된 대체 행동으로 배분해요.',
    'The selected rule converts ordinary raising probability to jams; this is not measured jam sizing.':'선택한 규칙이 일반 레이즈 확률을 올인으로 바꿔요. 이렇게 얻은 올인 비율은 규칙에 따른 값이에요.',
    'Size weights match supplied histories but are transferred outside the source format; transfer is unvalidated.':'실측 크기 가중치를 원자료와 다른 게임 형식에 적용했어요. 이 적용의 타당성은 아직 검증되지 않았어요.',
    'No separate size-band distribution; uses the pooled supplied size distribution.':'해당 크기 구간의 개별 분포가 없어 원자료 전체의 크기 분포를 사용해요.',
    'Size weights and units match the supplied historical size distribution before legal-menu projection.':'허용된 액션 크기에 배정하기 전의 가중치와 단위가 제공된 핸드 기록의 크기 분포와 일치해요.',
    'Matching checks the supplied distribution, not source authenticity or calibration. Sparse situations can borrow pooled size estimates.':'제공된 분포와 값이 일치하는지 확인했어요. 출처의 진위나 예측 정확도는 별도 검증이 필요해요. 사례가 적으면 합산한 크기 추정치를 사용해요.',
    'Ante format differs from the source; transfer is unvalidated.':'앤티 형식이 원자료와 달라 이 형식에서의 정확도는 검증되지 않았어요.',
    'Blind ratio differs from the source; transfer is unvalidated.':'블라인드 비율이 원자료와 달라 이 비율에서의 정확도는 검증되지 않았어요.',
    'Live UTG straddle: histories are unstraddled; hand policies and sizes are transferred estimates.':'UTG 라이브 스트래들이 있어요. 원자료는 스트래들 없는 핸드라 전략과 크기는 그 자료를 옮겨 쓴 추정치예요.',
    'History-backed probabilities transferred outside the source format; transfer is unvalidated.':'기록 기반 확률을 원자료와 다른 형식에 적용했어요. 이 형식에서의 정확도는 검증되지 않았어요.',
    'No separate size-band policy supplied; using the pooled history-backed response.':'크기 구간별 전략이 없어 전체 핸드 기록에서 얻은 대응을 적용해요.',
    'Selected probabilities match the supplied smoothed hand-history policy before legal-action routing.':'합법적인 행동에 배분하기 전의 값이 핸드 기록을 보정해 만든 전략과 일치해요.',
    'Sparse hands and contexts may borrow pooled estimates. A history-backed range does not mean every hand has direct observations.':'표본이 적은 핸드나 상황은 합산 추정치를 쓸 수 있어요. 기록 기반 레인지에도 직접 관측하지 않은 핸드가 포함될 수 있어요.',
    'This verifies stored probability matching, not dataset authenticity or calibration. Raise sizes are routed separately through the configured menu.':'저장한 확률이 서로 일치하는지 확인했어요. 데이터 출처와 확률 예측력은 별도 검증 대상이에요. 레이즈 크기는 설정한 후보에 따로 배정해요.',
    'Displayed actions may combine probability mass when checking is free or the menu omits a raise. Legal-action routing is not additional hand-history evidence.':'무료 체크가 가능하거나 레이즈 후보가 없으면 여러 행동의 확률을 합산할 수 있어요. 합산은 계산 규칙이므로 추가 관측 기록으로 세지 않아요.',
    'Raising probabilities match a conversion to jams by the selected sizing rule.':'레이즈 확률은 선택한 크기 규칙에 따라 올인으로 변환된 값과 일치해요.',
    'This jam frequency is an assumption, not a measured jam probability.':'이 올인 빈도는 모델이 가정한 값이에요.',
    'Current probabilities differ from the supplied dataset policy. Saved source stats do not certify painted or modified ranges.':'현재 확률이 원자료 전략과 달라요. 저장된 출처 통계만으로 직접 칠하거나 수정한 레인지의 정확성을 확인할 수 없어요.',
    'No matching hand-history policy is supplied for this situation; aggregate stats alone do not identify hand probabilities.':'이 상황과 맞는 핸드 기록 전략이 없어요. 집계 통계만으로 각 핸드의 행동 확률을 알아낼 수 없어요.',
    'Model prediction conditioned on entry, raise depth and call price.':'앞선 진입 방식, 레이즈 횟수, 콜 비용을 반영한 모델 예측이에요.',
    'No stored size distribution; contextual action probabilities use the largest legal non-jam raise.':'저장한 크기 분포가 없어 상황별 레이즈는 올인을 제외한 허용 크기 중 가장 큰 값을 사용해요.',
    'The contextual predictor estimates fold/call/raise probabilities; it does not predict individual raise sizes.':'상황별 모델은 폴드·콜·레이즈 확률을 추정해요. 각 레이즈 크기는 별도로 정해요.',
    'This is an estimated response, not direct observations of this exact hand and history. Rare contexts can remain poorly calibrated. Ordinary raise sizing is described separately; jams follow the model action probabilities.':'이 핸드와 행동 경로에 대한 추정이에요. 드문 상황은 오차가 클 수 있어요. 일반 레이즈 크기는 별도 설명을 따르고 올인은 모델의 행동 확률을 사용해요.',
    'No observations for this table/position/entry/depth; prediction borrows other contexts.':'이 테이블·포지션·진입·레이즈 횟수 조합의 관측값이 없어 다른 상황에서 추정해요.',
    'Stored solved strategy; this seat is not learning at this node.':'이 좌석은 이 노드에서 이미 계산해 저장한 전략을 유지해요.',
    'The solver learns this response because the faced amount reaches the adaptive threshold.':'상대 금액이 적응 임계값에 도달해 솔버가 대응을 학습해요.',
    'Strategy from the configured solver model; no fixed player policy applies here.':'여기에는 고정된 상대 전략이 없어 설정된 솔버 모델로 계산한 전략을 써요.',
    'Contextual inference is inactive; the stored non-contextual policy applies.':'상황별 추정을 꺼 두어 저장된 기본 전략을 써요.',
    'When everyone folds, the last live blind wins without an opening decision.':'모두 폴드하면 마지막 라이브 블라인드가 팟을 받으므로 첫 진입을 선택할 차례가 없어요.',
    'Game uses adaptive solver; preview shows the underlying model estimate.':'게임에서는 적응형 솔버를 사용해요. 미리보기는 기반 모델의 추정치예요.',
    'The preview is not a solved strategy. At this faced amount the game learns the response instead of forcing the preview probabilities.':'미리보기는 모델 추정치예요. 이 금액에 대한 실제 게임의 대응은 솔버가 따로 학습해요.',
    'Select a concrete entry, raise depth and price to inspect the prediction. Adaptive or point locks can override it in a game.':'진입 방식·레이즈 횟수·콜 가격을 고르면 예측을 볼 수 있어요. 실제 게임에서는 적응 설정이나 노드별 고정이 우선할 수 있어요.',
    'Cold re-raise response is derived from the stored vs-raise and re-raise policies; no separate measured cold policy is supplied.':'첫 자발적 진입 전의 리레이즈 대응에 대해 따로 실측한 전략이 없어 저장된 레이즈·리레이즈 대응에서 추정해요.',
    'Cold re-raise response is derived from stored policies; no separate measured cold policy is supplied.':'첫 자발적 진입 전 리레이즈에 대한 별도 실측 전략이 없어 저장한 전략으로 추정해요.',
    'This editor grid is the pooled vs-raise policy. Actual game nodes select the applicable size band or after-entry defense first.':'이 격자는 레이즈 대응을 합산한 전략이에요. 실제 노드에서는 크기 구간과 앞서 진입했는지에 맞는 수비를 우선 적용해요.',
    'At the configured adaptive threshold the game uses a solver response instead of forcing this range.':'적응 임계값에 도달하면 게임이 솔버로 대응을 계산해요.',
    'This node has no legal non-jam raise; ordinary raise mass follows the existing jam/passive/fold fallback.':'이 노드에서는 올인을 제외한 레이즈가 불가능해요. 일반 레이즈 확률을 올인·수동 행동·폴드 대체 규칙에 따라 배분해요.',
    'A node-specific lock overrides the player model here; it may be painted or frozen from a solve.':'이 노드에서는 직접 칠했거나 계산 후 고정한 개별 전략이 플레이어 모델보다 우선해요.',
    'Invalid evidence seat or bucket':'근거를 확인할 좌석이나 상황 구간을 확인해 주세요.',
    'Re-raise context requires the Vs 3-bet+ bucket':'리레이즈 상황은 ‘3벳 이상 대응’ 구간에서 고르세요.',
    'Invalid limp evidence context':'림프 상황의 근거 조건을 확인해 주세요.'
  });

  globalThis.RiverKorean.add(labels, [
    [/^(Nit|Tight-passive|TAG|Loose-passive fish|LAG|Whale|Maniac): .*? Measured from [\d,]+ real players .*? First-in: .*?flop bet [\d.]+%\.$/, handHqNote],
    [/^CoinPoker NL\d+ · .+?\. HHDealer .+docs\/coinpoker_models\.md\.$/, coinPokerNote],
    [/^(?:Data · |CP NL\d+ · |Ignition NL10 regular · ).+$/, modelName],
    [/^CoinPoker · (NL\d+) · measured$/, 'CoinPoker · $1 · 실측'],
    [/^(About|Edit|Remove|Restore) ((?:Data · |CP NL\d+ · |Ignition NL10 regular · ).+)$/, (_, verb, object) => modelName(object) + ' ' + ({About:'설명', Edit:'편집', Remove:'숨기기', Restore:'복원'})[verb]],
    [/^Model "(.+)" saved$/, '모델 “$1”을 저장했어요.'],
    [/^"(.+)" tendencies copied to (\d+) seats?$/, '“$1” 성향을 $2개 좌석에 복사했어요.'],
    [/^No measured ordinary-size distribution; uses the (smallest|largest|minimum|maximum) legal non-jam raise\.$/, (_, size) => '실측 크기 분포가 없어 올인을 제외한 허용 레이즈 중 가장 ' + (/smallest|minimum/.test(size) ? '작은' : '큰') + ' 크기를 사용해요.'],
    [/^Library model — (.+)$/, '라이브러리 모델 — $1'],
    [/^saved · (.+)$/, '저장한 프로필 · $1'],
    [/^Use (.+) measured (preflop ranges|opening ranges|entry contexts)$/, (_, site, kind) => site + ' 실측 ' + ({'preflop ranges':'프리플롭 레인지','opening ranges':'오픈 레인지','entry contexts':'진입 상황'})[kind] + ' 사용'],
    [/^(\d+) unapplied changes? · APPLY$/, '미적용 변경 $1개 · 적용'],
    [/^hero (.+) — others frozen(?: as solved)?$/, '내 좌석 $1 · 다른 좌석은 계산된 전략으로 고정'],
    [/^hero (.+) applies with the next SOLVE — (.+)$/, '다음 계산에서 내 좌석 $1을 적용해요 — $2'],
    [/^first-in ([\d.]+)% \(raises ([\d.]+)%\)$/, '첫 진입 $1%(레이즈 $2%)'],
    [/^3-bets ([\d.]+)%$/, '3벳 $1%'],
    [/^folds to a raise ([\d.]+)% cold(?: \/ ([\d.]+)% after limping)?$/, (_, cold, limped) => '레이즈에 폴드 · 첫 진입 전 ' + cold + '%' + (limped ? ', 림프 후 ' + limped + '%' : '')],
    [/^folds to a 3-bet ([\d.]+)% of its opens$/, '오픈한 뒤 3벳에 폴드 $1%'],
    [/^([\d.]+)bb starting stack\. Each number is how often they do it once they get here, not a share of all hands dealt\. This view cannot be edited\.$/, '시작 스택 $1bb. 이 지점에 도달했을 때의 행동 빈도예요. 이 보기는 읽기 전용이에요.'],
    [/^Call price ([\d.]+)%$/, '콜에 필요한 에퀴티 $1%'],
    [/^Pooled source coverage: ([\d,]+) decisions(?: · ([\d,]+) sessions)?(?: · (\d+) of 169 hand classes)?\. Prices, stacks and earlier entry details are pooled\.$/,
      (_, decisions, sessions, classes) => '합산 표본은 결정 ' + decisions + '회' + (sessions ? ', 세션 ' + sessions + '개' : '') + (classes ? ', 시작 패 169종 중 ' + classes + '종' : '') + '이에요. 콜 가격과 스택, 앞선 진입 상황을 합산했어요.'],
    [/^(Hands|Evidence|Sizing|measured|extrapolated|fallback|contextual|from stats|saved policy|solver|adaptive|manual lock|frozen solver|unavailable|pending) ·$/i, (_, key) => (globalThis.RiverKorean.translate(key)) + ' ·'],
    [/^· (vs the mix|if they adapt|worst case|villain best response)$/i, (_, key) => '· ' + globalThis.RiverKorean.translate(key)],
    [/^Source: (.+)$/, '출처 · $1'], [/^Sizing source: (.+)$/, '레이즈 크기 출처 · $1'],
    [/^Table size extrapolated: (\d+) players; source (\d+)–(\d+)\. Extra positions are estimates, not direct observations\.$/, '테이블 인원 $1명은 관측 범위 밖이에요. 자료는 $2~$3인이며 추가 포지션은 추정값이에요.'],
    [/^Actual response band: faced total ([\d.]+) bb; upper band threshold ([\d.]+) bb\.$/, '적용한 대응 구간 · 상대의 총액 $1bb, 상위 구간 경계 $2bb예요.'],
    [/^(?:trust the read: |trust )(\d+)%( — RE-SOLVE to adapt)?$/i, (_, level, resolve) => '상대 성향 신뢰도 ' + level + '%' + (resolve ? ' · 재계산하면 반영해요.' : '')],
    [/^sweeping (\d+)\/(\d+)…?$/i, '신뢰도별 계산 $1/$2'],
    [/^At p% (.+) plays the profile p% of the time and otherwise adapts to (.+)\. Manual node locks stay facts at every level\.$/,
      '신뢰도 p%이면 $1가 p% 확률로 프로필대로 행동하고 나머지는 $2에 맞춰 조정해요. 직접 고정한 노드에는 모든 신뢰도에서 같은 제약을 적용해요.'],
    [/^applies to (.+)$/, '적용 좌석 · $1'], [/^bb\/hand at (\d+)%$/, '신뢰도 $1%에서 핸드당 bb'],
    [/^chips at (\d+)%(?:, pot ([\d.]+))?$/, (_, t, pot) => '신뢰도 ' + t + '%에서 칩 단위' + (pot ? ', 팟 ' + pot + '칩' : '')],
    [/^([A-Z0-9/+]+) EV vs the read$/, '$1의 모델 상대 EV'],
    [/^trust (\d+)%: EV vs the read ([−\d.-]+), (worst case|villain best response) ([−\d.-]+) chips · (\d+) iterations, ([\d.]+) s · click to use this level$/,
      (_, t, ev, kind, worst, n, secs) => '신뢰도 ' + t + '%, 모델 상대 EV ' + ev + '칩, ' + (kind === 'worst case' ? '최악의 경우 ' : '상대 최선응답 ') + worst + '칩 · ' + n + '회 반복, ' + secs + '초 · 눌러서 적용'],
    [/^Painting (.+)$/, (_, handle) => '칠하는 상황 · ' + situation(handle)],
    [/^Replaces this chart with the one you copied: (.+?)\. Each hand keeps how often it raises, goes all-in and calls \(a call is a limp in UNOPENED and VS LIMPS\)\. (Checking is free here, so the folding share checks\. )?Undo takes it back\.$/,
      (_, from, free) => '이 차트를 ' + situation(from) + '에서 복사한 차트로 교체해요. 각 패의 레이즈·올인·콜 빈도를 유지해요. 첫 진입과 림프 대응에서는 콜이 림프예요. ' + (free ? '체크가 가능해 폴드 비중도 체크해요. ' : '') + '실행 취소로 되돌릴 수 있어요.'],
    [/^Brush: ((?:raise|jam|all-in|call|check|fold) [\d.% ·a-z-]+)$/i, (_, mix) => '브러시 설정 · ' + actionMix(mix)],
    [/^Paint with ((?:raise|jam|all-in|call|check|fold) [\d.% ·a-z-]+)$/i, (_, mix) => actionMix(mix) + '로 칠하기'],
    [/^((?:raise|jam|all-in|call|check|fold) [\d.% ·a-z-]+)\. Click to paint with this mix again\.$/i, (_, mix) => actionMix(mix) + '. 누르면 이 조합의 행동 비율로 다시 칠해요.'],
    [/^([2-9TJQKA]{2}[so]?): (raise [\d.]+% · jam [\d.]+% · (?:check|call) [\d.]+%(?: · fold [\d.]+%)?)$/i, (_, hand, mix) => hand + ' · ' + actionMix(mix)],
    [/^((?:raise|jam|all-in|call|check|fold) [\d.]+%(?: · (?:raise|jam|all-in|call|check|fold) [\d.]+%)*)$/i, actionMix],
    [/^A click or drag paints: (.+?)\. Right-click a hand to copy its mix into the brush\. The mouse wheel over a hand shifts it 10% at a time: up for more ([a-z-]+), down for less, traded with (.+)\.$/,
      (_, mix, main, other) => '클릭하거나 끌면 ' + actionMix(mix) + ' 비율로 칠해요. 패를 우클릭하면 그 패의 행동 비율을 브러시로 복사해요. 패 위에서 휠을 올리거나 내리면 ' + (actions[main] || main) + ' 비중을 10%p씩 늘리거나 줄이고, ' + (actions[other] || '그 패가 가장 많이 쓰는 다른 행동') + ' 비중을 함께 조정해요.']
  ]);
})();
