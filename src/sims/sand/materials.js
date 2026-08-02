/**
 * 물질 표.
 *
 * 규칙을 물질마다 if로 나누면 물질을 하나 늘릴 때마다 규칙 코드를 건드리게 된다.
 * 대신 성질(종류·밀도·가연성)만 표에 적고, 규칙은 그 성질을 읽어서 굴린다.
 *
 * 밀도는 "무거운 쪽이 가라앉는다" 하나로 낙하와 부력을 동시에 처리하려고 둔 값이다.
 * 빈칸도 공기로 보고 1을 준다. 모래(5)는 공기를 밀어내고 떨어지고,
 * 증기(0.2)는 반대로 공기에 밀려 올라간다. 기름(1.6)이 물(2)보다 가벼우니
 * 따로 규칙을 쓰지 않아도 물 위로 뜬다.
 */

export const EMPTY = 0;
export const SAND = 1;
export const WATER = 2;
export const STONE = 3;
export const WOOD = 4;
export const OIL = 5;
export const FIRE = 6;
export const STEAM = 7;
export const ACID = 8;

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
  { id: STONE, name: '돌', kind: K_SOLID, density: 99, rgb: [116, 121, 134], vary: 24, acidProof: true },
  { id: WOOD, name: '나무', kind: K_SOLID, density: 99, rgb: [126, 86, 48], vary: 20, flammable: true },
  { id: OIL, name: '기름', kind: K_LIQUID, density: 1.6, rgb: [108, 76, 136], vary: 18, flammable: true },
  // 불과 증기는 명암을 무작위로 주지 않는다. 남은 수명이 곧 색이라 rules가 매 스텝 써넣는다
  // restless: 아무도 안 건드려도 스스로 변하는 물질. 더티 행 최적화가 이들을 재우면 안 된다
  { id: FIRE, name: '불', kind: K_FIRE, density: 0.1, restless: true, ramp: [[118, 26, 12], [255, 244, 190]] },
  { id: STEAM, name: '증기', kind: K_GAS, density: 0.2, restless: true, ramp: [[92, 102, 116], [198, 210, 224]] },
  { id: ACID, name: '산', kind: K_LIQUID, density: 2.1, restless: true, rgb: [146, 224, 72], vary: 20 },
];

/** 칸마다 갖는 명암 단계. 8로 고정한 이유는 render.js의 << 3 참고 */
export const SHADES = 8;

export const KINDS = Uint8Array.from(MATERIALS, (m) => m.kind);
export const DENSITY = Float32Array.from(MATERIALS, (m) => m.density);
export const FLAMMABLE = Uint8Array.from(MATERIALS, (m) => (m.flammable ? 1 : 0));

/** 수명이 도는 물질. 이웃이 조용해도 매 스텝 봐야 한다 */
export const RESTLESS = Uint8Array.from(MATERIALS, (m) => (m.restless ? 1 : 0));

/** 산이 녹일 수 있는 것. 고체와 가루만이고, 내산성인 돌은 뺀다 (그래야 산을 담아둘 그릇이 있다) */
export const DISSOLVABLE = Uint8Array.from(MATERIALS, (m) =>
  !m.acidProof && (m.kind === K_SOLID || m.kind === K_POWDER) ? 1 : 0,
);

/** id로 찾는 이름표. 계기판이 쓴다 */
export const NAMES = [];
for (const m of MATERIALS) NAMES[m.id] = m.name;

/** 드롭다운용. select의 값은 언제나 문자열로 돌아오므로 value도 문자열로 둔다 */
export const MATERIAL_OPTIONS = MATERIALS.map((m) => ({ value: String(m.id), label: m.name }));

/** 새로 놓인 칸의 life. 물질마다 뜻이 다르다 — 불·증기는 남은 수명, 산은 남은 양 */
export function initialLife(mat, v) {
  if (mat === FIRE) {
    // 전부 같은 수명이면 불꽃이 한 줄로 동시에 꺼진다
    return Math.max(1, Math.round(v.fireLife * (0.6 + Math.random() * 0.6)));
  }
  if (mat === STEAM) return v.steamLife;
  if (mat === ACID) return v.acidLife;
  return 0;
}

/** 불과 증기는 갓 생겼을 때가 가장 밝다. 나머지는 칸마다 무작위 */
export function initialShade(mat) {
  if (mat === FIRE || mat === STEAM) return SHADES - 1;
  return (Math.random() * SHADES) | 0;
}

/** 남은 수명을 0~7 명암으로. 불이 사그라들고 증기가 옅어지는 것이 이 한 줄이다 */
export function lifeShade(life, max) {
  const s = ((life * SHADES) / max) | 0;
  return s > SHADES - 1 ? SHADES - 1 : s < 0 ? 0 : s;
}

/**
 * 물질 × 명암 8단계를 미리 구운 색표.
 * 칸마다 색을 계산하면 12만 번이 되므로 렌더러는 이 배열만 읽는다.
 */
export function buildPalette(littleEndian) {
  const pal = new Uint32Array(MATERIALS.length * SHADES);
  for (const m of MATERIALS) {
    for (let s = 0; s < SHADES; s += 1) {
      const t = s / (SHADES - 1);
      let r;
      let g;
      let b;
      if (m.ramp) {
        const [lo, hi] = m.ramp;
        r = lo[0] + (hi[0] - lo[0]) * t;
        g = lo[1] + (hi[1] - lo[1]) * t;
        b = lo[2] + (hi[2] - lo[2]) * t;
      } else {
        // 같은 물질이라도 칸마다 조금씩 달라야 덩어리가 단색 블록으로 안 보인다
        const k = (t - 0.5) * 2 * m.vary;
        r = m.rgb[0] + k;
        g = m.rgb[1] + k;
        b = m.rgb[2] + k;
      }
      pal[m.id * SHADES + s] = pack(r, g, b, littleEndian);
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
