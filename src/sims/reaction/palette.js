/**
 * 색 램프. CPU와 GPU가 같은 표를 쓴다.
 *
 * 엔진을 바꿨을 때 화면 색이 미묘하게 달라지면, 계산이 다른 건지 색이 다른 건지
 * 구분할 방법이 없어진다. 램프는 여기 한 곳에만 둔다.
 *
 * CPU는 Uint32 픽셀 표로, GPU는 256×1 텍스처로 같은 값을 받아 간다.
 */

// 배경(B 없음) → 무늬 속(B 많음). 어두운 쪽을 길게 잡아야 무늬의 윤곽이 뚜렷하다
const RAMP = [
  [0.0, 10, 12, 20],
  [0.35, 24, 62, 112],
  [0.62, 58, 154, 190],
  [0.84, 176, 222, 214],
  [1.0, 255, 250, 236],
];

export const LEVELS = 256;

// 픽셀 하나를 Uint32로 쓰는 게 R·G·B·A를 따로 쓰는 것보다 빠르다. 대신 바이트 순서를 탄다
const LITTLE_ENDIAN = (() => {
  const probe = new Uint8Array(4);
  new Uint32Array(probe.buffer)[0] = 1;
  return probe[0] === 1;
})();

export const PALETTE_RGBA = new Uint8Array(LEVELS * 4);
export const PALETTE_U32 = new Uint32Array(LEVELS);

for (let i = 0; i < LEVELS; i += 1) {
  const t = i / (LEVELS - 1);
  let s = 0;
  while (s < RAMP.length - 2 && t > RAMP[s + 1][0]) s += 1;
  const [t0, r0, g0, b0] = RAMP[s];
  const [t1, r1, g1, b1] = RAMP[s + 1];
  const u = (t - t0) / (t1 - t0);
  const r = Math.round(r0 + (r1 - r0) * u);
  const g = Math.round(g0 + (g1 - g0) * u);
  const b = Math.round(b0 + (b1 - b0) * u);

  PALETTE_RGBA[i * 4] = r;
  PALETTE_RGBA[i * 4 + 1] = g;
  PALETTE_RGBA[i * 4 + 2] = b;
  PALETTE_RGBA[i * 4 + 3] = 255;

  PALETTE_U32[i] = LITTLE_ENDIAN
    ? (255 << 24) | (b << 16) | (g << 8) | r
    : (r << 24) | (g << 16) | (b << 8) | 255;
}
