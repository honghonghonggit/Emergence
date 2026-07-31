/**
 * 회전 곡선과 궤도상의 위치.
 *
 * 별끼리는 서로 끌지 않는다. 각 별은 은하 전체가 만드는 고정 퍼텐셜만 느낀다.
 * 그래서 O(N)이고, 별 하나당 삼각함수 세 번이면 끝난다.
 *
 * 나선팔은 여기서 나온다. 궤도를 팔 수만큼 접힌 대칭으로 살짝 찌그러뜨리고,
 * 찌그러진 방향을 반지름에 비례해 돌려두면 궤도들이 겹치는 띠가 생긴다.
 * 이 곡선은 시간에 대해 변하지 않으므로 팔은 감기지 않는다. 별만 팔을 통과한다.
 *
 * 위치는 누적이 아니라 phase의 함수다. 같은 식을 GPU 셰이더도 그대로 쓰는데,
 * 프레임마다 조금씩 더해나가는 방식이면 CPU와 GPU의 상태가 갈라진다.
 */

/**
 * 회전 곡선: v(a) = v₀·a/(a+core) → Ω = v₀/(a+core).
 * 중심 근처는 강체처럼 같이 돌고, 바깥은 속도가 평평해진다.
 * 실제 은하의 회전 곡선이 바깥에서 평평한 것이 암흑물질 증거로 쓰이는 그 곡선이다.
 *
 * 시간이 아니라 phase(= ∫v₀·dt)를 누적하는 이유는 회전 속도 슬라이더 때문이다.
 * theta = theta0 + Ω·t로 두면 v₀를 바꾸는 순간 모든 별의 각도가 한꺼번에 다시
 * 계산되어 은하가 통째로 순간이동한다. v₀를 적분 안에 넣으면 속도만 바뀐다.
 */
export function coreOf(v) {
  return v.diskRadius * 0.12;
}

/** 물질팔은 팔이 배치에서 나와야 한다. 궤도까지 찌그러뜨리면 두 원인이 섞인다 */
export function eccOf(v) {
  return v.armMode === 'material' ? 0 : v.eccentricity;
}

/** 별 하나의 현재 위치. 추적 중인 항성을 매 프레임 따라갈 때 이것만 부른다 */
export function positionOf(s, phase, v, out) {
  const theta = s.theta0 + phase / (s.a + coreOf(v));
  const r = s.a * (1 + eccOf(v) * s.eccK * Math.cos(v.armCount * (theta - v.armTwist * s.aNorm)));
  out.x = r * Math.cos(theta);
  out.y = s.y;
  out.z = r * Math.sin(theta);
  return out;
}

/** Canvas 2D 렌더러용. WebGL 경로에서는 부르지 않는다 (셰이더가 같은 일을 한다) */
export function advanceAll(stars, phase, v) {
  const core = coreOf(v);
  const m = v.armCount;
  const twist = v.armTwist;
  const ecc = eccOf(v);

  for (let i = 0; i < stars.length; i += 1) {
    const s = stars[i];
    const theta = s.theta0 + phase / (s.a + core);
    const r = s.a * (1 + ecc * s.eccK * Math.cos(m * (theta - twist * s.aNorm)));
    s.x = r * Math.cos(theta);
    s.z = r * Math.sin(theta);
  }
}

/**
 * phase를 theta0에 접어 넣는다. 호출한 쪽은 phase를 0으로 되돌려야 한다.
 *
 * GPU는 float32라 유효자릿수가 24비트다. phase가 계속 커지면 각도의 해상도가
 * 떨어져 별이 미세하게 떤다. 위치 오차는 대략 phase × 6e-8 world unit이라
 * 50만쯤에서 접어주면 눈에 보이는 일이 없다.
 */
export const FOLD_AT = 500000;

export function foldTime(stars, phase, v) {
  const TAU = Math.PI * 2;
  const core = coreOf(v);
  for (let i = 0; i < stars.length; i += 1) {
    const s = stars[i];
    s.theta0 = (s.theta0 + phase / (s.a + core)) % TAU;
  }
}
