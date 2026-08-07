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

import { linkProgram, uniformMap, loseContext } from '../../core/gl.js';
import { FLOATS, STRIDE, VERT, FRAG, BG_VERT, BG_FRAG } from './glsl.js';
import { createSkyProgram } from './sky.js';

export function createGLRenderer() {
  const canvas = document.createElement('canvas');
  // alpha:false로 두면 프레임버퍼에 알파 채널이 없다. 다 그린 뒤 2D 캔버스에
  // source-over로 그냥 얹으면 되고, 미리곱해진 알파 문제를 아예 만나지 않는다
  const opts = { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' };
  const gl = canvas.getContext('webgl2', opts) || canvas.getContext('webgl', opts);
  if (!gl) return null;

  const prog = linkProgram(gl, 'galaxy', VERT, FRAG);
  const bgProg = linkProgram(gl, 'galaxy', BG_VERT, BG_FRAG);
  if (!prog || !bgProg) {
    loseContext(gl);
    return null;
  }

  const u = uniformMap(gl, prog, [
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
  const sky = createSkyProgram(gl);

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

