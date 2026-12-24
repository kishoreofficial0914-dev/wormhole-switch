(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const scoreEl = document.getElementById("scoreValue");
  const warpEl = document.getElementById("warpValue");
  const shieldEl = document.getElementById("shieldValue");
  const overlay = document.getElementById("overlay");
  const overlayTitle = document.getElementById("overlayTitle");
  const overlayText = document.getElementById("overlayText");
  const startBtn = document.getElementById("startBtn");

  const W = canvas.width;
  const H = canvas.height;

  const state = {
    mode: "title", // "title" | "playing" | "gameover"
    score: 0,
    warps: 0,
    shield: 3,
    time: 0,
    activePortalIndex: 0,
    warpCooldown: 0,
    hitFlash: 0,
    shake: 0,
  };

  const keys = new Set();

  // Three visible wormhole portals positioned in a balanced triangle
  const portals = [
    {
      id: 0,
      name: "ALPHA",
      x: 175,
      y: 175,
      radius: 46,
      color: "#2de2e6",
      glow: "rgba(45, 226, 230, 0.45)",
      inner: "#073b4c",
      angle: 0,
      speed: 1.4,
    },
    {
      id: 1,
      name: "BETA",
      x: 785,
      y: 175,
      radius: 46,
      color: "#ff4fd8",
      glow: "rgba(255, 79, 216, 0.45)",
      inner: "#3d0c35",
      angle: 2.1,
      speed: -1.7,
    },
    {
      id: 2,
      name: "GAMMA",
      x: 480,
      y: 445,
      radius: 46,
      color: "#ffbe3b",
      glow: "rgba(255, 190, 59, 0.45)",
      inner: "#4a3005",
      angle: 4.2,
      speed: 1.55,
    },
  ];

  // Background planets
  const planets = [
    {
      x: 145,
      y: 455,
      r: 58,
      base: "#2d4b8c",
      dark: "#101b38",
      light: "#6ca0ff",
      ring: true,
      ringColor: "rgba(155, 195, 255, 0.32)",
      ringTilt: -0.32,
      craters: [
        { dx: -18, dy: -12, r: 9 },
        { dx: 14, dy: 18, r: 12 },
        { dx: -4, dy: 24, r: 6 },
      ],
    },
    {
      x: 825,
      y: 445,
      r: 42,
      base: "#9e4b3a",
      dark: "#3b1713",
      light: "#f0996f",
      ring: false,
      craters: [
        { dx: -10, dy: 8, r: 8 },
        { dx: 12, dy: -10, r: 6 },
      ],
    },
    {
      x: 490,
      y: 112,
      r: 26,
      base: "#4c7a6b",
      dark: "#162a24",
      light: "#9ce0c6",
      ring: false,
      craters: [{ dx: 5, dy: 4, r: 5 }],
    },
  ];

  // Multi-layer twinkling starfield
  const stars = Array.from({ length: 150 }, (_, i) => ({
    x: (i * 197.3) % W,
    y: (i * 131.7) % H,
    size: (i % 3 === 0 ? 1.8 : i % 2 === 0 ? 1.2 : 0.8),
    alpha: 0.35 + ((i * 37) % 65) / 100,
    twinkleSpeed: 1.2 + (i % 5) * 0.45,
    phase: i * 0.7,
    drift: (i % 3 + 1) * 3.5,
  }));

  // Player spaceship
  const ship = {
    x: 480,
    y: 265,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2,
    radius: 15,
    invuln: 0,
  };

  let orbs = [];
  let asteroids = [];
  let particles = [];
  let spawnTimer = 0;

  function resetGame() {
    state.mode = "playing";
    state.score = 0;
    state.warps = 0;
    state.shield = 3;
    state.activePortalIndex = 0;
    state.warpCooldown = 0;
    state.hitFlash = 0;
    state.shake = 0;

    ship.x = 480;
    ship.y = 265;
    ship.vx = 0;
    ship.vy = 0;
    ship.angle = -Math.PI / 2;
    ship.invuln = 0;

    orbs = [];
    asteroids = [];
    particles = [];
    spawnTimer = 0;

    for (let i = 0; i < 4; i++) spawnOrb();
    for (let i = 0; i < 3; i++) spawnAsteroid();

    syncHUD();
    overlay.classList.remove("visible");
  }

  function syncHUD() {
    scoreEl.textContent = String(state.score);
    warpEl.textContent = String(state.warps);
    shieldEl.textContent = String(state.shield);
  }

  function spawnOrb() {
    const margin = 70;
    const x = margin + Math.random() * (W - margin * 2);
    const y = margin + Math.random() * (H - margin * 2);
    const portal = portals[Math.floor(Math.random() * portals.length)];
    orbs.push({
      x,
      y,
      r: 8,
      color: portal.color,
      pulse: Math.random() * Math.PI * 2,
    });
  }

  function spawnAsteroid() {
    const edge = Math.floor(Math.random() * 4);
    let x = 0;
    let y = 0;
    if (edge === 0) {
      x = Math.random() * W;
      y = -30;
    } else if (edge === 1) {
      x = W + 30;
      y = Math.random() * H;
    } else if (edge === 2) {
      x = Math.random() * W;
      y = H + 30;
    } else {
      x = -30;
      y = Math.random() * H;
    }

    const tx = 180 + Math.random() * (W - 360);
    const ty = 120 + Math.random() * (H - 240);
    const angle = Math.atan2(ty - y, tx - x);
    const speed = 55 + Math.random() * 55 + Math.min(state.score * 0.6, 80);
    const r = 16 + Math.random() * 14;
    const verts = [];
    const count = 8;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const jitter = 0.78 + Math.random() * 0.34;
      verts.push({ x: Math.cos(a) * r * jitter, y: Math.sin(a) * r * jitter });
    }

    asteroids.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      r,
      rot: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 2.2,
      verts,
    });
  }

  function emitBurst(x, y, color, count = 16, speed = 130) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.35 + Math.random() * 0.85);
      particles.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.8,
        size: 2 + Math.random() * 3,
        color,
      });
    }
  }

  function warpToPortal(index) {
    if (state.mode !== "playing" || state.warpCooldown > 0) return;
    const target = portals[index];
    if (!target) return;

    const prevPortal = portals[state.activePortalIndex];
    emitBurst(ship.x, ship.y, prevPortal.color, 20, 150);

    ship.x = target.x;
    ship.y = target.y;
    ship.vx *= 0.35;
    ship.vy *= 0.35;
    ship.invuln = Math.max(ship.invuln, 0.35);

    state.activePortalIndex = index;
    state.warps += 1;
    state.warpCooldown = 0.35;
    state.shake = 5;

    emitBurst(target.x, target.y, target.color, 26, 175);
    syncHUD();
  }

  function switchNextPortal() {
    warpToPortal((state.activePortalIndex + 1) % portals.length);
  }

  function gameOver() {
    state.mode = "gameover";
    overlayTitle.textContent = "HULL BREACHED";
    overlayText.textContent = `Final Score: ${state.score}  •  Wormhole Warps: ${state.warps}. Ready for another run?`;
    startBtn.textContent = "Play Again";
    overlay.classList.add("visible");
  }

  function update(dt) {
    state.time += dt;

    for (const p of portals) {
      p.angle += p.speed * dt;
    }

    for (const s of stars) {
      s.x -= s.drift * dt;
      if (s.x < -2) s.x = W + 2;
    }

    if (state.warpCooldown > 0) state.warpCooldown = Math.max(0, state.warpCooldown - dt);
    if (state.hitFlash > 0) state.hitFlash = Math.max(0, state.hitFlash - dt * 2.5);
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 24);

    // Update particles always for smooth visual polish
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.96;
      pt.vy *= 0.96;
      pt.life -= dt;
      if (pt.life <= 0) particles.splice(i, 1);
    }

    if (state.mode !== "playing") return;

    // Player movement
    let ax = 0;
    let ay = 0;
    if (keys.has("ArrowLeft") || keys.has("KeyA")) ax -= 1;
    if (keys.has("ArrowRight") || keys.has("KeyD")) ax += 1;
    if (keys.has("ArrowUp") || keys.has("KeyW")) ay -= 1;
    if (keys.has("ArrowDown") || keys.has("KeyS")) ay += 1;

    if (ax !== 0 || ay !== 0) {
      const len = Math.hypot(ax, ay);
      ax /= len;
      ay /= len;
      const thrust = 780;
      ship.vx += ax * thrust * dt;
      ship.vy += ay * thrust * dt;
      ship.angle = Math.atan2(ay, ax);

      // Engine exhaust particle
      if (Math.random() < 0.85) {
        particles.push({
          x: ship.x - Math.cos(ship.angle) * 14,
          y: ship.y - Math.sin(ship.angle) * 14,
          vx: -Math.cos(ship.angle) * 120 + (Math.random() - 0.5) * 35,
          vy: -Math.sin(ship.angle) * 120 + (Math.random() - 0.5) * 35,
          life: 0.22,
          maxLife: 0.22,
          size: 2.5 + Math.random() * 2,
          color: "#7befff",
        });
      }
    }

    ship.vx *= Math.pow(0.08, dt);
    ship.vy *= Math.pow(0.08, dt);
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;

    // Keep ship inside bounds
    ship.x = Math.max(22, Math.min(W - 22, ship.x));
    ship.y = Math.max(22, Math.min(H - 22, ship.y));

    if (ship.invuln > 0) ship.invuln = Math.max(0, ship.invuln - dt);

    // Collect orbs
    for (let i = orbs.length - 1; i >= 0; i--) {
      const o = orbs[i];
      o.pulse += dt * 4;
      if (Math.hypot(ship.x - o.x, ship.y - o.y) < ship.radius + o.r + 6) {
        emitBurst(o.x, o.y, o.color, 12, 95);
        orbs.splice(i, 1);
        state.score += 10;
        syncHUD();
        spawnOrb();
      }
    }

    // Spawn asteroids over time
    spawnTimer += dt;
    const targetAsteroids = Math.min(7, 3 + Math.floor(state.score / 50));
    if (spawnTimer > 1.6 && asteroids.length < targetAsteroids) {
      spawnTimer = 0;
      spawnAsteroid();
    }

    // Update asteroids
    for (let i = asteroids.length - 1; i >= 0; i--) {
      const a = asteroids[i];
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      a.rot += a.rotSpeed * dt;

      if (a.x < -80 || a.x > W + 80 || a.y < -80 || a.y > H + 80) {
        asteroids.splice(i, 1);
        spawnAsteroid();
        continue;
      }

      if (
        ship.invuln <= 0 &&
        Math.hypot(ship.x - a.x, ship.y - a.y) < ship.radius + a.r - 4
      ) {
        state.shield -= 1;
        state.hitFlash = 0.65;
        state.shake = 10;
        ship.invuln = 1.1;
        emitBurst(ship.x, ship.y, "#ff6b6b", 22, 160);
        asteroids.splice(i, 1);
        spawnAsteroid();
        syncHUD();

        if (state.shield <= 0) {
          gameOver();
          return;
        }
      }
    }
  }

  function drawBackground() {
    // Deep space gradient
    const bg = ctx.createRadialGradient(W * 0.5, H * 0.42, 40, W * 0.5, H * 0.5, W * 0.72);
    bg.addColorStop(0, "#101b3d");
    bg.addColorStop(0.55, "#070c1f");
    bg.addColorStop(1, "#03050d");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle nebulae
    const n1 = ctx.createRadialGradient(200, 160, 10, 200, 160, 240);
    n1.addColorStop(0, "rgba(45, 226, 230, 0.09)");
    n1.addColorStop(1, "rgba(45, 226, 230, 0)");
    ctx.fillStyle = n1;
    ctx.fillRect(0, 0, W, H);

    const n2 = ctx.createRadialGradient(780, 190, 10, 780, 190, 250);
    n2.addColorStop(0, "rgba(255, 79, 216, 0.09)");
    n2.addColorStop(1, "rgba(255, 79, 216, 0)");
    ctx.fillStyle = n2;
    ctx.fillRect(0, 0, W, H);

    const n3 = ctx.createRadialGradient(480, 440, 10, 480, 440, 220);
    n3.addColorStop(0, "rgba(255, 190, 59, 0.08)");
    n3.addColorStop(1, "rgba(255, 190, 59, 0)");
    ctx.fillStyle = n3;
    ctx.fillRect(0, 0, W, H);

    // Twinkling stars
    for (const s of stars) {
      const twinkle = 0.55 + 0.45 * Math.sin(state.time * s.twinkleSpeed + s.phase);
      ctx.globalAlpha = s.alpha * twinkle;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Planets
    for (const p of planets) {
      ctx.save();
      ctx.translate(p.x, p.y);

      if (p.ring) {
        ctx.save();
        ctx.rotate(p.ringTilt);
        ctx.strokeStyle = p.ringColor;
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.r * 1.65, p.r * 0.38, 0, Math.PI, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      const grad = ctx.createRadialGradient(-p.r * 0.35, -p.r * 0.35, p.r * 0.12, 0, 0, p.r);
      grad.addColorStop(0, p.light);
      grad.addColorStop(0.5, p.base);
      grad.addColorStop(1, p.dark);

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, p.r, 0, Math.PI * 2);
      ctx.fill();

      // Craters
      ctx.fillStyle = "rgba(0, 0, 0, 0.22)";
      for (const c of p.craters) {
        ctx.beginPath();
        ctx.arc(c.dx, c.dy, c.r, 0, Math.PI * 2);
        ctx.fill();
      }

      if (p.ring) {
        ctx.save();
        ctx.rotate(p.ringTilt);
        ctx.strokeStyle = p.ringColor;
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.r * 1.65, p.r * 0.38, 0, 0, Math.PI);
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
    }
  }

  function drawPortalLinks() {
    ctx.save();
    ctx.setLineDash([7, 9]);
    ctx.lineDashOffset = -state.time * 28;
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "rgba(180, 210, 255, 0.18)";
    ctx.beginPath();
    ctx.moveTo(portals[0].x, portals[0].y);
    ctx.lineTo(portals[1].x, portals[1].y);
    ctx.lineTo(portals[2].x, portals[2].y);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  function drawPortals() {
    for (const p of portals) {
      const isActive = p.id === state.activePortalIndex;
      const pulse = 1 + Math.sin(state.time * 3.2 + p.id * 2) * 0.06;
      const r = p.radius * pulse;

      ctx.save();
      ctx.translate(p.x, p.y);

      // Outer halo
      const halo = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 1.75);
      halo.addColorStop(0, p.glow);
      halo.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.75, 0, Math.PI * 2);
      ctx.fill();

      // Core void
      const core = ctx.createRadialGradient(0, 0, 4, 0, 0, r * 0.88);
      core.addColorStop(0, "#02030a");
      core.addColorStop(0.7, p.inner);
      core.addColorStop(1, p.color);
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.86, 0, Math.PI * 2);
      ctx.fill();

      // Swirling rings
      ctx.save();
      ctx.rotate(p.angle);
      ctx.strokeStyle = p.color;
      ctx.lineWidth = isActive ? 4 : 2.5;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(0, 0, r * (0.55 + i * 0.2), i * 1.1, i * 1.1 + Math.PI * 1.15);
        ctx.stroke();
      }
      ctx.restore();

      // Active selection ring
      if (isActive) {
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.18, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Label
      ctx.font = "700 11px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = p.color;
      ctx.fillText(`${p.id + 1} · ${p.name}`, 0, r + 20);

      ctx.restore();
    }
  }

  function drawOrbs() {
    for (const o of orbs) {
      const r = o.r + Math.sin(o.pulse) * 1.8;
      ctx.save();
      ctx.translate(o.x, o.y);
      ctx.shadowColor = o.color;
      ctx.shadowBlur = 14;
      ctx.fillStyle = o.color;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawAsteroids() {
    for (const a of asteroids) {
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.rotate(a.rot);
      ctx.fillStyle = "#5b6275";
      ctx.strokeStyle = "#9aa4be";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      a.verts.forEach((v, idx) => {
        if (idx === 0) ctx.moveTo(v.x, v.y);
        else ctx.lineTo(v.x, v.y);
      });
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawShip() {
    if (ship.invuln > 0 && Math.floor(state.time * 16) % 2 === 0) return;

    ctx.save();
    ctx.translate(ship.x, ship.y);
    ctx.rotate(ship.angle);

    // Engine glow
    ctx.fillStyle = "rgba(45, 226, 230, 0.7)";
    ctx.beginPath();
    ctx.moveTo(-14, -5);
    ctx.lineTo(-24 - Math.random() * 6, 0);
    ctx.lineTo(-14, 5);
    ctx.closePath();
    ctx.fill();

    // Wings
    ctx.fillStyle = "#3a86ff";
    ctx.beginPath();
    ctx.moveTo(-12, -14);
    ctx.lineTo(6, -4);
    ctx.lineTo(-10, 0);
    ctx.lineTo(6, 4);
    ctx.lineTo(-12, 14);
    ctx.lineTo(-16, 0);
    ctx.closePath();
    ctx.fill();

    // Fuselage
    ctx.fillStyle = "#eaf2ff";
    ctx.strokeStyle = "#2de2e6";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.lineTo(-10, -8);
    ctx.lineTo(-14, 0);
    ctx.lineTo(-10, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cockpit
    ctx.fillStyle = "#2de2e6";
    ctx.beginPath();
    ctx.ellipse(4, 0, 5.5, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawParticles() {
    for (const pt of particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function render() {
    ctx.save();
    if (state.shake > 0) {
      const dx = (Math.random() - 0.5) * state.shake;
      const dy = (Math.random() - 0.5) * state.shake;
      ctx.translate(dx, dy);
    }

    drawBackground();
    drawPortalLinks();
    drawPortals();
    drawOrbs();
    drawAsteroids();
    drawParticles();
    drawShip();

    if (state.hitFlash > 0) {
      ctx.fillStyle = `rgba(255, 70, 90, ${state.hitFlash * 0.35})`;
      ctx.fillRect(0, 0, W, H);
    }

    ctx.restore();
  }

  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  window.addEventListener("keydown", (e) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
      e.preventDefault();
    }
    keys.add(e.code);

    if (state.mode === "playing") {
      if (e.code === "Space") switchNextPortal();
      else if (e.code === "Digit1") warpToPortal(0);
      else if (e.code === "Digit2") warpToPortal(1);
      else if (e.code === "Digit3") warpToPortal(2);
    } else if (e.code === "Enter" || e.code === "Space") {
      resetGame();
    }
  });

  window.addEventListener("keyup", (e) => {
    keys.delete(e.code);
  });

  canvas.addEventListener("click", (e) => {
    if (state.mode !== "playing") return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = W / rect.width;
    const scaleY = H / rect.height;
    const mx = (e.clientX - rect.left) * scaleX;
    const my = (e.clientY - rect.top) * scaleY;

    for (const p of portals) {
      if (Math.hypot(mx - p.x, my - p.y) <= p.radius * 1.35) {
        warpToPortal(p.id);
        return;
      }
    }
  });

  startBtn.addEventListener("click", resetGame);

  requestAnimationFrame(loop);
})();
