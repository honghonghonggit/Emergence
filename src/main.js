import './style.css';
import { createCanvas } from './core/canvas.js';
import { createLoop } from './core/loop.js';
import { createPanel } from './core/panel.js';
import { createTabs } from './core/tabs.js';
import { sims } from './sims/registry.js';

const canvasEl = document.getElementById('canvas');

const canvas = createCanvas(canvasEl, (w, h) => tabs.resize(w, h));
const panel = createPanel(document.getElementById('panel'));

// 아래 두 콜백은 rAF/이벤트로 나중에 불리므로, 그 시점엔 tabs가 이미 만들어져 있다
const loop = createLoop((dt) => tabs.frame(dt));

const tabs = createTabs({
  root: document.getElementById('tabbar'),
  entries: sims,
  canvas,
  panel,
  loop,
});

tabs.restore();

// ---- 입력은 셸이 받아서 콜백으로 넘긴다. 시뮬레이션은 리스너를 직접 붙이지 않는다 ----

function forward(type, e) {
  const { x, y } = canvas.toLocal(e.clientX, e.clientY);
  tabs.pointer(type, x, y, e);
}

canvasEl.addEventListener('pointerdown', (e) => forward('down', e));
// 우클릭을 시뮬레이션이 쓰려면 브라우저 기본 메뉴를 막아야 한다
canvasEl.addEventListener('contextmenu', (e) => e.preventDefault());
canvasEl.addEventListener('pointermove', (e) => forward('move', e));
canvasEl.addEventListener('pointerleave', (e) => forward('leave', e));
// up은 캔버스 밖에서 손을 떼도 잡아야 하므로 window에 건다
window.addEventListener('pointerup', (e) => forward('up', e));

// deltaY의 단위는 브라우저·설정에 따라 픽셀/줄/페이지로 달라진다.
// 시뮬레이션마다 이걸 따지게 두면 안 되므로 셸에서 픽셀로 맞춰 넘긴다
const WHEEL_UNIT = [1, 16, 100];
canvasEl.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault(); // 캔버스 위에서 굴릴 때 페이지가 스크롤되면 안 된다
    const { x, y } = canvas.toLocal(e.clientX, e.clientY);
    tabs.wheel(e.deltaY * (WHEEL_UNIT[e.deltaMode] ?? 1), x, y, e);
  },
  { passive: false }, // preventDefault를 쓰려면 passive가 아니어야 한다
);

// F는 캔버스만 전체화면으로 만든다. 패널까지 같이 띄우면 틀어놓고 볼 때 방해가 된다.
// 셸 기능이므로 시뮬레이션에 넘기기 전에 가로챈다 (나가는 건 F나 Esc)
function toggleFullscreen() {
  const stage = document.getElementById('stage');
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  // 사용자 제스처 밖에서 부르면 거부된다. keydown 안이라 통과하지만 실패해도 할 게 없다
  else stage.requestFullscreen?.().catch(() => {});
}

window.addEventListener('keydown', (e) => {
  // 패널 컨트롤을 키보드로 조작하는 중이면 그 키는 시뮬레이션 것이 아니다
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;

  if (e.code === 'Space') {
    e.preventDefault();
    loop.toggle();
    return;
  }
  if (e.key === 'f' || e.key === 'F') {
    toggleFullscreen();
    return;
  }
  tabs.key(e.key, e);
});
