import type { CameraMode } from '../game/types';

interface PauseOverlayProps {
  cameraMode: CameraMode;
  onResume: () => void;
  onRestart: () => void;
  onToggleCamera: () => void;
}

export function PauseOverlay({
  cameraMode,
  onResume,
  onRestart,
  onToggleCamera,
}: PauseOverlayProps) {
  return (
    <div className="overlay-backdrop">
      <div className="voxel-panel pause-panel">
        <span className="voxel-chip chip-amber">TẠM DỪNG</span>
        <h2 className="panel-heading">Nghỉ tay chút nhé!</h2>

        <div className="panel-actions">
          <button type="button" className="voxel-btn btn-primary" onClick={onResume}>
            TIẾP TỤC (P)
          </button>
          <button type="button" className="voxel-btn btn-secondary" onClick={onToggleCamera}>
            CAMERA: {cameraMode === 'debug-2d' ? '2D DEBUG' : '3RD PERSON'} (V)
          </button>
          <button type="button" className="voxel-btn btn-ghost" onClick={onRestart}>
            CHƠI LẠI (R)
          </button>
        </div>
      </div>
    </div>
  );
}
