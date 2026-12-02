export const TUNING_CONFIG = {
  order: ['gripScale', 'stiffness', 'damping', 'restitution', 'enginePower', 'rocketThrust'],
  parameters: {
    gripScale: { label: '轮胎抓地', min: 0.30, max: 2.00, default: 1.00, step: 0.01, unit: '×', digits: 2, material: false },
    stiffness: { label: '弹簧刚度', min: 0.08, max: 0.60, default: 0.26, step: 0.01, unit: '', digits: 2, material: true },
    damping: { label: '悬架阻尼', min: 0.02, max: 0.45, default: 0.18, step: 0.01, unit: '', digits: 2, material: true },
    restitution: { label: '车体 / 轮弹性', min: 0.00, max: 0.75, default: 0.08, step: 0.01, unit: '', digits: 2, material: true },
    enginePower: { label: '引擎推力', min: 0.50, max: 2.50, default: 1.00, step: 0.01, unit: '×', digits: 2, material: false },
    rocketThrust: { label: '火箭推力', min: 0.50, max: 2.50, default: 1.00, step: 0.01, unit: '×', digits: 2, material: false },
  },
};
