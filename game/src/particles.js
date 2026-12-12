// particles.js — drifting sparks: exit-portal motes, gem bursts, win confetti.
// Pure decoration; positions are in canvas pixels.

export class Particles {
  constructor() {
    this.list = [];
  }

  /** A radial burst of sparks at (x, y). */
  burst(x, y, { count = 18, color = '#ffc460', speed = 130, life = 0.8, size = 3 } = {}) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const v = speed * (0.3 + Math.random() * 0.9);
      this.list.push({
        x, y,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v - 40,
        age: 0,
        life: life * (0.6 + Math.random() * 0.8),
        size: size * (0.5 + Math.random()),
        color,
        gravity: 160,
      });
    }
  }

  /** One slow mote rising from the exit portal. */
  mote(x, y, spread) {
    this.list.push({
      x: x + (Math.random() - 0.5) * spread,
      y: y + (Math.random() - 0.5) * spread * 0.6,
      vx: (Math.random() - 0.5) * 14,
      vy: -22 - Math.random() * 30,
      age: 0,
      life: 1.4 + Math.random(),
      size: 1.4 + Math.random() * 2.2,
      color: Math.random() < 0.75 ? '#57e6c9' : '#b8fff0',
      gravity: -18, // motes float upward
    });
  }

  /** Lantern embers trailing the player. */
  ember(x, y) {
    this.list.push({
      x: x + (Math.random() - 0.5) * 8,
      y: y + (Math.random() - 0.5) * 8,
      vx: (Math.random() - 0.5) * 20,
      vy: -16 - Math.random() * 22,
      age: 0,
      life: 0.7 + Math.random() * 0.6,
      size: 1.2 + Math.random() * 1.8,
      color: Math.random() < 0.8 ? '#ffb84d' : '#ffe2a0',
      gravity: -30,
    });
  }

  update(dt) {
    for (const p of this.list) {
      p.age += dt;
      p.vy += p.gravity * dt;
      p.vx *= 1 - 1.6 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    this.list = this.list.filter((p) => p.age < p.life);
  }

  draw(ctx) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.list) {
      const t = 1 - p.age / p.life;
      ctx.globalAlpha = Math.min(1, t * 1.6) * 0.9;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.4 + 0.6 * t), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  clear() {
    this.list.length = 0;
  }
}
