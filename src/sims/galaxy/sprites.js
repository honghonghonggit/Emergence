/**
 * 미리 구워둔 스프라이트.
 *
 * createRadialGradient를 프레임마다 부르면 프레임 루프에서 객체를 만드는 것이 된다.
 * 별은 색온도 24단계로, 행성은 종류별로 한 번씩만 굽고 그 뒤로는 drawImage로 크기만 바꾼다.
 *
 * 모듈 스코프에 두지 않고 인스턴스로 만든다. 탭을 나갈 때 캔버스가 확실히 풀려야 한다.
 */

const TINTS = 24;
const STAR_TEX = 128;
const PLANET_TEX = 96;
const TAU = Math.PI * 2;

// 밝은 쪽 / 본색 / 그늘. 구워둔 스프라이트의 빛은 왼쪽 위에서 온다
const PLANETS = [
  ['#d8ccbe', '#8a7f74', '#181310'], // 암석
  ['#f3e0b6', '#c9a06a', '#241708'], // 사막
  ['#b4d8f8', '#4a7fc1', '#081426'], // 바다
  ['#ffffff', '#cfe6f2', '#2c3d4c'], // 얼음
  ['#fbdfae', '#d08a4a', '#26140a'], // 가스 (주황)
  ['#c8efe9', '#5aa8a0', '#0a1f1e'], // 가스 (청록)
];

/** 스프라이트의 빛 방향. 그릴 때 이만큼 되돌려 회전시키면 항성 쪽을 보게 된다 */
export const PLANET_LIGHT = (-3 * Math.PI) / 4;
export const PLANET_KINDS = PLANETS.length;

export function createSprites() {
  const stars = new Array(TINTS).fill(null);
  const planets = new Array(PLANETS.length).fill(null);

  return {
    /** t: 0 = 차갑고 어두운 주황, 1 = 뜨거운 청백 */
    star(t) {
      const i = Math.min(TINTS - 1, Math.max(0, (t * TINTS) | 0));
      if (!stars[i]) stars[i] = bakeStar((i + 0.5) / TINTS);
      return stars[i];
    },

    planet(kind) {
      const i = ((kind % PLANETS.length) + PLANETS.length) % PLANETS.length;
      if (!planets[i]) planets[i] = bakePlanet(PLANETS[i]);
      return planets[i];
    },

    destroy() {
      stars.fill(null);
      planets.fill(null);
    },
  };
}

function bakeStar(t) {
  const c = document.createElement('canvas');
  c.width = STAR_TEX;
  c.height = STAR_TEX;
  const g = c.getContext('2d');
  const half = STAR_TEX / 2;
  const hue = 20 + t * 200;

  const grad = g.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.09, `hsla(${hue}, 95%, 88%, 0.95)`);
  grad.addColorStop(0.22, `hsla(${hue}, 92%, 70%, 0.4)`);
  grad.addColorStop(0.55, `hsla(${hue}, 90%, 58%, 0.08)`);
  grad.addColorStop(1, `hsla(${hue}, 90%, 55%, 0)`);

  g.fillStyle = grad;
  g.fillRect(0, 0, STAR_TEX, STAR_TEX);
  return c;
}

/**
 * 행성은 발광체가 아니라 반사체다. 중심을 왼쪽 위로 밀어둔 방사 그라디언트만으로도
 * 명암 경계가 생겨서 평면 원이 아니라 구로 읽힌다.
 */
function bakePlanet([light, base, shade]) {
  const c = document.createElement('canvas');
  c.width = PLANET_TEX;
  c.height = PLANET_TEX;
  const g = c.getContext('2d');
  const half = PLANET_TEX / 2;

  const grad = g.createRadialGradient(half * 0.6, half * 0.6, half * 0.04, half, half, half * 1.02);
  grad.addColorStop(0, light);
  grad.addColorStop(0.38, base);
  grad.addColorStop(0.82, shade);
  grad.addColorStop(1, shade);

  g.fillStyle = grad;
  g.beginPath();
  g.arc(half, half, half - 1, 0, TAU);
  g.fill();

  return c;
}
