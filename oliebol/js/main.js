(() => {
    'use strict';

    const canvas = document.getElementById('skyCanvas');
    const context = canvas.getContext('2d');
    const motionToggle = document.getElementById('motionToggle');
    const motionIcon = document.getElementById('motionIcon');
    const motionLabel = document.getElementById('motionLabel');
    const sugarButton = document.getElementById('sugarButton');
    const status = document.getElementById('status');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const TAU = Math.PI * 2;

    if (!context) {
        return;
    }

    const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

    function mulberry32(seed) {
        return () => {
            seed |= 0;
            seed = seed + 0x6D2B79F5 | 0;
            let value = Math.imul(seed ^ seed >>> 15, 1 | seed);
            value = value + Math.imul(value ^ value >>> 7, 61 | value) ^ value;
            return ((value ^ value >>> 14) >>> 0) / 4294967296;
        };
    }

    const textureRandom = mulberry32(73);
    const texture = Array.from({ length: 95 }, () => {
        const angle = textureRandom() * TAU;
        const radius = Math.sqrt(textureRandom()) * 64;
        return {
            x: Math.cos(angle) * radius,
            y: Math.sin(angle) * radius * 0.86,
            radius: 1 + textureRandom() * 3.2,
            alpha: 0.08 + textureRandom() * 0.2,
            light: textureRandom() > 0.58
        };
    });
    const sugar = Array.from({ length: 58 }, () => {
        const angle = textureRandom() * TAU;
        const radius = Math.sqrt(textureRandom()) * 59;
        return {
            x: Math.cos(angle) * radius,
            y: Math.sin(angle) * radius * 0.84,
            radius: 0.7 + textureRandom() * 1.6,
            alpha: 0.45 + textureRandom() * 0.5
        };
    });
    const clouds = [
        { x: 0.08, y: 0.2, scale: 1.1, speed: 5 },
        { x: 0.42, y: 0.12, scale: 0.72, speed: 8 },
        { x: 0.7, y: 0.34, scale: 1.35, speed: 4 },
        { x: 0.28, y: 0.72, scale: 0.9, speed: 6 },
        { x: 0.86, y: 0.76, scale: 1.2, speed: 3 }
    ];

    const state = {
        width: 0,
        height: 0,
        time: 0,
        lastTime: performance.now(),
        paused: reducedMotion.matches,
        boost: 0,
        emission: 0,
        pointer: { x: 0, y: 0, targetX: 0, targetY: 0 },
        oliebol: { x: 0, y: 0, scale: 1, rotation: 0, angle: 0 },
        trail: [],
        particles: [],
        stars: []
    };

    function createStars() {
        const random = mulberry32(419);
        const count = clamp(Math.round(state.width * state.height / 15000), 55, 150);
        return Array.from({ length: count }, () => ({
            x: random() * state.width,
            y: random() * state.height * 0.88,
            radius: 0.35 + random() * 1.35,
            phase: random() * TAU,
            speed: 0.45 + random() * 1.4
        }));
    }

    function getFlightPosition() {
        const mobile = state.width <= 800;
        const centerX = state.width * (mobile ? 0.5 : 0.65);
        const centerY = state.height * (mobile ? 0.61 : 0.52);
        const radiusX = Math.min(state.width * (mobile ? 0.3 : 0.2), 360);
        const radiusY = Math.min(state.height * (mobile ? 0.15 : 0.25), 220);
        const angle = state.time * 0.72;
        const baseScale = clamp(Math.min(state.width, state.height) / 700, 0.72, 1.18);

        return {
            x: centerX + Math.cos(angle) * radiusX + state.pointer.x,
            y: centerY + Math.sin(angle) * radiusY + Math.sin(angle * 2) * 12 + state.pointer.y,
            scale: baseScale * (1 + Math.sin(state.time * 2.2) * 0.035),
            rotation: Math.sin(angle * 1.4) * 0.14 + Math.cos(angle * 2) * 0.06 + Math.sin(state.time * 9) * state.boost * 0.18,
            angle
        };
    }

    function drawBackground() {
        const sky = context.createLinearGradient(0, 0, 0, state.height);
        sky.addColorStop(0, '#0c1029');
        sky.addColorStop(0.52, '#251a43');
        sky.addColorStop(1, '#74404f');
        context.fillStyle = sky;
        context.fillRect(0, 0, state.width, state.height);

        for (const star of state.stars) {
            const alpha = 0.3 + (Math.sin(state.time * star.speed + star.phase) + 1) * 0.25;
            context.globalAlpha = alpha;
            context.fillStyle = '#fff4d6';
            context.beginPath();
            context.arc(star.x, star.y, star.radius, 0, TAU);
            context.fill();
        }
        context.globalAlpha = 1;

        const mobile = state.width <= 800;
        const moon = {
            x: state.width * (mobile ? 0.84 : 0.83),
            y: state.height * (mobile ? 0.42 : 0.2),
            radius: clamp(state.width * 0.035, 24, 48)
        };
        const moonGlow = context.createRadialGradient(moon.x, moon.y, moon.radius * 0.2, moon.x, moon.y, moon.radius * 3.6);
        moonGlow.addColorStop(0, 'rgba(255, 231, 173, 0.2)');
        moonGlow.addColorStop(1, 'rgba(255, 231, 173, 0)');
        context.fillStyle = moonGlow;
        context.beginPath();
        context.arc(moon.x, moon.y, moon.radius * 3.6, 0, TAU);
        context.fill();
        context.fillStyle = '#ffe7ad';
        context.beginPath();
        context.arc(moon.x, moon.y, moon.radius, 0, TAU);
        context.fill();
        context.fillStyle = 'rgba(156, 111, 83, 0.12)';
        context.beginPath();
        context.arc(moon.x - moon.radius * 0.25, moon.y - moon.radius * 0.18, moon.radius * 0.18, 0, TAU);
        context.arc(moon.x + moon.radius * 0.28, moon.y + moon.radius * 0.25, moon.radius * 0.13, 0, TAU);
        context.fill();

        for (const cloud of clouds) {
            const span = state.width + 400;
            const x = (cloud.x * span + state.time * cloud.speed) % span - 200;
            const y = cloud.y * state.height;
            context.save();
            context.translate(x, y);
            context.scale(cloud.scale, cloud.scale);
            context.fillStyle = 'rgba(255, 239, 224, 0.045)';
            context.beginPath();
            context.ellipse(0, 0, 90, 20, 0, 0, TAU);
            context.ellipse(-42, -12, 42, 25, 0, 0, TAU);
            context.ellipse(18, -18, 55, 32, 0, 0, TAU);
            context.ellipse(62, -7, 38, 22, 0, 0, TAU);
            context.fill();
            context.restore();
        }

        const horizon = context.createLinearGradient(0, state.height * 0.72, 0, state.height);
        horizon.addColorStop(0, 'rgba(255, 174, 127, 0)');
        horizon.addColorStop(1, 'rgba(255, 174, 127, 0.09)');
        context.fillStyle = horizon;
        context.fillRect(0, state.height * 0.72, state.width, state.height * 0.28);
    }

    function drawTrail() {
        for (let index = 1; index < state.trail.length; index += 1) {
            const progress = index / state.trail.length;
            context.strokeStyle = `rgba(255, 226, 166, ${progress * 0.2})`;
            context.lineWidth = 1 + progress * 3;
            context.lineCap = 'round';
            context.beginPath();
            context.moveTo(state.trail[index - 1].x, state.trail[index - 1].y);
            context.lineTo(state.trail[index].x, state.trail[index].y);
            context.stroke();
        }
    }

    function oliebolPath() {
        context.beginPath();
        context.moveTo(-58, -20);
        context.bezierCurveTo(-62, -48, -35, -68, -5, -64);
        context.bezierCurveTo(25, -72, 58, -52, 62, -22);
        context.bezierCurveTo(78, 5, 58, 42, 32, 54);
        context.bezierCurveTo(8, 72, -28, 62, -48, 42);
        context.bezierCurveTo(-70, 25, -72, 2, -58, -20);
        context.closePath();
    }

    function drawOliebol() {
        const oliebol = state.oliebol;
        context.save();
        context.translate(oliebol.x, oliebol.y);
        context.rotate(oliebol.rotation);
        context.scale(oliebol.scale, oliebol.scale);

        const glow = context.createRadialGradient(0, 0, 25, 0, 0, 112);
        glow.addColorStop(0, 'rgba(255, 190, 90, 0.2)');
        glow.addColorStop(1, 'rgba(255, 190, 90, 0)');
        context.fillStyle = glow;
        context.beginPath();
        context.arc(0, 0, 112, 0, TAU);
        context.fill();

        oliebolPath();
        const crust = context.createRadialGradient(-22, -28, 4, 0, 0, 88);
        crust.addColorStop(0, '#ffe29a');
        crust.addColorStop(0.42, '#d88a2d');
        crust.addColorStop(0.78, '#9b4a16');
        crust.addColorStop(1, '#5e270e');
        context.fillStyle = crust;
        context.shadowColor = 'rgba(255, 174, 66, 0.35)';
        context.shadowBlur = 28;
        context.fill();
        context.shadowBlur = 0;
        context.strokeStyle = 'rgba(86, 36, 8, 0.72)';
        context.lineWidth = 2;
        context.stroke();

        context.save();
        oliebolPath();
        context.clip();
        for (const spot of texture) {
            context.globalAlpha = spot.alpha;
            context.fillStyle = spot.light ? '#ffe8ad' : '#572209';
            context.beginPath();
            context.ellipse(spot.x, spot.y, spot.radius * 1.4, spot.radius, spot.x * 0.02, 0, TAU);
            context.fill();
        }
        for (const crystal of sugar) {
            context.globalAlpha = crystal.alpha;
            context.fillStyle = '#fff9e9';
            context.beginPath();
            context.arc(crystal.x, crystal.y, crystal.radius, 0, TAU);
            context.fill();
        }
        context.globalAlpha = 0.24;
        context.strokeStyle = '#642809';
        context.lineWidth = 2;
        context.lineCap = 'round';
        context.beginPath();
        context.moveTo(-45, 18);
        context.quadraticCurveTo(-28, 8, -20, 20);
        context.moveTo(24, -42);
        context.quadraticCurveTo(34, -28, 28, -17);
        context.moveTo(30, 34);
        context.quadraticCurveTo(42, 24, 48, 28);
        context.stroke();
        context.restore();

        context.globalAlpha = 1;
        context.strokeStyle = 'rgba(255, 244, 198, 0.52)';
        context.lineWidth = 5;
        context.lineCap = 'round';
        context.beginPath();
        context.moveTo(-43, -35);
        context.quadraticCurveTo(-28, -52, -8, -52);
        context.stroke();

        context.fillStyle = 'rgba(255, 139, 92, 0.32)';
        context.beginPath();
        context.ellipse(-29, 10, 9, 5, 0, 0, TAU);
        context.ellipse(29, 10, 9, 5, 0, 0, TAU);
        context.fill();
        context.fillStyle = '#4a210f';
        context.beginPath();
        context.arc(-17, -8, 3.8, 0, TAU);
        context.arc(17, -8, 3.8, 0, TAU);
        context.fill();
        context.fillStyle = '#fff9e9';
        context.beginPath();
        context.arc(-18, -9, 1.1, 0, TAU);
        context.arc(16, -9, 1.1, 0, TAU);
        context.fill();
        context.strokeStyle = '#4a210f';
        context.lineWidth = 3;
        context.lineCap = 'round';
        context.beginPath();
        context.arc(0, 5, 18, 0.15 * Math.PI, 0.85 * Math.PI);
        context.stroke();

        context.restore();
    }

    function spawnParticle(x, y, burst) {
        const angle = Math.random() * TAU;
        const speed = burst ? 45 + Math.random() * 155 : 8 + Math.random() * 24;
        const life = burst ? 0.9 + Math.random() * 1.2 : 0.55 + Math.random() * 0.75;
        state.particles.push({
            x: x + (Math.random() - 0.5) * 34,
            y: y + (Math.random() - 0.5) * 28,
            vx: Math.cos(angle) * speed - Math.cos(state.oliebol.angle) * 18,
            vy: Math.sin(angle) * speed + (burst ? -28 : -5),
            life,
            maxLife: life,
            size: burst ? 1.4 + Math.random() * 3.4 : 1 + Math.random() * 2.3,
            rotation: Math.random() * TAU,
            spin: (Math.random() - 0.5) * 5,
            color: Math.random() > 0.24 ? '#fff4d6' : '#e5a84b',
            round: Math.random() > 0.45
        });
        if (state.particles.length > 240) {
            state.particles.splice(0, state.particles.length - 240);
        }
    }

    function createSugarBurst(amount = 56) {
        for (let index = 0; index < amount; index += 1) {
            spawnParticle(state.oliebol.x, state.oliebol.y, true);
        }
        state.boost = 1;
    }

    function updateParticles(dt) {
        for (let index = state.particles.length - 1; index >= 0; index -= 1) {
            const particle = state.particles[index];
            particle.life -= dt;
            if (particle.life <= 0) {
                state.particles.splice(index, 1);
                continue;
            }
            particle.vy += 10 * dt;
            particle.x += particle.vx * dt;
            particle.y += particle.vy * dt;
            particle.rotation += particle.spin * dt;
        }
    }

    function drawParticles() {
        for (const particle of state.particles) {
            context.save();
            context.translate(particle.x, particle.y);
            context.rotate(particle.rotation);
            context.globalAlpha = clamp(particle.life / particle.maxLife, 0, 1);
            context.fillStyle = particle.color;
            if (particle.round) {
                context.beginPath();
                context.arc(0, 0, particle.size, 0, TAU);
                context.fill();
            } else {
                context.fillRect(-particle.size, -particle.size * 0.45, particle.size * 2, particle.size * 0.9);
            }
            context.restore();
        }
    }

    function update(dt) {
        state.time += dt * (1 + state.boost * 1.5);
        state.boost = Math.max(0, state.boost - dt * 0.75);
        const easing = Math.min(1, dt * 3.5);
        state.pointer.x += (state.pointer.targetX - state.pointer.x) * easing;
        state.pointer.y += (state.pointer.targetY - state.pointer.y) * easing;
        state.oliebol = getFlightPosition();
        state.trail.push({ x: state.oliebol.x, y: state.oliebol.y });
        if (state.trail.length > 32) {
            state.trail.shift();
        }

        state.emission += dt * 24;
        while (state.emission >= 1) {
            state.emission -= 1;
            spawnParticle(
                state.oliebol.x - Math.cos(state.oliebol.angle) * 38 * state.oliebol.scale,
                state.oliebol.y + 24 * state.oliebol.scale,
                false
            );
        }
        updateParticles(dt);
    }

    function draw() {
        context.clearRect(0, 0, state.width, state.height);
        drawBackground();
        drawTrail();
        drawParticles();
        drawOliebol();
    }

    function frame(now) {
        const dt = Math.min((now - state.lastTime) / 1000, 0.04);
        state.lastTime = now;
        if (!state.paused && !document.hidden) {
            update(dt);
        }
        draw();
        requestAnimationFrame(frame);
    }

    function updateMotionButton() {
        motionLabel.textContent = state.paused ? 'Hervat' : 'Pauzeer';
        motionIcon.textContent = state.paused ? '▶' : 'Ⅱ';
        motionToggle.setAttribute('aria-label', state.paused ? 'Hervat animatie' : 'Pauzeer animatie');
        motionToggle.setAttribute('aria-pressed', String(state.paused));
    }

    function resize() {
        state.width = window.innerWidth;
        state.height = window.innerHeight;
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.round(state.width * ratio);
        canvas.height = Math.round(state.height * ratio);
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        context.imageSmoothingEnabled = true;
        state.stars = createStars();
        state.oliebol = getFlightPosition();
        state.trail = [];
        draw();
    }

    canvas.addEventListener('pointermove', event => {
        const bounds = canvas.getBoundingClientRect();
        const x = event.clientX - bounds.left;
        const y = event.clientY - bounds.top;
        state.pointer.targetX = clamp((x - state.oliebol.x) * 0.16, -90, 90);
        state.pointer.targetY = clamp((y - state.oliebol.y) * 0.16, -70, 70);
    });

    canvas.addEventListener('pointerleave', () => {
        state.pointer.targetX = 0;
        state.pointer.targetY = 0;
    });

    canvas.addEventListener('pointerdown', event => {
        if (event.button !== 0) {
            return;
        }
        createSugarBurst(38);
    });

    motionToggle.addEventListener('click', () => {
        state.paused = !state.paused;
        state.lastTime = performance.now();
        status.textContent = state.paused ? 'Animatie gepauzeerd.' : 'Animatie hervat.';
        updateMotionButton();
    });

    sugarButton.addEventListener('click', () => {
        createSugarBurst(80);
        status.textContent = 'Extra poedersuiker voor de vliegende oliebol.';
    });

    document.addEventListener('visibilitychange', () => {
        state.lastTime = performance.now();
    });

    window.addEventListener('resize', resize);

    const handleReducedMotion = event => {
        if (event.matches) {
            state.paused = true;
            updateMotionButton();
        }
    };

    if (reducedMotion.addEventListener) {
        reducedMotion.addEventListener('change', handleReducedMotion);
    } else {
        reducedMotion.addListener(handleReducedMotion);
    }

    resize();
    updateMotionButton();
    state.lastTime = performance.now();
    requestAnimationFrame(frame);
})();
