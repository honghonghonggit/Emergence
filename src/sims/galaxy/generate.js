/**
 * 별 분포 생성.
 *
 * 1단계는 구름(구) 하나뿐이다. 2단계에서 원반·벌지·궤도 파라미터가 여기에 붙는다.
 * 배열은 재사용한다. 별 5만 개를 다시 만들 때 배열까지 새로 만들 이유가 없다.
 */

export function generateCloud(out, count, radius) {
  // 줄어들 때는 잘라내고, 늘어날 때만 새로 만든다
  if (out.length > count) out.length = count;

  for (let i = 0; i < count; i += 1) {
    const star = i < out.length ? out[i] : (out[i] = makeStar());
    place(star, radius);
  }
  return out;
}

function makeStar() {
  return { x: 0, y: 0, z: 0, t: 0, size: 1, bright: 1 };
}

function place(star, radius) {
  // 구 표면 균일 분포. z를 [-1,1]에서 균일하게 뽑아야 극이 몰리지 않는다
  const u = Math.random() * 2 - 1;
  const theta = Math.random() * Math.PI * 2;
  const ring = Math.sqrt(1 - u * u);

  // 부피가 r³에 비례하므로 세제곱근을 씌워야 밀도가 고르다.
  // (원반은 면적이 r²이라 제곱근이었다 — 차원이 하나 늘면 지수도 늘어난다)
  const r = radius * Math.cbrt(Math.random());

  star.x = r * ring * Math.cos(theta);
  star.y = r * u;
  star.z = r * ring * Math.sin(theta);

  // 실제 하늘도 어두운 별이 압도적으로 많다. 제곱해서 0쪽으로 몰아둔다
  const t = Math.random() ** 2.2;
  star.t = t;
  star.size = 0.8 + t * 5.5;
  star.bright = 0.35 + t * 0.85;
}
