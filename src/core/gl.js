/**
 * WebGL 프로그램을 만드는 공용 조각.
 *
 * 은하와 반응확산이 똑같은 컴파일·링크 함수를 각자 들고 있었다. 로그 문구만
 * 달랐다. 셰이더가 안 되는 순간은 화면이 통째로 까맣게 나오는 때라, 오류를
 * 어디에 어떻게 찍는지가 유일한 단서다. 그 단서를 한 곳에 둔다.
 *
 * 셸이 아니라 core에 있는 이유는 셸이 WebGL을 쓰기 때문이 아니다. 셸의 캔버스는
 * 여전히 2D뿐이고, 이건 시뮬레이션끼리 나눠 쓰는 연장이다.
 */

/**
 * 정점·조각 셰이더를 컴파일해 프로그램으로 묶는다. 안 되면 null을 준다.
 * 부르는 쪽이 CPU 경로로 물러나거나 시뮬레이션을 포기할 수 있게, 던지지 않는다.
 *
 * `attribs`는 링크 전에 정점 속성의 자리를 못박고 싶을 때 준다. 여러 프로그램이
 * 같은 정점 설정을 공유하려면 자리가 같아야 한다 (반응확산이 세 프로그램을
 * 0번에 묶어두고 정점 설정을 한 번만 한다).
 */
export function linkProgram(gl, label, vertSrc, fragSrc, attribs) {
  const vert = compile(gl, label, gl.VERTEX_SHADER, vertSrc);
  const frag = compile(gl, label, gl.FRAGMENT_SHADER, fragSrc);
  if (!vert || !frag) {
    // 한쪽만 됐어도 치운다. 실패 경로에서 새면 탭을 오갈 때마다 쌓인다
    if (vert) gl.deleteShader(vert);
    if (frag) gl.deleteShader(frag);
    return null;
  }

  const prog = gl.createProgram();
  gl.attachShader(prog, vert);
  gl.attachShader(prog, frag);
  if (attribs) {
    for (const name of Object.keys(attribs)) gl.bindAttribLocation(prog, attribs[name], name);
  }
  gl.linkProgram(prog);
  gl.deleteShader(vert);
  gl.deleteShader(frag);

  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.warn(`[${label}] 셰이더 링크 실패:`, gl.getProgramInfoLog(prog));
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

/** 이름 목록을 위치 객체로 바꾼다. 매 프레임 getUniformLocation을 부르지 않으려는 것 */
export function uniformMap(gl, prog, names) {
  const out = {};
  for (const name of names) out[name] = gl.getUniformLocation(prog, name);
  return out;
}

/** 탭을 오갈 때마다 컨텍스트가 쌓이면 브라우저가 오래된 것부터 강제로 뺏는다 */
export function loseContext(gl) {
  gl.getExtension('WEBGL_lose_context')?.loseContext();
}

function compile(gl, label, type, src) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const kind = type === gl.VERTEX_SHADER ? '정점' : '조각';
    console.warn(`[${label}] ${kind} 셰이더 컴파일 실패:`, gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}
