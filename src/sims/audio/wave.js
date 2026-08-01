/**
 * 파형(waveform) 고리.
 *
 * 스펙트럼은 "무슨 주파수가 얼마나 있나"고, 파형은 "지금 스피커 콘이 어디 있나"다.
 * 같은 소리의 다른 면이라 둘을 같이 보면 서로를 설명한다 —
 * 저역이 셀 때 고리가 크게 출렁이고, 고역만 있으면 잘게 떤다.
 *
 * 입자가 고리를 이루므로 파형도 고리로 그린다. 가로줄로 그리면 화면 가운데를
 * 가로질러서 입자 모양을 잘라 먹는다.
 */

const TAU = Math.PI * 2;
// 고리를 몇 조각으로 그릴지. 파형 배열은 2048개까지 오지만 그걸 다 쓰면
// 한 픽셀에 여러 점이 겹쳐서 선이 뭉개지기만 한다
const SEGMENTS = 256;

export function drawWave(ctx, w, h, wave, v) {
  if (v.waveHeight <= 0.001 || wave.length === 0) return;

  const cx = w / 2;
  const cy = h / 2;
  const min = Math.min(w, h);
  const base = min * v.ringRadius * v.waveRadius;
  const amp = min * v.waveHeight;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = `rgba(190, 215, 255, ${v.waveAlpha.toFixed(3)})`;
  ctx.lineWidth = 1.2;
  ctx.beginPath();

  for (let i = 0; i <= SEGMENTS; i += 1) {
    // 마지막 점은 첫 점과 같은 표본을 써야 고리가 매끄럽게 닫힌다
    const k = (i % SEGMENTS) / SEGMENTS;
    const s = wave[Math.min(wave.length - 1, (k * wave.length) | 0)];
    // 시간영역 데이터는 128이 무음이다. 0~255를 -1~1로 옮긴다
    const d = (s - 128) / 128;
    const r = base + d * amp;
    const a = k * TAU;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }

  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}
