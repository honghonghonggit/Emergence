import { readValues } from './config.js';

/**
 * config 선언을 읽어 슬라이더를 만든다.
 *
 * 패널은 값 객체를 소유하고, 슬라이더가 움직이면 그 객체의 필드만 갱신한다.
 * 시뮬레이션은 매 프레임 같은 객체를 받으므로, 프레임 루프 안에서 객체가 새로 생기지 않는다.
 */
export function createPanel(root) {
  let values = {};

  function clear() {
    root.replaceChildren();
    values = {};
  }

  /** 시뮬레이션 하나를 붙인다. 이전 내용은 버린다. 반환값이 update/render에 넘길 값 객체 */
  function mount(sim) {
    clear();
    values = readValues(sim.config);

    const title = document.createElement('h2');
    title.className = 'panel-title';
    title.textContent = sim.name ?? '컨트롤';
    root.append(title);

    const entries = Object.entries(sim.config ?? {});
    if (entries.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'panel-empty';
      empty.textContent = '조절할 파라미터가 없습니다.';
      root.append(empty);
      return values;
    }

    for (const [key, spec] of entries) {
      root.append(buildRow(key, spec, values, sim));
    }

    const reset = document.createElement('button');
    reset.className = 'panel-reset';
    reset.textContent = '기본값으로';
    reset.addEventListener('click', () => {
      for (const [key, spec] of entries) {
        setValue(key, spec.value);
      }
    });
    root.append(reset);

    return values;
  }

  /** 슬라이더와 값 객체를 함께 갱신한다. 리셋 버튼과 외부 호출이 같은 경로를 쓰도록 */
  function setValue(key, next) {
    const row = root.querySelector(`[data-key="${key}"]`);
    if (!row) return;
    row.querySelector('input').value = next;
    row.querySelector('input').dispatchEvent(new Event('input'));
  }

  return { mount, clear, get values() { return values; } };
}

function buildRow(key, spec, values, sim) {
  const row = document.createElement('div');
  row.className = 'ctrl';
  row.dataset.key = key;

  const head = document.createElement('div');
  head.className = 'ctrl-head';

  const label = document.createElement('label');
  label.className = 'ctrl-label';
  label.textContent = spec.label ?? key;
  label.htmlFor = `ctrl-${key}`;

  const readout = document.createElement('span');
  readout.className = 'ctrl-value';
  readout.textContent = format(spec.value, spec.step);

  head.append(label, readout);

  const input = document.createElement('input');
  input.type = 'range';
  input.id = `ctrl-${key}`;
  input.min = spec.min;
  input.max = spec.max;
  input.step = spec.step ?? 1;
  input.value = spec.value;

  input.addEventListener('input', () => {
    const next = Number(input.value);
    values[key] = next;
    readout.textContent = format(next, spec.step);
    // 파라미터 변경에 재계산이 필요한 시뮬레이션을 위한 훅 (예: 입자 수 변경)
    sim.onConfigChange?.(key, next, values);
  });

  row.append(head, input);

  if (spec.hint) {
    const hint = document.createElement('p');
    hint.className = 'ctrl-hint';
    hint.textContent = spec.hint;
    row.append(hint);
  }

  return row;
}

/** step이 소수면 그 자릿수에 맞춰 표시한다. 0.05 step에서 "0.30000000000000004"가 뜨는 걸 막는다 */
function format(value, step) {
  const decimals = String(step ?? 1).split('.')[1]?.length ?? 0;
  return value.toFixed(decimals);
}
