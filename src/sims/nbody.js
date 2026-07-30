/**
 * N-body 중력.
 *
 * 2단계: 모든 쌍의 만유인력 + softening, 전진 오일러 적분.
 * 오일러는 매 스텝 에너지를 조금씩 더하므로 궤도가 서서히 바깥으로 벌어진다.
 * 이것을 눈으로 확인한 뒤 3단계에서 Verlet으로 교체한다.
 */

import { readValues } from '../core/config.js';

const TAU = Math.PI * 2;

export default function createNbody() {
  // 천체는 spawn에서 한 번만 만든다. 프레임 루프 안에서는 절대 새로 만들지 않는다
  const bodies = [];
  let w = 0;
  let h = 0;

  // 잔상 색 문자열을 매 프레임 만들면 GC가 프레임을 튀게 한다. 값이 바뀔 때만 다시 만든다
  let fadeAlpha = -1;
  let fadeString = '';
  function fadeColor(alpha) {
    if (alpha !== fadeAlpha) {
      fadeAlpha = alpha;
      fadeString = `rgba(13, 15, 20, ${alpha})`;
    }
    return fadeString;
  }

  const config = {
    G: {
      value: 200, min: 0, max: 600, step: 5,
      label: '중력 상수', hint: '올리면 강하게 끌려 궤도가 조여지고, 내리면 흩어져 날아간다',
    },
    bodyCount: {
      value: 120, min: 2, max: 500, step: 1,
      label: '천체 수', hint: '바꾸면 배치를 다시 만든다. 300 넘으면 느려질 수 있음',
    },
    centralMass: {
      value: 8000, min: 0, max: 40000, step: 100,
      label: '중심 질량', hint: '0이면 중심별 없이 서로만 끌어당긴다. 올리면 궤도가 빨라진다',
    },
    massMax: {
      value: 40, min: 2, max: 300, step: 1,
      label: '위성 질량 상한', hint: '올리면 무거운 위성이 섞여 서로를 흔든다',
    },
    softening: {
      value: 6, min: 0.5, max: 60, step: 0.5,
      label: 'softening', hint: '가까울 때 힘이 무한대로 튀는 것을 막는다. 내리면 튕겨 날아가는 일이 잦아진다',
    },
    diskSpread: {
      value: 0.42, min: 0.12, max: 0.5, step: 0.01,
      label: '원반 크기', hint: '위성이 퍼지는 반지름. 화면 짧은 변에 대한 비율',
    },
    timeScale: {
      value: 1.5, min: 0, max: 12, step: 0.1,
      label: '시간 배속',
      hint: '0이면 정지. 궤도 하나를 몇 스텝으로 쪼개는지가 이 값으로 정해져서, 올릴수록 적분 오차가 드러난다',
    },
    trailFade: {
      value: 0.12, min: 0.02, max: 1, step: 0.01,
      label: '궤적 잔상', hint: '내리면 꼬리가 길게 남고, 1이면 꼬리 없이 매 프레임 지운다',
    },
    sizeScale: {
      value: 1.2, min: 0.3, max: 4, step: 0.1,
      label: '크기 배율', hint: '질량은 그대로 두고 그리는 크기만 바꾼다',
    },
  };

  /**
   * 중심별 하나 + 원 궤도 위성들.
   * 접선 속도가 √(G·M/r)일 때 원 궤도가 된다. 무작위로 흩뿌리면 한 덩어리로
   * 뭉쳐버려서 궤도가 벌어지는지 아닌지를 볼 수가 없다.
   */
  function spawn(values) {
    bodies.length = 0;

    const cx = w / 2;
    const cy = h / 2;
    const outer = Math.min(w, h) * values.diskSpread;
    const inner = outer * 0.15;

    if (values.centralMass > 0) {
      bodies.push(makeBody(cx, cy, 0, 0, values.centralMass, 1));
    }

    const satellites = values.bodyCount - bodies.length;
    for (let i = 0; i < satellites; i += 1) {
      const angle = Math.random() * TAU;
      // 반지름을 균등하게 뽑으면 안쪽이 빽빽해진다. 제곱근을 씌워야 면적당 밀도가 고르다
      const r = inner + (outer - inner) * Math.sqrt(Math.random());

      // 무거운 천체는 드물고 가벼운 것이 많은 분포
      const t = Math.random() ** 2;
      const mass = 1 + t * (values.massMax - 1);

      const speed = Math.sqrt((values.G * values.centralMass) / r);
      bodies.push(
        makeBody(
          cx + Math.cos(angle) * r,
          cy + Math.sin(angle) * r,
          -Math.sin(angle) * speed, // 접선 방향
          Math.cos(angle) * speed,
          mass,
          t,
        ),
      );
    }

    // Verlet의 첫 스텝은 이미 계산된 가속도에서 출발해야 한다.
    // 여기서 안 채우면 첫 프레임만 가속도 0으로 직진한다
    accelerate(values.G, values.softening);
  }

  /** 모든 쌍의 가속도. 작용·반작용이 짝이라 j>i만 돌면 계산량이 절반이다 */
  function accelerate(G, softening) {
    const eps2 = softening * softening;
    const n = bodies.length;

    for (let i = 0; i < n; i += 1) {
      bodies[i].ax = 0;
      bodies[i].ay = 0;
    }

    for (let i = 0; i < n; i += 1) {
      const a = bodies[i];
      for (let j = i + 1; j < n; j += 1) {
        const b = bodies[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;

        // r² 대신 r² + ε². 거의 겹쳤을 때 분모가 0으로 가는 것을 막는다
        const d2 = dx * dx + dy * dy + eps2;
        // F = G·m₁·m₂/d², 이것을 질량으로 나눈 것이 가속도.
        // 방향 단위벡터(dx/√d2)까지 묶으면 G/(d2·√d2)
        const s = G / (d2 * Math.sqrt(d2));

        a.ax += s * b.mass * dx;
        a.ay += s * b.mass * dy;
        b.ax -= s * a.mass * dx;
        b.ay -= s * a.mass * dy;
      }
    }
  }

  return {
    name: 'N-body 중력',
    config,

    init(ctx, width, height) {
      w = width;
      h = height;
      // init은 값 객체를 받지 않으므로 선언에서 기본값을 뽑아 쓴다
      spawn(readValues(config));
    },

    update(dt, values) {
      const step = dt * values.timeScale;
      if (step <= 0) return;

      // Velocity Verlet.
      // 속도를 갱신할 때 "이번 스텝 시작의 가속도"와 "끝의 가속도"를 평균낸다.
      // 그래서 이전 가속도를 따로 들고 있어야 한다(oax/oay).
      // 계산량은 오일러와 같다 — accelerate는 여전히 스텝당 한 번이다.
      for (let i = 0; i < bodies.length; i += 1) {
        const b = bodies[i];
        b.x += b.vx * step + 0.5 * b.ax * step * step;
        b.y += b.vy * step + 0.5 * b.ay * step * step;
        b.oax = b.ax;
        b.oay = b.ay;
      }

      accelerate(values.G, values.softening);

      for (let i = 0; i < bodies.length; i += 1) {
        const b = bodies[i];
        b.vx += 0.5 * (b.oax + b.ax) * step;
        b.vy += 0.5 * (b.oay + b.ay) * step;
      }
    },

    render(ctx, values) {
      // 배경을 반투명으로 덮으면 이전 프레임이 서서히 어두워지면서 꼬리가 남는다.
      // 천체마다 좌표 히스토리를 들고 있는 것보다 훨씬 싸다
      ctx.fillStyle = fadeColor(values.trailFade);
      ctx.fillRect(0, 0, w, h);

      for (let i = 0; i < bodies.length; i += 1) {
        const b = bodies[i];
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r * values.sizeScale, 0, TAU);
        ctx.fillStyle = b.color;
        ctx.fill();
      }
    },

    resize(width, height) {
      w = width;
      h = height;
    },

    onConfigChange(key, value, values) {
      // 배치를 다시 만들어야 반영되는 것들. G나 softening은 진행 중인 궤도에
      // 바로 작용하는 편이 더 볼만해서 일부러 다시 만들지 않는다
      if (key === 'bodyCount' || key === 'centralMass' || key === 'massMax' || key === 'diskSpread') {
        spawn(values);
      }
    },

    destroy() {
      bodies.length = 0;
    },
  };
}

function makeBody(x, y, vx, vy, mass, t) {
  return {
    x,
    y,
    vx,
    vy,
    ax: 0,
    ay: 0,
    // Verlet은 이전 스텝의 가속도가 필요하다
    oax: 0,
    oay: 0,
    mass,
    // 면적 비례(√m)가 물리적으로는 맞지만, 중심별과 위성의 질량비가 수천 배라
    // 그러면 중심별이 안쪽 궤도를 통째로 덮어버린다. 세제곱근이 눈에 낫다
    r: Math.cbrt(mass) * 1.6,
    // 색 문자열은 여기서 한 번만 만든다. 매 프레임 만들면 GC가 프레임을 튀게 한다
    color: massColor(t),
  };
}

/** 가벼울수록 창백한 파랑, 무거울수록 따뜻한 노랑 */
function massColor(t) {
  const hue = 210 - t * 170;
  const light = 62 + t * 18;
  return `hsl(${hue.toFixed(0)} 80% ${light.toFixed(0)}%)`;
}
