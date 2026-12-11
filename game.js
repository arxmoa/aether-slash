(() => {
  'use strict';

  const STORAGE_KEY = 'aether_slash_v1';
  const Audio = window.AetherAudio;
  const Upgrades = window.AetherUpgrades;
  const PWA = window.AetherPWA;
  const Share = window.AetherShare;

  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d', { alpha: false });

  const ui = {
    hud: document.getElementById('hud'),
    hudScore: document.getElementById('hud-score'),
    hudShields: document.getElementById('hud-shields'),
    hudWave: document.getElementById('hud-wave'),
    hudSeed: document.getElementById('hud-seed'),
    hudCombo: document.getElementById('hud-combo'),
    muteBtn: document.getElementById('mute-btn'),
    pauseBtn: document.getElementById('pause-btn'),
    bossBar: document.getElementById('boss-bar'),
    bossPhase: document.getElementById('boss-phase'),
    bossFill: document.getElementById('boss-fill'),
    overdriveBar: document.getElementById('overdrive-bar'),
    overdriveFill: document.getElementById('overdrive-fill'),
    overdriveLabel: document.getElementById('overdrive-label'),

    titleOverlay: document.getElementById('title-overlay'),
    challengeBanner: document.getElementById('challenge-banner'),
    challengeBannerText: document.getElementById('challenge-banner-text'),
    clearChallengeBtn: document.getElementById('clear-challenge-btn'),
    titleBestScore: document.getElementById('title-best-score'),
    titleBestWave: document.getElementById('title-best-wave'),
    startBtn: document.getElementById('start-btn'),
    aimModeBtn: document.getElementById('aim-mode-btn'),
    titleMuteBtn: document.getElementById('title-mute-btn'),

    upgradeOverlay: document.getElementById('upgrade-overlay'),
    upgradeEyebrow: document.getElementById('upgrade-eyebrow'),
    upgradeList: document.getElementById('upgrade-list'),

    pauseOverlay: document.getElementById('pause-overlay'),
    pauseSeedEyebrow: document.getElementById('pause-seed-eyebrow'),
    resumeBtn: document.getElementById('resume-btn'),
    pauseAimBtn: document.getElementById('pause-aim-btn'),
    pauseMuteBtn: document.getElementById('pause-mute-btn'),
    restartFromPauseBtn: document.getElementById('restart-from-pause-btn'),

    gameoverOverlay: document.getElementById('gameover-overlay'),
    gameoverEyebrow: document.getElementById('gameover-eyebrow'),
    finalScore: document.getElementById('final-score'),
    newBestBadge: document.getElementById('new-best-badge'),
    challengeResultBadge: document.getElementById('challenge-result-badge'),
    finalSeed: document.getElementById('final-seed'),
    finalWave: document.getElementById('final-wave'),
    finalCombo: document.getElementById('final-combo'),
    finalKills: document.getElementById('final-kills'),
    finalBuild: document.getElementById('final-build'),
    sharePosterBtn: document.getElementById('share-poster-btn'),
    copySeedBtn: document.getElementById('copy-seed-btn'),
    retryBtn: document.getElementById('retry-btn'),
    retrySameSeedBtn: document.getElementById('retry-same-seed-btn'),
    homeBtn: document.getElementById('home-btn'),
  };

  // Persistent meta
  let meta = loadMeta();
  Audio.setMuted(meta.muted);

  // Incoming ?seed= challenge state
  let activeChallenge = Share.parseChallengeParams();
  let lastRunSummary = null;

  function loadMeta() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return { bestScore: 0, bestWave: 0, bestCombo: 1, muted: false, aimMode: 'pull' };
      }
      const p = JSON.parse(raw);
      return {
        bestScore: Number(p.bestScore) || 0,
        bestWave: Number(p.bestWave) || 0,
        bestCombo: Number(p.bestCombo) || 1,
        muted: Boolean(p.muted),
        aimMode: p.aimMode === 'push' ? 'push' : 'pull',
      };
    } catch {
      return { bestScore: 0, bestWave: 0, bestCombo: 1, muted: false, aimMode: 'pull' };
    }
  }

  function saveMeta() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(meta));
    } catch {
      // ignore storage errors
    }
  }

  // Viewport & arena
  let W = window.innerWidth;
  let H = window.innerHeight;
  let DPR = Math.min(window.devicePixelRatio || 1, 2);
  const PAD = 16;

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(W * DPR);
    canvas.height = Math.floor(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  // Game State
  let mode = 'title'; // 'title' | 'playing' | 'upgrade' | 'paused' | 'gameover'
  let run = null;

  // Ambient title particles
  const ambientNodes = Array.from({ length: 22 }, () => ({
    x: Math.random() * W,
    y: Math.random() * H,
    vx: (Math.random() - 0.5) * 44,
    vy: (Math.random() - 0.5) * 44,
    r: 2 + Math.random() * 2.5,
    hue: Math.random() < 0.5 ? '#22d3ee' : '#f472b6',
  }));

  let ripples = [];
  let bgTime = 0;

  function addRipple(x, y, strength, maxRadius, color = '#22d3ee') {
    ripples.push({ x, y, radius: 4, maxRadius, strength, color, life: 1 });
    if (ripples.length > 9) ripples.shift();
  }

  function createRun(options = {}) {
    const seed = Share.sanitizeSeed(options.seed) || Share.generateSeed();
    const targetScore = Number(options.targetScore) > 0 ? Math.floor(options.targetScore) : 0;
    const isChallenge = Boolean(options.isChallenge);

    return {
      seed,
      targetScore,
      isChallenge,
      rng: Share.createRng(seed),

      score: 0,
      wave: 1,
      kills: 0,
      maxCombo: 1,
      combo: 0,
      comboTimer: 0,
      overdrive: 0,
      overdriveTimer: 0,
      dashesDone: 0,

      levels: {},
      baseDamage: 100,

      player: {
        x: W * 0.5,
        y: H * 0.65,
        vx: 0,
        vy: 0,
        angle: -Math.PI * 0.5,
        radius: 13,
        shields: 3,
        maxShields: 3,
        invulnTimer: 0.8,
        graceTimer: 0,
        focus: 1,
        dashTimer: 0,
        dashBouncesLeft: 0,
        dashBounceCount: 0,
        dashKills: 0,
        dashHitIds: new Set(),
        dashPath: [],
        trail: [],
      },

      aim: {
        active: false,
        pointerId: null,
        startX: 0,
        startY: 0,
        currX: 0,
        currY: 0,
        dx: 0,
        dy: 0,
        power: 0,
      },

      enemies: [],
      bullets: [],
      playerBolts: [],
      particles: [],
      slashes: [],
      echoes: [],
      vortices: [],
      boltsFx: [],
      rings: [],
      popups: [],

      spawnQueue: [],
      spawnTimer: 0,
      waveBannerTimer: 1.8,
      waveBannerText: 'WAVE 1',
      waveBannerSub: 'FIRST CONTACT',
      waveClearDelay: 0,

      hitstop: 0,
      shake: 0,
      flashAlpha: 0,
      flashColor: '#ffffff',
      nextEnemyId: 1,
    };
  }

  // Deterministic gameplay RNG shortcut
  function rng() {
    return run && run.rng ? run.rng() : Math.random();
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function distToSegmentSq(px, py, x1, y1, x2, y2) {
    const vx = x2 - x1;
    const vy = y2 - y1;
    const lenSq = vx * vx + vy * vy;
    if (lenSq < 0.0001) {
      const dx = px - x1;
      const dy = py - y1;
      return dx * dx + dy * dy;
    }
    const t = clamp(((px - x1) * vx + (py - y1) * vy) / lenSq, 0, 1);
    const cx = x1 + vx * t;
    const cy = y1 + vy * t;
    const dx = px - cx;
    const dy = py - cy;
    return dx * dx + dy * dy;
  }

  function getLv(id) {
    return (run && run.levels[id]) || 0;
  }

  function isOverdrive() {
    return run && run.overdriveTimer > 0;
  }

  function getSlashRadius() {
    const chronoLv = getLv('chrono');
    return 24 + chronoLv * 8 + (isOverdrive() ? 10 : 0);
  }

  function getDashDamage() {
    const p = run.player;
    const ricLv = getLv('ricochet');
    const bounceMult = 1 + p.dashBounceCount * (0.35 + ricLv * 0.1);
    const odMult = isOverdrive() ? 1.65 : 1;
    return run.baseDamage * bounceMult * odMult;
  }

  // Predictive trajectory with wall ricochets
  function computeTrajectory(originX, originY, dirX, dirY, power) {
    const ricLv = getLv('ricochet');
    const maxBounces = 1 + ricLv;
    const totalLen = (205 + power * 235) * (1 + ricLv * 0.14);

    const points = [{ x: originX, y: originY }];
    const bounceMarkers = [];

    let cx = originX;
    let cy = originY;
    let vx = dirX;
    let vy = dirY;
    let rem = totalLen;
    let bounces = 0;

    const minX = PAD + 13;
    const maxX = W - PAD - 13;
    const minY = PAD + 13;
    const maxY = H - PAD - 13;

    for (let iter = 0; iter <= maxBounces && rem > 1; iter++) {
      let tHit = rem;
      let hitAxis = null;

      if (vx > 0.0001) {
        const tx = (maxX - cx) / vx;
        if (tx < tHit) { tHit = tx; hitAxis = 'x'; }
      } else if (vx < -0.0001) {
        const tx = (minX - cx) / vx;
        if (tx < tHit) { tHit = tx; hitAxis = 'x'; }
      }

      if (vy > 0.0001) {
        const ty = (maxY - cy) / vy;
        if (ty < tHit) { tHit = ty; hitAxis = 'y'; }
      } else if (vy < -0.0001) {
        const ty = (minY - cy) / vy;
        if (ty < tHit) { tHit = ty; hitAxis = 'y'; }
      }

      tHit = Math.max(0, tHit);
      cx += vx * tHit;
      cy += vy * tHit;
      points.push({ x: cx, y: cy });
      rem -= tHit;

      if (!hitAxis || bounces >= maxBounces) break;
      bounceMarkers.push({ x: cx, y: cy });
      if (hitAxis === 'x') vx = -vx;
      else vy = -vy;
      bounces += 1;
    }

    return { points, bounceMarkers };
  }

  // Spawning & Wave design (deterministic with seeded rng)
  function startWave(waveNum) {
    run.wave = waveNum;
    run.spawnQueue = [];
    run.spawnTimer = 0.25;
    run.waveClearDelay = 0;
    run.bullets = [];

    const isBossWave = waveNum % 4 === 0;
    if (isBossWave) {
      run.waveBannerText = `WAVE ${waveNum} // BOSS`;
      run.waveBannerSub = 'APEX WARDEN APPROACHING';
      run.waveBannerTimer = 2.4;
      Audio.playBossWarn();
      spawnBoss(waveNum);
    } else {
      run.waveBannerText = `WAVE ${waveNum}`;
      run.waveBannerSub = waveNum === 1
        ? (run.isChallenge ? `CHALLENGE SEED #${run.seed}` : 'SLICE THEM ALL')
        : 'THREAT ESCALATING';
      run.waveBannerTimer = 1.6;

      const totalCount = Math.min(26, 5 + waveNum * 2 + Math.floor(waveNum * 0.6));
      for (let i = 0; i < totalCount; i++) {
        const r = rng();
        let type = 'drifter';
        if (waveNum >= 5 && r < 0.2) type = 'shielder';
        else if (waveNum >= 3 && r < 0.44) type = 'splitter';
        else if (waveNum >= 2 && r < 0.68) type = 'sniper';
        run.spawnQueue.push(type);
      }
    }

    updateHud();
  }

  function randomSpawnPos() {
    const px = run.player.x;
    const py = run.player.y;
    for (let tries = 0; tries < 18; tries++) {
      const margin = 42;
      const x = margin + rng() * (W - margin * 2);
      const y = 78 + rng() * (H - 135);
      if (Math.hypot(x - px, y - py) > Math.min(W, H) * 0.34) {
        return { x, y };
      }
    }
    return { x: W * 0.5, y: 110 };
  }

  function createEnemy(type, x, y, waveNum) {
    const hpScale = 1 + (waveNum - 1) * 0.14;
    const base = {
      id: run.nextEnemyId++,
      type,
      x,
      y,
      vx: 0,
      vy: 0,
      angle: rng() * Math.PI * 2,
      spawnAnim: 0.45,
      hitFlash: 0,
      shootTimer: 1.3 + rng() * 1.4,
      aiming: false,
      aimAngle: 0,
      charge: 0,
    };

    if (type === 'drifter') {
      return {
        ...base,
        radius: 15,
        hp: 85 * hpScale,
        maxHp: 85 * hpScale,
        speed: 82 + waveNum * 4.5,
        color: '#22d3ee',
        score: 100,
      };
    }
    if (type === 'sniper') {
      return {
        ...base,
        radius: 16,
        hp: 95 * hpScale,
        maxHp: 95 * hpScale,
        speed: 55 + waveNum * 3,
        color: '#fbbf24',
        score: 160,
        shootTimer: 1.1 + rng() * 1.2,
      };
    }
    if (type === 'splitter') {
      return {
        ...base,
        radius: 19,
        hp: 115 * hpScale,
        maxHp: 115 * hpScale,
        speed: 68 + waveNum * 3.5,
        color: '#f472b6',
        score: 190,
      };
    }
    if (type === 'shard') {
      return {
        ...base,
        spawnAnim: 0.12,
        radius: 10,
        hp: 45 * hpScale,
        maxHp: 45 * hpScale,
        speed: 132 + waveNum * 5,
        color: '#f9a8d4',
        score: 65,
      };
    }
    return {
      ...base,
      radius: 18,
      hp: 155 * hpScale,
      maxHp: 155 * hpScale,
      speed: 64 + waveNum * 3,
      color: '#34d399',
      shieldAngle: rng() * Math.PI * 2,
      score: 220,
    };
  }

  function spawnBoss(waveNum) {
    const tier = Math.max(1, Math.floor(waveNum / 4));
    const maxHp = 620 + (tier - 1) * 340;
    const boss = {
      id: run.nextEnemyId++,
      type: 'boss',
      tier,
      x: W * 0.5,
      y: Math.max(130, H * 0.25),
      vx: 0,
      vy: 0,
      radius: 36,
      hp: maxHp,
      maxHp,
      speed: 54 + tier * 8,
      color: '#fb7185',
      angle: 0,
      shieldAngle: 0,
      spawnAnim: 0.9,
      hitFlash: 0,
      patternTimer: 1.6,
      patternStep: 0,
      score: 1500 * tier,
    };
    run.enemies.push(boss);
    addRipple(boss.x, boss.y, 26, 260, '#fb7185');
  }

  // Visual FX Helpers (cosmetic Math.random is fine)
  function spawnParticles(x, y, color, count, speedMin = 60, speedMax = 260) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = speedMin + Math.random() * (speedMax - speedMin);
      run.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: 1.8 + Math.random() * 2.8,
        color,
        life: 0.35 + Math.random() * 0.4,
        maxLife: 0.75,
      });
    }
  }

  function addSlashFx(x, y, angle, color, length = 62) {
    run.slashes.push({ x, y, angle, color, length, life: 0.22, maxLife: 0.22 });
  }

  function addRingFx(x, y, maxR, color, lineWidth = 3) {
    run.rings.push({ x, y, r: 8, maxR, color, lineWidth, life: 0.34, maxLife: 0.34 });
  }

  function addPopup(x, y, text, color = '#f8fafc', size = 14) {
    run.popups.push({ x, y, vy: -48, text, color, size, life: 0.85, maxLife: 0.85 });
  }

  function addOverdrive(amount) {
    if (isOverdrive()) return;
    run.overdrive = clamp(run.overdrive + amount, 0, 100);
    if (run.overdrive >= 100) {
      run.overdrive = 100;
      run.overdriveTimer = 6.2;
      run.player.focus = 1;
      run.flashAlpha = 0.28;
      run.flashColor = '#fbbf24';
      run.shake = Math.max(run.shake, 11);
      addRingFx(run.player.x, run.player.y, 220, '#fbbf24', 5);
      addRipple(run.player.x, run.player.y, 26, 280, '#fbbf24');
      addPopup(run.player.x, run.player.y - 28, 'OVERDRIVE!', '#fde047', 18);
      Audio.playOverdrive();
    }
  }

  function damageEnemy(enemy, amount, hitAngle, source = 'dash') {
    if (enemy.hp <= 0) return false;

    if (enemy.type === 'shielder' && source === 'dash' && !isOverdrive()) {
      const incomingAngle = Math.atan2(run.player.y - enemy.y, run.player.x - enemy.x);
      let diff = Math.abs(incomingAngle - enemy.shieldAngle) % (Math.PI * 2);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff < 1.08) {
        Audio.playBounce();
        addRingFx(enemy.x, enemy.y, 44, '#34d399', 3);
        addPopup(enemy.x, enemy.y - 20, 'SHIELDED', '#6ee7b7', 12);
        enemy.vx += Math.cos(hitAngle) * 140;
        enemy.vy += Math.sin(hitAngle) * 140;
        return false;
      }
    }

    if (enemy.type === 'boss' && source === 'dash' && !isOverdrive()) {
      const incoming = Math.atan2(run.player.y - enemy.y, run.player.x - enemy.x);
      let diff = ((incoming - enemy.shieldAngle) % Math.PI + Math.PI) % Math.PI;
      if (diff > Math.PI / 2) diff = Math.PI - diff;
      if (diff < 0.42) {
        amount *= 0.35;
        addPopup(enemy.x, enemy.y - 44, 'ARMOR!', '#fda4af', 12);
      }
    }

    enemy.hp -= amount;
    enemy.hitFlash = 0.14;
    addSlashFx(enemy.x, enemy.y, hitAngle, isOverdrive() ? '#fde047' : enemy.color, enemy.type === 'boss' ? 110 : 66);
    spawnParticles(enemy.x, enemy.y, enemy.color, enemy.type === 'boss' ? 12 : 8, 70, 240);

    if (enemy.hp <= 0) {
      killEnemy(enemy, source);
      return true;
    }

    if (enemy.type === 'boss') {
      Audio.playSlice(Math.max(2, run.combo), true);
      run.shake = Math.max(run.shake, 7);
      run.hitstop = Math.max(run.hitstop, 0.03);
      addOverdrive(5);
    }
    return false;
  }

  function killEnemy(enemy, source) {
    run.kills += 1;
    run.combo += 1;
    run.comboTimer = 2.6;
    if (run.combo > run.maxCombo) run.maxCombo = run.combo;

    if (source === 'dash') {
      run.player.dashKills += 1;
      run.player.focus = clamp(run.player.focus + 0.24, 0, 1);
    }

    const mult = Math.min(12, 1 + Math.floor(run.combo / 2));
    const odMult = isOverdrive() ? 2 : 1;
    const bankBonus = source === 'dash' && run.player.dashBounceCount > 0 ? 1.5 : 1;
    const pts = Math.round(enemy.score * mult * odMult * bankBonus);
    run.score += pts;

    addOverdrive(enemy.type === 'boss' ? 40 : 9);

    const isHeavy = enemy.type === 'boss' || run.player.dashKills >= 2;
    Audio.playSlice(run.combo, isHeavy);
    if (enemy.type === 'boss') Audio.playExplosion(1.6);

    run.hitstop = Math.max(run.hitstop, enemy.type === 'boss' ? 0.11 : (run.player.dashKills >= 2 ? 0.042 : 0.022));
    run.shake = Math.max(run.shake, enemy.type === 'boss' ? 18 : (run.player.dashKills >= 2 ? 9 : 4.5));

    spawnParticles(enemy.x, enemy.y, enemy.color, enemy.type === 'boss' ? 44 : 18, 90, enemy.type === 'boss' ? 420 : 280);
    addRingFx(enemy.x, enemy.y, enemy.type === 'boss' ? 180 : 58, enemy.color, enemy.type === 'boss' ? 5 : 2.5);
    addRipple(enemy.x, enemy.y, enemy.type === 'boss' ? 28 : 13, enemy.type === 'boss' ? 280 : 145, enemy.color);

    if (enemy.type === 'boss') {
      addPopup(enemy.x, enemy.y - 20, 'WARDEN DESTROYED!', '#fde047', 19);
    } else if (source === 'dash' && run.player.dashBounceCount > 0 && run.player.dashKills === 1) {
      addPopup(enemy.x, enemy.y - 16, `BANK SHOT +${pts}`, '#fbbf24', 14);
    } else if (source === 'dash' && run.player.dashKills === 2) {
      addPopup(enemy.x, enemy.y - 16, 'DOUBLE SLICE!', '#22d3ee', 15);
    } else if (source === 'dash' && run.player.dashKills === 3) {
      addPopup(enemy.x, enemy.y - 16, 'TRIPLE SLICE!', '#f472b6', 16);
    } else if (source === 'dash' && run.player.dashKills >= 4) {
      addPopup(enemy.x, enemy.y - 16, `GODLIKE x${run.player.dashKills}!`, '#fde047', 17);
    } else {
      addPopup(enemy.x, enemy.y - 12, `+${pts}`, '#e2e8f0', 12);
    }

    if (enemy.type === 'splitter') {
      for (let i = 0; i < 3; i++) {
        const a = (Math.PI * 2 * i) / 3 + rng() * 0.4;
        const shard = createEnemy('shard', enemy.x + Math.cos(a) * 16, enemy.y + Math.sin(a) * 16, run.wave);
        shard.vx = Math.cos(a) * 170;
        shard.vy = Math.sin(a) * 170;
        run.enemies.push(shard);
      }
    }

    const lightLv = getLv('lightning');
    if (lightLv > 0 && source !== 'lightning') {
      const range = 150 + lightLv * 28;
      const targets = run.enemies
        .filter((e) => e.hp > 0 && e.id !== enemy.id)
        .map((e) => ({ e, d: Math.hypot(e.x - enemy.x, e.y - enemy.y) }))
        .filter((o) => o.d <= range)
        .sort((a, b) => a.d - b.d)
        .slice(0, 1 + lightLv);

      if (targets.length > 0) {
        Audio.playLightning();
        for (const t of targets) {
          run.boltsFx.push({ x1: enemy.x, y1: enemy.y, x2: t.e.x, y2: t.e.y, life: 0.22, maxLife: 0.22 });
          damageEnemy(t.e, run.baseDamage * (0.55 + lightLv * 0.18), Math.atan2(t.e.y - enemy.y, t.e.x - enemy.x), 'lightning');
        }
      }
    }

    const novaLv = getLv('nova');
    if (novaLv > 0 && source === 'dash' && run.player.dashKills >= 2) {
      const rad = 115 + novaLv * 26;
      addRingFx(enemy.x, enemy.y, rad, '#fb923c', 4);
      addRipple(enemy.x, enemy.y, 18, rad + 40, '#fb923c');
      Audio.playExplosion(0.8);
      for (const other of run.enemies) {
        if (other.hp <= 0 || other.id === enemy.id) continue;
        const d = Math.hypot(other.x - enemy.x, other.y - enemy.y);
        if (d <= rad + other.radius) {
          const ang = Math.atan2(other.y - enemy.y, other.x - enemy.x);
          damageEnemy(other, run.baseDamage * (0.65 + novaLv * 0.2), ang, 'nova');
        }
      }
    }
  }

  function hurtPlayer() {
    const p = run.player;
    if (p.invulnTimer > 0 || p.dashTimer > 0 || p.graceTimer > 0) return;

    p.shields -= 1;
    p.invulnTimer = 1.35;
    run.combo = 0;
    run.comboTimer = 0;
    run.shake = 16;
    run.hitstop = 0.06;
    run.flashAlpha = 0.34;
    run.flashColor = '#fb7185';
    Audio.playPlayerHit();
    addRingFx(p.x, p.y, 180, '#fb7185', 5);
    addRipple(p.x, p.y, 24, 240, '#fb7185');

    run.bullets = run.bullets.filter((b) => Math.hypot(b.x - p.x, b.y - p.y) > 170);
    for (const e of run.enemies) {
      const d = Math.hypot(e.x - p.x, e.y - p.y) || 1;
      if (d < 180 && e.type !== 'boss') {
        e.vx += ((e.x - p.x) / d) * 280;
        e.vy += ((e.y - p.y) / d) * 280;
      }
    }

    updateHud();

    if (p.shields <= 0) {
      triggerGameOver();
    }
  }

  function launchDash() {
    const p = run.player;
    const aim = run.aim;
    if (aim.power < 0.14) return;

    const len = Math.hypot(aim.dx, aim.dy) || 1;
    const dirX = aim.dx / len;
    const dirY = aim.dy / len;

    const ricLv = getLv('ricochet');
    const speed = 940 + aim.power * 540;
    p.vx = dirX * speed;
    p.vy = dirY * speed;
    p.angle = Math.atan2(dirY, dirX);
    p.dashTimer = (0.19 + aim.power * 0.14) * (1 + ricLv * 0.12);
    p.dashBouncesLeft = 1 + ricLv;
    p.dashBounceCount = 0;
    p.dashKills = 0;
    p.dashHitIds.clear();
    p.dashPath = [{ x: p.x, y: p.y }];
    run.dashesDone += 1;

    addRipple(p.x, p.y, 14, 150, isOverdrive() ? '#fbbf24' : '#22d3ee');
    spawnParticles(p.x, p.y, isOverdrive() ? '#fde047' : '#22d3ee', 10, 60, 180);
    Audio.playDash(aim.power);
  }

  function finishDash() {
    const p = run.player;
    const aegisLv = getLv('aegis');
    p.graceTimer = 0.15 + aegisLv * 0.04;

    if (p.dashPath.length >= 1) {
      p.dashPath.push({ x: p.x, y: p.y });
    }

    const echoLv = getLv('echo');
    if (echoLv > 0 && p.dashPath.length >= 2) {
      run.echoes.push({
        points: p.dashPath.map((pt) => ({ x: pt.x, y: pt.y })),
        timer: 0.35,
        maxTimer: 0.35,
        damage: run.baseDamage * (0.65 + echoLv * 0.25),
      });
    }

    const vortexLv = getLv('vortex');
    if (vortexLv > 0) {
      run.vortices.push({
        x: p.x,
        y: p.y,
        radius: 125 + vortexLv * 32,
        timer: 1.15,
        maxTimer: 1.15,
      });
      addRingFx(p.x, p.y, 125 + vortexLv * 32, '#f472b6', 2);
    }

    p.dashPath = [];
  }

  function update(rawDt) {
    bgTime += rawDt;

    for (let i = ripples.length - 1; i >= 0; i--) {
      const rp = ripples[i];
      rp.radius += (rp.maxRadius * 2.5) * rawDt;
      rp.life = 1 - rp.radius / rp.maxRadius;
      if (rp.life <= 0) ripples.splice(i, 1);
    }

    if (mode === 'title') {
      for (const n of ambientNodes) {
        n.x += n.vx * rawDt;
        n.y += n.vy * rawDt;
        if (n.x < 0 || n.x > W) n.vx *= -1;
        if (n.y < 0 || n.y > H) n.vy *= -1;
      }
      if (Math.random() < rawDt * 0.55) {
        addRipple(Math.random() * W, Math.random() * H, 10, 180, Math.random() < 0.5 ? '#22d3ee' : '#f472b6');
      }
      return;
    }

    if (mode !== 'playing' || !run) return;

    if (run.hitstop > 0) {
      run.hitstop -= rawDt;
      run.shake = Math.max(0, run.shake - rawDt * 24);
      return;
    }

    const p = run.player;
    const chronoLv = getLv('chrono');

    let timeScale = 1;
    if (run.aim.active && p.focus > 0.02) {
      timeScale = Math.max(0.08, 0.17 - chronoLv * 0.025);
      if (!isOverdrive()) {
        const drainRate = 0.44 / (1 + chronoLv * 0.35);
        p.focus = Math.max(0, p.focus - drainRate * rawDt);
      }
    } else {
      p.focus = Math.min(1, p.focus + 0.62 * rawDt);
    }

    const dt = rawDt * timeScale;

    if (run.waveBannerTimer > 0) run.waveBannerTimer -= rawDt;
    if (run.flashAlpha > 0) run.flashAlpha = Math.max(0, run.flashAlpha - rawDt * 1.4);
    if (run.shake > 0) run.shake = Math.max(0, run.shake - rawDt * 34);
    if (p.invulnTimer > 0) p.invulnTimer -= rawDt;
    if (p.graceTimer > 0) p.graceTimer -= rawDt;

    if (run.comboTimer > 0) {
      run.comboTimer -= dt;
      if (run.comboTimer <= 0) {
        run.combo = 0;
      }
    }

    if (run.overdriveTimer > 0) {
      run.overdriveTimer -= rawDt;
      run.overdrive = Math.max(0, (run.overdriveTimer / 6.2) * 100);
      if (run.overdriveTimer <= 0) {
        run.overdrive = 0;
      }
    }

    // Spawner
    if (run.spawnQueue.length > 0) {
      run.spawnTimer -= dt;
      const aliveCap = Math.min(12, 4 + Math.floor(run.wave * 0.9));
      if (run.spawnTimer <= 0 && run.enemies.length < aliveCap) {
        const nextType = run.spawnQueue.shift();
        const pos = randomSpawnPos();
        run.enemies.push(createEnemy(nextType, pos.x, pos.y, run.wave));
        addRingFx(pos.x, pos.y, 38, 'rgba(148,163,184,0.45)', 1.5);
        run.spawnTimer = Math.max(0.32, 0.85 - run.wave * 0.035);
      }
    }

    // Player movement
    const prevX = p.x;
    const prevY = p.y;
    const minX = PAD + p.radius;
    const maxX = W - PAD - p.radius;
    const minY = PAD + p.radius;
    const maxY = H - PAD - p.radius;

    if (p.dashTimer > 0) {
      p.dashTimer -= rawDt;
      p.x += p.vx * rawDt;
      p.y += p.vy * rawDt;

      let bounced = false;
      if (p.x < minX) {
        p.x = minX;
        if (p.dashBouncesLeft > 0) { p.vx = Math.abs(p.vx); bounced = true; }
        else p.vx = 0;
      } else if (p.x > maxX) {
        p.x = maxX;
        if (p.dashBouncesLeft > 0) { p.vx = -Math.abs(p.vx); bounced = true; }
        else p.vx = 0;
      }

      if (p.y < minY) {
        p.y = minY;
        if (p.dashBouncesLeft > 0) { p.vy = Math.abs(p.vy); bounced = true; }
        else p.vy = 0;
      } else if (p.y > maxY) {
        p.y = maxY;
        if (p.dashBouncesLeft > 0) { p.vy = -Math.abs(p.vy); bounced = true; }
        else p.vy = 0;
      }

      if (bounced) {
        p.dashBouncesLeft -= 1;
        p.dashBounceCount += 1;
        p.dashHitIds.clear();
        p.angle = Math.atan2(p.vy, p.vx);
        p.dashPath.push({ x: p.x, y: p.y });
        p.dashTimer += 0.045;
        Audio.playBounce();
        spawnParticles(p.x, p.y, '#fbbf24', 10, 80, 220);
        addRipple(p.x, p.y, 12, 120, '#fbbf24');
      }

      const slashRad = getSlashRadius();
      const dashAng = Math.atan2(p.vy, p.vx);
      for (const e of run.enemies) {
        if (e.hp <= 0 || e.spawnAnim > 0.25 || p.dashHitIds.has(e.id)) continue;
        const hitR = slashRad + e.radius;
        if (distToSegmentSq(e.x, e.y, prevX, prevY, p.x, p.y) <= hitR * hitR) {
          p.dashHitIds.add(e.id);
          damageEnemy(e, getDashDamage(), dashAng, 'dash');
        }
      }

      const parryLv = getLv('parry');
      for (let i = run.bullets.length - 1; i >= 0; i--) {
        const b = run.bullets[i];
        const hitR = slashRad + b.radius + 6;
        if (distToSegmentSq(b.x, b.y, prevX, prevY, p.x, p.y) <= hitR * hitR) {
          run.bullets.splice(i, 1);
          addOverdrive(5);
          Audio.playParry();
          spawnParticles(b.x, b.y, '#34d399', 9, 80, 220);
          addPopup(b.x, b.y - 10, parryLv > 0 ? 'PARRY!' : 'CUT!', '#34d399', 12);

          if (parryLv > 0) {
            run.playerBolts.push({
              x: b.x,
              y: b.y,
              vx: Math.cos(dashAng) * 560,
              vy: Math.sin(dashAng) * 560,
              damage: run.baseDamage * (1 + parryLv * 0.35),
              life: 2.2,
            });
          }
        }
      }

      if (p.dashTimer <= 0) {
        p.vx *= 0.22;
        p.vy *= 0.22;
        finishDash();
      }
    } else {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const damp = Math.pow(0.06, dt);
      p.vx *= damp;
      p.vy *= damp;
      p.x = clamp(p.x, minX, maxX);
      p.y = clamp(p.y, minY, maxY);

      if (run.aim.active && run.aim.power > 0.08) {
        p.angle = Math.atan2(run.aim.dy, run.aim.dx);
      }
    }

    p.trail.push({ x: p.x, y: p.y, dash: p.dashTimer > 0, od: isOverdrive() });
    const maxTrail = p.dashTimer > 0 ? 18 : 10;
    while (p.trail.length > maxTrail) p.trail.shift();

    // Update Echoes
    for (let i = run.echoes.length - 1; i >= 0; i--) {
      const ec = run.echoes[i];
      ec.timer -= dt;
      if (ec.timer <= 0) {
        Audio.playLightning();
        for (let s = 0; s < ec.points.length - 1; s++) {
          const a = ec.points[s];
          const b = ec.points[s + 1];
          const ang = Math.atan2(b.y - a.y, b.x - a.x);
          addRipple((a.x + b.x) * 0.5, (a.y + b.y) * 0.5, 10, 120, '#22d3ee');
          for (const e of run.enemies) {
            if (e.hp <= 0) continue;
            const r = 26 + e.radius;
            if (distToSegmentSq(e.x, e.y, a.x, a.y, b.x, b.y) <= r * r) {
              damageEnemy(e, ec.damage, ang, 'echo');
            }
          }
        }
        run.echoes.splice(i, 1);
      }
    }

    // Update Gravity Vortices
    for (let i = run.vortices.length - 1; i >= 0; i--) {
      const v = run.vortices[i];
      v.timer -= dt;
      for (const e of run.enemies) {
        if (e.hp <= 0 || e.type === 'boss') continue;
        const dx = v.x - e.x;
        const dy = v.y - e.y;
        const d = Math.hypot(dx, dy);
        if (d > 10 && d < v.radius) {
          const pull = (1 - d / v.radius) * 520;
          e.vx += (dx / d) * pull * dt;
          e.vy += (dy / d) * pull * dt;
        }
      }
      if (v.timer <= 0) run.vortices.splice(i, 1);
    }

    // Update Reflected Bolts
    for (let i = run.playerBolts.length - 1; i >= 0; i--) {
      const pb = run.playerBolts[i];
      pb.life -= dt;
      let nearest = null;
      let minD = Infinity;
      for (const e of run.enemies) {
        if (e.hp <= 0) continue;
        const d = Math.hypot(e.x - pb.x, e.y - pb.y);
        if (d < minD) { minD = d; nearest = e; }
      }
      if (nearest) {
        const ang = Math.atan2(nearest.y - pb.y, nearest.x - pb.x);
        pb.vx += (Math.cos(ang) * 640 - pb.vx) * Math.min(1, dt * 8);
        pb.vy += (Math.sin(ang) * 640 - pb.vy) * Math.min(1, dt * 8);
      }
      pb.x += pb.vx * dt;
      pb.y += pb.vy * dt;

      let hit = false;
      for (const e of run.enemies) {
        if (e.hp <= 0) continue;
        if (Math.hypot(e.x - pb.x, e.y - pb.y) <= e.radius + 10) {
          damageEnemy(e, pb.damage, Math.atan2(pb.vy, pb.vx), 'parry');
          hit = true;
          break;
        }
      }
      if (hit || pb.life <= 0) run.playerBolts.splice(i, 1);
    }

    // Update Enemies
    for (let i = run.enemies.length - 1; i >= 0; i--) {
      const e = run.enemies[i];
      if (e.hp <= 0) {
        run.enemies.splice(i, 1);
        continue;
      }

      if (e.hitFlash > 0) e.hitFlash -= rawDt;
      if (e.spawnAnim > 0) {
        e.spawnAnim = Math.max(0, e.spawnAnim - dt);
        continue;
      }

      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const dist = Math.hypot(dx, dy) || 1;
      const toPlayer = Math.atan2(dy, dx);

      if (e.type === 'boss') {
        updateBoss(e, dt, toPlayer);
      } else if (e.type === 'sniper') {
        const desired = 210;
        const moveDir = dist < desired - 30 ? -1 : (dist > desired + 45 ? 1 : 0);
        e.vx += ((dx / dist) * e.speed * moveDir - e.vx) * Math.min(1, dt * 3);
        e.vy += ((dy / dist) * e.speed * moveDir - e.vy) * Math.min(1, dt * 3);
        e.angle = toPlayer;

        e.shootTimer -= dt;
        if (e.shootTimer <= 0.7 && !e.aiming) {
          e.aiming = true;
          e.aimAngle = toPlayer;
        }
        if (e.aiming) {
          if (e.shootTimer > 0.25) e.aimAngle = toPlayer;
          if (e.shootTimer <= 0) {
            e.aiming = false;
            e.shootTimer = Math.max(1.8, 2.7 - run.wave * 0.05);
            const bSpd = 290 + run.wave * 10;
            run.bullets.push({
              x: e.x + Math.cos(e.aimAngle) * 18,
              y: e.y + Math.sin(e.aimAngle) * 18,
              vx: Math.cos(e.aimAngle) * bSpd,
              vy: Math.sin(e.aimAngle) * bSpd,
              radius: 5.5,
              color: '#fbbf24',
              life: 4,
            });
            Audio.playEnemyShot();
          }
        }
      } else if (e.type === 'shielder') {
        e.vx += ((dx / dist) * e.speed - e.vx) * Math.min(1, dt * 3);
        e.vy += ((dy / dist) * e.speed - e.vy) * Math.min(1, dt * 3);
        let diff = toPlayer - e.shieldAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        e.shieldAngle += clamp(diff, -1.7 * dt, 1.7 * dt);
        e.angle = e.shieldAngle;
      } else {
        e.vx += ((dx / dist) * e.speed - e.vx) * Math.min(1, dt * 3.2);
        e.vy += ((dy / dist) * e.speed - e.vy) * Math.min(1, dt * 3.2);
        e.angle += (e.type === 'splitter' ? 1.8 : 2.4) * dt;
      }

      e.x = clamp(e.x + e.vx * dt, PAD + e.radius, W - PAD - e.radius);
      e.y = clamp(e.y + e.vy * dt, PAD + e.radius, H - PAD - e.radius);

      if (Math.hypot(e.x - p.x, e.y - p.y) < e.radius + p.radius - 3) {
        hurtPlayer();
      }
    }

    // Soft enemy separation
    for (let i = 0; i < run.enemies.length; i++) {
      for (let j = i + 1; j < run.enemies.length; j++) {
        const a = run.enemies[i];
        const b = run.enemies[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minDist = a.radius + b.radius + 4;
        const dSq = dx * dx + dy * dy;
        if (dSq > 0.01 && dSq < minDist * minDist) {
          const d = Math.sqrt(dSq);
          const push = (minDist - d) * 0.35;
          const nx = dx / d;
          const ny = dy / d;
          if (a.type !== 'boss') { a.x -= nx * push; a.y -= ny * push; }
          if (b.type !== 'boss') { b.x += nx * push; b.y += ny * push; }
        }
      }
    }

    // Enemy Bullets
    for (let i = run.bullets.length - 1; i >= 0; i--) {
      const b = run.bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.life <= 0 || b.x < -20 || b.x > W + 20 || b.y < -20 || b.y > H + 20) {
        run.bullets.splice(i, 1);
        continue;
      }
      if (Math.hypot(b.x - p.x, b.y - p.y) < b.radius + p.radius - 2) {
        run.bullets.splice(i, 1);
        hurtPlayer();
      }
    }

    // Visual FX decay
    for (let i = run.particles.length - 1; i >= 0; i--) {
      const pt = run.particles[i];
      pt.x += pt.vx * rawDt;
      pt.y += pt.vy * rawDt;
      pt.vx *= Math.pow(0.08, rawDt);
      pt.vy *= Math.pow(0.08, rawDt);
      pt.life -= rawDt;
      if (pt.life <= 0) run.particles.splice(i, 1);
    }

    for (let i = run.slashes.length - 1; i >= 0; i--) {
      run.slashes[i].life -= rawDt;
      if (run.slashes[i].life <= 0) run.slashes.splice(i, 1);
    }

    for (let i = run.boltsFx.length - 1; i >= 0; i--) {
      run.boltsFx[i].life -= rawDt;
      if (run.boltsFx[i].life <= 0) run.boltsFx.splice(i, 1);
    }

    for (let i = run.rings.length - 1; i >= 0; i--) {
      const rg = run.rings[i];
      rg.life -= rawDt;
      rg.r = rg.maxR * (1 - Math.pow(Math.max(0, rg.life / rg.maxLife), 2));
      if (rg.life <= 0) run.rings.splice(i, 1);
    }

    for (let i = run.popups.length - 1; i >= 0; i--) {
      const pop = run.popups[i];
      pop.y += pop.vy * rawDt;
      pop.life -= rawDt;
      if (pop.life <= 0) run.popups.splice(i, 1);
    }

    // Wave Clear Check
    if (run.spawnQueue.length === 0 && run.enemies.length === 0) {
      run.waveClearDelay += rawDt;
      if (run.waveClearDelay >= 0.65) {
        openUpgradeDraft();
      }
    }

    updateHud();
  }

  function updateBoss(boss, dt, toPlayer) {
    const phase2 = boss.hp < boss.maxHp * 0.5;
    boss.angle += (phase2 ? 1.5 : 0.9) * dt;
    boss.shieldAngle -= (phase2 ? 1.4 : 0.85) * dt;

    const tx = W * 0.5 + Math.cos(bgTime * 0.7) * Math.min(110, W * 0.24);
    const ty = Math.min(H * 0.34, 210) + Math.sin(bgTime * 1.1) * 42;
    boss.vx += ((tx - boss.x) * 1.4 - boss.vx) * Math.min(1, dt * 2.5);
    boss.vy += ((ty - boss.y) * 1.4 - boss.vy) * Math.min(1, dt * 2.5);

    boss.patternTimer -= dt;
    if (boss.patternTimer <= 0) {
      boss.patternStep = (boss.patternStep + 1) % 3;
      if (boss.patternStep === 0) {
        const count = phase2 ? 12 : 8;
        const offset = rng() * Math.PI;
        for (let k = 0; k < count; k++) {
          const a = offset + (Math.PI * 2 * k) / count;
          run.bullets.push({
            x: boss.x + Math.cos(a) * 34,
            y: boss.y + Math.sin(a) * 34,
            vx: Math.cos(a) * (phase2 ? 225 : 185),
            vy: Math.sin(a) * (phase2 ? 225 : 185),
            radius: 6,
            color: '#fb7185',
            life: 4.5,
          });
        }
        Audio.playEnemyShot();
        addRingFx(boss.x, boss.y, 90, '#fb7185', 3);
        boss.patternTimer = phase2 ? 1.7 : 2.2;
      } else if (boss.patternStep === 1) {
        const spread = 0.24;
        for (let k = -1; k <= 1; k++) {
          const a = toPlayer + k * spread;
          run.bullets.push({
            x: boss.x + Math.cos(a) * 34,
            y: boss.y + Math.sin(a) * 34,
            vx: Math.cos(a) * 260,
            vy: Math.sin(a) * 260,
            radius: 6,
            color: '#fbbf24',
            life: 4.2,
          });
        }
        Audio.playEnemyShot();
        boss.patternTimer = phase2 ? 1.5 : 2.0;
      } else {
        if (run.enemies.length < 6) {
          for (let s = -1; s <= 1; s += 2) {
            const m = createEnemy('drifter', boss.x + s * 56, boss.y + 30, run.wave);
            m.hp *= 0.7;
            m.maxHp *= 0.7;
            run.enemies.push(m);
          }
          addRingFx(boss.x, boss.y, 110, '#f472b6', 2);
        }
        boss.patternTimer = phase2 ? 2.0 : 2.6;
      }
    }
  }

  // Rendering
  function render() {
    ctx.save();

    if (run && run.shake > 0.3 && mode === 'playing') {
      const sx = (Math.random() - 0.5) * run.shake;
      const sy = (Math.random() - 0.5) * run.shake;
      ctx.translate(sx, sy);
    }

    ctx.fillStyle = '#07090f';
    ctx.fillRect(-20, -20, W + 40, H + 40);

    drawReactiveGrid();

    if (mode === 'title') {
      drawTitleAmbient();
      ctx.restore();
      return;
    }

    if (!run) {
      ctx.restore();
      return;
    }

    if (run.aim.active && run.player.focus > 0.02) {
      const grad = ctx.createRadialGradient(W * 0.5, H * 0.5, Math.min(W, H) * 0.22, W * 0.5, H * 0.5, Math.max(W, H) * 0.75);
      grad.addColorStop(0, 'rgba(7, 9, 15, 0)');
      grad.addColorStop(1, 'rgba(34, 211, 238, 0.14)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
    }

    ctx.strokeStyle = isOverdrive() ? 'rgba(251, 191, 36, 0.45)' : 'rgba(34, 211, 238, 0.18)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(PAD, PAD, W - PAD * 2, H - PAD * 2);

    for (const v of run.vortices) {
      const t = v.timer / v.maxTimer;
      ctx.save();
      ctx.strokeStyle = `rgba(244, 114, 182, ${0.45 * t})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(v.x, v.y, v.radius * (0.3 + 0.7 * t), 0, Math.PI * 2);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(v.x, v.y, 18 * t, bgTime * 9, bgTime * 9 + Math.PI * 1.4);
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.7 * t})`;
      ctx.stroke();
      ctx.restore();
    }

    for (const ec of run.echoes) {
      const t = 1 - ec.timer / ec.maxTimer;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = `rgba(34, 211, 238, ${0.35 + t * 0.55})`;
      ctx.lineWidth = 3 + t * 8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ec.points.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.stroke();
      ctx.restore();
    }

    if (run.aim.active && run.aim.power >= 0.14) {
      drawTrajectoryPreview();
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const rg of run.rings) {
      const alpha = Math.max(0, rg.life / rg.maxLife);
      ctx.strokeStyle = rg.color;
      ctx.globalAlpha = alpha * 0.8;
      ctx.lineWidth = rg.lineWidth * alpha;
      ctx.beginPath();
      ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    for (const e of run.enemies) {
      drawEnemy(e);
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const b of run.bullets) {
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius + 3, 0, Math.PI * 2);
      ctx.globalAlpha = 0.25;
      ctx.fill();

      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const pb of run.playerBolts) {
      ctx.fillStyle = '#34d399';
      ctx.beginPath();
      ctx.arc(pb.x, pb.y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(pb.x, pb.y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    drawPlayer();

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const b of run.boltsFx) {
      const a = b.life / b.maxLife;
      ctx.strokeStyle = `rgba(196, 181, 253, ${a})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      const steps = 4;
      for (let s = 1; s < steps; s++) {
        const f = s / steps;
        const jx = (Math.random() - 0.5) * 24;
        const jy = (Math.random() - 0.5) * 24;
        ctx.lineTo(b.x1 + (b.x2 - b.x1) * f + jx, b.y1 + (b.y2 - b.y1) * f + jy);
      }
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();
    }

    for (const sl of run.slashes) {
      const a = sl.life / sl.maxLife;
      ctx.save();
      ctx.translate(sl.x, sl.y);
      ctx.rotate(sl.angle);
      ctx.fillStyle = sl.color;
      ctx.globalAlpha = a * 0.85;
      ctx.beginPath();
      ctx.ellipse(0, 0, sl.length * (1.2 - a * 0.3), 4.5 * a, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(0, 0, sl.length * 0.7, 1.8 * a, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const pt of run.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const pop of run.popups) {
      const a = clamp(pop.life / pop.maxLife, 0, 1);
      ctx.globalAlpha = a;
      ctx.font = `800 ${pop.size}px "Pretendard", sans-serif`;
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
    }
    ctx.restore();

    if (run.wave === 1 && run.dashesDone < 2 && !run.aim.active) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = '600 13px "Pretendard", sans-serif';
      ctx.fillStyle = `rgba(203, 213, 225, ${0.55 + Math.sin(bgTime * 4) * 0.2})`;
      const tip = meta.aimMode === 'pull'
        ? '화면을 누르고 당겨 조준 · 떼면 대시 슬래시'
        : '화면을 누르고 밀어 조준 · 떼면 대시 슬래시';
      ctx.fillText(tip, W * 0.5, H - 72);
      ctx.restore();
    }

    if (run.waveBannerTimer > 0) {
      const alpha = Math.min(1, run.waveBannerTimer * 1.6);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const isBoss = run.wave % 4 === 0;
      ctx.font = '900 28px "Pretendard", sans-serif';
      ctx.fillStyle = isBoss ? '#fb7185' : '#f8fafc';
      ctx.fillText(run.waveBannerText, W * 0.5, H * 0.42);
      ctx.font = '700 11.5px "Pretendard", sans-serif';
      ctx.fillStyle = isBoss ? '#fbbf24' : '#22d3ee';
      ctx.fillText(run.waveBannerSub, W * 0.5, H * 0.42 + 28);
      ctx.restore();
    }

    if (run.flashAlpha > 0) {
      ctx.fillStyle = run.flashColor;
      ctx.globalAlpha = run.flashAlpha;
      ctx.fillRect(-20, -20, W + 40, H + 40);
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  function drawReactiveGrid() {
    const step = 44;
    const cols = Math.ceil(W / step) + 1;
    const rows = Math.ceil(H / step) + 1;

    function displace(gx, gy) {
      let dx = 0;
      let dy = 0;
      for (let i = 0; i < ripples.length; i++) {
        const rp = ripples[i];
        const rx = gx - rp.x;
        const ry = gy - rp.y;
        const d = Math.hypot(rx, ry);
        const band = Math.abs(d - rp.radius);
        if (band < 68 && d > 1) {
          const wave = Math.cos((band / 68) * Math.PI * 0.5) * rp.strength * rp.life;
          dx += (rx / d) * wave;
          dy += (ry / d) * wave;
        }
      }
      return { x: gx + dx, y: gy + dy };
    }

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.065)';
    ctx.lineWidth = 1;
    ctx.beginPath();

    for (let r = 0; r <= rows; r++) {
      const y0 = r * step;
      for (let c = 0; c <= cols; c++) {
        const p = displace(c * step, y0);
        if (c === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
    }
    for (let c = 0; c <= cols; c++) {
      const x0 = c * step;
      for (let r = 0; r <= rows; r++) {
        const p = displace(x0, r * step);
        if (r === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
    }
    ctx.stroke();
  }

  function drawTitleAmbient() {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const n of ambientNodes) {
      ctx.fillStyle = n.hue;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawTrajectoryPreview() {
    const p = run.player;
    const aim = run.aim;
    const len = Math.hypot(aim.dx, aim.dy) || 1;
    const dirX = aim.dx / len;
    const dirY = aim.dy / len;
    const { points, bounceMarkers } = computeTrajectory(p.x, p.y, dirX, dirY, aim.power);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    ctx.setLineDash([8, 7]);
    ctx.lineDashOffset = -bgTime * 48;
    ctx.strokeStyle = isOverdrive() ? 'rgba(251, 191, 36, 0.85)' : 'rgba(34, 211, 238, 0.8)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    points.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.stroke();
    ctx.setLineDash([]);

    for (const bm of bounceMarkers) {
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(bm.x, bm.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    const slashR = getSlashRadius();
    for (const e of run.enemies) {
      if (e.hp <= 0 || e.spawnAnim > 0.25) continue;
      let locked = false;
      for (let i = 0; i < points.length - 1; i++) {
        const hitR = slashR + e.radius;
        if (distToSegmentSq(e.x, e.y, points[i].x, points[i].y, points[i + 1].x, points[i + 1].y) <= hitR * hitR) {
          locked = true;
          break;
        }
      }
      if (locked) {
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.radius + 9 + Math.sin(bgTime * 16) * 2, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    ctx.strokeStyle = 'rgba(248, 250, 252, 0.24)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(aim.startX, aim.startY, 22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(aim.startX, aim.startY);
    ctx.lineTo(aim.currX, aim.currY);
    ctx.stroke();

    ctx.restore();
  }

  function drawPlayer() {
    const p = run.player;
    const od = isOverdrive();

    if (p.trail.length > 1) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 1; i < p.trail.length; i++) {
        const a = p.trail[i - 1];
        const b = p.trail[i];
        const ratio = i / p.trail.length;
        ctx.strokeStyle = b.od ? '#fbbf24' : (b.dash ? '#22d3ee' : 'rgba(56, 189, 248, 0.5)');
        ctx.globalAlpha = ratio * (b.dash ? 0.85 : 0.35);
        ctx.lineWidth = ratio * (b.dash ? 15 : 6);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (run.aim.active || p.focus < 0.99) {
      ctx.save();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 26, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = od ? '#fde047' : '#22d3ee';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 26, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * p.focus);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);

    if (p.invulnTimer > 0 && Math.floor(bgTime * 18) % 2 === 0) {
      ctx.globalAlpha = 0.45;
    }

    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = od ? 'rgba(251, 191, 36, 0.28)' : 'rgba(34, 211, 238, 0.25)';
    ctx.beginPath();
    ctx.arc(0, 0, p.dashTimer > 0 ? 24 : 18, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = od ? '#fde047' : '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-11, -11);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-11, 11);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = od ? '#f59e0b' : '#22d3ee';
    ctx.beginPath();
    ctx.moveTo(11, 0);
    ctx.lineTo(-5, -5);
    ctx.lineTo(-2, 0);
    ctx.lineTo(-5, 5);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  function drawEnemy(e) {
    ctx.save();
    ctx.translate(e.x, e.y);

    const scale = e.spawnAnim > 0 ? 1 - e.spawnAnim / (e.type === 'boss' ? 0.9 : 0.45) : 1;
    if (scale < 1) {
      ctx.globalAlpha = Math.max(0.15, scale);
      ctx.scale(0.3 + scale * 0.7, 0.3 + scale * 0.7);
    }

    if (e.type === 'sniper' && e.aiming) {
      ctx.save();
      ctx.strokeStyle = e.shootTimer < 0.25 ? 'rgba(251, 113, 133, 0.85)' : 'rgba(251, 191, 36, 0.42)';
      ctx.lineWidth = e.shootTimer < 0.25 ? 2.2 : 1.2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(e.aimAngle) * 520, Math.sin(e.aimAngle) * 520);
      ctx.stroke();
      ctx.restore();
    }

    const fillColor = e.hitFlash > 0 ? '#ffffff' : e.color;

    if (e.type === 'boss') {
      ctx.save();
      ctx.rotate(e.shieldAngle);
      ctx.strokeStyle = '#fda4af';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, e.radius + 11, -0.42, 0.42);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, e.radius + 11, Math.PI - 0.42, Math.PI + 0.42);
      ctx.stroke();
      ctx.restore();

      ctx.rotate(e.angle);
      ctx.fillStyle = fillColor;
      ctx.strokeStyle = '#fff1f2';
      ctx.lineWidth = 2.5;
      drawPolygon(8, e.radius);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#0f172a';
      drawPolygon(4, e.radius * 0.48);
      ctx.fill();

      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.type === 'drifter') {
      ctx.rotate(e.angle);
      ctx.fillStyle = fillColor;
      drawPolygon(4, e.radius);
      ctx.fill();
      ctx.fillStyle = '#082f49';
      drawPolygon(4, e.radius * 0.45);
      ctx.fill();
    } else if (e.type === 'sniper') {
      ctx.rotate(e.angle);
      ctx.fillStyle = fillColor;
      ctx.beginPath();
      ctx.moveTo(e.radius + 4, 0);
      ctx.lineTo(-e.radius, -e.radius * 0.85);
      ctx.lineTo(-e.radius * 0.55, 0);
      ctx.lineTo(-e.radius, e.radius * 0.85);
      ctx.closePath();
      ctx.fill();
    } else if (e.type === 'splitter' || e.type === 'shard') {
      ctx.rotate(e.angle);
      ctx.fillStyle = fillColor;
      drawPolygon(e.type === 'splitter' ? 6 : 3, e.radius);
      ctx.fill();
      if (e.type === 'splitter') {
        ctx.strokeStyle = '#fdf2f8';
        ctx.lineWidth = 1.6;
        drawPolygon(6, e.radius * 0.52);
        ctx.stroke();
      }
    } else if (e.type === 'shielder') {
      ctx.fillStyle = fillColor;
      drawPolygon(5, e.radius * 0.88);
      ctx.fill();

      ctx.rotate(e.shieldAngle);
      ctx.strokeStyle = '#a7f3d0';
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, e.radius + 6, -1.05, 1.05);
      ctx.stroke();
    }

    if (e.type !== 'boss' && e.hp < e.maxHp) {
      const bw = e.radius * 1.9;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
      ctx.fillRect(-bw / 2, e.radius + 7, bw, 3.5);
      ctx.fillStyle = e.color;
      ctx.fillRect(-bw / 2, e.radius + 7, bw * clamp(e.hp / e.maxHp, 0, 1), 3.5);
    }

    ctx.restore();
  }

  function drawPolygon(sides, radius) {
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const a = (Math.PI * 2 * i) / sides;
      const x = Math.cos(a) * radius;
      const y = Math.sin(a) * radius;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  // HUD & Overlays
  function syncToggleLabels() {
    const aimText = meta.aimMode === 'pull' ? '조준: 당기기 (슬링샷)' : '조준: 밀기 (직접 방향)';
    const muteText = meta.muted ? '사운드: OFF' : '사운드: ON';
    ui.aimModeBtn.textContent = aimText;
    ui.pauseAimBtn.textContent = aimText;
    ui.titleMuteBtn.textContent = muteText;
    ui.pauseMuteBtn.textContent = muteText;
    ui.muteBtn.classList.toggle('is-muted', meta.muted);
    ui.muteBtn.textContent = meta.muted ? 'MUTE' : 'SFX';
  }

  function syncTitleStats() {
    ui.titleBestScore.textContent = meta.bestScore.toLocaleString();
    ui.titleBestWave.textContent = String(meta.bestWave);
  }

  function syncChallengeBanner() {
    if (activeChallenge && activeChallenge.hasChallenge) {
      ui.challengeBanner.hidden = false;
      const targetPart = activeChallenge.targetScore > 0
        ? ` · 목표 ${activeChallenge.targetScore.toLocaleString()}점`
        : '';
      ui.challengeBannerText.textContent = `시드 #${activeChallenge.seed}${targetPart}`;
      ui.startBtn.textContent = '도전 시작';
    } else {
      ui.challengeBanner.hidden = true;
      ui.startBtn.textContent = 'PLAY';
    }
  }

  function updateHud() {
    if (!run) return;
    ui.hudScore.textContent = run.score.toLocaleString();
    ui.hudWave.textContent = `WAVE ${run.wave}`;

    if (run.isChallenge) {
      ui.hudSeed.hidden = false;
      ui.hudSeed.textContent = run.targetScore > 0
        ? `#${run.seed} · 목표 ${run.targetScore.toLocaleString()}`
        : `SEED #${run.seed}`;
    } else {
      ui.hudSeed.hidden = true;
    }

    if (run.combo >= 2) {
      ui.hudCombo.hidden = false;
      ui.hudCombo.textContent = `x${run.combo}`;
    } else {
      ui.hudCombo.hidden = true;
    }

    const p = run.player;
    if (ui.hudShields.childElementCount !== p.maxShields) {
      ui.hudShields.innerHTML = Array.from({ length: p.maxShields }, () => '<span class="shield-pip"></span>').join('');
    }
    Array.from(ui.hudShields.children).forEach((el, idx) => {
      el.classList.toggle('is-on', idx < p.shields);
    });

    const boss = run.enemies.find((e) => e.type === 'boss');
    if (boss) {
      ui.bossBar.hidden = false;
      ui.bossFill.style.width = `${clamp((boss.hp / boss.maxHp) * 100, 0, 100)}%`;
      ui.bossPhase.textContent = boss.hp < boss.maxHp * 0.5 ? 'PHASE II' : 'PHASE I';
    } else {
      ui.bossBar.hidden = true;
    }

    ui.overdriveFill.style.width = `${clamp(run.overdrive, 0, 100)}%`;
    ui.overdriveBar.classList.toggle('is-active', isOverdrive());
    ui.overdriveLabel.textContent = isOverdrive() ? 'OVERDRIVE ACTIVE' : 'OVERDRIVE';
  }

  function startNewRun(options = {}) {
    Audio.unlock();
    run = createRun(options);
    mode = 'playing';
    ui.titleOverlay.hidden = true;
    ui.gameoverOverlay.hidden = true;
    ui.pauseOverlay.hidden = true;
    ui.upgradeOverlay.hidden = true;
    ui.hud.hidden = false;
    PWA.setWakeLock(true);
    startWave(1);
  }

  function openUpgradeDraft() {
    mode = 'upgrade';
    run.aim.active = false;
    Audio.playWaveClear();

    ui.upgradeEyebrow.textContent = `WAVE ${run.wave} CLEAR`;
    const choices = Upgrades.pickChoices(run.levels, 3, run.rng);
    ui.upgradeList.innerHTML = '';

    choices.forEach((u) => {
      const nextLv = (run.levels[u.id] || 0) + 1;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'upg-option';
      btn.style.setProperty('--upg-accent', u.accent);
      btn.innerHTML = `
        <div class="upg-head">
          <span class="upg-name">${u.name}</span>
          <span class="upg-lv">${u.id === 'overcharge' ? 'BOOST' : `LV.${nextLv}`}</span>
        </div>
        <div class="upg-desc">${u.desc(nextLv)}</div>
      `;
      btn.addEventListener('click', () => applyUpgradeChoice(u.id));
      ui.upgradeList.appendChild(btn);
    });

    ui.upgradeOverlay.hidden = false;
  }

  function applyUpgradeChoice(id) {
    Audio.playUpgrade();
    run.levels[id] = (run.levels[id] || 0) + 1;

    if (id === 'aegis') {
      run.player.maxShields = Math.min(6, 3 + run.levels.aegis);
      run.player.shields = Math.min(run.player.maxShields, run.player.shields + 1);
    } else if (id === 'overcharge') {
      run.baseDamage *= 1.2;
      run.player.shields = Math.min(run.player.maxShields, run.player.shields + 1);
      addOverdrive(40);
    }

    ui.upgradeOverlay.hidden = true;
    mode = 'playing';
    startWave(run.wave + 1);
  }

  function triggerGameOver() {
    mode = 'gameover';
    run.aim.active = false;
    ui.hud.hidden = true;
    PWA.setWakeLock(false);

    const isNewBest = run.score > meta.bestScore;
    if (run.score > meta.bestScore) meta.bestScore = run.score;
    if (run.wave > meta.bestWave) meta.bestWave = run.wave;
    if (run.maxCombo > meta.bestCombo) meta.bestCombo = run.maxCombo;
    saveMeta();
    syncTitleStats();

    const build = Object.entries(run.levels)
      .map(([id, lv]) => {
        const u = Upgrades.getById(id);
        return u ? { id, name: u.name, lv, accent: u.accent } : null;
      })
      .filter(Boolean);

    lastRunSummary = {
      seed: run.seed,
      targetScore: run.targetScore,
      score: run.score,
      wave: run.wave,
      maxCombo: run.maxCombo,
      kills: run.kills,
      isNewBest,
      build,
    };

    ui.finalScore.textContent = run.score.toLocaleString();
    ui.newBestBadge.hidden = !isNewBest;
    ui.finalSeed.textContent = `SEED #${run.seed}`;
    ui.finalWave.textContent = String(run.wave);
    ui.finalCombo.textContent = `x${run.maxCombo}`;
    ui.finalKills.textContent = String(run.kills);

    if (run.targetScore > 0) {
      const beat = run.score > run.targetScore;
      ui.challengeResultBadge.hidden = false;
      ui.challengeResultBadge.classList.toggle('is-miss', !beat);
      ui.challengeResultBadge.textContent = beat
        ? `도전 성공 (+${(run.score - run.targetScore).toLocaleString()})`
        : `목표까지 -${(run.targetScore - run.score).toLocaleString()}`;
    } else {
      ui.challengeResultBadge.hidden = true;
    }

    ui.finalBuild.innerHTML = build
      .map((item) => `<span class="build-chip">${item.name} Lv.${item.lv}</span>`)
      .join('');

    ui.gameoverOverlay.hidden = false;
  }

  // Pointer Controls
  function updateAimVector() {
    const aim = run.aim;
    const rawDx = aim.currX - aim.startX;
    const rawDy = aim.currY - aim.startY;
    const sign = meta.aimMode === 'pull' ? -1 : 1;
    aim.dx = rawDx * sign;
    aim.dy = rawDy * sign;
    const dist = Math.hypot(rawDx, rawDy);
    aim.power = clamp(dist / 120, 0, 1);
  }

  canvas.addEventListener('pointerdown', (e) => {
    Audio.unlock();
    if (mode !== 'playing' || !run) return;
    if (run.aim.active) return;

    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    run.aim.active = true;
    run.aim.pointerId = e.pointerId;
    run.aim.startX = e.clientX;
    run.aim.startY = e.clientY;
    run.aim.currX = e.clientX;
    run.aim.currY = e.clientY;
    run.aim.dx = 0;
    run.aim.dy = 0;
    run.aim.power = 0;
    Audio.playAimStart();
  });

  canvas.addEventListener('pointermove', (e) => {
    if (mode !== 'playing' || !run || !run.aim.active) return;
    if (e.pointerId !== run.aim.pointerId) return;
    e.preventDefault();
    run.aim.currX = e.clientX;
    run.aim.currY = e.clientY;
    updateAimVector();
  });

  function endPointer(e) {
    if (mode !== 'playing' || !run || !run.aim.active) return;
    if (e.pointerId !== run.aim.pointerId) return;
    e.preventDefault();
    run.aim.currX = e.clientX;
    run.aim.currY = e.clientY;
    updateAimVector();
    launchDash();
    run.aim.active = false;
    run.aim.pointerId = null;
  }

  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', (e) => {
    if (run && run.aim.pointerId === e.pointerId) {
      run.aim.active = false;
      run.aim.pointerId = null;
    }
  });

  // Button Events
  function toggleMute() {
    meta.muted = !meta.muted;
    Audio.setMuted(meta.muted);
    if (!meta.muted) Audio.unlock();
    saveMeta();
    syncToggleLabels();
  }

  function toggleAimMode() {
    meta.aimMode = meta.aimMode === 'pull' ? 'push' : 'pull';
    saveMeta();
    syncToggleLabels();
  }

  ui.startBtn.addEventListener('click', () => {
    if (activeChallenge && activeChallenge.hasChallenge) {
      startNewRun({
        seed: activeChallenge.seed,
        targetScore: activeChallenge.targetScore,
        isChallenge: true,
      });
    } else {
      startNewRun();
    }
  });

  ui.clearChallengeBtn.addEventListener('click', () => {
    activeChallenge = { hasChallenge: false, seed: '', targetScore: 0 };
    syncChallengeBanner();
    try {
      window.history.replaceState({}, '', window.location.pathname);
    } catch {
      // ignore history errors on file://
    }
    PWA.showToast('일반 랜덤 플레이로 전환했어요.');
  });

  ui.retryBtn.addEventListener('click', () => startNewRun());

  ui.retrySameSeedBtn.addEventListener('click', () => {
    if (!lastRunSummary) {
      startNewRun();
      return;
    }
    startNewRun({
      seed: lastRunSummary.seed,
      targetScore: lastRunSummary.targetScore || lastRunSummary.score,
      isChallenge: true,
    });
  });

  ui.restartFromPauseBtn.addEventListener('click', () => {
    if (run && run.isChallenge) {
      startNewRun({ seed: run.seed, targetScore: run.targetScore, isChallenge: true });
    } else {
      startNewRun();
    }
  });

  ui.homeBtn.addEventListener('click', () => {
    mode = 'title';
    PWA.setWakeLock(false);
    ui.gameoverOverlay.hidden = true;
    ui.hud.hidden = true;
    ui.titleOverlay.hidden = false;
    syncChallengeBanner();
  });

  ui.pauseBtn.addEventListener('click', () => {
    if (mode !== 'playing') return;
    mode = 'paused';
    if (run) {
      run.aim.active = false;
      ui.pauseSeedEyebrow.textContent = `PAUSED // SEED #${run.seed}`;
    }
    PWA.setWakeLock(false);
    ui.pauseOverlay.hidden = false;
  });

  ui.resumeBtn.addEventListener('click', () => {
    if (mode !== 'paused') return;
    ui.pauseOverlay.hidden = true;
    mode = 'playing';
    PWA.setWakeLock(true);
  });

  ui.sharePosterBtn.addEventListener('click', async () => {
    if (!lastRunSummary) return;
    ui.sharePosterBtn.disabled = true;
    const prevLabel = ui.sharePosterBtn.textContent;
    ui.sharePosterBtn.textContent = '생성 중...';
    try {
      const outcome = await Share.sharePoster(lastRunSummary);
      if (outcome === 'shared') {
        PWA.showToast('결과 포스터를 공유했어요.');
      } else if (outcome === 'downloaded') {
        PWA.showToast('결과 포스터 PNG를 저장했어요.');
      } else if (outcome === 'error') {
        PWA.showToast('포스터를 만들지 못했어요.');
      }
    } finally {
      ui.sharePosterBtn.disabled = false;
      ui.sharePosterBtn.textContent = prevLabel;
    }
  });

  ui.copySeedBtn.addEventListener('click', async () => {
    if (!lastRunSummary) return;
    const res = await Share.copyChallengeLink(lastRunSummary.seed, lastRunSummary.score);
    if (res.ok) {
      PWA.showToast(`도전 링크 복사 완료 (#${lastRunSummary.seed})`);
    } else {
      PWA.showToast('복사에 실패했어요. 브라우저 권한을 확인해 주세요.');
    }
  });

  ui.muteBtn.addEventListener('click', toggleMute);
  ui.titleMuteBtn.addEventListener('click', toggleMute);
  ui.pauseMuteBtn.addEventListener('click', toggleMute);
  ui.aimModeBtn.addEventListener('click', toggleAimMode);
  ui.pauseAimBtn.addEventListener('click', toggleAimMode);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && mode === 'playing') {
      mode = 'paused';
      if (run) {
        run.aim.active = false;
        ui.pauseSeedEyebrow.textContent = `PAUSED // SEED #${run.seed}`;
      }
      PWA.setWakeLock(false);
      ui.pauseOverlay.hidden = false;
    }
  });

  // Init
  syncToggleLabels();
  syncTitleStats();
  syncChallengeBanner();

  let lastTs = performance.now();
  function frame(now) {
    const dt = Math.min((now - lastTs) / 1000, 0.05);
    lastTs = now;
    update(dt);
    render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
