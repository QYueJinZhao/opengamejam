export class FeedbackPresenter {
  constructor(renderer, sound, config) { this.renderer = renderer; this.sound = sound; this.config = config.view.feedback; }
  pop(id, x, y, text = null) {
    const style = this.config[id];
    this.renderer.addPop(x, y + style.offsetY, text ?? style.text, style.color, style.size);
  }
  present(event, world) {
    const style = this.config[event.type];
    switch (event.type) {
      case 'crateSmash': this.sound.crateSmash(); this.pop(event.type, event.x, event.y); break;
      case 'flip360': this.sound.chime(); this.pop(event.type, event.x, event.y); break;
      case 'bridgeBonk': this.sound.impact(style.strength, 'frame'); this.pop(event.type, event.x, event.y); break;
      case 'weldSnap':
      case 'tetherSnap':
        this.sound.weldSnap();
        this.renderer.addSparks(event.x, event.y, style.sparkColor, style.sparks);
        this.pop(event.type, event.x, event.y);
        break;
      case 'springPop': this.sound.place(); break;
      case 'noEngine': this.pop(event.type, event.x, event.y); break;
      case 'flyingFinish':
        this.sound.chime(); this.pop(event.type, world.track.finishX, world.groundY(world.track.finishX));
        break;
      case 'impact': this.sound.impact(event.strength, event.kind); break;
      case 'arrived': this.sound.chime(); break;
    }
  }
}
