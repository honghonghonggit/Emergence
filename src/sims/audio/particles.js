/**
 * 3단계 — 소리가 힘의 출처인 입자계.
 *
 * N-body의 입자와 구조는 같다. 위치·속도를 갖고 매 프레임 가속도를 받아 적분한다.
 * 다른 것은 힘이 어디서 오느냐다. N-body는 다른 천체가 당겼고, 여기서는 소리가 민다.
 *
 * 입자를 밴드에 고정하지 않는 것이 핵심이다. 고정하면 그냥 원형 막대그래프가 된다.
 * 입자는 각도 방향으로 자유롭게 흘러 다니고, **지금 자기가 있는 각도**의 밴드 값을
 * 반지름 목표로 삼는다. 그래서 모양은 그려지는 게 아니라 흐르다가 생긴다.
 *
 * 천체 수가 수천 개라 객체 배열 대신 typed array를 쓴다.
 * 입자 하나가 객체면 3000개의 참조를 GC가 매번 훑는다.
 */

const TAU = Math.PI * 2;

export function createParticles() {
  let n = 0;
  let px = new Float32Array(0);
  let py = new Float32Array(0);
  let vx = new Float32Array(0);
  let vy = new Float32Array(0);
  let seed = new Float32Array(0); // 입자마다 다른 위상. 전부 같이 움직이면 덩어리로 보인다
  let tint = new Float32Array(0); // 지금 이 입자가 속한 밴드 위치 0~1. 렌더러가 색으로 쓴다
  let load = new Float32Array(0); // 지금 이 입자가 받는 밴드 세기. 크기와 밝기로 쓴다

  // 포인터 상호작용. 프레임 루프에서 객체를 만들지 않으려고 하나를 재사용한다
  const pointer = { active: false, x: 0, y: 0, pull: false };

  function spawn(count, w, h, v) {
    n = count;
    if (px.length !== count) {
      px = new Float32Array(count);
      py = new Float32Array(count);
      vx = new Float32Array(count);
      vy = new Float32Array(count);
      seed = new Float32Array(count);
      tint = new Float32Array(count);
      load = new Float32Array(count);
    }

    const cx = w / 2;
    const cy = h / 2;
    const r0 = Math.min(w, h) * v.ringRadius;

    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * TAU;
      // 처음부터 완벽한 원이면 첫 프레임이 심심하다. 반지름을 조금 흩어둔다
      const r = r0 * (0.75 + Math.random() * 0.5);
      px[i] = cx + Math.cos(a) * r;
      py[i] = cy + Math.sin(a) * r;
      vx[i] = 0;
      vy[i] = 0;
      seed[i] = Math.random();
      tint[i] = 0;
      load[i] = 0;
    }
  }

  return {
    pointer,
    get count() {
      return n;
    },
    get px() {
      return px;
    },
    get py() {
      return py;
    },
    get vx() {
      return vx;
    },
    get vy() {
      return vy;
    },
    get tint() {
      return tint;
    },
    get load() {
      return load;
    },

    spawn,

    /**
     * a는 analysis.out. v는 config 값 객체.
     * 이 함수 안에서 객체를 새로 만들지 않는다 — 나눗셈과 pow도 루프 밖으로 뺐다.
     */
    update(dt, a, v, w, h) {
      if (n === 0 || dt <= 0) return;

      const cx = w / 2;
      const cy = h / 2;
      const min = Math.min(w, h);
      const base = min * v.ringRadius;
      const spread = min * v.ringSpread;

      const bands = a.bands;
      const bandN = a.count;
      if (bandN === 0) return;

      // pow는 입자마다 부르면 안 된다. 프레임당 한 번이면 충분하다
      const damp = Math.pow(v.damping, dt * 60);
      const stiff = v.stiffness;
      const swirl = v.swirl * (0.25 + a.mid) * min * 0.01;
      const kick = a.beat ? v.beatKick * min * 0.01 : 0;
      const jitter = a.high * v.jitter * min * 0.01;
      const fold = v.spectrumWrap === 'fold';

      const pr = min * v.pointerRadius;
      const pr2 = pr * pr;
      const pf = pointer.active ? v.pointerForce * (pointer.pull ? -1 : 1) * min * 0.01 : 0;

      for (let i = 0; i < n; i += 1) {
        let dx = px[i] - cx;
        let dy = py[i] - cy;
        let r = Math.sqrt(dx * dx + dy * dy);

        // 정확히 중심에 놓이면 방향이 없어서 0으로 나눈다. 아무 방향이나 준다.
        // dx를 1로 두면 안 된다 — 아래에서 dx/r을 하므로 ux가 1000이 되어
        // 힘이 1000배로 걸리고 입자가 화면 밖으로 쏘아진다. dx도 r과 같은 크기여야 한다
        if (r < 0.001) {
          dx = 0.001;
          dy = 0;
          r = 0.001;
        }
        const ux = dx / r;
        const uy = dy / r;

        // 각도를 0~1로. 접으면 왼쪽이 저역, 오른쪽이 고역이고 위아래가 대칭이다.
        // 접지 않으면 한 바퀴에 스펙트럼 전체가 한 번 들어간다
        const t = (Math.atan2(dy, dx) + Math.PI) / TAU;
        const f = fold ? (t < 0.5 ? t * 2 : (1 - t) * 2) : t;

        let b = (f * bandN) | 0;
        if (b >= bandN) b = bandN - 1;
        const level = bands[b];
        tint[i] = f;
        load[i] = level;

        // 반지름 용수철. 목표는 "지금 각도의 밴드 세기"가 정한다
        const target = base + level * spread;
        let ax = ux * (target - r) * stiff;
        let ay = uy * (target - r) * stiff;

        // 접선 방향 흐름. 중역이 셀수록 빨리 돈다
        ax += -uy * swirl;
        ay += ux * swirl;

        // 고역은 반짝임이다. 방향 없이 흔든다
        if (jitter > 0) {
          ax += (Math.random() - 0.5) * jitter;
          ay += (Math.random() - 0.5) * jitter;
        }

        // 포인터는 가속도가 아니라 거리에 반비례하는 밀기다. 가까울수록 세게
        if (pf !== 0) {
          const qx = px[i] - pointer.x;
          const qy = py[i] - pointer.y;
          const q2 = qx * qx + qy * qy;
          if (q2 < pr2) {
            const q = Math.sqrt(q2) + 1;
            const s = (pf * (1 - q / pr)) / q;
            ax += qx * s;
            ay += qy * s;
          }
        }

        let nvx = (vx[i] + ax * dt) * damp;
        let nvy = (vy[i] + ay * dt) * damp;

        // 비트는 힘이 아니라 속도에 바로 꽂는다. 가속도로 주면 한 프레임 늦고 뭉개진다
        if (kick > 0) {
          const s = kick * (0.6 + seed[i] * 0.8);
          nvx += ux * s;
          nvy += uy * s;
        }

        vx[i] = nvx;
        vy[i] = nvy;
        px[i] += nvx * dt;
        py[i] += nvy * dt;
      }
    },

    /** 창 크기가 바뀌면 비율을 유지한 채 옮긴다. 다시 뿌리면 꼬리가 끊겨 보인다 */
    rescale(ow, oh, w, h) {
      if (ow <= 0 || oh <= 0) return;
      const sx = w / ow;
      const sy = h / oh;
      for (let i = 0; i < n; i += 1) {
        px[i] *= sx;
        py[i] *= sy;
      }
    },

    destroy() {
      n = 0;
      px = new Float32Array(0);
      py = new Float32Array(0);
      vx = new Float32Array(0);
      vy = new Float32Array(0);
      seed = new Float32Array(0);
      tint = new Float32Array(0);
      load = new Float32Array(0);
      pointer.active = false;
    },
  };
}
