/**
 * 회전 곡선과 매 프레임 위치 계산.
 *
 * 별끼리는 서로 끌지 않는다. 각 별은 은하 전체가 만드는 고정 퍼텐셜만 느낀다.
 * 그래서 O(N)이고, 별 하나당 삼각함수 세 번이면 끝난다.
 *
 * 나선팔은 여기서 나온다. 궤도를 팔 수만큼 접힌 대칭으로 살짝 찌그러뜨리고,
 * 찌그러진 방향을 반지름에 비례해 돌려두면 궤도들이 겹치는 띠가 생긴다.
 * 이 곡선은 시간에 대해 변하지 않으므로 팔은 감기지 않는다. 별만 팔을 통과한다.
 */

export function advance(stars, dt, v) {
  const step = dt * v.timeScale;

  // 회전 곡선: v(a) = v0·a/(a+core) → Ω = v0/(a+core).
  // 중심 근처는 강체처럼 같이 돌고, 바깥은 속도가 평평해진다.
  // 실제 은하의 회전 곡선이 바깥에서 평평한 것이 암흑물질 증거로 쓰이는 그 곡선이다.
  const core = v.diskRadius * 0.12;
  const v0 = v.rotationSpeed;

  const m = v.armCount;
  const twist = v.armTwist;
  // 물질팔은 팔이 배치에서 나와야 한다. 여기서 찌그러뜨리면 두 원인이 섞인다
  const ecc = v.armMode === 'material' ? 0 : v.eccentricity;

  for (let i = 0; i < stars.length; i += 1) {
    const s = stars[i];
    s.theta += (v0 / (s.a + core)) * step;

    const r = s.a * (1 + ecc * s.eccK * Math.cos(m * (s.theta - twist * s.aNorm)));
    s.x = r * Math.cos(s.theta);
    s.z = r * Math.sin(s.theta);
  }
}
