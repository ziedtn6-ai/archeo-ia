// Podomètre : chaque pas ressenti par l'accéléromètre fait avancer le visiteur.
// Safari sur iPhone ne donne pas la position du téléphone dans la pièce, seulement ses accélérations.
export class StepTracker {
  constructor(onStep) { this.onStep = onStep; this.reset(); }
  reset() { this.g = null; this.lp = 0; this.max = 0; this.min = 0; this.up = false; this.last = -9; this.run = 0; this.pend = 0; this.t = null; }
  // a : accélération avec pesanteur (m/s²), t : secondes
  push(ax, ay, az, t) {
    if (this.t === null || t - this.t > 0.5 || t < this.t) { this.g = [ax, ay, az]; this.lp = 0; this.up = false; this.max = this.min = 0; this.t = t; return; }
    const dt = Math.max(0.001, t - this.t); this.t = t; const k = 1 - Math.exp(-dt / 0.6), g = this.g;
    g[0] += (ax - g[0]) * k; g[1] += (ay - g[1]) * k; g[2] += (az - g[2]) * k;
    const l = Math.hypot(...g) || 1, v = (ax * g[0] + ay * g[1] + az * g[2]) / l - l;      // composante verticale
    this.lp += (v - this.lp) * (1 - Math.exp(-dt / 0.045)); const y = this.lp;
    if (this.run && t - this.last > 1.3) { this.run = 0; this.pend = 0; }
    this.max = Math.max(this.max, y); this.min = Math.min(this.min, y);
    if (!this.up && y > 0.32) { this.up = true; this.max = y; }
    else if (this.up && y < -0.22) {
      this.up = false; const gap = t - this.last, amp = this.max - this.min; this.min = y; this.max = 0;
      if (gap < 0.27) return;
      if (amp < 0.62 || amp > 16) return;
      this.last = t; const stride = Math.min(0.95, Math.max(0.45, 0.47 * Math.pow(amp, 0.25)));
      // deux pas de suite confirment la marche : un simple geste ne déplace pas
      if (++this.run === 1) { this.pend = stride; return; }
      this.onStep(stride + this.pend); this.pend = 0;
    }
  }
}
