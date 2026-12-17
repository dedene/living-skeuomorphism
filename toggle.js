'use strict';

function makeRenderer(gl) {
  const packed = !gl.getExtension('EXT_color_buffer_float');
  const texture = (w, h, format, type, filter, pixels = null) => {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, format, w, h, 0, gl.RGBA, type, pixels);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    return tex;
  };
  function target(w, h, sim) {
    const floating = sim && !packed;
    const tex = texture(w, h, floating ? gl.RGBA16F : gl.RGBA8,
      floating ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, sim ? gl.NEAREST : gl.LINEAR);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      throw new Error('Incomplete render target');
    }
    return { tex, fb, w, h };
  }
  function compile(type, source) {
    const shader = gl.createShader(type);
    const preamble = '#version 300 es\n';
    gl.shaderSource(shader, packed ? source.replace(preamble, preamble + '#define PACKED\n') : source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(shader));
    }
    return shader;
  }
  function program(vert, frag) {
    const prog = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]]) {
      const shader = compile(type, source);
      gl.attachShader(prog, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    const loc = {};
    for (let i = 0; i < gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS); i++) {
      const name = gl.getActiveUniform(prog, i).name;
      loc[name] = gl.getUniformLocation(prog, name);
    }
    for (const [i, name] of ['waves', 'light', 'minerals'].entries()) {
      if (loc[name]) gl.uniform1i(loc[name], i);
    }
    return { prog, loc };
  }

  const update = program(vertex, simulation);
  const sunlight = program(lightVertex, lightFragment);
  const render = program(vertex, scene);
  const spray = program(sprayVertex, sprayFragment);
  const crest = program(crestVertex, crestFragment);
  const width = 288, height = 176;
  let read = target(width, height, true);
  let write = target(width, height, true);
  const lightMap = target(width * 3, height * 3, false);
  // One indexed grid, with two guard cells for the slope calculation.
  const cols = width - 3, rows = height - 3;
  const indices = new Uint16Array((cols - 1) * (rows - 1) * 6);
  let cursor = 0;
  for (let j = 0; j < rows - 1; j++) {
    for (let i = 0; i < cols - 1; i++) {
      const a = i + cols * j, b = a + cols;
      indices.set([a, a + 1, b, b, a + 1, b + 1], cursor);
      cursor += 6;
    }
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, lightMap.tex);
  gl.activeTexture(gl.TEXTURE2);
  const pixels = new Uint8Array(512 * 512 * 4);
  let seed = 12731;
  for (let i = 0; i < pixels.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    pixels[i] = seed >>> 24;
  }
  texture(512, 512, gl.RGBA8, gl.UNSIGNED_BYTE, gl.LINEAR, pixels);
  gl.activeTexture(gl.TEXTURE0);
  gl.disable(gl.DITHER);
  function bind(pass, dest, x) {
    gl.useProgram(pass.prog);
    gl.bindFramebuffer(gl.FRAMEBUFFER, dest?.fb ?? null);
    gl.viewport(0, 0, dest?.w ?? gl.drawingBufferWidth, dest?.h ?? gl.drawingBufferHeight);
    gl.bindTexture(gl.TEXTURE_2D, read.tex);
    if (pass.loc.stone) gl.uniform1f(pass.loc.stone, x);
    return pass.loc;
  }
  function reset() {
    gl.bindFramebuffer(gl.FRAMEBUFFER, read.fb);
    const zero = packed ? 128 / 255 : 0;
    gl.clearColor(zero, zero, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.clearColor(0, 0, 0, 0);
  }
  reset();
  return {
    reset,
    step(x, prev, pulse, time) {
      const loc = bind(update, write, x);
      gl.uniform1f(loc.windTime, time);
      gl.uniform1f(loc.previous, prev);
      gl.uniform4fv(loc.pulse, pulse);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      [read, write] = [write, read];
    },
    draw(x, span, camera, ripples, impact) {
      function surface(loc) {
        gl.uniform1f(loc.windTime, ripples.time);
        gl.uniform1f(loc.wakeAge, ripples.age);
        gl.uniform1f(loc.energy, ripples.energy);
        gl.uniform1f(loc.wakeOrigin, ripples.origin);
      }
      const sun = bind(sunlight, lightMap, x);
      surface(sun);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.uniform1i(sun.columns, cols);
      gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
      gl.disable(gl.BLEND);
      const loc = bind(render, null, x);
      surface(loc);
      gl.uniform2fv(loc.span, span);
      gl.uniform3fv(loc.camera, camera);
      gl.uniform2f(loc.resolution, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (impact) {
        function project(pass) {
          const loc = bind(pass, null, x);
          gl.uniform3fv(loc.camera, camera);
          gl.uniform2fv(loc.span, span);
          return loc;
        }
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        if (impact.crest) {
          gl.uniform3fv(project(crest).crest, impact.crest);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 2*(crestSegments+1));
        }
        if (impact.count) {
          const s = project(spray);
          gl.uniform4fv(s['drops[0]'], impact.positions, 0, impact.count*4);
          gl.uniform4fv(s['motion[0]'], impact.velocities, 0, impact.count*4);
          gl.uniform1f(s.pixels, gl.drawingBufferWidth / span[0]);
          gl.drawArrays(gl.POINTS, 0, impact.count);
        }
        gl.disable(gl.BLEND);
      }
    },
  };
}

(() => {
  const main = document.querySelector('main');
  const button = document.querySelector('[role=switch]');
  const reset = document.querySelector('#reset-view');
  const orbit = new OrbitCamera();
  const canvas = document.querySelector('canvas');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false });
  const limit = .94, tick = 1 / 144;
  const rest = [0, 0, 1, 0];
  const clamp = x => Math.min(limit, Math.max(-limit, x));
  let x = limit, simulatedX = limit, checked = true, motion, drag, renderer, pulse;
  let request, last, residual = 0, visible = true;
  let quality = 1, slow = 0, velocity = 0;
  const splash = new WaterSpray();
  const ripples = { time: 0, origin: x, energy: 0, age: 0 };

  function resizeBuffer(factor) {
    const w = Math.max(1, main.clientWidth), h = Math.max(1, main.clientHeight);
    const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(3200000 / (w * h))) * factor;
    const width = Math.max(1, Math.round(w * ratio));
    const height = Math.max(1, Math.round(h * ratio));
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
  }
  function layout() {
    setView();
    resizeBuffer(quality);
    schedule();
  }
  function setView() {
    orbit.project(x, Math.max(1, main.clientWidth), Math.max(1, main.clientHeight));
    button.style.width = 6.24 * orbit.scale + 'px';
    button.style.aspectRatio = renderer ? 1 / orbit.direction[1] : '';
    button.style.transform = renderer ? 'translateY(' + (-.13*orbit.scale) + 'px)' : '';
    reset.hidden = !renderer || Math.hypot(orbit.yaw, orbit.tilt) < .001;
  }
  function schedule() {
    if (!request && renderer && visible && !document.hidden) request = requestAnimationFrame(frame);
  }
  function set(value, fromDrag = false) {
    checked = value;
    button.setAttribute('aria-checked', String(checked));
    const target = checked ? limit : -limit;
    if (reduced.matches || !renderer) {
      x = simulatedX = target;
      motion = null;
      pulse = null;
      splash.clear();
      renderer?.reset();
      ripples.energy = velocity = residual = 0;
    } else {
      motion = { start: performance.now(), from: x, target,
        duration: (fromDrag ? 540 : 1070) * Math.sqrt(Math.abs(x - target) / (2 * limit)) + 1 };
    }
    schedule();
  }
  function frame(now) {
    request = null;
    const dt = last ? Math.max(0, now - last) : 0;
    last = now;
    if (dt > 22 && dt < 120) slow++;
    else slow = Math.max(0, slow - 1);
    if (slow > 30 && quality > .65) {
      slow = 0;
      quality *= .84;
    }
    let next = x;
    if (drag?.moving) next = drag.target;
    else if (motion) {
      const { start, duration, from, target } = motion;
      const t = Math.max(0, Math.min(1, (now - start) / duration));
      next = from + (target - from) * (.5 - .5 * Math.cos(Math.PI * t));
      if (t === 1) motion = null;
    }
    const movingCamera = orbit.advance(Math.min(dt, 64), drag);
    // Wind and wave propagation run independently of gestures. Only the
    // strength of an impact decays, never the clock that moves the water.
    const elapsed = reduced.matches ? 0 : Math.min(.067, dt / 1000);
    // Frequencies in the shaders use hundredths of a radian per second.
    ripples.time = (ripples.time + elapsed) % (200 * Math.PI);
    ripples.age = Math.min(8, ripples.age + elapsed);
    ripples.energy *= Math.exp(-1.8 * elapsed);
    residual += elapsed;
    const count = Math.floor(residual / tick);
    residual -= count * tick;
    // Keep the previous physics position across displays faster than 144 Hz.
    const prev = simulatedX;
    if (dt>0) velocity += (1000*(next-x)/dt-velocity)*(1-Math.exp(-dt/63));
    if (!reduced.matches) splash.trail(now, next, velocity, next-x);
    if (Math.abs(next) > .86 && (Math.abs(x) <= .86 || next*x<0) && !reduced.matches) {
      const side = Math.sign(next);
      const force = Math.min(1, Math.max(0, (side*velocity-.20)/1.46));
      splash.burst(now, side, force);
      ripples.origin = side * limit;
      ripples.age = 0;
      ripples.energy = force;
      pulse = [side * 2.24, -1.12, .116, .072*force];
    }
    const drops = splash.sample(now);
    for (let i = 1; i <= count; i++) {
      const pos = prev + (next - prev) * i / count;
      const time = ripples.time - residual - (count-i)*tick;
      renderer.step(pos, simulatedX, pulse || splash.impacts.shift() || rest, time);
      pulse = null;
      simulatedX = pos;
    }
    x = next;
    setView();
    if (movingCamera || !reduced.matches) schedule();
    else last = 0;
    resizeBuffer(reduced.matches ? 1 : quality);
    renderer.draw(x, orbit.span, orbit.direction, ripples, drops);
  }

  main.addEventListener('pointerdown', e => {
    if (e.button !== 0 || drag || reset.contains(e.target) || !renderer) return;
    main.setPointerCapture(e.pointerId);
    orbit.stop();
    const [px, pz] = orbit.point(e, main.getBoundingClientRect());
    const symbol = Math.hypot(Math.abs(px)-.836, pz+1.50)<.36 ? px>0 : null;
    const stone = orbit.hitsStone(px, pz, x);
    if (stone) motion = null;
    drag = { id: e.pointerId, px, pz, start: x, target: x, symbol, stone,
      onDial: Math.hypot(px,pz)<=3.12 || stone,
      clientX: e.clientX, clientY: e.clientY, time: e.timeStamp };
  });
  main.addEventListener('pointermove', e => {
    if (drag?.id !== e.pointerId || !renderer) return;
    const dx = e.clientX-drag.clientX, dy = e.clientY-drag.clientY;
    if (!drag.moving && !drag.orbiting && Math.hypot(dx,dy)<5) return;
    if (!drag.stone) {
      drag.orbiting = true;
      orbit.rotate(dx,dy,e.timeStamp-drag.time);
      drag.clientX=e.clientX;
      drag.clientY=e.clientY;
      drag.time=e.timeStamp;
      schedule();
      return;
    }
    const delta = orbit.point(e, main.getBoundingClientRect())[0] - drag.px;
    drag.moving = true;
    motion = null;
    drag.target = clamp(Math.asin(Math.max(-1, Math.min(1, Math.sin(drag.start) + delta/2.1))));
    if (reduced.matches) x = drag.target;
    schedule();
  });
  function release(e) {
    if (drag?.id !== e.pointerId) return;
    const { moving, target, symbol, orbiting, onDial, stone, time, px, pz } = drag;
    drag = null;
    if (orbiting || !onDial) {
      if (e.type !== 'pointerup' || reduced.matches || e.timeStamp-time>80) orbit.stop();
      schedule();
      return;
    }
    if (e.type !== 'pointerup') set(checked, true);
    else if (moving) set(target > 0, true);
    else {
      if (!stone && !reduced.matches && symbol === null) {
        const [a,b,c] = orbit.direction;
        pulse = [px-.174*a/b, pz-.174*c/b, .103, -.058];
      }
      set(symbol ?? !checked);
    }
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    main.addEventListener(type, release);
  }
  button.addEventListener('click', e => { if (!renderer || !e.detail) set(!checked); });
  function resetView() {
    orbit.reset(reduced.matches);
    if (document.activeElement===reset) button.focus({preventScroll:true});
    schedule();
  }
  reset.addEventListener('click', resetView);
  window.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey || drag) return;
    if (e.key === 'Home') {
      e.preventDefault();
      resetView();
      return;
    }
    if (e.shiftKey && e.key.startsWith('Arrow') && renderer) {
      e.preventDefault();
      orbit.stop();
      const step = Math.PI/12;
      orbit.turn(e.key==='ArrowRight' ? step : e.key==='ArrowLeft' ? -step : 0,
                 e.key==='ArrowUp' ? .10 : e.key==='ArrowDown' ? -.10 : 0);
      schedule();
      return;
    }
    if (e.target === button && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault();
      set(e.key === 'ArrowRight', true);
    }
  });
  reduced.addEventListener('change', () => { orbit.stop(); set(checked); });
  window.addEventListener('resize', layout);
  function syncVisibility() {
    if (visible && !document.hidden) schedule();
    else {
      cancelAnimationFrame(request);
      request = null;
      last = 0;
    }
  }
  document.addEventListener('visibilitychange', syncVisibility);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    syncVisibility();
  }).observe(main);
  function showFallback() {
    renderer = null;
    main.className = 'fallback';
    setView();
  }
  function init() {
    if (!gl) return showFallback();
    try {
      renderer = makeRenderer(gl);
      if (!reduced.matches) {
        for (let i = 0; i < 80; i++) {
          renderer.step(x, x, i === 0 ? [.93, -.28, .122, .089] :
              i === 34 ? [.98, .36, .135, -.049] : rest, ripples.time-(79-i)*tick);
        }
      }
      // Keep the poster visible until the canvas has a full, shaded frame.
      setView();
      resizeBuffer(quality);
      renderer.draw(x, orbit.span, orbit.direction, ripples, null);
      main.classList.remove('loading', 'fallback');
      if (!reduced.matches) schedule();
    } catch (error) {
      console.error(error);
      showFallback();
    }
  }
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    cancelAnimationFrame(request);
    request = null;
    orbit.reset(true);
    motion = drag = pulse = null;
    splash.clear();
    simulatedX = x = checked ? limit : -limit;
    showFallback();
  });
  canvas.addEventListener('webglcontextrestored', init);
  init();
})();
