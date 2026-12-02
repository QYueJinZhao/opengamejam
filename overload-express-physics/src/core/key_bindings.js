export function keyLabel(code) {
  if (!code) return '';
  if (code === 'Space') return '空格';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Shift')) return 'Shift';
  return code;
}
export function commandKey(controls, command) {
  return Object.entries(controls.commands).find(([, value]) => value === command)?.[0] || '';
}
