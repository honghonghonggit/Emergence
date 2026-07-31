/**
 * WebGL 점 스프라이트 렌더러.
 *
 * Canvas 2D는 별 하나마다 drawImage를 부른다. 12000개면 프레임당 12000번이고
 * 여기서 무너진다 (위치·투영 계산은 30000개에서도 예산의 15%였다).
 * GPU는 전부 drawArrays 한 번이다.
 *
 * 궤도 계산까지 정점 셰이더가 한다. 별의 궤도 파라미터는 안 변하므로 버퍼를
 * 한 번만 올려두고, 매 프레임 바뀌는 것은 유니폼 몇 개뿐이다.
 * 슬라이더를 움직여도 버퍼를 다시 올리지 않는다.
 *
 * 셸의 캔버스는 2D 컨텍스트다. 하나의 캔버스에서 2D와 WebGL을 동시에 가질 수
 * 없으므로 여기서 자기 캔버스를 따로 만들고, 다 그린 뒤 통째로 한 번 얹는다.
 * 그 캔버스는 시뮬레이션만 아는 자원이라 destroy()에서 직접 정리한다.
 */

import { createSkyProgram } from './sky.js';

const FLOATS = 11; // a, aNorm, theta0, eccK, y, size, bright, soft, r, g, b
const STRIDE = FLOATS * 4;

const VERT = `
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

const FRAG = `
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

const BG_VERT = `
precision highp float;
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const BG_FRAG = `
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

export function createGLRenderer() {
  const canvas = document.createElement('canvas');
  // alpha:false로 두면 프레임버퍼에 알파 채널이 없다. 다 그린 뒤 2D 캔버스에
  // source-over로 그냥 얹으면 되고, 미리곱해진 알파 문제를 아예 만나지 않는다
  const opts = { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' };
  const gl = canvas.getContext('webgl2', opts) || canvas.getContext('webgl', opts);
  if (!gl) return null;

  const prog = link(gl, VERT, FRAG);
  const bgProg = link(gl, BG_VERT, BG_FRAG);
  if (!prog || !bgProg) {
    loseContext(gl);
    return null;
  }

  const u = uniforms(gl, prog, [
    'uPhase', 'uCore', 'uArm', 'uTwist', 'uEcc',
    'uCamPos', 'uRight', 'uUp', 'uFwd', 'uFocal', 'uViewport', 'uDpr',
    'uStarSize', 'uExposure', 'uDepthFade', 'uFadeRef', 'uMaxSize',
  ]);
  const aOrbit = gl.getAttribLocation(prog, 'aOrbit');
  const aStar = gl.getAttribLocation(prog, 'aStar');
  const aColor = gl.getAttribLocation(prog, 'aColor');

  const bgAspect = gl.getUniformLocation(bgProg, 'uAspect');
  const bgPos = gl.getAttribLocation(bgProg, 'aPos');

  // 배경 별은 프로그램이 따로다. 궤도도 시차도 없어서 같은 셰이더에 넣을 것이 없다
  const sky = createSkyProgram(gl, link, uniforms);

  const buffer = gl.createBuffer();
  const bgBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, bgBuffer);
  // 화면을 덮는 삼각형 하나. 사각형 두 개보다 조각 하나 적다
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

  // 구현마다 점 크기 상한이 다르다. 넘겨서 그리면 조용히 잘린다
  const maxPoint = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)[1] || 64;

  let data = null;
  let count = 0;
  let vw = 0;
  let vh = 0;
  let vdpr = 0;

  // 블룸용 축소 버퍼. 원본 해상도로 흐리면 비싸다
  let bloom = null;
  let bloomCtx = null;

  /**
   * 1/4로 줄이면서 흐린 다음 원래 크기로 가산 합성한다.
   * 축소 자체가 저역 통과라 흐림 반경이 작아도 충분히 번진다.
   */
  function drawBloom(ctx, w, h, amount) {
    const bw = Math.max(1, Math.round(w / 4));
    const bh = Math.max(1, Math.round(h / 4));
    if (!bloom) {
      bloom = document.createElement('canvas');
      bloomCtx = bloom.getContext('2d');
    }
    if (bloom.width !== bw || bloom.height !== bh) {
      bloom.width = bw;
      bloom.height = bh;
    }

    // copy로 그려야 지난 프레임의 잔상이 안 남는다
    bloomCtx.globalCompositeOperation = 'copy';
    bloomCtx.filter = 'blur(2px)';
    bloomCtx.drawImage(canvas, 0, 0, bw, bh);
    bloomCtx.filter = 'none';

    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = amount;
    ctx.drawImage(bloom, 0, 0, w, h);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function resize(w, h, dpr) {
    if (vw === w && vh === h && vdpr === dpr) return;
    vw = w;
    vh = h;
    vdpr = dpr;
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
    gl.viewport(0, 0, canvas.width, canvas.height);
  }

  return {
    canvas,
    maxPoint,

    /**
     * 궤도 파라미터를 통째로 올린다. 별을 다시 만들 때만 부른다.
     * 성운은 궤도식이 별과 똑같아서 같은 버퍼에 이어 붙이면 그리기 호출도 하나로 끝난다.
     */
    upload(stars, nebulae) {
      count = stars.length + nebulae.length;
      if (!data || data.length < count * FLOATS) data = new Float32Array(count * FLOATS);

      let o = 0;
      for (const group of [stars, nebulae]) {
        for (let i = 0; i < group.length; i += 1) {
          const s = group[i];
          data[o] = s.a;
          data[o + 1] = s.aNorm;
          data[o + 2] = s.theta0;
          data[o + 3] = s.eccK;
          data[o + 4] = s.y;
          data[o + 5] = s.size;
          data[o + 6] = s.bright;
          data[o + 7] = s.soft;
          data[o + 8] = s.r;
          data[o + 9] = s.g;
          data[o + 10] = s.b;
          o += FLOATS;
        }
      }

      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, count * FLOATS), gl.STATIC_DRAW);
    },

    uploadSky(stars) {
      sky?.upload(stars);
    },

    render(ctx, w, h, cam, v, phase, stats) {
      const dpr = ctx.getTransform().a || 1;
      resize(w, h, dpr);

      gl.disable(gl.BLEND);
      gl.useProgram(bgProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, bgBuffer);
      gl.enableVertexAttribArray(bgPos);
      gl.vertexAttribPointer(bgPos, 2, gl.FLOAT, false, 0, 0);
      gl.uniform1f(bgAspect, w / h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // 발광은 전부 가산이다. 그리는 순서가 결과를 안 바꿔서 깊이 정렬이 필요 없다
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);

      // 배경 별이 먼저다. 가산이라 밝은 원반 위에서는 은하가 더해지면서 묻힌다
      sky?.draw(cam, w, h, dpr, v.skyBright);

      gl.useProgram(prog);

      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(aOrbit);
      gl.vertexAttribPointer(aOrbit, 4, gl.FLOAT, false, STRIDE, 0);
      gl.enableVertexAttribArray(aStar);
      gl.vertexAttribPointer(aStar, 4, gl.FLOAT, false, STRIDE, 16);
      gl.enableVertexAttribArray(aColor);
      gl.vertexAttribPointer(aColor, 3, gl.FLOAT, false, STRIDE, 32);

      gl.uniform1f(u.uPhase, phase);
      gl.uniform1f(u.uCore, v.diskRadius * 0.12);
      gl.uniform1f(u.uArm, v.armCount);
      gl.uniform1f(u.uTwist, v.armTwist);
      gl.uniform1f(u.uEcc, v.armMode === 'material' ? 0 : v.eccentricity);

      gl.uniform3f(u.uCamPos, cam.x, cam.y, cam.z);
      gl.uniform3f(u.uRight, cam.rx, cam.ry, cam.rz);
      gl.uniform3f(u.uUp, cam.ux, cam.uy, cam.uz);
      gl.uniform3f(u.uFwd, cam.fx, cam.fy, cam.fz);
      gl.uniform1f(u.uFocal, cam.focal);
      gl.uniform2f(u.uViewport, w, h);
      gl.uniform1f(u.uDpr, dpr);

      gl.uniform1f(u.uStarSize, v.starSize);
      gl.uniform1f(u.uExposure, v.exposure);
      gl.uniform1f(u.uDepthFade, v.depthFade);
      gl.uniform1f(u.uFadeRef, cam.distance + v.diskRadius);
      gl.uniform1f(u.uMaxSize, maxPoint / (2 * dpr));

      gl.drawArrays(gl.POINTS, 0, count);

      // 다 그린 결과를 통째로 한 번 얹는다. 셸 입장에서는 그냥 이미지 하나다
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.drawImage(canvas, 0, 0, w, h);

      if (v.bloom > 0.004) drawBloom(ctx, w, h, v.bloom);

      if (stats) {
        stats.drawn = count;
        stats.total = count;
        // GPU가 조각을 얼마나 만들었는지는 CPU가 알 수 없다
        stats.megapixels = -1;
      }
    },

    destroy() {
      sky?.destroy();
      gl.deleteBuffer(buffer);
      gl.deleteBuffer(bgBuffer);
      gl.deleteProgram(prog);
      gl.deleteProgram(bgProg);
      data = null;
      bloom = null;
      bloomCtx = null;
      loseContext(gl);
    },
  };
}

function link(gl, vertSrc, fragSrc) {
  const vert = compile(gl, gl.VERTEX_SHADER, vertSrc);
  const frag = compile(gl, gl.FRAGMENT_SHADER, fragSrc);
  if (!vert || !frag) return null;

  const prog = gl.createProgram();
  gl.attachShader(prog, vert);
  gl.attachShader(prog, frag);
  gl.linkProgram(prog);
  gl.deleteShader(vert);
  gl.deleteShader(frag);

  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.warn('[galaxy] 셰이더 링크 실패:', gl.getProgramInfoLog(prog));
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

function compile(gl, type, src) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.warn('[galaxy] 셰이더 컴파일 실패:', gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function uniforms(gl, prog, names) {
  const out = {};
  for (const name of names) out[name] = gl.getUniformLocation(prog, name);
  return out;
}

/** 탭을 오갈 때마다 컨텍스트가 쌓이면 브라우저가 오래된 것부터 강제로 뺏는다 */
function loseContext(gl) {
  gl.getExtension('WEBGL_lose_context')?.loseContext();
}
