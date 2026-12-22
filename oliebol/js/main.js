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
        paused: false,
        boost: 0,
        emission: 0,
        emissionIndex: 0,
        pointer: { x: 0, y: 0, active: false },
        oliebollen: [],
        particles: [],
        words: [],
        stars: [],
        fireworks: [],
        fireworkParticles: [],
        nextFirework: 1.5
    };

    const FIREWORK_COLORS = ['#ff6b6b', '#ffd93d', '#6bcb77', '#4d96ff', '#ff6bd6', '#ffa94d', '#fff4d6'];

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

    function createOliebollen() {
        const mobile = state.width <= 800;
        const baseScale = clamp(Math.min(state.width, state.height) / 700, 0.72, 1.18);
        const centerX = state.width * (mobile ? 0.5 : 0.64);
        const centerY = state.height * (mobile ? 0.6 : 0.54);
        const spread = Math.min(state.width, state.height) * 0.22;
        const definitions = [
            { size: 1, x: centerX - spread, y: centerY, vx: 105, vy: 58, rotationSpeed: 0.35, text: 'Oliebollen', banner: { top: '#ffe9b8', bottom: '#ffc86b', tail: '#df9a3f', text: '#3c2114' } },
            { size: 0.9, x: centerX + spread, y: centerY - spread * 0.65, vx: -118, vy: 72, rotationSpeed: -0.28, text: '31 december - 14:00', banner: { top: '#d6ecff', bottom: '#9fc8ff', tail: '#6f9fd8', text: '#12263c' } },
            { size: 0.85, x: centerX + spread * 0.55, y: centerY + spread * 0.85, vx: -82, vy: -96, rotationSpeed: 0.31, text: 'Gluhwein', banner: { top: '#ffb59e', bottom: '#ff7d5c', tail: '#d95f43', text: '#3c140c' } }
        ];

        return definitions.map((definition, index) => {
            const scale = baseScale * definition.size;
            return {
                x: definition.x,
                y: definition.y,
                vx: definition.vx * baseScale,
                vy: definition.vy * baseScale,
                scale,
                radius: 80 * scale,
                rotation: index * 0.35,
                rotationSpeed: definition.rotationSpeed,
                text: definition.text,
                banner: definition.banner,
                wordTimer: 1 + index * 1.4,
                wavePhase: index * 1.9,
                waveSpeed: 1.15 + index * 0.16,
                waveAmplitude: (24 + index * 3) * scale,
                trail: []
            };
        });
    }

    function bounceOffWalls(oliebol) {
        const padding = 8;
        const minX = Math.min(oliebol.radius + padding, state.width / 2);
        const maxX = Math.max(state.width - oliebol.radius - padding, state.width / 2);
        const minY = Math.min(oliebol.radius + padding, state.height / 2);
        const maxY = Math.max(state.height - oliebol.radius - padding, state.height / 2);

        if (oliebol.x <= minX) {
            oliebol.x = minX;
            if (oliebol.vx < 0) {
                oliebol.vx = Math.abs(oliebol.vx);
                oliebol.rotationSpeed *= -1;
            }
        } else if (oliebol.x >= maxX) {
            oliebol.x = maxX;
            if (oliebol.vx > 0) {
                oliebol.vx = -Math.abs(oliebol.vx);
                oliebol.rotationSpeed *= -1;
            }
        }

        if (oliebol.y <= minY) {
            oliebol.y = minY;
            if (oliebol.vy < 0) {
                oliebol.vy = Math.abs(oliebol.vy);
                oliebol.rotationSpeed *= -1;
            }
        } else if (oliebol.y >= maxY) {
            oliebol.y = maxY;
            if (oliebol.vy > 0) {
                oliebol.vy = -Math.abs(oliebol.vy);
                oliebol.rotationSpeed *= -1;
            }
        }
    }

    function resolveCollision(first, second) {
        const dx = second.x - first.x;
        const dy = second.y - first.y;
        const minimumDistance = first.radius + second.radius;
        const distanceSquared = dx * dx + dy * dy;
        if (distanceSquared >= minimumDistance * minimumDistance) {
            return false;
        }

        const distance = Math.sqrt(distanceSquared) || 0.001;
        const nx = distanceSquared ? dx / distance : 1;
        const ny = distanceSquared ? dy / distance : 0;
        const overlap = minimumDistance - distance;
        first.x -= nx * overlap / 2;
        first.y -= ny * overlap / 2;
        second.x += nx * overlap / 2;
        second.y += ny * overlap / 2;

        const relativeVx = second.vx - first.vx;
        const relativeVy = second.vy - first.vy;
        const normalSpeed = relativeVx * nx + relativeVy * ny;
        if (normalSpeed < 0) {
            const impulse = -normalSpeed;
            first.vx -= impulse * nx;
            first.vy -= impulse * ny;
            second.vx += impulse * nx;
            second.vy += impulse * ny;
            first.rotationSpeed *= -1;
            second.rotationSpeed *= -1;
        }
        return true;
    }

    function separateOliebollen() {
        for (let pass = 0; pass < 3; pass += 1) {
            for (let firstIndex = 0; firstIndex < state.oliebollen.length; firstIndex += 1) {
                for (let secondIndex = firstIndex + 1; secondIndex < state.oliebollen.length; secondIndex += 1) {
                    resolveCollision(state.oliebollen[firstIndex], state.oliebollen[secondIndex]);
                }
            }
            for (const oliebol of state.oliebollen) {
                bounceOffWalls(oliebol);
            }
        }
    }

    function steerPrimaryOliebol(dt) {
        const primary = state.oliebollen[0];
        if (!primary || !state.pointer.active) {
            return;
        }
        const dx = state.pointer.x - primary.x;
        const dy = state.pointer.y - primary.y;
        const distance = Math.hypot(dx, dy);
        if (distance < 12) {
            return;
        }
        const acceleration = 240 * dt;
        primary.vx += dx / distance * acceleration;
        primary.vy += dy / distance * acceleration;
        const speed = Math.hypot(primary.vx, primary.vy);
        const maximumSpeed = 260 * primary.scale;
        if (speed > maximumSpeed) {
            primary.vx *= maximumSpeed / speed;
            primary.vy *= maximumSpeed / speed;
        }
    }

    function updateOliebollen(dt) {
        steerPrimaryOliebol(dt);
        for (const oliebol of state.oliebollen) {
            oliebol.wavePhase += oliebol.waveSpeed * dt;
            const speed = Math.hypot(oliebol.vx, oliebol.vy) || 1;
            const normalX = -oliebol.vy / speed;
            const normalY = oliebol.vx / speed;
            const waveForce = Math.sin(oliebol.wavePhase) * oliebol.waveAmplitude;
            oliebol.vx += normalX * waveForce * dt;
            oliebol.vy += normalY * waveForce * dt;
            const acceleratedSpeed = Math.hypot(oliebol.vx, oliebol.vy) || 1;
            oliebol.vx *= speed / acceleratedSpeed;
            oliebol.vy *= speed / acceleratedSpeed;
            oliebol.x += oliebol.vx * dt;
            oliebol.y += oliebol.vy * dt;
            oliebol.rotation += oliebol.rotationSpeed * dt;
            bounceOffWalls(oliebol);
        }

        separateOliebollen();

        for (const oliebol of state.oliebollen) {
            oliebol.trail.push({ x: oliebol.x, y: oliebol.y });
            if (oliebol.trail.length > 32) {
                oliebol.trail.shift();
            }
        }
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
        for (const oliebol of state.oliebollen) {
            for (let index = 1; index < oliebol.trail.length; index += 1) {
                const progress = index / oliebol.trail.length;
                context.strokeStyle = `rgba(255, 226, 166, ${progress * 0.2})`;
                context.lineWidth = oliebol.scale * (1 + progress * 3);
                context.lineCap = 'round';
                context.beginPath();
                context.moveTo(oliebol.trail[index - 1].x, oliebol.trail[index - 1].y);
                context.lineTo(oliebol.trail[index].x, oliebol.trail[index].y);
                context.stroke();
            }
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

    function drawOliebol(oliebol) {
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

    function spawnParticle(x, y, burst, oliebol) {
        const angle = Math.random() * TAU;
        const speed = burst ? 45 + Math.random() * 155 : 8 + Math.random() * 24;
        const life = burst ? 0.9 + Math.random() * 1.2 : 0.55 + Math.random() * 0.75;
        state.particles.push({
            x: x + (Math.random() - 0.5) * 34 * oliebol.scale,
            y: y + (Math.random() - 0.5) * 28 * oliebol.scale,
            vx: Math.cos(angle) * speed - oliebol.vx * 0.18,
            vy: Math.sin(angle) * speed - oliebol.vy * 0.18 + (burst ? -28 : -5),
            life,
            maxLife: life,
            size: (burst ? 1.4 + Math.random() * 3.4 : 1 + Math.random() * 2.3) * oliebol.scale,
            rotation: Math.random() * TAU,
            spin: (Math.random() - 0.5) * 5,
            color: Math.random() > 0.24 ? '#fff4d6' : '#e5a84b',
            round: Math.random() > 0.45
        });
        if (state.particles.length > 320) {
            state.particles.splice(0, state.particles.length - 320);
        }
    }

    function roundedRectPath(x, y, width, height, radius) {
        context.beginPath();
        context.moveTo(x + radius, y);
        context.lineTo(x + width - radius, y);
        context.quadraticCurveTo(x + width, y, x + width, y + radius);
        context.lineTo(x + width, y + height - radius);
        context.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
        context.lineTo(x + radius, y + height);
        context.quadraticCurveTo(x, y + height, x, y + height - radius);
        context.lineTo(x, y + radius);
        context.quadraticCurveTo(x, y, x + radius, y);
        context.closePath();
    }

    function positionBanner(word) {
        const wave = Math.sin(state.time * word.waveSpeed + word.wavePhase);
        const crossWave = Math.cos(state.time * word.waveSpeed * 0.73 + word.wavePhase);
        const baseX = word.exiting ? word.exitX : word.source.x + word.offsetX;
        const baseY = word.exiting ? word.exitY : word.source.y + word.offsetY;
        word.x = baseX + wave * word.waveAmplitude;
        word.y = baseY + crossWave * word.waveAmplitude * 0.45;
        word.rotation = word.baseRotation + wave * 0.035;
    }

    function exitBanner(word) {
        const directionX = Math.abs(word.source.vx) > 20 ? -Math.sign(word.source.vx) : (word.x < state.width / 2 ? -1 : 1);
        const directionY = Math.abs(word.source.vy) > 20 ? -Math.sign(word.source.vy) : (word.y < state.height / 2 ? -1 : 1);
        word.exiting = true;
        word.exitX = word.source.x + word.offsetX;
        word.exitY = word.source.y + word.offsetY;
        word.exitVX = directionX * (420 + Math.random() * 80);
        word.exitVY = directionY * (280 + Math.random() * 60);
        return { x: directionX, y: directionY };
    }

    function spitBanner(oliebol) {
        const duplicates = state.words.filter(word => word.text === oliebol.text);
        if (duplicates.length >= 2) {
            return false;
        }

        const firstDuplicate = duplicates[0];
        let direction = Math.abs(oliebol.vx) > 20 ? Math.sign(oliebol.vx) : (Math.random() < 0.5 ? -1 : 1);
        let verticalDirection = -1;
        if (firstDuplicate) {
            const exitDirection = firstDuplicate.exiting
                ? { x: Math.sign(firstDuplicate.exitVX), y: Math.sign(firstDuplicate.exitVY) }
                : exitBanner(firstDuplicate);
            direction = -exitDirection.x;
            verticalDirection = -exitDirection.y;
        }

        let fontSize = 27 * oliebol.scale;
        const fontFor = size => `800 ${size}px ui-rounded, "SF Pro Rounded", "Segoe UI", sans-serif`;
        context.font = fontFor(fontSize);
        let textWidth = context.measureText(oliebol.text).width;
        const maxTotalWidth = state.width * 0.8;
        const totalWidth = textWidth + fontSize * 3.6;
        if (totalWidth > maxTotalWidth) {
            fontSize *= maxTotalWidth / totalWidth;
            context.font = fontFor(fontSize);
            textWidth = context.measureText(oliebol.text).width;
        }
        const bannerWidth = textWidth + fontSize * 1.8;
        const bannerHeight = fontSize * 1.8;
        const offsetX = direction * (oliebol.radius * 0.85 + bannerWidth * 0.12);
        const offsetY = verticalDirection * (oliebol.radius * 0.9 + bannerHeight * 0.2);
        const baseRotation = direction * 0.04 + (Math.random() - 0.5) * 0.06;
        const word = {
            text: oliebol.text,
            banner: oliebol.banner,
            source: oliebol,
            x: oliebol.x + offsetX,
            y: oliebol.y + offsetY,
            offsetX,
            offsetY,
            driftX: direction * (24 + Math.random() * 18),
            driftY: verticalDirection * (8 + Math.random() * 10),
            exiting: false,
            exitX: 0,
            exitY: 0,
            exitVX: 0,
            exitVY: 0,
            wavePhase: Math.random() * TAU,
            waveSpeed: 1.1 + Math.random() * 0.5,
            waveAmplitude: 5 + Math.random() * 3,
            baseRotation,
            rotation: baseRotation,
            fontSize,
            bannerWidth,
            bannerHeight,
            tailWidth: fontSize * 0.9
        };
        positionBanner(word);
        state.words.push(word);
        if (state.words.length > 14) {
            state.words.splice(0, state.words.length - 14);
        }
        return true;
    }

    function updateWords(dt) {
        for (const oliebol of state.oliebollen) {
            oliebol.wordTimer -= dt;
            if (oliebol.wordTimer <= 0) {
                const spawned = spitBanner(oliebol);
                oliebol.wordTimer = spawned ? 2.6 + Math.random() * 2.2 : 0.5;
            }
        }
        for (let index = state.words.length - 1; index >= 0; index -= 1) {
            const word = state.words[index];
            if (word.exiting) {
                word.exitX += word.exitVX * dt;
                word.exitY += word.exitVY * dt;
            } else {
                word.offsetX += word.driftX * dt;
                word.offsetY += word.driftY * dt;
            }
            positionBanner(word);
            const marginX = word.bannerWidth / 2 + word.tailWidth + 24;
            const marginY = word.bannerHeight + 24;
            if (word.x < -marginX || word.x > state.width + marginX || word.y < -marginY || word.y > state.height + marginY) {
                state.words.splice(index, 1);
            }
        }
    }

    function drawWords() {
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        for (const word of state.words) {
            const halfW = word.bannerWidth / 2;
            const halfH = word.bannerHeight / 2;
            const tailHalfH = halfH * 0.72;
            const notch = word.bannerHeight * 0.26;
            context.save();
            context.translate(word.x, word.y);
            context.rotate(word.rotation);

            context.fillStyle = word.banner.tail;
            context.beginPath();
            context.moveTo(-halfW + 6, -tailHalfH);
            context.lineTo(-halfW - word.tailWidth, -tailHalfH);
            context.lineTo(-halfW - word.tailWidth + notch, 0);
            context.lineTo(-halfW - word.tailWidth, tailHalfH);
            context.lineTo(-halfW + 6, tailHalfH);
            context.closePath();
            context.fill();
            context.beginPath();
            context.moveTo(halfW - 6, -tailHalfH);
            context.lineTo(halfW + word.tailWidth, -tailHalfH);
            context.lineTo(halfW + word.tailWidth - notch, 0);
            context.lineTo(halfW + word.tailWidth, tailHalfH);
            context.lineTo(halfW - 6, tailHalfH);
            context.closePath();
            context.fill();

            const bodyGradient = context.createLinearGradient(0, -halfH, 0, halfH);
            bodyGradient.addColorStop(0, word.banner.top);
            bodyGradient.addColorStop(1, word.banner.bottom);
            context.fillStyle = bodyGradient;
            context.shadowColor = 'rgba(5, 7, 22, 0.4)';
            context.shadowBlur = 14;
            context.shadowOffsetY = 4;
            roundedRectPath(-halfW, -halfH, word.bannerWidth, word.bannerHeight, halfH * 0.4);
            context.fill();
            context.shadowBlur = 0;
            context.shadowOffsetY = 0;
            context.lineWidth = 2;
            context.strokeStyle = 'rgba(60, 33, 20, 0.35)';
            context.stroke();

            context.font = `800 ${word.fontSize}px ui-rounded, "SF Pro Rounded", "Segoe UI", sans-serif`;
            context.fillStyle = word.banner.text;
            context.fillText(word.text, 0, word.fontSize * 0.06);
            context.restore();
        }
    }

    function launchFirework() {
        const startX = state.width * (0.15 + Math.random() * 0.7);
        const targetY = state.height * (0.12 + Math.random() * 0.3);
        const color = FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)];
        state.fireworks.push({
            x: startX,
            y: state.height + 10,
            targetY,
            vx: (Math.random() - 0.5) * 60,
            vy: -(state.height - targetY) * (0.9 + Math.random() * 0.4),
            color,
            exploded: false,
            trail: []
        });
    }

    function explodeFirework(firework) {
        const count = 36 + Math.floor(Math.random() * 24);
        for (let index = 0; index < count; index += 1) {
            const angle = (index / count) * TAU + Math.random() * 0.3;
            const speed = 60 + Math.random() * 160;
            const life = 1.2 + Math.random() * 1.4;
            state.fireworkParticles.push({
                x: firework.x,
                y: firework.y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                life,
                maxLife: life,
                size: 1.5 + Math.random() * 2.5,
                color: Math.random() > 0.3 ? firework.color : '#fff4d6',
                drag: 0.96 + Math.random() * 0.03
            });
        }
        if (state.fireworkParticles.length > 500) {
            state.fireworkParticles.splice(0, state.fireworkParticles.length - 500);
        }
    }

    function updateFireworks(dt) {
        state.nextFirework -= dt;
        if (state.nextFirework <= 0) {
            launchFirework();
            if (Math.random() > 0.6) {
                launchFirework();
            }
            state.nextFirework = 1.2 + Math.random() * 2.8;
        }

        for (let index = state.fireworks.length - 1; index >= 0; index -= 1) {
            const firework = state.fireworks[index];
            firework.trail.push({ x: firework.x, y: firework.y });
            if (firework.trail.length > 8) {
                firework.trail.shift();
            }
            firework.x += firework.vx * dt;
            firework.y += firework.vy * dt;
            firework.vy += 130 * dt;

            if (firework.y <= firework.targetY || firework.vy >= -20) {
                explodeFirework(firework);
                state.fireworks.splice(index, 1);
            }
        }

        for (let index = state.fireworkParticles.length - 1; index >= 0; index -= 1) {
            const particle = state.fireworkParticles[index];
            particle.life -= dt;
            if (particle.life <= 0) {
                state.fireworkParticles.splice(index, 1);
                continue;
            }
            particle.vx *= particle.drag;
            particle.vy *= particle.drag;
            particle.vy += 28 * dt;
            particle.x += particle.vx * dt;
            particle.y += particle.vy * dt;
        }
    }

    function drawFireworks() {
        for (const firework of state.fireworks) {
            for (let index = 1; index < firework.trail.length; index += 1) {
                const progress = index / firework.trail.length;
                context.strokeStyle = firework.color;
                context.globalAlpha = progress * 0.7;
                context.lineWidth = 2 * progress;
                context.lineCap = 'round';
                context.beginPath();
                context.moveTo(firework.trail[index - 1].x, firework.trail[index - 1].y);
                context.lineTo(firework.trail[index].x, firework.trail[index].y);
                context.stroke();
            }
            context.globalAlpha = 1;
            context.fillStyle = '#fff4d6';
            context.beginPath();
            context.arc(firework.x, firework.y, 2.5, 0, TAU);
            context.fill();
            context.fillStyle = firework.color;
            context.globalAlpha = 0.5;
            context.beginPath();
            context.arc(firework.x, firework.y, 5, 0, TAU);
            context.fill();
            context.globalAlpha = 1;
        }

        for (const particle of state.fireworkParticles) {
            const alpha = clamp(particle.life / particle.maxLife, 0, 1);
            context.globalAlpha = alpha;
            context.fillStyle = particle.color;
            context.beginPath();
            context.arc(particle.x, particle.y, particle.size * alpha, 0, TAU);
            context.fill();

            context.globalAlpha = alpha * 0.25;
            context.beginPath();
            context.arc(particle.x, particle.y, particle.size * 2.5 * alpha, 0, TAU);
            context.fill();
        }
        context.globalAlpha = 1;
    }

    function drawVillageSilhouette() {
        const baseY = state.height * 0.93;
        const silhouetteColor = '#0a0d20';
        const windowColor = 'rgba(255, 200, 100, 0.85)';
        const scale = clamp(state.width / 1400, 0.5, 1.4);
        const groundY = baseY + 10 * scale;

        const houses = [
            { x: 0.03, w: 0.06, h: 28, roof: 18 },
            { x: 0.1, w: 0.05, h: 22, roof: 14 },
            { x: 0.16, w: 0.07, h: 34, roof: 20 },
            { x: 0.24, w: 0.04, h: 20, roof: 12 },
            { x: 0.3, w: 0.08, h: 40, roof: 24, church: true },
            { x: 0.4, w: 0.05, h: 24, roof: 15 },
            { x: 0.46, w: 0.06, h: 30, roof: 18 },
            { x: 0.53, w: 0.04, h: 18, roof: 11 },
            { x: 0.58, w: 0.07, h: 36, roof: 22 },
            { x: 0.66, w: 0.05, h: 26, roof: 16 },
            { x: 0.72, w: 0.06, h: 32, roof: 19 },
            { x: 0.79, w: 0.04, h: 20, roof: 12 },
            { x: 0.84, w: 0.07, h: 38, roof: 23, church: true },
            { x: 0.92, w: 0.05, h: 24, roof: 15 }
        ];

        context.fillStyle = silhouetteColor;
        context.fillRect(0, groundY, state.width, state.height - groundY);

        for (const house of houses) {
            const hx = house.x * state.width;
            const hw = house.w * state.width;
            const hh = house.h * scale;
            const hr = house.roof * scale;
            const topY = baseY - hh;

            context.beginPath();
            context.moveTo(hx, groundY);
            context.lineTo(hx, topY);
            context.lineTo(hx + hw / 2, topY - hr);
            context.lineTo(hx + hw, topY);
            context.lineTo(hx + hw, groundY);
            context.closePath();
            context.fill();

            if (house.church) {
                const towerX = hx + hw / 2;
                const towerW = Math.max(hw * 0.22, 8 * scale);
                const towerH = hh + hr + 55 * scale;
                const spireH = 30 * scale;

                context.beginPath();
                context.moveTo(towerX - towerW / 2, groundY);
                context.lineTo(towerX - towerW / 2, baseY - towerH);
                context.lineTo(towerX, baseY - towerH - spireH);
                context.lineTo(towerX + towerW / 2, baseY - towerH);
                context.lineTo(towerX + towerW / 2, groundY);
                context.closePath();
                context.fill();

                context.save();
                context.fillStyle = windowColor;
                context.globalAlpha = 0.9;
                context.beginPath();
                context.arc(towerX, baseY - towerH + 18 * scale, 4 * scale, 0, TAU);
                context.fill();
                context.globalAlpha = 0.5;
                context.fillRect(towerX - 3 * scale, baseY - towerH + 30 * scale, 6 * scale, 10 * scale);
                context.restore();
            }
        }

        const random = mulberry32(977);
        context.fillStyle = windowColor;
        for (const house of houses) {
            if (house.church) continue;
            const hx = house.x * state.width;
            const hw = house.w * state.width;
            const hh = house.h * scale;
            const topY = baseY - hh;
            const windowCount = 1 + Math.floor(random() * 3);
            for (let wIndex = 0; wIndex < windowCount; wIndex += 1) {
                if (random() > 0.45) {
                    const wx = hx + hw * (0.2 + random() * 0.6);
                    const wy = topY + hh * (0.25 + random() * 0.5);
                    context.globalAlpha = 0.5 + random() * 0.5;
                    context.fillRect(wx - 2 * scale, wy - 3 * scale, 4 * scale, 6 * scale);
                }
            }
        }
        context.globalAlpha = 1;

        const groundGlow = context.createLinearGradient(0, baseY - 20, 0, state.height);
        groundGlow.addColorStop(0, 'rgba(255, 150, 80, 0)');
        groundGlow.addColorStop(1, 'rgba(255, 150, 80, 0.06)');
        context.fillStyle = groundGlow;
        context.fillRect(0, baseY - 20, state.width, state.height - baseY + 20);
    }

    function createSugarBurst(amount = 56) {
        for (const oliebol of state.oliebollen) {
            for (let index = 0; index < amount / state.oliebollen.length; index += 1) {
                spawnParticle(oliebol.x, oliebol.y, true, oliebol);
            }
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
        const simulationDt = dt * (1 + state.boost * 1.5);
        state.time += simulationDt;
        state.boost = Math.max(0, state.boost - dt * 0.75);
        updateOliebollen(simulationDt);
        updateFireworks(dt);
        updateWords(dt);

        state.emission += simulationDt * 8 * state.oliebollen.length;
        while (state.emission >= 1) {
            state.emission -= 1;
            const oliebol = state.oliebollen[state.emissionIndex % state.oliebollen.length];
            state.emissionIndex += 1;
            spawnParticle(
                oliebol.x - oliebol.vx * 0.12,
                oliebol.y - oliebol.vy * 0.12 + 24 * oliebol.scale,
                false,
                oliebol
            );
        }
        updateParticles(dt);
    }

    function draw() {
        context.clearRect(0, 0, state.width, state.height);
        drawBackground();
        drawFireworks();
        drawVillageSilhouette();
        drawTrail();
        drawParticles();
        for (const oliebol of state.oliebollen) {
            drawOliebol(oliebol);
        }
        drawWords();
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
        state.oliebollen = createOliebollen();
        state.particles = [];
        state.words = [];
        state.fireworks = [];
        state.fireworkParticles = [];
        state.nextFirework = 1.5;
        separateOliebollen();
        draw();
    }

    canvas.addEventListener('pointermove', event => {
        const bounds = canvas.getBoundingClientRect();
        state.pointer.x = event.clientX - bounds.left;
        state.pointer.y = event.clientY - bounds.top;
        state.pointer.active = true;
    });

    canvas.addEventListener('pointerleave', () => {
        state.pointer.active = false;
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
        status.textContent = 'Extra poedersuiker voor de vliegende oliebollen.';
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
