/**
 * N-body 중력.
 *
 * 모든 쌍의 만유인력을 Velocity Verlet으로 적분한다. O(N²)라 천체 수가 늘면 느려진다.
 * 궤적은 좌표 히스토리 대신 배경을 반투명으로 덮어서 만든다.
 */

import { readValues } from '../../core/config.js';
import { settings } from './settings.js';
import { buildPreset } from './presets.js';
import { createRenderer } from './render.js';

export default function createNbody() {
  const renderer = createRenderer();

  // 드래그 상태를 객체 하나에 담아 재사용한다. 매 프레임 렌더러에 넘기므로
  // 여기서 객체를 새로 만들면 프레임 루프에서 할당이 생긴다
  const drag = { active: false, x: 0, y: 0, toX: 0, toY: 0 };

  // 천체는 spawn에서 한 번만 만든다. 프레임 루프 안에서는 절대 새로 만들지 않는다
  const bodies = [];
  let w = 0;
  let h = 0;

  function spawn(values) {
    bodies.length = 0;
    const specs = buildPreset(values.preset, w, h, values);
    for (let i = 0; i < specs.length; i += 1) {
      const s = specs[i];
      bodies.push(makeBody(s.x, s.y, s.vx, s.vy, s.mass, s.t));
    }

    // Verlet의 첫 스텝은 이미 계산된 가속도에서 출발해야 한다.
    // 여기서 안 채우면 첫 프레임만 가속도 0으로 직진한다
    accelerate(values.G, values.softening);

    // 이전 배치의 꼬리가 남아 있으면 새 궤도와 섞여 보인다
    renderer.clearTrail();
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

  /** 클릭 지점에서 가장 가까운 천체. 반지름에 여유를 둬서 작은 점도 집을 수 있게 한다 */
  function pickBody(px, py, sizeScale) {
    let best = -1;
    let bestD2 = Infinity;
    for (let i = 0; i < bodies.length; i += 1) {
      const b = bodies[i];
      const dx = b.x - px;
      const dy = b.y - py;
      const d2 = dx * dx + dy * dy;
      const reach = b.r * sizeScale + 12;
      if (d2 < reach * reach && d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
    return best;
  }

  return {
    name: 'N-body 중력',
    config: settings,

    init(ctx, width, height) {
      w = width;
      h = height;
      // init은 값 객체를 받지 않으므로 선언에서 기본값을 뽑아 쓴다
      spawn(readValues(settings));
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
      renderer.render(ctx, w, h, bodies, values, drag);
    },

    resize(width, height) {
      w = width;
      h = height;
    },

    onConfigChange(key, value, values) {
      // 배치를 다시 만들어야 반영되는 것들. G나 softening은 진행 중인 궤도에
      // 바로 작용하는 편이 더 볼만해서 일부러 다시 만들지 않는다
      if (
        key === 'preset' ||
        key === 'bodyCount' ||
        key === 'centralMass' ||
        key === 'massMax' ||
        key === 'diskSpread'
      ) {
        spawn(values);
      }
    },

    onPointer(type, x, y, event, values) {
      // 우클릭은 근처 천체 삭제
      if (type === 'down' && event.button === 2) {
        const hit = pickBody(x, y, values.sizeScale);
        if (hit >= 0) bodies.splice(hit, 1);
        return;
      }

      if (type === 'down' && event.button === 0) {
        drag.active = true;
        drag.x = x;
        drag.y = y;
        drag.toX = x;
        drag.toY = y;
        return;
      }

      if (!drag.active) return;

      if (type === 'move') {
        drag.toX = x;
        drag.toY = y;
        return;
      }

      // leave에서는 던지지 않는다. up은 window에서 받으므로 캔버스 밖에서 놓아도 들어온다
      if (type === 'up') {
        drag.active = false;
        // 드래그 방향이 곧 초기 속도 방향. 길이가 속력이 된다
        bodies.push(
          makeBody(
            drag.x,
            drag.y,
            (drag.toX - drag.x) * values.throwSpeed,
            (drag.toY - drag.y) * values.throwSpeed,
            values.throwMass,
            1,
          ),
        );
        accelerate(values.G, values.softening);
      }
    },

    onKey(key, event, values) {
      if (key === 'r' || key === 'R') spawn(values);
    },

    destroy() {
      bodies.length = 0;
      renderer.destroy();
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
    // 렌더러가 발광 스프라이트를 고르는 데 쓴다
    t,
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
