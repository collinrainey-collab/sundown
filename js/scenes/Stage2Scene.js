class Stage2Scene extends Phaser.Scene {
  constructor() {
    super({ key: 'Stage2Scene' });
  }

  create() {
    this.cameras.main.setBackgroundColor('#000000');

    this.add.text(192, 108, 'STAGE 2\nCOMING SOON', {
      fontFamily: 'monospace',
      fontSize:   '16px',
      color:      '#FFFFFF',
      align:      'center'
    }).setOrigin(0.5);
  }
}
