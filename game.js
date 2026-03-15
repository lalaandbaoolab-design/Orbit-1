const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d', { alpha: false });

// UI Elements
const mainMenu = document.getElementById('main-menu');
const gameOverMenu = document.getElementById('game-over');
const hud = document.getElementById('hud');
const scoreDisplay = document.getElementById('score');
const finalScoreDisplay = document.getElementById('final-score-value');
const healthBar = document.getElementById('health-bar');
const startBtn = document.getElementById('start-btn');
const restartBtn = document.getElementById('restart-btn');

// Game State
let gameState = 'MENU';
let animationId;
let lastTime = 0;
let score = 0;
let health = 100;
let baseGameSpeed = 8;
let gameSpeed = baseGameSpeed;
let frameCount = 0;

// Resize canvas
function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// Input Handling
const keys = { ArrowUp: false, ArrowDown: false, w: false, s: false };
window.addEventListener('keydown', (e) => { if (keys.hasOwnProperty(e.key)) keys[e.key] = true; });
window.addEventListener('keyup', (e) => { if (keys.hasOwnProperty(e.key)) keys[e.key] = false; });

// Particles
class Particle {
    constructor(x, y, color, size, speedX, speedY, life) {
        this.x = x;
        this.y = y;
        this.color = color;
        this.size = size;
        this.speedX = speedX;
        this.speedY = speedY;
        this.life = life;
        this.maxLife = life;
    }
    update() {
        this.x += this.speedX;
        this.y += this.speedY;
        this.life--;
    }
    draw(ctx) {
        ctx.save();
        ctx.globalAlpha = this.life / this.maxLife;
        ctx.fillStyle = this.color;
        ctx.shadowBlur = 10;
        ctx.shadowColor = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }
}

// Entities arrays
let particles = [];
let obstacles = [];
let collectibles = [];

function createExplosion(x, y, color, count) {
    for (let i = 0; i < count; i++) {
        particles.push(new Particle(
            x, y, color, Math.random() * 4 + 1,
            (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10,
            Math.random() * 30 + 10
        ));
    }
}

// Player Entity
class Player {
    constructor() {
        this.width = 80;
        this.height = 30;
        this.x = canvas.width * 0.15;
        this.y = canvas.height / 2;
        this.vy = 0;
        this.acceleration = 0.6;
        this.friction = 0.9;
        this.color = '#0ff';
        this.hitbox = { width: 60, height: 20 }; // Slightly smaller hitbox
    }

    update(deltaTime) {
        if (keys.ArrowUp || keys.w) this.vy -= this.acceleration;
        if (keys.ArrowDown || keys.s) this.vy += this.acceleration;
        
        this.vy *= this.friction;
        this.y += this.vy * (deltaTime / 16);

        if (this.y < this.height / 2) { this.y = this.height / 2; this.vy = 0; }
        if (this.y > canvas.height - this.height / 2) { this.y = canvas.height - this.height / 2; this.vy = 0; }

        // Engine trail particles
        if (Math.random() > 0.3) {
            particles.push(new Particle(
                this.x - this.width / 2, this.y,
                this.color, Math.random() * 3 + 1,
                -Math.random() * 5 - gameSpeed, (Math.random() - 0.5) * 2,
                Math.random() * 20 + 10
            ));
        }
    }

    draw(ctx) {
        ctx.save();
        ctx.translate(this.x, this.y);
        
        ctx.fillStyle = '#fff';
        ctx.shadowBlur = 20;
        ctx.shadowColor = this.color;
        
        ctx.beginPath();
        ctx.moveTo(this.width / 2, 0); // Nose
        ctx.lineTo(-this.width / 2, -this.height / 2); // Top tail
        ctx.lineTo(-this.width / 2 + 15, 0); // Engine indent
        ctx.lineTo(-this.width / 2, this.height / 2); // Bottom tail
        ctx.closePath();
        ctx.fill();
        
        // Thrust core
        ctx.fillStyle = '#fff';
        ctx.shadowBlur = 30;
        ctx.beginPath();
        ctx.arc(-this.width / 2 + 5, 0, 8 + Math.random() * 4, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
    }
}

// Obstacles (Lasers, Debris)
class Obstacle {
    constructor() {
        this.width = Math.random() * 50 + 30;
        this.height = Math.random() * 100 + 50;
        this.x = canvas.width + this.width;
        this.y = Math.random() * (canvas.height - this.height) + this.height/2;
        this.color = '#f0f'; // Neon Magenta / Red
        this.markedForDeletion = false;
        
        // Make some obstacles move up/down
        this.vy = (Math.random() - 0.5) * 4;
    }
    update() {
        this.x -= gameSpeed * 1.2;
        this.y += this.vy;
        
        // Bounce off top/bottom
        if (this.y < this.height/2 || this.y > canvas.height - this.height/2) {
            this.vy *= -1;
        }

        if (this.x + this.width < 0) this.markedForDeletion = true;
    }
    draw(ctx) {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.fillStyle = '#220022';
        ctx.strokeStyle = this.color;
        ctx.lineWidth = 3;
        ctx.shadowBlur = 15;
        ctx.shadowColor = this.color;
        
        ctx.beginPath();
        ctx.rect(-this.width/2, -this.height/2, this.width, this.height);
        ctx.fill();
        ctx.stroke();
        
        // Inner glowing core
        ctx.fillStyle = this.color;
        ctx.globalAlpha = 0.5;
        ctx.fillRect(-this.width/4, -this.height/4, this.width/2, this.height/2);
        
        ctx.restore();
    }
}

// Collectibles (Artifacts)
class Collectible {
    constructor() {
        this.size = 20;
        this.x = canvas.width + this.size;
        this.y = Math.random() * (canvas.height - this.size*2) + this.size;
        this.color = '#0088ff'; // Neon Blue
        this.markedForDeletion = false;
        this.angle = 0;
    }
    update() {
        this.x -= gameSpeed;
        this.angle += 0.05;
        if (this.x + this.size < 0) this.markedForDeletion = true;
    }
    draw(ctx) {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle);
        
        ctx.fillStyle = this.color;
        ctx.shadowBlur = 20;
        ctx.shadowColor = this.color;
        
        ctx.beginPath();
        ctx.moveTo(0, -this.size);
        ctx.lineTo(this.size, 0);
        ctx.lineTo(0, this.size);
        ctx.lineTo(-this.size, 0);
        ctx.closePath();
        ctx.fill();
        
        ctx.fillStyle = '#fff';
        ctx.globalAlpha = 0.8;
        ctx.beginPath();
        ctx.arc(0, 0, this.size/3, 0, Math.PI*2);
        ctx.fill();
        
        ctx.restore();
    }
}

class Background {
    constructor() {
        this.x = 0;
        this.cityObjects = [];
        for(let i = 0; i < 50; i++) {
            this.cityObjects.push({
                x: Math.random() * canvas.width,
                y: Math.random() * canvas.height,
                size: Math.random() * 3 + 1,
                color: Math.random() > 0.5 ? '#0ff' : '#f0f'
            });
        }
    }
    update() {
        this.x -= gameSpeed * 0.5;
        if (this.x <= -100) this.x = 0;
        
        // Parallax city lights
        this.cityObjects.forEach(obj => {
            obj.x -= gameSpeed * 0.2;
            if (obj.x < 0) {
                obj.x = canvas.width;
                obj.y = Math.random() * canvas.height;
            }
        });
    }
    draw(ctx) {
        ctx.fillStyle = '#050510';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        
        // Draw city lights layer
        ctx.save();
        this.cityObjects.forEach(obj => {
            ctx.fillStyle = obj.color;
            ctx.shadowBlur = 5;
            ctx.shadowColor = obj.color;
            ctx.globalAlpha = 0.6;
            ctx.beginPath();
            ctx.arc(obj.x, obj.y, obj.size, 0, Math.PI*2);
            ctx.fill();
        });
        ctx.restore();

        // Speed lines / Grid
        ctx.strokeStyle = 'rgba(0, 255, 255, 0.05)';
        ctx.lineWidth = 2;
        for (let i = 0; i < canvas.height; i += 100) {
            ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(canvas.width, i); ctx.stroke();
        }
        for (let i = this.x; i < canvas.width; i += 100) {
            ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, canvas.height); ctx.stroke();
        }
    }
}

let player;
let bg;

function init() {
    player = new Player();
    bg = new Background();
    obstacles = [];
    collectibles = [];
    particles = [];
    score = 0;
    health = 100;
    gameSpeed = baseGameSpeed;
    frameCount = 0;
    updateHUD();
}

function updateHUD() {
    scoreDisplay.innerText = Math.floor(score);
    healthBar.style.width = Math.max(0, health) + '%';
    healthBar.style.backgroundColor = health < 30 ? '#f00' : 'var(--neon-red)';
}

function checkCollision(rect1, rect2) {
    return (
        rect1.x - rect1.width/2 < rect2.x + rect2.width/2 &&
        rect1.x + rect1.width/2 > rect2.x - rect2.width/2 &&
        rect1.y - rect1.height/2 < rect2.y + rect2.height/2 &&
        rect1.y + rect1.height/2 > rect2.y - rect2.height/2
    );
}

function handleEntities(deltaTime) {
    // Generate entities mapping game speed and frame count
    if (frameCount % Math.max(30, Math.floor(100 - gameSpeed * 2)) === 0) {
        obstacles.push(new Obstacle());
    }
    if (frameCount % Math.max(40, Math.floor(120 - gameSpeed)) === 0) {
        collectibles.push(new Collectible());
    }

    // Process Obstacles
    obstacles.forEach(obs => {
        obs.update();
        obs.draw(ctx);
        // Collision with player
        if (checkCollision(
            {x: player.x, y: player.y, width: player.hitbox.width, height: player.hitbox.height},
            {x: obs.x, y: obs.y, width: obs.width, height: obs.height}
        )) {
            obs.markedForDeletion = true;
            health -= 25;
            createExplosion(player.x, player.y, '#f00', 30); // Damage explosion
            
            // Camera shake effect could go here
            ctx.translate((Math.random()-0.5)*20, (Math.random()-0.5)*20);
            
            if (health <= 0) gameOver();
        }
    });

    // Process Collectibles
    collectibles.forEach(col => {
        col.update();
        col.draw(ctx);
        // Custom collision for collectible (simulated rect)
        if (checkCollision(
            {x: player.x, y: player.y, width: player.hitbox.width, height: player.hitbox.height},
            {x: col.x, y: col.y, width: col.size*2, height: col.size*2}
        )) {
            col.markedForDeletion = true;
            score += 50;
            createExplosion(col.x, col.y, '#0ff', 15); // Pickup effect
        }
    });

    // Process Particles
    particles.forEach(p => {
        p.update();
        p.draw(ctx);
    });

    // Filtering out deleted entities
    obstacles = obstacles.filter(o => !o.markedForDeletion);
    collectibles = collectibles.filter(c => !c.markedForDeletion);
    particles = particles.filter(p => p.life > 0);
}

function gameLoop(timestamp) {
    if (gameState !== 'PLAYING') return;

    let deltaTime = timestamp - lastTime;
    if (deltaTime > 100) deltaTime = 16; // Prevent huge jumps if tab was inactive
    lastTime = timestamp;

    ctx.save(); // Save base transform
    bg.update();
    bg.draw(ctx);

    player.update(deltaTime);
    player.draw(ctx);

    handleEntities(deltaTime);

    ctx.restore(); // Restore transform (clears any camera shake)

    frameCount++;
    score += (gameSpeed * deltaTime) / 1000; // Base score over time
    gameSpeed += 0.002; // Gradually increase difficulty

    updateHUD();

    if (gameState === 'PLAYING') {
        animationId = requestAnimationFrame(gameLoop);
    }
}

function startGame() {
    init();
    gameState = 'PLAYING';
    
    mainMenu.classList.remove('active');
    mainMenu.classList.add('hidden');
    gameOverMenu.classList.remove('active');
    gameOverMenu.classList.add('hidden');
    hud.classList.remove('hidden');

    lastTime = performance.now();
    animationId = requestAnimationFrame(gameLoop);
}

function gameOver() {
    gameState = 'GAMEOVER';
    
    // Final massive explosion
    createExplosion(player.x, player.y, '#fff', 100);
    createExplosion(player.x, player.y, '#f00', 50);

    // Let particles render a few more frames before fully stopping
    let overFrames = 0;
    function renderOver() {
        ctx.fillStyle = 'rgba(0,0,0,0.1)';
        ctx.fillRect(0,0,canvas.width,canvas.height);
        
        particles.forEach(p => { p.update(); p.draw(ctx); });
        particles = particles.filter(p => p.life > 0);
        
        overFrames++;
        if (overFrames < 60) {
            requestAnimationFrame(renderOver);
        } else {
            hud.classList.add('hidden');
            gameOverMenu.classList.remove('hidden');
            gameOverMenu.classList.add('active');
            finalScoreDisplay.innerText = Math.floor(score);
        }
    }
    requestAnimationFrame(renderOver);
}

startBtn.addEventListener('click', startGame);
restartBtn.addEventListener('click', startGame);

// Draw initial background
bg = new Background();
bg.draw(ctx);
