const MAP = {
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  KeyW: 'out', KeyS: 'in',
  Space: 'lower', ArrowDown: 'lower',
  ShiftLeft: 'raise', ShiftRight: 'raise', ArrowUp: 'raise',
  KeyF: 'bell', KeyE: 'sell',
  Digit1: 'o1', Digit2: 'o2', Digit3: 'o3',
  KeyB: 'codex', KeyP: 'pause', Escape: 'pause', KeyM: 'mute', KeyC: 'camreset', Enter: 'ok',
};

export class Input {
  constructor() {
    this.keys = new Set();
    this.pressedSet = new Set();
    this.anyKey = false;
    window.addEventListener('keydown', (e) => {
      const a = MAP[e.code];
      if (!a || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      e.preventDefault();
      if (!e.repeat) {
        this.keys.add(a);
        this.pressedSet.add(a);
        this.anyKey = true;
      }
    });
    window.addEventListener('keyup', (e) => {
      const a = MAP[e.code];
      if (a) this.keys.delete(a);
    });
    window.addEventListener('blur', () => this.keys.clear());
    // 触屏按钮：任何带 data-act 的元素都能当按键
    document.addEventListener('pointerdown', (e) => {
      const b = e.target.closest && e.target.closest('[data-act]');
      if (!b) return;
      e.preventDefault();
      this.keys.add(b.dataset.act);
      this.pressedSet.add(b.dataset.act);
      b.classList.add('on');
    });
    const up = (e) => {
      const b = e.target.closest && e.target.closest('[data-act]');
      if (!b) return;
      this.keys.delete(b.dataset.act);
      b.classList.remove('on');
    };
    document.addEventListener('pointerup', up);
    document.addEventListener('pointercancel', up);
    document.addEventListener('pointerleave', up, true);
  }

  down(a) {
    return this.keys.has(a);
  }

  pressed(a) {
    return this.pressedSet.has(a);
  }

  get x() {
    return (this.keys.has('right') ? 1 : 0) - (this.keys.has('left') ? 1 : 0);
  }

  get y() {
    return (this.keys.has('out') ? 1 : 0) - (this.keys.has('in') ? 1 : 0);
  }

  endFrame() {
    this.pressedSet.clear();
    this.anyKey = false;
  }
}
