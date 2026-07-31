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
import { generateDisk, generateNebulae } from './generate.js';
import { drawHud, readFollow } from './hud.js';
import { advanceAll, foldTime, positionOf, FOLD_AT } from './orbit.js';
import { generateSky } from './sky.js';
import { createSprites } from './sprites.js';
import { createRenderer, drawStats } from './render.js';
import { createGLRenderer } from './gl.js';
import { pickCandidates, createSlots, findNear, pickAt } from './system.js';
import { createSystemLayer } from './system-render.js';

const MIN_DISTANCE = 2;
const MAX_SLOTS = 24;
// 이 배수만큼 멀어지면 항성계가 완전히 사라진다
const LOD_SPAN = 3.5;

export default function createGalaxy() {
  const cam = createCamera();
  const stars = [];
  // 성운은 궤도식이 별과 같지만 배열을 나눠 둔다.
  // 항성계 후보와 클릭 판정이 성운을 집으면 안 된다
  const nebulae = [];
  // 배경 별. 은하에 속하지 않아서 궤도도 시차도 없다 (sky.js)
  const sky = [];
  const candidates = [];
  const slots = createSlots(MAX_SLOTS);
  // moved는 드래그와 클릭을 가른다. 회전시키려고 누른 것을 선택으로 치면 안 된다
  const drag = { active: false, x: 0, y: 0, moved: false };
  const aim = { x: 0, y: 0, z: 0 };
  // 카메라가 향할 곳. 실제 target은 여기로 부드럽게 따라간다
  const goal = { x: 0, y: 0, z: 0 };
  const followPos = { x: 0, y: 0, z: 0 };
  const followInfo = { active: false, index: -1, radius: 0, period: 0, klass: '', planets: 0 };
  const stats = {
    fps: 60, frameMs: 16.7, moveMs: 0, drawMs: 0,
    drawn: 0, total: 0, megapixels: 0, mode: '', systems: 0, follow: '',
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
  // 추적 중인 별의 인덱스. -1이면 자유 비행
  let follow = -1;

  function useGL(v) {
    return gl !== null && v.renderer === 'webgl';
  }

  function rebuildSky(v) {
    generateSky(sky, v);
    gl?.uploadSky(sky);
  }

  function rebuild(v) {
    generateDisk(stars, v);
    generateNebulae(nebulae, v);
    pickCandidates(candidates, stars);
    gl?.upload(stars, nebulae);
    // 별을 다시 만들었으면 같은 인덱스가 다른 별이다. 붙들고 있던 것을 전부 놓는다
    follow = -1;
    stats.follow = '';
    for (const slot of slots) {
      slot.index = -1;
      slot.builtFor = -1;
    }
    advanceAll(stars, phase, v);
    advanceAll(nebulae, phase, v);
  }

  function release() {
    follow = -1;
    stats.follow = '';
    followInfo.active = false;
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
    release();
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
      rebuildSky(v);
      rebuild(v);
    },

    update(dt, v) {
      cam.yaw += v.spin * dt;

      // v₀를 적분 안에 넣어야 회전 속도 슬라이더가 은하를 순간이동시키지 않는다
      phase += dt * v.timeScale * v.rotationSpeed;
      simTime += dt * v.timeScale;
      if (phase > FOLD_AT) {
        foldTime(stars, phase, v);
        foldTime(nebulae, phase, v);
        phase = 0;
        gl?.upload(stars, nebulae);
      }

      // 추적 중이면 목표가 별을 따라간다. phase를 갱신한 뒤라야 이번 프레임 위치다
      if (follow >= 0) {
        positionOf(stars[follow], phase, v, followPos);
        goal.x = followPos.x;
        goal.y = followPos.y;
        goal.z = followPos.z;
      }

      // 지수 감쇠로 목표에 붙는다. 프레임률이 달라져도 체감 속도가 같다
      clampZoom(v);
      const k = 1 - Math.exp(-dt * 11);
      cam.distance += (zoomTarget - cam.distance) * k;
      cam.tx += (goal.x - cam.tx) * k;
      cam.ty += (goal.y - cam.ty) * k;
      cam.tz += (goal.z - cam.tz) * k;

      // 지수 감쇠만으로는 움직이는 목표를 따라잡지 못하고 속도에 비례해 뒤처진다.
      // 항성은 초당 100 unit 넘게 가는데 항성계 크기가 12라, 그 지연이 곧
      // 항성계가 화면 중앙에서 벗어난다는 뜻이다. 충분히 붙으면 그냥 붙인다
      if (follow >= 0) {
        const snap = v.systemScale * 0.6;
        const dx = goal.x - cam.tx;
        const dy = goal.y - cam.ty;
        const dz = goal.z - cam.tz;
        if (dx * dx + dy * dy + dz * dz < snap * snap) {
          cam.tx = goal.x;
          cam.ty = goal.y;
          cam.tz = goal.z;
        }
        stats.follow = `추적 중  (우클릭·Esc로 해제)`;
        followInfo.active = true;
        followInfo.index = follow;
        // 추적 중인 항성은 findNear가 항상 1등으로 잡는다 (목표가 곧 그 항성이다).
        // 아직 멀어서 항성계를 안 펼쳤으면 -1 — "행성이 없다"와 "아직 모른다"는 다르다
        const own = systemCount > 0 && slots[0].index === follow ? slots[0].planetCount : -1;
        readFollow(followInfo, stars[follow], followPos, own, v);
      }

      const t0 = performance.now();
      // WebGL 경로에서는 셰이더가 같은 계산을 하므로 CPU가 할 일이 없다
      if (!useGL(v)) {
        advanceAll(stars, phase, v);
        advanceAll(nebulae, phase, v);
      }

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
        soft.render(ctx, w, h, stars, nebulae, sky, cam, v, stats);
      }
      layer.render(ctx, cam, slots, systemCount, v, lodAlpha, simTime);
      // 표식과 궤도는 LOD와 무관하다. 은하 전경에서 클릭하고 날아가는 동안에도 보여야 한다.
      // 궤도를 먼저 그려야 표식이 그 위에 얹힌다
      if (follow >= 0) {
        layer.orbitPath(ctx, cam, stars[follow], v, v.followPath);
        layer.marker(ctx, cam, followPos.x, followPos.y, followPos.z, simTime);
      }
      stats.drawMs = performance.now() - t0;

      if (v.showHud) drawHud(ctx, w, h, cam, v, followInfo);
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
        advanceAll(nebulae, phase, v);
        return;
      }

      // 배경 별은 씨앗이 고정이라 수만 바꾸면 앞에서부터 같은 하늘이 다시 나온다
      if (key === 'skyCount') {
        rebuildSky(v);
        return;
      }

      // 성운은 별을 다시 만들 필요 없이 자기만 다시 만들면 된다
      if (key === 'nebulaCount' || key === 'nebulaSize') {
        generateNebulae(nebulae, v);
        gl?.upload(stars, nebulae);
        advanceAll(nebulae, phase, v);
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

    onPointer(type, x, y, event, v) {
      // 우클릭은 추적 해제. 카메라는 그 자리에 남고 항성만 멀어져 간다
      if (type === 'down' && event.button === 2) {
        release();
        return;
      }

      if (type === 'down' && event.button === 0) {
        drag.active = true;
        drag.moved = false;
        drag.x = x;
        drag.y = y;
        return;
      }
      if (!drag.active) return;

      if (type === 'move') {
        const dx = x - drag.x;
        const dy = y - drag.y;
        // 손이 조금 흔들린 것까지 드래그로 치면 클릭이 안 된다
        if (dx * dx + dy * dy > 0) drag.moved = drag.moved || Math.abs(dx) + Math.abs(dy) > 3;
        cam.orbit(dx, dy);
        drag.x = x;
        drag.y = y;
        return;
      }

      // leave는 커서가 캔버스를 벗어난 것일 뿐이라 드래그가 끝난 게 아니다
      if (type !== 'up') return;
      drag.active = false;
      if (drag.moved) return;

      // 제자리 클릭 = 항성 선택. 카메라는 render에서 갱신된 상태 그대로다.
      // 후보 목록이 아니라 별 전부를 훑는다. 후보는 몇 천 개로 솎아둔 것이라
      // 확대하면 판정 원 안이 통째로 비어서 아무것도 안 눌렸다
      const hit = pickAt(stars, null, phase, v, cam, x, y, 22);
      if (hit < 0) return;

      // 고른 별이 후보에 없으면 넣어준다. findNear가 같은 목록에서 행성을 만들기 때문에,
      // 안 넣으면 날아가서 도착해도 행성이 하나도 없는 항성이 된다
      if (!candidates.includes(hit)) candidates.push(hit);

      follow = hit;
      // 은하 전경에서 눌렀으면 항성계가 보이는 거리까지 같이 데려간다
      const arrive = v.systemScale * 5;
      if (zoomTarget > arrive) zoomTarget = arrive;
    },

    onWheel(delta, x, y, event, v) {
      // 거리를 더하지 않고 곱한다. 은하에서 항성계까지 10⁴ 범위를 선형으로는 못 훑는다
      const before = zoomTarget;
      zoomTarget *= Math.exp(delta * 0.0012);
      clampZoom(v);

      // 추적 중에는 목표가 항성 것이다. 휠은 거리만 바꾼다
      if (follow >= 0) return;

      // 커서가 가리키는 은하면의 한 점을 화면에 붙들어 둔다.
      // 거리를 줄인 비율만큼 목표를 그쪽으로 당기면 그 점이 제자리에 남는다
      if (!cam.aim(x, y, aim)) return;
      const ratio = zoomTarget / before;
      goal.x = aim.x + (goal.x - aim.x) * ratio;
      goal.z = aim.z + (goal.z - aim.z) * ratio;
      clampGoal(v);
    },

    onAction(key, v) {
      if (key === 'release') {
        release();
        return;
      }
      if (key === 'zoomIn') zoomTarget *= 0.78;
      else if (key === 'zoomOut') zoomTarget *= 1.28;
      clampZoom(v);
    },

    onKey(key, event, v) {
      if (key === 'Escape') {
        release();
        return;
      }
      if (key !== 'r' && key !== 'R') return;
      resetCamera(v);
      phase = 0;
      simTime = 0;
      rebuild(v);
    },

    destroy() {
      stars.length = 0;
      nebulae.length = 0;
      sky.length = 0;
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
