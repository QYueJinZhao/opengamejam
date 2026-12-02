export class CargoInventory {
  constructor(queue) { this.initialQueue = [...queue]; this.reset(); }
  reset() { this.queue = [...this.initialQueue]; this.queueIndex = 0; this.holdBlock = null; }
  current() { return this.queue[this.queueIndex] || null; }
  next(count = 2) { return this.queue.slice(this.queueIndex + 1, this.queueIndex + 1 + count); }
  consume() { if (!this.current()) return false; this.queueIndex++; return true; }
  hold() {
    if (this.queueIndex < this.queue.length) {
      if (!this.holdBlock) {
        this.holdBlock = this.queue[this.queueIndex];
        this.queueIndex++;
      } else {
        const current = this.queue[this.queueIndex];
        this.queue[this.queueIndex] = this.holdBlock;
        this.holdBlock = current;
      }
      return true;
    }
    if (!this.holdBlock) return false;
    this.queue.push(this.holdBlock);
    this.holdBlock = null;
    return true;
  }
  snapshot() { return { queue: [...this.queue], queueIndex: this.queueIndex, holdBlock: this.holdBlock }; }
  restore(snapshot) {
    this.queue = [...snapshot.queue];
    this.queueIndex = snapshot.queueIndex;
    this.holdBlock = snapshot.holdBlock;
  }
}
