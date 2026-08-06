/**
 * config 선언.
 *
 * f와 k는 넷째 자리에서 무늬가 바뀐다. 슬라이더로 절대값을 잡게 하면
 * 목표 지점을 지나쳐서 화면이 죽는 일이 계속 생긴다. 그래서
 * **프리셋이 기준점을 정하고 슬라이더는 거기서의 차이만** 준다.
 * 실제로 쓰이는 f/k는 계기판에 띄운다.
 *
 * 패널은 시뮬레이션 → 패널 방향으로 값을 되돌려주지 않는다. 프리셋을 고를 때
 * 슬라이더를 대신 움직여줄 수 없어서 나온 구조이기도 하다.
 */

import { PRESET_OPTIONS } from './presets.js';

export const settings = {
  // ---- 반응 ----
  preset: {
    value: 'coral',
    options: PRESET_OPTIONS,
    label: '패턴',
    hint: '검증된 f/k 조합. 아래 미세조정을 0으로 두면 정확히 이 값이다',
  },
  feedTrim: {
    value: 0, min: -0.01, max: 0.01, step: 0.0002,
    label: '공급 f 미세조정',
    hint: 'A를 채워 넣는 속도. 올리면 무늬가 굵어지다 화면이 하얗게 차고, 내리면 무늬가 굶어 사라진다',
  },
  killTrim: {
    value: 0, min: -0.01, max: 0.01, step: 0.0002,
    label: '제거 k 미세조정',
    hint: 'B를 덜어내는 속도. f와 균형이 맞는 좁은 띠에서만 무늬가 산다. ±0.002만 움직여도 종류가 바뀐다',
  },
  dA: {
    value: 1, min: 0.2, max: 1.4, step: 0.05,
    label: 'A 확산 Da',
    hint: '검증값은 1.0. B보다 두 배 빨리 퍼지는 이 비율이 깨지면 무늬가 안 생긴다',
  },
  dB: {
    value: 0.5, min: 0.1, max: 1, step: 0.05,
    label: 'B 확산 Db',
    hint: '검증값은 0.5. Da에 가까워질수록 무늬의 경계가 흐려진다',
  },
  dt: {
    value: 1, min: 0.1, max: 1, step: 0.05,
    label: '시간 간격 dt',
    hint: '1을 넘기면 발산해서 화면이 터지므로 위쪽을 1로 막아뒀다. 내리면 느린 화면이 된다',
  },

  // ---- 붓 ----
  brushSize: {
    value: 10, min: 1, max: 60, step: 1,
    label: '붓 크기',
    hint: '칸 단위 반지름. 화면에서의 크기는 아래 "한 칸의 픽셀"을 곱한 만큼이다',
  },
  brushStrength: {
    value: 0.9, min: 0.05, max: 1, step: 0.05,
    label: '붓 세기',
    hint: '1이면 씨앗과 같은 상태를 그대로 찍는다. 내리면 살짝 흔들기만 해서 무늬가 자라다 말기도 한다',
  },

  // ---- 엔진 ----
  engine: {
    value: 'cpu',
    options: [
      { value: 'cpu', label: 'CPU (Float32Array)' },
      { value: 'gpu', label: 'GPU (WebGL 셰이더)' },
    ],
    label: '계산 엔진',
    hint: '같은 식을 배열로 도는가 프래그먼트 셰이더로 도는가. 바꿔도 지금 무늬는 그대로 넘어간다',
  },
  verify: {
    action: 'CPU와 대조',
    hint: '같은 씨앗에서 두 엔진을 200스텝 돌려 차이를 잰다. 도는 동안 잠깐 멈추고, 표는 콘솔에 나온다',
  },
  bench: {
    action: '엔진 비교',
    hint: '128²부터 1536²까지 두 엔진으로 같은 계산을 돌려 스텝 비용을 잰다. 1~2초 멈추고, 표는 콘솔에 나온다. 지금 무늬는 그대로 돌아온다',
  },

  // ---- 격자 ----
  gridScale: {
    value: 3, min: 1, max: 10, step: 1,
    label: '한 칸의 픽셀',
    hint: '내리면 칸 수가 제곱으로 늘어난다. 무늬의 굵기는 칸 단위로 정해져 있어서, 내리면 무늬가 잘아진다',
  },
  stepsPerFrame: {
    value: 12, min: 1, max: 100, step: 1,
    label: '프레임당 스텝',
    hint: 'dt=1이라도 한 프레임에 한 번만 계산하면 무늬가 자라는 데 몇 분 걸린다. 비용은 여기에 정비례한다. 40을 넘기면 CPU로는 프레임이 눈에 띄게 길어진다',
  },
  seedSize: {
    value: 16, min: 2, max: 80, step: 2,
    label: '씨앗 크기',
    hint: '다시 시작할 때 가운데에 넣는 B 사각형의 한 변(칸). 여기서부터 바깥으로 자란다',
  },
  reset: {
    action: '다시 시작',
    hint: 'R 키와 같다. 격자를 A=1, B=0으로 되돌리고 씨앗을 다시 넣는다',
  },

  // ---- 색 ----
  colorLow: {
    value: 0.08, min: 0, max: 0.4, step: 0.01,
    label: '색 하한',
    hint: 'B가 이 값일 때 배경색이다. 올리면 옅은 부분이 배경에 묻혀 무늬만 남는다',
  },
  colorHigh: {
    value: 0.34, min: 0.05, max: 1, step: 0.01,
    label: '색 상한',
    hint: 'B가 이 값이면 가장 밝은 색. 내리면 대비가 세진다. 하한보다 낮게 두면 색이 뒤집힌다',
  },

  showHud: {
    value: true, on: '계기판 표시',
    hint: '실제로 쓰이는 f/k와 갱신 ms. 프리셋에 미세조정을 더한 결과가 여기 나온다',
  },
};
