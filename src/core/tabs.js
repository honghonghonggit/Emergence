const STORAGE_KEY = 'emergence:tab';

/**
 * 탭 전환과 시뮬레이션 생명주기를 관리한다.
 *
 * 전환은 항상 "이전 것 destroy → 새 인스턴스 create → init" 순서로 통째로 간다.
 * 시뮬레이션을 재사용하지 않아야 상태가 모듈 스코프에 눌어붙지 않는다.
 */
export function createTabs({ root, entries, canvas, panel, loop }) {
  const buttons = new Map();
  let current = null;
  let currentId = null;
  let values = {};

  for (const entry of entries) {
    const button = document.createElement('button');
    button.className = 'tab';
    button.type = 'button';
    button.textContent = entry.name;
    button.setAttribute('aria-selected', 'false');
    button.addEventListener('click', () => select(entry.id));
    buttons.set(entry.id, button);
    root.append(button);
  }

  function select(id) {
    const entry = entries.find((e) => e.id === id);
    if (!entry || entry.id === currentId) return;

    // 정리가 먼저. 여기서 새는 것이 이 구조의 유일한 위험이라 순서를 지킨다
    loop.stop();
    current?.destroy?.();
    current = null;
    values = {};
    panel.clear();
    canvas.clear();

    for (const [key, button] of buttons) {
      button.setAttribute('aria-selected', String(key === id));
    }

    current = entry.create();
    values = panel.mount(current);
    currentId = entry.id;
    current.init(canvas.ctx, canvas.width, canvas.height);
    loop.start();

    remember(id);
  }

  return {
    /** 마지막으로 보던 탭으로 복원한다. 없어졌거나 처음이면 첫 번째 */
    restore() {
      const saved = recall();
      const exists = entries.some((e) => e.id === saved);
      select(exists ? saved : entries[0]?.id);
    },

    /** 루프가 매 프레임 부르는 지점. 시뮬레이션이 없으면 아무것도 하지 않는다 */
    frame(dt) {
      if (!current) return;
      current.update(dt, values);
      current.render(canvas.ctx, values);
    },

    resize(width, height) {
      current?.resize?.(width, height);
    },

    // 입력 콜백에도 현재 값 객체를 넘긴다. 던지는 속도나 R 초기화처럼
    // 입력 처리에 config가 필요한 경우가 있는데, 시뮬레이션이 값 객체를
    // 따로 보관하면 패널이 재사용하는 객체와 어긋날 수 있다
    pointer(type, x, y, event) {
      current?.onPointer?.(type, x, y, event, values);
    },

    // 휠은 캔버스 위에서만 온다. delta는 셸이 픽셀 단위로 정규화해서 넘긴다
    wheel(delta, x, y, event) {
      current?.onWheel?.(delta, x, y, event, values);
    },

    key(key, event) {
      current?.onKey?.(key, event, values);
    },

    destroy() {
      loop.stop();
      current?.destroy?.();
      current = null;
      currentId = null;
    },
  };
}

// localStorage는 시크릿 모드나 저장 차단 설정에서 던진다. 탭 기억은 없어도 되는 기능이라 삼킨다
function remember(id) {
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    /* 무시 */
  }
}

function recall() {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}
