/**
 * 은하 — 3단계: LOD와 항성계.
 *
 * 계층이 둘이다.
 *   은하  — 별이 고정 퍼텐셜 위를 돈다. O(N)이고 GPU가 계산한다 (orbit.js, gl.js)
 *   항성계 — 카메라 근처 항성만 행성을 펼친다. 케플러 원 궤도 (system.js)
 *
 * 축척이 10² 배 차이나서 은하 전경에서는 행성 궤도가 픽셀보다 작다. 그래서 멀 때는
 * 계산조차 하지 않고, 카메라가 가까워질 때만 만든다.
 *
 * 4단계에서 항성 클릭 추적이 붙는다.
 */

import { readValues } from '../../core/config.js';
import { settings } from './settings.js';
import { createCamera } from './camera.js';
import { generateDisk } from './generate.js';
import { advanceAll, foldTime, FOLD_AT } from './orbit.js';
import { createSprites } from './sprites.js';
import { createRenderer, drawStats } from './render.js';
import { createGLRenderer } from './gl.js';
import { pickCandidates, createSlots, findNear } from './system.js';
import { createSystemLayer } from './system-render.js';

const MIN_DISTANCE = 2;
const MAX_SLOTS = 24;
// 이 배수만큼 멀어지면 항성계가 완전히 사라진다
const LOD_SPAN = 3.5;

export default function createGalaxy() {
  const cam = createCamera();
  const stars = [];
  const candidates = [];
  const slots = createSlots(MAX_SLOTS);
  const drag = { active: false, x: 0, y: 0 };
  const aim = { x: 0, y: 0, z: 0 };
  // 카메라가 향할 곳. 실제 target은 여기로 부드럽게 따라간다
  const goal = { x: 0, y: 0, z: 0 };
  const stats = {
    fps: 60, frameMs: 16.7, moveMs: 0, drawMs: 0,
    drawn: 0, total: 0, megapixels: 0, mode: '', systems: 0,
  };

  let sprites = null;
  let soft = null;
  let layer = null;
  let gl = null;
  let w = 0;
  let h = 0;
  let zoomTarget = 0;
  // 은하 회전은 ∫v₀·dt를 누적한다 (orbit.js 참고). 행성은 그냥 초를 쓴다
  let phase = 0;
  let simTime = 0;
  let lodAlpha = 0;
  let systemCount = 0;
  let sampleTime = 0;
  let sampleFrames = 0;

  function useGL(v) {
    return gl !== null && v.renderer === 'webgl';
  }

  function rebuild(v) {
    generateDisk(stars, v);
    pickCandidates(candidates, stars);
    gl?.upload(stars);
    // 슬롯이 사라진 별을 붙들고 있으면 안 된다
    for (const slot of slots) {
      slot.index = -1;
      slot.builtFor = -1;
    }
    advanceAll(stars, phase, v);
  }

  function clampZoom(v) {
    const max = v.diskRadius * 10;
    if (zoomTarget < MIN_DISTANCE) zoomTarget = MIN_DISTANCE;
    else if (zoomTarget > max) zoomTarget = max;
  }

  function clampGoal(v) {
    // 은하 밖으로 한없이 날아가면 돌아올 방법이 없다
    const limit = v.diskRadius * 1.35;
    const r = Math.hypot(goal.x, goal.z);
    if (r > limit) {
      goal.x *= limit / r;
      goal.z *= limit / r;
    }
    goal.y = 0;
  }

  function resetCamera(v) {
    cam.yaw = 0.6;
    cam.pitch = 1.0; // 거의 위에서 내려다봐야 나선이 보인다
    cam.tx = 0;
    cam.ty = 0;
    cam.tz = 0;
    goal.x = 0;
    goal.y = 0;
    goal.z = 0;
    zoomTarget = v.diskRadius * 2.4;
    cam.distance = zoomTarget;
  }

  return {
    name: '은하',
    config: settings,

    init(ctx, width, height) {
      w = width;
      h = height;
      // 스프라이트와 WebGL 컨텍스트는 무겁고 탭마다 새로 만들어야 하므로 팩토리가 아니라 여기서
      sprites = createSprites();
      soft = createRenderer(sprites);
      layer = createSystemLayer(sprites);
      gl = createGLRenderer();

      const v = readValues(settings);
      resetCamera(v);
      rebuild(v);
    },

    update(dt, v) {
      cam.yaw += v.spin * dt;

      // 지수 감쇠로 목표에 붙는다. 프레임률이 달라져도 체감 속도가 같다
      clampZoom(v);
      const k = 1 - Math.exp(-dt * 11);
      cam.distance += (zoomTarget - cam.distance) * k;
      cam.tx += (goal.x - cam.tx) * k;
      cam.ty += (goal.y - cam.ty) * k;
      cam.tz += (goal.z - cam.tz) * k;

      // v₀를 적분 안에 넣어야 회전 속도 슬라이더가 은하를 순간이동시키지 않는다
      phase += dt * v.timeScale * v.rotationSpeed;
      simTime += dt * v.timeScale;
      if (phase > FOLD_AT) {
        foldTime(stars, phase, v);
        phase = 0;
        gl?.upload(stars);
      }

      const t0 = performance.now();
      // WebGL 경로에서는 셰이더가 같은 계산을 하므로 CPU가 할 일이 없다
      if (!useGL(v)) advanceAll(stars, phase, v);

      // LOD. 멀면 항성계는 계산조차 하지 않는다
      const far = v.systemRange * LOD_SPAN;
      lodAlpha = Math.min(1, Math.max(0, (far - cam.distance) / (far - v.systemRange)));
      if (lodAlpha > 0.002) {
        const limit = Math.min(v.systemCount, MAX_SLOTS);
        // 화면에 실제로 들어오는 범위만 뒤진다. 시야각과 거리로 정해진다
        const reach = Math.max(v.systemScale * 3, cam.distance * Math.tan((v.fov * Math.PI) / 360) * 1.8);
        systemCount = findNear(
          slots, limit, stars, candidates, phase, v,
          cam.tx, cam.ty, cam.tz, reach,
        );
      } else {
        systemCount = 0;
      }
      stats.moveMs = performance.now() - t0;
      stats.systems = systemCount;

      sampleTime += dt;
      sampleFrames += 1;
      if (sampleTime >= 0.35) {
        stats.fps = sampleFrames / sampleTime;
        stats.frameMs = (sampleTime * 1000) / sampleFrames;
        sampleTime = 0;
        sampleFrames = 0;
      }
    },

    render(ctx, v) {
      cam.update(w, h, v.fov);

      const t0 = performance.now();
      if (useGL(v)) {
        stats.mode = 'WebGL';
        gl.render(ctx, w, h, cam, v, phase, stats);
      } else {
        stats.mode = gl === null && v.renderer === 'webgl' ? 'Canvas 2D (WebGL 실패)' : 'Canvas 2D';
        soft.render(ctx, w, h, stars, cam, v, stats);
      }
      layer.render(ctx, cam, slots, systemCount, v, lodAlpha, simTime);
      stats.drawMs = performance.now() - t0;

      if (v.showStats) drawStats(ctx, w, h, stats, cam);
    },

    resize(width, height) {
      w = width;
      h = height;
    },

    onConfigChange(key, value, v) {
      // Canvas 2D로 갈아타면 그동안 안 돌던 x/z를 지금 위치로 맞춰줘야 한다
      if (key === 'renderer') {
        advanceAll(stars, phase, v);
        return;
      }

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

      if (structural || (armShape && v.armMode === 'material')) rebuild(v);
      if (key === 'diskRadius') resetCamera(v);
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

    onWheel(delta, x, y, event, v) {
      // 거리를 더하지 않고 곱한다. 은하에서 항성계까지 10⁴ 범위를 선형으로는 못 훑는다
      const before = zoomTarget;
      zoomTarget *= Math.exp(delta * 0.0012);
      clampZoom(v);

      // 커서가 가리키는 은하면의 한 점을 화면에 붙들어 둔다.
      // 거리를 줄인 비율만큼 목표를 그쪽으로 당기면 그 점이 제자리에 남는다
      if (!cam.aim(x, y, aim)) return;
      const ratio = zoomTarget / before;
      goal.x = aim.x + (goal.x - aim.x) * ratio;
      goal.z = aim.z + (goal.z - aim.z) * ratio;
      clampGoal(v);
    },

    onAction(key, v) {
      if (key === 'zoomIn') zoomTarget *= 0.78;
      else if (key === 'zoomOut') zoomTarget *= 1.28;
      clampZoom(v);
    },

    onKey(key, event, v) {
      if (key !== 'r' && key !== 'R') return;
      resetCamera(v);
      phase = 0;
      simTime = 0;
      rebuild(v);
    },

    destroy() {
      stars.length = 0;
      candidates.length = 0;
      soft?.destroy();
      gl?.destroy();
      sprites?.destroy();
      soft = null;
      layer = null;
      gl = null;
      sprites = null;
    },
  };
}
