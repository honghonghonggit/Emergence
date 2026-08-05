/**
 * CPU와 GPU를 같은 씨앗에서 나란히 돌리고 벌어지는 폭을 잰다.
 *
 * 3단계의 완료 기준이 "같은 파라미터에서 CPU와 결과가 같아야 한다"인데,
 * 두 화면을 눈으로 번갈아 보는 걸로는 확인이 안 된다. 무늬가 비슷해 보여도
 * 셰이더가 이웃을 한 칸 잘못 집고 있을 수 있다.
 *
 * 비트까지 같을 수는 없다. 덧셈 순서와 FMA 사용이 하드웨어마다 달라서
 * 첫 스텝부터 1e-7쯤 어긋나고, 반응확산은 되먹임이 있어서 그 차이가 스텝을
 * 거치며 커진다. 그래서 "0인가"가 아니라 **"어떻게 커지는가"**를 본다.
 *
 *   - 1스텝에서 1e-6보다 크다  → 식이나 이웃 인덱스가 다르다. 버그다
 *   - 스텝이 늘수록 서서히 커진다 → 정상. 부동소수점 차이가 자란 것이다
 */

const MARKS = [1, 10, 50, 200];

export function compare(field, gpu, p) {
  const n = field.cols * field.rows;
  if (n === 0) return '격자가 없다';

  // 같은 출발선에 세운다. GPU를 CPU 상태로 덮어써야 초기 조건이 정확히 같다
  field.seed(p);
  gpu.upload(field.grid.a, field.grid.b);

  // 여기만 프레임 밖이라 배열을 새로 만들어도 된다. 버튼을 누를 때만 도는 길이다
  const ga = new Float32Array(n);
  const gb = new Float32Array(n);

  const rows = [];
  let t = 0;
  let worst = 0;

  for (const mark of MARKS) {
    while (t < mark) {
      field.step(p);
      gpu.step(p, 1);
      t += 1;
    }
    gpu.download(ga, gb);

    const a = field.grid.a;
    const b = field.grid.b;
    let maxA = 0;
    let maxB = 0;
    let sum = 0;
    for (let i = 0; i < n; i += 1) {
      const ea = Math.abs(a[i] - ga[i]);
      const eb = Math.abs(b[i] - gb[i]);
      if (ea > maxA) maxA = ea;
      if (eb > maxB) maxB = eb;
      sum += eb;
    }
    worst = Math.max(maxA, maxB);
    rows.push({
      스텝: t,
      'A 최대차': maxA.toExponential(2),
      'B 최대차': maxB.toExponential(2),
      'B 평균차': (sum / n).toExponential(2),
    });
  }

  console.log(`[반응확산] CPU↔GPU 대조  격자 ${field.cols}×${field.rows}  f=${p.feed.toFixed(4)} k=${p.kill.toFixed(4)}`);
  console.table(rows);

  return `Δ${worst.toExponential(1)} @${MARKS[MARKS.length - 1]}스텝`;
}
