class Stage1Scene extends Phaser.Scene {
  constructor() {
    super({ key: 'Stage1Scene' });
  }

  preload() {
    // 128x32 strip — four 32x32 frames: idle, walk1, walk2, jump
    this.load.spritesheet('gunner', 'assets/sprites/gunner.png', {
      frameWidth: 32,
      frameHeight: 32
    });
  }

  create() {
    const STAGE_WIDTH  = 1152;
    const STAGE_HEIGHT = 216;
    const GROUND_H     = 16;
    const GROUND_Y     = STAGE_HEIGHT - GROUND_H;  // top edge of ground rect

    // --- World bounds ---
    this.physics.world.setBounds(0, 0, STAGE_WIDTH, STAGE_HEIGHT);

    // --- Background ---
    this.cameras.main.setBackgroundColor('#1A1A2E');

    // --- Ground platform (solid rectangle, full stage width) ---
    this.add.rectangle(0, GROUND_Y, STAGE_WIDTH, GROUND_H, 0xCC5500).setOrigin(0, 0);
    const groundBody = this.physics.add.staticImage(STAGE_WIDTH / 2, GROUND_Y + GROUND_H / 2, null);
    groundBody.setVisible(false);
    groundBody.setSize(STAGE_WIDTH, GROUND_H);
    groundBody.refreshBody();

    // --- Gunner ---
    this.gunner = this.physics.add.sprite(48, GROUND_Y - 16, 'gunner');
    this.gunner.setCollideWorldBounds(true);
    this.hp    = 3;
    this.lives = 3;
    this.invincible  = false;
    this.gameOverFlag = false;

    // --- Animations ---
    this.anims.create({
      key: 'gunner-idle',
      frames: this.anims.generateFrameNumbers('gunner', { frames: [0] }),
      frameRate: 4,
      repeat: -1
    });
    this.anims.create({
      key: 'gunner-walk',
      frames: this.anims.generateFrameNumbers('gunner', { frames: [1, 2] }),
      frameRate: 8,
      repeat: -1
    });
    this.anims.create({
      key: 'gunner-jump',
      frames: this.anims.generateFrameNumbers('gunner', { frames: [3] }),
      frameRate: 4,
      repeat: 0
    });

    // --- Rats ---
    const RAT_SPEED   = 60;
    const RAT_RANGE   = 160;
    const RAT_W       = 16;
    const RAT_H       = 12;
    const RAT_SPAWN_Y = GROUND_Y - RAT_H / 2;
    const RAT_SPAWNS  = [288, 576, 864];

    this.rats = this.physics.add.group();

    RAT_SPAWNS.forEach(spawnX => {
      const gfx = this.add.graphics();
      gfx.fillStyle(0x8B4513);
      gfx.fillRect(0, 0, RAT_W, RAT_H);
      gfx.fillStyle(0xFF0000);
      gfx.fillRect(RAT_W - 4, 2, 2, 2);
      gfx.generateTexture('rat-placeholder', RAT_W, RAT_H);
      gfx.destroy();

      const rat = this.rats.create(spawnX, RAT_SPAWN_Y, 'rat-placeholder');
      rat.setImmovable(true);
      rat.body.allowGravity = false;
      rat.setVelocityX(RAT_SPEED);
      rat.patrolLeft  = spawnX - RAT_RANGE;
      rat.patrolRight = spawnX + RAT_RANGE;
    });

    // --- Sloppy Sam (boss) ---
    const SAM_W = 64;
    const SAM_H = 64;
    const samGfx = this.add.graphics();
    samGfx.fillStyle(0x4A4A8A);
    samGfx.fillRect(0, 0, SAM_W, SAM_H);
    samGfx.fillStyle(0xFFFFFF);
    samGfx.fillRect(12, 16, 10, 10);
    samGfx.fillRect(42, 16, 10, 10);
    samGfx.fillStyle(0x000000);
    samGfx.fillRect(15, 19, 4, 4);
    samGfx.fillRect(45, 19, 4, 4);
    samGfx.generateTexture('sam-placeholder', SAM_W, SAM_H);
    samGfx.destroy();

    this.sam = this.physics.add.sprite(STAGE_WIDTH - 80, GROUND_Y - SAM_H / 2, 'sam-placeholder');
    this.sam.setImmovable(true);
    this.sam.body.allowGravity = false;
    this.sam.setVelocityX(-30);
    this.samHp = 5;
    this.bossEncounterLogged = false;

    // --- Colliders / overlaps ---
    this.physics.add.collider(this.gunner, groundBody);
    this.physics.add.collider(this.rats, groundBody);
    this.physics.add.collider(this.sam, groundBody);
    this.physics.add.overlap(this.gunner, this.rats, this._handleRatContact, null, this);
    this.physics.add.overlap(this.gunner, this.sam,  this._handleSamContact, null, this);

    // --- Camera ---
    this.cameras.main.setBounds(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
    this.cameras.main.startFollow(this.gunner, true, 1, 1);
    this.cameras.main.setDeadzone(80, 0);

    // --- Input ---
    this.cursors = this.input.keyboard.createCursorKeys();
    this.jumpKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.Z);

    this.gunner.anims.play('gunner-idle');

    // --- HUD (all elements use setScrollFactor(0) to stay screen-fixed) ---
    this._buildHUD();
  }

  // ---------------------------------------------------------------------------
  // HUD
  // ---------------------------------------------------------------------------

  _buildHUD() {
    const PAD = 6;   // px from screen edges
    const W   = 384;
    const H   = 216;

    // -- Hearts (top-left) --
    // 3 heart circles, 8px radius, 6px gap between them
    const HEART_R    = 5;
    const HEART_GAP  = 4;
    const HEART_START_X = PAD + HEART_R;
    const HEART_Y       = PAD + HEART_R;

    this.heartSprites = [];
    for (let i = 0; i < 3; i++) {
      const heart = this.add.circle(
        HEART_START_X + i * (HEART_R * 2 + HEART_GAP),
        HEART_Y,
        HEART_R,
        0xE03030   // active — red
      );
      heart.setScrollFactor(0);
      heart.setDepth(10);
      this.heartSprites.push(heart);
    }

    // -- Lives counter (top-right) --
    this.livesText = this.add.text(W - PAD, PAD, `x${this.lives}`, {
      fontFamily: 'monospace',
      fontSize: '10px',
      color: '#FCF0D5'
    }).setOrigin(1, 0).setScrollFactor(0).setDepth(10);

    // Small skull icon to the left of the number (placeholder circle)
    this.add.circle(W - PAD - 22, PAD + 5, 4, 0xFFFFFF)
      .setScrollFactor(0).setDepth(10);

    // -- Weapon slot (bottom-left) --
    const SLOT_SIZE = 20;
    const SLOT_X    = PAD;
    const SLOT_Y    = H - PAD - SLOT_SIZE;

    // Outer border
    this.add.rectangle(SLOT_X + SLOT_SIZE / 2, SLOT_Y + SLOT_SIZE / 2, SLOT_SIZE, SLOT_SIZE, 0x444466)
      .setScrollFactor(0).setDepth(10);

    // Label
    this.add.text(SLOT_X + SLOT_SIZE / 2, SLOT_Y + SLOT_SIZE + 3, 'WEAPON', {
      fontFamily: 'monospace',
      fontSize: '5px',
      color: '#9D6B53'
    }).setOrigin(0.5, 0).setScrollFactor(0).setDepth(10);
  }

  _refreshHearts() {
    this.heartSprites.forEach((heart, i) => {
      heart.setFillStyle(i < this.hp ? 0xE03030 : 0x444444);
    });
  }

  _refreshLives() {
    this.livesText.setText(`x${this.lives}`);
  }

  // ---------------------------------------------------------------------------
  // Game over overlay
  // ---------------------------------------------------------------------------

  _showGameOver() {
    const W = 384;
    const H = 216;

    // Dim overlay
    this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.65)
      .setScrollFactor(0).setDepth(20);

    this.add.text(W / 2, H / 2 - 16, 'GAME OVER', {
      fontFamily: 'monospace',
      fontSize: '24px',
      color: '#E03030'
    }).setOrigin(0.5).setScrollFactor(0).setDepth(21);

    this.add.text(W / 2, H / 2 + 12, 'PRESS  ENTER  TO  RESTART', {
      fontFamily: 'monospace',
      fontSize: '8px',
      color: '#FCF0D5'
    }).setOrigin(0.5).setScrollFactor(0).setDepth(21);

    this.input.keyboard.once('keydown-ENTER', () => {
      this.scene.restart();
    });
  }

  // ---------------------------------------------------------------------------
  // Damage / death
  // ---------------------------------------------------------------------------

  _handleRatContact(gunner, rat) {
    const stomping = gunner.body.velocity.y > 0 &&
                     gunner.body.bottom <= rat.body.top + 8;
    if (stomping) {
      this._defeatRat(rat);
      gunner.setVelocityY(-200);
    } else if (!this.invincible) {
      this._takeDamage();
    }
  }

  _defeatRat(rat) {
    this.tweens.add({
      targets: rat,
      alpha: 0,
      scaleX: 1.5,
      scaleY: 0,
      duration: 150,
      onComplete: () => rat.destroy()
    });
  }

  _handleSamContact(_gunner, _sam) {
    if (!this.invincible) this._takeDamage();
  }

  _takeDamage() {
    this.hp -= 1;
    this._refreshHearts();

    if (this.hp <= 0) {
      this._loseLife();
      return;
    }

    // Brief invincibility window (600 ms) with flicker
    this.invincible = true;
    this.tweens.add({
      targets: this.gunner,
      alpha: 0,
      duration: 80,
      yoyo: true,
      repeat: 3,
      onComplete: () => {
        this.gunner.setAlpha(1);
        this.invincible = false;
      }
    });
  }

  _loseLife() {
    this.lives -= 1;
    this._refreshLives();

    if (this.lives <= 0) {
      this.gameOverFlag = true;
      this.physics.pause();
      this.gunner.setTint(0xff0000);
      this._showGameOver();
      return;
    }

    // Respawn — reset HP, move Gunner back to stage start
    this.hp = 3;
    this._refreshHearts();
    this.gunner.setTint(0xffffff);
    this.gunner.setAlpha(1);
    this.invincible = false;
    this.gunner.setPosition(48, this.physics.world.bounds.height - 16 - 16);
    this.gunner.setVelocity(0, 0);
    this.gunner.anims.play('gunner-idle');

    // Brief post-respawn invincibility
    this.invincible = true;
    this.tweens.add({
      targets: this.gunner,
      alpha: 0,
      duration: 100,
      yoyo: true,
      repeat: 4,
      onComplete: () => {
        this.gunner.setAlpha(1);
        this.invincible = false;
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Update loop
  // ---------------------------------------------------------------------------

  update() {
    if (this.gameOverFlag) return;

    const { gunner, cursors, jumpKey } = this;
    const onGround = gunner.body.blocked.down;

    const WALK_SPEED = 120;
    const JUMP_VEL   = -320;

    // --- Horizontal movement ---
    if (cursors.left.isDown) {
      gunner.setVelocityX(-WALK_SPEED);
      gunner.setFlipX(true);
    } else if (cursors.right.isDown) {
      gunner.setVelocityX(WALK_SPEED);
      gunner.setFlipX(false);
    } else {
      gunner.setVelocityX(0);
    }

    // --- Jump ---
    if (Phaser.Input.Keyboard.JustDown(jumpKey) && onGround) {
      gunner.setVelocityY(JUMP_VEL);
    }

    // --- Gunner animation ---
    if (!onGround) {
      if (gunner.anims.currentAnim?.key !== 'gunner-jump') gunner.anims.play('gunner-jump');
    } else if (gunner.body.velocity.x !== 0) {
      if (gunner.anims.currentAnim?.key !== 'gunner-walk') gunner.anims.play('gunner-walk');
    } else {
      if (gunner.anims.currentAnim?.key !== 'gunner-idle') gunner.anims.play('gunner-idle');
    }

    // --- Sam AI ---
    const distToSam = Math.abs(gunner.x - this.sam.x);

    if (distToSam <= 64) {
      this.sam.setVelocityX(0);
      if (!this.bossEncounterLogged) {
        console.log('boss encounter');
        this.bossEncounterLogged = true;
      }
    } else {
      if (distToSam > 128) this.bossEncounterLogged = false;
      this.sam.setVelocityX(-30);
      this.sam.setFlipX(this.sam.x < gunner.x);
    }

    // --- Rat patrol ---
    this.rats.getChildren().forEach(rat => {
      if (!rat.active) return;
      if (rat.x >= rat.patrolRight) {
        rat.setVelocityX(-Math.abs(rat.body.velocity.x));
        rat.setFlipX(true);
      } else if (rat.x <= rat.patrolLeft) {
        rat.setVelocityX(Math.abs(rat.body.velocity.x));
        rat.setFlipX(false);
      }
    });
  }
}
