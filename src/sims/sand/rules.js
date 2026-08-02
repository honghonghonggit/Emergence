/**
 * 칸 하나가 한 스텝에 하는 일.
 *
 * 전체를 관장하는 계산은 없다. 각 칸이 아래·대각선 몇 칸만 보고 판단한다.
 * 그런데도 모래가 쌓이면 원뿔이 된다.
 *
 * W는 world가 만든 배열 묶음이다. 매 칸 접근하므로 객체를 새로 만들지 않고 그대로 받는다.
 */

import { DENSITY, KINDS, K_POWDER } from './materials.js';

/**
 * i의 물질이 j로 내려갈 수 있는가.
 * 밀도만 본다 — 돌은 밀도를 아주 크게 줘서 아무것도 밀어내지 못하게 했고,
 * 모래끼리는 밀도가 같아서 서로 파고들지 않는다.
 */
function canSink(m, t) {
  return DENSITY[m] > DENSITY[t];
}

/** 두 칸을 통째로 맞바꾼다. 지우고 쓰는 게 아니라 바꿔야 밀려난 쪽이 사라지지 않는다 */
export function move(W, i, j) {
  const { cells, life, shade, moved } = W;
  const cm = cells[i];
  const cl = life[i];
  const cs = shade[i];
  cells[i] = cells[j];
  life[i] = life[j];
  shade[i] = shade[j];
  cells[j] = cm;
  life[j] = cl;
  shade[j] = cs;
  // 두 칸 다 이번 스텝은 끝이다. 표시하지 않으면 순회 방향에 따라 한 스텝에 두 번 움직인다
  moved[i] = 1;
  moved[j] = 1;
}

export function stepCell(W, x, y, i, m, v) {
  if (KINDS[m] === K_POWDER) powder(W, x, y, i, m);
}

/** 가루: 아래 → 아래 대각선. 옆으로는 안 간다. 그래서 더미가 45도로 쌓인다 */
function powder(W, x, y, i, m) {
  const { cols, rows, cells } = W;
  if (y + 1 >= rows) return;

  const d = i + cols;
  if (canSink(m, cells[d])) {
    move(W, i, d);
    return;
  }

  // 대각선 순서를 매번 뒤집는다. 항상 왼쪽을 먼저 보면 더미가 왼쪽으로 흘러내린다
  const first = Math.random() < 0.5 ? -1 : 1;
  for (let s = 0; s < 2; s += 1) {
    const nx = x + (s === 0 ? first : -first);
    if (nx < 0 || nx >= cols) continue;
    const j = d + (nx - x);
    if (canSink(m, cells[j])) {
      move(W, i, j);
      return;
    }
  }
}
