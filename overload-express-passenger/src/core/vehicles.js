// 3 Compact Vehicles: escooter (4 NPCs + You), moto (6 NPCs + You), tuktuk (9 NPCs + You).
// Coordinate system (vehicle local space):
//   +Z = forward (nose of vehicle), -Z = rear (tail of vehicle)
//   +X = right side, -X = left side
//   +Y = up (0 = road ground plane)
// Every pre-seated NPC position is mathematically guaranteed to maintain center-to-center distance >= rA + rB + 0.04m!

export const VEHICLES = {
  escooter: {
    id: 'escooter',
    name: '城市电驴',
    enName: 'City E-Scooter',
    wheelCount: 2,
    npcCount: 4, // 1 uniformed Driver + 3 quirky passengers = 4 NPCs + You
    bodyColor: 0x26b7c9,
    accentColor: 0xffd13b,
    trimColor: 0x243447,
    length: 2.35,
    width: 0.96,
    deckY: 0.34,
    seatY: 0.74,
    roofY: 1.38,
    baseSpeed: 19.5,
    maxSpeed: 28.0,
    suspensionStiffness: 18.0,
    suspensionMaxDrop: 0.16,
    maxRollRad: 0.36,
    maxPitchRad: 0.16,
    headHeightBase: 1.55,
    wheels: [
      { x: 0, y: 0.25, z: 0.86, radius: 0.25, width: 0.14, steerable: true },
      { x: 0, y: 0.25, z: -0.82, radius: 0.25, width: 0.15, steerable: false },
    ],
    // Boarding walk platform around vehicle
    boardingArea: { minX: -2.8, maxX: 2.8, minZ: -3.2, maxZ: 2.6 },
    // Climbable deck boxes in vehicle local space (for jumping onto bike during boarding)
    deckColliders: [
      { minX: -0.62, maxX: 0.62, minZ: -1.18, maxZ: 0.95, topY: 0.72 },
    ],
    // 实体支撑面：所有非骑肩抱团点必须落在实打实的座椅/踏板/后货架上，杜绝空中悬空
    supportSurfaces: [
      { name: 'seat', minX: -0.32, maxX: 0.32, minZ: -0.64, maxZ: 0.54, topY: 0.76 },
      { name: 'rear_rack', minX: -0.32, maxX: 0.32, minZ: -1.18, maxZ: -0.62, topY: 0.76 },
      { name: 'side_planks', minX: -0.66, maxX: 0.66, minZ: -0.78, maxZ: 0.45, topY: 0.64 },
      { name: 'front_apron', minX: -0.32, maxX: 0.32, minZ: 0.52, maxZ: 0.98, topY: 0.64 },
    ],
    // 4 NPCs: center-to-center strictly >= rA + rB + 0.04
    // Driver at (0, 0.74, 0.34), Gymbro behind at (0, 0.76, -0.22) dz=0.56 >= 0.49
    // Curry left-rear footpeg (-0.54, 0.62, -0.22) dx=0.54 >= 0.49
    // Disco right-rear footpeg (0.54, 0.62, -0.22) dx=0.54 >= 0.49
    npcs: [
      { id: 'npc_driver', type: 'driver', localPos: { x: 0.0, y: 0.74, z: 0.34 }, facing: 0, seatRole: 'driver' },
      { id: 'npc_1', type: 'gymbro', localPos: { x: 0.0, y: 0.76, z: -0.22 }, facing: 0, seatRole: 'pillion' },
      { id: 'npc_2', type: 'curry', localPos: { x: -0.54, y: 0.62, z: -0.22 }, facing: 0.18, seatRole: 'side_left' },
      { id: 'npc_3', type: 'disco', localPos: { x: 0.54, y: 0.62, z: -0.22 }, facing: -0.18, seatRole: 'side_right' },
    ],
    chassisSpots: [
      { id: 'chassis_rear_rack', label: '车尾货架', style: 'chassis_cling', localPos: { x: 0.0, y: 0.80, z: -0.86 }, gripDir: { x: 0, y: 0, z: 1 }, isBumper: true, elevated: false },
      { id: 'chassis_front_apron', label: '前踏板栏杆', style: 'chassis_cling', localPos: { x: 0.0, y: 0.64, z: 0.88 }, gripDir: { x: 0, y: 0, z: -1 }, isBumper: false, elevated: false },
    ],
  },

  moto: {
    id: 'moto',
    name: '印度超载摩托',
    enName: 'Overload Moto',
    wheelCount: 2,
    npcCount: 6, // 1 uniformed Driver + 5 quirky passengers = 6 NPCs + You
    bodyColor: 0xd93025,
    accentColor: 0xffc824,
    trimColor: 0x22252d,
    length: 2.85,
    width: 1.24,
    deckY: 0.40,
    seatY: 0.82,
    roofY: 1.56,
    baseSpeed: 23.0,
    maxSpeed: 33.5,
    suspensionStiffness: 20.0,
    suspensionMaxDrop: 0.18,
    maxRollRad: 0.40,
    maxPitchRad: 0.18,
    headHeightBase: 1.65,
    wheels: [
      { x: 0, y: 0.32, z: 1.06, radius: 0.32, width: 0.14, steerable: true },
      { x: 0, y: 0.32, z: -1.04, radius: 0.32, width: 0.16, steerable: false },
    ],
    boardingArea: { minX: -3.2, maxX: 3.2, minZ: -3.6, maxZ: 2.8 },
    deckColliders: [
      { minX: -0.72, maxX: 0.72, minZ: -1.42, maxZ: 1.10, topY: 0.80 },
    ],
    supportSurfaces: [
      { name: 'saddle', minX: -0.32, maxX: 0.32, minZ: -1.04, maxZ: 0.66, topY: 0.84 },
      { name: 'rear_rack', minX: -0.36, maxX: 0.36, minZ: -1.48, maxZ: -1.02, topY: 0.82 },
      { name: 'side_planks', minX: -0.72, maxX: 0.72, minZ: -1.02, maxZ: 0.42, topY: 0.68 },
    ],
    // 6 NPCs strictly spaced >= rA + rB + 0.04:
    // Row 0: Driver (0, 0.82, 0.42)
    // Row 1: Gymbro (0, 0.84, -0.14) dz=0.56; Curry (-0.56, 0.68, -0.06); Disco (0.56, 0.68, -0.06)
    // Row 2: Tycoon (0, 0.86, -0.72) dz=0.58; Normal (-0.54, 0.68, -0.70) dx=0.54 >= 0.48
    npcs: [
      { id: 'npc_driver', type: 'driver', localPos: { x: 0.0, y: 0.82, z: 0.42 }, facing: 0, seatRole: 'driver' },
      { id: 'npc_1', type: 'gymbro', localPos: { x: 0.0, y: 0.84, z: -0.14 }, facing: 0, seatRole: 'pillion_1' },
      { id: 'npc_2', type: 'curry', localPos: { x: -0.56, y: 0.68, z: -0.06 }, facing: 0.2, seatRole: 'side_left_1' },
      { id: 'npc_3', type: 'disco', localPos: { x: 0.56, y: 0.68, z: -0.06 }, facing: -0.2, seatRole: 'side_right_1' },
      { id: 'npc_4', type: 'tycoon', localPos: { x: 0.0, y: 0.86, z: -0.72 }, facing: 0, seatRole: 'pillion_2' },
      { id: 'npc_5', type: 'normal', localPos: { x: -0.54, y: 0.68, z: -0.70 }, facing: 0.22, seatRole: 'side_left_2' },
    ],
    chassisSpots: [
      { id: 'chassis_rear_guard', label: '车尾防撞架', style: 'chassis_cling', localPos: { x: 0.0, y: 0.84, z: -1.32 }, gripDir: { x: 0, y: 0, z: 1 }, isBumper: true, elevated: false },
      { id: 'chassis_right_rail', label: '右侧踏板栏', style: 'chassis_cling', localPos: { x: 0.58, y: 0.68, z: -0.70 }, gripDir: { x: -1, y: 0, z: 0 }, isBumper: false, elevated: false },
    ],
  },

  tuktuk: {
    id: 'tuktuk',
    name: '突突三轮车',
    enName: 'Overload Tuk-Tuk',
    wheelCount: 3,
    npcCount: 9, // 1 uniformed Driver + 8 quirky passengers = 9 NPCs + You
    bodyColor: 0x1e8f4e,
    accentColor: 0xffcc1a,
    trimColor: 0x1d252b,
    length: 3.15,
    width: 1.62,
    deckY: 0.44,
    seatY: 0.82,
    roofY: 1.88,
    baseSpeed: 25.0,
    maxSpeed: 36.5,
    suspensionStiffness: 24.0,
    suspensionMaxDrop: 0.16,
    maxRollRad: 0.34,
    maxPitchRad: 0.14,
    headHeightBase: 1.78,
    wheels: [
      { x: 0, y: 0.28, z: 1.24, radius: 0.28, width: 0.16, steerable: true },
      { x: -0.74, y: 0.28, z: -1.04, radius: 0.28, width: 0.18, steerable: false },
      { x: 0.74, y: 0.28, z: -1.04, radius: 0.28, width: 0.18, steerable: false },
    ],
    boardingArea: { minX: -3.6, maxX: 3.6, minZ: -4.0, maxZ: 3.0 },
    deckColliders: [
      { minX: -0.92, maxX: 0.92, minZ: -1.55, maxZ: 1.25, topY: 0.82 },
      { minX: -0.72, maxX: 0.72, minZ: -1.25, maxZ: 0.72, topY: 1.88 }, // roof
    ],
    supportSurfaces: [
      { name: 'roof', minX: -0.70, maxX: 0.70, minZ: -1.18, maxZ: 0.68, topY: 1.88 },
      { name: 'benches', minX: -0.72, maxX: 0.72, minZ: -0.98, maxZ: 0.86, topY: 0.82 },
      { name: 'side_boards', minX: -0.98, maxX: 0.98, minZ: -1.05, maxZ: 0.68, topY: 0.76 },
      { name: 'rear_bumper', minX: -0.74, maxX: 0.74, minZ: -1.50, maxZ: -0.96, topY: 0.76 },
    ],
    // 9 NPCs:
    // Front row: Driver (0, 0.82, 0.62)
    // Mid bench (3): (-0.54, 0.82, -0.02), (0, 0.82, -0.02), (0.54, 0.82, -0.02)
    // Rear bench (3): (-0.54, 0.82, -0.64), (0, 0.82, -0.64), (0.54, 0.82, -0.64)
    // Roof rack (2): (-0.34, 1.88, -0.28), (0.34, 1.88, -0.28)
    npcs: [
      { id: 'npc_driver', type: 'driver', localPos: { x: 0.0, y: 0.82, z: 0.62 }, facing: 0, seatRole: 'driver' },
      { id: 'npc_1', type: 'gymbro', localPos: { x: -0.54, y: 0.82, z: -0.02 }, facing: 0.06, seatRole: 'mid_left' },
      { id: 'npc_2', type: 'curry', localPos: { x: 0.0, y: 0.82, z: -0.02 }, facing: 0, seatRole: 'mid_center' },
      { id: 'npc_3', type: 'disco', localPos: { x: 0.54, y: 0.82, z: -0.02 }, facing: -0.06, seatRole: 'mid_right' },
      { id: 'npc_4', type: 'normal', localPos: { x: -0.54, y: 0.82, z: -0.64 }, facing: 0.08, seatRole: 'rear_left' },
      { id: 'npc_5', type: 'tycoon', localPos: { x: 0.0, y: 0.82, z: -0.64 }, facing: 0, seatRole: 'rear_center' },
      { id: 'npc_6', type: 'normal', localPos: { x: 0.54, y: 0.82, z: -0.64 }, facing: -0.08, seatRole: 'rear_right' },
      { id: 'npc_7', type: 'curry', localPos: { x: -0.34, y: 1.88, z: -0.28 }, facing: 0.05, seatRole: 'roof_left' },
      { id: 'npc_8', type: 'disco', localPos: { x: 0.34, y: 1.88, z: -0.28 }, facing: -0.05, seatRole: 'roof_right' },
    ],
    chassisSpots: [
      { id: 'chassis_rear_bumper', label: '车尾保险杠', style: 'chassis_cling', localPos: { x: 0.0, y: 0.78, z: -1.32 }, gripDir: { x: 0, y: 0, z: 1 }, isBumper: true, elevated: false },
      { id: 'chassis_roof_front', label: '车顶前架', style: 'chassis_cling', localPos: { x: 0.0, y: 1.88, z: 0.30 }, gripDir: { x: 0, y: 0, z: -1 }, isBumper: false, elevated: true },
      { id: 'chassis_roof_rear', label: '车顶后栏', style: 'chassis_cling', localPos: { x: 0.0, y: 1.88, z: -0.88 }, gripDir: { x: 0, y: 0, z: 1 }, isBumper: false, elevated: true },
    ],
  },
};

export const VEHICLE_ORDER = ['escooter', 'moto', 'tuktuk'];

export function getVehicleDef(id) {
  return VEHICLES[id] || VEHICLES.escooter;
}
