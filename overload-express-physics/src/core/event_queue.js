export class EventQueue {
  constructor() { this.items = []; }
  emit(event) { this.items.push(event); }
  clear() { this.items.length = 0; }
  drain() { const events = this.items.slice(); this.clear(); return events; }
}
