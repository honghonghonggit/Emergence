/**
 * 화면 위에 얹는 계기판.
 *
 * 비트 감지는 눈으로 맞춰야 하는 기능이다. 임계값이 맞는지 알려면
 * "지금 저역이 최근 평균의 몇 배인지"와 "임계선이 어디인지"를 같이 봐야 해서
 * 그 둘을 한 줄에 그린다. 막대가 선을 넘는 순간이 곧 비트다.
 */

const PANEL_W = 168;
const ROW = 15;
// 배수 막대의 오른쪽 끝이 몇 배인가. 임계값을 3까지 올려도 선이 화면 안에 남는다
const RATIO_MAX = 4;

export function drawHud(ctx, w, h, a, state, v) {
  ctx.save();
  ctx.font = '11px system-ui, sans-serif';
  ctx.textBaseline = 'middle';

  // ---- 왼쪽 위: 무엇을 듣고 있는가 ----
  ctx.textAlign = 'left';
  ctx.fillStyle = '#dfe3ec';
  ctx.fillText(`${state.label}${state.playing ? '' : '  (일시정지)'}`, 10, 14);

  // ---- 오른쪽 위: 계기 ----
  const x = w - PANEL_W - 10;
  let y = 12;

  ctx.fillStyle = 'rgba(13, 15, 20, 0.55)';
  ctx.fillRect(x - 8, 4, PANEL_W + 8, ROW * 5 + 16);

  y = meter(ctx, x, y, '저역', a.bass, '#4f8cff');
  y = meter(ctx, x, y, '중역', a.mid, '#3fd6c0');
  y = meter(ctx, x, y, '고역', a.high, '#ff5fd0');

  // 배수와 임계선
  const barX = x + 34;
  const barW = PANEL_W - 44;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#7d8598';
  ctx.fillText('배수', x, y + 5);

  ctx.fillStyle = 'rgba(125, 133, 152, 0.25)';
  ctx.fillRect(barX, y, barW, 8);
  const ratioW = Math.min(1, a.ratio / RATIO_MAX) * barW;
  ctx.fillStyle = a.beat ? '#ffe27a' : 'rgba(223, 227, 236, 0.7)';
  ctx.fillRect(barX, y, ratioW, 8);

  const lineX = barX + Math.min(1, v.beatThreshold / RATIO_MAX) * barW;
  ctx.fillStyle = '#ff6b6b';
  ctx.fillRect(Math.round(lineX), y - 2, 1.5, 12);
  y += ROW;

  ctx.fillStyle = '#7d8598';
  ctx.fillText(
    a.bpm > 0 ? `${a.bpm.toFixed(0)} BPM · 비트 ${a.beatCount}` : `비트 ${a.beatCount}`,
    x,
    y + 4,
  );

  ctx.restore();
}

function meter(ctx, x, y, label, value, color) {
  const barX = x + 34;
  const barW = PANEL_W - 44;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#7d8598';
  ctx.fillText(label, x, y + 5);
  ctx.fillStyle = 'rgba(125, 133, 152, 0.25)';
  ctx.fillRect(barX, y, barW, 8);
  ctx.fillStyle = color;
  ctx.fillRect(barX, y, value * barW, 8);
  return y + ROW;
}

/**
 * 비트 점멸. 화면 전체를 하얗게 덮으면 눈이 아파서 테두리만 밝힌다.
 * 2단계에서 "킥과 맞는가"를 확인하는 용도이고, 3단계 이후에도 그대로 쓸모가 있다.
 */
export function drawBeatFlash(ctx, w, h, pulse, strength) {
  const alpha = pulse * pulse * strength; // 제곱이라 끝이 부드럽게 사라진다
  if (alpha <= 0.004) return;

  const band = Math.min(w, h) * 0.07;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // 위·아래·좌·우 네 변에서 안쪽으로 페이드. 그라디언트를 매 프레임 만들지 않으려고
  // 단색 사각형 몇 겹으로 흉내 낸다
  const steps = 6;
  for (let i = 0; i < steps; i += 1) {
    const t = 1 - i / steps;
    ctx.fillStyle = `rgba(120, 170, 255, ${(alpha * t * 0.16).toFixed(4)})`;
    const d = (band * (i + 1)) / steps;
    ctx.fillRect(0, 0, w, d);
    ctx.fillRect(0, h - d, w, d);
    ctx.fillRect(0, 0, d, h);
    ctx.fillRect(w - d, 0, d, h);
  }
  ctx.restore();
}
