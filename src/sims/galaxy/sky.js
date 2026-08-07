/**
 * 배경 별 — 천구.
 *
 * render.js에 "별을 배경에 그려 넣으면 카메라를 돌릴 때 그것만 안 움직여서
 * 3D가 깨진다"고 적어뒀는데, 그건 배경을 **화면 좌표**에 그렸을 때 얘기다.
 * 무한히 먼 곳에 두면 정반대가 된다. 고개를 돌리면 흐르고, 걸어가면 안 움직인다.
 * 실제 밤하늘이 그렇다.
 *
 * 그래서 배경 별은 위치가 아니라 **방향**(단위벡터)만 갖는다. 투영할 때 카메라
 * 위치를 빼지 않으므로 시차가 없고, 확대해도 커지지 않는다. 회전에만 반응한다.
 *
 * 은하와 섞이지 않는 것은 두 가지가 한다.
 *   움직임 — 은하 별은 돌고 시차도 있다. 배경은 둘 다 없다. 1초면 눈이 가른다
 *   가산 합성 — 배경을 먼저 그리고 은하를 더하므로, 밝은 원반 위에서는 희미한
 *              배경 별이 묻혀서 사라진다. 가리는 코드 없이 저절로 그렇게 된다
 *
 * 씨앗을 고정한다. 슬라이더를 건드릴 때마다 하늘이 새로 뽑히면 그건 하늘이 아니다.
 */

import { linkProgram, uniformMap } from '../../core/gl.js';
import { starRGB } from './tint.js';

const SEED = 0x5eed57a2;
const TAU = Math.PI * 2;

// 시선과 90°에 가까운 별은 화면 밖이다. 나누기 전에 잘라서 좌표가 폭주하지 않게 한다
const MIN_VZ = 0.02;

/**
 * 단위 구면 위에 고르게 뿌린다.
 * y를 균등하게 뽑아야 고른 분포다. 위도를 균등하게 뽑으면 극에 몰린다.
 */
export function generateSky(out, v) {
  const count = v.skyCount;
  if (out.length > count) out.length = count;

  const rand = mulberry32(SEED);
  const rgb = [0, 0, 0];

  for (let i = 0; i < count; i += 1) {
    const s = i < out.length ? out[i] : (out[i] = makeSkyStar());

    const y = rand() * 2 - 1;
    const ring = Math.sqrt(1 - y * y);
    const phi = rand() * TAU;
    s.dx = ring * Math.cos(phi);
    s.dy = y;
    s.dz = ring * Math.sin(phi);

    // 세제곱하면 대부분 아주 희미하고 몇 개만 눈에 띈다. 실제 밤하늘의 분포가 그렇다
    const f = rand();
    const mag = f * f * f;
    s.bright = 0.1 + mag * 0.9;
    s.size = 0.55 + mag * 1.1;

    // 은하 별과 같은 흑체 램프를 쓰되 흰색 쪽으로 당긴다. 배경까지 알록달록하면
    // 어느 쪽이 은하인지 알 수 없다. 색은 차이를 주는 정도로만 남긴다
    starRGB(rand(), rgb, 0);
    s.r = rgb[0] * 0.45 + 0.55;
    s.g = rgb[1] * 0.45 + 0.55;
    s.b = rgb[2] * 0.45 + 0.55;

    // Canvas 2D 경로용. 프레임 루프에서 문자열을 만들지 않으려고 여기서 굽는다
    s.css = `rgba(${c255(s.r)},${c255(s.g)},${c255(s.b)},${s.bright.toFixed(3)})`;
  }
  return out;
}

function makeSkyStar() {
  return { dx: 0, dy: 1, dz: 0, size: 1, bright: 1, r: 1, g: 1, b: 1, css: '#fff' };
}

function c255(x) {
  return Math.round(255 * (x < 0 ? 0 : x > 1 ? 1 : x));
}

/**
 * 방향 하나를 화면 좌표로. 뒤쪽이면 false.
 *
 * camera.js의 project와 딱 한 곳이 다르다. **카메라 위치를 빼지 않는다.**
 * 그래서 시차가 없고, 원근 배율도 크기에 쓰지 않는다.
 * 셰이더(VERT)와 같은 식이어야 하므로 한쪽만 고치면 안 된다.
 */
export function skyScreen(dx, dy, dz, cam, out) {
  const vz = dx * cam.fx + dy * cam.fy + dz * cam.fz;
  if (vz <= MIN_VZ) return false;

  const k = cam.focal / vz;
  out.x = cam.cx + (dx * cam.rx + dy * cam.ry + dz * cam.rz) * k;
  out.y = cam.cy - (dx * cam.ux + dy * cam.uy + dz * cam.uz) * k;
  return true;
}

// 프레임 루프에서 객체를 만들지 않으려고 모듈 스코프에 하나 둔다
const at = { x: 0, y: 0 };

/**
 * Canvas 2D 경로. 배경 그라디언트 위, 은하 아래에 그린다.
 * 크기는 화면 픽셀 고정이다. 무한히 멀어서 다가가도 커질 수가 없다.
 */
export function drawSkyCanvas(ctx, sky, cam, w, h, bright) {
  if (bright <= 0.004 || sky.length === 0) return;

  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = bright > 1 ? 1 : bright;

  for (let i = 0; i < sky.length; i += 1) {
    const s = sky[i];
    if (!skyScreen(s.dx, s.dy, s.dz, cam, at)) continue;
    if (at.x < -2 || at.x > w + 2 || at.y < -2 || at.y > h + 2) continue;

    // 2~3px짜리 점에서 사각형과 원은 구별되지 않는다. arc보다 훨씬 싸다
    ctx.fillStyle = s.css;
    ctx.fillRect(at.x - s.size, at.y - s.size, s.size * 2, s.size * 2);
  }

  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}

const VERT = `
precision highp float;

attribute vec3 aDir;
attribute vec4 aTint; // r, g, b, bright
attribute float aSize;

uniform vec3 uRight;
uniform vec3 uUp;
uniform vec3 uFwd;
uniform float uFocal;
uniform vec2 uViewport;
uniform float uDpr;
uniform float uBright;

varying vec4 vColor;

void main() {
  // 카메라 위치를 빼지 않는다. 이것 하나가 "무한히 멀다"의 전부다
  float vz = dot(aDir, uFwd);
  if (vz <= ${MIN_VZ}) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    vColor = vec4(0.0);
    return;
  }

  float k = uFocal / vz;
  float sx = uViewport.x * 0.5 + dot(aDir, uRight) * k;
  float sy = uViewport.y * 0.5 - dot(aDir, uUp) * k;
  gl_Position = vec4((sx / uViewport.x) * 2.0 - 1.0, 1.0 - (sy / uViewport.y) * 2.0, 0.0, 1.0);

  // 거리가 무한이라 원근 배율이 없다. 화면 픽셀로 고정이다
  gl_PointSize = max(aSize * 2.0 * uDpr, 1.0);
  vColor = vec4(aTint.rgb, aTint.a * uBright);
}
`;

const FRAG = `
precision mediump float;
varying vec4 vColor;

void main() {
  vec2 d = gl_PointCoord - vec2(0.5);
  float r2 = dot(d, d) * 4.0;
  if (r2 > 1.0) discard;

  // 은하 별과 달리 발광 무리를 두지 않는다. 번지면 성운과 헷갈린다
  float fall = 1.0 - r2;
  gl_FragColor = vec4(vColor.rgb * vColor.a * (fall * fall * 0.5 + pow(fall, 10.0)), 1.0);
}
`;

const FLOATS = 8; // dx, dy, dz, r, g, b, bright, size
const STRIDE = FLOATS * 4;

/**
 * gl.js가 자기 컨텍스트를 넘겨준다. 캔버스도 블렌드 상태도 거기 것을 그대로 쓴다.
 * 여기서 챙기는 것은 프로그램과 버퍼뿐이라 destroy에서 그 둘만 지운다.
 */
export function createSkyProgram(gl) {
  const prog = linkProgram(gl, 'galaxy/sky', VERT, FRAG);
  if (!prog) return null;

  const u = uniformMap(gl, prog, ['uRight', 'uUp', 'uFwd', 'uFocal', 'uViewport', 'uDpr', 'uBright']);
  const aDir = gl.getAttribLocation(prog, 'aDir');
  const aTint = gl.getAttribLocation(prog, 'aTint');
  const aSize = gl.getAttribLocation(prog, 'aSize');

  const buffer = gl.createBuffer();
  let data = null;
  let count = 0;

  return {
    upload(sky) {
      count = sky.length;
      if (count === 0) return;
      if (!data || data.length < count * FLOATS) data = new Float32Array(count * FLOATS);

      let o = 0;
      for (let i = 0; i < count; i += 1) {
        const s = sky[i];
        data[o] = s.dx;
        data[o + 1] = s.dy;
        data[o + 2] = s.dz;
        data[o + 3] = s.r;
        data[o + 4] = s.g;
        data[o + 5] = s.b;
        data[o + 6] = s.bright;
        data[o + 7] = s.size;
        o += FLOATS;
      }

      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, count * FLOATS), gl.STATIC_DRAW);
    },

    /** 호출자가 가산 블렌드를 켜둔 상태로 부른다 */
    draw(cam, w, h, dpr, bright) {
      if (count === 0 || bright <= 0.004) return;
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);

      gl.enableVertexAttribArray(aDir);
      gl.vertexAttribPointer(aDir, 3, gl.FLOAT, false, STRIDE, 0);
      gl.enableVertexAttribArray(aTint);
      gl.vertexAttribPointer(aTint, 4, gl.FLOAT, false, STRIDE, 12);
      gl.enableVertexAttribArray(aSize);
      gl.vertexAttribPointer(aSize, 1, gl.FLOAT, false, STRIDE, 28);

      gl.uniform3f(u.uRight, cam.rx, cam.ry, cam.rz);
      gl.uniform3f(u.uUp, cam.ux, cam.uy, cam.uz);
      gl.uniform3f(u.uFwd, cam.fx, cam.fy, cam.fz);
      gl.uniform1f(u.uFocal, cam.focal);
      gl.uniform2f(u.uViewport, w, h);
      gl.uniform1f(u.uDpr, dpr);
      gl.uniform1f(u.uBright, bright);

      gl.drawArrays(gl.POINTS, 0, count);

      // 다음 프로그램의 속성 위치와 겹치면 엉뚱한 버퍼를 읽는다. 쓰고 끈다
      gl.disableVertexAttribArray(aDir);
      gl.disableVertexAttribArray(aTint);
      gl.disableVertexAttribArray(aSize);
    },

    destroy() {
      gl.deleteBuffer(buffer);
      gl.deleteProgram(prog);
      data = null;
    },
  };
}

/** system.js와 같은 생성기. 씨앗만 주면 어디서 돌려도 같은 하늘이 나온다 */
function mulberry32(seed) {
  let a = seed;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
