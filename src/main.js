import './style.css';
import { createCanvas } from './core/canvas.js';
import { createLoop } from './core/loop.js';
import { readValues } from './core/config.js';
import createDummy from './sims/dummy.js';

const canvasEl = document.getElementById('canvas');
const tabbar = document.getElementById('tabbar');
const panel = document.getElementById('panel');

// 2단계: 더미 하나를 직접 붙인다. 4단계에서 tabs.js가 이 배선을 가져간다.
const sim = createDummy();
const values = readValues(sim.config);

const canvas = createCanvas(canvasEl, (w, h) => sim.resize?.(w, h));
const loop = createLoop((dt) => {
  sim.update(dt, values);
  sim.render(canvas.ctx, values);
});

sim.init(canvas.ctx, canvas.width, canvas.height);
loop.start();

// ---- 입력은 셸이 받아서 콜백으로 넘긴다. 시뮬레이션은 리스너를 직접 붙이지 않는다 ----

function forward(type, e) {
  const { x, y } = canvas.toLocal(e.clientX, e.clientY);
  sim.onPointer?.(type, x, y, e);
}

canvasEl.addEventListener('pointerdown', (e) => forward('down', e));
canvasEl.addEventListener('pointermove', (e) => forward('move', e));
canvasEl.addEventListener('pointerleave', (e) => forward('leave', e));
// up은 캔버스 밖에서 손을 떼도 잡아야 하므로 window에 건다
window.addEventListener('pointerup', (e) => forward('up', e));

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') {
    e.preventDefault();
    loop.toggle();
    return;
  }
  sim.onKey?.(e.key, e);
});

// ---- 자리표시자 (3·4단계에서 대체) ----

tabbar.innerHTML = `<button class="tab" aria-selected="true">${sim.name}</button>`;
panel.innerHTML = `
  <h2 class="panel-title">컨트롤</h2>
  <p class="panel-empty">3단계에서 슬라이더가 여기에 자동 생성됩니다.</p>
`;
