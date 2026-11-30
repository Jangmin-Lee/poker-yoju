# GTOpen 기능 동등성 및 통합 명세

기준일은 2026-11-30이다. 비교 대상은 GTOpen **1.14.3**, 커밋 `52ea4732f533c0e8aa64e651a5e9d527c95960ff`이다. 아래의 API, 동작과 수치는 이 커밋의 소스 기준이다. ‘구현·인수 조건’과 ‘검증 계획’은 poker-yoju에 제안하는 작업이다. 동일한 엔진을 실행한 CPU·브라우저 검증 결과는 마지막 절에 기록했다. [기준 소스](https://github.com/MatthewPDingle/GTOpen/tree/52ea4732f533c0e8aa64e651a5e9d527c95960ff) · [해당 버전 변경 기록](https://github.com/MatthewPDingle/GTOpen/blob/52ea4732f533c0e8aa64e651a5e9d527c95960ff/CHANGELOG.md)

## 핸드 시뮬레이션과 솔버의 차이

`simulation.js`는 입력된 좌석별 행동 확률로 이후 플레이를 샘플링한다. `lab-worker.js`는 표본 진행률을 알리고, 상금이 있으면 `icm.js`의 상금 기댓값을 사용한다. GTOpen은 지정한 레인지와 베팅 트리에서 양측의 행동 전략을 반복 갱신한다. 동일한 핸드 입력도 전략 가정과 EV 기준점이 다르면 값이 달라진다. UI와 내보내기에 계산 모드, 대상 플레이어, EV 기준점·단위, 레이크·ICM, 수렴도 또는 표본 오차를 함께 보관한다. 기존 오프라인 모드는 계속 독립적으로 쓸 수 있게 한다.

## 기능별 동등성

| 영역 | 기준 구현에서 확인한 동작 | poker-yoju 구현·인수 조건 |
| --- | --- | --- |
| 헤즈업 포스트플랍 | 플랍·턴·리버 시작, 보드/핸드 버킷 없이 모든 유효 콤보와 충돌 제외. 주어진 베팅 트리에서 DCFR, CFR+, PCFR+ 및 최선응답 기반 측정 | 가중 레인지 양쪽, 보드, 팟, 유효 스택으로 트리를 생성한다. 행동 목록과 각 콤보의 빈도·EV·EQ, 노드 도달 가중치, 반복 횟수와 팟 대비 수렴도까지 원본과 대조한다. |
| 베팅 트리와 레이크 | OOP/IP와 스트리트별 베팅·레이즈·동크 크기, 팟 대비 또는 지원되는 배수 표기, 올인 추가·치환 임계값과 레이즈 상한. 레이크 비율과 금액 상한 | 콜해야 하는 금액, 이미 넣은 칩, 최종 베팅액의 기준을 구분한다. 원본 파서가 만든 합법 행동을 사용한다. 최소 레이즈·숏 올인·캡·추가 올인이 같은 액션으로 합쳐지는 경우를 비교한다. |
| 탐색 | 액션/카드 경로, 다음 카드, 액션 히스토리, 양측의 레인지·분포, EV와 equity realization(EQR), 블로커, 최선응답, 보드·핸드 필터 | 전략 배열은 응답의 행동 순서에 맞춰 표시한다. 169칸은 유효 콤보를 집계한 결과다. 불가능한 핸드와 데이터 없는 EV는 결측값으로 유지한다. 도달 빈도 0.1% 미만인 후속 라인은 별도로 표시한다. |
| 3인 포스트플랍 | 베타. 행동 순서대로 3개 레인지와 좌석별 스택, 공통 스트리트별 베팅·레이즈 메뉴, 사이드팟·ICM·3자 equity·좌석별 최선응답을 제공한다. 노드락·최적 사이즈 검색·런아웃 리포트·다중 플랍 Reports는 HU 전용 | HU와 별도 요청·응답 타입을 둔다. `put`, `live`, 세 좌석의 EV/갭과 사이드팟 적격성을 보존한다. 3인 게임 수치에는 다자 균형 수렴 보장이 따르지 않는다. |
| 프리플랍 | 2–9인, 좌석별 스택·사이드팟, 림프·오픈·3/4벳, 상한, 앤티·BB 앤티·스트래들, 상대 모델·점 단위 락. 플랍 도달 시 확률 가중 레인지와 팟/스택을 HU 또는 3인 설정으로 전달한다. Range Lab은 자체 자료를 조회·대조·내보낸다. | 좌석의 화면 위치와 실제 액션 순서를 분리하고 폴드한 참가자의 데드머니·앤티를 유지한다. 내보낸 레인지의 콤보 가중치와 포지션을 확인한다. 솔버 생성 결과와 Range Lab의 자료 조회는 각각 출처를 기록한다. |
| ICM | Malmuth–Harville 순위 상금 지분. 남은 상금, 테이블 밖 스택 및 동일 스택 인원 그룹을 받는다. 포스트플랍은 정확한 최종 스택별 상금 차이를 bb 상당값으로 환산한다. HU에서는 유효 스택을 초과하는 칩도 잔여 상금 지분에 영향을 준다. ICM에서는 레이크가 0이어야 한다. | 상금표의 통화, 절대 기대 상금, 시작 대비 상금 차이, bb 상당값을 구분한다. 동시 탈락의 순위 분배와 동률, 사이드팟을 포함한다. 몬테카를로 순위 샘플과 정확 ICM을 결과에 명시한다. |
| 노드락과 상대 공략 | 현재 전략 동결, 일부 콤보 수정, 레인지 목표 빈도에 비례 배분, 적은 EV 손실부터 배분, 반복 계산으로 최소 exploitable fit 찾기. 수동 락·프로필 락·경로 동결과 되돌리기/다시 실행. 고정 상대 최선응답과 제한된 게임 재계산 지원 | 잠긴 주체·노드·전략·적용 범위를 저장한다. 락 결과와 원래 균형을 각각 조회한다. 락 직후 최선응답과 재계산한 전략이 다른 의미임을 표시한다. 노드 수정이 실패하면 이전 상태를 보존한다. |
| 플레이어 모델 | 유형 프리셋, 핸드 히스토리 기반 Ignition/CoinPoker 모델, VPIP·PFR·3벳·fold-to-3bet 등으로 생성한 모델. 관측치와 추정치에 근거 표시. Trust/RNR로 상대 성향에 대한 신뢰를 바꾸고 여러 신뢰값을 스윕 | 그룹·표본·출처·측정/추정 구분을 함께 제시한다. 0·중간·1의 신뢰 설정에서 고정 상대 대비 이득과 균형으로부터의 비용을 비교한다. 저장된 모델·시나리오와 현재 게임에 적용한 락을 독립적으로 복원한다. |
| 리포트 | HU에서 47·95·184·1,755개 대표 플랍 집합, 조건부 도달과 보드 가중치를 반영한 EV·EQ·EQR·행동 빈도, 스트리트 경로별 조회, 두 리포트 비교, 상대 모델 적용, 단일 베팅 크기 검색 | 선정 방식·플랍 가중치·완료 수·개별 수렴도를 저장한다. 도달할 수 없는 라인과 계산 중단 보드를 집계에서 구분하고, 같은 경로의 단일 플랍 결과로 집계값을 재구성한다. |

근거는 [제품 설명과 제한 사항](https://github.com/MatthewPDingle/GTOpen/blob/52ea4732f533c0e8aa64e651a5e9d527c95960ff/README.md), [사용 설명서](https://github.com/MatthewPDingle/GTOpen/blob/52ea4732f533c0e8aa64e651a5e9d527c95960ff/docs/using_gtopen.md), [계산·저장·ICM 기술 문서](https://github.com/MatthewPDingle/GTOpen/blob/52ea4732f533c0e8aa64e651a5e9d527c95960ff/docs/technical_reference.md), [모델별 근거](https://github.com/MatthewPDingle/GTOpen/blob/52ea4732f533c0e8aa64e651a5e9d527c95960ff/docs/model_evidence.md)에서 확인할 수 있다.

### 정확도 표기의 범위

- **HU 포스트플랍**은 입력한 베팅 크기가 허용되는 게임에서 남은 카드와 콤보를 처리한다. 전략은 유한 반복으로 구하므로 실제 달성한 `exploit_pct`를 함께 표기한다. 레이크·ICM이 있는 일반합 게임에는 무레이크 2인 제로섬 게임과 같은 균형 보장이 적용되지 않는다.
- **프리플랍**은 169개 핸드 클래스와 후속 가치 모델을 사용한다. 칩 EV에서 HU 플랍 리프는 학습된 가치로 평가할 수 있고, 멀티웨이의 잔여 플레이는 쇼다운 기반 근사다. ICM 프리플랍 리프는 잔여 스택을 위험에 거는 빈도를 근사한다. 상금 지분을 정확히 계산해도 리프의 전략 가정은 남는다. 모델 버전·블로커 설정·최근 측정한 반복 번호·좌석별 최선응답 갭(bb)을 기록한다.
- **HU 칩 EV**에서 `players[].hands[].ev`는 포트 몫 기준이고 `evs`는 액션별 값이다. 각 콤보의 `reach × valid`로 가중해 평균한다. 같은 결정점의 액션 차이로 접기 대비 EV를 표시할 수 있다. 폴드가 없는 노드에서 임의의 0을 폴드 EV로 만들지 않는다. `null`과 실제 0을 구분한다. [결과 구조와 가중치](https://github.com/MatthewPDingle/GTOpen/blob/52ea4732f533c0e8aa64e651a5e9d527c95960ff/crates/solver/src/query.rs)

## 로컬 엔진 연결 설계

현재 통합은 `python3 start_solver.py`로 고정 커밋의 Rust 서버와 한국어 화면을 같은 로컬 출처에 올리고, 브라우저가 해당 서버의 JSON API를 호출한다. `file://`로 열린 기존 계산기는 솔버 연결 여부를 독립적으로 표시한다. 정적 페이지에서 다른 출처의 localhost API를 바로 호출한다고 가정하지 않는다. 전체 공개 서비스를 만들 때는 각 사용자·작업에 전용 엔진 프로세스 또는 격리된 세션을 할당한다. 원본 서버는 기본적으로 `127.0.0.1:3737`에서 한 포스트플랍 세션을 유지하며, HU 또는 3인 트리를 새로 구축·로드하면 다른 종류의 세션도 교체된다. 무인증 원본 포트를 인터넷에 직접 노출하지 않는다. [서버 라우터 및 바인딩](https://github.com/MatthewPDingle/GTOpen/blob/52ea4732f533c0e8aa64e651a5e9d527c95960ff/crates/server/src/main.rs)

1. 기준 커밋을 체크아웃하고 저장소 루트에서 CPU 빌드 `cargo build --locked --release -p server` 후 `./target/release/gto-server`를 실행한다. 초기 연결에서 `GET /api/version`의 `version`, `commit`, `server_level`을 확인한다. 이 스냅샷의 서버 레벨은 10이다. 버전명은 디스크의 변경 기록에서 읽으므로 빌드한 SHA도 별도 기록한다.
2. HU는 `POST /api/spot` → `POST /api/solve` → `GET /api/status` → `POST /api/node` 순서로 요청한다. 루트 경로는 `{"path":[]}`이며 하위 액션은 `{"type":"action","index":0}`, 다음 카드는 `{"type":"card","card":"Ah"}` 형식이다. 인덱스는 현재 노드의 액션 목록에서 찾는다. UI의 취소는 `/api/stop` 후 종료 상태 확인까지 처리한다. 중복 실행(409), 유효성 오류(400/422), 메모리 부족, 중단 후 `error`, CPU 전환 사유를 각각 보여 준다.
3. 포스트플랍 HTTP의 `starting_pot`, `effective_stack`, `rake_cap`은 같은 칩 단위로 유지한다. `rake_pct: 5`는 5%다. HU HTTP의 `allin_threshold: 85`와 CLI 내부의 `tree.allin_threshold: 0.85`가 같은 임계값이다. HTTP 기본값 67과 CLI 기본값 0.85가 다르므로 대조 실행에서는 항상 명시한다. 스트리트가 시작될 때 남은 스택에 대한 비율이다. HU HTTP에서 1% 미만을 의도할 때는 `{"percent":0.85}` 형식을 쓴다. [단위와 기본값](https://github.com/MatthewPDingle/GTOpen/blob/52ea4732f533c0e8aa64e651a5e9d527c95960ff/docs/technical_reference.md#postflop-all-in-threshold-units)
4. 자기 세션의 요청을 직렬화하고 폼을 바꾼 뒤 도착한 이전 폴링 응답은 버린다. 이 작업 식별자는 poker-yoju 어댑터가 관리한다. `POST /api/solve`는 추가 반복을 시작할 수 있으므로 타임아웃 재시도 전에 현재 상태를 조회한다. 여러 탭이 한 원본 서버를 쓸 때 임의의 탭이 다른 탭의 계산을 교체하지 않도록 소유 세션을 확인한다.
5. CPU를 재현 가능한 첫 기준으로 쓴다. CUDA 경로는 `gpu` feature와 NVIDIA 환경에서 별도로 검사한다. `SOLVER_GPU=0`으로 CPU를 강제할 수 있다. `SOLVER_MEM_MB`, `SOLVER_GPU_MEM_MB`, 압축·스레드 설정을 기록하고 응답의 `gpu`, `gpu_note`에서 실제 실행 장치를 확인한다. VRAM 부족 때 분할 처리/CPU 폴백은 모드와 트리에 따라 달라진다. macOS Apple Silicon은 CPU 경로를 우선 검증한다. [실행 환경과 엔진 설정](https://github.com/MatthewPDingle/GTOpen/blob/52ea4732f533c0e8aa64e651a5e9d527c95960ff/docs/technical_reference.md#runtime-settings)

### HTTP API 목록

아래 이름은 모두 접두사 `/api/` 뒤에 붙인다. 같은 행에 묶은 경로는 명시된 HTTP 메서드를 공유한다. 이 목록은 기준 커밋의 실제 운영 라우터에서 확인했다. 필드·선택값·기본값은 해당 핸들러의 요청 구조와 `serde` 선언을 기준으로 읽는다. [메인 라우터](https://github.com/MatthewPDingle/GTOpen/blob/52ea4732f533c0e8aa64e651a5e9d527c95960ff/crates/server/src/main.rs#L5468) · [3인 라우터](https://github.com/MatthewPDingle/GTOpen/blob/52ea4732f533c0e8aa64e651a5e9d527c95960ff/crates/server/src/multiway_api.rs#L135)

| 영역 | GET | POST | 기타 |
| --- | --- | --- | --- |
| HU·공통 | `version`, `presets`, `status`, `saves` | `spot`, `spot/positions`, `solve`, `stop`, `node`, `exploit`, `runouts`, `range/parse`, `save`, `load` | |
| HU 락·피팅 | `fits`, `locks`, `locks/list`, `locks/history` | `lock`, `unlock`, `profile_locks`, `trust`, `fit`, `fit/cancel`, `locks/clear`, `locks/undo`, `locks/redo` | `DELETE profile_locks` |
| 리포트 | `reports`, `reports/status` | `reports/run`, `reports/stop`, `reports/get`, `reports/lines`, `reports/delete` | |
| 3인 (`mw/` 추가) | `status`, `saves` | `spot`, `solve`, `stop`, `node`, `exploit`, `save`, `load` | |
| 프리플랍 (`preflop/` 추가) | `status`, `evaluate`, `session`, `capabilities`, `leafnets`, `archetypes`, `saves`, `profiles`, `scenarios`, `rangelab` | `spot`, `estimate`, `solve`, `stop`, `node`, `export`, `export3`, `table`, `generate`, `contextual-preview`, `model-evidence`, `save`, `load`, `hero`, `trust`, `lock`, `unlock`, `profiles/save`, `profiles/get`, `scenarios/save`, `scenarios/delete`, `rangelab/situations`, `rangelab/spot`, `rangelab/match`, `rangelab/node`, `rangelab/export` | |

프리플랍 `POST /api/preflop/spot`의 요청 본문은 `positions`, `posts`, `stack` 등이 최상위에 있는 `PreflopConfig` 객체다. `node` 경로는 액션 인덱스 배열이다. `export`/`export3`는 해당 플랍에 도달한 두 명·세 명의 조건부 레인지와 후속 설정을 돌려준다. 3인의 `spot`은 행동 순서의 `ranges[3]`, `stacks[3]`, 세 좌석에 공통인 `sizes`를 받는다. `mw/solve`는 `engine`에 `auto`, `gpu`, `cpu`를 받을 수 있다. 서로 다른 모드의 요청을 하나의 DTO로 직렬화하면 잘못된 스택이나 레인지가 들어갈 수 있다.

### CLI, 저장과 내보내기

- 엔진 루트에서 `cargo build --locked --release -p solver --bin solve-cli`로 빌드한다. 예를 들어 `./target/release/solve-cli bench_spot.json 300 0.3 --save first.gto`로 저장하고 `./target/release/solve-cli resume first.gto 100 0.2 --save next.gto`로 재개한다. 100은 추가 반복의 상한이다. CLI 입력은 중첩된 `SpotConfig.tree`이고 HTTP는 `SpotRequest`다. 원본 `bench_spot.json`을 그대로 `/api/spot`에 보내면 계약이 맞지 않는다. [입력 예시](https://github.com/MatthewPDingle/GTOpen/blob/52ea4732f533c0e8aa64e651a5e9d527c95960ff/bench_spot.json) · [CLI 구현](https://github.com/MatthewPDingle/GTOpen/blob/52ea4732f533c0e8aa64e651a5e9d527c95960ff/crates/solver/src/bin/solve_cli.rs)
- `batch`는 보드별 `batch_results.json`, `realization`은 관측치 JSONL을 생성한다. `flops`는 정규화한 플랍 집합을 생성한다. `datagen`은 가치 모델 학습 자료용 별도 워크플로다. 일반적인 풀이·앱 실행에 외부 데이터 업로드가 필요하지 않다. [CLI 사용 설명](https://github.com/MatthewPDingle/GTOpen/blob/52ea4732f533c0e8aa64e651a5e9d527c95960ff/docs/technical_reference.md#cli)
- HTTP `save/load`는 서버 `saves/`의 이름 있는 세션을 대상으로 한다. 사용자 파일 업로드·다운로드를 제공하려면 어댑터에서 형식, 용량과 사용자 소유권을 검증하고 별도의 파일 경로를 둔다. 리포트 CSV나 169칸 범위표만으로 중단한 계산을 복원할 수 없다. HU 칩 EV는 `GTOSOLVE2`, HU ICM은 `GTOSOLVE3`, 3인 ICM은 `GTOMW2`를 쓴다. 프리플랍의 파일 버전은 모델·게임 기능에 따라 달라진다.
- 저장 파일·참조 엔진 SHA·시나리오 입력·모델/캐시 식별자·실행 설정·좌석 순서를 함께 보관한다. HU 락 자체와 세션 안의 undo/redo 이력은 수명이 다르다. PCFR+의 예측 배열은 저장되지 않아 재개 시 warm start가 된다. UI의 액션 리본 같은 브라우저 상태는 엔진 파일과 별도로 복원 여부를 확인한다. [저장·재개 규약](https://github.com/MatthewPDingle/GTOpen/blob/52ea4732f533c0e8aa64e651a5e9d527c95960ff/docs/technical_reference.md#cli) · [UI 복원 변경 기록](https://github.com/MatthewPDingle/GTOpen/blob/52ea4732f533c0e8aa64e651a5e9d527c95960ff/CHANGELOG.md)

## 원본 고급 화면과 한국어 화면의 진입점

같은 로컬 서버의 `/river-notes/solver.html`은 한국어 헤즈업 계산기, `/river-notes/advanced.html`은 현재 GTOpen의 한국어 고급 UI, `/`는 영어 원본이다. 고급 화면의 작업 버튼은 원본 탭을 전환한다. ‘설정 위치 보기’는 현재 단계의 입력란으로 안내하고 항목 옆의 ‘뜻’과 상단의 ‘용어 찾기’는 정의와 예시를 연다. 세 화면의 솔버 요청은 같은 엔진에 도착한다. 서버는 기준 체크아웃 루트에서 실행한다. 원본 `web/` 아래 JS·CSS, `/api/*`, `/docs/`, 원본이 마운트한 `/research/` 하위 경로와 `/#line=...` 딥 링크가 그 자리에서 동작해야 한다. 한국어 앱 링크에는 끝 슬래시를 사용해 상대 URL인 카드 이미지·스크립트·워커가 `/river-notes/` 아래에서 로드되게 한다. 프록시를 쓰는 배포에서는 `/api/*`의 JSON 본문·쿼리·HTTP 메서드·상태 코드를 전달하고, 같은 엔진과 데이터 디렉터리를 선택한다. 원본 UI에서 설정한 상대 모델과 락을 보려면 한국어 화면에서 새 트리를 만들기 전에 현재 세션을 읽는다. [원본 라우팅](https://github.com/MatthewPDingle/GTOpen/blob/52ea4732f533c0e8aa64e651a5e9d527c95960ff/crates/server/src/main.rs#L5458)

| 하려는 작업 | 한국어 고급 화면에서의 경로 | 돌아와서 확인할 값 |
| --- | --- | --- |
| 프리플랍부터 복기 | `프리플롭 연구실`에서 시나리오·스택·앤티·레이크 또는 ICM을 입력한 뒤 게임을 만들고 전략을 계산한다. 행동을 따라가서 두세 명이 남은 플랍에서 플롭으로 보낸다. | 포지션과 행동 순서, 두세 개의 조건부 레인지, 팟, 유효/개별 스택, 레이크·ICM |
| 별도 보드·레인지로 풀기 | `포스트플롭 설정·계산`에서 인원 수를 선택하고 보드·레인지·금액·사이즈를 설정한다. 트리를 만들고 계산한 후 `포스트플롭 결과 탐색`에서 액션 또는 다음 카드를 선택한다. | 허용된 액션·카드, 실제 장치, 완료 반복, 수렴도, 콤보별 EV |
| 성향이 정해진 상대와 비교 | HU `포스트플롭 결과 탐색`에서 노드·핸드를 선택해 전략을 고정한다. `최선응답`으로 상대 고정 시 최선응답을 확인한다. 다시 계산을 눌러 락을 유지한 양측 전략을 다시 계산한다. 프리플랍에서 넘긴 모델은 모델로 플레이하고 관찰 신뢰도를 조절한다. | 락의 대상·빈도, 신뢰 수준, 재계산 전후 EV, 실행 취소 후 원래 전략 |
| 여러 보드·사이징 비교 | `포스트플롭 리포트`에서 기준 설정과 플랍 집합을 고르고 실행한다. 비교 기능으로 두 결과를 같은 노드에서 비교하고 최적 베팅 크기 비교에서 후보 크기 간 EV 차이와 오차 이내 동률 범위를 본다. | 가중 보드 수, 노드 도달, 후보별 수렴도, 사이징별 EV 차이 |
| 다른 날 이어서 복기 | 고급 솔버에서 저장하고 같은 데이터 디렉터리로 서버를 재시작한 뒤 불러온다. 연결된 한국어 화면에서 같은 엔진의 상태·설정을 다시 읽는다. | HU는 `saves/`, 3인은 `saves/3way/`, 프리플랍·모델·시나리오·보고서는 각각 `saves/preflop/`, `saves/profiles/`, `saves/scenarios/`, `saves/reports/` 아래의 해당 자료 |

[원본 화면 사용법과 저장 경로](https://github.com/MatthewPDingle/GTOpen/blob/52ea4732f533c0e8aa64e651a5e9d527c95960ff/docs/using_gtopen.md)

## 검증 계획과 기준값

**첫 수직 검증**은 실제 HTTP로 작은 리버 트리를 생성해 계산하고, 화면에서 같은 핸드의 액션 EV를 읽는 것이다. 원본 `clairvoyance_game_converges_to_theory`와 같은 보드와 레인지, 팟 100, 뒤 스택 100, OOP만 팟 크기 베팅 허용, 레이크 0을 쓴다. 다음은 `POST /api/spot`의 JSON 본문이다. 실행 중인 서버의 현재 HU/3인 세션을 교체하므로 검증 전용 프로세스에 보낸다.

```json
{
  "board": "QcJc9c3d2d",
  "range_oop": "AcKc,8h7h",
  "range_ip": "QdQh",
  "starting_pot": 100,
  "effective_stack": 100,
  "rake_pct": 0,
  "rake_cap": 0,
  "allin_threshold": 100,
  "add_allin": false,
  "oop": [
    {"bet":"","raise":"","donk":""},
    {"bet":"","raise":"","donk":""},
    {"bet":"100","raise":"","donk":""}
  ],
  "ip": [
    {"bet":"","raise":"","donk":""},
    {"bet":"","raise":"","donk":""},
    {"bet":"","raise":"","donk":""}
  ]
}
```

`POST /api/solve`에 `{"algorithm":"dcfr","max_iterations":3000,"target_exploit_pct":0,"check_every":100}`을 보낸다. `GET /api/status`에서 실행 종료와 오류 여부를 확인한다. `POST /api/node`로 루트와 팟 베팅 다음 노드를 읽는다. OOP의 넛은 항상 베팅, 에어는 절반 블러프, IP는 절반 콜하는 이론해가 있다. 원본 테스트는 3,000회 반복에서 수렴도 < 0.10% pot, 넛 베팅 빈도 > 0.97, 에어 베팅 빈도 0.50±0.05, 상대 콜 빈도 0.50±0.07, 넛의 팟 몫 EV 150±3, 에어의 EV 0±2를 검사한다. 표본 수가 작은 몬테카를로 EV 계산에는 이 수렴 조건을 적용하지 않는다. [원본 테스트와 이론값](https://github.com/MatthewPDingle/GTOpen/blob/52ea4732f533c0e8aa64e651a5e9d527c95960ff/crates/solver/tests/convergence.rs#L31)

| 추가 검증 사례 | 통과 조건 |
| --- | --- |
| HU 채점·카드 제거·레이크 | 강제 쇼다운/스플릿에서 직접 열거한 equity와 일치. 충돌 카드 제외, 양측 무레이크 루트 팟 몫 합은 초기 팟. 레이크 적용·캡 도달 시 실제 터미널이 차감한 금액을 한 번만 반영한다. |
| 3인 사이드팟·ICM | 세 개의 작은 가중 레인지, 불균등 스택의 리버에서 직접 열거한 종결별 분배와 대조한다. 숏스택의 사이드팟 수령액은 0. 승자독식 상금은 칩 EV와 동등한 전략을 준다. 2등까지 지급하는 게임에는 별도 기준값을 쓴다. |
| 프리플랍·모델·락 | HU/3인 플랍으로 넘기는 액션 경로·레인지·스택·데드머니를 대조한다. 모델 ID·근거·신뢰값이 재계산과 저장/로드 후 유지되는지 확인한다. 항상 콜하는 상대를 고정한 블러프 실험에서 최선응답·현재 전략·제약하 재계산을 따로 확인한다. |
| 집계·장치·재개 | 단일 노드 결과로 `reach × valid` 평균을 재현하고 리포트의 동일 노드와 대조한다. 동일 트리 CPU/f32 → CPU/압축 → 지원 GPU 순으로 결과와 달성한 갭 차이를 기록한다. 중단, PCFR+ warm start, 오래된 파일, 리포트 부분 완료를 별도 사례로 둔다. |
| 브라우저 통합 | `/river-notes/`에서 후속 요청을 확인하고 `/`에서 원본 탭 4개, 카드별 Browse, 프리플랍 내보내기, HU 락/해제, 3인 전환, 저장/로드, 보고서, 문서 링크가 실제로 동작하는지 검증한다. 계산 중 새로 고침·교체와 중복 요청에서 오래된 결과를 새 보드에 표시하지 않는다. |

원본 검사 예시는 [HU 수렴·락·저장](https://github.com/MatthewPDingle/GTOpen/blob/52ea4732f533c0e8aa64e651a5e9d527c95960ff/crates/solver/tests/convergence.rs), [3인 사이드팟과 ICM](https://github.com/MatthewPDingle/GTOpen/blob/52ea4732f533c0e8aa64e651a5e9d527c95960ff/crates/solver/src/multiway/tests.rs), [프리플랍 사이징·레이크](https://github.com/MatthewPDingle/GTOpen/blob/52ea4732f533c0e8aa64e651a5e9d527c95960ff/crates/solver/tests/preflop_rake_sizing.rs), [리포트와 노드 조회 비교](https://github.com/MatthewPDingle/GTOpen/blob/52ea4732f533c0e8aa64e651a5e9d527c95960ff/crates/solver/tests/report_lines.rs)에서 참조한다.

**업데이트 시 재검증**은 이전 SHA와 후보 SHA를 별도 디렉터리·포트에서 실행한다. 먼저 라우터 두 곳, 요청/응답 구조, CLI 입력과 저장 포맷, 캐시·모델, UI 경로를 diff한다. 위 사례에 동일한 입력을 넣고 액션 라벨·순서, 도달 가능한 카드, 레인지 가중치, 상태 전이, 장치, 팟 단위 EV와 완료 갭을 비교한다. 균형의 혼합 빈도가 다른 경우 양쪽의 실제 달성 갭과 액션별 EV 차이를 함께 조사한다. 재현 자료에는 SHA, 입력, 사용한 모드·장치·정밀도, 결과, 비교 기준, 날짜를 남긴다. 재계산할 때는 기준 결과를 덮어쓰지 않고 변경 근거와 새 기준을 함께 검토한다.

## 2026-11-30 실행 확인

아래는 기준 커밋의 실제 CPU 바이너리로 확인한 사례다. 저장을 포함한 API 검사는 전용 로컬 포트와 임시 데이터 폴더를 사용했다. 이 수치는 해당 핸드·트리·반복 횟수의 값이며, 모든 트리의 오차 한도를 뜻하지 않는다.

| 검사 | 입력과 측정 결과 |
| --- | --- |
| HU 이론해 | 위 JSON을 넣어 DCFR 3,000회. `exploit_pct` 0.015075% pot, 넛 베팅 100%와 EV 150.03436칩, 에어 베팅 50.02594%와 EV −0.03437칩, IP 콜 50.03436%. 이론값에 대한 원본 허용 범위를 모두 충족했다. |
| 락·최선응답·저장 | 같은 리버의 팟 베팅을 상대로 IP를 항상 콜하게 고정했다. Undo와 Redo가 락을 제거·복원했다. Save 뒤 락을 해제하고 Load하자 해당 노드의 락과 3,000회가 복원됐다. 고정 상대에 대한 OOP 최선응답의 추가 이득은 25.01297칩이었다. |
| 3인 ICM | 보드 `2s3h4d9cTs`, 행동 순서대로 `AA,KK` / `QQ,JJ` / `99,88`, 시작 팟 6, 잔여 스택 5·10·20, 외부 스택 12, 상금 50·30·20. 100회 후 원본의 `exploit_pct`는 0.03258이고 3개 좌석 각각의 갭과 노드를 반환했다. 저장 후 복원한 요청의 상금표가 일치했다. |
| 프리플랍 | BTN·SB·BB 20bb, 블라인드 0.5/1, 림프 꺼짐, 2.5bb 오픈, 3배 레이즈, `raw` 리프 모델로 63노드 트리를 만들었다. 20회 후 좌석별 갭 0.01024 / 0.00732 / 0.00759bb. 루트 폴드·오픈·올인 빈도를 조회했고 프리플랍 세션을 저장하고 다시 열었다. |
| 리포트 | 플랍 `QcJc9c` 하나와 체크만 허용한 트리에서 `reports/run`의 진행률이 1/1에 도달했고 `reports/get`이 `complete: true`와 보드별 결과를 반환했다. |
| 한국어 고급 진입 | Chrome에서 한국어 4개 탭, 한국어 모델명 검색, 리버 결정 딥 링크, 레인지·노드락의 뜻과 예시, Esc로 닫은 뒤 버튼으로 돌아오는 동작을 확인했다. 폭 390px에서 안내와 용어 창이 화면 안에 들어왔다. 리버 루트에서 체크·올인을 35%·65%로 고정해 다시 열고, 고정을 해제한 뒤 원래 빈도가 복원되는 것도 확인했다. |

이 검사에서 NVIDIA GPU 실행, 1,755개 전체 플랍 리포트, 모든 레거시 세이브의 호환성 및 대규모 프리플랍의 수렴은 측정하지 않았다.
