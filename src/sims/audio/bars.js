/**
 * 스펙트럼 막대.
 *
 * 1단계에서는 FFT 배열을 그대로 그렸다. 그러면 킥·베이스가 사는 20~200Hz가
 * 화면 왼쪽 1%에 뭉치고 오른쪽 절반은 거의 아무 일도 안 일어난다.
 * 인덱스와 주파수가 선형인데 사람 귀는 로그로 듣기 때문이다.
 *
 * 지금은 analysis.js가 나눠준 로그 밴드를 그린다. '원시 스펙트럼 겹치기'를 켜면
 * 그 선형 배열이 뒤에 회색으로 같이 깔려서 둘의 차이가 한 화면에 보인다.
 */

const AXIS_H = 24;
// 로그 축에 눈금을 찍을 주파수
const TICKS = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000];

export function drawBands(ctx, w, h, a, freq, sampleRate, v) {
  const base = h - AXIS_H;
  if (v.showRaw) drawRaw(ctx, w, base, freq);

  const n = a.count;
  if (n === 0) return;
  const slot = w / n;
  const gap = slot > 6 ? 2 : slot > 3 ? 1 : 0;

  for (let i = 0; i < n; i += 1) {
    const level = a.bands[i];
    const x = i * slot;

    if (level > 0.002) {
      const barH = level * base;
      const t = i / Math.max(1, n - 1); // 밴드 위치(저역 0 → 고역 1)
      ctx.fillStyle = barColor(t, level);
      ctx.fillRect(x, base - barH, slot - gap, barH);
    }

    // 최고점 선. 막대가 꺼진 뒤에도 방금 어디까지 갔는지 남는다
    if (v.peakFall > 0 && a.peaks[i] > 0.004) {
      const py = base - a.peaks[i] * base;
      ctx.fillStyle = 'rgba(223, 227, 236, 0.55)';
      ctx.fillRect(x, py, slot - gap, 2);
    }
  }

  drawAxis(ctx, w, base, v.minHz, Math.min(v.maxHz, sampleRate / 2));
}

/** 저역 파랑 → 중역 청록 → 고역 자홍. 세게 칠수록 밝아진다 */
function barColor(t, level) {
  const hue = 215 - t * 250; // 215 → -35 (=325, 자홍)
  const light = 40 + level * 42;
  return `hsl(${hue.toFixed(0)} 88% ${light.toFixed(0)}%)`;
}

/**
 * 원시 FFT 배열을 같은 로그 축 위에 얹는다.
 * 축이 로그라 왼쪽 몇 개 빈이 화면 절반을 차지하며 계단처럼 벌어진다.
 * 그 계단이 곧 "저역에서는 FFT 해상도가 모자란다"는 사실이다.
 */
function drawRaw(ctx, w, base, freq) {
  const n = freq.length;
  const cols = Math.min(n, Math.max(1, Math.floor(w)));
  ctx.fillStyle = 'rgba(125, 133, 152, 0.22)';
  for (let c = 0; c < cols; c += 1) {
    const a = Math.floor((c * n) / cols);
    const b = Math.max(a + 1, Math.floor(((c + 1) * n) / cols));
    let peak = 0;
    for (let i = a; i < b; i += 1) if (freq[i] > peak) peak = freq[i];
    if (peak === 0) continue;
    const barH = (peak / 255) * base;
    ctx.fillRect((c * w) / cols, base - barH, Math.max(1, w / cols), barH);
  }
}

function drawAxis(ctx, w, base, minHz, maxHz) {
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

  const lo = Math.log(minHz);
  const hi = Math.log(maxHz);

  for (let i = 0; i < TICKS.length; i += 1) {
    const hz = TICKS[i];
    if (hz < minHz || hz > maxHz) continue;
    // 밴드가 로그 간격이므로 눈금도 로그 위치에 찍어야 막대와 맞는다
    const x = ((Math.log(hz) - lo) / (hi - lo)) * w;

    ctx.beginPath();
    ctx.moveTo(Math.round(x) + 0.5, base);
    ctx.lineTo(Math.round(x) + 0.5, base + 5);
    ctx.stroke();
    ctx.fillText(hz >= 1000 ? `${hz / 1000}k` : String(hz), x, base + 8);
  }

  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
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
