/**
 * 폴링 샌드.
 *
 *   materials.js 물질 표 (성질과 색)
 *   world.js     격자 상태와 순회. DOM을 모른다
 *   rules.js     칸 하나가 한 스텝에 하는 일
 *   render.js    ImageData → 오프스크린 → drawImage
 *
 * 이 파일은 넷을 잇고, 프레임(가변)과 스텝(고정)의 시간 차이를 흡수한다.
 */

import { readValues } from '../../core/config.js';
import { settings } from './settings.js';
import { createWorld } from './world.js';
import { createRenderer } from './render.js';
import { drawHud } from './hud.js';
import { EMPTY, NAMES } from './materials.js';

// 한 프레임에 이만큼까지만 따라잡는다. 느려졌을 때 밀린 스텝을 다 돌면 더 느려지고,
// 그 다음 프레임엔 더 많이 밀리는 악순환이 된다
const MAX_STEPS = 4;

// 채운 칸 세기는 격자 전체를 훑는다. 계기판 숫자 하나 때문에 매 프레임 할 일은 아니다
const COUNT_EVERY = 20;

export default function createSand() {
  const world = createWorld();
  const renderer = createRenderer();

  let w = 0;
  let h = 0;
  let scale = 1;
  let acc = 0;
  let frame = 0;

  // 프레임 루프 안에서 객체를 만들지 않으려고 하나를 재사용한다
  const p = { active: false, erase: false, x: 0, y: 0, px: 0, py: 0 };
  const info = { cols: 0, rows: 0, filled: 0, activeRows: 0, updateMs: 0, steps: 0, brush: 0 };

  function fit() {
    world.reshape(Math.max(1, Math.ceil(w / scale)), Math.max(1, Math.ceil(h / scale)));
  }

  return {
    name: '폴링 샌드',
    config: settings,

    init(ctx, width, height) {
      w = width;
      h = height;
      // init은 값 객체를 받지 않으므로 선언에서 기본값을 뽑아 쓴다
      scale = readValues(settings).gridScale;
      fit();
    },

    update(dt, v) {
      // 칠하기는 프레임당 한 번이면 된다. 스텝마다 칠하면 갱신 속도를 올릴 때 같이 쏟아진다
      if (p.active) {
        const mat = p.erase ? EMPTY : Number(v.material);
        world.line(p.px / scale, p.py / scale, p.x / scale, p.y / scale, v.brushSize, mat, v.brushFlow, v);
        p.px = p.x;
        p.py = p.y;
      }

      // 셀룰러 오토마타는 스텝 단위로 도는 것이지 초 단위로 도는 것이 아니다.
      // dt를 그대로 쓰면 144Hz 화면에서 모래가 2.4배 빨리 떨어진다
      const stepDt = 1 / v.simSpeed;
      acc = Math.min(acc + dt, 0.25); // 탭 복귀 후 몇 초치가 한꺼번에 밀려오는 걸 막는다
      let steps = 0;
      const t0 = performance.now();
      while (acc >= stepDt && steps < MAX_STEPS) {
        acc -= stepDt;
        world.step(v);
        steps += 1;
      }

      // 성능은 추측하지 말고 재서 고친다. 계기판에 띄우려고 이동평균으로 눌러둔다
      info.updateMs += (performance.now() - t0 - info.updateMs) * 0.1;
      info.steps = steps;
      info.activeRows = world.activeRows;
      info.cols = world.cols;
      info.rows = world.rows;
      info.brush = v.brushSize;
      frame += 1;
      if (frame % COUNT_EVERY === 0) info.filled = world.count();
    },

    render(ctx, v) {
      renderer.render(ctx, world.grid, w, h);
      if (v.showHud) drawHud(ctx, w, h, info, NAMES[Number(v.material)]);
    },

    resize(width, height) {
      w = width;
      h = height;
      fit();
    },

    onConfigChange(key, value) {
      if (key === 'gridScale') {
        scale = value;
        fit();
        return;
      }
      // 액체 퍼짐처럼 "움직일 수 있는가"를 바꾸는 값이 있다. 잠들어 있던 행을 깨워야
      // 슬라이더를 올린 즉시 반영된다
      world.wake();
    },

    onAction(key) {
      if (key === 'clear') world.clear();
    },

    onPointer(type, x, y, event) {
      if (type === 'down') {
        p.active = true;
        p.erase = event.button === 2; // 우클릭은 지우개
        p.x = x;
        p.y = y;
        p.px = x; // 누른 첫 프레임에 이전 위치가 없으면 화면 구석에서 선이 그어진다
        p.py = y;
        return;
      }
      if (type === 'move' && p.active) {
        p.x = x;
        p.y = y;
        return;
      }
      // leave는 커서가 캔버스를 벗어난 것일 뿐 손을 뗀 것이 아니다. up에서만 끈다
      if (type === 'up') p.active = false;
    },

    onKey(key) {
      if (key === 'r' || key === 'R') world.clear();
    },

    destroy() {
      world.destroy();
      renderer.destroy();
    },
  };
}
