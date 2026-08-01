/**
 * 1단계 — 분석값을 있는 그대로 보여주는 막대 그래프.
 *
 * 일부러 못생기게, 일부러 **가공 없이** 그린다. 여기서 확인할 것은 두 가지다.
 *   1. 소리가 실제로 들어오는가
 *   2. FFT 배열의 인덱스가 주파수와 선형이라는 것이 눈으로 보이는가
 * 2번이 2단계를 하는 이유다. 20~200Hz(킥·베이스)가 왼쪽 끝 몇 픽셀에 뭉쳐 있고
 * 화면의 오른쪽 절반은 거의 아무 일도 일어나지 않는다.
 */

// 눈금을 찍을 주파수. 저역이 얼마나 좁은 자리에 몰리는지 보이라고 촘촘히 잡았다
const TICKS = [50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000];

export function drawBars(ctx, w, h, freq, sampleRate, gain) {
  const base = h - 26; // 아래 26px은 주파수 눈금 자리

  // 배열 길이가 화면 폭보다 클 수 있다. 한 열에 여러 빈이 겹치면 최댓값을 쓴다.
  // 평균을 내면 좁고 뾰족한 피크가 뭉개져서 안 보인다
  const cols = Math.min(freq.length, Math.max(1, Math.floor(w)));
  const colW = w / cols;

  for (let c = 0; c < cols; c += 1) {
    const from = Math.floor((c * freq.length) / cols);
    const to = Math.max(from + 1, Math.floor(((c + 1) * freq.length) / cols));

    let peak = 0;
    for (let i = from; i < to; i += 1) if (freq[i] > peak) peak = freq[i];

    if (peak === 0) continue;
    const level = Math.min(1, (peak / 255) * gain);
    const barH = level * base;

    // 낮으면 파랑, 높으면 흰 쪽으로. 색까지 config로 빼는 건 3단계에서 한다
    const light = 45 + level * 45;
    ctx.fillStyle = `hsl(${210 - level * 60} 85% ${light.toFixed(0)}%)`;
    ctx.fillRect(c * colW, base - barH, Math.max(1, colW - (colW > 3 ? 1 : 0)), barH);
  }

  drawAxis(ctx, w, h, base, freq.length, sampleRate);
}

/** 인덱스 → 주파수는 nyquist를 배열 길이로 나눈 선형 관계다 */
function drawAxis(ctx, w, h, base, bins, sampleRate) {
  const nyquist = sampleRate / 2;

  ctx.strokeStyle = 'rgba(125, 133, 152, 0.35)';
  ctx.fillStyle = 'rgba(125, 133, 152, 0.9)';
  ctx.lineWidth = 1;
  ctx.font = '10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';

  ctx.beginPath();
  ctx.moveTo(0, base + 0.5);
  ctx.lineTo(w, base + 0.5);
  ctx.stroke();

  for (let i = 0; i < TICKS.length; i += 1) {
    const hz = TICKS[i];
    if (hz > nyquist) break;
    const x = (hz / nyquist) * w;

    ctx.beginPath();
    ctx.moveTo(Math.round(x) + 0.5, base);
    ctx.lineTo(Math.round(x) + 0.5, base + 5);
    ctx.stroke();
    ctx.fillText(hz >= 1000 ? `${hz / 1000}k` : String(hz), x, base + 8);
  }

  ctx.textAlign = 'left';
  ctx.fillText(`빈 ${bins}개 · ${Math.round(nyquist)}Hz까지 · 선형 축`, 6, h - 13);
  ctx.textBaseline = 'alphabetic';
}

/** 소스가 없을 때. 검은 화면만 있으면 고장인지 알 수 없다 */
export function drawIdle(ctx, w, h, label, note) {
  ctx.fillStyle = '#7d8598';
  ctx.font = '15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, w / 2, h / 2 - 4);
  if (note) {
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillStyle = '#5e6678';
    ctx.fillText(note, w / 2, h / 2 + 18);
  }
  ctx.textAlign = 'left';
}
