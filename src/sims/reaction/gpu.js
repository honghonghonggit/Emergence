/**
 * 같은 Gray-Scott 식을 프래그먼트 셰이더로 돈다.
 *
 * 상태는 RGBA32F 텍스처 두 장(R=A, G=B)에 담고 프레임버퍼를 번갈아 걸어
 * 핑퐁한다. CPU의 더블 버퍼와 정확히 같은 이유다 — 읽는 텍스처와 그리는
 * 프레임버퍼가 같으면 결과가 정의되지 않는다.
 *
 * 셸의 캔버스는 2D 컨텍스트라 여기서 자기 캔버스를 따로 만들고 다 그린 뒤
 * 통째로 얹는다. 그 캔버스는 화면 크기가 아니라 **격자 크기**다. 늘리는 일은
 * CPU 경로와 똑같이 drawImage에 맡겨서, 두 엔진의 차이가 계산에만 남게 한다.
 *
 * 만들 수 없는 환경이면 null을 돌려준다. 부르는 쪽이 CPU에 남으면 된다.
 */

import { QUAD_VERT, STEP_FRAG, BRUSH_FRAG, VIEW_FRAG } from './glsl.js';
import { PALETTE_RGBA, LEVELS } from './palette.js';

export function createGpu() {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', {
    alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance',
  });
  if (!gl) return null;

  // 8비트 텍스처로는 농도를 담을 수 없다. f와 k가 넷째 자리에서 갈리는데 한 칸이 1/255다.
  // 이 확장이 없으면 부동소수점 텍스처에 그릴 수가 없어서 시작조차 못 한다
  if (!gl.getExtension('EXT_color_buffer_float')) {
    lose(gl);
    return null;
  }

  const stepProg = link(gl, QUAD_VERT, STEP_FRAG);
  const brushProg = link(gl, QUAD_VERT, BRUSH_FRAG);
  const viewProg = link(gl, QUAD_VERT, VIEW_FRAG);
  if (!stepProg || !brushProg || !viewProg) {
    lose(gl);
    return null;
  }

  const uStep = uniforms(gl, stepProg, ['uState', 'uTexel', 'uRate', 'uDt']);
  const uBrush = uniforms(gl, brushProg, ['uState', 'uSize', 'uP0', 'uP1', 'uBrush', 'uTarget']);
  const uView = uniforms(gl, viewProg, ['uState', 'uPalette', 'uRange']);

  // 화면을 덮는 삼각형 하나. 사각형 두 개보다 조각 하나 적다
  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  // 세 프로그램 모두 aPos를 0번에 묶어뒀다(link 참고). 한 번 걸어두면 다시 건드릴 일이 없다
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  // 램프는 1번 유닛에 붙여두고 안 뗀다. 상태 텍스처만 0번에서 갈아 끼운다
  const palette = gl.createTexture();
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, palette);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, LEVELS, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, PALETTE_RGBA);
  clampLinear(gl);
  gl.activeTexture(gl.TEXTURE0);

  const tex = [null, null];
  const fbo = [null, null];
  let cols = 0;
  let rows = 0;
  let src = 0;
  let staging = null; // 올리고 내릴 때 쓰는 RGBA 한 장. 프레임마다 만들지 않는다
  const probe = new Float32Array(4); // finish()가 한 픽셀을 받아 오는 자리

  function free() {
    for (let i = 0; i < 2; i += 1) {
      if (tex[i]) gl.deleteTexture(tex[i]);
      if (fbo[i]) gl.deleteFramebuffer(fbo[i]);
      tex[i] = null;
      fbo[i] = null;
    }
  }

  function alloc(i) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, cols, rows, 0, gl.RGBA, gl.FLOAT, null);
    // 이웃을 정확히 한 칸씩 집어야 한다. LINEAR면 라플라시안이 이미 섞인 값을 읽는다
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    // 토러스. CPU에서 xl/xr 표를 구웠던 자리다
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);

    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);

    tex[i] = t;
    fbo[i] = f;
    return gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  }

  /** 읽는 텍스처를 0번에 걸고, 반대쪽 프레임버퍼에 한 번 그리고, 둘을 바꾼다 */
  function pass() {
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo[1 - src]);
    gl.bindTexture(gl.TEXTURE_2D, tex[src]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    src = 1 - src;
  }

  const api = {
    get cols() {
      return cols;
    },
    get rows() {
      return rows;
    },

    reshape(c, r) {
      if (c === cols && r === rows) return true;
      free();
      cols = c;
      rows = r;
      canvas.width = c;
      canvas.height = r;
      // 스텝·붓·화면 그리기가 전부 격자 크기다. 뷰포트를 여기서 한 번만 정한다
      gl.viewport(0, 0, c, r);
      staging = new Float32Array(c * r * 4);
      return alloc(0) && alloc(1);
    },

    /** CPU 배열을 텍스처로 올린다. 엔진을 바꿔도 무늬가 그대로 넘어가게 하는 통로 */
    upload(a, b) {
      for (let i = 0, o = 0; i < a.length; i += 1, o += 4) {
        staging[o] = a[i];
        staging[o + 1] = b[i];
      }
      for (let i = 0; i < 2; i += 1) {
        gl.bindTexture(gl.TEXTURE_2D, tex[i]);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, cols, rows, gl.RGBA, gl.FLOAT, staging);
      }
      src = 0;
    },

    /**
     * 텍스처를 CPU 배열로 내린다.
     * readPixels는 GPU가 밀린 일을 다 끝낼 때까지 기다린다. 매 프레임 부를 것이 아니다.
     */
    download(a, b) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo[src]);
      gl.readPixels(0, 0, cols, rows, gl.RGBA, gl.FLOAT, staging);
      for (let i = 0, o = 0; i < a.length; i += 1, o += 4) {
        a[i] = staging[o];
        b[i] = staging[o + 1];
      }
    },

    /**
     * GPU가 밀린 일을 다 끝낼 때까지 기다린다. 시간을 재는 자리에서만 부른다.
     *
     * gl.finish()는 드라이버가 흘려보내는 경우가 있어서 한 픽셀을 읽어 세운다.
     * readPixels는 값을 손에 쥐어야 돌아올 수 있으니 확실하게 막힌다.
     * 프레임 루프에서 부르면 CPU와 GPU가 번갈아 노는 꼴이 되므로 넣지 않는다.
     */
    finish() {
      if (cols === 0) return;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo[src]);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, probe);
    },

    step(p, n) {
      if (n <= 0 || cols === 0) return;
      gl.useProgram(stepProg);
      gl.uniform1i(uStep.uState, 0);
      gl.uniform2f(uStep.uTexel, 1 / cols, 1 / rows);
      gl.uniform4f(uStep.uRate, p.dA, p.dB, p.feed, p.kill);
      gl.uniform1f(uStep.uDt, p.dt);
      // 유니폼은 스텝마다 안 바뀐다. 바인딩만 갈아 끼우며 n번 그린다
      for (let i = 0; i < n; i += 1) pass();
    },

    paint(x0, y0, x1, y1, radius, strength, erase) {
      if (cols === 0) return;
      gl.useProgram(brushProg);
      gl.uniform1i(uBrush.uState, 0);
      gl.uniform2f(uBrush.uSize, cols, rows);
      gl.uniform2f(uBrush.uP0, x0, y0);
      gl.uniform2f(uBrush.uP1, x1, y1);
      gl.uniform2f(uBrush.uBrush, radius, strength);
      gl.uniform2f(uBrush.uTarget, erase ? 1 : 0, erase ? 0 : 1);
      pass();
    },

    draw(ctx, w, h, lo, hi) {
      if (cols === 0) return;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.useProgram(viewProg);
      gl.uniform1i(uView.uState, 0);
      gl.uniform1i(uView.uPalette, 1);
      gl.uniform2f(uView.uRange, lo, hi);
      gl.bindTexture(gl.TEXTURE_2D, tex[src]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      // 셸 입장에서는 그냥 이미지 하나다. 확대는 CPU 경로와 같은 drawImage가 한다
      ctx.drawImage(canvas, 0, 0, w, h);
    },

    destroy() {
      free();
      gl.deleteTexture(palette);
      gl.deleteBuffer(quad);
      gl.deleteProgram(stepProg);
      gl.deleteProgram(brushProg);
      gl.deleteProgram(viewProg);
      staging = null;
      cols = 0;
      rows = 0;
      lose(gl);
    },
  };

  // 확장이 있다는 것과 실제로 RGBA32F에 그릴 수 있다는 것은 다르다.
  // 작게 한 번 만들어보고 안 되면 여기서 포기한다. 화면에 검정만 나오는 것보다 낫다
  if (!api.reshape(8, 8)) {
    api.destroy();
    return null;
  }
  return api;
}

function clampLinear(gl) {
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
}

function link(gl, vertSrc, fragSrc) {
  const vert = compile(gl, gl.VERTEX_SHADER, vertSrc);
  const frag = compile(gl, gl.FRAGMENT_SHADER, fragSrc);
  if (!vert || !frag) return null;

  const prog = gl.createProgram();
  gl.attachShader(prog, vert);
  gl.attachShader(prog, frag);
  // 세 프로그램이 같은 자리를 쓰게 못박는다. 그래야 정점 설정을 한 번만 한다
  gl.bindAttribLocation(prog, 0, 'aPos');
  gl.linkProgram(prog);
  gl.deleteShader(vert);
  gl.deleteShader(frag);

  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.warn('[반응확산] 셰이더 링크 실패:', gl.getProgramInfoLog(prog));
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
    console.warn('[반응확산] 셰이더 컴파일 실패:', gl.getShaderInfoLog(shader));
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
function lose(gl) {
  gl.getExtension('WEBGL_lose_context')?.loseContext();
}
