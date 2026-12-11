(() => {
  'use strict';

  const SEED_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

  function sanitizeSeed(raw) {
    if (!raw) return '';
    return String(raw)
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, '')
      .slice(0, 14);
  }

  function generateSeed(length = 6) {
    let out = '';
    const bytes = new Uint8Array(length);
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < length; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    for (let i = 0; i < length; i++) {
      out += SEED_ALPHABET[bytes[i] % SEED_ALPHABET.length];
    }
    return out;
  }

  // Deterministic FNV-1a 32-bit hash + Mulberry32 PRNG
  function hashSeed(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function createRng(seedStr) {
    let a = hashSeed(String(seedStr || 'AETHER')) || 0x9e3779b9;
    return function nextRandom() {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function parseChallengeParams() {
    try {
      const params = new URLSearchParams(window.location.search);
      const seed = sanitizeSeed(params.get('seed'));
      const rawTarget = Number(params.get('target'));
      const targetScore = Number.isFinite(rawTarget) && rawTarget > 0 ? Math.floor(rawTarget) : 0;
      return {
        hasChallenge: Boolean(seed),
        seed,
        targetScore,
      };
    } catch {
      return { hasChallenge: false, seed: '', targetScore: 0 };
    }
  }

  function buildChallengeUrl(seed, score = 0) {
    const cleanSeed = sanitizeSeed(seed) || generateSeed();
    const base = `${window.location.origin}${window.location.pathname}`;
    const params = new URLSearchParams();
    params.set('seed', cleanSeed);
    if (score > 0) params.set('target', String(Math.floor(score)));
    return `${base}?${params.toString()}`;
  }

  function getDisplayHost() {
    if (window.location.protocol === 'file:') return 'AETHER SLASH // LOCAL';
    return `${window.location.host}${window.location.pathname}`.replace(/\/+$/, '');
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function renderPosterBlob(summary) {
    return new Promise((resolve) => {
      const W = 900;
      const H = 1200;
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const ctx = c.getContext('2d');
      const fontStack = '"Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", -apple-system, BlinkMacSystemFont, sans-serif';

      // Background gradient
      const bg = ctx.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, '#0a0f1f');
      bg.addColorStop(0.55, '#070a14');
      bg.addColorStop(1, '#05070d');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Ambient glows
      const glow1 = ctx.createRadialGradient(160, 180, 20, 160, 180, 420);
      glow1.addColorStop(0, 'rgba(34, 211, 238, 0.22)');
      glow1.addColorStop(1, 'rgba(34, 211, 238, 0)');
      ctx.fillStyle = glow1;
      ctx.fillRect(0, 0, W, H);

      const glow2 = ctx.createRadialGradient(760, 960, 20, 760, 960, 460);
      glow2.addColorStop(0, summary.isNewBest ? 'rgba(251, 191, 36, 0.24)' : 'rgba(244, 114, 182, 0.2)');
      glow2.addColorStop(1, 'rgba(244, 114, 182, 0)');
      ctx.fillStyle = glow2;
      ctx.fillRect(0, 0, W, H);

      // Subtle cyber grid
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.065)';
      ctx.lineWidth = 1;
      for (let x = 45; x < W; x += 60) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
        ctx.stroke();
      }
      for (let y = 45; y < H; y += 60) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
      }

      // Decorative diagonal slash beam
      ctx.save();
      const slashGrad = ctx.createLinearGradient(90, 960, 820, 160);
      slashGrad.addColorStop(0, 'rgba(34, 211, 238, 0)');
      slashGrad.addColorStop(0.5, 'rgba(34, 211, 238, 0.22)');
      slashGrad.addColorStop(1, 'rgba(244, 114, 182, 0)');
      ctx.strokeStyle = slashGrad;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(70, 940);
      ctx.lineTo(830, 170);
      ctx.stroke();
      ctx.restore();

      // Outer frame
      drawRoundedRect(ctx, 44, 44, W - 88, H - 88, 36);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Header Eyebrow + Seed Pill
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = `800 20px ${fontStack}`;
      ctx.fillStyle = '#22d3ee';
      ctx.fillText('RUN REPORT // ZERO-BUILD PWA', 88, 112);

      const seedLabel = `SEED #${summary.seed}`;
      ctx.font = `800 20px ${fontStack}`;
      const seedW = ctx.measureText(seedLabel).width + 36;
      drawRoundedRect(ctx, W - 88 - seedW, 92, seedW, 40, 20);
      ctx.fillStyle = 'rgba(34, 211, 238, 0.14)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#cffafe';
      ctx.textAlign = 'center';
      ctx.fillText(seedLabel, W - 88 - seedW / 2, 113);

      // Game Title
      ctx.textAlign = 'left';
      ctx.font = `900 72px ${fontStack}`;
      ctx.fillStyle = '#f8fafc';
      ctx.fillText('AETHER', 88, 198);

      const titleGrad = ctx.createLinearGradient(88, 240, 420, 290);
      titleGrad.addColorStop(0, '#22d3ee');
      titleGrad.addColorStop(0.55, '#f8fafc');
      titleGrad.addColorStop(1, '#f472b6');
      ctx.fillStyle = titleGrad;
      ctx.fillText('SLASH', 88, 272);

      // Score Card
      drawRoundedRect(ctx, 88, 340, W - 176, 250, 28);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
      ctx.fill();
      ctx.strokeStyle = summary.isNewBest ? 'rgba(251, 191, 36, 0.55)' : 'rgba(148, 163, 184, 0.2)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.font = `700 20px ${fontStack}`;
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('FINAL SCORE', W / 2, 396);

      ctx.font = `900 96px ${fontStack}`;
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(summary.score.toLocaleString(), W / 2, 480);

      // Badges inside score card
      const badges = [];
      if (summary.isNewBest) {
        badges.push({ text: 'NEW RECORD', bg: 'rgba(251, 191, 36, 0.22)', border: '#fbbf24', color: '#fde047' });
      }
      if (summary.targetScore > 0) {
        const beat = summary.score > summary.targetScore;
        badges.push({
          text: beat
            ? `도전 성공 (목표 ${summary.targetScore.toLocaleString()})`
            : `도전 목표 ${summary.targetScore.toLocaleString()}`,
          bg: beat ? 'rgba(52, 211, 153, 0.22)' : 'rgba(244, 114, 182, 0.16)',
          border: beat ? '#34d399' : '#f472b6',
          color: beat ? '#6ee7b7' : '#fbcfe8',
        });
      }

      if (badges.length > 0) {
        ctx.font = `800 18px ${fontStack}`;
        const widths = badges.map((b) => ctx.measureText(b.text).width + 34);
        const totalW = widths.reduce((a, b) => a + b, 0) + (badges.length - 1) * 14;
        let bx = (W - totalW) / 2;
        badges.forEach((b, i) => {
          const bw = widths[i];
          drawRoundedRect(ctx, bx, 534, bw, 36, 18);
          ctx.fillStyle = b.bg;
          ctx.fill();
          ctx.strokeStyle = b.border;
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.fillStyle = b.color;
          ctx.fillText(b.text, bx + bw / 2, 553);
          bx += bw + 14;
        });
      }

      // 3 Stat Tiles
      const stats = [
        { label: 'WAVE', value: String(summary.wave), accent: '#22d3ee' },
        { label: 'MAX COMBO', value: `x${summary.maxCombo}`, accent: '#fbbf24' },
        { label: 'SLICES', value: String(summary.kills), accent: '#f472b6' },
      ];
      const gap = 20;
      const tileW = (W - 176 - gap * 2) / 3;
      stats.forEach((st, idx) => {
        const tx = 88 + idx * (tileW + gap);
        const ty = 620;
        drawRoundedRect(ctx, tx, ty, tileW, 138, 22);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.font = `700 18px ${fontStack}`;
        ctx.fillStyle = '#94a3b8';
        ctx.fillText(st.label, tx + tileW / 2, ty + 44);

        ctx.font = `900 46px ${fontStack}`;
        ctx.fillStyle = st.accent;
        ctx.fillText(st.value, tx + tileW / 2, ty + 96);
      });

      // Build Chips Section
      ctx.textAlign = 'left';
      ctx.font = `700 18px ${fontStack}`;
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('ACTIVE MODULES', 88, 814);

      const buildList = summary.build || [];
      if (buildList.length === 0) {
        ctx.font = `600 22px ${fontStack}`;
        ctx.fillStyle = '#64748b';
        ctx.fillText('기본 기체 (모듈 미장착)', 88, 864);
      } else {
        ctx.font = `700 20px ${fontStack}`;
        let cx = 88;
        let cy = 844;
        const maxRight = W - 88;
        for (const item of buildList) {
          const label = `${item.name} Lv.${item.lv}`;
          const chipW = ctx.measureText(label).width + 36;
          if (cx + chipW > maxRight) {
            cx = 88;
            cy += 52;
          }
          if (cy > 990) break;

          drawRoundedRect(ctx, cx, cy, chipW, 40, 20);
          ctx.fillStyle = 'rgba(30, 41, 59, 0.9)';
          ctx.fill();
          ctx.strokeStyle = item.accent || '#22d3ee';
          ctx.lineWidth = 1.6;
          ctx.stroke();

          ctx.fillStyle = '#f1f5f9';
          ctx.textAlign = 'center';
          ctx.fillText(label, cx + chipW / 2, cy + 21);
          cx += chipW + 12;
        }
      }

      // Footer Divider & Link
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(88, 1044);
      ctx.lineTo(W - 88, 1044);
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.font = `700 20px ${fontStack}`;
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText('같은 시드로 도전하기', 88, 1090);

      ctx.font = `600 18px ${fontStack}`;
      ctx.fillStyle = '#22d3ee';
      ctx.fillText(`${getDisplayHost()}?seed=${summary.seed}`, 88, 1124);

      const dateStr = new Date().toISOString().slice(0, 10);
      ctx.textAlign = 'right';
      ctx.font = `700 18px ${fontStack}`;
      ctx.fillStyle = '#64748b';
      ctx.fillText(dateStr, W - 88, 1106);

      c.toBlob((blob) => resolve(blob), 'image/png');
    });
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
  }

  async function sharePoster(summary) {
    const blob = await renderPosterBlob(summary);
    if (!blob) return 'error';

    const filename = `aether-slash_${summary.seed}_${summary.score}.png`;
    const challengeUrl = buildChallengeUrl(summary.seed, summary.score);
    const shareText = `AETHER SLASH ${summary.score.toLocaleString()}점 (WAVE ${summary.wave} · MAX x${summary.maxCombo})\n같은 시드(#${summary.seed})로 도전해보기: ${challengeUrl}`;

    if (typeof navigator.share === 'function') {
      try {
        const file = new File([blob], filename, { type: 'image/png' });
        if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: 'AETHER SLASH 결과 포스터',
            text: shareText,
          });
          return 'shared';
        }
      } catch (err) {
        if (err && err.name === 'AbortError') return 'cancelled';
      }
    }

    downloadBlob(blob, filename);
    return 'downloaded';
  }

  async function copyChallengeLink(seed, score) {
    const url = buildChallengeUrl(seed, score);
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(url);
        return { ok: true, url };
      }
      const temp = document.createElement('textarea');
      temp.value = url;
      temp.style.position = 'fixed';
      temp.style.opacity = '0';
      document.body.appendChild(temp);
      temp.select();
      document.execCommand('copy');
      temp.remove();
      return { ok: true, url };
    } catch {
      return { ok: false, url };
    }
  }

  window.AetherShare = {
    sanitizeSeed,
    generateSeed,
    createRng,
    parseChallengeParams,
    buildChallengeUrl,
    sharePoster,
    copyChallengeLink,
  };
})();
