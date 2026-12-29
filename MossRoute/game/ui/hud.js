// MossRoute — HUD：速度、货物、任务、计时、性能

export class HUD {
  constructor(root = document) {
    this.el = {
      speed: root.getElementById('hud-speed'),
      cargo: root.getElementById('hud-cargo'),
      target: root.getElementById('hud-target'),
      dist: root.getElementById('hud-dist'),
      timer: root.getElementById('hud-timer'),
      delivered: root.getElementById('hud-delivered'),
      quality: root.getElementById('hud-quality'),
      fps: root.getElementById('hud-fps'),
      surface: root.getElementById('hud-surface'),
      toast: root.getElementById('hud-toast'),
      hint: root.getElementById('hud-hint'),
    };
    this._toastTimer = 0;
    this._lastHint = '';
  }

  update(state) {
    const e = this.el;
    if (e.speed) e.speed.textContent = Math.round(state.speedKmh);
    if (e.cargo) e.cargo.textContent = state.cargo > 0 ? `${state.cargo} 件` : '空载';
    if (e.target) e.target.textContent = state.targetName;
    if (e.dist) e.dist.textContent = `${Math.round(state.distance)} m`;
    if (e.timer) e.timer.textContent = formatTime(state.time);
    if (e.delivered) e.delivered.textContent = state.delivered;
    if (e.quality) e.quality.textContent = state.quality;
    if (e.fps) e.fps.textContent = state.fps ? Math.round(state.fps) : '--';
    if (e.surface) e.surface.textContent = state.surface;
    if (e.hint && e.hint.textContent !== state.hint) e.hint.textContent = state.hint;
  }

  toast(message, seconds = 2.6) {
    if (!this.el.toast) return;
    this.el.toast.textContent = message;
    this.el.toast.classList.add('show');
    this._toastTimer = seconds;
  }

  tick(dt) {
    if (this._toastTimer > 0) {
      this._toastTimer -= dt;
      if (this._toastTimer <= 0 && this.el.toast) this.el.toast.classList.remove('show');
    }
  }
}

export function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
