export class InputController {
  constructor({ target, canvas, config, onCommand = () => {}, onGesture = () => {}, onMove = () => {}, onPointer = () => {}, onRelease = () => {}, onKey = () => false }) {
    this.target = target; this.canvas = canvas; this.config = config;
    this.onCommand = onCommand; this.keys = new Set(); this.attached = false;
    this.handlers = {
      keydown: event => {
        onGesture();
        if (onKey(event)) { event.preventDefault(); return; }
        if (config.preventDefault.includes(event.code)) event.preventDefault();
        this.keys.add(event.code);
        const command = config.commands[event.code];
        if (command) onCommand({ id: command });
        if (event.code.startsWith(config.digitPrefix)) {
          onCommand({ id: 'selectPart', index: parseInt(event.code.slice(config.digitPrefix.length), 10) - 1 });
        }
      },
      keyup: event => this.keys.delete(event.code),
      contextmenu: event => event.preventDefault(),
      pointermove: onMove,
      pointerdown: event => { onGesture(); onPointer(event); },
      pointerup: onRelease,
      pointercancel: onRelease,
      lostpointercapture: onRelease,
      blur: () => { this.keys.clear(); onRelease(); },
      wheel: event => onCommand({ id: 'rotateWheel', direction: event.deltaY > 0 ? 1 : -1 }),
    };
  }
  start() {
    if (this.attached) return;
    for (const type of ['keydown', 'keyup', 'contextmenu', 'blur']) this.target.addEventListener(type, this.handlers[type]);
    for (const type of ['pointermove', 'pointerdown', 'pointerup', 'pointercancel', 'lostpointercapture', 'wheel']) this.canvas.addEventListener(type, this.handlers[type]);
    this.attached = true;
  }
  readControls() {
    const pressed = codes => codes.some(code => this.keys.has(code));
    let drive = 0;
    if (pressed(this.config.brake)) drive = -1;
    else if (pressed(this.config.drive)) drive = 1;
    return { drive, charge: pressed(this.config.charge), rocket: pressed(this.config.rocket) };
  }
  dispose() {
    for (const type of ['keydown', 'keyup', 'contextmenu', 'blur']) this.target.removeEventListener(type, this.handlers[type]);
    for (const type of ['pointermove', 'pointerdown', 'pointerup', 'pointercancel', 'lostpointercapture', 'wheel']) this.canvas.removeEventListener(type, this.handlers[type]);
    this.keys.clear(); this.attached = false;
  }
}
