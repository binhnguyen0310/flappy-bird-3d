import { useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { GameOverCard } from './components/GameOverCard';
import { PauseOverlay } from './components/PauseOverlay';
import { ReviveCard } from './components/ReviveCard';
import { StartOverlay } from './components/StartOverlay';
import { VictoryOverlay } from './components/VictoryOverlay';
import { GAME_CONFIG } from './game/config';
import { FlappyVoxelEngine } from './game/engine';
import type { GameSnapshot } from './game/types';

const INITIAL_SNAPSHOT: GameSnapshot = {
  phase: 'start',
  cameraMode: 'third-person',
  score: 0,
  highScore: 0,
  isNewBest: false,
  muted: false,
  deathReason: null,
  deathDetail: null,
  scoreTick: 0,
  medal: 'none',
  stage: 'basic',
  movingPipesActive: false,
  showMovingPipesNotice: false,
  stageNotice: null,
  fireColumnsSpawned: 0,
  fireColumnsTotal: GAME_CONFIG.fireColumnTotalCount,
  activeCharacter: null,
  revivesRemaining: GAME_CONFIG.revivesPerRun,
  maxRevives: GAME_CONFIG.revivesPerRun,
  reviveHoverTimer: 0,
  invincibleActive: false,
  timeScale: GAME_CONFIG.defaultTimeScale,
};

export function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<FlappyVoxelEngine | null>(null);
  const [snapshot, setSnapshot] = useState<GameSnapshot>(INITIAL_SNAPSHOT);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new FlappyVoxelEngine(container, (next) => {
      setSnapshot(next);
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  return (
    <div className="game-shell">
      <div ref={mountRef} className="canvas-container" />

      <GameHud
        snapshot={snapshot}
        onTogglePause={() => engineRef.current?.togglePause()}
        onToggleCamera={() => engineRef.current?.toggleCameraMode()}
        onToggleMute={() => engineRef.current?.toggleMute()}
        onToggleSlowMotion={() => engineRef.current?.toggleSlowMotion()}
      />

      {snapshot.phase === 'start' && (
        <StartOverlay
          highScore={snapshot.highScore}
          onStart={() => engineRef.current?.startGame()}
        />
      )}

      {snapshot.phase === 'paused' && (
        <PauseOverlay
          cameraMode={snapshot.cameraMode}
          onResume={() => engineRef.current?.togglePause()}
          onRestart={() => engineRef.current?.restartGame()}
          onToggleCamera={() => engineRef.current?.toggleCameraMode()}
        />
      )}

      {snapshot.phase === 'revive' && (
        <ReviveCard
          snapshot={snapshot}
          onRevive={() => engineRef.current?.reviveGame()}
          onDecline={() => engineRef.current?.declineRevive()}
          onRestart={() => engineRef.current?.restartGame()}
        />
      )}

      {snapshot.phase === 'gameover' && (
        <GameOverCard
          snapshot={snapshot}
          onRestart={() => engineRef.current?.restartGame()}
        />
      )}

      {snapshot.phase === 'victory' && (
        <VictoryOverlay
          score={snapshot.score}
          highScore={snapshot.highScore}
          isNewBest={snapshot.isNewBest}
          onRestart={() => engineRef.current?.restartGame()}
        />
      )}
    </div>
  );
}

export default App;
