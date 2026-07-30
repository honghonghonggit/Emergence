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

window.addEventListener('keydown', (e) => {
  // 패널 컨트롤을 키보드로 조작하는 중이면 그 키는 시뮬레이션 것이 아니다
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;

  if (e.code === 'Space') {
    e.preventDefault();
    loop.toggle();
    return;
  }
  tabs.key(e.key, e);
});
