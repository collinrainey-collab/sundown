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

    // Arena boundary — defined here so rat patrol caps can reference it
    const ARENA_LEFT = STAGE_WIDTH - 384;  // 768

    // --- Rats ---
    const RAT_SPEED   = 60;
    const RAT_RANGE   = 160;
    const RAT_W       = 16;
    const RAT_H       = 12;
    const RAT_SPAWN_Y = GROUND_Y - RAT_H / 2;
    // Third spawn moved to 720 — 864 is inside the arena (768+)
    const RAT_SPAWNS  = [288, 576, 720];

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
      // Hard cap: no rat patrol may enter the arena zone
      rat.patrolRight = Math.min(spawnX + RAT_RANGE, ARENA_LEFT);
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

    // Sam sprite is spawned in _activateArena — not present until boss arena triggers
    this.sam               = null;
    this.samHp             = 3;
    this.samDir            = -1;
    this.samKnockback      = false;
    this.samDefeated       = false;
    this.stageCompleteFlag = false;
    this.bossEncounterLogged = false;
    this.gunnerJumpPeakY   = 999;

    // --- Boss arena ---
    // ARENA_LEFT (768) already defined above for rat patrol caps
    const DESK_W        = 48;
    const DESK_H        = 24;
    const DESK_X        = ARENA_LEFT + 112;   // 880 — left edge of desk
    const DESK_TOP_Y    = GROUND_Y - DESK_H;  // 176 — desk sits on ground

    this.arenaActive    = false;
    this.arenaLeft      = ARENA_LEFT;
    this.samPatrolLeft  = ARENA_LEFT + 80;    // 848 — buffer prevents knockback reaching wall
    this.samPatrolRight = STAGE_WIDTH - 32;   // 1120

    // Desk visual (Deep Brown)
    this.add.rectangle(DESK_X, DESK_TOP_Y, DESK_W, DESK_H, 0x5C3317).setOrigin(0, 0);

    // Desk physics
    this.deskBody = this.physics.add.staticImage(
      DESK_X + DESK_W / 2,
      DESK_TOP_Y + DESK_H / 2,
      null
    );
    this.deskBody.setVisible(false);
    this.deskBody.setSize(DESK_W, DESK_H);
    this.deskBody.refreshBody();

    // Arena left wall — created dynamically in _activateArena (bypasses enable/disable unreliability)
    this.arenaWall = null;

    // --- Badge ---
    this.badgeUnlocked = false;
    this.badgeInFlight = false;

    const badgeGfx = this.add.graphics();
    badgeGfx.fillStyle(0xFFD700);
    badgeGfx.fillRect(0, 0, 8, 8);
    badgeGfx.generateTexture('badge-placeholder', 8, 8);
    badgeGfx.destroy();

    this.badge = this.physics.add.sprite(-100, -100, 'badge-placeholder');
    this.badge.setVisible(false);
    this.badge.body.allowGravity = false;
    this.badge.body.enable = false;
    this.badge.setDepth(5);

    // --- Colliders / overlaps ---
    this.physics.add.collider(this.gunner, groundBody);
    this.physics.add.collider(this.rats, groundBody);
    this.physics.add.collider(this.gunner, this.deskBody);
    // Sam and arenaWall colliders registered in _activateArena (both created dynamically)
    this.physics.add.overlap(this.gunner, this.rats, this._handleRatContact,      null, this);
    this.physics.add.overlap(this.badge,  this.rats, this._handleBadgeRatContact, null, this);

    // --- Camera ---
    this.cameras.main.setBounds(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
    this.cameras.main.startFollow(this.gunner, true, 1, 1);
    this.cameras.main.setDeadzone(80, 0);

    // --- Input ---
    this.cursors  = this.input.keyboard.createCursorKeys();
    this.jumpKey  = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.Z);
    this.fireKey  = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.X);

    this.gunner.anims.play('gunner-idle');

    // --- HUD (all elements use setScrollFactor(0) to stay screen-fixed) ---
    this._buildHUD();
  }

  // ---------------------------------------------------------------------------
  // HUD
  // ---------------------------------------------------------------------------

  _activateArena() {
    this.arenaActive = true;
    this.cameras.main.stopFollow();
    this.cameras.main.pan(this.arenaLeft + 192, 108, 500, 'Power2');

    // Build the arena left wall with a real texture — null-texture static images don't
    // reliably pick up setSize(), causing the body to have near-zero actual dimensions.
    const STAGE_HEIGHT = 216;
    const WALL_W       = 16;
    if (!this.textures.exists('arena-wall')) {
      const wg = this.add.graphics();
      wg.fillStyle(0xffffff, 1);
      wg.fillRect(0, 0, WALL_W, STAGE_HEIGHT);
      wg.generateTexture('arena-wall', WALL_W, STAGE_HEIGHT);
      wg.destroy();
    }
    // Right edge flush at arenaLeft (768): center at arenaLeft - WALL_W/2
    this.arenaWall = this.physics.add.staticImage(
      this.arenaLeft - WALL_W / 2,
      STAGE_HEIGHT / 2,
      'arena-wall'
    );
    this.arenaWall.setAlpha(0);      // invisible; physics body is active regardless of alpha
    this.arenaWall.refreshBody();
    this.physics.add.collider(this.gunner, this.arenaWall);
    console.log('arena wall active');

    // Spawn Sam at the right side of the arena
    const GROUND_Y = this.physics.world.bounds.height - 16;
    const SAM_W = 64, SAM_H = 64;
    if (!this.sam) {
      // First encounter — create sprite and register Gunner overlap
      this.sam = this.physics.add.sprite(
        this.physics.world.bounds.width - 80,
        GROUND_Y - SAM_H / 2,
        'sam-placeholder'
      );
      this.sam.setImmovable(false);
      this.sam.body.allowGravity = false;
      this.physics.add.overlap(this.gunner, this.sam, this._handleSamContact, null, this);
    } else {
      // Subsequent attempt — restore visibility and position
      this.sam.setAlpha(1);
      this.sam.setVisible(true);
      this.sam.body.enable = true;
      this.sam.setPosition(this.physics.world.bounds.width - 80, GROUND_Y - SAM_H / 2);
    }
    this.sam.setVelocityX(-30);
    this.samHp        = 3;
    this.samDir       = -1;
    this.samKnockback = false;
    this.bossEncounterLogged = false;

    // Wall colliders registered fresh each time (wall object is brand new)
    this.physics.add.collider(this.sam, this.arenaWall);
    this.physics.add.collider(this.rats, this.arenaWall, (rat) => {
      rat.setVelocityX(Math.abs(rat.body.velocity.x));
      rat.setFlipX(false);
    }, null, this);
  }

  _buildHUD() {
    const PAD = 6;   // px from screen edges
    const W   = 384;
    const H   = 216;

    // -- Hearts (top-left) --
    // 3 heart circles, 8px radius, 6px gap between them
    const HEART_R    = 5;
    const HEART_GAP  = 4;
    const HEART_START_X  = PAD + HEART_R;
    const HEART_Y        = PAD + HEART_R;
    const HEARTS_END_X   = HEART_START_X + 2 * (HEART_R * 2 + HEART_GAP) + HEART_R;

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

    // -- Weapon slot (top-left, beside health hearts) --
    const SLOT_SIZE = 12;
    const SLOT_X    = HEARTS_END_X + PAD;  // 6px gap after last heart

    this.add.rectangle(SLOT_X + SLOT_SIZE / 2, HEART_Y, SLOT_SIZE, SLOT_SIZE, 0x444466)
      .setScrollFactor(0).setDepth(10);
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
    if (!rat.active) return;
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
    // Disable immediately so the overlap can't re-fire during the death tween
    rat.body.enable = false;
    rat.setActive(false);
    this.tweens.add({
      targets: rat,
      alpha: 0,
      scaleX: 1.5,
      scaleY: 0,
      duration: 150,
      onComplete: () => rat.destroy()
    });
  }

  _handleSamContact(gunner, sam) {
    if (this.samDefeated) return;
    // Stomp: falling + feet near Sam's head + jumped from desk height (peak Y < 88)
    // Desk-jump peak ≈ y=75; ground-jump peak ≈ y=99 — threshold 88 separates them
    const stomping = gunner.body.velocity.y > 0 &&
                     gunner.body.bottom <= sam.body.top + 8 &&
                     this.gunnerJumpPeakY < 88;
    if (stomping) {
      this._stompSam(gunner, sam);
    } else if (!this.invincible) {
      this._takeDamage();
    }
  }

  _stompSam(gunner, sam) {
    this.samHp -= 1;
    console.log(`Sam hit ${this.samHp} HP remaining`);

    gunner.setVelocityY(-200);

    if (this.samHp <= 0) {
      sam.setVisible(false);
      sam.body.enable = false;
      this.samDefeated = true;
      this._awardBadge();
      return;
    }

    // Knock Sam away from Gunner
    const knockDir = sam.x >= gunner.x ? 1 : -1;
    this.samDir = knockDir;
    this.samKnockback = true;
    sam.setVelocityX(160 * knockDir);

    // Flash
    this.tweens.add({
      targets: sam,
      alpha: 0,
      duration: 60,
      yoyo: true,
      repeat: 2,
      onComplete: () => {
        sam.setAlpha(1);
        this.samKnockback = false;
      }
    });
  }

  _awardBadge() {
    // Screen-space coords: camera is locked, so scrollFactor(0) uses 384x216 screen
    const text = this.add.text(192, 108, 'STAR BADGE RECOVERED', {
      fontFamily: 'monospace',
      fontSize: '12px',
      color: '#FFD700'
    }).setOrigin(0.5).setScrollFactor(0).setDepth(25);

    this.time.delayedCall(2000, () => {
      text.destroy();
      this.badgeUnlocked = true;
      // Remove arena wall — Gunner can now exit left
      if (this.arenaWall) {
        this.arenaWall.destroy();
        this.arenaWall = null;
      }
      this._spawnExitDoor();
    });
  }

  _spawnExitDoor() {
    const W      = this.physics.world.bounds.width;   // 1152
    const GNDH   = 16;
    const DOOR_W = 32;
    const DOOR_H = 48;
    const DOOR_X = W - DOOR_W - 4;                   // 1116
    const DOOR_Y = this.physics.world.bounds.height - GNDH - DOOR_H;  // 152

    this.add.rectangle(DOOR_X, DOOR_Y, DOOR_W, DOOR_H, 0x00AA44).setOrigin(0, 0);
    this.add.text(DOOR_X + DOOR_W / 2, DOOR_Y - 4, 'EXIT', {
      fontFamily: 'monospace',
      fontSize:   '6px',
      color:      '#FCF0D5'
    }).setOrigin(0.5, 1);

    const exitBody = this.physics.add.staticImage(
      DOOR_X + DOOR_W / 2,
      DOOR_Y  + DOOR_H / 2,
      null
    );
    exitBody.setVisible(false);
    exitBody.setSize(DOOR_W, DOOR_H);
    exitBody.refreshBody();

    this.physics.add.overlap(this.gunner, exitBody, this._handleExitContact, null, this);
  }

  _handleExitContact() {
    if (this.stageCompleteFlag) return;
    this.stageCompleteFlag = true;

    this.add.text(192, 108, 'STAGE COMPLETE', {
      fontFamily: 'monospace',
      fontSize:   '16px',
      color:      '#FCF0D5'
    }).setOrigin(0.5).setScrollFactor(0).setDepth(25);

    this.time.delayedCall(2000, () => {
      this.scene.start('Stage2Scene');
    });
  }

  _throwBadge() {
    if (this.badgeInFlight) return;

    const BADGE_SPEED  = 220;
    const BADGE_RANGE  = 90;   // ~30% shorter than original 128
    const facing       = this.gunner.flipX ? -1 : 1;

    this.badge.setPosition(this.gunner.x, this.gunner.y);
    this.badge.setVisible(true);
    this.badge.body.enable = true;
    this.badge.returning   = false;
    this.badge.startX      = this.gunner.x;
    this.badge.facing      = facing;
    this.badge.range       = BADGE_RANGE;
    this.badge.setVelocity(BADGE_SPEED * facing, 0);
    this.badgeInFlight = true;
  }

  _handleBadgeRatContact(_badge, rat) {
    this._defeatRat(rat);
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

    // Reset arena state — wall destroyed, Sam hidden until arena re-triggers
    if (this.arenaActive) {
      this.arenaActive = false;
      if (this.arenaWall) {
        this.arenaWall.destroy();
        this.arenaWall = null;
      }
      if (this.sam && !this.samDefeated) {
        this.sam.setVelocityX(0);
        this.sam.setVisible(false);
        this.sam.body.enable = false;
        this.samHp        = 3;
        this.samDir       = -1;
        this.samKnockback = false;
        this.bossEncounterLogged = false;
      }
    }
    this.cameras.main.startFollow(this.gunner, true, 1, 1);
    this.cameras.main.setDeadzone(80, 0);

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

    // --- Arena trigger ---
    // Fire 32px past the boundary so the wall (right edge at 768) never clips Gunner on entry
    if (!this.arenaActive && this.gunner.x >= this.arenaLeft + 32) {
      this._activateArena();
    }

    const { gunner, cursors, jumpKey } = this;
    const onGround = gunner.body.blocked.down;

    // Track highest point reached since last landing (used for Sam stomp height gate)
    if (onGround) {
      this.gunnerJumpPeakY = gunner.y;
    } else if (gunner.y < this.gunnerJumpPeakY) {
      this.gunnerJumpPeakY = gunner.y;
    }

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

    // --- Badge throw ---
    if (this.badgeUnlocked && Phaser.Input.Keyboard.JustDown(this.fireKey)) {
      this._throwBadge();
    }

    // --- Gunner animation ---
    if (!onGround) {
      if (gunner.anims.currentAnim?.key !== 'gunner-jump') gunner.anims.play('gunner-jump');
    } else if (gunner.body.velocity.x !== 0) {
      if (gunner.anims.currentAnim?.key !== 'gunner-walk') gunner.anims.play('gunner-walk');
    } else {
      if (gunner.anims.currentAnim?.key !== 'gunner-idle') gunner.anims.play('gunner-idle');
    }

    // --- Badge flight ---
    if (this.badgeInFlight) {
      const b = this.badge;
      if (!b.returning) {
        // Switch to return phase once range is covered
        if (Math.abs(b.x - b.startX) >= b.range) {
          b.returning = true;
        }
      }
      if (b.returning) {
        const dx   = gunner.x - b.x;
        const dy   = gunner.y - b.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 12) {
          // Caught — reset badge
          b.setVisible(false);
          b.body.enable = false;
          b.setVelocity(0, 0);
          this.badgeInFlight = false;
        } else {
          const RETURN_SPEED = 260;
          b.setVelocityX((dx / dist) * RETURN_SPEED);
          b.setVelocityY((dy / dist) * RETURN_SPEED);
        }
      }
    }

    // --- Sam AI ---
    if (this.sam && !this.samDefeated && !this.samKnockback) {
      const distToSam = Math.abs(gunner.x - this.sam.x);

      if (distToSam <= 64) {
        this.sam.setVelocityX(0);
        if (!this.bossEncounterLogged) {
          console.log('boss encounter');
          this.bossEncounterLogged = true;
        }
      } else {
        if (distToSam > 128) this.bossEncounterLogged = false;
        if (this.arenaActive) {
          if (this.sam.x <= this.samPatrolLeft)  this.samDir =  1;
          if (this.sam.x >= this.samPatrolRight) this.samDir = -1;
        }
        this.sam.setVelocityX(30 * this.samDir);
        this.sam.setFlipX(this.sam.x < gunner.x);
      }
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
