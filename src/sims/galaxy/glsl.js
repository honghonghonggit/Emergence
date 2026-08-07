/**
 * 은하 셰이더 원본.
 *
 * 정점 버퍼의 칸 배치(FLOATS/STRIDE)를 셰이더 선언 바로 옆에 둔다. 이 둘이
 * 어긋나면 별이 엉뚱한 자리에 찍히는데, 두 파일에 나뉘어 있으면 한쪽만 고치기
 * 쉽다. 실제로 이 계약이 이 파일의 전부다.
 *
 * 궤도식은 orbit.js의 positionOf와 같아야 한다. 한쪽만 고치면 CPU 경로와
 * GPU 경로가 다른 은하를 그린다.
 */

export const FLOATS = 11; // a, aNorm, theta0, eccK, y, size, bright, soft, r, g, b
export const STRIDE = FLOATS * 4;

export const VERT = `
precision highp float;

attribute vec4 aOrbit;  // a, aNorm, theta0, eccK
attribute vec4 aStar;   // y, size, bright, soft
attribute vec3 aColor;

uniform float uPhase;
uniform float uCore;
uniform float uArm;
uniform float uTwist;
uniform float uEcc;

uniform vec3 uCamPos;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec3 uFwd;
uniform float uFocal;
uniform vec2 uViewport;
uniform float uDpr;

uniform float uStarSize;
uniform float uExposure;
uniform float uDepthFade;
uniform float uFadeRef;
uniform float uMaxSize;

varying vec4 vColor;
varying float vSoft;

void main() {
  vSoft = aStar.w;
  // orbit.js의 positionOf와 같은 식이어야 한다. 한쪽만 고치면 CPU/GPU가 갈라진다
  float theta = aOrbit.z + uPhase / (aOrbit.x + uCore);
  float r = aOrbit.x * (1.0 + uEcc * aOrbit.w * cos(uArm * (theta - uTwist * aOrbit.y)));
  vec3 p = vec3(r * cos(theta), aStar.x, r * sin(theta));

  vec3 d = p - uCamPos;
  float vz = dot(d, uFwd);
  if (vz <= 1.0) {
    // 클립 밖으로 보내면 래스터라이저가 알아서 버린다
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    vColor = vec4(0.0);
    return;
  }

  float s = uFocal / vz;
  float sx = uViewport.x * 0.5 + dot(d, uRight) * s;
  float sy = uViewport.y * 0.5 - dot(d, uUp) * s;
  gl_Position = vec4((sx / uViewport.x) * 2.0 - 1.0, 1.0 - (sy / uViewport.y) * 2.0, 0.0, 1.0);

  // half는 GLSL 예약어라 쓸 수 없다
  float want = aStar.y * uStarSize * s;
  float hs = clamp(want, 0.35, uMaxSize);
  gl_PointSize = hs * 2.0 * uDpr;

  // 원근으로 이미 작아지지만, 거리에 따라 더 어두워져야 깊이가 읽힌다
  float alpha = aStar.z * uExposure * (uFadeRef / (uFadeRef + vz * uDepthFade));

  // 은하 안으로 들어가면 코앞의 별이 상한에 걸린다. 상한을 넘긴 만큼 어둡게 해야
  // 총 광량이 계속 커지지 않는다. 안 그러면 화면이 하얗게 타버린다
  alpha /= max(want / uMaxSize, 1.0);
  vColor = vec4(aColor, alpha);
}
`;

export const FRAG = `
precision mediump float;
varying vec4 vColor;
varying float vSoft;

void main() {
  vec2 d = gl_PointCoord - vec2(0.5);
  float r2 = dot(d, d) * 4.0;
  if (r2 > 1.0) discard;

  float fall = 1.0 - r2;
  float glow = fall * fall * fall;
  float core = pow(fall, 24.0);

  vec3 star = mix(vColor.rgb, vec3(1.0), core) * (glow + core * 1.6);
  // 성운은 코어가 없다. 흰 점이 박히면 별인지 구름인지 알 수 없게 된다
  vec3 cloud = vColor.rgb * fall * fall * 0.5;

  // 가산 합성이라 알파 채널이 필요 없다. 밝기를 색에 곱해서 더한다
  gl_FragColor = vec4(mix(star, cloud, vSoft) * vColor.a, 1.0);
}
`;

export const BG_VERT = `
precision highp float;
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

export const BG_FRAG = `
precision mediump float;
varying vec2 vUv;
uniform float uAspect;
void main() {
  float d = length(vec2(vUv.x * uAspect, vUv.y)) / 1.35;
  float k = clamp(1.0 - d, 0.0, 1.0);
  vec3 c = vec3(0.004, 0.008, 0.04) + vec3(0.055, 0.065, 0.14) * k * k;
  gl_FragColor = vec4(c, 1.0);
}
`;
