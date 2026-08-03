/**
 * 검증된 f/k 값들.
 *
 * 이 시뮬레이션은 f와 k가 조금만 벗어나도 화면이 까맣거나 회색 죽이 된다.
 * 그때 코드가 틀린 건지 값이 틀린 건지 구분할 방법이 없어서, 확실히 무늬가 나오는
 * 조합을 목록으로 박아두고 슬라이더는 그 옆을 미세하게 흔드는 용도로만 둔다.
 */

export const PRESETS = {
  coral: { f: 0.055, k: 0.062, label: '산호 (coral)' },
  maze: { f: 0.029, k: 0.057, label: '미로 (maze)' },
  spots: { f: 0.035, k: 0.065, label: '점 (spots)' },
  mitosis: { f: 0.0367, k: 0.0649, label: '세포분열 (mitosis)' },
  waves: { f: 0.014, k: 0.054, label: '물결 (waves)' },
};

export const PRESET_OPTIONS = Object.keys(PRESETS).map((key) => ({
  value: key,
  label: PRESETS[key].label,
}));
