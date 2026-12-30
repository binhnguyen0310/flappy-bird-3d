import {
  AMBUSH_WAVE_1_SCORES,
  AMBUSH_WAVE_2_SCORES,
  CHARACTER_ORDER,
  GAME_CONFIG,
} from './config';
import type { CharacterId, RoadmapStage, SpawnStyle, StageNotice } from './types';

export interface ScoreAdvanceResult {
  stage: RoadmapStage;
  stageChanged: boolean;
  ambushCharacter: CharacterId | null;
  spawnStyle: SpawnStyle | null;
  notice: StageNotice | null;
  enteredMovingPipes: boolean;
  exitedMovingPipes: boolean;
  enteredFireClimax: boolean;
  reachedVictory: boolean;
}

export interface ScheduledFireColumn {
  triggerScore: number;
  delaySeconds: number;
  triggered: boolean;
}

export const CHARACTER_DISPLAY_NAMES: Record<CharacterId, string> = {
  mario: 'Mario',
  luigi: 'Luigi',
  peach: 'Peach',
  bowser: 'Bowser',
  yoshi: 'Yoshi',
};

export const PROJECTILE_DISPLAY_NAMES: Record<CharacterId, string> = {
  mario: 'Quả cầu lửa của Mario',
  luigi: 'Mai rùa xanh của Luigi',
  peach: 'Vòng năng lượng hồng của Peach',
  bowser: 'Búa lửa gai của Bowser',
  yoshi: 'Trứng Yoshi',
};

/**
 * Pure roadmap & difficulty progression controller for scores 0–100.
 *
 * Stages:
 * - 0–19: Basic static pipes
 * - 20: Warning notice only (no projectile)
 * - 21–49: Ambush Wave 1 (static pipes) — steps 3 (21,24,27,30), 2 (32,34,36,38), 1 (41–49)
 * - 50–60: Character Rest + Moving Pipes (inclusive of 50 and 60)
 * - 61–89: Ambush Wave 2 (moving pipes) — steps 3 (61,64,67,70), 2 (72,74,76,78), 1 (81–89)
 * - 90–99: Final Climax — static pipes, no characters, exactly 5 randomized fire columns
 * - 100: Victory ("GAME ĐÃ BỊ PHÁ ĐẢO")
 */
export class ProgressionManager {
  private stage: RoadmapStage = 'basic';
  private nextCharacterIdx = 0;
  private lastCharacter: CharacterId | null = null;
  private lastSpawnStyle: SpawnStyle | null = null;
  private noticeCounter = 0;
  private activeNotice: StageNotice | null = null;
  private noticeTimer = 0;
  private triggeredScores: Set<number> = new Set();
  private fireSchedule: ScheduledFireColumn[] = [];
  private fireColumnsSpawned = 0;
  private movingPipesEnabled = false;
  private noticeShownForScore: Set<number> = new Set();

  constructor() {
    this.reset(0);
  }

  public static resolveStage(score: number): RoadmapStage {
    if (score >= GAME_CONFIG.victoryScore) return 'victory';
    if (score >= GAME_CONFIG.climaxStart) return 'fire-climax';
    if (score >= GAME_CONFIG.ambushWave2Start) return 'ambush-2';
    if (score >= GAME_CONFIG.restStageStart) return 'rest-moving';
    if (score >= GAME_CONFIG.ambushWave1Start) return 'ambush-1';
    if (score === GAME_CONFIG.warningScore) return 'warning';
    return 'basic';
  }

  public static isAmbushScore(score: number): boolean {
    return AMBUSH_WAVE_1_SCORES.has(score) || AMBUSH_WAVE_2_SCORES.has(score);
  }

  public static shouldPipesMove(score: number): boolean {
    return score >= GAME_CONFIG.restStageStart && score <= GAME_CONFIG.ambushWave2End;
  }

  public reset(startScore = 0): void {
    this.stage = ProgressionManager.resolveStage(startScore);
    this.nextCharacterIdx = 0;
    this.lastCharacter = null;
    this.lastSpawnStyle = null;
    this.activeNotice = null;
    this.noticeTimer = 0;
    this.triggeredScores.clear();
    this.noticeShownForScore.clear();
    this.fireColumnsSpawned = 0;
    this.movingPipesEnabled = ProgressionManager.shouldPipesMove(startScore);
    this.generateFireSchedule(startScore);

    // If starting directly at a milestone via DEBUG_START_SCORE, show its notice once
    if (startScore === GAME_CONFIG.warningScore) {
      this.pushNotice('Cảnh giác! Bắt đầu có người phục kích!', 'amber');
    } else if (startScore >= GAME_CONFIG.restStageStart && startScore <= GAME_CONFIG.restStageEnd) {
      this.pushNotice('Cột di chuyển! Tạm nghỉ phục kích!', 'info');
    } else if (startScore >= GAME_CONFIG.ambushWave2Start && startScore <= GAME_CONFIG.ambushWave2End) {
      this.pushNotice('Đợt phục kích 2! Cẩn thận!', 'danger');
    } else if (startScore >= GAME_CONFIG.climaxStart && startScore < GAME_CONFIG.victoryScore) {
      this.pushNotice('Cao trào cuối! Coi chừng 5 cột lửa!', 'fire');
    }
  }

  /**
   * Builds a shuffled list of exactly 5 distinct trigger scores in [minScore..98]
   * so all 5 fire columns erupt unpredictably during 90–99 before hitting 100.
   */
  private generateFireSchedule(startScore = 0): void {
    const minTrigger = Math.max(GAME_CONFIG.climaxStart, Math.min(94, startScore));
    const maxTrigger = GAME_CONFIG.victoryScore - 2; // 98: ensures room for 0.5s telegraph + eruption before 100
    const candidates: number[] = [];
    for (let s = minTrigger; s <= maxTrigger; s += 1) {
      candidates.push(s);
    }

    // Fisher-Yates shuffle
    for (let i = candidates.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = candidates[i];
      candidates[i] = candidates[j];
      candidates[j] = tmp;
    }

    const picked = candidates
      .slice(0, GAME_CONFIG.fireColumnTotalCount)
      .sort((a, b) => a - b);

    // If debug start is very late (e.g. 95–99), pad remaining slots on the highest valid scores
    while (picked.length < GAME_CONFIG.fireColumnTotalCount) {
      picked.push(Math.min(99, Math.max(minTrigger, startScore + picked.length)));
    }

    this.fireSchedule = picked.map((triggerScore, idx) => ({
      triggerScore,
      delaySeconds: idx === 0 ? 0.15 + Math.random() * 0.35 : 0.08 + Math.random() * 0.52,
      triggered: false,
    }));
  }

  private pushNotice(text: string, tone: StageNotice['tone']): StageNotice {
    this.noticeCounter += 1;
    this.activeNotice = { id: this.noticeCounter, text, tone };
    this.noticeTimer = GAME_CONFIG.stageNoticeDuration;
    return this.activeNotice;
  }

  private pickNextCharacter(): CharacterId {
    const char = CHARACTER_ORDER[this.nextCharacterIdx % CHARACTER_ORDER.length];
    this.nextCharacterIdx = (this.nextCharacterIdx + 1) % CHARACTER_ORDER.length;
    this.lastCharacter = char;
    return char;
  }

  private pickSpawnStyle(): SpawnStyle {
    const styles: SpawnStyle[] = ['burrow', 'tree', 'mound'];
    // Small anti-streak bias while keeping all 3 styles genuinely random
    if (this.lastSpawnStyle && Math.random() < 0.55) {
      const filtered = styles.filter((s) => s !== this.lastSpawnStyle);
      const chosen = filtered[Math.floor(Math.random() * filtered.length)];
      this.lastSpawnStyle = chosen;
      return chosen;
    }
    const chosen = styles[Math.floor(Math.random() * styles.length)];
    this.lastSpawnStyle = chosen;
    return chosen;
  }

  /**
   * Call once every time the player's score increments.
   */
  public onScoreReached(score: number): ScoreAdvanceResult {
    const prevStage = this.stage;
    const nextStage = ProgressionManager.resolveStage(score);
    this.stage = nextStage;

    const prevMoving = this.movingPipesEnabled;
    const nextMoving = ProgressionManager.shouldPipesMove(score);
    this.movingPipesEnabled = nextMoving;

    let ambushCharacter: CharacterId | null = null;
    let spawnStyle: SpawnStyle | null = null;
    let notice: StageNotice | null = null;

    if (!this.noticeShownForScore.has(score)) {
      if (score === GAME_CONFIG.warningScore) {
        notice = this.pushNotice('Cảnh giác! Bắt đầu có người phục kích!', 'amber');
        this.noticeShownForScore.add(score);
      } else if (score === GAME_CONFIG.restStageStart) {
        notice = this.pushNotice('Cột di chuyển! Tạm nghỉ phục kích!', 'info');
        this.noticeShownForScore.add(score);
      } else if (score === GAME_CONFIG.ambushWave2Start) {
        notice = this.pushNotice('Đợt phục kích 2! Cẩn thận!', 'danger');
        this.noticeShownForScore.add(score);
      } else if (score === GAME_CONFIG.climaxStart) {
        notice = this.pushNotice('Cao trào cuối! Coi chừng 5 cột lửa!', 'fire');
        this.noticeShownForScore.add(score);
      }
    }

    if (ProgressionManager.isAmbushScore(score) && !this.triggeredScores.has(score)) {
      this.triggeredScores.add(score);
      ambushCharacter = this.pickNextCharacter();
      spawnStyle = this.pickSpawnStyle();
    }

    return {
      stage: nextStage,
      stageChanged: nextStage !== prevStage,
      ambushCharacter,
      spawnStyle,
      notice,
      enteredMovingPipes: !prevMoving && nextMoving,
      exitedMovingPipes: prevMoving && !nextMoving,
      enteredFireClimax: prevStage !== 'fire-climax' && nextStage === 'fire-climax',
      reachedVictory: nextStage === 'victory' && prevStage !== 'victory',
    };
  }

  /**
   * Returns any newly due fire column delay slots for the current score (90–99).
   */
  public consumeDueFireColumns(score: number): number[] {
    if (score < GAME_CONFIG.climaxStart || score >= GAME_CONFIG.victoryScore) {
      return [];
    }
    const dueDelays: number[] = [];
    for (let i = 0; i < this.fireSchedule.length; i += 1) {
      const slot = this.fireSchedule[i];
      if (!slot.triggered && score >= slot.triggerScore) {
        slot.triggered = true;
        dueDelays.push(slot.delaySeconds);
      }
    }
    return dueDelays;
  }

  public recordFireColumnSpawned(): void {
    this.fireColumnsSpawned = Math.min(
      GAME_CONFIG.fireColumnTotalCount,
      this.fireColumnsSpawned + 1
    );
  }

  public update(dt: number): boolean {
    if (this.noticeTimer > 0) {
      this.noticeTimer = Math.max(0, this.noticeTimer - dt);
      if (this.noticeTimer === 0) {
        this.activeNotice = null;
        return true; // snapshot changed
      }
    }
    return false;
  }

  public clearNotice(): void {
    this.noticeTimer = 0;
    this.activeNotice = null;
  }

  public getStage(): RoadmapStage {
    return this.stage;
  }

  public getActiveNotice(): StageNotice | null {
    return this.activeNotice;
  }

  public getLastCharacter(): CharacterId | null {
    return this.lastCharacter;
  }

  public isMovingPipesEnabled(): boolean {
    return this.movingPipesEnabled;
  }

  public getFireColumnsSpawned(): number {
    return this.fireColumnsSpawned;
  }

  public getFireColumnsTotal(): number {
    return GAME_CONFIG.fireColumnTotalCount;
  }
}
