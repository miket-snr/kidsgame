// ──────────────────────────────────────────────
//  Alien Shooter – kids coordination game
// ──────────────────────────────────────────────

const canvas  = document.getElementById('gameCanvas');
const ctx     = canvas.getContext('2d');

// ── UI references ─────────────────────────────
const scoreEl   = document.getElementById('score');
const livesEl   = document.getElementById('lives');
const levelEl   = document.getElementById('level');
const overlay   = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayMsg   = document.getElementById('overlay-msg');
const overlayScore = document.getElementById('overlay-score');
const overlayBtn   = document.getElementById('overlay-btn');

// ── Responsive canvas size ────────────────────
function resizeCanvas() {
  const maxW = Math.min(window.innerWidth  - 20, 640);
  const maxH = Math.min(window.innerHeight - 180, 520);
  canvas.width  = maxW;
  canvas.height = maxH;
}
resizeCanvas();
window.addEventListener('resize', () => { resizeCanvas(); if (!running) draw(); });

// ── Game constants / config ────────────────────
const PLAYER_W   = 48;
const PLAYER_H   = 36;
const BULLET_W   = 6;
const BULLET_H   = 18;
const ALIEN_COLS = 9;
const ALIEN_ROWS = 3;
const ALIEN_W    = 42;
const ALIEN_H    = 32;
const ALIEN_PAD_X = 8;
const ALIEN_PAD_Y = 8;

// ── Game state ─────────────────────────────────
let player, bullets, aliens, particles;
let score, lives, level;
let alienDir, alienSpeed, alienDropDistance;
let running = false;
let animId  = null;
let lastTime = 0;

// ── Keyboard & touch state ─────────────────────
const keys = {};
document.addEventListener('keydown', e => { keys[e.code] = true;  handleShootKey(e); });
document.addEventListener('keyup',   e => { keys[e.code] = false; });

// Touch controls: tap = shoot, swipe left/right = move
let touchStartX = null;
canvas.addEventListener('touchstart', e => {
  e.preventDefault();
  touchStartX = e.touches[0].clientX;
}, { passive: false });
canvas.addEventListener('touchend', e => {
  e.preventDefault();
  const dx = e.changedTouches[0].clientX - touchStartX;
  if (Math.abs(dx) < 20) {
    // tap → shoot
    shootBullet();
  } else {
    // swipe
    keys['swipe'] = dx < 0 ? 'left' : 'right';
    setTimeout(() => { keys['swipe'] = null; }, 200);
  }
}, { passive: false });

// ── Overlay button ─────────────────────────────
overlayBtn.addEventListener('click', startGame);

// ── Helper: shoot key ─────────────────────────
let shootCooldown = 0;
function handleShootKey(e) {
  if (!running) return;
  if (e.code === 'Space') { e.preventDefault(); shootBullet(); }
}

// ── Initialise / reset game state ─────────────
function startGame() {
  overlay.classList.add('hidden');
  score = 0; lives = 3; level = 1;
  updateHUD();
  initRound();
  running = true;
  lastTime = performance.now();
  if (animId) cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

function initRound() {
  // Player
  player = {
    x: canvas.width / 2 - PLAYER_W / 2,
    y: canvas.height - PLAYER_H - 12,
    speed: 5 + level * 0.5,
    w: PLAYER_W, h: PLAYER_H
  };

  // Bullets & particles
  bullets   = [];
  particles = [];
  shootCooldown = 0;

  // Alien grid
  alienDir   = 1;
  alienSpeed = 1 + (level - 1) * 0.4;
  alienDropDistance = 18;
  aliens = [];

  const gridW = ALIEN_COLS * (ALIEN_W + ALIEN_PAD_X) - ALIEN_PAD_X;
  const startX = (canvas.width - gridW) / 2;

  for (let r = 0; r < ALIEN_ROWS; r++) {
    for (let c = 0; c < ALIEN_COLS; c++) {
      aliens.push({
        x: startX + c * (ALIEN_W + ALIEN_PAD_X),
        y: 40 + r * (ALIEN_H + ALIEN_PAD_Y),
        w: ALIEN_W, h: ALIEN_H,
        alive: true,
        type: r,         // 0 = top (harder), 1 = mid, 2 = bottom (easier)
        frame: 0,
        frameTimer: 0
      });
    }
  }
}

// ── HUD update ────────────────────────────────
function updateHUD() {
  scoreEl.textContent = score;
  livesEl.textContent = lives;
  levelEl.textContent = level;
}

// ── Shoot ─────────────────────────────────────
function shootBullet() {
  if (!running || shootCooldown > 0) return;
  bullets.push({
    x: player.x + player.w / 2 - BULLET_W / 2,
    y: player.y,
    w: BULLET_W, h: BULLET_H,
    speed: 10
  });
  shootCooldown = 18; // frames
}

// ── Particle explosion ─────────────────────────
function spawnParticles(cx, cy, color) {
  for (let i = 0; i < 14; i++) {
    const angle = Math.random() * Math.PI * 2;
    const spd   = 2 + Math.random() * 4;
    particles.push({
      x: cx, y: cy,
      vx: Math.cos(angle) * spd,
      vy: Math.sin(angle) * spd,
      life: 1,
      color
    });
  }
}

// ── Main loop ─────────────────────────────────
function loop(ts) {
  const dt = ts - lastTime;
  lastTime = ts;
  update(dt);
  draw();
  if (running) animId = requestAnimationFrame(loop);
}

// ── Update ────────────────────────────────────
function update() {
  if (shootCooldown > 0) shootCooldown--;

  // ── Move player ──────────────────────────────
  const movLeft  = keys['ArrowLeft']  || keys['KeyA'] || keys['swipe'] === 'left';
  const movRight = keys['ArrowRight'] || keys['KeyD'] || keys['swipe'] === 'right';
  if (movLeft)  player.x = Math.max(0, player.x - player.speed);
  if (movRight) player.x = Math.min(canvas.width - player.w, player.x + player.speed);

  // ── Move bullets ─────────────────────────────
  for (const b of bullets) b.y -= b.speed;
  bullets = bullets.filter(b => b.y + b.h > 0);

  // ── Move aliens ──────────────────────────────
  const liveAliens = aliens.filter(a => a.alive);
  let edgeHit = false;

  for (const a of liveAliens) {
    a.x += alienSpeed * alienDir;
    a.frameTimer++;
    if (a.frameTimer > 30) { a.frame ^= 1; a.frameTimer = 0; }
  }

  // Check wall
  const leftMost  = Math.min(...liveAliens.map(a => a.x));
  const rightMost = Math.max(...liveAliens.map(a => a.x + a.w));
  if (rightMost >= canvas.width || leftMost <= 0) {
    alienDir *= -1;
    for (const a of liveAliens) a.y += alienDropDistance;
    edgeHit = true;
  }

  // Speed up as fewer aliens remain
  if (liveAliens.length > 0) {
    const ratio = liveAliens.length / (ALIEN_COLS * ALIEN_ROWS);
    alienSpeed = (1 + (level - 1) * 0.4) * (1 + (1 - ratio) * 1.4);
  }

  // ── Bullet ↔ Alien collision ─────────────────
  for (let bi = bullets.length - 1; bi >= 0; bi--) {
    const b = bullets[bi];
    for (const a of liveAliens) {
      if (rectOverlap(b, a)) {
        a.alive = false;
        bullets.splice(bi, 1);
        score += alienPoints(a.type);
        spawnParticles(a.x + a.w / 2, a.y + a.h / 2, alienColor(a.type));
        updateHUD();
        break;
      }
    }
  }

  // ── Alien reached bottom? ────────────────────
  for (const a of liveAliens) {
    if (a.y + a.h >= player.y) {
      loseLife();
      return;
    }
  }

  // ── Particles ────────────────────────────────
  for (const p of particles) {
    p.x += p.vx; p.y += p.vy;
    p.life -= 0.04;
  }
  particles = particles.filter(p => p.life > 0);

  // ── All aliens dead? ─────────────────────────
  if (liveAliens.length === 0) {
    level++;
    updateHUD();
    initRound();
  }
}

// ── Lose a life ───────────────────────────────
function loseLife() {
  lives--;
  updateHUD();
  if (lives <= 0) {
    running = false;
    showGameOver();
  } else {
    // Flash and restart round
    running = false;
    setTimeout(() => {
      initRound();
      running = true;
      lastTime = performance.now();
      animId = requestAnimationFrame(loop);
    }, 900);
    flashScreen();
  }
}

function flashScreen() {
  canvas.style.transition = 'box-shadow 0.15s';
  canvas.style.boxShadow  = '0 0 60px 20px #ff2200';
  setTimeout(() => { canvas.style.boxShadow = ''; }, 600);
}

// ── Game over overlay ─────────────────────────
function showGameOver() {
  overlayTitle.textContent = '💥 GAME OVER 💥';
  overlayMsg.textContent   = 'The aliens got through!';
  overlayScore.textContent = `Your score: ${score}`;
  overlayScore.classList.remove('hidden');
  overlayBtn.textContent   = '🔄 PLAY AGAIN';
  overlay.classList.remove('hidden');
}

// ── Draw ──────────────────────────────────────
function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Starfield background
  drawStars();

  if (!running && bullets.length === 0 && aliens.filter(a => a.alive).length > 0) return;

  // Aliens
  for (const a of aliens) {
    if (!a.alive) continue;
    drawAlien(a);
  }

  // Player
  drawPlayer();

  // Bullets
  for (const b of bullets) {
    const grad = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
    grad.addColorStop(0, '#fffb00');
    grad.addColorStop(1, '#ff6600');
    ctx.fillStyle = grad;
    ctx.shadowColor = '#ffcc00';
    ctx.shadowBlur  = 10;
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, 3);
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  // Particles
  for (const p of particles) {
    ctx.globalAlpha = p.life;
    ctx.fillStyle   = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3 + p.life * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ── Draw starfield ─────────────────────────────
let stars = null;
function drawStars() {
  if (!stars || stars.length === 0) {
    stars = [];
    for (let i = 0; i < 70; i++) {
      stars.push({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        r: Math.random() * 1.5 + 0.3,
        a: Math.random() * 0.8 + 0.2
      });
    }
  }
  ctx.save();
  for (const s of stars) {
    ctx.globalAlpha = s.a;
    ctx.fillStyle   = '#fff';
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ── Draw player ship ──────────────────────────
function drawPlayer() {
  const x = player.x, y = player.y, w = player.w, h = player.h;
  ctx.save();

  // Engine glow
  ctx.shadowColor = '#00aaff';
  ctx.shadowBlur  = 18;

  // Body
  ctx.fillStyle = '#22ccff';
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y);
  ctx.lineTo(x + w, y + h * 0.7);
  ctx.lineTo(x + w * 0.75, y + h);
  ctx.lineTo(x + w * 0.25, y + h);
  ctx.lineTo(x, y + h * 0.7);
  ctx.closePath();
  ctx.fill();

  // Cockpit
  ctx.fillStyle = '#aaeeff';
  ctx.beginPath();
  ctx.ellipse(x + w / 2, y + h * 0.4, w * 0.18, h * 0.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Wings
  ctx.fillStyle = '#0077aa';
  ctx.beginPath();
  ctx.moveTo(x, y + h * 0.7);
  ctx.lineTo(x - 10, y + h);
  ctx.lineTo(x + w * 0.25, y + h);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(x + w, y + h * 0.7);
  ctx.lineTo(x + w + 10, y + h);
  ctx.lineTo(x + w * 0.75, y + h);
  ctx.closePath();
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.restore();
}

// ── Draw alien ────────────────────────────────
function drawAlien(a) {
  const x = a.x, y = a.y, w = a.w, h = a.h;
  const f = a.frame; // animation frame 0 or 1
  ctx.save();
  ctx.shadowColor = alienColor(a.type);
  ctx.shadowBlur  = 12;

  if (a.type === 0) {
    // Top row – crab-like (green)
    ctx.fillStyle = '#44ff44';
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + h * 0.5, w * 0.4, h * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();
    // eyes
    ctx.fillStyle = '#ff0000';
    ctx.beginPath(); ctx.arc(x + w * 0.35, y + h * 0.4, 4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + w * 0.65, y + h * 0.4, 4, 0, Math.PI * 2); ctx.fill();
    // legs (animated)
    ctx.strokeStyle = '#44ff44';
    ctx.lineWidth = 2;
    const legY = f === 0 ? h * 0.8 : h * 0.9;
    ctx.beginPath(); ctx.moveTo(x + w * 0.15, y + h * 0.6); ctx.lineTo(x, y + legY); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + w * 0.85, y + h * 0.6); ctx.lineTo(x + w, y + legY); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + w * 0.3, y + h * 0.7); ctx.lineTo(x + w * 0.1, y + h); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + w * 0.7, y + h * 0.7); ctx.lineTo(x + w * 0.9, y + h); ctx.stroke();

  } else if (a.type === 1) {
    // Mid row – squid-like (purple)
    ctx.fillStyle = '#cc44ff';
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + h * 0.4, w * 0.38, h * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();
    // dome
    ctx.fillStyle = '#ff88ff';
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + h * 0.3, w * 0.22, h * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();
    // tentacles
    ctx.strokeStyle = '#cc44ff';
    ctx.lineWidth = 2.5;
    const tentY = f === 0 ? y + h : y + h * 0.9;
    for (let i = 0; i < 5; i++) {
      const tx = x + w * (0.1 + i * 0.2);
      ctx.beginPath(); ctx.moveTo(tx, y + h * 0.7); ctx.lineTo(tx, tentY); ctx.stroke();
    }

  } else {
    // Bottom row – classic space invader (orange)
    ctx.fillStyle = '#ff8800';
    ctx.fillRect(x + w * 0.1, y + h * 0.25, w * 0.8, h * 0.5);
    // antennae
    ctx.fillRect(x + w * 0.2, y, w * 0.08, h * 0.3);
    ctx.fillRect(x + w * 0.72, y, w * 0.08, h * 0.3);
    // feet (animated)
    const footOff = f === 0 ? 0 : h * 0.08;
    ctx.fillRect(x + w * 0.1, y + h * 0.75 + footOff, w * 0.22, h * 0.2);
    ctx.fillRect(x + w * 0.68, y + h * 0.75 + footOff, w * 0.22, h * 0.2);
    // eye
    ctx.fillStyle = '#fff';
    ctx.fillRect(x + w * 0.28, y + h * 0.35, w * 0.18, h * 0.2);
    ctx.fillRect(x + w * 0.54, y + h * 0.35, w * 0.18, h * 0.2);
    ctx.fillStyle = '#000';
    ctx.fillRect(x + w * 0.32, y + h * 0.38, w * 0.1, h * 0.14);
    ctx.fillRect(x + w * 0.58, y + h * 0.38, w * 0.1, h * 0.14);
  }

  ctx.shadowBlur = 0;
  ctx.restore();
}

// ── Helpers ───────────────────────────────────
function rectOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x &&
         a.y < b.y + b.h && a.y + a.h > b.y;
}

function alienColor(type) {
  return ['#44ff44', '#cc44ff', '#ff8800'][type];
}

function alienPoints(type) {
  return [30, 20, 10][type];
}
