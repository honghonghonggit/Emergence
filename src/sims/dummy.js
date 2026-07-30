/**
 * 셸 동작 확인용 더미. 원 하나가 벽에 튕기며 돌아다닌다.
 *
 * 시뮬레이션 모듈은 객체가 아니라 "객체를 만들어 반환하는 함수"를 export 한다.
 * 탭을 다시 열 때마다 새 인스턴스를 만들어야 모듈 스코프에 상태가 눌어붙지 않는다.
 */

// 정리 누수 확인용 계수기. 만든 수와 살아있는 수를 화면에 띄운다.
// live가 1을 넘으면 destroy가 안 불린 것이다.
let created = 0;
let live = 0;

export default function createDummy({ name = '더미', color = '#6ea8ff' } = {}) {
  // 방향(단위벡터)과 속력을 나눠서 들고 있어야 speed 슬라이더가 즉시 반영된다
  let x = 0;
  let y = 0;
  let dx = 0;
  let dy = 0;
  let w = 0;
  let h = 0;
  let dragging = false;
  let elapsed = 0;

  const serial = ++created;
  live += 1;

  // 매 프레임 문자열을 새로 만들면 GC가 프레임을 튀게 한다. 1초 단위로만 다시 만든다
  let stamp = '';
  let stampSecond = -1;

  return {
    name,

    config: {
      speed: {
        value: 220, min: 0, max: 900, step: 10,
        label: '속도', hint: '0이면 멈춤. 높일수록 벽에 자주 부딪힘',
      },
      radius: {
        value: 40, min: 4, max: 200, step: 1,
        label: '반지름', hint: '키우면 튕길 공간이 줄어 진동이 빨라 보임',
      },
    },

    init(ctx, width, height) {
      w = width;
      h = height;
      x = width / 2;
      y = height / 2;
      dragging = false;
      elapsed = 0;

      const angle = Math.random() * Math.PI * 2;
      dx = Math.cos(angle);
      dy = Math.sin(angle);
    },

    update(dt, config) {
      elapsed += dt;

      const r = config.radius;

      x += dx * config.speed * dt;
      y += dy * config.speed * dt;

      // 벽 밖으로 나간 만큼 되밀어 넣는다. 위치를 고정하지 않으면
      // 반지름을 키운 순간 벽에 파묻혀 방향이 매 프레임 뒤집힌다
      if (2 * r >= w) {
        // 원이 화면보다 넓으면 양쪽 벽에 동시에 걸려 매 프레임 덜덜 떨린다. 가운데 고정
        x = w / 2;
      } else if (x < r) {
        x = r;
        dx = Math.abs(dx);
      } else if (x > w - r) {
        x = w - r;
        dx = -Math.abs(dx);
      }

      if (2 * r >= h) {
        y = h / 2;
      } else if (y < r) {
        y = r;
        dy = Math.abs(dy);
      } else if (y > h - r) {
        y = h - r;
        dy = -Math.abs(dy);
      }
    },

    render(ctx, config) {
      ctx.fillStyle = '#0d0f14';
      ctx.fillRect(0, 0, w, h);

      ctx.beginPath();
      ctx.arc(x, y, config.radius, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();

      const second = Math.floor(elapsed);
      if (second !== stampSecond) {
        stampSecond = second;
        stamp = `${name} · 생성 #${serial} · 살아있음 ${live} · ${second}s`;
      }
      ctx.fillStyle = '#7d8598';
      ctx.font = '12px system-ui, sans-serif';
      ctx.fillText(stamp, 12, 22);
    },

    resize(width, height) {
      w = width;
      h = height;
    },

    onPointer(type, px, py) {
      // 셸의 포인터 배선이 살아있는지 눈으로 확인하려고 넣어둔 동작
      if (type === 'down') dragging = true;
      else if (type === 'up' || type === 'leave') dragging = false;

      if (dragging) {
        x = px;
        y = py;
      }
    },

    destroy() {
      live -= 1;
    },
  };
}
