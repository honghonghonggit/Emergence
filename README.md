# emergence

단순한 규칙 몇 줄에서 복잡한 결과가 나오는 현상들을 직접 구현한 시뮬레이터 모음.
Canvas와 `requestAnimationFrame`만 쓰고, 물리 엔진이나 시각화 라이브러리는 쓰지 않는다.

**하나의 프로그램**이다. 상단 탭으로 시뮬레이션을 전환한다.

---

## 담긴 것

| 시뮬레이션 | 방식 | 핵심 개념 | 스펙 | 상태 |
|---|---|---|---|---|
| N-body 중력 | 입자 | 만유인력, Velocity Verlet | [docs/docs-nbody.md](./docs/docs-nbody.md) | 완료 |
| 은하 | 입자 | 3D 투영, 계층 시뮬레이션, LOD | [docs/docs-galaxy.md](./docs/docs-galaxy.md) | 완료 |
| 오디오 비주얼라이저 | 입자 | Web Audio API, FFT | [docs/visualizer.md](./docs/visualizer.md) | 완료 |
| 폴링 샌드 | 격자 | 셀룰러 오토마타 | [docs/falling-sand.md](./docs/falling-sand.md) | 완료 |
| 반응확산 | 격자 | Gray-Scott, GLSL | [docs/reaction-diffusion.md](./docs/reaction-diffusion.md) | 완료 (CPU·GPU) |

**입자 방식**은 객체 리스트를 만들어 각자 위치·속도를 갖게 하고 도형으로 그린다.
**격자 방식**은 2D 배열을 만들어 매 프레임 모든 칸을 갱신하고 픽셀로 그린다.

---

## 구조

```
emergence/
├── index.html
├── src/
│   ├── main.js              셸 진입점
│   ├── core/
│   │   ├── canvas.js        캔버스 세팅, 리사이즈, DPR 대응
│   │   ├── loop.js          프레임 루프, 일시정지, dt 관리
│   │   ├── panel.js         컨트롤 패널 (config 선언에서 자동 생성)
│   │   ├── config.js        선언 → 값 객체
│   │   ├── gl.js            셰이더 컴파일·링크 (은하, 반응확산 공용)
│   │   ├── pixels.js        격자 → ImageData → 오프스크린 (샌드, 반응확산 공용)
│   │   └── tabs.js          탭 전환, 시뮬레이션 생명주기 관리
│   └── sims/
│       ├── registry.js      시뮬레이션 목록 (셸이 아는 유일한 시뮬 정보)
│       ├── nbody/
│       │   ├── index.js         시뮬 인터페이스, Verlet 적분
│       │   ├── settings.js      config 선언
│       │   ├── presets.js       초기 배치들
│       │   ├── render.js        배경·궤적·발광 레이어
│       │   └── sprites.js       구워둔 발광·섬광
│       ├── galaxy/
│       │   ├── index.js         시뮬 인터페이스, LOD 판정
│       │   ├── settings.js      config 선언
│       │   ├── camera.js        궤도 카메라, 투영, 역투영
│       │   ├── generate.js      별 분포 (지수 원반 + 벌지)
│       │   ├── orbit.js         회전 곡선, 나선팔이 나오는 궤도식
│       │   ├── gl.js            WebGL 점 스프라이트 (기본 경로)
│       │   ├── glsl.js          셰이더 원본과 정점 버퍼 배치
│       │   ├── render.js        Canvas 2D 경로 (비교용)
│       │   ├── system.js        항성계 후보·행성 생성
│       │   ├── system-render.js 궤도 선·행성 레이어
│       │   ├── sprites.js       구워둔 별·행성 스프라이트
│       │   ├── sky.js           천구에 박힌 배경 별 (시차 없음)
│       │   ├── tint.js          색온도 램프 (GPU·Canvas·HUD 공용)
│       │   └── hud.js           축척 막대, 추적 중인 항성 제원
│       ├── audio/
│       │   ├── index.js         시뮬 인터페이스, 네 조각을 잇는 곳
│       │   ├── settings.js      config 선언
│       │   ├── engine.js        Web Audio 그래프와 생명주기 (소리는 전부 여기 안)
│       │   ├── analysis.js      로그 밴드 분할, 비대칭 스무딩, 비트 감지
│       │   ├── particles.js     소리를 힘으로 받는 입자계 (SoA)
│       │   ├── stage.js         궤적 레이어, 점 스프라이트, 블룸
│       │   ├── bars.js          로그 축 스펙트럼 막대
│       │   ├── wave.js          파형 고리 (시간영역)
│       │   └── hud.js           저·중·고 계기, 비트 배수와 임계선
│       ├── sand/
│       │   ├── index.js         시뮬 인터페이스, 프레임과 스텝의 시간 차이 흡수
│       │   ├── settings.js      config 선언
│       │   ├── materials.js     물질 표 (종류·밀도·가연성)와 구운 색표
│       │   ├── world.js         격자 상태, 칠하기, 순회, 더티 행. DOM을 모른다
│       │   ├── rules.js         칸 하나가 한 스텝에 하는 일
│       │   ├── render.js        ImageData → 오프스크린 → drawImage
│       │   └── hud.js           격자 크기, 갱신 ms, 활성 행
│       └── reaction/
│           ├── index.js         시뮬 인터페이스, 프리셋+미세조정 → f/k, 엔진 전환
│           ├── settings.js      config 선언
│           ├── presets.js       검증된 f/k 조합
│           ├── field.js         Float32Array 더블 버퍼, 라플라시안, 갱신식. DOM을 모른다
│           ├── render.js        B 농도 → ImageData → 오프스크린 → drawImage
│           ├── palette.js       색 램프. CPU는 Uint32 표, GPU는 256×1 텍스처로 같은 값
│           ├── glsl.js          셰이더 원본 (스텝 · 붓 · 화면)
│           ├── gpu.js           RGBA32F 텍스처 핑퐁. 못 만들면 null을 주고 CPU에 남는다
│           ├── verify.js        같은 씨앗에서 두 엔진을 돌려 벌어지는 폭을 잰다
│           ├── bench.js         격자를 키워가며 두 엔진의 스텝 비용을 잰다
│           └── hud.js           엔진, 실제로 쓰이는 f/k, 갱신 ms, fps
├── docs/                    시뮬레이션별 구현 스펙
├── CLAUDE.md
└── README.md
```

시뮬레이션 다섯 개가 JS 파일 55개, 7,600줄쯤에 나뉘어 있다. 한 파일이 하나만
하게 두고, "왜 이렇게 했는가"는 그 파일 맨 위에 적었다. 나중에 되짚을 일이
생기는 곳은 대개 코드가 아니라 그 판단이었다.

시뮬레이션은 전부 같은 인터페이스를 따른다. 셸은 어떤 시뮬레이션인지 모른 채
`init` / `update` / `render` / `destroy`만 호출한다. 자세한 규약은 `CLAUDE.md` 참고.

### 공통 조작

| 키 | 하는 일 |
|---|---|
| `Space` | 프레임 루프 정지 / 재개 |
| `F` | 캔버스만 전체화면 (다시 `F`나 `Esc`로 나감) |
| `R` | 시뮬레이션마다 다름 — 대개 다시 만들기 |

---

## 실행

```bash
npm install
npm run dev
```

로컬에서 쓰는 것이 주 목적이다. 배포는 선택 사항으로 두되,
로컬 전용 API나 경로에 의존하지 않게 만들어서 나중에 배포가 가능한 상태는 유지한다.

### 창처럼 띄우기

주소창 없이 단독 창으로 실행:

```
chrome.exe --app=http://localhost:5173
```

---

## 켰다면 이것부터

스크린샷을 넣지 않았으므로, 각 탭에서 무엇을 보면 되는지 적어둔다.

| 탭 | 해볼 것 |
|---|---|
| N-body 중력 | 빈 곳에서 **드래그해서 놓으면** 그 방향으로 천체를 던진다. 무거운 걸 던지면 원반이 통째로 헝클어진다 |
| 은하 | 드래그로 돌리고 휠로 확대. 별 하나를 **클릭하면 따라간다** — 가까이 가면 항성계가 펼쳐진다 |
| 오디오 비주얼라이저 | 패널에서 오디오 파일을 열면 소리가 입자를 민다. 비트에서 터진다 |
| 폴링 샌드 | 물질을 골라 그린다. 기름은 물 위로 뜨고, 불은 나무를 타고 번진다 |
| 반응확산 | 30초쯤 가만히 두면 무늬가 자란다. 드래그로 낙서한 뒤 기다리는 게 제일 재밌다 |

공통으로 `Space`(정지), `F`(전체화면), `R`(다시 시작), 우클릭은 대개 지우기·삭제다.

---

## 기술 스택

- Vanilla JavaScript (ES 모듈)
- Canvas 2D API / WebGL
- Vite

프레임워크, 물리 엔진, 시각화 라이브러리는 쓰지 않는다.
계산과 렌더링을 직접 구현하는 것이 이 저장소의 목적이다.

---

## 완료 기준

각 시뮬레이션은 아래를 모두 만족해야 "완료"로 친다.

- [x] 컨트롤 패널에서 주요 파라미터를 실시간 조절 가능
- [x] 마우스 인터랙션
- [x] 탭을 나갔다 돌아와도 정상 동작 (정리가 제대로 되는가)
- [x] `docs/`에 구현하면서 알게 된 것 추가 기록
- [ ] ~~스크린샷 또는 GIF를 README에 첨부~~ — 안 하기로 함

다섯 개 모두 만족한다. 스크린샷은 받는 사람이 실행해서 보는 편이 낫다고 판단해
빼기로 했다 (`npm run dev` 한 줄이면 다섯 개가 다 돈다).
