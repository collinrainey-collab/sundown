const config = {
  type: Phaser.AUTO,
  width: 384,
  height: 216,
  parent: 'game-container',
  backgroundColor: '#1A1A2E',
  pixelArt: true,         // nearest-neighbor scaling — keeps pixel art crisp
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    min: { width: 384, height: 216 },
    max: { width: 1536, height: 864 }  // up to 4x native resolution
  },
  scene: [
    TitleScene
    // Future scenes added here in order: StageSelectScene, GameScene, etc.
  ]
};

const game = new Phaser.Game(config);
