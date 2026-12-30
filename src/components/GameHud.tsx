import type { GameSnapshot } from '../game/types';

interface GameHudProps {
  snapshot: GameSnapshot;
  onTogglePause: () => void;
  onToggleCamera: () => void;
  onToggleMute: () => void;
  onToggleSlowMotion: () => void;
}

export function GameHud({
  snapshot,
  onTogglePause,
  onToggleCamera,
  onToggleMute,
  onToggleSlowMotion,
}: GameHudProps) {
  const {
    phase,
    score,
    cameraMode,
    muted,
    scoreTick,
    stage,
    stageNotice,
    showMovingPipesNotice,
    fireColumnsSpawned,
    fireColumnsTotal,
    revivesRemaining,
    maxRevives,
    reviveHoverTimer,
    invincibleActive,
    timeScale,
  } = snapshot;
  const isDebug = cameraMode === 'debug-2d';
  const isSlow = timeScale < 1;
  const showScore = phase === 'playing' || phase === 'paused' || phase === 'revive';
  const hasRevive = revivesRemaining > 0;

  const stageLabel =
    stage === 'ambush-1'
      ? 'PHỤC KÍCH 1'
      : stage === 'rest-moving'
        ? 'CỘT DI CHUYỂN (NGHỈ)'
        : stage === 'ambush-2'
          ? 'PHỤC KÍCH 2 + DI CHUYỂN'
          : stage === 'fire-climax'
            ? `CAO TRÀO LỬA • ${fireColumnsSpawned}/${fireColumnsTotal}`
            : null;

  return (
    <div className="hud-layer" aria-live="polite">
      {/* Top-left camera mode badge & revive indicator */}
      <div className="hud-corner hud-left">
        <button
          type="button"
          className={`hud-btn cam-toggle ${isDebug ? 'is-debug' : ''}`}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onToggleCamera();
          }}
          title="Chuyển góc nhìn (Phím V)"
        >
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4">
            <path d="M4 7h11v10H4z" />
            <path d="M15 10l5-3v10l-5-3z" />
          </svg>
          <span>{isDebug ? '2D DEBUG' : '3RD PERSON'}</span>
          <kbd className="inline-kbd">V</kbd>
        </button>

        {(phase === 'playing' || phase === 'paused' || phase === 'revive') && (
          <div
            className={`revive-badge ${hasRevive ? 'has-revive' : 'is-empty'}`}
            title={hasRevive ? 'Còn 1 lượt hồi sinh' : 'Đã dùng lượt hồi sinh'}
            aria-label={hasRevive ? `Còn ${revivesRemaining}/${maxRevives} hồi sinh` : 'Hết lượt hồi sinh'}
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill={hasRevive ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2.2">
              <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
            </svg>
            <span>{revivesRemaining}/{maxRevives}</span>
          </div>
        )}
      </div>

      {/* Centered floating score during gameplay */}
      {showScore && (
        <div className="hud-score-wrap">
          <div key={scoreTick} className="hud-score score-pop">
            {score}
          </div>
          {stageLabel && (
            <div className={`stage-pill stage-${stage}`}>
              {stageLabel}
            </div>
          )}
          {reviveHoverTimer > 0 && phase === 'playing' && (
            <div className="invincible-pill is-hover" role="status">
              HỒI SINH • SẴN SÀNG!
            </div>
          )}
          {reviveHoverTimer <= 0 && invincibleActive && phase === 'playing' && (
            <div className="invincible-pill" role="status">
              BẤT TỬ
            </div>
          )}
          {stageNotice && (
            <div
              key={stageNotice.id}
              className={`stage-notice notice-${stageNotice.tone}`}
              role="status"
            >
              {stageNotice.text}
            </div>
          )}
          {!stageNotice && showMovingPipesNotice && (
            <div className="moving-pipes-notice" role="status">
              Cột di chuyển!
            </div>
          )}
          {isDebug && <div className="debug-pill">HITBOX: SPHERE + AABB</div>}
        </div>
      )}

      {/* Top-right Slow-Motion, Pause & Mute buttons */}
      <div className="hud-corner hud-right">
        <button
          type="button"
          className={`hud-btn speed-toggle ${isSlow ? 'is-slow' : ''}`}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onToggleSlowMotion();
          }}
          aria-pressed={isSlow}
          aria-label={`Tốc độ ${isSlow ? '0.5x' : '1x'} (Phím T)`}
          title={isSlow ? 'Đang làm chậm 0.5x — Nhấn để về 1x (Phím T)' : 'Chuyển sang chậm 0.5x (Phím T)'}
        >
          <span>{isSlow ? '0.5x' : '1x'}</span>
          <kbd className="inline-kbd">T</kbd>
        </button>

        {(phase === 'playing' || phase === 'paused') && (
          <button
            type="button"
            className="hud-btn icon-btn"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onTogglePause();
            }}
            aria-label={phase === 'paused' ? 'Tiếp tục (P)' : 'Tạm dừng (P)'}
            title={phase === 'paused' ? 'Tiếp tục (P)' : 'Tạm dừng (P)'}
          >
            {phase === 'paused' ? (
              <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
                <path d="M7 5l13 7-13 7V5z" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
                <rect x="6" y="5" width="4.5" height="14" />
                <rect x="13.5" y="5" width="4.5" height="14" />
              </svg>
            )}
          </button>
        )}

        <button
          type="button"
          className={`hud-btn icon-btn ${muted ? 'is-muted' : ''}`}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onToggleMute();
          }}
          aria-label={muted ? 'Bật âm thanh (M)' : 'Tắt âm thanh (M)'}
          title={muted ? 'Bật âm thanh (M)' : 'Tắt âm thanh (M)'}
        >
          {muted ? (
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.4">
              <path d="M11 5L6 9H3v6h3l5 4V5z" fill="currentColor" stroke="none" />
              <path d="M16 9l5 6M21 9l-5 6" strokeLinecap="square" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.4">
              <path d="M11 5L6 9H3v6h3l5 4V5z" fill="currentColor" stroke="none" />
              <path d="M15.5 8.5a5 5 0 010 7M18.5 5.5a9 9 0 010 13" strokeLinecap="square" />
            </svg>
          )}
        </button>
      </div>

      {/* Subtle bottom key hint during active play */}
      {phase === 'playing' && (
        <div className="hud-bottom-hint">
          <span>
            <kbd>Space</kbd> / Click: Vỗ cánh
          </span>
          <span className="hint-sep">•</span>
          <span>
            <kbd>T</kbd>: {isSlow ? '1x' : '0.5x'}
          </span>
          <span className="hint-sep">•</span>
          <span>
            <kbd>V</kbd>: Camera
          </span>
          <span className="hint-sep">•</span>
          <span>
            <kbd>P</kbd>: Dừng
          </span>
          <span className="hint-sep">•</span>
          <span>
            <kbd>R</kbd>: Chơi lại
          </span>
        </div>
      )}
    </div>
  );
}
