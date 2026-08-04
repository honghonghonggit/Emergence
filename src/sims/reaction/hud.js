/**
 * 화면 위에 얹는 계기판.
 *
 * f/k를 프리셋 + 미세조정으로 만들기 때문에, 지금 실제로 쓰이는 값이
 * 어딘가에는 숫자로 보여야 한다. 그게 없으면 슬라이더를 흔들 때
 * 어느 지점에서 무늬가 죽었는지 되짚을 수가 없다.
 */

const PANEL_W = 196;
const ROW = 15;

export function drawHud(ctx, w, h, info) {
  ctx.save();
  ctx.font = '11px system-ui, sans-serif';
  ctx.textBaseline = 'middle';

  // ---- 왼쪽 위: 붓과 조작 ----
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(10, 12, 20, 0.55)';
  ctx.fillRect(6, 4, 268, 34);
  ctx.fillStyle = '#dfe3ec';
  ctx.fillText(`붓 ${info.brush}칸`, 12, 14);
  ctx.fillStyle = '#7d8598';
  ctx.fillText('드래그 뿌리기 · 우클릭 지우개 · R 다시 시작', 12, 29);

  // ---- 오른쪽 위: 지금 실제로 쓰이는 값과 비용 ----
  const x = w - PANEL_W - 10;
  let y = 14;

  ctx.fillStyle = 'rgba(10, 12, 20, 0.55)';
  ctx.fillRect(x - 8, 4, PANEL_W + 8, ROW * 6 + 14);

  const cells = info.cols * info.rows;
  y = line(ctx, x, y, 'f  공급', info.feed.toFixed(4));
  y = line(ctx, x, y, 'k  제거', info.kill.toFixed(4));
  y = line(ctx, x, y, '격자', `${info.cols}×${info.rows}  ${(cells / 1000).toFixed(0)}k칸`);
  y = line(ctx, x, y, '무늬', `${((info.pattern / cells) * 100).toFixed(0)}%`);
  y = line(ctx, x, y, '갱신', `${info.updateMs.toFixed(2)} ms  ×${info.steps}`);
  // fps는 20에서 멈춘다. 셸이 dt를 1/20초로 자르기 때문이고, 20이 뜨면 그보다 느린 것이다
  y = line(ctx, x, y, 'fps', info.fps.toFixed(0));

  ctx.restore();
}

function line(ctx, x, y, label, text) {
  ctx.textAlign = 'left';
  ctx.fillStyle = '#7d8598';
  ctx.fillText(label, x, y);
  ctx.fillStyle = '#dfe3ec';
  ctx.fillText(text, x + 62, y);
  return y + ROW;
}
