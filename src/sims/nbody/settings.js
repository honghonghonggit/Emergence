/**
 * config 선언.
 *
 * 다른 시뮬레이션과 같은 자리에 둔다. 튜닝 대상 숫자가 시뮬레이션 코드 안에
 * 섞여 있으면 무엇을 만질 수 있는지 알려면 로직을 읽어야 한다.
 *
 * 배치를 처음부터 다시 만들어야 하는 값(preset, bodyCount, diskSpread 등)은
 * index.js의 onConfigChange가 받는다.
 */

import { PRESETS } from './presets.js';

export const settings = {
  preset: {
    value: 'disk', options: PRESETS,
    label: '프리셋', hint: '바꾸면 배치를 처음부터 다시 만든다',
  },
  G: {
    value: 200, min: 0, max: 600, step: 5,
    label: '중력 상수', hint: '올리면 강하게 끌려 궤도가 조여지고, 내리면 흩어져 날아간다',
  },
  bodyCount: {
    value: 120, min: 3, max: 500, step: 1,
    label: '천체 수', hint: '바꾸면 배치를 다시 만든다. 300 넘으면 느려질 수 있음',
  },
  centralMass: {
    value: 8000, min: 0, max: 40000, step: 100,
    label: '중심 질량', hint: '프리셋에 따라 중심별 하나 또는 여럿이 나눠 갖는다. 올리면 궤도가 빨라진다',
  },
  massMax: {
    value: 8, min: 2, max: 300, step: 1,
    label: '위성 질량 상한',
    hint: '위성 총질량이 중심 질량의 5%를 넘기 시작하면 서로 흔들어 원반이 무너진다. 40쯤부터 눈에 띄게 흩어진다',
  },
  softening: {
    value: 6, min: 0.5, max: 60, step: 0.5,
    label: 'softening', hint: '가까울 때 힘이 무한대로 튀는 것을 막는다. 내리면 튕겨 날아가는 일이 잦아진다',
  },
  diskSpread: {
    value: 0.42, min: 0.12, max: 0.5, step: 0.01,
    label: '배치 크기', hint: '초기 배치가 퍼지는 반지름. 화면 짧은 변에 대한 비율',
  },
  timeScale: {
    value: 1.5, min: 0, max: 12, step: 0.1,
    label: '시간 배속',
    hint: '0이면 정지. 궤도 하나를 몇 스텝으로 쪼개는지가 이 값으로 정해져서, 올릴수록 적분 오차가 드러난다',
  },
  trailFade: {
    value: 0.06, min: 0.01, max: 1, step: 0.01,
    label: '궤적 잔상', hint: '내리면 꼬리가 길게 남고, 1이면 꼬리 없이 매 프레임 지운다',
  },
  trailBrightness: {
    value: 0.75, min: 0, max: 1.5, step: 0.05,
    label: '궤적 밝기', hint: '0이면 꼬리가 안 보인다. 올리면 궤도 자체가 빛나는 띠가 된다',
  },
  glowScale: {
    value: 3.5, min: 1, max: 10, step: 0.1,
    label: '발광 크기', hint: '천체 반지름의 몇 배까지 빛이 번지는지. 올리면 뿌옇게 뭉친다',
  },
  flare: {
    value: 0.35, min: 0, max: 1, step: 0.05,
    label: '별 섬광', hint: '무거운 별에 붙는 십자 빛. 0이면 끈다',
  },
  nebula: {
    value: 0.7, min: 0, max: 2, step: 0.05,
    label: '성운 밝기', hint: '배경 구름의 진하기. 0이면 검은 우주가 된다',
  },
  starCount: {
    value: 900, min: 0, max: 3000, step: 50,
    label: '배경 별', hint: '멀리 있는 붙박이 별의 수. 바꾸면 배경을 다시 그린다',
  },
  sizeScale: {
    value: 1.2, min: 0.3, max: 4, step: 0.1,
    label: '크기 배율', hint: '질량은 그대로 두고 그리는 크기만 바꾼다',
  },
  throwMass: {
    value: 300, min: 1, max: 8000, step: 10,
    label: '던질 천체 질량', hint: '드래그로 만들 천체의 질량. 크게 하면 기존 궤도를 통째로 헝클어뜨린다',
  },
  throwSpeed: {
    value: 2, min: 0.2, max: 10, step: 0.1,
    label: '던지는 속도', hint: '드래그 길이를 속도로 바꾸는 배율',
  },
  showVectors: {
    value: false, on: '속도 벡터 표시',
    label: '속도 벡터', hint: '각 천체가 다음에 어디로 갈지를 선으로 그린다',
  },
  vectorScale: {
    value: 0.2, min: 0.02, max: 1, step: 0.02,
    label: '벡터 길이', hint: '속도 벡터를 몇 초 뒤 위치까지 그릴지',
  },
};
