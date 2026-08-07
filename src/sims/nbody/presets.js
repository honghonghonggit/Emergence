/**
 * 초기 배치들.
 *
 * 각 프리셋은 천체 서술자 배열을 반환한다: { x, y, vx, vy, mass, t }
 * t는 0~1 사이의 "무거운 정도"로, 색을 정하는 데만 쓴다.
 * 실제 천체 객체를 만드는 것은 nbody.js의 몫이다.
 *
 * 원 궤도가 되려면 접선 속도가 √(G·M/r)이어야 한다. 아래 식들은 전부 여기서 나온다.
 */

const TAU = Math.PI * 2;

export const PRESETS = [
  { value: 'disk', label: '태양계형' },
  { value: 'binary', label: '이중성계' },
  { value: 'three', label: '삼체 문제' },
  { value: 'collision', label: '은하 충돌' },
];

export function buildPreset(name, w, h, v) {
  const cx = w / 2;
  const cy = h / 2;
  const outer = Math.min(w, h) * v.diskSpread;

  switch (name) {
    case 'binary':
      return binary(cx, cy, outer, v);
    case 'three':
      return three(cx, cy, outer, v);
    case 'collision':
      return collision(cx, cy, outer, v, w);
    default:
      return disk(cx, cy, outer, v);
  }
}

/** 중심별 하나 + 원 궤도 위성들 */
function disk(cx, cy, outer, v) {
  const out = [];
  if (v.centralMass > 0) {
    out.push({ x: cx, y: cy, vx: 0, vy: 0, mass: v.centralMass, t: 1 });
  }
  addRing(out, cx, cy, 0, 0, outer * 0.15, outer, v.bodyCount - out.length, v.centralMass, v);
  return out;
}

/**
 * 무거운 별 둘이 서로 공전 + 바깥을 도는 잔해.
 * 같은 질량 m이 거리 D로 떨어져 돌 때 각자의 속력은 √(G·m/2D).
 */
function binary(cx, cy, outer, v) {
  const out = [];
  const m = v.centralMass / 2;
  const d = outer * 0.3;
  const speed = Math.sqrt((v.G * m) / (2 * d));

  out.push({ x: cx - d / 2, y: cy, vx: 0, vy: -speed, mass: m, t: 1 });
  out.push({ x: cx + d / 2, y: cy, vx: 0, vy: speed, mass: m, t: 1 });

  // 잔해는 쌍성 바깥에서 둘의 합쳐진 질량을 하나로 보고 돈다.
  // 너무 가까우면 쌍성이 도는 동안 중력 방향이 계속 흔들려서 죄다 튕겨 나간다.
  // 안쪽 경계를 분리 거리의 2.5배로 잡아야 원 궤도 근사가 성립한다
  addRing(out, cx, cy, 0, 0, d * 2.5, outer, v.bodyCount - 2, v.centralMass, v);
  return out;
}

/**
 * 비슷한 질량 셋이 정삼각형으로 회전하는 배치(라그랑주 해).
 * 변의 길이가 s일 때 각자의 속력은 √(G·m/s). 수학적으로는 주기해지만
 * 아주 작은 교란에도 무너지므로, 잔해를 섞으면 곧 카오스로 간다.
 */
function three(cx, cy, outer, v) {
  const out = [];
  const m = v.centralMass / 3;
  const radius = outer * 0.42;
  const side = radius * Math.sqrt(3);
  const speed = Math.sqrt((v.G * m) / side);

  for (let i = 0; i < 3; i += 1) {
    const angle = (i / 3) * TAU;
    out.push({
      x: cx + Math.cos(angle) * radius,
      y: cy + Math.sin(angle) * radius,
      vx: -Math.sin(angle) * speed,
      vy: Math.cos(angle) * speed,
      mass: m,
      t: 1,
    });
  }

  // 셋의 궤도를 흐트러뜨리지 않도록 잔해는 아주 가볍게 둔다. 카오스를 눈으로 보여주는 역할
  const rest = v.bodyCount - 3;
  for (let i = 0; i < rest; i += 1) {
    const angle = Math.random() * TAU;
    const r = radius * 1.6 + Math.random() * (outer - radius * 1.6);
    const speedR = Math.sqrt((v.G * v.centralMass) / r);
    out.push({
      x: cx + Math.cos(angle) * r,
      y: cy + Math.sin(angle) * r,
      vx: -Math.sin(angle) * speedR,
      vy: Math.cos(angle) * speedR,
      mass: 0.5,
      t: 0,
    });
  }
  return out;
}

/** 원반 두 개가 서로를 향해 비껴 들어온다. 정면으로 두면 그냥 관통해서 세로로 어긋나게 둔다 */
function collision(cx, cy, outer, v, w) {
  const out = [];
  const m = v.centralMass / 2;
  const r = outer * 0.45;
  const gap = Math.min(w * 0.22, outer * 1.2);
  // 접근 속도를 탈출 속도 근처로 두면 스쳐 지나가 그대로 화면 밖으로 사라진다.
  // 절반쯤으로 낮춰야 서로 붙잡혀 섞인다
  const approach = Math.sqrt((v.G * v.centralMass) / (gap * 2)) * 0.45;
  const half = Math.floor((v.bodyCount - 2) / 2);

  for (const side of [-1, 1]) {
    const gx = cx + side * gap;
    const gy = cy + side * outer * 0.22; // 비껴 지나가게 하는 오프셋
    const bulkX = -side * approach;

    out.push({ x: gx, y: gy, vx: bulkX, vy: 0, mass: m, t: 1 });
    addRing(out, gx, gy, bulkX, 0, r * 0.15, r, half, m, v);
  }
  return out;
}

/**
 * 중심(gx, gy)을 도는 위성 고리를 채운다.
 * bulk 속도는 무리 전체가 함께 움직일 때 쓴다(은하 충돌).
 */
function addRing(out, gx, gy, bulkX, bulkY, inner, outer, count, centralMass, v) {
  // 위성 총질량이 중심 질량의 20%를 넘는 일이 흔하다. 이걸 빼고 √(GM/r)을 쓰면
  // 실제 중력보다 느리게 출발해서 안쪽으로 말려들고, 근접 조우로 튕겨 나간다.
  // t가 0~1 균등의 제곱이므로 평균은 1/3 — 위성 한 개의 기대 질량은 아래와 같다
  const meanMass = 1 + (v.massMax - 1) / 3;
  const ringMass = count * meanMass;

  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * TAU;
    // 반지름을 균등하게 뽑으면 안쪽이 빽빽해진다. 제곱근을 씌워야 면적당 밀도가 고르다
    const r = inner + (outer - inner) * Math.sqrt(Math.random());

    // 무거운 천체는 드물고 가벼운 것이 많은 분포
    const t = Math.random() ** 2;
    // 껍질 정리: 반지름 r인 원 안쪽 질량만 끌어당긴다. 밀도가 고르면 면적비 = (r/outer)²
    const enclosed = centralMass + ringMass * (r / outer) ** 2;
    const speed = enclosed > 0 ? Math.sqrt((v.G * enclosed) / r) : 0;

    out.push({
      x: gx + Math.cos(angle) * r,
      y: gy + Math.sin(angle) * r,
      vx: bulkX - Math.sin(angle) * speed,
      vy: bulkY + Math.cos(angle) * speed,
      mass: 1 + t * (v.massMax - 1),
      t,
    });
  }
}
