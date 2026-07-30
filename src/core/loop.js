/**
 * 프레임 루프. rAF 핸들은 여기서만 소유한다.
 *
 * 시뮬레이션이 rAF를 직접 잡지 않으므로, 탭을 떠날 때 정리에 실패할 여지가 없다.
 */
const MAX_DT = 1 / 20; // 탭 복귀 직후 큰 dt가 들어오면 물리가 폭발한다. 초당 20프레임분에서 자른다

export function createLoop(step) {
  let handle = 0;
  let last = 0;
  let running = false;

  function frame(now) {
    handle = requestAnimationFrame(frame);

    const dt = Math.min((now - last) / 1000, MAX_DT);
    last = now;

    step(dt);
  }

  return {
    get running() {
      return running;
    },

    start() {
      if (running) return;
      running = true;
      last = performance.now();
      handle = requestAnimationFrame(frame);
    },

    stop() {
      if (!running) return;
      running = false;
      cancelAnimationFrame(handle);
      handle = 0;
    },

    toggle() {
      if (running) this.stop();
      else this.start();
    },
  };
}
