/**
 * Gray-Scott 반응확산의 상태와 갱신.
 *
 *   A' = A + (Da·∇²A - A·B² + f·(1-A)) · dt
 *   B' = B + (Db·∇²B + A·B² - (k+f)·B) · dt
 *
 * DOM을 모른다. 렌더링과 떼어두면 node로 바로 돌려서
 * "패턴이 나오는가"를 브라우저 없이 숫자로 확인할 수 있다.
 */

// 라플라시안 커널. 대각선까지 넣어야 무늬가 격자축을 따라 네모나게 자라지 않는다
const ORTHO = 0.2;
const DIAG = 0.05;

export function createField() {
  let cols = 0;
  let rows = 0;

  // 더블 버퍼. 한 배열에서 읽으며 쓰면 이미 갱신된 이웃과 아직 아닌 이웃을 섞어 읽는다
  let a = new Float32Array(0);
  let b = new Float32Array(0);
  let a2 = new Float32Array(0);
  let b2 = new Float32Array(0);

  // 가장자리는 반대편으로 이어 붙인다(토러스). 무늬가 화면 끝에서 잘리지 않고 넘어간다.
  // 안쪽 루프에서 x===0 같은 분기를 없애려고 이웃 인덱스를 미리 구워둔다
  let xl = new Int32Array(0);
  let xr = new Int32Array(0);

  // 렌더러에 넘길 창구. 프레임마다 객체를 만들지 않으려고 하나를 재사용한다
  const F = { cols: 0, rows: 0, a, b };

  function reshape(c, r) {
    if (c === cols && r === rows) return;
    cols = c;
    rows = r;
    const n = c * r;
    a = new Float32Array(n);
    b = new Float32Array(n);
    a2 = new Float32Array(n);
    b2 = new Float32Array(n);
    xl = new Int32Array(c);
    xr = new Int32Array(c);
    for (let x = 0; x < c; x += 1) {
      xl[x] = x === 0 ? c - 1 : x - 1;
      xr[x] = x === c - 1 ? 0 : x + 1;
    }
    F.cols = c;
    F.rows = r;
    F.a = a;
    F.b = b;
  }

  /** 전체를 A=1, B=0으로 채우고 가운데 사각형에만 B를 넣는다. B가 없으면 아무 일도 안 일어난다 */
  function seed(v) {
    a.fill(1);
    b.fill(0);
    a2.fill(1);
    b2.fill(0);
    const half = Math.max(1, (v.seedSize / 2) | 0);
    const cx = cols >> 1;
    const cy = rows >> 1;
    for (let y = cy - half; y <= cy + half; y += 1) {
      if (y < 0 || y >= rows) continue;
      for (let x = cx - half; x <= cx + half; x += 1) {
        if (x < 0 || x >= cols) continue;
        const i = y * cols + x;
        a[i] = 0;
        b[i] = 1;
      }
    }
  }

  function step(v) {
    const dA = v.dA;
    const dB = v.dB;
    const feed = v.feed;
    const kill = v.kill;
    const dt = v.dt;
    const kf = kill + feed;

    for (let y = 0; y < rows; y += 1) {
      const yc = y * cols;
      const yu = (y === 0 ? rows - 1 : y - 1) * cols;
      const yd = (y === rows - 1 ? 0 : y + 1) * cols;

      for (let x = 0; x < cols; x += 1) {
        const l = xl[x];
        const r = xr[x];
        const i = yc + x;
        const av = a[i];
        const bv = b[i];

        const la =
          ORTHO * (a[yc + l] + a[yc + r] + a[yu + x] + a[yd + x]) +
          DIAG * (a[yu + l] + a[yu + r] + a[yd + l] + a[yd + r]) -
          av;
        const lb =
          ORTHO * (b[yc + l] + b[yc + r] + b[yu + x] + b[yd + x]) +
          DIAG * (b[yu + l] + b[yu + r] + b[yd + l] + b[yd + r]) -
          bv;

        // A·B². 두 식에 같은 값이 부호만 바꿔 들어간다. A가 준 만큼 B가 정확히 받는다
        const abb = av * bv * bv;

        const ra = av + (dA * la - abb + feed * (1 - av)) * dt;
        const rb = bv + (dB * lb + abb - kf * bv) * dt;

        // 농도는 0~1을 벗어날 수 없다. 한 칸이라도 튀면 다음 스텝에 이웃으로 번져 전체가 NaN이 된다
        a2[i] = ra < 0 ? 0 : ra > 1 ? 1 : ra;
        b2[i] = rb < 0 ? 0 : rb > 1 ? 1 : rb;
      }
    }

    const ta = a;
    const tb = b;
    a = a2;
    b = b2;
    a2 = ta;
    b2 = tb;
    F.a = a;
    F.b = b;
  }

  /**
   * 원 하나를 찍는다. 뿌리기는 A=0,B=1로, 지우기는 A=1,B=0으로 끌어당긴다.
   * 씨앗과 같은 상태를 손으로 놓는 것이라 새 규칙이 필요 없다.
   *
   * 가장자리를 딱 잘라 칠하면 원의 계단이 그대로 무늬의 씨앗이 되어
   * 붓 자국이 몇 분 뒤까지 남는다. 중심에서 멀수록 약하게 섞는다.
   */
  function paint(cx, cy, radius, strength, erase) {
    const ta = erase ? 1 : 0;
    const tb = erase ? 0 : 1;
    const r = Math.max(1, radius);
    const x0 = Math.max(0, Math.ceil(cx - r));
    const x1 = Math.min(cols - 1, Math.floor(cx + r));
    const y0 = Math.max(0, Math.ceil(cy - r));
    const y1 = Math.min(rows - 1, Math.floor(cy + r));

    for (let y = y0; y <= y1; y += 1) {
      const dy = y - cy;
      for (let x = x0; x <= x1; x += 1) {
        const dx = x - cx;
        const d = Math.sqrt(dx * dx + dy * dy) / r;
        if (d > 1) continue;
        const t = strength * (1 - d * d);
        const i = y * cols + x;
        a[i] += (ta - a[i]) * t;
        b[i] += (tb - b[i]) * t;
      }
    }
  }

  /** 마우스가 빠르게 지나가면 프레임 사이가 비어 점선이 된다. 사이를 채워 긋는다 */
  function line(x0, y0, x1, y1, radius, strength, erase) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dist = Math.hypot(dx, dy);
    const steps = Math.max(1, Math.ceil(dist / Math.max(1, radius * 0.4)));
    for (let s = 1; s <= steps; s += 1) {
      const u = s / steps;
      paint(x0 + dx * u, y0 + dy * u, radius, strength, erase);
    }
  }

  /** 계기판용. 색이 켜지기 시작하는 값을 넘은 칸의 수 */
  function count(threshold) {
    let n = 0;
    for (let i = 0; i < b.length; i += 1) if (b[i] > threshold) n += 1;
    return n;
  }

  return {
    grid: F,
    get cols() {
      return cols;
    },
    get rows() {
      return rows;
    },
    reshape,
    seed,
    paint,
    line,
    step,
    count,
    destroy() {
      a = new Float32Array(0);
      b = new Float32Array(0);
      a2 = new Float32Array(0);
      b2 = new Float32Array(0);
      xl = new Int32Array(0);
      xr = new Int32Array(0);
      cols = 0;
      rows = 0;
      F.cols = 0;
      F.rows = 0;
      F.a = a;
      F.b = b;
    },
  };
}
