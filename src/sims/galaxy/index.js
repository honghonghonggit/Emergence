/**
 * 은하 — 1단계: 3D 점 우주와 카메라.
 *
 * 아직 물리가 없다. 별은 제자리에 떠 있고 카메라만 움직인다.
 * 이번 단계의 목적은 두 가지다.
 *   1. 3D 궤도 카메라(드래그 회전 / 휠 줌)가 제대로 도는지 눈으로 확인
 *   2. Canvas 2D의 가산 합성이 별 몇 개까지 60fps를 내는지 측정
 *
 * 2단계에서 여기에 은하 원반과 회전이 붙는다.
 */

import { readValues } from '../../core/config.js';
import { createCamera } from './camera.js';
import { generateCloud } from './generate.js';
import { createRenderer, drawStats } from './render.js';

const MIN_DISTANCE = 15;

export default function createGalaxy() {
  const cam = createCamera();
  const renderer = createRenderer();

  // 배열도 객체도 전부 여기서 한 번만 만든다. 프레임 루프에서는 필드만 바꾼다
  const stars = [];
  const drag = { active: false, x: 0, y: 0 };
  const stats = {
    fps: 60, frameMs: 16.7, drawMs: 0, drawn: 0, total: 0, megapixels: 0,
  };

  let w = 0;
  let h = 0;
  // 휠은 목표 거리만 바꾸고 실제 거리는 뒤따라간다. 그래야 줌이 툭툭 끊기지 않는다
  let zoomTarget = cam.distance;
  let sampleTime = 0;
  let sampleFrames = 0;

  const config = {
    starCount: {
      value: 4000, min: 200, max: 50000, step: 200,
      label: '별 수',
      hint: '올리면서 fps가 어디서 무너지는지 본다. 이 값이 2단계 은하 규모를 정한다',
    },
    cloudRadius: {
      value: 900, min: 200, max: 4000, step: 50,
      label: '구름 반지름', hint: '별이 퍼진 범위. 바꾸면 다시 만든다',
    },
    fov: {
      value: 62, min: 25, max: 110, step: 1,
      label: '시야각', hint: '올리면 광각이 되어 원근이 과장되고, 내리면 망원처럼 납작해진다',
    },
    starSize: {
      value: 1, min: 0.2, max: 5, step: 0.1,
      label: '별 크기', hint: '발광 스프라이트의 배율. 올리면 예쁘지만 채우기 비용이 제곱으로 는다',
    },
    exposure: {
      value: 1, min: 0.1, max: 3, step: 0.05,
      label: '노출', hint: '전체 밝기. 올리면 흰색으로 타버리고 내리면 어두운 별부터 사라진다',
    },
    depthFade: {
      value: 0.5, min: 0, max: 3, step: 0.05,
      label: '거리 감쇠',
      hint: '먼 별을 얼마나 어둡게 할지. 0이면 깊이가 잘 안 읽히고, 올리면 앞쪽만 남아 공간이 좁아 보인다',
    },
    spin: {
      value: 0.04, min: 0, max: 0.8, step: 0.01,
      label: '자동 회전', hint: '카메라가 저절로 도는 속도(rad/s). 0이면 멈춘다',
    },
    zoomIn: { action: '＋  확대' },
    zoomOut: {
      action: '－  축소',
      hint: '마우스 휠과 같은 동작이다. 거리를 곱하고 나눠서 넓은 범위를 훑는다',
    },
    showStats: {
      value: true, on: '성능 수치 표시',
      hint: 'fps는 20에서 멈춘다. 셸이 dt를 1/20초로 자르기 때문이고, 20이 뜨면 그보다 느린 것이다',
    },
  };

  function rebuild(values) {
    generateCloud(stars, values.starCount, values.cloudRadius);
  }

  function clampZoom(values) {
    const max = values.cloudRadius * 8;
    if (zoomTarget < MIN_DISTANCE) zoomTarget = MIN_DISTANCE;
    else if (zoomTarget > max) zoomTarget = max;
  }

  return {
    name: '은하',
    config,

    init(ctx, width, height) {
      w = width;
      h = height;
      const values = readValues(config);
      zoomTarget = values.cloudRadius * 2;
      cam.distance = zoomTarget;
      rebuild(values);
    },

    update(dt, values) {
      cam.yaw += values.spin * dt;

      // 지수 감쇠로 목표에 붙는다. 프레임률이 달라져도 체감 속도가 같다
      clampZoom(values);
      cam.distance += (zoomTarget - cam.distance) * (1 - Math.exp(-dt * 11));

      sampleTime += dt;
      sampleFrames += 1;
      if (sampleTime >= 0.35) {
        stats.fps = sampleFrames / sampleTime;
        stats.frameMs = (sampleTime * 1000) / sampleFrames;
        sampleTime = 0;
        sampleFrames = 0;
      }
    },

    render(ctx, values) {
      cam.update(w, h, values.fov);
      renderer.render(ctx, w, h, stars, cam, values, stats);
      if (values.showStats) drawStats(ctx, w, h, stats, cam);
    },

    resize(width, height) {
      w = width;
      h = height;
    },

    onConfigChange(key, value, values) {
      if (key === 'starCount' || key === 'cloudRadius') rebuild(values);
    },

    onPointer(type, x, y, event) {
      if (type === 'down' && event.button === 0) {
        drag.active = true;
        drag.x = x;
        drag.y = y;
        return;
      }
      if (!drag.active) return;

      if (type === 'move') {
        cam.orbit(x - drag.x, y - drag.y);
        drag.x = x;
        drag.y = y;
        return;
      }
      // leave는 커서가 캔버스를 벗어난 것일 뿐이라 드래그가 끝난 게 아니다
      if (type === 'up') drag.active = false;
    },

    onWheel(delta, x, y, event, values) {
      // 거리를 더하지 않고 곱한다. 은하에서 항성계까지 10⁴ 범위를 선형으로는 못 훑는다
      zoomTarget *= Math.exp(delta * 0.0012);
      clampZoom(values);
    },

    onAction(key, values) {
      if (key === 'zoomIn') zoomTarget *= 0.78;
      else if (key === 'zoomOut') zoomTarget *= 1.28;
      clampZoom(values);
    },

    onKey(key, event, values) {
      if (key !== 'r' && key !== 'R') return;
      cam.yaw = 0.6;
      cam.pitch = 0.35;
      zoomTarget = values.cloudRadius * 2;
      cam.distance = zoomTarget;
      rebuild(values);
    },

    destroy() {
      stars.length = 0;
      renderer.destroy();
    },
  };
}
