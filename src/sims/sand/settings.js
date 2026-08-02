/**
 * config 선언.
 *
 * 격자 시뮬레이션은 "칸이 몇 개냐"가 그림과 속도를 동시에 정한다.
 * gridScale 하나 내리는 것이 다른 어떤 값보다 무겁다는 걸 hint에 적어뒀다.
 */

import { MATERIAL_OPTIONS, SAND } from './materials.js';

export const settings = {
  // ---- 브러시 ----
  material: {
    // 드롭다운 값은 항상 문자열로 온다. 숫자로 선언하면 처음 한 번만 숫자라 어긋난다
    value: String(SAND),
    options: MATERIAL_OPTIONS,
    label: '물질',
    hint: '드래그하면 뿌린다. 우클릭 드래그는 물질과 상관없이 지우개다',
  },
  brushSize: {
    value: 8, min: 1, max: 60, step: 1,
    label: '브러시 크기',
    hint: '칸 단위 반지름. 화면에서의 크기는 아래 "한 칸의 픽셀"을 곱한 만큼이다',
  },
  brushFlow: {
    value: 0.5, min: 0.05, max: 1, step: 0.05,
    label: '브러시 밀도',
    hint: '한 번에 칠할 칸의 비율. 1이면 원이 통째로 차서 순식간에 화면이 잠긴다',
  },
  clear: {
    action: '비우기',
    hint: 'R 키와 같다',
  },

  // ---- 격자 ----
  gridScale: {
    value: 3, min: 1, max: 12, step: 1,
    label: '한 칸의 픽셀',
    hint: '내리면 정밀해지지만 칸 수가 제곱으로 늘어난다. 1은 3의 아홉 배다',
  },
  simSpeed: {
    value: 60, min: 15, max: 240, step: 15,
    label: '갱신 속도',
    hint: '초당 몇 번 규칙을 돌릴지. 화면 주사율과 무관하게 같은 속도로 떨어지게 잡아둔 값이다',
  },

  // ---- 액체 ----
  liquidSpread: {
    value: 4, min: 1, max: 12, step: 1,
    label: '액체 퍼짐',
    hint: '아래가 막힌 액체가 한 스텝에 옆으로 갈 수 있는 칸 수. 1이면 수평이 맞는 데 한참 걸린다',
  },
};
