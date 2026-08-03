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

  const x = w - PANEL_W - 10;
  let y = 14;

  ctx.fillStyle = 'rgba(10, 12, 20, 0.55)';
  ctx.fillRect(x - 8, 4, PANEL_W + 8, ROW * 5 + 14);

  const cells = info.cols * info.rows;
  y = line(ctx, x, y, 'f  공급', info.feed.toFixed(4));
  y = line(ctx, x, y, 'k  제거', info.kill.toFixed(4));
  y = line(ctx, x, y, '격자', `${info.cols}×${info.rows}  ${(cells / 1000).toFixed(0)}k칸`);
  y = line(ctx, x, y, '무늬', `${((info.pattern / cells) * 100).toFixed(0)}%`);
  y = line(ctx, x, y, '갱신', `${info.updateMs.toFixed(2)} ms  ×${info.steps}`);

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
