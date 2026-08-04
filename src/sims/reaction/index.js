/**
 * 반응확산 (Gray-Scott).
 *
 *   presets.js  검증된 f/k 조합
 *   field.js    Float32Array 더블 버퍼와 갱신식. DOM을 모른다
 *   render.js   B 농도 → ImageData → 오프스크린 → drawImage
 *
 * 1단계는 CPU로 무늬가 자라는 것까지다. 같은 계산을 셰이더로 옮기는 것은 3단계.
 */

import { readValues } from '../../core/config.js';
import { settings } from './settings.js';
import { PRESETS } from './presets.js';
import { createField } from './field.js';
import { createRenderer } from './render.js';
import { drawHud } from './hud.js';

// 무늬 비율은 격자 전체를 훑는다. 계기판 숫자 하나 때문에 매 프레임 할 일은 아니다
const COUNT_EVERY = 20;

export default function createReaction() {
  const field = createField();
  const renderer = createRenderer();

  let w = 0;
  let h = 0;
  let scale = 1;
  let frame = 0;

  // 프레임 루프 안에서 객체를 만들지 않으려고 재사용한다.
  // 패널이 주는 값(프리셋 + 미세조정)을 field가 읽는 형태(f, k)로 옮겨 담는 그릇
  const p = { feed: 0, kill: 0, dA: 1, dB: 0.5, dt: 1, seedSize: 16 };
  const m = { active: false, erase: false, x: 0, y: 0, px: 0, py: 0 };
  const info = { cols: 0, rows: 0, feed: 0, kill: 0, pattern: 0, updateMs: 0, steps: 0, fps: 0, brush: 0 };

  function mix(v) {
    const base = PRESETS[v.preset] ?? PRESETS.coral;
    p.feed = base.f + v.feedTrim;
    p.kill = base.k + v.killTrim;
    p.dA = v.dA;
    p.dB = v.dB;
    p.dt = v.dt;
    p.seedSize = v.seedSize;
    return p;
  }

  /** 격자 크기를 화면에 맞춘다. 크기가 바뀌면 내용은 살릴 수 없으므로 씨앗부터 다시 심는다 */
  function fit(v) {
    const c = Math.max(8, Math.ceil(w / scale));
    const r = Math.max(8, Math.ceil(h / scale));
    if (c === field.cols && r === field.rows) return;
    field.reshape(c, r);
    field.seed(v);
  }

  return {
    name: '반응확산',
    config: settings,

    init(ctx, width, height) {
      w = width;
      h = height;
      // init은 값 객체를 받지 않는다. 선언에서 기본값을 뽑아 쓴다
      const v = readValues(settings);
      scale = v.gridScale;
      fit(mix(v));
    },

    update(dt, v) {
      const c = mix(v);

      // 칠하기는 프레임당 한 번이다. 스텝마다 칠하면 프레임당 스텝을 올릴 때 같이 쏟아진다
      if (m.active) {
        field.line(m.px / scale, m.py / scale, m.x / scale, m.y / scale,
          v.brushSize, v.brushStrength, m.erase);
        m.px = m.x;
        m.py = m.y;
      }

      // 셀룰러 격자와 같은 이유로 dt를 그대로 쓰지 않는다. 갱신식의 dt는 화학 시간이고,
      // 프레임의 dt는 화면 시간이다. 한 프레임에 몇 스텝을 돌릴지는 사람이 정한다
      const steps = v.stepsPerFrame | 0;
      const t0 = performance.now();
      for (let s = 0; s < steps; s += 1) field.step(c);

      // 성능은 추측하지 말고 재서 고친다. 계기판에 띄우려고 이동평균으로 눌러둔다
      info.updateMs += (performance.now() - t0 - info.updateMs) * 0.1;
      info.steps = steps;
      info.feed = c.feed;
      info.kill = c.kill;
      info.cols = field.cols;
      info.rows = field.rows;
      info.brush = v.brushSize;
      // 한 프레임 dt는 튄다. 눌러서 읽을 수 있는 숫자로 만든다
      if (dt > 0) info.fps += (1 / dt - info.fps) * 0.08;
      frame += 1;
      if (frame % COUNT_EVERY === 0) info.pattern = field.count(v.colorLow);
    },

    render(ctx, v) {
      renderer.render(ctx, field.grid, w, h, v.colorLow, v.colorHigh);
      if (v.showHud) drawHud(ctx, w, h, info);
    },

    resize(width, height) {
      w = width;
      h = height;
      fit(p); // 이미 섞어둔 값이 있다. 리사이즈는 값 객체를 받지 않는다
    },

    onConfigChange(key, value, v) {
      if (key === 'gridScale') {
        scale = value;
        fit(mix(v));
      }
    },

    onAction(key, v) {
      if (key === 'reset') field.seed(mix(v));
    },

    onPointer(type, x, y, event) {
      if (type === 'down') {
        m.active = true;
        m.erase = event.button === 2; // 우클릭은 지우개. A=1, B=0으로 되돌린다
        m.x = x;
        m.y = y;
        m.px = x; // 누른 첫 프레임에 이전 위치가 없으면 화면 구석에서 선이 그어진다
        m.py = y;
        return;
      }
      if (type === 'move' && m.active) {
        m.x = x;
        m.y = y;
        return;
      }
      // leave는 커서가 캔버스를 벗어난 것일 뿐 손을 뗀 것이 아니다. up에서만 끈다
      if (type === 'up') m.active = false;
    },

    onKey(key, event, v) {
      if (key === 'r' || key === 'R') field.seed(mix(v));
    },

    destroy() {
      field.destroy();
      renderer.destroy();
    },
  };
}
