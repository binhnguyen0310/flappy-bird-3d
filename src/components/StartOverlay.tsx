interface StartOverlayProps {
  highScore: number;
  onStart: () => void;
}

export function StartOverlay({ highScore, onStart }: StartOverlayProps) {
  return (
    <div className="overlay-backdrop start-backdrop">
      <div className="voxel-panel start-panel">
        <div className="badge-row">
          <span className="voxel-chip chip-emerald">3D VOXEL</span>
          <span className="voxel-chip chip-sky">GÓC NHÌN THỨ 3</span>
        </div>

        <h1 className="game-title">
          FLAPPY <span>BIRD</span>
        </h1>
        <p className="game-subtitle">
          Bay qua các ống nước 3D — căn theo <strong>vòng định vị tâm khe</strong> (chuyển xanh lá khi đúng độ cao!)
        </p>

        <div className="best-banner">
          <span className="best-label">ĐIỂM CAO NHẤT</span>
          <span className="best-value">{highScore}</span>
        </div>

        <button type="button" className="voxel-btn btn-primary" onClick={onStart}>
          <span className="btn-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
              <path d="M6 4l14 8-14 8V4z" />
            </svg>
          </span>
          BẮT ĐẦU CHƠI
        </button>

        <div className="controls-grid" aria-label="Hướng dẫn phím">
          <div className="control-item">
            <kbd>Space</kbd>
            <span>Vỗ cánh / Click</span>
          </div>
          <div className="control-item">
            <kbd>V</kbd>
            <span>Góc nhìn 3D / 2D</span>
          </div>
          <div className="control-item">
            <kbd>P</kbd>
            <span>Tạm dừng</span>
          </div>
          <div className="control-item">
            <kbd>R</kbd>
            <span>Chơi lại</span>
          </div>
        </div>
      </div>
    </div>
  );
}
