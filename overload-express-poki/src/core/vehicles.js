import { TRAIN } from '../config/physics.js';
import { VEHICLES } from '../config/vehicles.js';

export { VEHICLES } from '../config/vehicles.js';

export function vehicleById(id) {
  return VEHICLES.find(vehicle => vehicle.id === id);
}

export function stationVehicle(station) {
  return VEHICLES.findLast(vehicle => station >= vehicle.station) || VEHICLES[0];
}

export function buildTrainAnchors(vehicle = TRAIN) {
  const anchors = [];
  const span = vehicle.id ? vehicle.halfW - 8 : Math.max(120, vehicle.halfW - 17);
  const step = vehicle.id ? 23 : 36;
  for (let x = -span; x <= span; x += step) {
    anchors.push({ id: `roof_${Math.round(x)}`, x: Math.round(x), y: vehicle.roofY - 3, kind: 'roof' });
  }
  anchors.push({ id: 'roof_front', x: span, y: vehicle.roofY - 3, kind: 'roof' });
  return anchors;
}

export const TRAIN_ANCHORS = buildTrainAnchors();
