interface VictoryOverlayProps {
  score: number;
  highScore: number;
  isNewBest: boolean;
  onRestart: () => void;
}

export function VictoryOverlay({
  score,
  highScore,
  isNewBest,
  onRestart,
}: VictoryOverlayProps) {
  return (
    <div className="victory-overlay" role="dialog" aria-live="assertive" aria-label="Chiến thắng">
      <div className="victory-card">
        <div className="badge-row">
          <span className="voxel-chip chip-gold">★ {score} ĐIỂM — HOÀN THÀNH ★</span>
          {isNewBest && <span className="voxel-chip chip-emerald">KỶ LỤC MỚI!</span>}
        </div>

        <h1 className="victory-title">GAME ĐÃ BỊ PHÁ ĐẢO</h1>
        <p className="victory-subtitle">
          Mario, Luigi, Peach, Bowser &amp; Yoshi đang ăn mừng chiến thắng của bạn!
          {highScore > 0 && <span className="victory-best"> (Kỷ lục: {highScore})</span>}
        </p>

        <div className="victory-actions">
          <button type="button" className="voxel-btn btn-gold" onClick={onRestart}>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.6">
              <path d="M4 12a8 8 0 102.34-5.66L4 8.5" strokeLinecap="square" />
              <path d="M4 4v4.5h4.5" strokeLinecap="square" />
            </svg>
            CHƠI LẠI (R)
          </button>
        </div>
      </div>
    </div>
  );
}
