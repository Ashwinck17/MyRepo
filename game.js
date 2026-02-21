const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const scoreEl = document.getElementById('score');
const finalScoreEl = document.getElementById('final-score');
const bestScoreEl = document.getElementById('best-score');
const startScreen = document.getElementById('start-screen');
const gameOverScreen = document.getElementById('game-over-screen');
const hud = document.getElementById('hud');
const startBtn = document.getElementById('start-button');
const restartBtn = document.getElementById('restart-button');

// Game constants (Initial values)
canvas.width = 400;
canvas.height = 600;

const GRAVITY = 0.25;
const JUMP = -5.5;
const BASE_PIPE_SPEED = 2.5;
const BASE_PIPE_SPAWN_RATE = 100; // frames
const BASE_PIPE_GAP = 160;
const PIPE_WIDTH = 60;

// Game state
let bird = {
    x: 50,
    y: 300,
    velocity: 0,
    radius: 12,
    rotation: 0
};

let pipes = [];
let frame = 0;
let score = 0;
let bestScore = localStorage.getItem('flappyBestScore') || 0;
let gameActive = false;
let gameEnded = false;

// Audio Context
let audioCtx;
function initAudio() {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
}

function playSound(freq, type, duration, volume = 0.1) {
    if (!audioCtx) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(10, audioCtx.currentTime + duration);

    gain.gain.setValueAtTime(volume, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + duration);

    osc.connect(gain);
    gain.connect(audioCtx.destination);

    osc.start();
    osc.stop(audioCtx.currentTime + duration);
}

function playJumpSound() {
    playSound(400, 'sine', 0.1, 0.1);
}

function playScoreSound() {
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(600, now);
    osc.frequency.exponentialRampToValueAtTime(800, now + 0.1);
    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.2);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(now + 0.2);
}

function playHitSound() {
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(100, now);
    osc.frequency.linearRampToValueAtTime(40, now + 0.5);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.linearRampToValueAtTime(0.01, now + 0.5);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(now + 0.5);
}

// Particle system
let particles = [];

function createParticles(x, y, color = 'white', count = 8) {
    for (let i = 0; i < count; i++) {
        particles.push({
            x: x,
            y: y,
            vx: (Math.random() - 0.5) * 6,
            vy: (Math.random() - 0.5) * 6,
            life: 1.0,
            size: Math.random() * 4 + 2,
            color: color
        });
    }
}

function updateParticles() {
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.life -= 0.02;
        if (p.life <= 0) particles.splice(i, 1);
    }
}

function drawParticles() {
    particles.forEach(p => {
        ctx.fillStyle = p.color === 'white' ? `rgba(255, 255, 255, ${p.life})` : p.color.replace(')', `, ${p.life})`).replace('rgb', 'rgba');
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
    });
}

// Screen Shake
let shakeIntensity = 0;

function applyShake() {
    if (shakeIntensity > 0) {
        const dx = (Math.random() - 0.5) * shakeIntensity;
        const dy = (Math.random() - 0.5) * shakeIntensity;
        ctx.translate(dx, dy);
        shakeIntensity *= 0.9;
        if (shakeIntensity < 0.5) shakeIntensity = 0;
    }
}

// Difficulty variables
let currentPipeSpeed = BASE_PIPE_SPEED;
let currentPipeSpawnRate = BASE_PIPE_SPAWN_RATE;
let currentPipeGap = BASE_PIPE_GAP;

function updateDifficulty() {
    // Increase difficulty every 5 points
    const difficultyLevel = Math.floor(score / 5);
    currentPipeSpeed = BASE_PIPE_SPEED + difficultyLevel * 0.3;
    currentPipeSpawnRate = Math.max(60, BASE_PIPE_SPAWN_RATE - difficultyLevel * 5);
    currentPipeGap = Math.max(120, BASE_PIPE_GAP - difficultyLevel * 4);
}

function drawBird() {
    ctx.save();
    ctx.translate(bird.x, bird.y);

    // Smooth rotation based on velocity
    bird.rotation = Math.min(Math.PI / 4, Math.max(-Math.PI / 4, bird.velocity * 0.1));
    ctx.rotate(bird.rotation);

    // Bird Body Gradient
    const bodyGrad = ctx.createRadialGradient(-5, -5, 2, 0, 0, 20);
    bodyGrad.addColorStop(0, '#FFB75E');
    bodyGrad.addColorStop(1, '#FF8C42');

    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.roundRect(-18, -14, 36, 28, 14);
    ctx.fill();

    // Eye
    ctx.fillStyle = 'white';
    ctx.beginPath();
    ctx.arc(8, -5, 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#1a1a1a';
    ctx.beginPath();
    ctx.arc(10, -5, 3, 0, Math.PI * 2);
    ctx.fill();

    // Shine in eye
    ctx.fillStyle = 'white';
    ctx.beginPath();
    ctx.arc(11, -7, 1.5, 0, Math.PI * 2);
    ctx.fill();

    // Beak
    const beakGrad = ctx.createLinearGradient(16, 0, 26, 0);
    beakGrad.addColorStop(0, '#FF5F6D');
    beakGrad.addColorStop(1, '#FFC371');
    ctx.fillStyle = beakGrad;
    ctx.beginPath();
    ctx.moveTo(16, -2);
    ctx.lineTo(28, 4);
    ctx.lineTo(16, 10);
    ctx.closePath();
    ctx.fill();

    // Wing
    ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.beginPath();
    ctx.roundRect(-14, 2, 18, 10, 5);
    ctx.fill();

    ctx.restore();
}

function drawPipes() {
    pipes.forEach(pipe => {
        // Gradient for pipes
        const gradient = ctx.createLinearGradient(pipe.x, 0, pipe.x + PIPE_WIDTH, 0);
        gradient.addColorStop(0, '#2c3e50');
        gradient.addColorStop(0.5, '#34495e');
        gradient.addColorStop(1, '#2c3e50');

        ctx.fillStyle = gradient;

        // Top pipe
        ctx.beginPath();
        ctx.roundRect(pipe.x, 0, PIPE_WIDTH, pipe.top, [0, 0, 10, 10]);
        ctx.fill();

        // Bottom pipe
        const bottomHeight = canvas.height - (pipe.top + pipe.gap);
        ctx.beginPath();
        ctx.roundRect(pipe.x, pipe.top + pipe.gap, PIPE_WIDTH, bottomHeight, [10, 10, 0, 0]);
        ctx.fill();

        // Pipe caps
        ctx.fillStyle = '#1a252f';
        ctx.fillRect(pipe.x - 5, pipe.top - 20, PIPE_WIDTH + 10, 20);
        ctx.fillRect(pipe.x - 5, pipe.top + pipe.gap, PIPE_WIDTH + 10, 20);
    });
}

function update() {
    if (!gameActive) return;

    bird.velocity += GRAVITY;
    bird.y += bird.velocity;

    // Collision with ground/ceiling
    if (bird.y + bird.radius > canvas.height || bird.y - bird.radius < 0) {
        triggerHit();
    }

    // Update pipes
    if (frame % Math.floor(currentPipeSpawnRate) === 0) {
        const top = Math.random() * (canvas.height - currentPipeGap - 100) + 50;
        pipes.push({ x: canvas.width, top, gap: currentPipeGap, passed: false });
    }

    pipes.forEach((pipe, index) => {
        pipe.x -= currentPipeSpeed;

        // Collision check
        if (
            bird.x + bird.radius > pipe.x &&
            bird.x - bird.radius < pipe.x + PIPE_WIDTH &&
            (bird.y - bird.radius < pipe.top || bird.y + bird.radius > pipe.top + pipe.gap)
        ) {
            triggerHit();
        }

        // Score update
        if (!pipe.passed && bird.x > pipe.x + PIPE_WIDTH) {
            score++;
            pipe.passed = true;
            scoreEl.innerText = score;

            // Pulse animation
            scoreEl.classList.remove('pulse');
            void scoreEl.offsetWidth; // Force reflow
            scoreEl.classList.add('pulse');

            playScoreSound();
            createParticles(bird.x, bird.y, 'white', 12);
            updateDifficulty();
        }

        // Remove off-screen pipes
        if (pipe.x + PIPE_WIDTH < 0) {
            pipes.splice(index, 1);
        }
    });

    updateParticles();
    frame++;
}

function triggerHit() {
    if (!gameActive) return;
    shakeIntensity = 15;
    playHitSound();
    createParticles(bird.x, bird.y, 'rgb(255, 60, 56)', 20); // Accent color for hit
    endGame();
}

function draw() {
    ctx.save();
    applyShake();
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    drawPipes();
    drawBird();
    drawParticles();
    ctx.restore();

    if (gameActive) {
        requestAnimationFrame(() => {
            update();
            draw();
        });
    }
}

function startGame() {
    initAudio();
    bird = { x: 50, y: 300, velocity: 0, radius: 12, rotation: 0 };
    pipes = [];
    particles = [];
    score = 0;
    frame = 0;
    currentPipeSpeed = BASE_PIPE_SPEED;
    currentPipeSpawnRate = BASE_PIPE_SPAWN_RATE;
    currentPipeGap = BASE_PIPE_GAP;
    scoreEl.innerText = '0';
    gameActive = true;
    gameEnded = false;

    startScreen.classList.add('hidden');
    gameOverScreen.classList.add('hidden');
    hud.classList.remove('hidden');

    draw();
}

function endGame() {
    gameActive = false;
    gameEnded = true;

    if (score > bestScore) {
        bestScore = score;
        localStorage.setItem('flappyBestScore', bestScore);
    }

    finalScoreEl.innerText = score;
    bestScoreEl.innerText = bestScore;

    setTimeout(() => {
        gameOverScreen.classList.remove('hidden');
        hud.classList.add('hidden');
    }, 500); // Small delay to see the impact
}

function flap() {
    if (gameActive) {
        bird.velocity = JUMP;
        playJumpSound();
    } else if (!gameEnded) {
        startGame();
    }
}

// Controls
window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') flap();
});

canvas.addEventListener('mousedown', flap);
startBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    startGame();
});
restartBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    startGame();
});

// Initial draw to show bird in start screen
draw();

// Responsive handling
window.addEventListener('resize', () => {
    canvas.width = 400;
    canvas.height = 600;
    draw();
});

