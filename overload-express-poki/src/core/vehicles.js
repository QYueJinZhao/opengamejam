// Dimensions are shared by wheel contacts, passenger anchors, and canvas drawing.
export const VEHICLES = Object.freeze([
  { id: 'scooter', station: 1, name: ['Scooter', '滑板车'], halfW: 39, roofY: -38, floorY: -19,
    noseW: 15, noseY: -31, tailW: 12, tailY: -32, wheelX: 37 },
  { id: 'moto', station: 4, name: ['Moto', '超载摩托'], halfW: 49, roofY: -65, floorY: -23,
    noseW: 23, noseY: -42, tailW: 14, tailY: -42, wheelX: 48 },
  { id: 'trike', station: 7, name: ['Trike', '复古三轮车'], halfW: 72, roofY: -78, floorY: -24,
    noseW: 26, noseY: -47, tailW: 20, tailY: -45, wheelX: 71, seatGap: 80 },
  { id: 'car', station: 13, name: ['Car', '四轮越野'], halfW: 92, roofY: -90, floorY: -25,
    noseW: 34, noseY: -55, tailW: 27, tailY: -48, wheelX: 92, seatGap: 92 },
].map(Object.freeze));

export function vehicleById(id) {
  return VEHICLES.find(vehicle => vehicle.id === id);
}

export function stationVehicle(station) {
  return VEHICLES.findLast(vehicle => station >= vehicle.station) || VEHICLES[0];
}

export function vehicleSeatGap(vehicle, level) {
  if (!vehicle.id) return level?.roofGap;
  if (!vehicle.seatGap || (vehicle.id !== 'trike' && !level?.roofGap && !level?.isEndless)) return null;
  const half = vehicle.seatGap / 2;
  return { minX: -half, maxX: half };
}
