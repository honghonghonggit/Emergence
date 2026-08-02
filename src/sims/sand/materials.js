/**
 * 물질 표.
 *
 * 규칙을 물질마다 if로 나누면 물질을 하나 늘릴 때마다 규칙 코드를 건드리게 된다.
 * 대신 성질(종류·밀도·가연성)만 표에 적고, 규칙은 그 성질을 읽어서 굴린다.
 *
 * 밀도는 "무거운 쪽이 가라앉는다" 하나로 낙하와 부력을 동시에 처리하려고 둔 값이다.
 * 빈칸도 공기로 보고 1을 준다. 모래(5)는 공기를 밀어내고 떨어지고,
 * 나중에 나올 증기(0.2)는 반대로 공기에 밀려 올라간다.
 */

export const EMPTY = 0;
export const SAND = 1;
export const WATER = 2;
export const STONE = 3;

export const K_EMPTY = 0;
export const K_SOLID = 1;
export const K_POWDER = 2;
export const K_LIQUID = 3;
export const K_GAS = 4;
export const K_FIRE = 5;

export const MATERIALS = [
  { id: EMPTY, name: '지우개', kind: K_EMPTY, density: 1, rgb: [13, 15, 21], vary: 0 },
  { id: SAND, name: '모래', kind: K_POWDER, density: 5, rgb: [212, 176, 98], vary: 28 },
  { id: WATER, name: '물', kind: K_LIQUID, density: 2, rgb: [56, 118, 206], vary: 16 },
  // 돌은 밀도를 크게 줘서 어떤 물질도 밀어낼 수 없게 한다. 규칙에 예외를 두지 않으려는 것
  { id: STONE, name: '돌', kind: K_SOLID, density: 99, rgb: [116, 121, 134], vary: 24 },
];

/** 칸마다 갖는 명암 단계. 8로 고정한 이유는 render.js의 << 3 참고 */
export const SHADES = 8;

export const KINDS = Uint8Array.from(MATERIALS, (m) => m.kind);
export const DENSITY = Float32Array.from(MATERIALS, (m) => m.density);

/** 드롭다운용. select의 값은 언제나 문자열로 돌아오므로 value도 문자열로 둔다 */
export const MATERIAL_OPTIONS = MATERIALS.map((m) => ({ value: String(m.id), label: m.name }));

/**
 * 물질 × 명암 8단계를 미리 구운 색표.
 * 칸마다 색을 계산하면 12만 번이 되므로 렌더러는 이 배열만 읽는다.
 */
export function buildPalette(littleEndian) {
  const pal = new Uint32Array(MATERIALS.length * SHADES);
  for (const m of MATERIALS) {
    for (let s = 0; s < SHADES; s += 1) {
      // 같은 물질이라도 칸마다 조금씩 달라야 덩어리가 단색 블록으로 안 보인다
      const k = (s / (SHADES - 1) - 0.5) * 2 * m.vary;
      pal[m.id * SHADES + s] = pack(m.rgb[0] + k, m.rgb[1] + k, m.rgb[2] + k, littleEndian);
    }
  }
  return pal;
}

function pack(r, g, b, littleEndian) {
  const cr = clamp8(r);
  const cg = clamp8(g);
  const cb = clamp8(b);
  return littleEndian
    ? ((255 << 24) | (cb << 16) | (cg << 8) | cr) >>> 0
    : ((cr << 24) | (cg << 16) | (cb << 8) | 255) >>> 0;
}

function clamp8(x) {
  const v = x | 0;
  return v < 0 ? 0 : v > 255 ? 255 : v;
}
