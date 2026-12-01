// Canvas layout uses virtual px. The viewport maps these into CSS px.
export const VW = 1280;
export const VH = 720;
export const ORIGIN_X = 600;
export const GROUND_Y = 532;

export const FONT = '"Fredoka","Nunito","Segoe UI Rounded","Arial Rounded MT Bold",system-ui,sans-serif';
export const MONO = '"DIN Alternate","Arial Rounded MT Bold","Segoe UI","PingFang SC","Microsoft YaHei",sans-serif';

export const INK = '#163F47';
export const PAPER = '#FFF6E3';
export const PETROL = '#163F47';
export const AMBER = '#FFB82E';
export const WHITE = '#FFF6E3';
export const SLATE = '#e7e5d8';
export const RECESS = '#efe5d0';
export const PAPER_EDGE = '#c7b68e';
export const SELECTED = '#ffe9b4';
export const SUCCESS = '#d7eedf';
export const CAUTION = '#ffd9cd';
export const CORAL = '#ef4444';
export const TEAL = '#22c55e';
export const PANEL_HEADER = 68;
export const PANEL_SIZES = { stations: [840, 550], garage: [760, 540], pause: [744, 490], score_guide: [748, 440], endless_vehicle: [760, 482], wreck: [520, 430] };
export const VEHICLE_TRAITS = {
  scooter: ['Quick flips', '空翻灵巧'], moto: ['Strong launch', '起步爆发'],
  trike: ['Steady with tall stacks', '稳载高塔'], car: ['Smashes crates at speed', '高速破箱'],
};

export const VIEWPORT = {
  portrait: { modal: 756, title: 960, driving: 780, boardingMin: 640, vehicleMargin: 145, boardingHeight: 926, footer: 54, boardingAlignment: 0.72 },
};
export const PANEL_FIT = { inset: 24, minimumCssScale: 0.85, maxScale: 1.30 };
export const RESULT_PANEL = { wideThreshold: 1088, wideWidth: 1040, narrowWidth: 704, height: 578 };
