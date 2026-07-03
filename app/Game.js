'use client';
import { useEffect, useRef, useState } from 'react';

const W = 800;
const H = 600;

// ---- Sprite sheet config -----------------------------------------------
// Set USE_SPRITES = true after you slice your sheet into these regions.
// Each region = { sx, sy, sw, sh } inside /public/sprites.png
const USE_SPRITES = true;
const SPRITES = {
  ship:      { sx: 0,   sy: 0,   sw: 32, sh: 32 },
  large:     { sx: 0,   sy: 32,  sw: 48, sh: 48 },
  medium:    { sx: 48,  sy: 32,  sw: 32, sh: 32 },
  small:     { sx: 80,  sy: 32,  sw: 16, sh: 16 },
  explosion: { sx: 0,   sy: 96,  sw: 32, sh: 32 }
};
// ------------------------------------------------------------------------

const SIZES = { large: 40, medium: 22, small: 12 };

function rand(min, max) { return Math.random() * (max - min) + min; }
function wrap(v, max) { return (v + max) % max; }

// Pre-generate irregular vector shapes for each asteroid so they look Atari-ish
function makeAsteroidShape(radius) {
  const points = [];
  const n = 10 + Math.floor(Math.random() * 4);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = radius * (0.7 + Math.random() * 0.5);
    points.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
  }
  return points;
}

function spawnAsteroid(size, x, y) {
  return {
    size,
    x: x ?? rand(0, W),
    y: y ?? rand(0, H),
    vx: rand(-1.2, 1.2),
    vy: rand(-1.2, 1.2),
    rot: rand(0, Math.PI * 2),
    vrot: rand(-0.02, 0.02),
    radius: SIZES[size],
    shape: makeAsteroidShape(SIZES[size])
  };
}

function initLevel(level) {
  const big = 3 + Math.floor(level / 2);
  const med = 4 + level;
  const sml = 6 + level * 2;
  const list = [];
  for (let i = 0; i < big; i++) list.push(spawnAsteroid('large'));
  for (let i = 0; i < med; i++) list.push(spawnAsteroid('medium'));
  for (let i = 0; i < sml; i++) list.push(spawnAsteroid('small'));
  // avoid spawning on player
  return list.filter(a => Math.hypot(a.x - W / 2, a.y - H / 2) > 100);
}

export default function Game() {
  const canvasRef = useRef(null);
  const stateRef = useRef(null);
  const [ui, setUi] = useState({ score: 0, lives: 3, level: 1, status: 'title' });

  // Load sprite sheet + sounds once
  const assetsRef = useRef({ sprites: null, sfx: {} });
  useEffect(() => {
    if (USE_SPRITES) {
      const img = new Image();
      img.src = '/sprites.png';
      img.onload = () => { assetsRef.current.sprites = img; };
    }
    const load = (name, src) => {
      const a = new Audio(src);
      a.preload = 'auto';
      assetsRef.current.sfx[name] = a;
    };
    load('fire', '/sounds/fire.wav');
    load('die', '/sounds/die.wav');
    load('boom', '/sounds/boom.wav');
    load('win', '/sounds/win.wav');
  }, []);

  const play = (name) => {
    const a = assetsRef.current.sfx[name];
    if (!a) return;
    try { a.currentTime = 0; a.play(); } catch (_) {}
  };

  const startGame = () => {
    stateRef.current = {
      ship: {
        x: W / 2, y: H / 2, vx: 0, vy: 0, angle: -Math.PI / 2,
        thrusting: false, invuln: 120, alive: true
      },
      bullets: [],
      asteroids: initLevel(1),
      explosions: [],
      score: 0,
      lives: 3,
      level: 1,
      status: 'playing',
      keys: {}
    };
    setUi({ score: 0, lives: 3, level: 1, status: 'playing' });
  };

  // Input
  useEffect(() => {
    const down = (e) => {
      const s = stateRef.current; if (!s) return;
      s.keys[e.code] = true;
      if (e.code === 'Space') e.preventDefault();
    };
    const up = (e) => {
      const s = stateRef.current; if (!s) return;
      s.keys[e.code] = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  // Game loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    let raf;

    let lastShot = 0;

    const drawShipVector = (x, y, angle, thrust) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(-10, -9);
      ctx.lineTo(-6, 0);
      ctx.lineTo(-10, 9);
      ctx.closePath();
      ctx.stroke();
      if (thrust && Math.random() > 0.3) {
        ctx.beginPath();
        ctx.moveTo(-6, -4);
        ctx.lineTo(-16, 0);
        ctx.lineTo(-6, 4);
        ctx.stroke();
      }
      ctx.restore();
    };

    const drawAsteroidVector = (a) => {
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.rotate(a.rot);
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      a.shape.forEach((p, i) => {
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    };

    const drawSprite = (region, x, y, size, angle = 0) => {
      const img = assetsRef.current.sprites;
      if (!img) return false;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.drawImage(img, region.sx, region.sy, region.sw, region.sh,
                    -size, -size, size * 2, size * 2);
      ctx.restore();
      return true;
    };

    const tick = () => {
      const s = stateRef.current;
      // Clear
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);

      if (!s || s.status !== 'playing') {
        raf = requestAnimationFrame(tick);
        return;
      }

      const k = s.keys;
      const ship = s.ship;

      // Ship controls
      if (ship.alive) {
        if (k['ArrowLeft']) ship.angle -= 0.06;
        if (k['ArrowRight']) ship.angle += 0.06;
        ship.thrusting = !!k['ArrowUp'];
        if (ship.thrusting) {
          ship.vx += Math.cos(ship.angle) * 0.12;
          ship.vy += Math.sin(ship.angle) * 0.12;
        }
        // friction
        ship.vx *= 0.99; ship.vy *= 0.99;
        // cap
        const spd = Math.hypot(ship.vx, ship.vy);
        if (spd > 6) { ship.vx *= 6 / spd; ship.vy *= 6 / spd; }
        ship.x = wrap(ship.x + ship.vx, W);
        ship.y = wrap(ship.y + ship.vy, H);
        if (ship.invuln > 0) ship.invuln--;

        // Fire
        const now = performance.now();
        if (k['Space'] && now - lastShot > 220) {
          lastShot = now;
          s.bullets.push({
            x: ship.x + Math.cos(ship.angle) * 14,
            y: ship.y + Math.sin(ship.angle) * 14,
            vx: Math.cos(ship.angle) * 8 + ship.vx,
            vy: Math.sin(ship.angle) * 8 + ship.vy,
            life: 60
          });
          play('fire');
        }
      }

      // Bullets
      s.bullets = s.bullets.filter(b => b.life > 0);
      s.bullets.forEach(b => {
        b.x = wrap(b.x + b.vx, W);
        b.y = wrap(b.y + b.vy, H);
        b.life--;
      });

      // Asteroids move
      s.asteroids.forEach(a => {
        a.x = wrap(a.x + a.vx, W);
        a.y = wrap(a.y + a.vy, H);
        a.rot += a.vrot;
      });

      // Bullet <-> asteroid collisions
      for (let i = s.asteroids.length - 1; i >= 0; i--) {
        const a = s.asteroids[i];
        for (let j = s.bullets.length - 1; j >= 0; j--) {
          const b = s.bullets[j];
          if (Math.hypot(a.x - b.x, a.y - b.y) < a.radius) {
            s.bullets.splice(j, 1);
            s.asteroids.splice(i, 1);
            s.score += 100;
            s.explosions.push({ x: a.x, y: a.y, life: 20 });
            play('boom');
            if (a.size === 'large') {
              s.asteroids.push(spawnAsteroid('medium', a.x, a.y));
              s.asteroids.push(spawnAsteroid('medium', a.x, a.y));
            } else if (a.size === 'medium') {
              s.asteroids.push(spawnAsteroid('small', a.x, a.y));
              s.asteroids.push(spawnAsteroid('small', a.x, a.y));
            }
            break;
          }
        }
      }

      // Ship <-> asteroid
      if (ship.alive && ship.invuln <= 0) {
        for (const a of s.asteroids) {
          if (Math.hypot(a.x - ship.x, a.y - ship.y) < a.radius + 10) {
            s.lives--;
            play('die');
            s.explosions.push({ x: ship.x, y: ship.y, life: 30 });
            if (s.lives <= 0) {
              s.status = 'gameover';
              setUi({ score: s.score, lives: 0, level: s.level, status: 'gameover' });
            } else {
              ship.x = W / 2; ship.y = H / 2;
              ship.vx = 0; ship.vy = 0;
              ship.invuln = 150;
            }
            break;
          }
        }
      }

      // Level clear
      if (s.asteroids.length === 0 && s.status === 'playing') {
        play('win');
        s.level++;
        s.asteroids = initLevel(s.level);
        ship.invuln = 120;
      }

      // ---- Draw ----
      // Asteroids
      s.asteroids.forEach(a => {
        const spriteKey = a.size;
        const drawn = USE_SPRITES && drawSprite(SPRITES[spriteKey], a.x, a.y, a.radius, a.rot);
        if (!drawn) drawAsteroidVector(a);
      });

      // Bullets
      ctx.fillStyle = '#fff';
      s.bullets.forEach(b => ctx.fillRect(b.x - 1.5, b.y - 1.5, 3, 3));

      // Ship (flicker while invuln)
      if (ship.alive && (ship.invuln <= 0 || Math.floor(ship.invuln / 6) % 2 === 0)) {
        const drawn = USE_SPRITES && drawSprite(SPRITES.ship, ship.x, ship.y, 16, ship.angle);
        if (!drawn) drawShipVector(ship.x, ship.y, ship.angle, ship.thrusting);
      }

      // Explosions
      s.explosions = s.explosions.filter(e => e.life > 0);
      s.explosions.forEach(e => {
        e.life--;
        const r = (30 - e.life) * 1.2;
        ctx.strokeStyle = '#fff';
        ctx.beginPath();
        ctx.arc(e.x, e.y, r, 0, Math.PI * 2);
        ctx.stroke();
      });

      // HUD
      ctx.fillStyle = '#fff';
      ctx.font = '18px "Press Start 2P", monospace';
      ctx.textAlign = 'left';
      ctx.fillText(String(s.score).padStart(6, '0'), 20, 32);

      // Lives (top right, ship icons)
      for (let i = 0; i < s.lives; i++) {
        const lx = W - 30 - i * 24;
        drawShipVector(lx, 24, -Math.PI / 2, false);
      }

      // Level indicator (bottom center, subtle)
      ctx.textAlign = 'center';
      ctx.font = '10px "Press Start 2P", monospace';
      ctx.fillText(`WAVE ${s.level}`, W / 2, H - 12);

      // Sync UI occasionally (cheap)
      if (s.score !== ui.score || s.lives !== ui.lives || s.level !== ui.level) {
        setUi({ score: s.score, lives: s.lives, level: s.level, status: s.status });
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="crt" style={{ width: W, height: H }}>
      <canvas ref={canvasRef} width={W} height={H} />
      {ui.status !== 'playing' && (
        <div className="overlay">
          {ui.status === 'title' && (
            <>
              <h1>ASTEROIDS</h1>
              <p>ARROW KEYS TO FLY · SPACE TO FIRE</p>
              <button onClick={startGame}>PRESS START</button>
            </>
          )}
          {ui.status === 'gameover' && (
            <>
              <h1>GAME OVER</h1>
              <p>SCORE {String(ui.score).padStart(6, '0')}</p>
              <button onClick={startGame}>PLAY AGAIN</button>
            </>
          )}
        </div>
      )}
    </div>
  );
}