/**
 * 셰이더 원본 세 개.
 *
 * 전부 화면을 덮는 삼각형 하나에 프래그먼트를 흘리는 형태다. 정점 셰이더가
 * 할 일이 없어서 하나를 세 프로그램이 나눠 쓴다.
 *
 * sampler2D의 기본 정밀도는 lowp다. 그대로 두면 RGBA32F 텍스처에서 읽어와도
 * 농도가 8비트로 뭉개진다. uState는 반드시 highp로 선언한다.
 */

export const QUAD_VERT = `
precision highp float;
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

/**
 * Gray-Scott 한 스텝. field.js의 step()과 같은 식이어야 한다.
 *
 *   A' = A + (Da·∇²A - A·B² + f·(1-A)) · dt
 *   B' = B + (Db·∇²B + A·B² - (k+f)·B) · dt
 *
 * 가장자리 되감기는 텍스처의 REPEAT 래핑이 대신한다. CPU에서 xl/xr 표를
 * 구웠던 자리가 여기서는 텍스처 파라미터 한 줄이다.
 */
export const STEP_FRAG = `
precision highp float;
varying vec2 vUv;
uniform highp sampler2D uState;
uniform vec2 uTexel;
uniform vec4 uRate;   // Da, Db, f, k
uniform float uDt;

// field.js의 ORTHO / DIAG와 같은 값이어야 한다. 한쪽만 고치면 두 엔진이 갈라진다
const float ORTHO = 0.2;
const float DIAG = 0.05;

vec2 at(vec2 o) { return texture2D(uState, vUv + o * uTexel).rg; }

void main() {
  vec2 c = at(vec2(0.0, 0.0));

  vec2 lap =
      ORTHO * (at(vec2(-1.0, 0.0)) + at(vec2(1.0, 0.0)) + at(vec2(0.0, -1.0)) + at(vec2(0.0, 1.0)))
    + DIAG * (at(vec2(-1.0, -1.0)) + at(vec2(1.0, -1.0)) + at(vec2(-1.0, 1.0)) + at(vec2(1.0, 1.0)))
    - c;

  // A·B². 두 식에 부호만 바꿔 들어간다. A가 준 만큼 B가 정확히 받는다
  float abb = c.r * c.g * c.g;

  float a = c.r + (uRate.x * lap.r - abb + uRate.z * (1.0 - c.r)) * uDt;
  float b = c.g + (uRate.y * lap.g + abb - (uRate.w + uRate.z) * c.g) * uDt;

  // 농도는 0~1을 벗어날 수 없다. 한 칸이 튀면 다음 스텝에 이웃으로 번진다
  gl_FragColor = vec4(clamp(a, 0.0, 1.0), clamp(b, 0.0, 1.0), 0.0, 1.0);
}
`;

/**
 * 붓. field.js의 paint()/line()이 하던 일을 한 패스로 한다.
 *
 * CPU는 원을 여러 번 찍어 선을 만들지만 여기서는 선분까지의 거리를 바로 잰다.
 * 결과는 오히려 더 고르다 — 겹쳐 찍힌 자리가 더 진해지는 일이 없다.
 */
export const BRUSH_FRAG = `
precision highp float;
varying vec2 vUv;
uniform highp sampler2D uState;
uniform vec2 uSize;    // cols, rows
uniform vec2 uP0;
uniform vec2 uP1;
uniform vec2 uBrush;   // 반지름, 세기
uniform vec2 uTarget;  // 뿌리기 (0,1) / 지우기 (1,0)

void main() {
  vec2 c = texture2D(uState, vUv).rg;

  // 프래그먼트는 픽셀 중심이라 0.5칸 밀려 있다. CPU는 정수 칸 좌표로 재므로 맞춘다
  vec2 p = vUv * uSize - 0.5;

  vec2 d = uP1 - uP0;
  float t = clamp(dot(p - uP0, d) / max(dot(d, d), 1e-6), 0.0, 1.0);
  float r = length(p - (uP0 + d * t)) / max(uBrush.x, 1.0);

  // 가장자리를 딱 잘라 칠하면 원의 계단이 그대로 무늬의 씨앗이 되어 붓 자국이 남는다
  float w = uBrush.y * max(1.0 - r * r, 0.0);

  gl_FragColor = vec4(mix(c, uTarget, w), 0.0, 1.0);
}
`;

/** B 농도를 램프 텍스처로 찍는다. render.js의 색 계산과 같은 식이다 */
export const VIEW_FRAG = `
precision highp float;
varying vec2 vUv;
uniform highp sampler2D uState;
uniform sampler2D uPalette;
uniform vec2 uRange;   // 하한, 상한

void main() {
  // 텍스처 0행은 격자 0행인데 캔버스는 위가 0행이다. 여기서 한 번 뒤집어야
  // 붓으로 찍은 자리와 화면이 어긋나지 않는다
  float b = texture2D(uState, vec2(vUv.x, 1.0 - vUv.y)).g;

  // 상한이 하한보다 낮으면 음수가 되어 색이 뒤집힌다. CPU와 같은 동작이다
  float d = uRange.y - uRange.x;
  if (abs(d) < 1e-6) d = 1e-6;

  float t = clamp((b - uRange.x) / d, 0.0, 1.0);
  gl_FragColor = vec4(texture2D(uPalette, vec2(t, 0.5)).rgb, 1.0);
}
`;
