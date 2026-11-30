/* SPDX-License-Identifier: Apache-2.0
 * River Notes adapted and translated GTOpen's game state, feedback and confirmation messages. */
(() => {
  const tr = s => globalThis.RiverKorean.translate(s);
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const date = (day, month, year) => year + '.' + (months.indexOf(month) + 1) + '.' + day + '.';
  const labels = {
    "convergence chart appears here during solving": "계산을 시작하면 여기에 수렴 그래프가 나타나요.",
    "not solved": "전략 계산 전",
    "error": "오류",
    "the tree no longer matches it": "새 설정으로 트리를 다시 만드세요",
    "A solve is RUNNING.": "지금 전략을 계산하고 있어요.",
    "Building a new tree stops and discards it.": "새 트리를 만들면 실행 중인 계산을 중단하고 결과를 지워요.",
    "The current solve has not been saved.": "현재 계산 결과를 아직 저장하지 않았어요.",
    "Building a new tree discards it.": "새 트리를 만들면 현재 결과가 지워져요.",
    "Continue?": "계속할까요?",
    "A solve is RUNNING — loading a save stops and discards it. Continue?": "불러오면 진행 중인 계산이 중단되고 결과가 지워져요. 계속할까요?",
    "The current solve has not been saved — loading discards it. Continue?": "불러오면 저장하지 않은 현재 결과가 지워져요. 계속할까요?",
    "A solve is RUNNING — starting the sweep discards it. Continue?": "비교 계산을 시작하면 진행 중인 계산 결과가 지워져요. 계속할까요?",
    "The current solve has not been saved — starting the sweep discards it. Continue?": "비교 계산을 시작하면 저장하지 않은 현재 결과가 지워져요. 계속할까요?",
    "invalid save name": "저장 이름을 확인하세요.",
    "RAM under 0.01 GB": "메모리 0.01 GB 미만",
    "no tree": "트리가 없어요",
    "unknown error": "원인을 확인할 수 없는 오류",
    "Failed to fetch": "엔진에 연결할 수 없어요.",
    "a report is already running": "이미 리포트를 계산하고 있어요.",
    "flop line ready": "플롭으로 보낼 준비가 됐어요",
    "3-way flop ready": "3인 플롭으로 보낼 준비가 됐어요",
    "request failed": "요청에 실패했어요.",
    "server unreachable": "계산 엔진에 연결할 수 없어요.",
    "no spot built yet": "현재 설정으로 트리를 먼저 만드세요.",
    "no preflop game built": "프리플롭 게임을 먼저 만드세요.",
    "not a solver save file": "솔버에서 저장한 계산 파일을 선택하세요.",
    "profile needs a name": "모델 이름을 입력하세요.",
    "scenario needs a name": "시나리오 이름을 입력하세요.",
    "my scenarios": "내 시나리오",
    "built-in": "기본 제공"
  };
  const patterns = [
    [/^(v[\d.]+) · (\d+) (\w{3}) (\d{4})$/, (_, version,d,m,y) => version+' · '+date(d,m,y)],
    [/^GTOpen ([\d.]+), released (\d+) (\w{3}) (\d{4})(?: \(commit ([\da-f]+)\))?\. Click to see what changed in each version \(opens the change log on GitHub\)\.$/, (_,v,d,m,y,c) => 'GTOpen '+v+' · '+date(d,m,y)+(c?' · 커밋 '+c:'')+' GitHub에서 버전별 변경 기록을 열어요.'],
    [/^Loaded spot: (.+)\. Go to the control that sets it\.$/, (_, state) => '현재 상황은 ‘'+tr(state)+'’예요. 누르면 관련 설정으로 이동해요.'],
    [/^iter ([\d,.]+)$/i,'$1회 반복'], [/^built ([\d,.]+) nodes$/,'결정 트리 생성 완료 ($1개 지점)'],
    [/^fitting (\d+)$/,'빈도 조정 $1건'], [/^fitting (\d+) \(off ([\d.]+) pts\)$/,'빈도 조정 $1건 (차이 $2%p)'],
    [/^pot ([\d.,−-]+)$/i,'팟 $1'], [/^stacks? ([\d. /,-]+)$/i,'남은 스택 $1'], [/^rake ([\d.]+)% cap ([\d.]+)$/,'레이크 $1%, 상한 $2'], [/^rake ([\d.]+)%$/,'레이크 $1%'],
    [/^max (\d+) raises?$/,'최대 레이즈 $1회'], [/^([\d,.]+) decisions$/,'결정 지점 $1개'], [/^hands ([\d,/%]+)$/,'좌석별 조합 수 $1'],
    [/^RAM about ([\d.]+ GB)$/,'메모리 약 $1'], [/^GPU memory up to about ([\d.]+ GB)$/,'GPU 메모리 최대 약 $1'],
    [/^([\d.]+ GB) of GPU memory free$/,'사용 가능한 GPU 메모리 $1'], [/^fits the GPU \(([\d.]+ GB) free\)$/,'GPU로 계산 가능 (남은 메모리 $1)'],
    [/^fits the GPU a part at a time \(([\d.]+ GB) free\)$/,'나눠서 GPU로 계산 가능 (남은 메모리 $1)'],
    [/^too big for the GPU \(([\d.]+ GB) free\): solves on the CPU$/,'GPU의 남은 메모리 $1를 넘어 CPU로 계산해요'],
    [/^may not fit the GPU \(([\d.]+ GB) free\): checked when the solve starts$/,'GPU 메모리가 $1 남았어요. 계산을 시작할 때 사용 가능 여부를 확인해요.'],
    [/^solve (done|stopped) — exploitability ([\d.]+)% pot(.*)$/, (_,state,p,more)=>tr(state)+' · 상대의 개선 가능 폭은 팟의 '+p+'%'+tr(more)],
    [/^It also throws away your (\d+) locked decisions?\.$/,'고정한 결정 $1개도 지워져요.'],
    [/^Building a new tree throws away your (\d+) locked decisions?\. Continue\?$/,'트리를 새로 만들면 고정한 결정 $1개가 지워져요. 계속할까요?'],
    [/^The current solve has (\d+) node locks? — loading a save discards them\. Continue\?$/,'저장한 계산을 열면 현재 전략 고정 $1건이 해제돼요. 계속할까요?'],
    [/^"(.+)" already exists — overwrite it\?$/,'“$1”이 이미 있어요. 덮어쓸까요?'],
    [/^(.+) range is empty$/,'$1의 레인지가 비었어요. 포함할 패를 고르세요.'],
    [/^invalid range (start|end|token): (.+)$/, (_,kind,token)=>'레인지 '+({start:'시작 패',end:'끝 패',token:'표기'})[kind]+'를 확인하세요 ('+token+').'],
    [/^invalid item: (.+)$/,'패 표기를 확인하세요 ($1).'],
    [/^mismatched suitedness in range: (.+)$/,'$1의 양 끝 패에서 같은 무늬(s) 또는 다른 무늬(o) 표기를 일치시키세요.'],
    [/^unsupported range shape: (.+)$/,'지원하지 않는 레인지 형식이에요 ($1).'],
    [/^invalid weight in token (.+)$/,'$1의 레인지 가중치를 숫자로 입력하세요.'],
    [/^range error: (.+)$/i,(_,error)=>'레인지 입력 오류 · '+tr(error)],
    [/^invalid card: (.+)$/,'카드를 확인하세요 ($1).'], [/^invalid card list: (.+)$/,'카드 목록을 확인하세요 ($1).'],
    [/^invalid rank in card: (.+)$/,'카드 숫자나 문자를 확인하세요 ($1).'], [/^invalid suit in card: (.+)$/,'카드 무늬를 확인하세요 ($1).'],
    [/^(?:combo with duplicate card|duplicate card in list): (.+)$/,'같은 카드가 두 번 들어갔어요 ($1).'],
    [/^weight out of range in token (.+)$/,'$1의 가중치를 0과 1 사이로 입력하세요.'],
    [/^ICM: bad stack group "(.+)"$/,'ICM 스택 묶음 “$1”을 확인하세요. 예를 들어 144x25는 25칩씩 가진 144명이에요.'],
    [/^ICM: other players' stacks must be positive numbers \("(.+)"\)$/,'다른 참가자의 스택 “$1”을 0보다 큰 수로 입력하세요.'],
    [/^report spot loaded on (\w+) — building…$/,'리포트 보드 $1의 트리를 만들고 있어요…']
  ];
  globalThis.RiverKorean.add(labels, patterns);
})();
