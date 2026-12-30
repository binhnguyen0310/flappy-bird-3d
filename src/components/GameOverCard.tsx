import type { GameSnapshot, MedalTier } from '../game/types';

interface GameOverCardProps {
  snapshot: GameSnapshot;
  onRestart: () => void;
}

const MEDAL_LABELS: Record<MedalTier, string> = {
  none: 'Chưa có huy chương',
  bronze: 'Huy chương Đồng',
  silver: 'Huy chương Bạc',
  gold: 'Huy chương Vàng',
  diamond: 'Huy chương Kim Cương',
};

export function GameOverCard({ snapshot, onRestart }: GameOverCardProps) {
  const { score, highScore, isNewBest, deathReason, deathDetail, medal } = snapshot;

  const heading =
    deathDetail ??
    (deathReason === 'ground'
      ? 'Rơi chạm mặt đất!'
      : deathReason === 'fire'
        ? 'Bị cột lửa thiêu trúng!'
        : deathReason === 'projectile'
          ? 'Trúng đạn phục kích!'
          : 'Va trúng ống nước!');

  return (
    <div className="overlay-backdrop">
      <div className="voxel-panel gameover-panel">
        <div className="badge-row">
          <span className="voxel-chip chip-danger">GAME OVER</span>
          {isNewBest && <span className="voxel-chip chip-gold">KỶ LỤC MỚI!</span>}
        </div>

        <h2 className="panel-heading">{heading}</h2>

        <div className="score-board">
          <div className="score-cell">
            <span className="cell-label">ĐIỂM LƯỢT NÀY</span>
            <span className="cell-value">{score}</span>
          </div>
          <div className="score-divider" />
          <div className="score-cell">
            <span className="cell-label">CAO NHẤT</span>
            <span className="cell-value accent-gold">{highScore}</span>
          </div>
        </div>

        <div className={`medal-row medal-${medal}`}>
          <span className="medal-cube" aria-hidden="true" />
          <span>{MEDAL_LABELS[medal]}</span>
        </div>

        <button type="button" className="voxel-btn btn-primary" onClick={onRestart}>
          <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="2.6">
            <path d="M4 12a8 8 0 102.34-5.66L4 8.5" strokeLinecap="square" />
            <path d="M4 4v4.5h4.5" strokeLinecap="square" />
          </svg>
          CHƠI LẠI (R)
        </button>

        <p className="gameover-tip">
          Nhấn <kbd>Space</kbd> hoặc <kbd>R</kbd> để bay ngay lượt mới
        </p>
      </div>
    </div>
  );
}
