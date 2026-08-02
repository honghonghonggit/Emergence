/**
 * 격자 세계.
 *
 * 칸 하나가 객체면 12만 개의 참조를 매 프레임 훑게 된다.
 * 물질 ID는 Uint8Array 하나에 담고, 추가 속성(수명·명암)은 **평행한 별도 배열**로 둔다.
 * 2차원 배열도 쓰지 않는다. 1차원으로 펴고 y * cols + x로 접근한다.
 *
 * 이 파일은 DOM을 모른다. 그래야 node에서 그대로 돌려보고 성능을 잴 수 있다.
 */

import {
  EMPTY,
  FIRE,
  KINDS,
  FLAMMABLE,
  RESTLESS,
  K_SOLID,
  initialLife,
  initialShade,
} from './materials.js';
import { stepCell } from './rules.js';

export function createWorld() {
  let cols = 0;
  let rows = 0;

  // 다 가라앉은 격자를 매 스텝 전부 훑을 이유가 없다. 뭔가 바뀐 행과 그 위아래만 본다.
  // 행 단위인 이유는 이 시뮬레이션의 움직임이 거의 세로라서다 — 칸 단위로 관리하면
  // 표시를 유지하는 비용이 아끼는 비용을 넘는다
  let dirty = new Uint8Array(0);
  let pending = new Uint8Array(0);
  let activeRows = 0;

  // 규칙이 매 칸 읽는 것들. 한 객체에 모아 두고 그대로 넘긴다
  const W = {
    cols: 0,
    rows: 0,
    cells: new Uint8Array(0),
    life: new Uint16Array(0), // 불의 남은 수명, 산의 남은 양. 물질마다 뜻이 다르다
    shade: new Uint8Array(0), // 0~7. 칸이 움직일 때 같이 따라다녀야 알갱이가 반짝이지 않는다
    moved: new Uint8Array(0),
    touch,
  };

  /**
   * 이 칸 주변을 다시 보게 표시한다. 격자에 쓰는 곳(move·set·put)이 전부 이걸 부른다.
   *
   * 지금 도는 스텝과 다음 스텝 양쪽에 건다. 칠하기는 스텝 밖에서 일어나기 때문에
   * 한쪽만 표시하면 방금 뿌린 모래가 어느 배열에 표시됐는지에 따라 한 스텝씩 늦는다.
   */
  function touch(i) {
    const y = (i / cols) | 0;
    const lo = y > 0 ? y - 1 : 0;
    const hi = y + 1 < rows ? y + 1 : rows - 1;
    for (let k = lo; k <= hi; k += 1) {
      dirty[k] = 1;
      pending[k] = 1;
    }
  }

  function wake() {
    dirty.fill(1);
    pending.fill(1);
  }

  function allocate(c, r) {
    cols = c;
    rows = r;
    W.cols = c;
    W.rows = r;
    const n = c * r;
    W.cells = new Uint8Array(n);
    W.life = new Uint16Array(n);
    W.shade = new Uint8Array(n);
    W.moved = new Uint8Array(n);
    dirty = new Uint8Array(r);
    pending = new Uint8Array(r);
    wake();
  }

  /**
   * 격자 크기가 바뀌어도 그리던 것을 유지한다.
   * 바닥을 기준으로 맞춘다 — 위를 기준으로 하면 쌓아둔 더미가 공중에 뜬 채 다시 쏟아진다.
   */
  function reshape(c, r) {
    if (c === cols && r === rows) return;
    const old = W.cells;
    const oldLife = W.life;
    const oldShade = W.shade;
    const oc = cols;
    const or = rows;

    allocate(c, r);

    const dy = r - or;
    const w = Math.min(oc, c);
    for (let y = 0; y < r; y += 1) {
      const oy = y - dy;
      if (oy < 0 || oy >= or) continue;
      const src = oy * oc;
      const dst = y * c;
      for (let x = 0; x < w; x += 1) {
        W.cells[dst + x] = old[src + x];
        W.life[dst + x] = oldLife[src + x];
        W.shade[dst + x] = oldShade[src + x];
      }
    }
  }

  function clear() {
    W.cells.fill(0);
    W.life.fill(0);
    W.shade.fill(0);
    wake();
  }

  function put(i, mat, v) {
    W.cells[i] = mat;
    W.life[i] = initialLife(mat, v);
    W.shade[i] = initialShade(mat);
    touch(i);
  }

  /** 원 하나를 칠한다. 좌표와 반지름 모두 칸 단위 */
  function paint(cx, cy, radius, mat, flow, v) {
    const r2 = radius * radius;
    const x0 = Math.max(0, Math.floor(cx - radius));
    const x1 = Math.min(cols - 1, Math.ceil(cx + radius));
    const y0 = Math.max(0, Math.floor(cy - radius));
    const y1 = Math.min(rows - 1, Math.ceil(cy + radius));

    // 벽은 구멍이 뚫리면 벽이 아니고, 지우개는 반쯤 지우면 쓸모가 없다. 둘은 밀도를 무시한다
    const solid = mat === EMPTY || KINDS[mat] === K_SOLID;

    for (let y = y0; y <= y1; y += 1) {
      const dy = y - cy;
      const base = y * cols;
      for (let x = x0; x <= x1; x += 1) {
        const dx = x - cx;
        if (dx * dx + dy * dy > r2) continue;
        const i = base + x;
        const here = W.cells[i];
        // 이미 뭔가 있는 칸은 덮지 않는다. 애써 쌓은 것을 지나가다 지우지 않게.
        // 지우려면 지우개로 지운다. 불만은 예외 — 탈 수 있는 것 위에 직접 붙일 수 있어야 한다
        if (mat !== EMPTY && here !== EMPTY && !(mat === FIRE && FLAMMABLE[here])) continue;
        if (!solid && flow < 1 && Math.random() > flow) continue;
        put(i, mat, v);
      }
    }
  }

  /**
   * 이전 위치에서 지금 위치까지 이어서 칠한다.
   * 프레임당 한 번만 찍으면 빠르게 끌 때 점선이 된다.
   */
  function line(x0, y0, x1, y1, radius, mat, flow, v) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const steps = Math.max(1, Math.ceil(dist / Math.max(0.5, radius * 0.5)));
    for (let s = 0; s <= steps; s += 1) {
      const t = s / steps;
      paint(x0 + dx * t, y0 + dy * t, radius, mat, flow, v);
    }
  }

  function step(v) {
    W.moved.fill(0);
    const cells = W.cells;
    const moved = W.moved;
    let active = 0;

    // 함정 1: 위에서부터 훑으면 옮긴 칸을 같은 스텝에 또 검사해서 한 번에 바닥까지 떨어진다
    for (let y = rows - 1; y >= 0; y -= 1) {
      if (!dirty[y]) continue; // 아무도 안 건드린 행은 이번에도 결과가 같다
      active += 1;

      // 함정 2: 순회 방향이 고정이면 더미가 한쪽으로 기운다
      const flip = Math.random() < 0.5;
      const base = y * cols;
      for (let k = 0; k < cols; k += 1) {
        const x = flip ? cols - 1 - k : k;
        const i = base + x;
        const m = cells[i];
        if (m === EMPTY) continue;
        if (moved[i]) continue; // 함정 3: 한 스텝에 두 번 움직이지 않게
        if (KINDS[m] === K_SOLID) continue; // 안 움직이는 물질은 볼 것도 없다
        if (RESTLESS[m]) touch(i); // 수명이 도는 물질은 아무도 안 건드려도 계속 봐야 한다
        stepCell(W, x, y, i, m, v);
      }
    }

    const done = dirty;
    dirty = pending;
    pending = done;
    pending.fill(0);
    activeRows = active;
  }

  /** 차 있는 칸 수. 계기판용이라 매 프레임 부르지 않는다 */
  function count() {
    const cells = W.cells;
    let n = 0;
    for (let i = 0; i < cells.length; i += 1) if (cells[i] !== EMPTY) n += 1;
    return n;
  }

  return {
    grid: W,
    get cols() {
      return cols;
    },
    get rows() {
      return rows;
    },
    /** 이번 스텝에 실제로 훑은 행 수. 최적화가 먹고 있는지 보는 창 */
    get activeRows() {
      return activeRows;
    },
    wake,
    reshape,
    clear,
    paint,
    line,
    step,
    count,

    destroy() {
      allocate(0, 0);
      cols = 0;
      rows = 0;
    },
  };
}
