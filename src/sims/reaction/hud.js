/**
 * 화면 위에 얹는 계기판.
 *
 * f/k를 프리셋 + 미세조정으로 만들기 때문에, 지금 실제로 쓰이는 값이
 * 어딘가에는 숫자로 보여야 한다. 그게 없으면 슬라이더를 흔들 때
 * 어느 지점에서 무늬가 죽었는지 되짚을 수가 없다.
 *
 * 엔진도 같은 이유로 띄운다. CPU와 GPU는 화면이 같아야 정상이라
 * 어느 쪽이 도는 중인지 화면만 봐서는 알 수 없다.
 */

const PANEL_W = 196;
const ROW = 15;

export function drawHud(ctx, w, h, info) {
  ctx.save();
  ctx.font = '11px system-ui, sans-serif';
  ctx.textBaseline = 'middle';

  // ---- 왼쪽 위: 붓과 조작, 그리고 버튼을 눌러 얻은 결과 ----
  ctx.textAlign = 'left';
  const extra = (info.verify ? 1 : 0) + (info.bench ? 1 : 0);
  ctx.fillStyle = 'rgba(10, 12, 20, 0.55)';
  ctx.fillRect(6, 4, 268, 34 + extra * ROW);
  ctx.fillStyle = '#dfe3ec';
  ctx.fillText(`붓 ${info.brush}칸`, 12, 14);
  ctx.fillStyle = '#7d8598';
  ctx.fillText('드래그 뿌리기 · 우클릭 지우개 · R 다시 시작', 12, 29);
  let ly = 44;
  ctx.fillStyle = '#8fb7c9';
  if (info.verify) {
    ctx.fillText(`CPU↔GPU  ${info.verify}`, 12, ly);
    ly += ROW;
  }
  if (info.bench) {
    ctx.fillText(`엔진 비교  ${info.bench}`, 12, ly);
    ly += ROW;
  }

  // ---- 오른쪽 위: 지금 실제로 쓰이는 값과 비용 ----
  const x = w - PANEL_W - 10;
  let y = 14;

  ctx.fillStyle = 'rgba(10, 12, 20, 0.55)';
  ctx.fillRect(x - 8, 4, PANEL_W + 8, ROW * 7 + 14);

  const cells = info.cols * info.rows;
  y = line(ctx, x, y, '엔진', info.gpu ? 'GPU  셰이더' : 'CPU  배열');
  y = line(ctx, x, y, 'f  공급', info.feed.toFixed(4));
  y = line(ctx, x, y, 'k  제거', info.kill.toFixed(4));
  y = line(ctx, x, y, '격자', `${info.cols}×${info.rows}  ${(cells / 1000).toFixed(0)}k칸`);
  // GPU에서는 세려면 텍스처를 내려받아야 해서 비운다
  y = line(ctx, x, y, '무늬', info.pattern < 0 ? '—' : `${((info.pattern / cells) * 100).toFixed(0)}%`);
  // GPU 쪽은 명령을 밀어 넣은 시간이라 실제 계산 시간이 아니다. 라벨을 바꿔 구분한다
  y = line(ctx, x, y, info.gpu ? '제출' : '갱신', `${info.updateMs.toFixed(2)} ms  ×${info.steps}`);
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
