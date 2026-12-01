// Dimensions are shared by wheel contacts, passenger anchors, and canvas drawing.
export const VEHICLES = Object.freeze([
  { id: 'scooter', station: 1, name: ['Scooter', '滑板车'], halfW: 39, roofY: -38, floorY: -19,
    noseW: 15, noseY: -31, tailW: 12, tailY: -32, wheelX: 48, lookAhead: 22, rollAngle: 46, rescueTime: 0.42,
    suspension: { spring: 38, damper: 8.5, travel: 14, inertia: 2600, ollieVy: -355, olliePitch: 1.38, rebound: 1 } },
  { id: 'moto', station: 4, name: ['Moto', '超载摩托'], halfW: 49, roofY: -65, floorY: -23,
    noseW: 23, noseY: -42, tailW: 14, tailY: -42, wheelX: 62, lookAhead: 42, rollAngle: 38, rescueTime: 0.32,
    suspension: { spring: 26, damper: 5.2, travel: 28, inertia: 3800, ollieVy: -330, olliePitch: 1.24, rebound: 0.72 } },
  { id: 'trike', station: 7, name: ['Trike', '复古三轮车'], halfW: 72, roofY: -78, floorY: -24,
    noseW: 26, noseY: -47, tailW: 20, tailY: -45, wheelX: 88, lookAhead: 30, rollAngle: 44, rescueTime: 0.38,
    suspension: { spring: 24, damper: 6.5, travel: 24, inertia: 5400, ollieVy: -305, olliePitch: 1.02, rebound: 1 } },
  { id: 'car', station: 13, name: ['Car', '四轮越野'], halfW: 92, roofY: -90, floorY: -25,
    noseW: 34, noseY: -55, tailW: 27, tailY: -48, wheelX: 114, lookAhead: 52, rollAngle: 48, rescueTime: 0.35,
    suspension: { spring: 32, damper: 7.2, travel: 32, inertia: 7200, ollieVy: -295, olliePitch: 0.88, rebound: 1 } },
].map(vehicle => Object.freeze({ ...vehicle, suspension: Object.freeze(vehicle.suspension) })));

export function vehicleById(id) {
  return VEHICLES.find(vehicle => vehicle.id === id);
}

export function stationVehicle(station) {
  return VEHICLES.findLast(vehicle => station >= vehicle.station) || VEHICLES[0];
}
