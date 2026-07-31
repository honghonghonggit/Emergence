/**
 * 은하 — 2단계: 원반과 나선팔.
 *
 * 별끼리는 서로 끌지 않는다. 각 별이 고정 퍼텐셜 위를 도는 O(N) 계산이고,
 * 나선팔은 배치가 아니라 궤도 모양에서 나온다 (orbit.js 참고).
 *
 * 3단계에서 여기에 LOD와 항성계가 붙는다.
 */

import { readValues } from '../../core/config.js';
import { createCamera } from './camera.js';
import { generateDisk } from './generate.js';
import { advance } from './orbit.js';
import { createRenderer, drawStats } from './render.js';

const MIN_DISTANCE = 15;

export default function createGalaxy() {
  const cam = createCamera();
  const renderer = createRenderer();

  // 배열도 객체도 전부 여기서 한 번만 만든다. 프레임 루프에서는 필드만 바꾼다
  const stars = [];
  const drag = { active: false, x: 0, y: 0 };
  const stats = {
    fps: 60, frameMs: 16.7, moveMs: 0, drawMs: 0, drawn: 0, total: 0, megapixels: 0,
  };

  let w = 0;
  let h = 0;
  // 휠은 목표 거리만 바꾸고 실제 거리는 뒤따라간다. 그래야 줌이 툭툭 끊기지 않는다
  let zoomTarget = 0;
  let sampleTime = 0;
  let sampleFrames = 0;

  const config = {
    armMode: {
      value: 'wave',
      options: [
        { value: 'wave', label: '밀도파 (궤도 모양에서 나옴)' },
        { value: 'material', label: '물질팔 (초기 배치로 만듦)' },
      ],
      label: '나선팔 방식',
      hint: '물질팔로 두고 1~2분 기다리면 안쪽이 빨라서 팔이 감겨 사라진다. 밀도파는 감기지 않는다',
    },
    starCount: {
      value: 12000, min: 500, max: 80000, step: 500,
      label: '별 수', hint: '많을수록 팔이 뚜렷해진다. fps를 보면서 올린다',
    },
    diskRadius: {
      value: 1200, min: 300, max: 4000, step: 50,
      label: '원반 반지름', hint: '은하의 크기. 바꾸면 다시 만든다',
    },
    armCount: {
      value: 2, min: 1, max: 6, step: 1,
      label: '팔 수', hint: '궤도를 몇 겹 대칭으로 찌그러뜨릴지. 실제 나선은하는 대부분 2다',
    },
    armTwist: {
      value: 3.2, min: 0, max: 12, step: 0.1,
      label: '팔 감김',
      hint: '중심에서 가장자리까지 팔이 몇 라디안 도는지. 0이면 나선이 아니라 막대가 된다',
    },
    eccentricity: {
      value: 0.28, min: 0, max: 0.7, step: 0.01,
      label: '궤도 찌그러짐',
      hint: '팔의 선명도. 0이면 팔이 사라지고 매끈한 원반이 된다. 물질팔 방식에서는 안 쓴다',
    },
    armWidth: {
      value: 0.28, min: 0.02, max: 1.2, step: 0.02,
      label: '물질팔 굵기', hint: '물질팔 방식에서만 쓴다. 초기 배치가 나선에서 얼마나 흩어질지',
    },
    bulgeFraction: {
      value: 0.16, min: 0, max: 0.6, step: 0.01,
      label: '벌지 비율', hint: '중심 팽대부에 들어갈 별의 비율. 0이면 가운데가 빈다',
    },
    bulgeRadius: {
      value: 0.15, min: 0.03, max: 0.5, step: 0.01,
      label: '벌지 크기', hint: '원반 반지름에 대한 비율',
    },
    thickness: {
      value: 0.045, min: 0, max: 0.3, step: 0.005,
      label: '원반 두께',
      hint: '옆에서 봤을 때의 납작함. 0이면 완전한 평면이라 옆에서 선 하나로 보인다',
    },
    rotationSpeed: {
      value: 140, min: 0, max: 600, step: 5,
      label: '회전 속도',
      hint: '회전 곡선의 높이. 안쪽이 바깥보다 빨리 도는 차등 회전은 이 값과 무관하게 항상 있다',
    },
    timeScale: {
      value: 1, min: 0, max: 8, step: 0.1,
      label: '시간 배속', hint: '0이면 정지. 물질팔이 감기는 걸 빨리 보려면 올린다',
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
      label: '노출', hint: '전체 밝기. 올리면 중심부터 흰색으로 타고, 내리면 어두운 별부터 사라진다',
    },
    depthFade: {
      value: 0.5, min: 0, max: 3, step: 0.05,
      label: '거리 감쇠', hint: '먼 별을 얼마나 어둡게 할지. 0이면 깊이가 잘 안 읽힌다',
    },
    spin: {
      value: 0.03, min: 0, max: 0.8, step: 0.01,
      label: '카메라 자동 회전', hint: '은하의 회전이 아니라 보는 각도가 도는 속도(rad/s)',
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

  function clampZoom(values) {
    const max = values.diskRadius * 10;
    if (zoomTarget < MIN_DISTANCE) zoomTarget = MIN_DISTANCE;
    else if (zoomTarget > max) zoomTarget = max;
  }

  function resetCamera(values) {
    cam.yaw = 0.6;
    cam.pitch = 1.0; // 거의 위에서 내려다봐야 나선이 보인다
    cam.tx = 0;
    cam.ty = 0;
    cam.tz = 0;
    zoomTarget = values.diskRadius * 2.4;
    cam.distance = zoomTarget;
  }

  return {
    name: '은하',
    config,

    init(ctx, width, height) {
      w = width;
      h = height;
      const values = readValues(config);
      resetCamera(values);
      generateDisk(stars, values);
      // 첫 프레임에 별이 원점에 몰려 있지 않도록 위치를 한 번 채운다
      advance(stars, 0, values);
    },

    update(dt, values) {
      cam.yaw += values.spin * dt;

      // 지수 감쇠로 목표에 붙는다. 프레임률이 달라져도 체감 속도가 같다
      clampZoom(values);
      cam.distance += (zoomTarget - cam.distance) * (1 - Math.exp(-dt * 11));

      const t0 = performance.now();
      advance(stars, dt, values);
      stats.moveMs = performance.now() - t0;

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
      // 배치를 다시 만들어야 반영되는 것들.
      // 팔 수와 감김은 밀도파에서는 궤도 모양이라 즉시 반영되지만,
      // 물질팔에서는 초기 배치라 다시 뿌려야 한다
      const structural =
        key === 'starCount' ||
        key === 'diskRadius' ||
        key === 'thickness' ||
        key === 'bulgeFraction' ||
        key === 'bulgeRadius' ||
        key === 'armMode' ||
        key === 'armWidth';

      const armShape = key === 'armCount' || key === 'armTwist';

      if (structural || (armShape && values.armMode === 'material')) {
        generateDisk(stars, values);
        advance(stars, 0, values);
      }
      if (key === 'diskRadius') resetCamera(values);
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
      resetCamera(values);
      generateDisk(stars, values);
      advance(stars, 0, values);
    },

    destroy() {
      stars.length = 0;
      renderer.destroy();
    },
  };
}
