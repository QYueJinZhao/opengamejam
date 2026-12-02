export const CONTROLS_CONFIG = {
  drive: ['KeyD', 'ArrowRight'], brake: ['KeyA', 'ArrowLeft'],
  charge: ['Space', 'KeyS', 'ArrowDown'], rocket: ['ShiftLeft', 'ShiftRight'],
  commands: { KeyR: 'rotateOrRetry', KeyQ: 'rotateCounter', KeyE: 'rotateClockwise', KeyC: 'hold', Space: 'departOrRetry' },
  preventDefault: ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'],
  digitPrefix: 'Digit', rotationStep: Math.PI / 2, removeButton: 2,
};
