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

  // ---- 불 ----
  burnChance: {
    value: 0.14, min: 0.01, max: 1, step: 0.01,
    label: '옮겨붙을 확률',
    hint: '불이 이웃한 나무·기름에 매 스텝 옮겨붙을 확률. 올리면 순식간에 다 탄다',
  },
  fireLife: {
    value: 120, min: 10, max: 600, step: 10,
    label: '불 수명',
    hint: '스텝 단위. 갱신 속도가 60이면 120은 2초다. 칸마다 ±40%를 흔들어서 한꺼번에 꺼지지 않게 한다',
  },
  fireRise: {
    value: 0.3, min: 0, max: 1, step: 0.05,
    label: '불꽃이 올라갈 확률',
    hint: '불은 제자리에 머물지만 위가 비면 이 확률로 올라간다. 0이면 넘실거림 없이 연료에만 붙어 있다',
  },
  steamChance: {
    value: 0.6, min: 0, max: 1, step: 0.05,
    label: '증기가 될 확률',
    hint: '불에 닿은 물이 증기로 바뀔 확률. 0이면 물이 불을 끄기만 하고 증기는 안 생긴다',
  },
  steamLife: {
    value: 600, min: 60, max: 2000, step: 20,
    label: '증기 수명',
    hint: '스텝 단위. 다 되면 물로 응결한다. 색이 옅어지는 것이 남은 수명이다',
  },

  // ---- 산 ----
  acidLife: {
    value: 600, min: 20, max: 2000, step: 20,
    label: '산 한 칸의 양',
    hint: '아래 소모량으로 나눈 만큼 녹이고 사라진다. 600에 소모 60이면 열 칸',
  },
  acidPower: {
    value: 0.3, min: 0.02, max: 1, step: 0.02,
    label: '산 반응 확률',
    hint: '매 스텝 이웃 하나를 골라 이 확률로 녹인다. 돌은 내산성이라 산을 담아둘 수 있다',
  },
  acidCost: {
    value: 60, min: 5, max: 500, step: 5,
    label: '한 번 녹일 때 드는 양',
    hint: '내리면 산 한 방울이 훨씬 오래간다. 0에 가까우면 사실상 안 없어진다',
  },

  showHud: {
    value: true, on: '계기판 표시',
    hint: '칸 수와 갱신 ms. "활성 행"은 다 가라앉으면 0에 수렴한다 — 가만한 행은 안 훑는다',
  },
};
