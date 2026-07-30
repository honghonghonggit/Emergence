/**
 * 캔버스의 CSS 크기와 백버퍼 크기를 분리해서 관리한다.
 *
 * 시뮬레이션에는 항상 CSS 픽셀 기준 width/height만 알려준다.
 * DPR 배율은 setTransform으로 한 번만 걸어두므로, 시뮬레이션은
 * 고해상도 화면인지 신경 쓰지 않고 좌표를 그대로 쓰면 된다.
 */
export function createCanvas(el, onResize) {
  const ctx = el.getContext('2d');

  let width = 0;
  let height = 0;
  let dpr = 1;

  function apply() {
    const rect = el.getBoundingClientRect();
    // 0으로 떨어지면 이후 나눗셈이 전부 깨지므로 최소 1은 보장한다
    const nextW = Math.max(1, Math.round(rect.width));
    const nextH = Math.max(1, Math.round(rect.height));
    const nextDpr = Math.min(window.devicePixelRatio || 1, 2); // 3배 이상은 채우기 비용만 커진다

    if (nextW === width && nextH === height && nextDpr === dpr) return false;

    width = nextW;
    height = nextH;
    dpr = nextDpr;

    el.width = Math.round(width * dpr);
    el.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return true;
  }

  // ResizeObserver는 창 리사이즈뿐 아니라 패널 폭 변경 같은 레이아웃 변화도 잡는다
  const observer = new ResizeObserver(() => {
    if (apply()) onResize?.(width, height);
  });
  observer.observe(el);

  apply();

  return {
    ctx,
    get width() {
      return width;
    },
    get height() {
      return height;
    },

    /** 포인터 이벤트의 화면 좌표를 캔버스 CSS 좌표로 옮긴다 */
    toLocal(clientX, clientY) {
      const rect = el.getBoundingClientRect();
      return { x: clientX - rect.left, y: clientY - rect.top };
    },

    clear(color) {
      if (color) {
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, width, height);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    },

    destroy() {
      observer.disconnect();
    },
  };
}
