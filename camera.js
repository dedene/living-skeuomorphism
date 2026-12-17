// Orthographic orbit around the centre of the dial. Keep camera gestures
// independent of water physics so an orbit never disturbs a resting pool.
class OrbitCamera {
  yaw = 0;
  tilt = 0;
  spin = 0;
  returning = false;

  project(stone, width, height) {
    const yaw = .064 - .035 * stone + this.yaw;
    const elevation = Math.asin(.776 - .023 * stone) + this.tilt;
    const flat = Math.cos(elevation), rise = Math.sin(elevation);
    this.direction = [-Math.sin(yaw) * flat, rise, Math.cos(yaw) * flat];
    // Allow room for the brass foot, even near the overhead view.
    this.scale = Math.min(width / 6.96, height / Math.max(5.99, 6.24 * rise + 1));
    this.span = [width / this.scale, height / this.scale];
  }

  // Undo the screen projection from scene.js on the plane of the dial.
  point(event, bounds) {
    const u = (event.clientX - bounds.left - bounds.width / 2) / this.scale;
    const v = (bounds.top + bounds.height / 2 - event.clientY) / this.scale - .13;
    const [a, b, c] = this.direction;
    const len = Math.hypot(a, c);
    return [(u*c - v*a/b)/len, (-u*a - v*c/b)/len];
  }

  // Project the ray into the same unit sphere as pebbleFrame in water.js.
  // At grazing angles a circular hit region on the dial misses the crown.
  hitsStone(px, pz, stone) {
    function frame(x,y,z) {
      return [(x+.033*y-.072*z)/.765, (.066*x+y-.052*z)/.492, (.028*x-.033*y+z)/.741];
    }
    const [x,y,z] = frame(px-2.1*Math.sin(stone), .10, pz+1.80-2.1*Math.cos(stone));
    const [a,b,c] = frame(...this.direction);
    const t = -(x*a+y*b+z*c)/(a*a+b*b+c*c);
    return Math.hypot(x+t*a, y+t*b, z+t*c) <= 1.07;
  }

  stop() {
    this.spin = 0;
    this.returning = false;
  }

  turn(horizontal, vertical) {
    this.yaw = (this.yaw + horizontal) % (2 * Math.PI);
    this.tilt = Math.min(.50, Math.max(-.425, this.tilt + vertical));
  }

  rotate(dx, dy, dt) {
    const angle = dx * .64 / this.scale;
    this.turn(angle, dy * .27 / this.scale);
    const speed = Math.max(-.007, Math.min(.007, angle / Math.max(1, dt)));
    this.spin += (speed - this.spin) * (1 - Math.exp(-dt/38));
  }

  reset(instant) {
    this.stop();
    this.yaw = Math.atan2(Math.sin(this.yaw), Math.cos(this.yaw));
    if (instant) this.yaw = this.tilt = 0;
    else this.returning = true;
  }

  advance(dt, held) {
    if (held) return false;
    if (this.returning) {
      const decay = Math.exp(-dt/94);
      this.yaw *= decay;
      this.tilt *= decay;
      if (Math.hypot(this.yaw, this.tilt) < .001) this.reset(true);
      return this.returning;
    }
    if (Math.abs(this.spin) < .00004) {
      this.spin = 0;
      return false;
    }
    const decay = Math.exp(-dt/121);
    this.turn(this.spin * 121 * (1-decay), 0);
    this.spin *= decay;
    return true;
  }
}
