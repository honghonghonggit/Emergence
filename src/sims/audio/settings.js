/**
 * config 선언.
 *
 * 이 시뮬레이션은 "돌아가는 것"보다 "매핑을 어떻게 잡느냐"가 전부라
 * 눈에 보이는 결과에 관여하는 숫자는 하나도 코드에 박아두지 않는다.
 * 소리에서 나온 값을 무엇에 연결했는지는 각 hint에 적어뒀다.
 */

import { PALETTE_OPTIONS } from './stage.js';

export const settings = {
  // ---- 소스 ----
  track: {
    file: '♪  오디오 파일 열기',
    accept: 'audio/*',
    hint: '고르면 바로 재생하고 반복한다. 파일은 브라우저 안에서만 읽고 어디로도 보내지 않는다',
  },
  mic: {
    action: '🎤  마이크 입력',
    hint: 'localhost나 HTTPS에서만 열린다. 마이크는 스피커로 내보내지 않는다(하울링)',
  },
  playPause: {
    action: '⏯  재생 / 일시정지',
    hint: '파일 모드에서만 뜻이 있다. Space는 셸의 루프 정지라서 별개다',
  },
  volume: {
    value: 0.8, min: 0, max: 1, step: 0.05,
    label: '음량',
    hint: '스피커로 나가는 소리만 줄인다. 분석은 음량과 무관하게 그대로 들어간다',
  },

  view: {
    value: 'both',
    options: [
      { value: 'particles', label: '입자만' },
      { value: 'both', label: '입자 + 스펙트럼' },
      { value: 'bars', label: '스펙트럼만' },
    ],
    label: '보기',
    hint: '스펙트럼만으로 두면 신호 가공이 제대로 되는지 확인하기 좋다',
  },

  // ---- 신호 ----
  fftSize: {
    // 드롭다운 값은 항상 문자열로 온다. 숫자로 선언해두면 처음 한 번만 숫자라 어긋난다
    value: '2048',
    options: [
      { value: '512', label: '512 (빈 256개)' },
      { value: '1024', label: '1024 (빈 512개)' },
      { value: '2048', label: '2048 (빈 1024개)' },
      { value: '4096', label: '4096 (빈 2048개)' },
      { value: '8192', label: '8192 (빈 4096개)' },
    ],
    label: 'FFT 크기',
    hint: '올리면 주파수를 잘게 나누지만 시간 분해능이 떨어져 반응이 굼떠진다. 2048이 무난하다',
  },
  smoothing: {
    value: 0.72, min: 0, max: 0.95, step: 0.01,
    label: '스무딩 (AnalyserNode)',
    hint: '브라우저가 직전 프레임과 섞는 비율. 아래 상승/하강과 겹쳐 걸리므로 둘 다 높이면 굼떠진다',
  },
  sensitivity: {
    value: 1.3, min: 0.3, max: 4, step: 0.05,
    label: '감도',
    hint: '분석값 전체 배율. 조용한 곡에서 막대가 바닥에 깔리면 올린다. 1을 넘는 값은 잘린다',
  },
  bandCount: {
    value: 64, min: 8, max: 160, step: 4,
    label: '밴드 수',
    hint: '로그 간격으로 나눌 구간 수. 올리면 세밀해지지만 저역은 FFT 해상도에 막혀 이웃끼리 같아진다',
  },
  minHz: {
    value: 30, min: 20, max: 200, step: 5,
    label: '최저 주파수',
    hint: '로그 축의 왼쪽 끝. 20Hz까지 내리면 거의 안 들리는 대역이 화면을 차지한다',
  },
  maxHz: {
    value: 16000, min: 4000, max: 22000, step: 500,
    label: '최고 주파수',
    hint: '로그 축의 오른쪽 끝. 대부분의 음악은 16kHz 위에 별 게 없다',
  },
  attack: {
    value: 0.55, min: 0.05, max: 1, step: 0.05,
    label: '상승 속도',
    hint: '값이 올라갈 때만 쓰는 추종 속도. 1이면 즉시 따라가서 타격감이 가장 세다',
  },
  release: {
    value: 0.12, min: 0.02, max: 1, step: 0.01,
    label: '하강 속도',
    hint: '내려올 때의 추종 속도. 상승보다 느려야 막대가 떨지 않는다. 올리면 딱딱 끊긴다',
  },
  peakFall: {
    value: 0.45, min: 0, max: 3, step: 0.05,
    label: '최고점 낙하',
    hint: '막대 위에 남는 흰 선이 초당 얼마나 떨어지는지. 0이면 선을 안 그린다',
  },

  // ---- 비트 ----
  beatThreshold: {
    value: 1.4, min: 1.02, max: 3, step: 0.02,
    label: '비트 임계 배수',
    hint: '저역이 최근 평균의 몇 배를 넘으면 비트로 칠지. 계기판의 빨간 선이 이 값이다. 내리면 과하게 잡힌다',
  },
  beatFloor: {
    value: 0.05, min: 0, max: 0.4, step: 0.01,
    label: '비트 최소 세기',
    hint: '조용한 구간에서는 잡음도 배수를 쉽게 넘는다. 이 세기에 못 미치면 무시한다',
  },
  beatHz: {
    value: 150, min: 60, max: 400, step: 10,
    label: '비트 감지 상한',
    hint: '20Hz부터 이 주파수까지를 저역으로 보고 판단한다. 올리면 스네어까지 잡힌다',
  },
  pulseDecay: {
    value: 0.32, min: 0.05, max: 1.5, step: 0.01,
    label: '비트 여운',
    hint: '비트 직후 1에서 0으로 떨어지는 데 걸리는 초. 점멸과 입자 부풀기의 길이를 정한다',
  },
  flashStrength: {
    value: 0.7, min: 0, max: 2, step: 0.05,
    label: '비트 점멸',
    hint: '비트마다 화면 테두리가 밝아지는 정도. 0이면 끈다',
  },

  // ---- 입자 ----
  particleCount: {
    value: 1400, min: 100, max: 6000, step: 100,
    label: '입자 수',
    hint: '바꾸면 다시 뿌린다. 3000을 넘으면 채우기 비용이 눈에 띄게 는다',
  },
  ringRadius: {
    value: 0.24, min: 0.05, max: 0.45, step: 0.01,
    label: '고리 반지름',
    hint: '소리가 없을 때 입자가 모이는 반지름. 화면 짧은 변에 대한 비율',
  },
  ringSpread: {
    value: 0.2, min: 0, max: 0.6, step: 0.01,
    label: '밀려나는 거리',
    hint: '밴드 세기가 1일 때 입자가 고리에서 얼마나 더 바깥으로 밀리는지. 0이면 소리에 안 움직인다',
  },
  stiffness: {
    value: 9, min: 0.5, max: 40, step: 0.5,
    label: '복원력',
    hint: '목표 반지름으로 당기는 용수철의 세기. 올리면 소리를 딱딱 따라가고, 내리면 늘어진다',
  },
  damping: {
    value: 0.9, min: 0.5, max: 0.995, step: 0.005,
    label: '감쇠',
    hint: '프레임마다 속도에 곱하는 값. 1에 가까울수록 오래 출렁인다. 0.99를 넘으면 잘 안 멎는다',
  },
  swirl: {
    value: 1.6, min: 0, max: 12, step: 0.1,
    label: '회전 흐름',
    hint: '중역 세기에 비례해 고리를 따라 도는 힘. 0이면 입자가 제자리에서 오르내리기만 한다',
  },
  jitter: {
    value: 2.2, min: 0, max: 15, step: 0.1,
    label: '고역 떨림',
    hint: '고역 세기에 비례한 무작위 흔들림. 하이햇·심벌에서 반짝인다',
  },
  beatKick: {
    value: 3.5, min: 0, max: 20, step: 0.1,
    label: '비트 반동',
    hint: '비트 순간 바깥으로 꽂아 넣는 속도. 힘이 아니라 속도라서 즉시 튄다',
  },
  beatSwell: {
    value: 0.5, min: 0, max: 3, step: 0.05,
    label: '비트 부풀기',
    hint: '비트 직후 입자가 굵어지는 정도. 반동이 움직임이라면 이건 크기다',
  },
  spectrumWrap: {
    value: 'fold',
    options: [
      { value: 'fold', label: '좌우 대칭 (저역 왼쪽 · 고역 오른쪽)' },
      { value: 'wrap', label: '한 바퀴 (저역에서 시작해 한 바퀴)' },
    ],
    label: '스펙트럼 배치',
    hint: '각도에 스펙트럼을 어떻게 얹을지. 대칭이 안정돼 보이고, 한 바퀴는 회전이 잘 읽힌다',
  },

  // ---- 그리기 ----
  palette: {
    value: 'spectrum', options: PALETTE_OPTIONS,
    label: '팔레트',
    hint: '색은 입자가 속한 주파수 위치가 정한다. 밝기는 그 순간의 세기가 정한다',
  },
  dotSize: {
    value: 7, min: 1, max: 30, step: 0.5,
    label: '입자 크기',
    hint: '기준 크기. 실제 크기는 여기에 그 입자가 받는 세기를 곱한 값이다',
  },
  trailFade: {
    value: 0.16, min: 0.02, max: 1, step: 0.02,
    label: '궤적 잔상',
    hint: '내리면 꼬리가 길게 남아 흐름이 보이고, 1이면 꼬리 없이 매 프레임 지운다',
  },
  bloom: {
    value: 0.55, min: 0, max: 1.5, step: 0.05,
    label: '블룸',
    hint: '밝은 곳이 번지는 정도. 0이면 그 패스를 건너뛴다. Canvas 필터를 못 쓰는 브라우저에서는 밝아지기만 한다',
  },
  showWave: {
    value: true, on: '파형 고리 표시',
    hint: '스펙트럼이 "무슨 주파수가 있나"라면 파형은 "지금 스피커 콘이 어디 있나"다',
  },
  waveRadius: {
    value: 0.62, min: 0.1, max: 1.6, step: 0.02,
    label: '파형 고리 위치',
    hint: '입자 고리 반지름에 대한 비율. 1이면 입자와 겹친다',
  },
  waveHeight: {
    value: 0.035, min: 0, max: 0.2, step: 0.005,
    label: '파형 진폭',
    hint: '파형이 고리에서 얼마나 벗어나는지. 0이면 정원이 된다',
  },
  waveAlpha: {
    value: 0.45, min: 0, max: 1, step: 0.05,
    label: '파형 진하기',
    hint: '입자를 가리지 않을 정도로 두는 편이 낫다',
  },

  // ---- 마우스 ----
  pointerForce: {
    value: 4, min: 0, max: 25, step: 0.5,
    label: '마우스 힘',
    hint: '드래그하면 커서가 입자를 민다. 우클릭 드래그는 반대로 끌어당긴다. 0이면 끈다',
  },
  pointerRadius: {
    value: 0.22, min: 0.05, max: 0.8, step: 0.01,
    label: '마우스 영향 반경',
    hint: '화면 짧은 변에 대한 비율. 이 안쪽만 밀리고, 가까울수록 세게 밀린다',
  },

  showRaw: {
    value: false, on: '원시 스펙트럼 겹치기',
    hint: 'FFT 배열을 그대로 로그 축에 얹는다. 왼쪽이 계단처럼 벌어지는 것이 저역의 해상도 한계다',
  },
  showHud: {
    value: true, on: '계기판 표시',
    hint: '저·중·고 세기와 비트 배수. 임계값을 맞출 때 본다',
  },
  reseed: {
    action: '입자 다시 뿌리기',
    hint: 'R 키와 같다. 입자가 한쪽으로 쏠렸을 때 되돌린다',
  },
};
