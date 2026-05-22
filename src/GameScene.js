// ─── CONSTANTS ───────────────────────────────────────────────────────────────

const COLORS = ['blue', 'green', 'pink', 'purple', 'red', 'yellow'];
const SHAPES = ['circle', 'rhombus', 'square'];
const EXPRESSIONS = ['smile', 'frown', 'grimace'];

const MISSING_ASSETS = [['red', 'square']];

function isValidCombo(color, shape) {
    return !MISSING_ASSETS.some(([c, s]) => c === color && s === shape);
}

function randShape(color) {
    const valid = SHAPES.filter(s => isValidCombo(color, s));
    return valid[Math.floor(Math.random() * valid.length)];
}

const COLOR_LABELS = {
    blue: 'BLUE', green: 'GREEN', pink: 'PINK',
    purple: 'PURPLE', red: 'RED', yellow: 'YELLOW'
};
const EXPRESSION_LABELS = {
    smile: 'SMILING', frown: 'SAD', grimace: 'GRIMACING'
};
const SHAPE_LABELS = {
    circle: 'CIRCLE', rhombus: 'DIAMOND', square: 'SQUARE'
};

const BODY_SIZE = 80;
const FACE_SIZE = 52;
const BANNER_H = 54;
const PLAY_TOP = BANNER_H + 18;

// ─── DIFFICULTY ───────────────────────────────────────────────────────────────

function getDifficulty(round) {
    if (round <= 3) {
        return {
            faceCount: 5, speedMin: 40, speedMax: 70, timeLimit: 12,
            criteria: ['color', 'expression']
        };
    }
    if (round <= 6) {
        return {
            faceCount: 7, speedMin: 55, speedMax: 90, timeLimit: 10,
            criteria: ['color', 'expression', 'shape']
        };
    }
    if (round <= 9) {
        return {
            faceCount: 9, speedMin: 70, speedMax: 110, timeLimit: 9,
            criteria: ['color', 'expression', 'shape', 'color+expression']
        };
    }
    return {
        faceCount: Math.min(12, 9 + Math.floor((round - 9) / 3)),
        speedMin: 85, speedMax: 140,
        timeLimit: Math.max(6, 9 - Math.floor((round - 9) / 4)),
        criteria: ['color', 'expression', 'shape', 'color+expression', 'color+shape']
    };
}

// ─── GAME SCENE ───────────────────────────────────────────────────────────────

class GameScene extends Phaser.Scene {
    constructor() {
        super('GameScene');
    }

    // ── LIFECYCLE ──────────────────────────────────────────────────────────────

    preload() {
        for (const color of COLORS) {
            for (const shape of SHAPES) {
                if (!isValidCombo(color, shape)) continue;
                this.load.image(`${color}_${shape}`, `assets/${color}_body_${shape}.png`);
            }
        }
        this.load.image('smile', 'assets/face_smile_open_eye.png');
        this.load.image('frown', 'assets/face_frown_open_eye.png');
        this.load.image('grimace', 'assets/face_grimace_open_eye.png');
    }

    create() {
        this.score = 0;
        this.round = 0;
        this.lives = 3;
        this.combo = 0;
        this.bestCombo = 0;
        this.faceEntities = [];
        this.isProcessing = false;
        this.gameState = 'title';

        this.buildUI();
        this.hideUI();
        this.buildTitleScreen();

        this.input.on('pointerdown', () => {
            if (this.gameState === 'title') this.startGame();
            else if (this.gameState === 'gameOver') this.restartGame();
        });
    }

    update(_time, delta) {
        const dt = delta / 1000;

        if (this.gameState === 'title') {
            for (const tf of this.titleFaces) {
                tf.container.x += tf.vx * dt;
                tf.container.y += tf.vy * dt;
                if (tf.container.x < 60 || tf.container.x > 740) tf.vx *= -1;
                if (tf.container.y < 480 || tf.container.y > 570) tf.vy *= -1;
                tf.container.x = Phaser.Math.Clamp(tf.container.x, 60, 740);
                tf.container.y = Phaser.Math.Clamp(tf.container.y, 480, 570);
            }
            return;
        }

        if (this.gameState !== 'playing') return;

        if (!this.isProcessing) {
            this.roundTimer -= dt;
            if (this.roundTimer <= 0) {
                this.roundTimer = 0;
                this.onTimeUp();
            }
            this.updateTimerBar();
        }

        const half = BODY_SIZE / 2;
        for (const fe of this.faceEntities) {
            fe.container.x += fe.vx * dt;
            fe.container.y += fe.vy * dt;

            if (fe.container.x < half) { fe.container.x = half; fe.vx = Math.abs(fe.vx); }
            if (fe.container.x > 800 - half) { fe.container.x = 800 - half; fe.vx = -Math.abs(fe.vx); }
            if (fe.container.y < PLAY_TOP + half) { fe.container.y = PLAY_TOP + half; fe.vy = Math.abs(fe.vy); }
            if (fe.container.y > 600 - half) { fe.container.y = 600 - half; fe.vy = -Math.abs(fe.vy); }

            fe.container.rotation += fe.vx * 0.0002 * dt * 60;
        }
    }

    // ── UI SETUP ───────────────────────────────────────────────────────────────

    buildUI() {
        this.banner = this.add.rectangle(400, BANNER_H / 2, 800, BANNER_H, 0x4a148c).setDepth(90);

        this.scoreText = this.add.text(15, BANNER_H / 2, '', {
            fontSize: '18px', fontFamily: 'Arial', fontStyle: 'bold', color: '#ffffff'
        }).setOrigin(0, 0.5).setDepth(91);

        this.promptText = this.add.text(400, BANNER_H / 2, '', {
            fontSize: '22px', fontFamily: 'Arial Black, Arial', fontStyle: 'bold', color: '#ffffff'
        }).setOrigin(0.5).setDepth(91);

        this.livesText = this.add.text(785, BANNER_H / 2, '', {
            fontSize: '22px', fontFamily: 'Arial', color: '#ff5252'
        }).setOrigin(1, 0.5).setDepth(91);

        this.timerBarBg = this.add.rectangle(400, BANNER_H + 6, 780, 8, 0x3a0a6e).setDepth(90);
        this.timerBar = this.add.rectangle(10, BANNER_H + 2, 780, 8, 0x69f0ae)
            .setOrigin(0, 0).setDepth(91);

        this.comboText = this.add.text(400, 575, '', {
            fontSize: '30px', fontFamily: 'Arial Black, Arial', fontStyle: 'bold', color: '#ffab00'
        }).setOrigin(0.5).setDepth(91);

        this.flashOverlay = this.add.rectangle(400, 300, 800, 600, 0xffffff, 0).setDepth(200);
    }

    showUI() {
        [this.banner, this.scoreText, this.promptText, this.livesText,
            this.timerBarBg, this.timerBar, this.comboText].forEach(el => el.setVisible(true));
    }

    hideUI() {
        [this.banner, this.scoreText, this.promptText, this.livesText,
            this.timerBarBg, this.timerBar, this.comboText].forEach(el => el.setVisible(false));
    }

    updateTimerBar() {
        const ratio = Phaser.Math.Clamp(this.roundTimer / this.roundTimeLimit, 0, 1);
        this.timerBar.width = 780 * ratio;
        if (ratio > 0.5) this.timerBar.setFillStyle(0x69f0ae);
        else if (ratio > 0.25) this.timerBar.setFillStyle(0xffd740);
        else this.timerBar.setFillStyle(0xff1744);
    }

    // ── TITLE SCREEN ───────────────────────────────────────────────────────────

    buildTitleScreen() {
        this.titleGroup = this.add.group();

        const title = this.add.text(400, 170, 'FACECLICKER', {
            fontSize: '58px', fontFamily: 'Arial Black, Arial', fontStyle: 'bold',
            color: '#7b1fa2', stroke: '#ffffff', strokeThickness: 6
        }).setOrigin(0.5).setDepth(50);

        title.setScale(0);
        this.tweens.add({
            targets: title, scaleX: 1, scaleY: 1,
            duration: 700, ease: 'Elastic.easeOut', delay: 200
        });

        const subtitle = this.add.text(400, 250, 'Find the right face... before time runs out!', {
            fontSize: '20px', fontFamily: 'Arial', color: '#555555'
        }).setOrigin(0.5).setAlpha(0).setDepth(50);

        this.tweens.add({ targets: subtitle, alpha: 1, duration: 600, delay: 600 });

        const instructions = this.add.text(400, 320, [
            'Click the face that matches the prompt',
            'Beat the clock each round',
            'Build combos for bonus points',
            '3 lives - don\'t let time run out!'
        ].join('\n'), {
            fontSize: '17px', fontFamily: 'Arial', color: '#888888',
            align: 'center', lineSpacing: 6
        }).setOrigin(0.5).setAlpha(0).setDepth(50);

        this.tweens.add({ targets: instructions, alpha: 1, duration: 600, delay: 900 });

        const startPrompt = this.add.text(400, 440, 'Click anywhere to start', {
            fontSize: '24px', fontFamily: 'Arial', fontStyle: 'bold', color: '#aaaaaa'
        }).setOrigin(0.5).setDepth(50);

        this.tweens.add({
            targets: startPrompt, alpha: 0.3, duration: 800, yoyo: true, repeat: -1
        });

        this.titleGroup.add(title);
        this.titleGroup.add(subtitle);
        this.titleGroup.add(instructions);
        this.titleGroup.add(startPrompt);

        this.titleFaces = [];
        for (let i = 0; i < 5; i++) {
            const c = COLORS[i];
            const s = randShape(c);
            const e = EXPRESSIONS[this.ri(EXPRESSIONS.length)];
            const x = 100 + i * 160;
            const y = 530;
            const cont = this.makeFaceContainer(c, s, e, x, y);
            cont.setAlpha(0.4);
            this.titleFaces.push({
                container: cont,
                vx: (Math.random() - 0.5) * 60,
                vy: (Math.random() - 0.5) * 40
            });
        }
    }

    // ── GAME FLOW ──────────────────────────────────────────────────────────────

    startGame() {
        this.titleGroup.destroy(true);
        for (const tf of this.titleFaces) tf.container.destroy();
        this.titleFaces = [];

        this.score = 0;
        this.round = 0;
        this.lives = 3;
        this.combo = 0;
        this.bestCombo = 0;
        this.gameState = 'playing';

        this.showUI();
        this.nextRound();
    }

    restartGame() {
        if (this.gameOverGroup) this.gameOverGroup.destroy(true);

        this.score = 0;
        this.round = 0;
        this.lives = 3;
        this.combo = 0;
        this.bestCombo = 0;
        this.faceEntities.forEach(fe => fe.container.destroy());
        this.faceEntities = [];
        this.gameState = 'playing';

        this.showUI();
        this.nextRound();
    }

    nextRound() {
        this.round++;
        this.isProcessing = false;

        for (const fe of this.faceEntities) fe.container.destroy();
        this.faceEntities = [];

        const diff = getDifficulty(this.round);
        const criteriaType = diff.criteria[this.ri(diff.criteria.length)];
        const target = this.pickTarget(criteriaType);

        this.generateFaces(diff.faceCount, target, diff.speedMin, diff.speedMax);

        this.roundTimeLimit = diff.timeLimit;
        this.roundTimer = diff.timeLimit;

        this.promptText.setText(this.formatPrompt(target));
        this.scoreText.setText(`Score: ${this.score}`);
        this.livesText.setText('\u2665'.repeat(this.lives));
        this.comboText.setText('');
        this.updateTimerBar();
    }

    // ── TARGET & FACE GENERATION ───────────────────────────────────────────────

    pickTarget(type) {
        switch (type) {
            case 'color':
                return { type: 'color', value: COLORS[this.ri(COLORS.length)] };
            case 'expression':
                return { type: 'expression', value: EXPRESSIONS[this.ri(EXPRESSIONS.length)] };
            case 'shape':
                return { type: 'shape', value: SHAPES[this.ri(SHAPES.length)] };
            case 'color+expression':
                return {
                    type: 'color+expression',
                    color: COLORS[this.ri(COLORS.length)],
                    expression: EXPRESSIONS[this.ri(EXPRESSIONS.length)]
                };
            case 'color+shape':
                let c, s;
                do {
                    c = COLORS[this.ri(COLORS.length)];
                    s = SHAPES[this.ri(SHAPES.length)];
                } while (!isValidCombo(c, s));
                return { type: 'color+shape', color: c, shape: s };
        }
    }

    generateFaces(count, target, speedMin, speedMax) {
        const facesData = [];
        facesData.push(this.makeTargetData(target));

        for (let i = 1; i < count; i++) {
            facesData.push(this.makeDistractorData(target));
        }

        Phaser.Utils.Array.Shuffle(facesData);
        const positions = this.generatePositions(count);

        for (let i = 0; i < count; i++) {
            const d = facesData[i];
            const { x, y } = positions[i];
            const speed = speedMin + Math.random() * (speedMax - speedMin);
            const angle = Math.random() * Math.PI * 2;

            const container = this.makeFaceContainer(d.color, d.shape, d.expression, x, y);
            container.on('pointerdown', () => this.handleClick(d, container));

            this.faceEntities.push({
                container,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                isTarget: d.isTarget
            });
        }
    }

    makeTargetData(target) {
        switch (target.type) {
            case 'color':
                return { color: target.value, shape: randShape(target.value), expression: EXPRESSIONS[this.ri(EXPRESSIONS.length)], isTarget: true };
            case 'expression':
                return { color: COLORS[this.ri(COLORS.length)], shape: randShape(COLORS[this.ri(COLORS.length)]), expression: target.value, isTarget: true };
            case 'shape':
                return { color: this.randExcludeForShape(target.value), shape: target.value, expression: EXPRESSIONS[this.ri(EXPRESSIONS.length)], isTarget: true };
            case 'color+expression':
                return { color: target.color, shape: randShape(target.color), expression: target.expression, isTarget: true };
            case 'color+shape':
                return { color: target.color, shape: target.shape, expression: EXPRESSIONS[this.ri(EXPRESSIONS.length)], isTarget: true };
        }
    }

    makeDistractorData(target) {
        let color, shape, expression;

        if (target.type === 'color+expression' && Math.random() < 0.3) {
            if (Math.random() < 0.5) {
                color = target.color;
                expression = this.randExclude(EXPRESSIONS, target.expression);
                shape = randShape(target.color);
            } else {
                expression = target.expression;
                color = this.randExclude(COLORS, target.color);
                shape = randShape(color);
            }
        } else if (target.type === 'color+shape' && Math.random() < 0.3) {
            if (Math.random() < 0.5) {
                color = target.color;
                shape = this.randExclude(SHAPES, target.shape);
                if (!isValidCombo(color, shape)) shape = randShape(color);
                expression = EXPRESSIONS[this.ri(EXPRESSIONS.length)];
            } else {
                shape = target.shape;
                color = this.randExcludeForShape(target.shape);
                expression = EXPRESSIONS[this.ri(EXPRESSIONS.length)];
            }
        } else {
            do {
                color = COLORS[this.ri(COLORS.length)];
                shape = randShape(color);
                expression = EXPRESSIONS[this.ri(EXPRESSIONS.length)];
            } while (this.matchesTarget(color, shape, expression, target) || !isValidCombo(color, shape));
        }

        return { color, shape, expression, isTarget: false };
    }

    matchesTarget(color, shape, expression, target) {
        switch (target.type) {
            case 'color': return color === target.value;
            case 'expression': return expression === target.value;
            case 'shape': return shape === target.value;
            case 'color+expression': return color === target.color && expression === target.expression;
            case 'color+shape': return color === target.color && shape === target.shape;
        }
    }

    // ── CLICK HANDLING ─────────────────────────────────────────────────────────

    handleClick(data, container) {
        if (this.isProcessing || this.gameState !== 'playing') return;
        if (data.isTarget) this.onCorrect(container);
        else this.onWrong(container);
    }

    onCorrect(container) {
        this.isProcessing = true;
        this.combo++;
        if (this.combo > this.bestCombo) this.bestCombo = this.combo;

        const timeBonus = Math.floor((this.roundTimer / this.roundTimeLimit) * 50);
        const comboMult = 1 + (Math.min(this.combo, 10) - 1) * 0.2;
        const pts = Math.floor((100 + timeBonus) * comboMult);
        this.score += pts;

        this.flashScreen(0x69f0ae, 400);
        this.floatText(container.x, container.y - 40, `+${pts}`, '#69f0ae');

        if (this.combo >= 2) {
            this.comboText.setText(`COMBO x${this.combo}!`);
            this.comboText.setScale(1.6);
            this.tweens.add({
                targets: this.comboText, scaleX: 1, scaleY: 1,
                duration: 300, ease: 'Back.easeOut'
            });
        }

        this.burstEffect(container.x, container.y);

        this.tweens.add({
            targets: container,
            scaleX: 1.5, scaleY: 1.5, alpha: 0,
            duration: 400, ease: 'Power2'
        });

        this.scoreText.setText(`Score: ${this.score}`);
        this.time.delayedCall(900, () => this.nextRound());
    }

    onWrong(container) {
        this.combo = 0;
        this.comboText.setText('');
        this.score = Math.max(0, this.score - 25);

        this.flashScreen(0xff1744, 250);
        this.floatText(container.x, container.y - 40, '-25', '#ff1744');

        const ox = container.x;
        this.tweens.add({
            targets: container, x: ox - 8, duration: 40, yoyo: true, repeat: 4,
            onComplete: () => { container.x = ox; }
        });

        this.scoreText.setText(`Score: ${this.score}`);
    }

    onTimeUp() {
        this.isProcessing = true;
        this.lives--;
        this.combo = 0;
        this.comboText.setText('');
        this.livesText.setText('\u2665'.repeat(Math.max(0, this.lives)));

        this.flashScreen(0xff1744, 500);

        for (const fe of this.faceEntities) {
            if (fe.isTarget) {
                this.tweens.add({
                    targets: fe.container,
                    scaleX: 1.4, scaleY: 1.4,
                    duration: 300, yoyo: true, repeat: 1
                });
            }
        }

        this.floatText(400, 300, 'Time\'s up!', '#ff1744');

        if (this.lives <= 0) {
            this.time.delayedCall(1200, () => this.showGameOver());
        } else {
            this.time.delayedCall(1400, () => this.nextRound());
        }
    }

    // ── GAME OVER ──────────────────────────────────────────────────────────────

    showGameOver() {
        this.gameState = 'gameOver';
        this.hideUI();

        for (const fe of this.faceEntities) fe.container.destroy();
        this.faceEntities = [];

        this.gameOverGroup = this.add.group();

        const bg = this.add.rectangle(400, 300, 800, 600, 0x000000, 0.75).setDepth(300);

        const title = this.add.text(400, 150, 'GAME OVER', {
            fontSize: '52px', fontFamily: 'Arial Black, Arial', fontStyle: 'bold', color: '#ff1744'
        }).setOrigin(0.5).setDepth(301);

        const scoreTxt = this.add.text(400, 240, `Final Score: ${this.score}`, {
            fontSize: '32px', fontFamily: 'Arial', fontStyle: 'bold', color: '#ffffff'
        }).setOrigin(0.5).setDepth(301);

        const roundTxt = this.add.text(400, 295, `Rounds Survived: ${this.round}`, {
            fontSize: '22px', fontFamily: 'Arial', color: '#cccccc'
        }).setOrigin(0.5).setDepth(301);

        const comboTxt = this.add.text(400, 335, `Best Combo: x${this.bestCombo}`, {
            fontSize: '22px', fontFamily: 'Arial', color: '#ffab00'
        }).setOrigin(0.5).setDepth(301);

        const grade = this.add.text(400, 400, this.getGrade(), {
            fontSize: '40px', fontFamily: 'Arial Black, Arial', fontStyle: 'bold',
            color: this.getGradeColor()
        }).setOrigin(0.5).setDepth(301);

        const restart = this.add.text(400, 470, 'Click anywhere to play again', {
            fontSize: '22px', fontFamily: 'Arial', color: '#999999'
        }).setOrigin(0.5).setDepth(301);

        this.tweens.add({ targets: restart, alpha: 0.3, duration: 800, yoyo: true, repeat: -1 });

        this.gameOverGroup.add(bg);
        this.gameOverGroup.add(title);
        this.gameOverGroup.add(scoreTxt);
        this.gameOverGroup.add(roundTxt);
        this.gameOverGroup.add(comboTxt);
        this.gameOverGroup.add(grade);
        this.gameOverGroup.add(restart);
    }

    getGrade() {
        if (this.score >= 2000) return 'S - LEGENDARY!';
        if (this.score >= 1200) return 'A - AMAZING!';
        if (this.score >= 700) return 'B - GREAT!';
        if (this.score >= 350) return 'C - NOT BAD';
        if (this.score >= 100) return 'D - KEEP TRYING';
        return 'F - OUCH';
    }

    getGradeColor() {
        if (this.score >= 2000) return '#ffd740';
        if (this.score >= 1200) return '#69f0ae';
        if (this.score >= 700) return '#40c4ff';
        if (this.score >= 350) return '#ffffff';
        if (this.score >= 100) return '#ff8a80';
        return '#ff1744';
    }

    // ── FACE CREATION ──────────────────────────────────────────────────────────

    makeFaceContainer(color, shape, expression, x, y) {
        const container = this.add.container(x, y);
        const body = this.add.image(0, 0, `${color}_${shape}`).setDisplaySize(BODY_SIZE, BODY_SIZE);
        const face = this.add.image(0, 0, expression).setDisplaySize(FACE_SIZE, FACE_SIZE);
        container.add([body, face]);
        container.setSize(BODY_SIZE, BODY_SIZE);
        container.setInteractive();
        return container;
    }

    // ── PROMPT FORMATTING ──────────────────────────────────────────────────────

    formatPrompt(target) {
        switch (target.type) {
            case 'color':
                return `Find the ${COLOR_LABELS[target.value]} face!`;
            case 'expression':
                return `Find the ${EXPRESSION_LABELS[target.value]} face!`;
            case 'shape':
                return `Find the ${SHAPE_LABELS[target.value]}!`;
            case 'color+expression':
                return `Find the ${COLOR_LABELS[target.color]} ${EXPRESSION_LABELS[target.expression]} face!`;
            case 'color+shape':
                return `Find the ${COLOR_LABELS[target.color]} ${SHAPE_LABELS[target.shape]}!`;
        }
    }

    // ── EFFECTS ────────────────────────────────────────────────────────────────

    flashScreen(color, duration) {
        this.flashOverlay.setFillStyle(color);
        this.flashOverlay.setAlpha(0.35);
        this.tweens.add({ targets: this.flashOverlay, alpha: 0, duration });
    }

    floatText(x, y, text, color) {
        const t = this.add.text(x, y, text, {
            fontSize: '26px', fontFamily: 'Arial Black, Arial', fontStyle: 'bold', color
        }).setOrigin(0.5).setDepth(150);

        this.tweens.add({
            targets: t, y: y - 50, alpha: 0,
            duration: 800, ease: 'Power2',
            onComplete: () => t.destroy()
        });
    }

    burstEffect(x, y) {
        const colors = [0xffd740, 0x69f0ae, 0x40c4ff, 0xff4081, 0xb388ff];
        for (let i = 0; i < 10; i++) {
            const p = this.add.rectangle(x, y, 8, 8, colors[i % colors.length]).setDepth(150);
            const angle = (i / 10) * Math.PI * 2 + Math.random() * 0.3;
            const dist = 50 + Math.random() * 50;
            this.tweens.add({
                targets: p,
                x: x + Math.cos(angle) * dist,
                y: y + Math.sin(angle) * dist,
                alpha: 0, scaleX: 0.2, scaleY: 0.2,
                duration: 450 + Math.random() * 200,
                onComplete: () => p.destroy()
            });
        }
    }

    // ── UTILITIES ──────────────────────────────────────────────────────────────

    randExcludeForShape(shape) {
        const valid = COLORS.filter(c => isValidCombo(c, shape));
        return valid[this.ri(valid.length)];
    }

    ri(max) { return Math.floor(Math.random() * max); }

    randExclude(arr, val) {
        const filtered = arr.filter(v => v !== val);
        return filtered[this.ri(filtered.length)];
    }

    generatePositions(count) {
        const positions = [];
        const margin = BODY_SIZE / 2 + 10;
        for (let i = 0; i < count; i++) {
            let x, y, attempts = 0;
            do {
                x = margin + Math.random() * (800 - margin * 2);
                y = PLAY_TOP + margin + Math.random() * (600 - PLAY_TOP - margin * 2);
                attempts++;
            } while (attempts < 100 && positions.some(p =>
                Phaser.Math.Distance.Between(p.x, p.y, x, y) < BODY_SIZE * 1.3
            ));
            positions.push({ x, y });
        }
        return positions;
    }
}
