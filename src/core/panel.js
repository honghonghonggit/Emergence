import { readValues } from './config.js';

/**
 * config 선언을 읽어 컨트롤을 만든다.
 *
 * 패널은 값 객체를 소유하고, 컨트롤이 움직이면 그 객체의 필드만 갱신한다.
 * 시뮬레이션은 매 프레임 같은 객체를 받으므로, 프레임 루프 안에서 객체가 새로 생기지 않는다.
 *
 * 선언 모양으로 어떤 컨트롤인지 정해진다.
 *   action 문자열이 있으면 → 버튼 (값이 없다. 누르면 onAction)
 *   file 문자열이 있으면   → 파일 고르기 (값이 없다. 고르면 onFile)
 *   options 배열이 있으면  → 드롭다운
 *   value가 true/false면   → 체크박스
 *   그 외(숫자)            → 슬라이더
 */
export function createPanel(root) {
  let values = {};
  const setters = new Map();

  function clear() {
    root.replaceChildren();
    values = {};
    setters.clear();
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
      const { row, set } = buildRow(key, spec, values, sim);
      setters.set(key, set);
      root.append(row);
    }

    const reset = document.createElement('button');
    reset.className = 'panel-reset';
    reset.textContent = '기본값으로';
    reset.addEventListener('click', () => {
      for (const [key, spec] of entries) setters.get(key)(spec.value);
    });
    root.append(reset);

    return values;
  }

  return {
    mount,
    clear,
    /** 시뮬레이션이 스스로 바꾼 값을 패널에 되돌려 반영할 때 쓴다 */
    set(key, next) {
      setters.get(key)?.(next);
    },
    get values() {
      return values;
    },
  };
}

function buildRow(key, spec, values, sim) {
  const row = document.createElement('div');
  row.className = 'ctrl';
  row.dataset.key = key;

  // 버튼은 값을 갖지 않는다. 라벨도 버튼 안에 있어서 head 자체가 필요 없다
  if (spec.action) {
    row.classList.add('ctrl-action-row');
    const button = document.createElement('button');
    button.className = 'ctrl-action';
    button.type = 'button';
    button.textContent = spec.action;
    button.addEventListener('click', () => sim.onAction?.(key, values));
    row.append(button);
    if (spec.hint) row.append(hintOf(spec));
    // 값이 없으니 "기본값으로"가 되돌릴 것도 없다
    return { row, set() {} };
  }

  // 파일도 값이 없다. 시뮬레이션이 <input type="file">을 직접 만들면
  // "시뮬레이션은 DOM과 리스너를 건드리지 않는다"가 깨지므로 셸이 대신 받는다
  if (spec.file) {
    row.classList.add('ctrl-action-row');
    const wrap = document.createElement('label');
    wrap.className = 'ctrl-action ctrl-file';

    const input = document.createElement('input');
    input.type = 'file';
    input.id = `ctrl-${key}`;
    if (spec.accept) input.accept = spec.accept;

    const text = document.createElement('span');
    text.textContent = spec.file;

    input.addEventListener('change', () => {
      const file = input.files?.[0];
      // 같은 파일을 다시 골라도 change가 오게 비워둔다. 안 그러면 두 번째부터 먹통이다
      input.value = '';
      if (file) sim.onFile?.(key, file, values);
    });

    wrap.append(input, text);
    row.append(wrap);
    if (spec.hint) row.append(hintOf(spec));
    return { row, set() {} };
  }

  const head = document.createElement('div');
  head.className = 'ctrl-head';

  const label = document.createElement('label');
  label.className = 'ctrl-label';
  label.textContent = spec.label ?? key;
  label.htmlFor = `ctrl-${key}`;
  head.append(label);

  // 값을 실제로 반영하는 단 하나의 경로. 컨트롤 조작과 외부 set이 같은 길을 탄다
  function commit(next) {
    values[key] = next;
    sim.onConfigChange?.(key, next, values);
  }

  const built = spec.options
    ? buildSelect(key, spec, commit)
    : typeof spec.value === 'boolean'
      ? buildToggle(key, spec, commit)
      : buildRange(key, spec, commit, head);

  row.append(head, built.el);
  if (spec.hint) row.append(hintOf(spec));

  return { row, set: built.set };
}

function hintOf(spec) {
  const hint = document.createElement('p');
  hint.className = 'ctrl-hint';
  hint.textContent = spec.hint;
  return hint;
}

function buildRange(key, spec, commit, head) {
  const readout = document.createElement('span');
  readout.className = 'ctrl-value';
  readout.textContent = format(spec.value, spec.step);
  head.append(readout);

  const input = document.createElement('input');
  input.type = 'range';
  input.id = `ctrl-${key}`;
  input.min = spec.min;
  input.max = spec.max;
  input.step = spec.step ?? 1;
  input.value = spec.value;

  input.addEventListener('input', () => {
    const next = Number(input.value);
    readout.textContent = format(next, spec.step);
    commit(next);
  });

  return {
    el: input,
    set(next) {
      input.value = next;
      readout.textContent = format(Number(input.value), spec.step);
      commit(Number(input.value));
    },
  };
}

function buildSelect(key, spec, commit) {
  const select = document.createElement('select');
  select.className = 'ctrl-select';
  select.id = `ctrl-${key}`;

  for (const option of spec.options) {
    const el = document.createElement('option');
    el.value = option.value;
    el.textContent = option.label ?? option.value;
    select.append(el);
  }
  select.value = spec.value;

  select.addEventListener('change', () => commit(select.value));

  return {
    el: select,
    set(next) {
      select.value = next;
      commit(select.value);
    },
  };
}

function buildToggle(key, spec, commit) {
  const wrap = document.createElement('label');
  wrap.className = 'ctrl-toggle';

  const input = document.createElement('input');
  input.type = 'checkbox';
  input.id = `ctrl-${key}`;
  input.checked = spec.value;

  const text = document.createElement('span');
  text.textContent = spec.on ?? '켜기';

  wrap.append(input, text);
  input.addEventListener('change', () => commit(input.checked));

  return {
    el: wrap,
    set(next) {
      input.checked = next;
      commit(input.checked);
    },
  };
}

/** step이 소수면 그 자릿수에 맞춰 표시한다. 0.05 step에서 "0.30000000000000004"가 뜨는 걸 막는다 */
function format(value, step) {
  const decimals = String(step ?? 1).split('.')[1]?.length ?? 0;
  return value.toFixed(decimals);
}
