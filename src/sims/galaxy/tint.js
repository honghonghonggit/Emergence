/**
 * 별의 색온도.
 *
 * 색상환을 주황→파랑으로 훑으면 중간이 초록이 되거나 채도가 안 떨어져서
 * 크리스마스 조명처럼 보인다. 실제 별은 중간(약 6000K)에서 **흰색**을 지난다.
 * 흑체 색을 몇 지점만 찍어 선형 보간한다.
 *
 * DOM을 쓰지 않는다. GPU 버퍼를 채울 때도, Canvas 스프라이트를 구울 때도,
 * HUD에 분광형을 쓸 때도 같은 램프여야 색이 어긋나지 않는다.
 */

// t, r, g, b
const RAMP = [
  [0.0, 1.0, 0.6, 0.34],
  [0.25, 1.0, 0.78, 0.55],
  [0.45, 1.0, 0.93, 0.8],
  // 흰 점은 정확히 중성이어야 한다. 파랑이 조금이라도 모자라면 초록이 최대가 된다
  [0.6, 1.0, 1.0, 1.0],
  [0.78, 0.85, 0.9, 1.0],
  [1.0, 0.64, 0.77, 1.0],
];

/** out[at], out[at+1], out[at+2]에 0~1 RGB를 쓴다. 배열을 새로 만들지 않는다 */
export function starRGB(t, out, at) {
  const x = t < 0 ? 0 : t > 1 ? 1 : t;
  let i = 1;
  while (i < RAMP.length - 1 && x > RAMP[i][0]) i += 1;

  const lo = RAMP[i - 1];
  const hi = RAMP[i];
  const k = (x - lo[0]) / (hi[0] - lo[0]);

  out[at] = lo[1] + (hi[1] - lo[1]) * k;
  out[at + 1] = lo[2] + (hi[2] - lo[2]) * k;
  out[at + 2] = lo[3] + (hi[3] - lo[3]) * k;
  return out;
}

const scratch = [0, 0, 0];

/** Canvas 색 문자열. 스프라이트를 구울 때만 쓰므로 문자열을 만들어도 된다 */
export function starCss(t, alpha, lighten = 0) {
  starRGB(t, scratch, 0);
  const r = Math.round(255 * Math.min(1, scratch[0] + lighten));
  const g = Math.round(255 * Math.min(1, scratch[1] + lighten));
  const b = Math.round(255 * Math.min(1, scratch[2] + lighten));
  return `rgba(${r},${g},${b},${alpha})`;
}

/** HUD용 분광형. 온도 순서대로 M(차가움) → O(뜨거움) */
export function spectralClass(t) {
  if (t < 0.13) return 'M';
  if (t < 0.33) return 'K';
  if (t < 0.52) return 'G';
  if (t < 0.68) return 'F';
  if (t < 0.85) return 'A';
  return 'B';
}
