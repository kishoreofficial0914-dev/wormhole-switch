(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const scoreEl = document.getElementById("scoreValue");
  const timerEl = document.getElementById("timerValue");
  const energyEl = document.getElementById("energyValue");
  const energyFillEl = document.getElementById("energyFill");
  const successEl = document.getElementById("successValue");
  const incorrectEl = document.getElementById("incorrectValue");
  const elapsedEl = document.getElementById("elapsedValue");
  const objectiveStatEl = document.getElementById("objectiveStat");
  const objectiveEl = document.getElementById("objectiveValue");
  const levelEl = document.getElementById("levelValue");
  const overlay = document.getElementById("overlay");
  const overlayTitle = document.getElementById("overlayTitle");
  const overlayText = document.getElementById("overlayText");
  const startBtn = document.getElementById("startBtn");

  const W = canvas.width;
  const H = canvas.height;

  const INDICATOR_TYPES = [
    { id: "green", label: "GREEN", color: "#34d399", glyph: "●" },
    { id: "red", label: "RED", color: "#fb7185", glyph: "●" },
    { id: "blue", label: "BLUE", color: "#60a5fa", glyph: "●" },
    { id: "arrow", label: "ARROW", color: "#a78bfa", glyph: "▲" },
    { id: "star", label: "STAR", color: "#facc15", glyph: "★" },
  ];
  const WRONG_SELECTION_ENERGY_COST = 12;
  const PORTAL_COLLISION_ENERGY_COST = 20;
  const ENV_SWITCH_ENERGY_COST = 10;
  const LEVEL1_SAFE_TARGET = 5;
  const LEVEL2_SAFE_TARGET = 8;

  const state = {
    mode: "menu", // "menu" | "level1" | "level1Victory" | "level2" | "gameVictory" | "gameOver"
    score: 0,
    timeLeft: 60,
    elapsedTime: 0,
    energy: 100,
    maxEnergy: 100,
    level: 1,
    time: 0,
    activePortalIndex: 0,
    warpCooldown: 0,
    hitFlash: 0,
    safeFlash: 0,
    shake: 0,
    safeRuleIndex: 0,
    lastSafePortalId: -1,
    ruleFlash: 0,
    ruleTimer: 16,
    ruleDuration: 16,
    level1SafeCount: 0,
    level1Elapsed: 0,
    level2SafeCount: 0,
    successfulSelections: 0,
    incorrectSelections: 0,
    powerBoost: false,
    gravityInverted: false,
  };

  function isPlaying() {
    return state.mode === "level1" || state.mode === "level2";
  }

  const envSwitches = [
    { id: "power", label: "POWER", key: "P", x: 280, y: 112, w: 140, h: 30, color: "#2de2e6" },
    { id: "gravity", label: "GRAVITY", key: "G", x: 660, y: 112, w: 170, h: 30, color: "#a78bfa" },
  ];

  // Web Audio API synthesizer for instant, dependency-free sound effects
  let audioCtx = null;
  function getAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
    return audioCtx;
  }

  function playSafeSound() {
    const ac = getAudio();
    if (!ac) return;
    const now = ac.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + i * 0.055);
      gain.gain.setValueAtTime(0.0001, now + i * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.14, now + i * 0.055 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.055 + 0.24);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.26);
    });
  }

  function playWarningSound() {
    const ac = getAudio();
    if (!ac) return;
    const now = ac.currentTime;
    [195, 140].forEach((freq, i) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(freq, now + i * 0.09);
      gain.gain.setValueAtTime(0.0001, now + i * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.11, now + i * 0.09 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.09 + 0.16);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 0.18);
    });
  }

  const keys = new Set();

  // Three visually distinct wormhole portals aligned vertically on the right
  const portals = [
    {
      id: 0,
      number: "1",
      name: "ALPHA",
      style: "spiral",
      x: 845,
      y: 120,
      radius: 44,
      color: "#2de2e6",
      accent: "#9bf6ff",
      glow: "rgba(45, 226, 230, 0.55)",
      inner: "#063b47",
      angle: 0,
      speed: 1.65,
      indicatorIndex: 0,
    },
    {
      id: 1,
      number: "2",
      name: "BETA",
      style: "petals",
      x: 845,
      y: 290,
      radius: 44,
      color: "#ff4fd8",
      accent: "#ffb3ee",
      glow: "rgba(255, 79, 216, 0.55)",
      inner: "#3d0c35",
      angle: 2.1,
      speed: -2.05,
      indicatorIndex: 1,
    },
    {
      id: 2,
      number: "3",
      name: "GAMMA",
      style: "orbits",
      x: 845,
      y: 460,
      radius: 44,
      color: "#ffbe3b",
      accent: "#fff0a6",
      glow: "rgba(255, 190, 59, 0.55)",
      inner: "#4a3005",
      angle: 4.2,
      speed: 1.9,
      indicatorIndex: 2,
    },
  ];
  const initialPortalAngles = portals.map((portal) => portal.angle);

  // Pre-rendered glowing circular portal sprites for crisp glow
  const portalSprites = portals.map((p) => {
    const size = p.radius * 3.8;
    const off = document.createElement("canvas");
    off.width = size;
    off.height = size;
    const octx = off.getContext("2d");
    const c = size / 2;

    const halo = octx.createRadialGradient(c, c, p.radius * 0.2, c, c, c);
    halo.addColorStop(0, p.glow);
    halo.addColorStop(0.5, p.glow.replace("0.55", "0.22"));
    halo.addColorStop(1, "rgba(0,0,0,0)");
    octx.fillStyle = halo;
    octx.beginPath();
    octx.arc(c, c, c, 0, Math.PI * 2);
    octx.fill();

    const core = octx.createRadialGradient(c, c, 3, c, c, p.radius * 0.9);
    core.addColorStop(0, "#02030a");
    core.addColorStop(0.68, p.inner);
    core.addColorStop(0.92, p.color);
    core.addColorStop(1, p.accent);
    octx.fillStyle = core;
    octx.beginPath();
    octx.arc(c, c, p.radius * 0.9, 0, Math.PI * 2);
    octx.fill();

    return off;
  });

  let floatingTexts = [];
  let selectionRipples = [];
  let travelBeams = [];

  // Background planets positioned in the central space area
  const planets = [
    {
      x: 420,
      y: 170,
      r: 52,
      base: "#2d4b8c",
      dark: "#101b38",
      light: "#6ca0ff",
      ring: true,
      ringColor: "rgba(155, 195, 255, 0.3)",
      ringTilt: -0.28,
      craters: [
        { dx: -16, dy: -10, r: 8 },
        { dx: 12, dy: 14, r: 10 },
      ],
    },
    {
      x: 565,
      y: 435,
      r: 36,
      base: "#9e4b3a",
      dark: "#3b1713",
      light: "#f0996f",
      ring: false,
      craters: [
        { dx: -8, dy: 6, r: 7 },
        { dx: 10, dy: -8, r: 5 },
      ],
    },
    {
      x: 315,
      y: 445,
      r: 22,
      base: "#4c7a6b",
      dark: "#162a24",
      light: "#9ce0c6",
      ring: false,
      craters: [{ dx: 4, dy: 3, r: 4 }],
    },
  ];

  // Multi-layer twinkling starfield
  const stars = Array.from({ length: 150 }, (_, i) => ({
    x: (i * 197.3) % W,
    y: (i * 131.7) % H,
    size: i % 3 === 0 ? 1.8 : i % 2 === 0 ? 1.2 : 0.8,
    alpha: 0.35 + ((i * 37) % 65) / 100,
    twinkleSpeed: 1.2 + (i % 5) * 0.45,
    phase: i * 0.7,
    drift: (i % 3 + 1) * 4,
  }));
  const initialStarPositions = stars.map((star) => star.x);

  // Player spaceship starts on the left side
  const ship = {
    x: 115,
    y: H / 2,
    vx: 0,
    vy: 0,
    angle: 0,
    radius: 15,
    invuln: 0,
  };

  let orbs = [];
  let asteroids = [];
  let hazards = [];
  let particles = [];
  let spawnTimer = 0;
  let hazardTimer = 0;

  function resetGame() {
    state.mode = "level1";
    state.score = 0;
    state.timeLeft = 60;
    state.elapsedTime = 0;
    state.energy = 100;
    state.maxEnergy = 100;
    state.level = 1;
    state.time = 0;
    state.activePortalIndex = 0;
    state.warpCooldown = 0;
    state.hitFlash = 0;
    state.safeFlash = 0;
    state.shake = 0;
    state.safeRuleIndex = 0;
    state.lastSafePortalId = -1;
    state.ruleFlash = 0;
    state.ruleTimer = 16;
    state.ruleDuration = 16;
    state.level1SafeCount = 0;
    state.level1Elapsed = 0;
    state.level2SafeCount = 0;
    state.successfulSelections = 0;
    state.incorrectSelections = 0;
    state.powerBoost = false;
    state.gravityInverted = false;
    keys.clear();
    portals.forEach((portal, index) => {
      portal.angle = initialPortalAngles[index];
    });
    stars.forEach((star, index) => {
      star.x = initialStarPositions[index];
    });
    shuffleRuleAndIndicators();

    ship.x = 115;
    ship.y = H / 2;
    ship.vx = 0;
    ship.vy = 0;
    ship.angle = 0;
    ship.invuln = 0;

    orbs = [];
    asteroids = [];
    hazards = [];
    particles = [];
    floatingTexts = [];
    selectionRipples = [];
    travelBeams = [];
    spawnTimer = 0;
    hazardTimer = 0;

    for (let i = 0; i < 4; i++) spawnOrb();
    for (let i = 0; i < 3; i++) spawnAsteroid();

    syncHUD();
    updateBadgeHighlight();
    overlay.classList.remove("visible");
  }

  function syncHUD() {
    scoreEl.textContent = String(state.score);
    timerEl.textContent = `${Math.ceil(state.timeLeft)}s`;
    successEl.textContent = String(state.successfulSelections);
    incorrectEl.textContent = String(state.incorrectSelections);
    const elapsedSeconds = Math.floor(state.elapsedTime);
    const elapsedMinutes = String(Math.floor(elapsedSeconds / 60)).padStart(2, "0");
    const displayedSeconds = String(elapsedSeconds % 60).padStart(2, "0");
    elapsedEl.textContent = `${elapsedMinutes}:${displayedSeconds}`;
    energyEl.textContent = String(Math.round(state.energy));
    energyFillEl.style.width = `${Math.max(0, Math.min(100, (state.energy / state.maxEnergy) * 100))}%`;
    objectiveEl.textContent = `${state.level2SafeCount}/${LEVEL2_SAFE_TARGET}`;
    objectiveStatEl.hidden = state.level !== 2;
    levelEl.textContent = String(state.level);
  }

  function spendEnergy(amount) {
    state.energy = Math.max(0, state.energy - amount);
    syncHUD();
    if (state.energy <= 0) {
      gameOver("energy");
      return false;
    }
    return true;
  }

  function spawnOrb() {
    // Spawn primarily in the central space area
    const x = 230 + Math.random() * 480;
    const y = 70 + Math.random() * (H - 140);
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
    // Spawn drifting vertically/diagonally through the central area
    const fromTop = Math.random() < 0.5;
    const x = 240 + Math.random() * 470;
    const y = fromTop ? -30 : H + 30;
    const vx = (Math.random() - 0.5) * 65;
    const vy = (fromTop ? 1 : -1) * (58 + Math.random() * 48 + state.level * 12);
    const r = 15 + Math.random() * 14;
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
      vx,
      vy,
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

  function getIndicatorPoolSize() {
    return state.level === 1 ? 3 : state.level === 2 ? 4 : INDICATOR_TYPES.length;
  }

  function getPowerMatchIndicatorIndex(poolSize = getIndicatorPoolSize()) {
    return (state.safeRuleIndex + poolSize - 1) % poolSize;
  }

  function assignPortalIndicators(poolSize = getIndicatorPoolSize()) {
    const safeIndicatorIndex = state.powerBoost
      ? getPowerMatchIndicatorIndex(poolSize)
      : state.safeRuleIndex;

    // Always move the safe portal to a different wormhole than last time
    let safePortalId = Math.floor(Math.random() * portals.length);
    if (portals.length > 1 && state.lastSafePortalId >= 0) {
      while (safePortalId === state.lastSafePortalId) {
        safePortalId = Math.floor(Math.random() * portals.length);
      }
    }
    state.lastSafePortalId = safePortalId;

    // Assign one matching indicator; Gravity can invert its safety afterward.
    const otherTypes = INDICATOR_TYPES.slice(0, poolSize)
      .map((_, i) => i)
      .filter((i) => i !== safeIndicatorIndex);
    for (let i = otherTypes.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [otherTypes[i], otherTypes[j]] = [otherTypes[j], otherTypes[i]];
    }
    let otherIdx = 0;
    for (const p of portals) {
      if (p.id === safePortalId) {
        p.indicatorIndex = safeIndicatorIndex;
      } else {
        p.indicatorIndex = otherTypes[otherIdx % otherTypes.length];
        otherIdx += 1;
      }
    }
  }

  function shuffleRuleAndIndicators(forceNew = false) {
    // Progressive indicator variety: L1 = 3 colors, L2 = +ARROW, L3+ = all 5 (+STAR)
    const poolSize = getIndicatorPoolSize();
    let nextRule = Math.floor(Math.random() * poolSize);
    if (forceNew && poolSize > 1) {
      while (nextRule === state.safeRuleIndex) {
        nextRule = Math.floor(Math.random() * poolSize);
      }
    }
    state.safeRuleIndex = nextRule;
    assignPortalIndicators(poolSize);

    // Indicators rotate faster as the level increases
    const duration = state.level === 1 ? 16 : Math.max(2.2, 6.2 - state.level * 0.65);
    state.ruleTimer = duration;
    state.ruleDuration = duration;
    state.ruleFlash = 1;
  }

  function isPortalSafe(portal) {
    const matches = state.powerBoost
      ? getIndicatorColor(portal.indicatorIndex) === INDICATOR_TYPES[state.safeRuleIndex].color
      : portal.indicatorIndex === state.safeRuleIndex;
    return state.gravityInverted ? !matches : matches;
  }

  function getIndicatorColor(indicatorIndex) {
    const colorIndex = state.powerBoost
      ? (indicatorIndex + 1) % getIndicatorPoolSize()
      : indicatorIndex;
    return INDICATOR_TYPES[colorIndex].color;
  }

  function triggerPowerSwitch() {
    if (!isPlaying() || state.level < 2) return;
    if (!spendEnergy(ENV_SWITCH_ENERGY_COST)) return;
    state.powerBoost = !state.powerBoost;
    assignPortalIndicators();
    state.ruleFlash = 1;
    playSafeSound();
    emitBurst(envSwitches[0].x, envSwitches[0].y, "#2de2e6", 18, 120);
    floatingTexts.push({
      x: envSwitches[0].x,
      y: envSwitches[0].y - 24,
      text: `POWER: COLORS SHIFTED! (-${ENV_SWITCH_ENERGY_COST} EN)`,
      color: "#2de2e6",
      life: 0.9,
    });
  }

  function triggerGravitySwitch() {
    if (!isPlaying() || state.level < 2) return;
    if (!spendEnergy(ENV_SWITCH_ENERGY_COST)) return;
    state.gravityInverted = !state.gravityInverted;
    state.ruleFlash = 1;
    playSafeSound();
    emitBurst(envSwitches[1].x, envSwitches[1].y, "#a78bfa", 18, 120);
    floatingTexts.push({
      x: envSwitches[1].x,
      y: envSwitches[1].y - 24,
      text: `GRAVITY: ${state.gravityInverted ? "INVERTED" : "NORMAL"} (-${ENV_SWITCH_ENERGY_COST} EN)`,
      color: "#a78bfa",
      life: 0.95,
    });
  }

  function selectPortal(index) {
    if (!isPlaying()) return;
    const target = portals[index];
    if (!target) return;

    const prevPortal = portals[state.activePortalIndex];
    const rule = INDICATOR_TYPES[state.safeRuleIndex];
    const isSafe = isPortalSafe(target);
    if (isSafe) state.successfulSelections += 1;
    else state.incorrectSelections += 1;

    state.activePortalIndex = index;
    state.warpCooldown = 0.2;

    // Align ship with the selected wormhole on the left lane
    ship.y = target.y;
    ship.vy *= 0.25;
    ship.invuln = Math.max(ship.invuln, 0.25);

    // Visual ripple ring
    selectionRipples.push({
      x: target.x,
      y: target.y,
      r: target.radius * 0.85,
      maxR: target.radius * 2.2,
      color: isSafe ? "#34d399" : "#fb7185",
      life: 0.45,
      maxLife: 0.45,
    });

    if (isSafe) {
      const bonus = 25 * state.level;
      state.score += bonus;
      state.energy = Math.min(state.maxEnergy, state.energy + 12);
      state.safeFlash = 0.45;
      state.shake = 3.5;
      playSafeSound();
      travelBeams.push({
        x1: ship.x + 16,
        y1: ship.y,
        x2: target.x,
        y2: target.y,
        color: "#34d399",
        life: 0.35,
        maxLife: 0.35,
      });
      emitBurst(target.x, target.y, "#34d399", 24, 165);
      if (prevPortal.id !== target.id) {
        emitBurst(ship.x, ship.y, target.color, 14, 115);
      }
      floatingTexts.push({
        x: target.x,
        y: target.y - target.radius - 16,
        text: `SAFE! +${bonus} · NEW RULE`,
        color: "#34d399",
        life: 0.9,
      });

      if (state.level === 1) {
        state.level1SafeCount += 1;
        if (state.level1SafeCount >= LEVEL1_SAFE_TARGET) {
          state.score += 100;
          state.mode = "level1Victory";
          emitBurst(470, H / 2, "#ffbe3b", 40, 220);
          overlayTitle.textContent = "LEVEL 1 COMPLETE!";
          overlayText.textContent = `Score: ${state.score}  •  Completion Time: ${state.level1Elapsed.toFixed(1)}s. You mastered the basic wormhole rules!`;
          startBtn.textContent = "Continue to Level 2";
          overlay.classList.add("visible");
          updateBadgeHighlight();
          syncHUD();
          return;
        }
      }

      if (state.level === 2 && recordLevel2SafeSelection()) {
        updateBadgeHighlight();
        return;
      }

      // Dynamically change the safety rule after every successful selection
      shuffleRuleAndIndicators(true);
    } else {
      state.hitFlash = 0.55;
      state.shake = 8;
      playWarningSound();
      emitBurst(target.x, target.y, "#fb7185", 20, 145);
      floatingTexts.push({
        x: target.x,
        y: target.y - target.radius - 16,
        text: `${state.gravityInverted ? "AVOID" : "NEED"} ${
          state.powerBoost ? `COLOR ${rule.label}` : `${rule.glyph} ${rule.label}`
        }! (-${WRONG_SELECTION_ENERGY_COST} EN)`,
        color: "#fb7185",
        life: 0.9,
      });
      if (!spendEnergy(WRONG_SELECTION_ENERGY_COST)) {
        updateBadgeHighlight();
        return;
      }
    }

    updateBadgeHighlight();
    syncHUD();
  }

  function updateBadgeHighlight() {
    const badges = document.querySelectorAll(".footer-hint .badge");
    badges.forEach((b, i) => {
      b.classList.toggle("selected", i === state.activePortalIndex);
    });
  }

  function warpToPortal(index) {
    selectPortal(index);
  }

  function switchNextPortal() {
    warpToPortal((state.activePortalIndex + 1) % portals.length);
  }

  function gameOver(reason) {
    state.mode = "gameOver";
    overlayTitle.textContent = reason === "time" ? "TIME UP" : "OUT OF ENERGY";
    overlayText.textContent = `Score: ${state.score}  •  Level ${state.level} reached. Ready to launch again?`;
    startBtn.textContent = "Play Again";
    overlay.classList.add("visible");
  }

  function recordLevel2SafeSelection() {
    state.level2SafeCount += 1;
    if (state.level2SafeCount < LEVEL2_SAFE_TARGET) return false;

    state.mode = "gameVictory";
    overlayTitle.textContent = "LEVEL 2 COMPLETE!";
    overlayText.textContent = `Score: ${state.score}  •  Safe selections: ${LEVEL2_SAFE_TARGET}/${LEVEL2_SAFE_TARGET}. You mastered the changing indicators and energy switches!`;
    startBtn.textContent = "Play Again";
    overlay.classList.add("visible");
    syncHUD();
    return true;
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
    if (state.safeFlash > 0) state.safeFlash = Math.max(0, state.safeFlash - dt * 2.4);
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 24);
    if (state.ruleFlash > 0) state.ruleFlash = Math.max(0, state.ruleFlash - dt * 2.2);

    for (let i = travelBeams.length - 1; i >= 0; i--) {
      travelBeams[i].life -= dt;
      if (travelBeams[i].life <= 0) travelBeams.splice(i, 1);
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.96;
      pt.vy *= 0.96;
      pt.life -= dt;
      if (pt.life <= 0) particles.splice(i, 1);
    }

    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      const ft = floatingTexts[i];
      ft.y -= 28 * dt;
      ft.life -= dt;
      if (ft.life <= 0) floatingTexts.splice(i, 1);
    }

    for (let i = selectionRipples.length - 1; i >= 0; i--) {
      const rp = selectionRipples[i];
      rp.life -= dt;
      const t = 1 - Math.max(0, rp.life / rp.maxLife);
      rp.r = portals[state.activePortalIndex].radius * 0.85 + (rp.maxR - portals[state.activePortalIndex].radius * 0.85) * t;
      if (rp.life <= 0) selectionRipples.splice(i, 1);
    }

    if (!isPlaying()) return;

    state.elapsedTime += dt;

    // Countdown timer
    state.timeLeft = Math.max(0, state.timeLeft - dt);
    if (state.level === 1) {
      state.level1Elapsed += dt;
    }
    if (state.timeLeft <= 0) {
      syncHUD();
      gameOver("time");
      return;
    }

    // Rotate safety rule & portal indicators periodically
    state.ruleTimer -= dt;
    if (state.ruleTimer <= 0) {
      shuffleRuleAndIndicators();
    }

    // Slow passive energy regeneration
    state.energy = Math.min(state.maxEnergy, state.energy + dt * 2.2);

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
      const thrust = 800;
      ship.vx += ax * thrust * dt;
      ship.vy += ay * thrust * dt;
      ship.angle = Math.atan2(ay, ax);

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

    // Keep ship inside full arena so it can fly into the wormholes
    ship.x = Math.max(30, Math.min(W - 30, ship.x));
    ship.y = Math.max(26, Math.min(H - 26, ship.y));

    if (ship.invuln > 0) ship.invuln = Math.max(0, ship.invuln - dt);

    // Spaceship-to-portal collision detection
    let level2Complete = false;
    if (state.warpCooldown <= 0) {
      for (const p of portals) {
        const dist = Math.hypot(ship.x - p.x, ship.y - p.y);
        if (dist < ship.radius + p.radius * 0.82) {
          const isNew = p.id !== state.activePortalIndex;
          state.activePortalIndex = p.id;
          state.warpCooldown = 0.55;
          state.shake = 6;
          ship.invuln = Math.max(ship.invuln, 0.45);

          const isSafe = isPortalSafe(p);
          if (isSafe) state.successfulSelections += 1;
          else state.incorrectSelections += 1;
          const bonus = isSafe ? 35 * state.level : 0;

          if (isSafe) {
            state.score += bonus;
            state.energy = Math.min(state.maxEnergy, state.energy + 20);
            emitBurst(p.x, p.y, "#34d399", 28, 180);
            floatingTexts.push({
              x: p.x - 52,
              y: p.y - 20,
              text: `SAFE! +${bonus}`,
              color: "#34d399",
              life: 0.95,
            });
            if (state.level === 2) {
              level2Complete = recordLevel2SafeSelection();
            }
          } else {
            state.hitFlash = 0.55;
            state.shake = 10;
            emitBurst(p.x, p.y, "#fb7185", 26, 170);
            floatingTexts.push({
              x: p.x - 52,
              y: p.y - 20,
              text: `UNSAFE! -${PORTAL_COLLISION_ENERGY_COST} EN`,
              color: "#fb7185",
              life: 0.95,
            });
            if (!spendEnergy(PORTAL_COLLISION_ENERGY_COST)) return;
          }

          if (!level2Complete) shuffleRuleAndIndicators(true);

          // Warp ship back to left launch zone aligned with the entered portal
          ship.x = 115;
          ship.y = p.y;
          ship.vx = 180;
          ship.vy = 0;
          ship.angle = 0;
          emitBurst(ship.x, ship.y, p.color, 20, 140);
          if (level2Complete) {
            updateBadgeHighlight();
            return;
          }
          break;
        }
      }
    }

    // Collect star shards
    for (let i = orbs.length - 1; i >= 0; i--) {
      const o = orbs[i];
      o.pulse += dt * 4;
      if (Math.hypot(ship.x - o.x, ship.y - o.y) < ship.radius + o.r + 7) {
        emitBurst(o.x, o.y, o.color, 14, 100);
        orbs.splice(i, 1);
        state.score += 10 * state.level;
        state.energy = Math.min(state.maxEnergy, state.energy + 12);

        spawnOrb();
      }
    }

    // Animated plasma hazards in Level 2+
    if (state.level >= 2) {
      hazardTimer += dt;
      if (hazardTimer > Math.max(2.6, 4.8 - state.level * 0.4) && hazards.length < 2) {
        hazardTimer = 0;
        const y = 110 + Math.random() * (H - 220);
        hazards.push({
          y,
          vy: (Math.random() < 0.5 ? 1 : -1) * (22 + Math.random() * 18),
          width: 480,
          x: 230,
          life: 3.4,
          maxLife: 3.4,
          active: false,
        });
      }

      for (let i = hazards.length - 1; i >= 0; i--) {
        const hz = hazards[i];
        hz.life -= dt;
        hz.y += hz.vy * dt;
        if (hz.y < 95 || hz.y > H - 70) hz.vy *= -1;
        hz.active = hz.life < hz.maxLife - 0.9;

        if (
          hz.active &&
          ship.invuln <= 0 &&
          ship.x > hz.x &&
          ship.x < hz.x + hz.width &&
          Math.abs(ship.y - hz.y) < ship.radius + 7
        ) {
          state.energy = Math.max(0, state.energy - 18);
          state.hitFlash = 0.5;
          state.shake = 9;
          ship.invuln = 0.9;
          playWarningSound();
          emitBurst(ship.x, ship.y, "#ff4fd8", 18, 145);
          if (state.energy <= 0) {
            syncHUD();
            gameOver("energy");
            return;
          }
        }

        if (hz.life <= 0) hazards.splice(i, 1);
      }
    }

    // Level 1 tutorial has fewer, slower asteroids
    spawnTimer += dt;
    const targetAsteroids = state.level === 1 ? 2 : Math.min(8, 3 + state.level);
    const spawnInterval = state.level === 1 ? 2.8 : Math.max(0.75, 1.6 - state.level * 0.12);
    if (spawnTimer > spawnInterval && asteroids.length < targetAsteroids) {
      spawnTimer = 0;
      spawnAsteroid();
    }

    for (let i = asteroids.length - 1; i >= 0; i--) {
      const a = asteroids[i];
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      a.rot += a.rotSpeed * dt;

      if (a.y < -60 || a.y > H + 60 || a.x < -60 || a.x > W + 60) {
        asteroids.splice(i, 1);
        spawnAsteroid();
        continue;
      }

      if (
        ship.invuln <= 0 &&
        Math.hypot(ship.x - a.x, ship.y - a.y) < ship.radius + a.r - 4
      ) {
        state.energy = Math.max(0, state.energy - 25);
        state.hitFlash = 0.65;
        state.shake = 10;
        ship.invuln = 1.0;
        emitBurst(ship.x, ship.y, "#ff6b6b", 22, 160);
        asteroids.splice(i, 1);
        spawnAsteroid();

        if (state.energy <= 0) {
          syncHUD();
          gameOver("energy");
          return;
        }
      }
    }

    syncHUD();
  }

  function drawZoneGuides() {
    ctx.save();
    // Subtle vertical dividers marking Left (Ship), Center (Space Arena), Right (Wormholes)
    ctx.setLineDash([4, 8]);
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(150, 190, 255, 0.14)";

    ctx.beginPath();
    ctx.moveTo(195, 24);
    ctx.lineTo(195, H - 24);
    ctx.moveTo(745, 24);
    ctx.lineTo(745, H - 24);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.font = "600 10px 'Segoe UI', sans-serif";
    ctx.fillStyle = "rgba(180, 205, 255, 0.35)";
    ctx.textAlign = "center";
    ctx.fillText("LAUNCH ZONE", 98, 28);
    ctx.fillText("CENTRAL SPACE AREA", 470, 28);
    ctx.fillText("WORMHOLES", 845, 28);

    // Subtle horizontal beam from active portal to ship's lane
    const active = portals[state.activePortalIndex];
    ctx.strokeStyle = active.glow;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 8]);
    ctx.lineDashOffset = -state.time * 40;
    ctx.beginPath();
    ctx.moveTo(ship.x + 18, ship.y);
    ctx.lineTo(active.x - active.radius, active.y);
    ctx.stroke();
    ctx.restore();
  }

  function drawBackground() {
    const bg = ctx.createRadialGradient(W * 0.48, H * 0.5, 40, W * 0.5, H * 0.5, W * 0.72);
    bg.addColorStop(0, "#101b3d");
    bg.addColorStop(0.55, "#070c1f");
    bg.addColorStop(1, "#03050d");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle nebulae behind the right-side wormholes
    for (const p of portals) {
      const n = ctx.createRadialGradient(p.x, p.y, 10, p.x, p.y, 170);
      n.addColorStop(0, p.glow.replace("0.45", "0.14"));
      n.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = n;
      ctx.fillRect(0, 0, W, H);
    }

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
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.r * 1.65, p.r * 0.36, 0, Math.PI, Math.PI * 2);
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
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.r * 1.65, p.r * 0.36, 0, 0, Math.PI);
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
    }
  }

  function drawTutorialCard() {
    if (state.mode !== "level1") return;
    const rule = INDICATOR_TYPES[state.safeRuleIndex];
    const cx = 470;
    const cy = H - 46;
    ctx.save();
    ctx.fillStyle = "rgba(8, 16, 38, 0.88)";
    ctx.strokeStyle = "rgba(52, 211, 153, 0.55)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(cx - 255, cy - 22, 510, 44, 12);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "700 11px 'Segoe UI', sans-serif";
    ctx.fillStyle = "#34d399";
    ctx.fillText(`TUTORIAL · LEVEL 1  (${state.level1SafeCount} / ${LEVEL1_SAFE_TARGET} SAFE)`, cx, cy - 8);

    ctx.font = "600 11.5px 'Segoe UI', sans-serif";
    ctx.fillStyle = "#e8eeff";
    ctx.fillText(
      `Find the wormhole showing ${rule.glyph} ${rule.label}, then click it or press 1, 2, or 3!`,
      cx,
      cy + 9
    );
    ctx.restore();
  }

  function drawPortals() {
    for (const p of portals) {
      const isActive = p.id === state.activePortalIndex;
      const pulse = 1 + Math.sin(state.time * 3.2 + p.id * 2) * 0.06;
      const r = p.radius * pulse;
      const sprite = portalSprites[p.id];

      ctx.save();
      ctx.translate(p.x, p.y);

      // Draw pre-rendered glowing circular portal sprite (brighter in Level 2+)
      const drawSize = sprite.width * pulse * (state.level >= 2 ? 1.1 : 1);
      if (state.level >= 2) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = 0.25 + 0.1 * Math.sin(state.time * 6 + p.id);
        ctx.drawImage(sprite, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
        ctx.restore();
      }
      ctx.drawImage(sprite, -drawSize / 2, -drawSize / 2, drawSize, drawSize);

      // Unique per-portal animation
      ctx.save();
      if (p.style === "spiral") {
        // Portal 1 (Alpha): Rotating spiral arcs
        ctx.rotate(p.angle);
        ctx.strokeStyle = p.accent;
        ctx.lineWidth = isActive ? 3.5 : 2.4;
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.arc(0, 0, r * (0.48 + i * 0.2), i * 1.15, i * 1.15 + Math.PI * 1.15);
          ctx.stroke();
        }
      } else if (p.style === "petals") {
        // Portal 2 (Beta): Counter-rotating radial wave petals
        ctx.rotate(p.angle);
        ctx.strokeStyle = p.accent;
        ctx.lineWidth = isActive ? 3 : 2.2;
        for (let i = 0; i < 6; i++) {
          ctx.save();
          ctx.rotate((i / 6) * Math.PI * 2);
          ctx.beginPath();
          ctx.ellipse(r * 0.56, 0, r * 0.22, r * 0.1, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      } else {
        // Portal 3 (Gamma): Orbiting energy sparks + dashed shimmer ring
        ctx.rotate(p.angle);
        ctx.strokeStyle = p.accent;
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = p.accent;
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * r * 0.88, Math.sin(a) * r * 0.88, 3.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      // Identification number badge in the center of the portal
      ctx.fillStyle = "rgba(4, 7, 18, 0.82)";
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.font = "800 15px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#ffffff";
      ctx.fillText(p.number, 0, 1);
      ctx.textBaseline = "alphabetic";

      if (isActive) {
        ctx.save();
        ctx.rotate(-state.time * 1.4);
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2.5;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 12;
        ctx.setLineDash([7, 6]);
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.24, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      ctx.font = "700 11px 'Segoe UI', sans-serif";
      ctx.fillStyle = p.color;
      ctx.fillText(isActive ? `${p.name} · SELECTED` : p.name, 0, r + 18);

      // Changing indicator badge above each wormhole
      const ind = INDICATOR_TYPES[p.indicatorIndex];
      const isSafe = isPortalSafe(p);
      const indicatorColor = getIndicatorColor(p.indicatorIndex);
      const by = -r - 22;
      ctx.fillStyle = "rgba(4, 7, 18, 0.88)";
      ctx.strokeStyle = isSafe ? "#34d399" : indicatorColor;
      ctx.lineWidth = isSafe ? 2.2 : 1.5;
      ctx.beginPath();
      ctx.roundRect(-36, by - 11, 72, 22, 11);
      ctx.fill();
      ctx.stroke();

      ctx.font = "700 11px 'Segoe UI', sans-serif";
      ctx.fillStyle = indicatorColor;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`${ind.glyph} ${ind.label}`, 0, by + 0.5);
      ctx.textBaseline = "alphabetic";

      // In Level 1 tutorial, add a gentle pulsing green hint ring on the safe wormhole
      if (state.level === 1 && isSafe) {
        const hintPulse = 1 + Math.sin(state.time * 5) * 0.08;
        ctx.save();
        ctx.strokeStyle = "rgba(52, 211, 153, 0.75)";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.38 * hintPulse, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
    }
  }

  function drawTutorialCard() {
    if (state.mode !== "level1") return;
    const rule = INDICATOR_TYPES[state.safeRuleIndex];
    const cx = 470;
    const cy = H - 46;
    ctx.save();
    ctx.fillStyle = "rgba(8, 16, 38, 0.88)";
    ctx.strokeStyle = "rgba(52, 211, 153, 0.55)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(cx - 255, cy - 22, 510, 44, 12);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "700 11px 'Segoe UI', sans-serif";
    ctx.fillStyle = "#34d399";
    ctx.fillText(`TUTORIAL · LEVEL 1  (${state.level1SafeCount} / ${LEVEL1_SAFE_TARGET} SAFE)`, cx, cy - 8);

    ctx.font = "600 11.5px 'Segoe UI', sans-serif";
    ctx.fillStyle = "#e8eeff";
    ctx.fillText(
      `Find the wormhole showing ${rule.glyph} ${rule.label}, then click it or press 1, 2, or 3!`,
      cx,
      cy + 9
    );
    ctx.restore();
  }

  function drawSafetyRuleBanner() {
    const rule = INDICATOR_TYPES[state.safeRuleIndex];
    const cx = 470;
    const cy = 62;
    const scale = 1 + state.ruleFlash * 0.08;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    ctx.fillStyle = state.ruleFlash > 0.1 ? "rgba(18, 30, 62, 0.96)" : "rgba(8, 14, 34, 0.88)";
    ctx.strokeStyle = state.ruleFlash > 0.25 ? "#ffffff" : rule.color;
    ctx.lineWidth = state.ruleFlash > 0.25 ? 3 : 2;
    ctx.shadowColor = rule.color;
    ctx.shadowBlur = 14 + state.ruleFlash * 16;
    ctx.beginPath();
    ctx.roundRect(-165, -20, 330, 40, 20);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.font = "700 12px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#e8eeff";
    let instruction;
    if (state.powerBoost) {
      instruction = `POWER${state.gravityInverted ? " + GRAVITY" : ""}: ${
        state.gravityInverted ? "AVOID COLOR" : "MATCH COLOR TO"
      } ${rule.label}`;
    } else if (state.gravityInverted) {
      instruction = `GRAVITY: AVOID ${rule.glyph} ${rule.label}`;
    } else {
      const prefix = state.ruleFlash > 0.2 ? "NEW RULE:  " : "SAFE RULE:  ";
      instruction = `${prefix}${rule.glyph} ${rule.label}  (match to survive)`;
    }
    ctx.fillText(instruction, 0, -1);

    // Subtle countdown progress bar showing how quickly indicators will rotate
    const ratio = Math.max(0, Math.min(1, state.ruleTimer / Math.max(0.1, state.ruleDuration)));
    ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
    ctx.fillRect(-135, 12, 270, 3);
    ctx.fillStyle = ratio < 0.3 ? "#fb7185" : rule.color;
    ctx.fillRect(-135, 12, 270 * ratio, 3);
    ctx.restore();
  }

  function drawSelectionRipples() {
    ctx.save();
    for (const rp of selectionRipples) {
      ctx.globalAlpha = Math.max(0, rp.life / rp.maxLife);
      ctx.strokeStyle = rp.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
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

  function drawTutorialCard() {
    if (state.mode !== "level1") return;
    const rule = INDICATOR_TYPES[state.safeRuleIndex];
    const cx = 470;
    const cy = H - 46;
    ctx.save();
    ctx.fillStyle = "rgba(8, 16, 38, 0.88)";
    ctx.strokeStyle = "rgba(52, 211, 153, 0.55)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(cx - 255, cy - 22, 510, 44, 12);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "700 11px 'Segoe UI', sans-serif";
    ctx.fillStyle = "#34d399";
    ctx.fillText(`TUTORIAL · LEVEL 1  (${state.level1SafeCount} / ${LEVEL1_SAFE_TARGET} SAFE)`, cx, cy - 8);

    ctx.font = "600 11.5px 'Segoe UI', sans-serif";
    ctx.fillStyle = "#e8eeff";
    ctx.fillText(
      `Find the wormhole showing ${rule.glyph} ${rule.label}, then click it or press 1, 2, or 3!`,
      cx,
      cy + 9
    );
    ctx.restore();
  }

  function drawHazardsAndEnvIndicators() {
    if (state.level < 2) return;

    // Animated plasma sweep hazards
    for (const hz of hazards) {
      ctx.save();
      if (!hz.active) {
        // Telegraph warning line
        ctx.strokeStyle = "rgba(255, 190, 59, 0.55)";
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 8]);
        ctx.beginPath();
        ctx.moveTo(hz.x, hz.y);
        ctx.lineTo(hz.x + hz.width, hz.y);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        // Active plasma beam
        ctx.strokeStyle = "#ff4fd8";
        ctx.lineWidth = 8;
        ctx.shadowColor = "#ff4fd8";
        ctx.shadowBlur = 18;
        ctx.globalAlpha = 0.75 + 0.2 * Math.sin(state.time * 24);
        ctx.beginPath();
        ctx.moveTo(hz.x, hz.y);
        ctx.lineTo(hz.x + hz.width, hz.y);
        ctx.stroke();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }
      ctx.restore();
    }

    // Environmental switch indicator chevrons along the central arena borders
    const rule = INDICATOR_TYPES[state.safeRuleIndex];
    const pulse = 0.35 + 0.45 * Math.sin(state.time * 5) + state.ruleFlash * 0.4;
    ctx.save();
    ctx.globalAlpha = Math.min(1, pulse);
    ctx.fillStyle = rule.color;
    ctx.font = "700 13px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`»  ${rule.glyph}  »`, 220, H - 18);
    ctx.fillText(`«  ${rule.glyph}  «`, 720, H - 18);
    ctx.restore();

    // Secondary clickable switches: Power (P) & Gravity (G)
    for (const sw of envSwitches) {
      const isOn = sw.id === "power" ? state.powerBoost : state.gravityInverted;
      ctx.save();
      ctx.fillStyle = isOn ? "rgba(25, 38, 72, 0.96)" : "rgba(8, 14, 34, 0.85)";
      ctx.strokeStyle = isOn ? "#ffffff" : sw.color;
      ctx.lineWidth = isOn ? 2.2 : 1.5;
      ctx.shadowColor = sw.color;
      ctx.shadowBlur = isOn ? 14 : 6;
      ctx.beginPath();
      ctx.roundRect(sw.x - sw.w / 2, sw.y - sw.h / 2, sw.w, sw.h, 8);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.font = "700 10.5px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = isOn ? "#ffffff" : sw.color;
      const status =
        sw.id === "gravity"
          ? state.gravityInverted
            ? " [INV]"
            : " [NRM]"
          : state.powerBoost
          ? " [ON]"
          : " [OFF]";
      ctx.fillText(`${sw.key} · ${sw.label} (-${ENV_SWITCH_ENERGY_COST} EN)${status}`, sw.x, sw.y + 0.5);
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

  function drawTutorialCard() {
    if (state.mode !== "level1") return;
    const rule = INDICATOR_TYPES[state.safeRuleIndex];
    const cx = 470;
    const cy = H - 46;
    ctx.save();
    ctx.fillStyle = "rgba(8, 16, 38, 0.88)";
    ctx.strokeStyle = "rgba(52, 211, 153, 0.55)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(cx - 255, cy - 22, 510, 44, 12);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "700 11px 'Segoe UI', sans-serif";
    ctx.fillStyle = "#34d399";
    ctx.fillText(`TUTORIAL · LEVEL 1  (${state.level1SafeCount} / ${LEVEL1_SAFE_TARGET} SAFE)`, cx, cy - 8);

    ctx.font = "600 11.5px 'Segoe UI', sans-serif";
    ctx.fillStyle = "#e8eeff";
    ctx.fillText(
      `Find the wormhole showing ${rule.glyph} ${rule.label}, then click it or press 1, 2, or 3!`,
      cx,
      cy + 9
    );
    ctx.restore();
  }

  function drawShip() {
    if (ship.invuln > 0 && Math.floor(state.time * 16) % 2 === 0) return;

    ctx.save();
    ctx.translate(ship.x, ship.y);
    ctx.rotate(ship.angle);

    ctx.fillStyle = "rgba(45, 226, 230, 0.7)";
    ctx.beginPath();
    ctx.moveTo(-14, -5);
    ctx.lineTo(-24 - Math.random() * 6, 0);
    ctx.lineTo(-14, 5);
    ctx.closePath();
    ctx.fill();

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

  function drawFloatingTexts() {
    ctx.save();
    ctx.font = "700 14px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    for (const ft of floatingTexts) {
      ctx.globalAlpha = Math.max(0, ft.life / 0.9);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function render() {
    ctx.save();
    if (state.shake > 0) {
      const dx = (Math.random() - 0.5) * state.shake;
      const dy = (Math.random() - 0.5) * state.shake;
      ctx.translate(dx, dy);
    }

    drawBackground();
    drawZoneGuides();
    drawSafetyRuleBanner();
    drawPortals();
    drawSelectionRipples();
    for (const bm of travelBeams) {
      const alpha = Math.max(0, bm.life / bm.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = bm.color;
      ctx.lineWidth = 10 * alpha;
      ctx.shadowColor = bm.color;
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.moveTo(bm.x1, bm.y1);
      ctx.lineTo(bm.x2, bm.y2);
      ctx.stroke();
      ctx.restore();
    }
    drawOrbs();
    drawHazardsAndEnvIndicators();
    drawAsteroids();
    drawParticles();
    drawShip();
    drawTutorialCard();
    drawFloatingTexts();

    if (state.safeFlash > 0) {
      ctx.fillStyle = `rgba(52, 211, 153, ${state.safeFlash * 0.28})`;
      ctx.fillRect(0, 0, W, H);
    }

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

    if (isPlaying()) {
      if (e.code === "Space") switchNextPortal();
      else if (e.code === "Digit1") warpToPortal(0);
      else if (e.code === "Digit2") warpToPortal(1);
      else if (e.code === "Digit3") warpToPortal(2);
      else if (e.code === "KeyP" && !e.repeat) triggerPowerSwitch();
      else if (e.code === "KeyG" && !e.repeat) triggerGravitySwitch();
    } else if (e.code === "Enter" || e.code === "Space") {
      handleOverlayAction();
    }
  });

  window.addEventListener("keyup", (e) => {
    keys.delete(e.code);
  });

  canvas.addEventListener("click", (e) => {
    if (!isPlaying()) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = W / rect.width;
    const scaleY = H / rect.height;
    const mx = (e.clientX - rect.left) * scaleX;
    const my = (e.clientY - rect.top) * scaleY;

    if (state.level >= 2) {
      for (const sw of envSwitches) {
        if (
          mx >= sw.x - sw.w / 2 &&
          mx <= sw.x + sw.w / 2 &&
          my >= sw.y - sw.h / 2 &&
          my <= sw.y + sw.h / 2
        ) {
          if (sw.id === "power") triggerPowerSwitch();
          else triggerGravitySwitch();
          return;
        }
      }
    }

    for (const p of portals) {
      if (Math.hypot(mx - p.x, my - p.y) <= p.radius * 1.35) {
        warpToPortal(p.id);
        return;
      }
    }
  });

  function startLevel2() {
    state.mode = "level2";
    state.level = 2;
    state.level2SafeCount = 0;
    state.timeLeft = Math.min(99, state.timeLeft + 15);
    state.energy = state.maxEnergy;
    ship.invuln = 1.0;
    shuffleRuleAndIndicators(true);
    floatingTexts.push({
      x: 470,
      y: H / 2 - 20,
      text: "LEVEL 2 UNLOCKED!",
      color: "#a78bfa",
      life: 1.2,
    });
    overlay.classList.remove("visible");
    syncHUD();
  }

  function handleOverlayAction() {
    if (state.mode === "level1Victory") {
      startLevel2();
    } else if (
      state.mode === "menu" ||
      state.mode === "gameVictory" ||
      state.mode === "gameOver"
    ) {
      resetGame();
    }
  }

  startBtn.addEventListener("click", () => {
    handleOverlayAction();
  });

  requestAnimationFrame(loop);
})();
