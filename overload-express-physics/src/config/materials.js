export const MATERIALS = {
  wood: { name: '木头', density: 0.0014, friction: 0.72, restitution: 0.12, strength: 48, color: '#D97706', trim: '#FEF3C7' },
  stone: { name: '石头', density: 0.0046, friction: 0.95, restitution: 0.02, strength: 68, color: '#94A3B8', trim: '#F1F5F9' },
  iron: { name: '钢铁', density: 0.0032, friction: 0.42, restitution: 0.05, strength: 135, color: '#64748B', trim: '#E2E8F0' },
  rubber: { name: '橡胶', density: 0.0018, friction: 1.45, restitution: 0.55, strength: 85, color: '#475569', trim: '#A7F3D0' },
};

export const TIRES = {
  wood: { wheelR: 22, grip: 0.65, stiffness: 0.42, damping: 0.18, restitution: 0.08, maxOmega: 0.42 },
  stone: { wheelR: 27, grip: 0.92, stiffness: 0.50, damping: 0.18, restitution: 0.01, maxOmega: 0.24 },
  rubber: { wheelR: 26, grip: 1.18, stiffness: 0.16, damping: 0.18, restitution: 0.28, maxOmega: 0.34 },
  spiked: { wheelR: 23, grip: 1.65, stiffness: 0.36, damping: 0.18, restitution: 0.04, maxOmega: 0.28 },
};

export const PART_GROUPS = [
  { id: 'body', label: '车体', parts: ['wood', 'stone', 'iron', 'rubber'] },
  { id: 'tires', label: '轮胎', parts: ['wheel_wood', 'wheel_stone', 'wheel_rubber', 'wheel_spiked'] },
  { id: 'utility', label: '功能', parts: ['hinge', 'engine', 'rocket', 'balloon'] },
];
