import type { GameSnapshot } from '../game/types';

interface ReviveCardProps {
  snapshot: GameSnapshot;
  onRevive: () => void;
  onDecline: () => void;
  onRestart: () => void;
}

export function ReviveCard({
  snapshot,
  onRevive,
  onDecline,
  onRestart,
}: ReviveCardProps) {
  const { score, deathReason, deathDetail, revivesRemaining, maxRevives } = snapshot;

  const heading =
    deathDetail ??
    (deathReason === 'ground'
      ? 'Suýt rơi chạm đất!'
      : deathReason === 'fire'
        ? 'Trúng cột lửa!'
        : deathReason === 'projectile'
          ? 'Trúng đạn phục kích!'
          : 'Chạm vào ống nước!');

  return (
    <div
      className="overlay-backdrop"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="voxel-panel revive-panel">
        <div className="badge-row">
          <span className="voxel-chip chip-revive">
            ♥ CÒN {revivesRemaining}/{maxRevives} HỒI SINH
          </span>
        </div>

        <h2 className="panel-heading">{heading}</h2>
        <p className="revive-desc">
          Giữ nguyên <strong>{score} điểm</strong>, dọn nguy hiểm xung quanh, kèm{' '}
          <strong>0.5s lơ lửng</strong> &amp; <strong>1.5s bất tử</strong> để bay tiếp!
        </p>

        <div className="panel-actions">
          <button
            type="button"
            className="voxel-btn btn-revive"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onRevive();
            }}
          >
            <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
              <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
            </svg>
            HỒI SINH ({revivesRemaining}/{maxRevives})
          </button>

          <button
            type="button"
            className="voxel-btn btn-ghost"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onDecline();
            }}
          >
            BỎ QUA (GAME OVER)
          </button>

          <button
            type="button"
            className="voxel-btn btn-secondary"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onRestart();
            }}
          >
            CHƠI LẠI TỪ ĐẦU (R)
          </button>
        </div>

        <p className="gameover-tip">
          Nhấn <kbd>Space</kbd> / <kbd>Enter</kbd> để hồi sinh ngay • <kbd>R</kbd> chơi lại
        </p>
      </div>
    </div>
  );
}
