/**
 * 별 분포 생성.
 *
 * 별은 위치를 직접 갖지 않는다. 궤도 파라미터(a, theta, y)만 갖고,
 * 실제 x/z는 orbit.js가 매 프레임 계산한다.
 * 팔 모양을 정하는 값(팔 수, 감김, 이심률)을 슬라이더로 즉시 반영하려면
 * 위치를 저장해두면 안 된다.
 *
 * 배열은 재사용한다. 별 8만 개를 다시 만들 때 배열까지 새로 만들 이유가 없다.
 */

import { starRGB } from './tint.js';

const TAU = Math.PI * 2;

// 성운 색. 실제로도 수소 발광은 붉고, 반사 성운은 푸르고, 산소는 청록이다
const NEBULA_RGB = [
  [1.0, 0.34, 0.52], // H II 붉은 분홍
  [0.55, 0.42, 1.0], // 보라
  [0.3, 0.72, 1.0],  // 반사 성운 파랑
  [0.32, 1.0, 0.86], // 산소 청록
  [1.0, 0.6, 0.3],   // 먼지에 물든 주황
];

export function generateDisk(out, v) {
  const count = v.starCount;
  if (out.length > count) out.length = count;

  const bulgeCount = Math.round(count * v.bulgeFraction);
  for (let i = 0; i < count; i += 1) {
    const s = i < out.length ? out[i] : (out[i] = makeStar());
    if (i < bulgeCount) placeBulge(s, v);
    else placeDisk(s, v);
  }
  return out;
}

function makeStar() {
  return {
    a: 0,      // 궤도 반지름 (팔 왜곡 전)
    aNorm: 0,  // a / diskRadius. 감김 계산에 쓴다
    theta0: 0, // t=0에서의 궤도상 위치. 현재 위치는 orbit.js가 계산한다
    eccK: 1,   // 이 별이 팔 왜곡을 얼마나 받는지
    y: 0,      // 원반 두께 방향. 궤도 운동과 무관하다
    x: 0, z: 0, // orbit.js가 채운다
    t: 0, size: 1, bright: 1,
    // 0이면 코어가 또렷한 별, 1이면 코어 없이 퍼지는 성운
    soft: 0,
    // 색은 여기서 한 번만 정한다. GPU 버퍼도 이 값을 그대로 복사한다
    r: 1, g: 1, b: 1,
    inBulge: false, // 항성계 후보를 고를 때 벌지를 건너뛰는 데 쓴다
  };
}

/**
 * 성운.
 *
 * 별과 완전히 같은 궤도식을 쓴다. 그래서 은하와 함께 돌고, 궤도가 겹치는 곳에
 * 저절로 몰려서 나선팔을 따라 늘어선다. 팔 위에 따로 배치하는 코드가 없다.
 *
 * 배열을 별과 나눠 두는 이유는 항성계 후보와 클릭 판정이 성운을 집으면 안 되기 때문이다.
 */
export function generateNebulae(out, v) {
  const count = v.nebulaCount;
  if (out.length > count) out.length = count;

  for (let i = 0; i < count; i += 1) {
    const s = i < out.length ? out[i] : (out[i] = makeStar());

    // 성운은 원반 중간대에 많다. 중심은 이미 벌지가 밝고 바깥은 가스가 옅다
    const a = v.diskRadius * (0.12 + Math.sqrt(Math.random()) * 0.82);
    s.a = a;
    s.aNorm = a / v.diskRadius;
    s.theta0 = Math.random() * TAU;
    s.eccK = 0.55 + Math.random() * 0.9;
    s.y = gauss() * v.thickness * v.diskRadius * 1.4;
    s.inBulge = false;

    s.soft = 1;
    s.size = v.nebulaSize * (0.45 + Math.random() * 1.3);
    s.bright = 0.06 + Math.random() * 0.1;
    s.t = 0.5;

    const c = NEBULA_RGB[(Math.random() * NEBULA_RGB.length) | 0];
    // 같은 팔레트만 쓰면 띠가 단조로워서 조금씩 흔든다
    s.r = Math.min(1, c[0] * (0.8 + Math.random() * 0.4));
    s.g = Math.min(1, c[1] * (0.8 + Math.random() * 0.4));
    s.b = Math.min(1, c[2] * (0.8 + Math.random() * 0.4));
  }
  return out;
}

function placeDisk(s, v) {
  // 지수 원반. 실제 은하의 표면 밝기가 반지름에 대해 지수로 떨어진다.
  // 균일하게 뽑으면 바깥이 허옇게 뜨고 중심이 비어 보인다
  const scale = v.diskRadius * 0.32;
  let a;
  do {
    a = -Math.log(1 - Math.random()) * scale;
  } while (a > v.diskRadius);

  s.a = a + v.diskRadius * 0.03;
  s.aNorm = s.a / v.diskRadius;
  s.inBulge = false;
  // 같은 반지름의 별이 전부 똑같이 찌그러지면 팔이 종잇장처럼 얇아진다
  s.eccK = 0.55 + Math.random() * 0.9;

  // 안쪽이 두껍고 바깥이 얇다. 실제 원반도 중심으로 갈수록 부푼다
  s.y = gauss() * v.thickness * v.diskRadius * (0.35 + 0.65 * Math.exp(-s.aNorm * 2.2));

  // 물질팔은 별을 처음부터 나선 위에 올려둔다. 밀도파는 고르게 뿌린다
  s.theta0 = v.armMode === 'material' ? armTheta(s.aNorm, v) : Math.random() * TAU;

  tint(s, s.aNorm);
}

function placeBulge(s, v) {
  // 구 내부 균일 분포. 부피가 r³이라 세제곱근을 씌운다
  const r = v.bulgeRadius * v.diskRadius * Math.cbrt(Math.random());
  const u = Math.random() * 2 - 1;
  const ring = Math.sqrt(1 - u * u);

  s.a = Math.max(r * ring, v.diskRadius * 0.004);
  s.aNorm = s.a / v.diskRadius;
  s.theta0 = Math.random() * TAU;
  s.inBulge = true;
  // 벌지는 원반 팔에 참여하지 않는다. 여기까지 찌그러뜨리면 중심이 막대처럼 뭉친다
  s.eccK = 0.08;
  s.y = r * u;

  tint(s, 0);
}

function armTheta(aNorm, v) {
  const arm = (Math.random() * v.armCount) | 0;
  return v.armTwist * aNorm + (arm * TAU) / v.armCount + gauss() * v.armWidth;
}

/** 중심은 늙은 별(주황·노랑), 바깥은 젊은 별(청백). t 0=주황, 1=청백 */
function tint(s, rel) {
  let t = 0.12 + rel * 0.62 + (Math.random() - 0.5) * 0.28;
  s.size = 0.7 + Math.random() * 1.4;
  s.bright = 0.3 + Math.random() * 0.5;
  s.soft = 0;

  // 소수의 밝은 청색 거성. 팔이 밀도가 높으니 저절로 팔에 몰려 보인다
  if (Math.random() < 0.025) {
    t = 0.86 + Math.random() * 0.14;
    s.size *= 3.2;
    s.bright *= 2.6;
  }

  s.t = t < 0 ? 0 : t > 1 ? 1 : t;
  starRGB(s.t, rgb, 0);
  s.r = rgb[0];
  s.g = rgb[1];
  s.b = rgb[2];
}

// tint에서만 쓰는 임시 자리. 별 40만 개에 배열을 40만 개 만들 수는 없다
const rgb = [0, 0, 0];

/** 균등난수 셋을 더하면 정규분포에 충분히 가깝다. 표준편차가 0.5라 2를 곱한다 */
function gauss() {
  return (Math.random() + Math.random() + Math.random() - 1.5) * 2;
}
