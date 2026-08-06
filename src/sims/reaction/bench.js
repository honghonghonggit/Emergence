/**
 * 격자를 키워가며 두 엔진의 한 스텝 비용을 잰다. 4단계의 결과물.
 *
 * 재는 자리가 까다롭다. GL 명령은 밀어 넣기만 하고 바로 돌아오기 때문에
 * `performance.now()`로 감싸면 제출 시간만 잡힌다. 그래서 배치 끝에서 GPU를
 * 한 번 세운다. 세우는 값은 배치 전체에 한 번이라 스텝을 많이 돌릴수록 묻힌다.
 *
 * 크기 사다리를 창 크기와 무관하게 고정한 것은, 기계가 달라도 같은 표가
 * 나와야 견줄 수 있어서다. 도는 동안 화면은 멈추고, 끝나면 원래 격자와
 * 무늬를 그대로 되돌려 놓는다.
 */

const SIZES = [128, 256, 512, 1024, 1536];

// 한 번 잴 때 목표로 하는 일감(칸 × 스텝). 작은 격자는 스텝을 많이, 큰 격자는
// 적게 돌려서 어느 줄에서든 재는 시간이 비슷하게 나오게 한다. 작은 격자에서
// 스텝이 적으면 타이머 해상도와 고정 비용이 결과를 먹는다
const CPU_WORK = 3e6;
const GPU_WORK = 4e7;

const WARMUP = 3; // JIT와 드라이버가 첫 몇 번을 유난히 느리게 돈다

// 한 번만 재면 다른 프로세스에 밀린 시간이 그대로 표에 박힌다. 잡음은 시간을
// 더하기만 하므로 여러 번 재서 **최솟값**을 쓴다. 평균은 방해받은 회차에 끌려간다.
// 몇 번이 적당한지는 재서 정했다 — 기계가 바쁠 때 같은 격자의 실행 간 편차가
// 1회 2.2배, 3회 1.1배, 5회 1.1배였다. 3회부터 더 줄지 않아서 3에서 멈춘다
// (한산할 때는 1회로도 안 흔들린다. 반복이 값을 하는 건 바쁠 때다)
const REPEATS = 3;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function timeCpu(field, p, cells) {
  const n = clamp(Math.round(CPU_WORK / cells), 4, 60);
  for (let i = 0; i < WARMUP; i += 1) field.step(p);

  let best = Infinity;
  for (let k = 0; k < REPEATS; k += 1) {
    const t0 = performance.now();
    for (let i = 0; i < n; i += 1) field.step(p);
    best = Math.min(best, (performance.now() - t0) / n);
  }
  return best;
}

function timeGpu(gpu, p, cells) {
  const n = clamp(Math.round(GPU_WORK / cells), 8, 400);
  gpu.step(p, WARMUP);
  gpu.finish(); // 재기 전에 밀린 일을 비운다. 안 그러면 앞 줄의 잔업까지 이 줄에 붙는다

  let best = Infinity;
  for (let k = 0; k < REPEATS; k += 1) {
    const t0 = performance.now();
    gpu.step(p, n);
    gpu.finish();
    best = Math.min(best, (performance.now() - t0) / n);
  }
  return best;
}

/** 계산만으로 낼 수 있는 상한. 그리기와 브라우저 몫은 빠져 있다 */
function toFps(ms, steps) {
  if (!ms) return '—';
  const f = 1000 / (ms * steps);
  return f >= 1000 ? '999+' : Math.round(f);
}

export function benchmark(field, gpu, p, stepsPerFrame) {
  const keepCols = field.cols;
  const keepRows = field.rows;
  // 버튼을 눌렀을 때만 도는 길이라 여기서는 배열을 새로 만들어도 된다
  const keepA = Float32Array.from(field.grid.a);
  const keepB = Float32Array.from(field.grid.b);

  const table = [];
  let summary = '';

  try {
    for (const s of SIZES) {
      const cells = s * s;
      field.reshape(s, s);
      field.seed(p);
      const cpu = timeCpu(field, p, cells);

      // 큰 격자에서 텍스처를 못 잡을 수 있다. 그 줄만 비우고 CPU는 계속 잰다
      let gpuMs = 0;
      if (gpu && gpu.reshape(s, s)) {
        gpu.upload(field.grid.a, field.grid.b);
        gpuMs = timeGpu(gpu, p, cells);
      }

      table.push({
        격자: `${s}×${s}`,
        '칸(천)': Math.round(cells / 1000),
        'CPU ms/스텝': cpu.toFixed(3),
        'GPU ms/스텝': gpuMs ? gpuMs.toFixed(3) : '—',
        배속: gpuMs ? `${(cpu / gpuMs).toFixed(1)}×` : '—',
        [`CPU fps@${stepsPerFrame}`]: toFps(cpu, stepsPerFrame),
        [`GPU fps@${stepsPerFrame}`]: toFps(gpuMs, stepsPerFrame),
      });

      if (gpuMs) summary = `${s}² GPU ${(cpu / gpuMs).toFixed(0)}배 · 표는 콘솔`;
    }
  } finally {
    // 중간에 터져도 사용자 화면은 원래대로 돌려놓는다
    field.reshape(keepCols, keepRows);
    field.grid.a.set(keepA);
    field.grid.b.set(keepB);
    gpu?.reshape(keepCols, keepRows); // 텍스처 내용은 부르는 쪽이 다시 올린다
  }

  console.log(
    `[반응확산] 엔진 비교  프레임당 ${stepsPerFrame}스텝 기준  f=${p.feed.toFixed(4)} k=${p.kill.toFixed(4)}`,
  );
  console.table(table);

  return summary || 'GPU를 쓸 수 없다';
}
