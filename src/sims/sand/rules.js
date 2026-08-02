/**
 * 칸 하나가 한 스텝에 하는 일.
 *
 * 전체를 관장하는 계산은 없다. 각 칸이 이웃 몇 칸만 보고 판단한다.
 * 그런데도 모래가 쌓이면 원뿔이 되고 물은 수평을 이룬다.
 *
 * 격자에 쓰는 곳은 move와 set 둘뿐이다. 다른 데서 cells에 직접 쓰지 않는다 —
 * "움직였다" 표시와 나중에 붙일 최적화를 이 두 곳에만 걸어두려는 것이다.
 *
 * W는 world가 만든 배열 묶음이다. 매 칸 접근하므로 객체를 새로 만들지 않고 그대로 받는다.
 */

import {
  EMPTY,
  WATER,
  FIRE,
  STEAM,
  ACID,
  DENSITY,
  KINDS,
  FLAMMABLE,
  DISSOLVABLE,
  K_EMPTY,
  K_POWDER,
  K_LIQUID,
  K_GAS,
  K_FIRE,
  initialLife,
  lifeShade,
} from './materials.js';

// 상하좌우. 프레임마다 배열을 만들지 않으려고 모듈 상수로 둔다
const DX = [0, 0, -1, 1];
const DY = [-1, 1, 0, 0];

/**
 * i의 물질이 j로 내려갈 수 있는가.
 * 밀도만 본다 — 돌은 밀도를 아주 크게 줘서 아무것도 밀어내지 못하게 했고,
 * 모래끼리는 밀도가 같아서 서로 파고들지 않는다.
 */
function canSink(m, t) {
  return DENSITY[m] > DENSITY[t];
}

/** 기체가 j로 올라갈 수 있는가. 빈칸과 액체만 뚫는다 — 모래 더미 속을 통과하면 이상하다 */
function canRise(m, t) {
  const k = KINDS[t];
  return (k === K_EMPTY || k === K_LIQUID) && DENSITY[t] > DENSITY[m];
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
  W.touch(i);
  W.touch(j);
}

/** 칸 하나를 다른 물질로 바꾼다. 반응(연소·응결·용해)은 전부 이걸 쓴다 */
export function set(W, i, mat, life, shade) {
  W.cells[i] = mat;
  W.life[i] = life;
  W.shade[i] = shade;
  W.touch(i);
}

export function stepCell(W, x, y, i, m, v) {
  const kind = KINDS[m];

  if (kind === K_FIRE) {
    fire(W, x, y, i, v);
    return;
  }
  // 반응을 움직임보다 먼저 본다. 움직이고 나면 이 칸은 이미 다른 물질이다
  if (m === STEAM && condense(W, i, v)) return;
  if (m === ACID && dissolve(W, x, y, i, v)) return;

  if (kind === K_POWDER) fall(W, x, y, i, m);
  else if (kind === K_LIQUID) liquid(W, x, y, i, m, v.liquidSpread | 0);
  else if (kind === K_GAS) gas(W, x, y, i, m);
}

/**
 * 아래 → 아래 대각선. 가루와 액체가 공유한다.
 * 가루는 여기까지가 전부다. 옆으로 안 가서 더미가 45도로 쌓인다.
 */
function fall(W, x, y, i, m) {
  const { cols, rows, cells } = W;
  if (y + 1 >= rows) return false;

  const d = i + cols;
  if (canSink(m, cells[d])) {
    move(W, i, d);
    return true;
  }

  // 대각선 순서를 매번 뒤집는다. 항상 왼쪽을 먼저 보면 더미가 왼쪽으로 흘러내린다
  const first = Math.random() < 0.5 ? -1 : 1;
  for (let s = 0; s < 2; s += 1) {
    const nx = x + (s === 0 ? first : -first);
    if (nx < 0 || nx >= cols) continue;
    const j = d + (nx - x);
    if (canSink(m, cells[j])) {
      move(W, i, j);
      return true;
    }
  }
  return false;
}

/** 액체: 아래가 다 막히면 옆으로 퍼진다. 그래서 수평을 이룬다 */
function liquid(W, x, y, i, m, spread) {
  if (fall(W, x, y, i, m)) return;

  const { cols, rows, cells } = W;
  const dir = Math.random() < 0.5 ? -1 : 1;
  let best = -1;

  // 한 칸씩만 옮기면 수평이 맞는 데 몇 초가 걸린다. 갈 수 있는 데까지 한 번에 간다.
  // 빈칸으로만 간다 — 다른 액체와 자리를 바꾸며 밀고 가면 기름이 몇 칸씩 순간이동한다
  for (let s = 1; s <= spread; s += 1) {
    const nx = x + dir * s;
    if (nx < 0 || nx >= cols) break;
    const j = i + dir * s;
    if (cells[j] !== EMPTY) break;
    best = j;
    // 가는 길에 구멍이 있으면 거기서 멈춘다. 지나치면 물이 구멍을 뛰어넘는다
    if (y + 1 < rows && canSink(m, cells[j + cols])) break;
  }

  if (best >= 0) move(W, i, best);
}

/** 기체: 낙하를 뒤집은 것. 위 → 위 대각선 → 옆 */
function gas(W, x, y, i, m) {
  const { cols, cells } = W;

  if (y > 0) {
    const u = i - cols;
    if (canRise(m, cells[u])) {
      move(W, i, u);
      return;
    }
    const first = Math.random() < 0.5 ? -1 : 1;
    for (let s = 0; s < 2; s += 1) {
      const nx = x + (s === 0 ? first : -first);
      if (nx < 0 || nx >= cols) continue;
      const j = u + (nx - x);
      if (canRise(m, cells[j])) {
        move(W, i, j);
        return;
      }
    }
  }

  // 천장에 막히면 옆으로 번진다. 안 그러면 증기가 한 줄로 쌓인 채 멈춘다
  const dir = Math.random() < 0.5 ? -1 : 1;
  const nx = x + dir;
  if (nx >= 0 && nx < cols && cells[i + dir] === EMPTY) move(W, i, i + dir);
}

/**
 * 불은 제자리에 머문다.
 * 위로 올라가게만 두면 태우던 나무에서 떨어져 나가 허공에서 혼자 탄다.
 * 대신 붙은 자리의 물질을 불로 바꾸면서 번진다 — 그래서 연료가 실제로 없어진다.
 */
function fire(W, x, y, i, v) {
  const { cols, rows, cells, life, moved } = W;
  let fuel = false;

  for (let d = 0; d < 4; d += 1) {
    const nx = x + DX[d];
    const ny = y + DY[d];
    if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
    const j = i + DY[d] * cols + DX[d];
    const t = cells[j];

    // 물에 닿으면 불이 지고 물은 증기가 된다
    if (t === WATER) {
      set(W, i, EMPTY, 0, 0);
      if (Math.random() < v.steamChance) set(W, j, STEAM, v.steamLife, 7);
      return;
    }

    if (!FLAMMABLE[t]) continue;
    fuel = true;
    if (Math.random() < v.burnChance) {
      set(W, j, FIRE, initialLife(FIRE, v), 7);
      moved[j] = 1; // 붙자마자 같은 스텝에 또 번지면 불이 순식간에 전부 퍼진다
    }
  }

  const l = life[i];
  if (l <= 1) {
    set(W, i, EMPTY, 0, 0);
    return;
  }
  life[i] = l - 1;
  W.shade[i] = lifeShade(l, v.fireLife);

  // 연료를 물고 있으면 떠오르지 않는다. 안 그러면 나무 위에 놓은 불이 붙기도 전에
  // 위로 날아가 허공에서 혼자 꺼진다. 연료가 다 타서 없어진 불만 넘실거리며 올라간다
  if (!fuel && y > 0 && cells[i - cols] === EMPTY && Math.random() < v.fireRise) {
    move(W, i, i - cols);
  }
}

/** 증기는 수명이 다하면 물로 돌아간다. 그래야 끓인 물이 사라지지 않는다 */
function condense(W, i, v) {
  const l = W.life[i];
  if (l <= 1) {
    set(W, i, WATER, 0, (Math.random() * 8) | 0);
    return true;
  }
  W.life[i] = l - 1;
  W.shade[i] = lifeShade(l, v.steamLife);
  return false;
}

/** 산은 이웃 하나를 확률적으로 지운다. 지울 때마다 자기 양도 준다 */
function dissolve(W, x, y, i, v) {
  const { cols, rows, cells, life } = W;
  const d = (Math.random() * 4) | 0;
  const nx = x + DX[d];
  const ny = y + DY[d];
  if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) return false;

  const j = i + DY[d] * cols + DX[d];
  if (!DISSOLVABLE[cells[j]]) return false;
  if (Math.random() >= v.acidPower) return false;

  set(W, j, EMPTY, 0, 0);
  const left = life[i] - v.acidCost;
  if (left <= 0) {
    set(W, i, EMPTY, 0, 0);
    return true; // 다 썼다. 움직일 것도 없다
  }
  life[i] = left;
  return false; // 녹이고도 계속 흐른다
}
