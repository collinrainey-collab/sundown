class TitleScene extends Phaser.Scene {
  constructor() {
    super({ key: 'TitleScene' });
  }

  create() {
    const { width, height } = this.scale;

    // Background — Slate Black from GDD palette
    this.cameras.main.setBackgroundColor('#1A1A2E');

    // Decorative horizon line — Burnt Orange
    this.add.rectangle(0, height * 0.62, width * 2, 2, 0xCC5500).setOrigin(0, 0);

    // Sun on the horizon — Gold fading to Burnt Orange
    const sun = this.add.circle(width / 2, height * 0.62, 38, 0xFFD700);
    sun.setAlpha(0.85);

    // SUNDOWN title text
    const title = this.add.text(width / 2, height * 0.35, 'SUNDOWN', {
      fontFamily: 'Georgia, serif',
      fontSize: '52px',
      color: '#FCF0D5',
      stroke: '#CC5500',
      strokeThickness: 6,
      shadow: {
        offsetX: 3,
        offsetY: 3,
        color: '#1A1A2E',
        blur: 0,
        fill: true
      }
    }).setOrigin(0.5);

    // Subtitle
    this.add.text(width / 2, height * 0.52, 'Save Esperanza by sundown — or lose it forever.', {
      fontFamily: 'Georgia, serif',
      fontSize: '10px',
      color: '#9D6B53',
      align: 'center'
    }).setOrigin(0.5);

    // Press Start prompt — blinks
    const startPrompt = this.add.text(width / 2, height * 0.78, 'PRESS  ENTER  TO  START', {
      fontFamily: 'Georgia, serif',
      fontSize: '11px',
      color: '#FCF0D5',
      align: 'center'
    }).setOrigin(0.5);

    this.tweens.add({
      targets: startPrompt,
      alpha: 0,
      duration: 600,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });

    // Keyboard input — Enter to proceed (placeholder for now)
    this.input.keyboard.once('keydown-ENTER', () => {
      // Future: transition to GameScene or StageSelectScene
      startPrompt.setText('COMING SOON');
      startPrompt.setAlpha(1);
      this.tweens.killTweensOf(startPrompt);
    });
  }
}
