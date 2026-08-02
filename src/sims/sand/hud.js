/**
 * 화면 위에 얹는 계기판.
 *
 * 이 시뮬레이션의 진짜 학습 포인트는 성능이라 계기판도 그쪽을 본다.
 * 칸 수와 갱신 ms를 같이 띄워야 "한 칸의 픽셀"을 내렸을 때 무엇이 얼마나 비싸졌는지 보인다.
 *
 * 활성 행은 더티 행 최적화가 실제로 먹고 있는지를 보는 창이다.
 * 다 가라앉으면 0에 수렴하고, 물이 출렁이는 동안에는 100%에 붙어 있다.
 */

const PANEL_W = 176;
const ROW = 15;

export function drawHud(ctx, w, h, info, matName) {
  ctx.save();
  ctx.font = '11px system-ui, sans-serif';
  ctx.textBaseline = 'middle';

  // ---- 왼쪽 위: 지금 무엇을 쥐고 있는가 ----
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(13, 15, 21, 0.55)';
  ctx.fillRect(6, 4, 250, 34);
  ctx.fillStyle = '#dfe3ec';
  ctx.fillText(`${matName}  ·  브러시 ${info.brush}칸`, 12, 14);
  ctx.fillStyle = '#7d8598';
  ctx.fillText('드래그 뿌리기 · 우클릭 지우개 · R 비우기', 12, 29);

  // ---- 오른쪽 위: 격자와 비용 ----
  const x = w - PANEL_W - 10;
  let y = 14;

  ctx.fillStyle = 'rgba(13, 15, 21, 0.55)';
  ctx.fillRect(x - 8, 4, PANEL_W + 8, ROW * 4 + 14);

  const cells = info.cols * info.rows;
  y = line(ctx, x, y, '격자', `${info.cols}×${info.rows}  ${(cells / 1000).toFixed(0)}k칸`);
  y = line(ctx, x, y, '채움', `${pct(info.filled / cells)}  ${info.filled.toLocaleString()}칸`);
  y = line(ctx, x, y, '갱신', `${info.updateMs.toFixed(2)} ms  ×${info.steps}`);
  y = line(ctx, x, y, '활성 행', `${pct(info.activeRows / info.rows)}  ${info.activeRows}/${info.rows}`);

  ctx.restore();
}

function line(ctx, x, y, label, text) {
  ctx.textAlign = 'left';
  ctx.fillStyle = '#7d8598';
  ctx.fillText(label, x, y);
  ctx.fillStyle = '#dfe3ec';
  ctx.fillText(text, x + 52, y);
  return y + ROW;
}

function pct(t) {
  return `${(t * 100).toFixed(0)}%`;
}
