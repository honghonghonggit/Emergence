/**
 * 항성계 — 계층의 아래층.
 *
 * 은하 별 40만 개를 매 프레임 훑어서 "카메라 근처"를 찾으면 그것만으로 24ms다.
 * 대신 생성 때 후보를 몇 천 개만 골라두고 그 안에서만 찾는다. 항성계를 가진 별이
 * 은하의 모든 별일 필요가 없다.
 *
 * 행성은 항성 번호를 씨앗으로 그때그때 만든다. 같은 항성에 다시 가면 같은 행성계가
 * 나오므로 40만 개의 행성계를 미리 들고 있을 이유가 없다.
 *
 * 행성 궤도는 N-body가 아니라 해석적 원 궤도다. 항성계는 LOD로 만들었다 지웠다
 * 하는데 적분은 상태를 이어가야 해서, 다시 찾아갔을 때 다른 모습이 된다.
 * 케플러 3법칙(T ∝ r^1.5)은 그대로 들어간다.
 */

import { coreOf, eccOf } from './orbit.js';

const TAU = Math.PI * 2;
const MAX_CANDIDATES = 4000;
const MAX_PLANETS = 10;

/**
 * 항성계를 가질 후보를 고른다.
 * 벌지는 건너뛴다 — 너무 빽빽해서 안에 들어가면 항성계가 겹쳐 보인다.
 */
export function pickCandidates(out, stars) {
  out.length = 0;
  let first = 0;
  while (first < stars.length && stars[first].inBulge) first += 1;

  const pool = stars.length - first;
  if (pool <= 0) return out;

  const stride = Math.max(1, Math.ceil(pool / MAX_CANDIDATES));
  for (let i = first; i < stars.length; i += stride) out.push(i);
  return out;
}

/** 슬롯은 재사용한다. 프레임마다 항성계 객체를 새로 만들면 GC가 튄다 */
export function createSlots(max) {
  const slots = [];
  for (let i = 0; i < max; i += 1) {
    const planets = [];
    for (let p = 0; p < MAX_PLANETS; p += 1) {
      planets.push({ r: 0, omega: 0, phase0: 0, size: 0, kind: 0, x: 0, y: 0, z: 0 });
    }
    slots.push({
      index: -1, builtFor: -1, builtWith: 0,
      x: 0, y: 0, z: 0, d2: 0,
      tiltCos: 1, tiltSin: 0, nodeCos: 1, nodeSin: 0,
      planets, planetCount: 0,
    });
  }
  return slots;
}

/**
 * 카메라 목표점에서 가까운 항성을 가까운 순으로 채운다.
 * 반환값은 채워진 슬롯 수.
 */
export function findNear(slots, limit, stars, candidates, phase, v, cx, cy, cz, radius) {
  const core = coreOf(v);
  const ecc = eccOf(v);
  const m = v.armCount;
  const twist = v.armTwist;
  const r2max = radius * radius;

  let found = 0;
  for (let k = 0; k < candidates.length; k += 1) {
    const i = candidates[k];
    const s = stars[i];

    const theta = s.theta0 + phase / (s.a + core);
    const r = s.a * (1 + ecc * s.eccK * Math.cos(m * (theta - twist * s.aNorm)));
    const x = r * Math.cos(theta);
    const z = r * Math.sin(theta);

    const dx = x - cx;
    const dy = s.y - cy;
    const dz = z - cz;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 > r2max) continue;

    // 가까운 순으로 삽입. limit이 24 이하라 선형 삽입이 더 싸다
    if (found === limit && d2 >= slots[found - 1].d2) continue;
    let at = found < limit ? found : limit - 1;
    while (at > 0 && slots[at - 1].d2 > d2) {
      copySlot(slots[at], slots[at - 1]);
      at -= 1;
    }
    slots[at].index = i;
    slots[at].d2 = d2;
    slots[at].x = x;
    slots[at].y = s.y;
    slots[at].z = z;
    if (found < limit) found += 1;
  }

  for (let n = 0; n < found; n += 1) buildPlanets(slots[n], stars[slots[n].index], v);
  return found;
}

// 별 하나가 화면을 통째로 삼키지 않게 하는 상한. 이 안에서는 가까운 쪽이 이긴다
const MAX_PICK_PX = 160;
// 화면 거리가 사실상 같을 때만 앞쪽을 고르게 하는 아주 작은 가중치
const DEPTH_TIE = 1e-7;

/**
 * 화면의 한 점에서 가장 가까운 항성. 없으면 -1.
 *
 * `candidates`가 null이면 별 전부를 훑는다. 후보는 몇 천 개로 솎아둔 목록이라
 * 확대해서 화면에 별이 몇 백 개뿐일 때는 22px 안이 통째로 비어버린다.
 * 가까울 때 안 눌리는 게 그 때문이었다.
 *
 * 판정 반경은 **보이는 크기를 따라간다.** 고정 픽셀로 두면 확대했을 때
 * 눈에 보이는 발광 부분을 눌렀는데도 중심에서 멀다고 빗나간다.
 */
export function pickAt(stars, candidates, phase, v, cam, px, py, radiusPx) {
  const core = coreOf(v);
  const ecc = eccOf(v);
  const m = v.armCount;
  const twist = v.armTwist;
  const n = candidates === null ? stars.length : candidates.length;

  let best = -1;
  let bestScore = Infinity;

  for (let k = 0; k < n; k += 1) {
    const i = candidates === null ? k : candidates[k];
    const s = stars[i];
    const theta = s.theta0 + phase / (s.a + core);
    const r = s.a * (1 + ecc * s.eccK * Math.cos(m * (theta - twist * s.aNorm)));
    if (!cam.project(r * Math.cos(theta), s.y, r * Math.sin(theta))) continue;

    // render.js가 그리는 크기와 같은 식이다. 보이는 것을 누르면 잡혀야 한다
    let radius = s.size * v.starSize * cam.scale;
    if (radius < radiusPx) radius = radiusPx;
    else if (radius > MAX_PICK_PX) radius = MAX_PICK_PX;

    const dx = cam.px - px;
    const dy = cam.py - py;
    const d2 = dx * dx + dy * dy;
    if (d2 > radius * radius) continue;

    // 반경으로 나눠서 "이 별 안쪽 어디를 눌렀나"로 비교한다. 크게 보이는 별의
    // 한복판을 누른 것이 작은 별 가장자리를 스친 것보다 앞선다
    const score = Math.sqrt(d2) / radius + cam.pz * DEPTH_TIE;
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  }
  return best;
}

/** 슬롯의 정체성만 옮긴다. 행성 배열은 builtFor로 다시 만들어지므로 건드리지 않는다 */
function copySlot(dst, src) {
  dst.index = src.index;
  dst.d2 = src.d2;
  dst.x = src.x;
  dst.y = src.y;
  dst.z = src.z;
  // 삽입으로 자리가 밀리면 행성 배열과 주인이 어긋난다. 다시 만들게 표시한다
  dst.builtFor = -1;
}

function buildPlanets(slot, star, v) {
  const stamp = v.planetCount * 100 + v.systemScale;
  if (slot.builtFor === slot.index && slot.builtWith === stamp) return;
  slot.builtFor = slot.index;
  slot.builtWith = stamp;

  const rand = mulberry32(slot.index * 2654435761 + 12345);

  // 항성계마다 궤도면을 다르게 기울인다. 전부 은하면과 나란하면 3D로 안 보인다
  const tilt = (rand() - 0.5) * 1.1;
  const node = rand() * TAU;
  slot.tiltCos = Math.cos(tilt);
  slot.tiltSin = Math.sin(tilt);
  slot.nodeCos = Math.cos(node);
  slot.nodeSin = Math.sin(node);

  // 최소 둘. 하나뿐인 항성계가 자주 나오면 "항성계"로 안 읽힌다
  const count = Math.min(v.planetCount, 2 + ((rand() * Math.max(1, v.planetCount - 1)) | 0));
  slot.planetCount = Math.min(count, MAX_PLANETS);

  // 티티우스-보데식으로 바깥으로 갈수록 간격이 벌어진다. 고르게 두면 겹쳐 보인다
  let r = v.systemScale * 0.22;
  for (let i = 0; i < slot.planetCount; i += 1) {
    const p = slot.planets[i];
    p.r = r * (0.88 + rand() * 0.24);
    // 케플러 3법칙. 안쪽이 바깥보다 빠른 것은 여기서 나온다
    p.omega = 8 / Math.pow(p.r, 1.5);
    p.phase0 = rand() * TAU;
    p.size = v.systemScale * (0.012 + rand() * 0.026);
    p.kind = (rand() * 6) | 0;
    r *= 1.38 + rand() * 0.18;
  }
}

/** 행성의 월드 좌표. 항성계 국소 좌표를 기울이고 항성 위치를 더한다 */
export function planetAt(slot, p, time, speed) {
  const th = p.phase0 + p.omega * speed * time;
  const lx = p.r * Math.cos(th);
  const lz = p.r * Math.sin(th);
  return liftInto(slot, lx, lz, p);
}

/** 궤도 선을 그릴 때도 같은 변환이 필요하다 */
export function liftInto(slot, lx, lz, out) {
  // 궤도면을 X축으로 기울인다 (국소 y는 0이라 항이 하나 없다)
  const y2 = -lz * slot.tiltSin;
  const z2 = lz * slot.tiltCos;
  // 승교점 방향으로 Y축 회전
  out.x = slot.x + lx * slot.nodeCos + z2 * slot.nodeSin;
  out.y = slot.y + y2;
  out.z = slot.z - lx * slot.nodeSin + z2 * slot.nodeCos;
  return out;
}

/** 같은 항성이면 항상 같은 행성계가 나와야 한다. 시간에 의존하지 않는 씨앗 난수 */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
