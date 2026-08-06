/**
 * 반응확산 (Gray-Scott).
 *
 *   presets.js  검증된 f/k 조합
 *   field.js    Float32Array 더블 버퍼와 갱신식. DOM을 모른다
 *   render.js   B 농도 → ImageData → 오프스크린 → drawImage
 *   gpu.js      같은 식을 RGBA32F 텍스처 핑퐁으로. 만들 수 없으면 null
 *   verify.js   두 엔진을 나란히 돌려 벌어지는 폭을 잰다
 *   bench.js    격자를 키워가며 두 엔진의 스텝 비용을 잰다
 *
 * CPU 격자는 GPU를 쓰는 동안에도 그대로 들고 있는다. 엔진을 바꿀 때 무늬를
 * 옮겨 담을 곳이자, 대조의 기준이 되는 쪽이라서다.
 */

import { readValues } from '../../core/config.js';
import { settings } from './settings.js';
import { PRESETS } from './presets.js';
import { createField } from './field.js';
import { createRenderer } from './render.js';
import { createGpu } from './gpu.js';
import { compare } from './verify.js';
import { benchmark } from './bench.js';
import { drawHud } from './hud.js';

// 무늬 비율은 격자 전체를 훑는다. 계기판 숫자 하나 때문에 매 프레임 할 일은 아니다
const COUNT_EVERY = 20;

export default function createReaction() {
  const field = createField();
  const renderer = createRenderer();

  // undefined = 아직 안 만들어봄, null = 이 브라우저에서 못 씀.
  // CPU만 볼 사람에게 WebGL 컨텍스트를 미리 잡아둘 이유가 없다
  let gpu;
  let onGpu = false;

  let w = 0;
  let h = 0;
  let scale = 1;
  let frame = 0;

  // 프레임 루프 안에서 객체를 만들지 않으려고 재사용한다.
  // 패널이 주는 값(프리셋 + 미세조정)을 field가 읽는 형태(f, k)로 옮겨 담는 그릇
  const p = { feed: 0, kill: 0, dA: 1, dB: 0.5, dt: 1, seedSize: 16 };
  const m = { active: false, erase: false, x: 0, y: 0, px: 0, py: 0 };
  const info = {
    cols: 0, rows: 0, feed: 0, kill: 0, pattern: 0,
    updateMs: 0, steps: 0, fps: 0, brush: 0, gpu: false, verify: '', bench: '',
  };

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

  function ensureGpu() {
    if (gpu === undefined) {
      gpu = createGpu();
      if (gpu) {
        gpu.reshape(field.cols, field.rows);
        gpu.upload(field.grid.a, field.grid.b);
      }
    }
    return gpu;
  }

  /** 엔진을 바꿔도 지금 무늬는 넘어가야 한다. 안 그러면 두 엔진을 견줄 수가 없다 */
  function setEngine(want) {
    if (want === onGpu) return;
    if (want) {
      const g = ensureGpu();
      if (!g) return; // 못 쓰는 브라우저면 CPU에 남는다. 계기판이 그렇다고 말해준다
      g.upload(field.grid.a, field.grid.b);
      onGpu = true;
    } else {
      gpu.download(field.grid.a, field.grid.b);
      onGpu = false;
    }
  }

  function reseed(v) {
    field.seed(v);
    if (onGpu) gpu.upload(field.grid.a, field.grid.b);
  }

  /** 격자 크기를 화면에 맞춘다. 크기가 바뀌면 내용은 살릴 수 없으므로 씨앗부터 다시 심는다 */
  function fit(v) {
    const c = Math.max(8, Math.ceil(w / scale));
    const r = Math.max(8, Math.ceil(h / scale));
    if (c === field.cols && r === field.rows) return;
    field.reshape(c, r);
    field.seed(v);
    if (gpu) {
      gpu.reshape(c, r);
      gpu.upload(field.grid.a, field.grid.b);
    }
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
      setEngine(v.engine === 'gpu');
    },

    update(dt, v) {
      const c = mix(v);
      setEngine(v.engine === 'gpu');

      // 칠하기는 프레임당 한 번이다. 스텝마다 칠하면 프레임당 스텝을 올릴 때 같이 쏟아진다
      if (m.active) {
        const x0 = m.px / scale;
        const y0 = m.py / scale;
        const x1 = m.x / scale;
        const y1 = m.y / scale;
        if (onGpu) gpu.paint(x0, y0, x1, y1, v.brushSize, v.brushStrength, m.erase);
        else field.line(x0, y0, x1, y1, v.brushSize, v.brushStrength, m.erase);
        m.px = m.x;
        m.py = m.y;
      }

      // 셀룰러 격자와 같은 이유로 dt를 그대로 쓰지 않는다. 갱신식의 dt는 화학 시간이고,
      // 프레임의 dt는 화면 시간이다. 한 프레임에 몇 스텝을 돌릴지는 사람이 정한다
      const steps = v.stepsPerFrame | 0;
      const t0 = performance.now();
      if (onGpu) gpu.step(c, steps);
      else for (let s = 0; s < steps; s += 1) field.step(c);

      // 성능은 추측하지 말고 재서 고친다. 계기판에 띄우려고 이동평균으로 눌러둔다.
      // 다만 GPU 쪽 이 숫자는 "명령을 밀어 넣는 데 걸린 시간"이지 GPU가 일한 시간이 아니다.
      // 실제로 얼마나 걸렸는지는 fps로 봐야 한다
      info.updateMs += (performance.now() - t0 - info.updateMs) * 0.1;
      info.steps = steps;
      info.feed = c.feed;
      info.kill = c.kill;
      info.cols = field.cols;
      info.rows = field.rows;
      info.brush = v.brushSize;
      info.gpu = onGpu;
      // 한 프레임 dt는 튄다. 눌러서 읽을 수 있는 숫자로 만든다
      if (dt > 0) info.fps += (1 / dt - info.fps) * 0.08;
      frame += 1;

      // GPU에서 세려면 텍스처를 내려받아야 하고, 그러려면 GPU를 멈춰 세워야 한다.
      // 계기판 숫자 하나 때문에 매 프레임 동기화할 수는 없어서 이때는 비운다
      if (onGpu) info.pattern = -1;
      else if (frame % COUNT_EVERY === 0) info.pattern = field.count(v.colorLow);
    },

    render(ctx, v) {
      if (onGpu) gpu.draw(ctx, w, h, v.colorLow, v.colorHigh);
      else renderer.render(ctx, field.grid, w, h, v.colorLow, v.colorHigh);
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
      if (key === 'reset') reseed(mix(v));
      if (key === 'verify') {
        const g = ensureGpu();
        info.verify = g ? compare(field, g, mix(v)) : 'GPU를 쓸 수 없다';
      }
      if (key === 'bench') {
        const g = ensureGpu();
        info.bench = benchmark(field, g, mix(v), v.stepsPerFrame | 0);
        // 벤치가 격자를 여러 번 갈아 끼웠다. 텍스처 안에는 마지막 크기의 쓰레기가 있다
        if (onGpu) gpu.upload(field.grid.a, field.grid.b);
      }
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
      if (key === 'r' || key === 'R') reseed(mix(v));
    },

    destroy() {
      field.destroy();
      renderer.destroy();
      gpu?.destroy();
    },
  };
}
