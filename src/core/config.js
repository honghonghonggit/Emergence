/**
 * config 선언과 실제 값을 분리한다.
 *
 * 시뮬레이션이 export 하는 것은 선언(min/max/step/label/hint)이고,
 * update/render가 받는 것은 평평한 값 객체다.
 *   선언: { speed: { value: 220, min: 0, ... } }
 *   값  : { speed: 220 }
 * 시뮬레이션 코드에서 config.speed.value 대신 config.speed로 쓰기 위한 것.
 */
export function readValues(declaration) {
  const values = {};
  for (const key of Object.keys(declaration ?? {})) {
    values[key] = declaration[key].value;
  }
  return values;
}
