/**
 * N-body 중력.
 *
 * 1단계: 물리 없이 천체 배열만 만들어 그린다.
 * 질량에 비례하는 크기와 색으로 흩어져 있어야 한다.
 */

const TAU = Math.PI * 2;

export default function createNbody() {
  // 천체는 init에서 한 번만 만든다. 프레임 루프 안에서는 절대 새로 만들지 않는다
  const bodies = [];
  let w = 0;
  let h = 0;

  const config = {
    bodyCount: {
      value: 120, min: 2, max: 500, step: 1,
      label: '천체 수', hint: '늘리면 배치가 조밀해진다. 300 넘으면 느려질 수 있음',
    },
    massMax: {
      value: 40, min: 2, max: 300, step: 1,
      label: '질량 상한', hint: '올리면 아주 무거운 천체가 섞여 크기 차이가 커진다',
    },
    sizeScale: {
      value: 1.2, min: 0.3, max: 4, step: 0.1,
      label: '크기 배율', hint: '질량은 그대로 두고 그리는 크기만 바꾼다',
    },
  };

  function spawn(count, massMax) {
    bodies.length = 0;
    for (let i = 0; i < count; i += 1) {
      bodies.push(makeBody(w, h, massMax));
    }
  }

  return {
    name: 'N-body 중력',
    config,

    init(ctx, width, height) {
      w = width;
      h = height;
      spawn(config.bodyCount.value, config.massMax.value);
    },

    update(dt, values) {
      // 2단계에서 중력이 들어온다. 지금은 정지 화면
    },

    render(ctx, values) {
      ctx.fillStyle = '#0d0f14';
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
      // 천체 수와 질량 상한은 배열을 다시 만들어야 반영된다. 크기 배율은 그릴 때만 쓰므로 제외
      if (key === 'bodyCount' || key === 'massMax') {
        spawn(values.bodyCount, values.massMax);
      }
    },

    destroy() {
      bodies.length = 0;
    },
  };
}

function makeBody(w, h, massMax) {
  // 제곱하면 작은 값 쪽으로 쏠린다. 무거운 천체는 드물고 가벼운 것이 많은 분포
  const t = Math.random() ** 2;
  const mass = 1 + t * (massMax - 1);

  return {
    x: Math.random() * w,
    y: Math.random() * h,
    vx: 0,
    vy: 0,
    ax: 0,
    ay: 0,
    mass,
    // 2D에서는 면적이 질량에 비례해야 눈에 자연스럽다
    r: Math.sqrt(mass),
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
