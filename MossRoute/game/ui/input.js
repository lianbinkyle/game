// MossRoute — 输入系统：键盘 + 触屏虚拟摇杆
// 输出统一为 { throttle, brake, steer, handbrake }

export class InputSystem {
  constructor() {
    this.keys = new Set();
    this.throttle = 0;
    this.brake = 0;
    this.steer = 0;
    this.handbrake = false;
    this.touchEnabled = false;
    this.touchSteer = 0;
    this.touchThrottle = 0;
    this.touchBrake = 0;
    this.pointerId = null;
    this.joystickCenter = { x: 0, y: 0 };
    this.joystickRadius = 60;
    this._listeners = [];
    this.onAction = () => {};
    this._bindKeyboard();
  }

  _bindKeyboard() {
    const down = (e) => {
      if (e.repeat) return;
      const code = e.code;
      this.keys.add(code);
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) e.preventDefault();
      if (code === 'KeyR') this.onAction('reset');
      if (code === 'KeyC') this.onAction('camera');
      if (code === 'KeyQ') this.onAction('qualityDown');
      if (code === 'KeyE') this.onAction('qualityUp');
      if (code === 'KeyP') this.onAction('pause');
    };
    const up = (e) => this.keys.delete(e.code);
    const blur = () => this.keys.clear();
    window.addEventListener('keydown', down, { passive: false });
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    this._listeners.push(() => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    });
  }

  /** 绑定触屏控件（DOM 结构见 web/index.html） */
  attachTouch(root) {
    this.touchEnabled = true;
    root.classList.add('active');
    const pad = root.querySelector('#touch-stick');
    const throttleBtn = root.querySelector('#touch-throttle');
    const brakeBtn = root.querySelector('#touch-brake');

    if (pad) {
      const knob = pad.querySelector('.knob');
      const radius = () => Math.min(pad.clientWidth, pad.clientHeight) * 0.42;
      const onStart = (e) => {
        const t = e.touches ? e.touches[0] : e;
        const rect = pad.getBoundingClientRect();
        this.joystickCenter = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
        this.pointerId = t.identifier ?? 'mouse';
        this._updateStick(t, knob, radius());
        e.preventDefault();
      };
      const onMove = (e) => {
        if (this.pointerId === null) return;
        const t = e.touches ? Array.from(e.touches).find((x) => (x.identifier ?? 'mouse') === this.pointerId) : e;
        if (!t) return;
        this._updateStick(t, knob, radius());
        e.preventDefault();
      };
      const onEnd = () => {
        this.pointerId = null;
        this.touchSteer = 0;
        if (knob) knob.style.transform = 'translate(-50%, -50%)';
      };
      pad.addEventListener('touchstart', onStart, { passive: false });
      pad.addEventListener('touchmove', onMove, { passive: false });
      pad.addEventListener('touchend', onEnd);
      pad.addEventListener('touchcancel', onEnd);
      pad.addEventListener('mousedown', onStart);
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onEnd);
    }

    const holdButton = (el, setter) => {
      if (!el) return;
      const press = (e) => { setter(1); e.preventDefault(); el.classList.add('pressed'); };
      const release = () => { setter(0); el.classList.remove('pressed'); };
      el.addEventListener('touchstart', press, { passive: false });
      el.addEventListener('touchend', release);
      el.addEventListener('touchcancel', release);
      el.addEventListener('mousedown', press);
      window.addEventListener('mouseup', release);
    };
    holdButton(throttleBtn, (v) => { this.touchThrottle = v; });
    holdButton(brakeBtn, (v) => { this.touchBrake = v; });
  }

  _updateStick(t, knob, radius) {
    const dx = t.clientX - this.joystickCenter.x;
    const dy = t.clientY - this.joystickCenter.y;
    const len = Math.hypot(dx, dy) || 1;
    const clamped = Math.min(len, radius);
    const nx = (dx / len) * clamped;
    const ny = (dy / len) * clamped;
    if (knob) knob.style.transform = `translate(calc(-50% + ${nx}px), calc(-50% + ${ny}px))`;
    // 水平拖动 = 转向，纵向 = 油门/刹车
    this.touchSteer = Math.max(-1, Math.min(1, nx / radius));
    const vertical = -ny / radius;
    if (vertical > 0.25) this.touchThrottle = Math.min(1, vertical);
    else if (vertical < -0.25) this.touchBrake = Math.min(1, -vertical);
  }

  setTouchEnabled(on) {
    this.touchEnabled = on;
    const root = document.getElementById('touch-controls');
    if (root) root.classList.toggle('active', on);
    if (!on) {
      this.touchSteer = 0; this.touchThrottle = 0; this.touchBrake = 0;
    }
  }

  /** 每帧读取并归一化 */
  sample() {
    const k = this.keys;
    let throttle = 0, brake = 0, steer = 0;
    if (k.has('KeyW') || k.has('ArrowUp')) throttle += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) brake += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) steer -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) steer += 1;

    if (this.touchEnabled) {
      throttle = Math.max(throttle, this.touchThrottle);
      brake = Math.max(brake, this.touchBrake);
      steer = Math.abs(this.touchSteer) > Math.abs(steer) ? this.touchSteer : steer;
    }
    this.throttle = throttle;
    this.brake = brake;
    this.steer = steer;
    return {
      throttle: Math.max(-1, Math.min(1, throttle)),
      brake: Math.max(0, Math.min(1, brake)),
      steer: Math.max(-1, Math.min(1, steer)),
      handbrake: k.has('Space'),
    };
  }

  dispose() {
    for (const off of this._listeners) off();
    this._listeners.length = 0;
  }
}
