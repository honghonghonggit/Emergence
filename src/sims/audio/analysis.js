/**
 * 2단계 — 원시 FFT 배열을 쓸 만한 숫자로 바꾼다.
 *
 * 여기서 하는 일이 세 가지다.
 *   1. 로그 간격으로 밴드를 나눈다 (선형 배열을 귀에 맞춘다)
 *   2. 밴드마다 비대칭 스무딩 (올라갈 땐 빠르게, 내려올 땐 느리게)
 *   3. 저역 에너지가 최근 평균보다 튀면 비트로 친다
 *
 * 절대값 기준의 비트 감지는 곡마다 볼륨이 달라서 안 맞는다. 항상 최근 평균 대비다.
 */

// 비트 판정에 쓸 저역 에너지 히스토리 길이. 60fps에서 대략 0.8초
const HISTORY = 48;
// 비트 사이 최소 간격(초). 킥 하나가 두세 프레임 이어지면서 중복으로 잡히는 것을 막는다
const MIN_GAP = 0.11;
// BPM 추정에 받아들일 간격 범위(초). 40~240 BPM 바깥은 잡음으로 본다
const BPM_MIN_GAP = 0.25;
const BPM_MAX_GAP = 1.5;

export function createAnalysis() {
  let from = new Int32Array(0);
  let to = new Int32Array(0);
  let bands = new Float32Array(0);
  let peaks = new Float32Array(0); // 밴드별 최고점. 천천히 떨어지는 선으로 그린다
  let shape = ''; // 밴드를 다시 나눠야 하는지 판단하는 열쇠

  const history = new Float32Array(HISTORY);
  let hCount = 0;
  let hIndex = 0;

  const out = {
    bands,
    peaks,
    count: 0,
    // 세 구간 요약. 0~1로 정규화된 값이다
    bass: 0,
    mid: 0,
    high: 0,
    all: 0,
    // 비트
    beat: false, // 이번 프레임에 비트가 났는가 (한 프레임만 true)
    pulse: 0, // 비트 직후 1에서 0으로 떨어지는 값. 그리기에 쓴다
    ratio: 0, // 지금 저역이 최근 평균의 몇 배인가
    bpm: 0,
    beatCount: 0,
  };

  let since = 9; // 마지막 비트로부터 흐른 시간(초)
  let bpmSum = 0;
  let bpmN = 0;

  /**
   * 밴드 경계를 로그 간격으로 잡는다.
   *
   * 저역에서는 로그 간격이 빈 하나보다 좁아져서 이웃 밴드가 같은 빈을 본다.
   * 이건 FFT 해상도의 한계지 버그가 아니다 — fftSize 2048, 48kHz면 빈 하나가 23Hz라
   * 30Hz와 40Hz를 애초에 구분할 수 없다. 최소 한 칸은 보장하고 그대로 둔다.
   */
  function rebuild(bandCount, binCount, sampleRate, minHz, maxHz) {
    const key = `${bandCount}/${binCount}/${sampleRate}/${minHz}/${maxHz}`;
    if (key === shape) return;
    shape = key;

    if (from.length !== bandCount) {
      from = new Int32Array(bandCount);
      to = new Int32Array(bandCount);
      bands = new Float32Array(bandCount);
      peaks = new Float32Array(bandCount);
      out.bands = bands;
      out.peaks = peaks;
    }
    out.count = bandCount;

    const nyquist = sampleRate / 2;
    const perBin = nyquist / binCount;
    const lo = Math.log(minHz);
    const hi = Math.log(Math.min(maxHz, nyquist));

    for (let i = 0; i < bandCount; i += 1) {
      const a = binOf(Math.exp(lo + ((hi - lo) * i) / bandCount), perBin, binCount);
      const b = binOf(Math.exp(lo + ((hi - lo) * (i + 1)) / bandCount), perBin, binCount);
      from[i] = a;
      to[i] = Math.max(a + 1, Math.min(binCount, b));
    }
  }

  return {
    out,

    /** 밴드 경계는 여기서만 다시 잡힌다. 값이 안 바뀌면 아무것도 안 한다 */
    configure(bandCount, binCount, sampleRate, minHz, maxHz) {
      rebuild(bandCount, binCount, sampleRate, minHz, maxHz);
    },

    reset() {
      bands.fill(0);
      peaks.fill(0);
      history.fill(0);
      hCount = 0;
      hIndex = 0;
      bpmSum = 0;
      bpmN = 0;
      out.beat = false;
      out.pulse = 0;
      out.bpm = 0;
      out.beatCount = 0;
    },

    /**
     * 매 프레임. freq는 engine이 채운 Uint8Array다.
     * 이 함수 안에서 객체를 새로 만들지 않는다.
     */
    update(dt, freq, sampleRate, v) {
      const binCount = freq.length;
      rebuild(v.bandCount, binCount, sampleRate, v.minHz, v.maxHz);

      const gain = v.sensitivity;
      const attack = v.attack;
      const release = v.release;

      let sum = 0;
      for (let i = 0; i < out.count; i += 1) {
        // 평균이 아니라 최댓값이다. 넓은 고역 밴드에서 평균을 내면
        // 하이햇처럼 좁고 뾰족한 성분이 뭉개져서 아예 안 보인다
        let peak = 0;
        for (let k = from[i]; k < to[i]; k += 1) if (freq[k] > peak) peak = freq[k];

        let target = (peak / 255) * gain;
        if (target > 1) target = 1;

        // 비대칭 스무딩. 대칭으로 하면 빠르게 만들면 떨고, 느리게 만들면 타격감이 없다.
        // 올라갈 때만 빠르게 두면 둘 다 얻는다
        const cur = bands[i];
        bands[i] = cur + (target - cur) * (target > cur ? attack : release);

        // 최고점 선은 항상 천천히 떨어진다. 방금 값이 더 크면 그 자리로 올라간다
        peaks[i] = bands[i] > peaks[i] ? bands[i] : peaks[i] - v.peakFall * dt;
        if (peaks[i] < 0) peaks[i] = 0;

        sum += bands[i];
      }
      out.all = out.count > 0 ? sum / out.count : 0;

      // 세 구간 요약은 밴드가 아니라 빈에서 직접 낸다.
      // 밴드 수를 바꿔도 저·중·고 값이 흔들리지 않아야 3단계 매핑이 안정된다
      out.bass = energyOf(freq, sampleRate, 20, 160) * gain;
      out.mid = energyOf(freq, sampleRate, 160, 2000) * gain;
      out.high = energyOf(freq, sampleRate, 2000, 12000) * gain;
      if (out.bass > 1) out.bass = 1;
      if (out.mid > 1) out.mid = 1;
      if (out.high > 1) out.high = 1;

      detectBeat(dt, freq, sampleRate, v);
    },
  };

  /**
   * 저역 에너지가 최근 평균의 몇 배인지로 판단한다.
   *
   * 스무딩된 out.bass가 아니라 원시 에너지를 쓴다. 스무딩된 값으로 하면
   * 튀는 순간이 이미 깎여 나가서 킥이 무뎌진다.
   */
  function detectBeat(dt, freq, sampleRate, v) {
    const energy = energyOf(freq, sampleRate, 20, v.beatHz);

    let avg = 0;
    for (let i = 0; i < hCount; i += 1) avg += history[i];
    avg = hCount > 0 ? avg / hCount : 0;

    out.ratio = avg > 0.001 ? energy / avg : 0;
    since += dt;

    out.beat =
      hCount >= 12 && // 히스토리가 덜 찼을 때는 평균을 못 믿는다
      since > MIN_GAP &&
      energy > avg * v.beatThreshold &&
      energy > v.beatFloor; // 조용한 구간에서 잡음이 배수만 넘기는 것을 막는다

    if (out.beat) {
      if (since >= BPM_MIN_GAP && since <= BPM_MAX_GAP) {
        // 최근 쪽에 무게를 두는 지수 평균. 곡이 바뀌어도 따라간다
        bpmSum = bpmSum * 0.82 + since * 0.18;
        bpmN = bpmN * 0.82 + 0.18;
        out.bpm = bpmN > 0.05 ? 60 / (bpmSum / bpmN) : 0;
      }
      since = 0;
      out.pulse = 1;
      out.beatCount += 1;
    } else {
      out.pulse -= dt / Math.max(0.02, v.pulseDecay);
      if (out.pulse < 0) out.pulse = 0;
    }

    // 히스토리는 비트 여부와 무관하게 항상 채운다. 비트일 때 빼면
    // 평균이 낮게 유지돼서 그다음 프레임도 연달아 비트로 잡힌다
    history[hIndex] = energy;
    hIndex = (hIndex + 1) % HISTORY;
    if (hCount < HISTORY) hCount += 1;
  }
}

/** 주파수 구간의 평균 세기(0~1). 구간 경계는 Hz로 받는다 */
function energyOf(freq, sampleRate, loHz, hiHz) {
  const perBin = sampleRate / 2 / freq.length;
  const a = binOf(loHz, perBin, freq.length);
  const b = Math.max(a + 1, Math.min(freq.length, binOf(hiHz, perBin, freq.length)));
  let sum = 0;
  for (let i = a; i < b; i += 1) sum += freq[i];
  return sum / (b - a) / 255;
}

function binOf(hz, perBin, binCount) {
  const i = Math.round(hz / perBin);
  return i < 0 ? 0 : i > binCount - 1 ? binCount - 1 : i;
}
