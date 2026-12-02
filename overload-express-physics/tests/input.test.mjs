import test from 'node:test';
import assert from 'node:assert/strict';
import { InputController } from '../src/app/input_controller.js';
import { createGameConfig } from '../src/config.js';

class KeyEvent extends Event {
  constructor(type, code) { super(type, { cancelable: true }); this.code = code; }
}

test('configured keys drive controls and commands with brake priority', () => {
  const target = new EventTarget(), canvas = new EventTarget(), commands = [];
  const config = createGameConfig({ controls: { drive: ['KeyL'], brake: ['KeyJ'], commands: { KeyF: 'hold' } } });
  const input = new InputController({ target, canvas, config: config.controls, onCommand: command => commands.push(command) });
  input.start();
  target.dispatchEvent(new KeyEvent('keydown', 'KeyD'));
  assert.equal(input.readControls().drive, 0);
  target.dispatchEvent(new KeyEvent('keydown', 'KeyL'));
  assert.equal(input.readControls().drive, 1);
  target.dispatchEvent(new KeyEvent('keydown', 'KeyJ'));
  assert.equal(input.readControls().drive, -1);
  target.dispatchEvent(new KeyEvent('keydown', 'KeyF'));
  assert.equal(commands.at(-1).id, 'hold');
  target.dispatchEvent(new KeyEvent('keyup', 'KeyJ'));
  assert.equal(input.readControls().drive, 1);
  input.dispose();
});

test('input start is idempotent and dispose detaches listeners and held keys', () => {
  const target = new EventTarget(), canvas = new EventTarget(), commands = [];
  const config = createGameConfig().controls;
  const input = new InputController({ target, canvas, config, onCommand: command => commands.push(command) });
  input.start(); input.start();
  target.dispatchEvent(new KeyEvent('keydown', 'KeyC'));
  assert.equal(commands.length, 1);
  target.dispatchEvent(new KeyEvent('keydown', 'KeyD'));
  input.dispose();
  assert.equal(input.readControls().drive, 0);
  target.dispatchEvent(new KeyEvent('keydown', 'KeyC'));
  assert.equal(commands.length, 1);
  input.start();
  target.dispatchEvent(new KeyEvent('keydown', 'KeyC'));
  assert.equal(commands.length, 2);
  input.dispose();
});
