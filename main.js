import * as THREE from 'three';

// --- CONFIGURATION ---
const LANE_WIDTH = 4;
const INITIAL_SPEED = 20;
const SPEED_INCREMENT_STEP = 5; // Increase by 5 every 10 seconds
const MAX_SPEED = 80;
const SPAWN_INTERVAL = 1500; // ms
let speedTimer = 0;

// --- GAME STATE ---
let gameState = 'START'; // START, PLAYING, GAMEOVER
let score = 0;
let distance = 0;
let speed = INITIAL_SPEED;
let currentLane = 1; // 0: Left, 1: Middle, 2: Right
let targetX = 0; // X position of the current lane
let isJumping = false;
let isSliding = false;
let clock = new THREE.Clock();

// --- THREE.js SETUP ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0a0a0c);
scene.fog = new THREE.FogExp2(0x0a0a0c, 0.02);

// Load Skybox
const textureLoader = new THREE.TextureLoader();
textureLoader.load('/skybox.png', (texture) => {
    texture.mapping = THREE.EquirectangularReflectionMapping;
    scene.background = texture;
    scene.environment = texture;
});

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(window.devicePixelRatio);
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ReinhardToneMapping;
renderer.toneMappingExposure = 1.2;
document.getElementById('game-container').appendChild(renderer.domElement);

// --- LIGHTING ---
const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
scene.add(ambientLight);

const directionalLight = new THREE.DirectionalLight(0xffffff, 2);
directionalLight.position.set(5, 10, 5);
directionalLight.castShadow = true;
scene.add(directionalLight);

// Neon accents
const pointLight1 = new THREE.PointLight(0x00f2ff, 10, 50);
pointLight1.position.set(-10, 10, -10);
scene.add(pointLight1);

const pointLight2 = new THREE.PointLight(0xff00ea, 10, 50);
pointLight2.position.set(10, 10, -10);
scene.add(pointLight2);

// --- ASSETS ---
function createDino() {
    const group = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: 0x00ff00, metalness: 0.5, roughness: 0.5 });
    const neonMat = new THREE.MeshStandardMaterial({ color: 0x00ff00, emissive: 0x00ff00, emissiveIntensity: 1 });

    // Body
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1, 1.2), mat);
    body.position.y = 0.8;
    group.add(body);

    // Head
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 1), mat);
    head.position.set(0, 1.5, 0.4);
    group.add(head);

    // Mouth/Snout
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.4, 0.5), mat);
    snout.position.set(0, 1.4, 0.9);
    group.add(snout);

    // Eyes (Neon)
    const eyeGeo = new THREE.BoxGeometry(0.2, 0.2, 0.1);
    const eyeL = new THREE.Mesh(eyeGeo, neonMat);
    eyeL.position.set(0.3, 1.6, 0.8);
    group.add(eyeL);
    const eyeR = new THREE.Mesh(eyeGeo, neonMat);
    eyeR.position.set(-0.3, 1.6, 0.8);
    group.add(eyeR);

    // Tail
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 1), mat);
    tail.position.set(0, 0.7, -0.8);
    tail.rotation.x = -0.3;
    group.add(tail);

    // Legs
    const legGeo = new THREE.BoxGeometry(0.3, 0.6, 0.3);
    const legL = new THREE.Mesh(legGeo, mat);
    legL.position.set(0.3, 0.3, 0);
    group.add(legL);
    const legR = new THREE.Mesh(legGeo, mat);
    legR.position.set(-0.3, 0.3, 0);
    group.add(legR);

    group.castShadow = true;
    group.traverse(child => { if (child.isMesh) child.castShadow = true; });
    return group;
}

const player = createDino();
scene.add(player);
player.position.y = 0; // Starts at ground level

// Rails / Track
const trackGroup = new THREE.Group();
scene.add(trackGroup);

function createTrackSegment(z) {
    const segment = new THREE.Group();

    // Floor - Darker and more textured
    const floorGeo = new THREE.PlaneGeometry(15, 100);
    const floorMat = new THREE.MeshStandardMaterial({
        color: 0x050505,
        metalness: 0.8,
        roughness: 0.2
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    segment.add(floor);

    // Decorative floor lines (grid feel) - Fix: Use a static floor with repeating texture instead of helper
    // For now, let's just make the floor solid and add neon side-stripes to avoid the "frame pop"
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0x00f2ff, emissive: 0x00f2ff, emissiveIntensity: 0.5 });
    const stripeL = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 100), stripeMat);
    stripeL.rotation.x = -Math.PI / 2;
    stripeL.position.set(-7.4, 0.02, 0);
    segment.add(stripeL);
    const stripeR = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 100), stripeMat);
    stripeR.rotation.x = -Math.PI / 2;
    stripeR.position.set(7.4, 0.02, 0);
    segment.add(stripeR);

    // Rails
    for (let i = -1; i <= 1; i++) {
        const railX = i * LANE_WIDTH;

        // Concrete base for rails
        const baseGeo = new THREE.BoxGeometry(1.5, 0.2, 100);
        const baseMat = new THREE.MeshStandardMaterial({ color: 0x111111 });
        const base = new THREE.Mesh(baseGeo, baseMat);
        base.position.set(railX, 0.1, 0);
        segment.add(base);

        // Neon Glow Rails
        const railGeo = new THREE.BoxGeometry(0.1, 0.15, 100);
        const railMat = new THREE.MeshStandardMaterial({
            color: 0x00f2ff,
            emissive: 0x00f2ff,
            emissiveIntensity: 1
        });

        const railL = new THREE.Mesh(railGeo, railMat);
        railL.position.set(railX - 0.4, 0.25, 0);
        segment.add(railL);

        const railR = new THREE.Mesh(railGeo, railMat);
        railR.position.set(railX + 0.4, 0.25, 0);
        segment.add(railR);
    }

    segment.position.z = z;
    trackGroup.add(segment);
    return segment;
}

let trackSegments = [
    createTrackSegment(0),
    createTrackSegment(-100)
];

// --- OBSTACLES ---
const obstacles = [];
const obstacleGeometry = new THREE.BoxGeometry(2, 3, 4);
const obstacleMaterial = new THREE.MeshPhongMaterial({ color: 0xff00ea, emissive: 0xff00ea, emissiveIntensity: 0.3 });

function spawnObstacle() {
    if (gameState !== 'PLAYING') return;

    const lane = Math.floor(Math.random() * 3);
    const rand = Math.random();
    let type = 'TRAIN';
    if (rand < 0.3) type = 'TRAIN';
    else if (rand < 0.6) type = 'BARRIER';
    else type = 'HIGH_BARRIER';

    let meshGroup = new THREE.Group();
    let mesh;

    if (type === 'TRAIN') {
        mesh = new THREE.Mesh(
            new THREE.BoxGeometry(3.5, 4.5, 15),
            new THREE.MeshStandardMaterial({ color: 0x2222ff, metalness: 0.9, roughness: 0.1, emissive: 0x000033 })
        );
        mesh.position.y = 2.25;
        const windowGeo = new THREE.BoxGeometry(3.6, 0.5, 12);
        const windowMat = new THREE.MeshStandardMaterial({ color: 0x00ffff, emissive: 0x00ffff, emissiveIntensity: 2 });
        const windows = new THREE.Mesh(windowGeo, windowMat);
        windows.position.y = 2.5;
        meshGroup.add(windows);
        const trainLight = new THREE.PointLight(0x00ffff, 10, 15);
        trainLight.position.set(0, 3, 0);
        meshGroup.add(trainLight);

    } else if (type === 'BARRIER') {
        mesh = new THREE.Mesh(
            new THREE.BoxGeometry(3, 1.5, 0.6),
            new THREE.MeshStandardMaterial({ color: 0xffff00, emissive: 0x333300 })
        );
        mesh.position.y = 0.75;
        const barrierLight = new THREE.PointLight(0xffff00, 10, 8);
        barrierLight.position.set(0, 2, 0);
        meshGroup.add(barrierLight);

    } else if (type === 'HIGH_BARRIER') {
        // Barrier that can be SLID UNDER
        mesh = new THREE.Mesh(
            new THREE.BoxGeometry(4, 0.8, 0.6),
            new THREE.MeshStandardMaterial({ color: 0xff00ff, emissive: 0xff00ff, emissiveIntensity: 0.5 })
        );
        mesh.position.y = 3.5; // High up

        // Support pillars
        const pillarGeo = new THREE.BoxGeometry(0.2, 4, 0.6);
        const pillarL = new THREE.Mesh(pillarGeo, new THREE.MeshStandardMaterial({ color: 0x444444 }));
        pillarL.position.set(-1.9, 2, 0);
        const pillarR = new THREE.Mesh(pillarGeo, new THREE.MeshStandardMaterial({ color: 0x444444 }));
        pillarR.position.set(1.9, 2, 0);
        meshGroup.add(pillarL, pillarR);

        const barrierLight = new THREE.PointLight(0xff00ff, 10, 8);
        barrierLight.position.set(0, 3.5, 0);
        meshGroup.add(barrierLight);
    }

    meshGroup.add(mesh);
    meshGroup.position.x = (lane - 1) * LANE_WIDTH;
    meshGroup.position.z = -200;
    meshGroup.castShadow = true;

    scene.add(meshGroup);
    obstacles.push({ mesh: meshGroup, lane, type });

    const nextSpawn = Math.max(400, SPAWN_INTERVAL - (speed * 10));
    setTimeout(spawnObstacle, nextSpawn);
}

// --- CONTROLS ---
window.addEventListener('keydown', (e) => {
    if (gameState !== 'PLAYING') return;

    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        if (currentLane > 0) currentLane--;
    }
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        if (currentLane < 2) currentLane++;
    }
    if ((e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === ' ') && !isJumping) {
        jump();
    }
    if ((e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') && !isSliding) {
        slide();
    }
});

function jump() {
    isJumping = true;
    let v = 15;
    const g = -40;

    const jumpInterval = setInterval(() => {
        if (gameState !== 'PLAYING') {
            clearInterval(jumpInterval);
            return;
        }
        const dt = 0.016;
        player.position.y += v * dt;
        v += g * dt;

        if (player.position.y <= 0) {
            player.position.y = 0;
            isJumping = false;
            clearInterval(jumpInterval);
        }
    }, 16);
}

function slide() {
    isSliding = true;
    player.scale.set(1.2, 0.5, 1.2); // Squash horizontally/vertically
    player.position.y = 0;

    setTimeout(() => {
        if (gameState !== 'PLAYING') return;
        player.scale.set(1, 1, 1);
        isSliding = false;
    }, 800);
}

// --- GAME LOOP ---
function update() {
    requestAnimationFrame(update);
    const delta = clock.getDelta();

    if (gameState === 'PLAYING') {
        // Update speed every 10 seconds
        speedTimer += delta;
        if (speedTimer >= 10) {
            speed = Math.min(MAX_SPEED, speed + SPEED_INCREMENT_STEP);
            speedTimer = 0;
            console.log("Speed increased to:", speed);
        }

        distance += speed * delta;
        score = Math.floor(distance);
        document.getElementById('score').innerText = score.toString().padStart(5, '0');

        // Player Lane Movement smoothing
        targetX = (currentLane - 1) * LANE_WIDTH;
        player.position.x += (targetX - player.position.x) * 0.2;

        // Move track
        trackSegments.forEach(segment => {
            segment.position.z += speed * delta;
            if (segment.position.z > 100) {
                segment.position.z -= 200;
            }
        });

        // Move obstacles and check collisions
        for (let i = obstacles.length - 1; i >= 0; i--) {
            const obs = obstacles[i];
            obs.mesh.position.z += speed * delta;

            // Collision check
            const dz = Math.abs(obs.mesh.position.z - player.position.z);
            const dx = Math.abs(obs.mesh.position.x - player.position.x);

            if (dz < 2.5 && dx < 1.5) {
                if (obs.type === 'TRAIN') {
                    gameOver();
                } else if (obs.type === 'BARRIER') {
                    if (player.position.y < 1.2) {
                        gameOver();
                    }
                } else if (obs.type === 'HIGH_BARRIER') {
                    if (!isSliding) {
                        gameOver();
                    }
                }
            }

            // Remove off-screen obstacles
            if (obs.mesh.position.z > 10) {
                scene.remove(obs.mesh);
                obstacles.splice(i, 1);
            }
        }

        // Camera follow
        camera.position.x = player.position.x * 0.5;
        camera.position.y = 5;
        camera.position.z = 10;
        camera.lookAt(player.position.x, 2, -10);
    }

    renderer.render(scene, camera);
}

function gameOver() {
    gameState = 'GAMEOVER';
    document.getElementById('game-over-screen').classList.remove('hidden');
    document.getElementById('final-score-val').innerText = score;
}

function resetGame() {
    gameState = 'PLAYING';
    score = 0;
    distance = 0;
    speed = INITIAL_SPEED;
    speedTimer = 0;
    currentLane = 1;
    player.position.set(0, 0, 0);
    player.scale.set(1, 1, 1);

    // Clear obstacles
    obstacles.forEach(obs => scene.remove(obs.mesh));
    obstacles.length = 0;

    document.getElementById('start-screen').classList.add('hidden');
    document.getElementById('game-over-screen').classList.add('hidden');
}

// --- INITIALIZATION ---
document.getElementById('start-button').addEventListener('click', () => {
    resetGame();
    spawnObstacle();
});

document.getElementById('restart-button').addEventListener('click', () => {
    resetGame();
    spawnObstacle();
});

// Resize handler
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

update();
