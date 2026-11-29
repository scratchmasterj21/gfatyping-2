import { GameObjects, Scene, Structs } from "phaser";

import { hex, PALETTE } from "../../shared/game-palette";
import { KID_FONT, tappyTextureDefs } from "../../shared/phaser-ui";
import { addSvgTextures, ensureKidFont } from "../../shared/svg-texture";
import { monsterKey, rpgTextureDefs } from "../art";
import { turnDamage } from "../battle-rules";
import {
  AREA_BOSS_WAVE,
  AREAS,
  areaDifficultyWave,
  areaMonsterCount,
} from "../quest-map";
import {
  appearanceForWave,
  areaAppearance,
  type MonsterKind,
  type WaveAppearance,
} from "../wave-appearance";
import {
  monsterCountForWave,
  playerMaxHp,
  type QuestMode,
  turnSecondsForWave,
} from "../endless-rules";
import {
  activeElapsedSeconds,
  canMoveNearPlayerDuringSafety,
  encounterIsSafe,
  remainingTurnMs,
} from "../quest-flow";

type Direction = "up" | "down" | "left" | "right";
type Monster = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  destinationX: number;
  destinationY: number;
  nextDecisionAt: number;
  name: string;
  kind: MonsterKind;
  hp: number;
  maxHp: number;
  attack: number;
  boss?: boolean;
};

type BattleStage = "typing" | "enemy";
const PLAYER_SPEED = 3.2;
const PLAYER_ACCELERATION = 14;
const PLAYER_DRAG = 12;
const MONSTER_SPEED = 1.2;
const MONSTER_ACCELERATION = 4;
const ENCOUNTER_DISTANCE = 0.55;
const SAFE_DISTANCE = 1.15;
const START_SAFETY_MS = 1500;
const POST_BATTLE_SAFETY_MS = 2500;

const COLS = 13;
const ROWS = 9;
const SPAWNS = [
  { x: 5, y: 3 },
  { x: 8, y: 5 },
  { x: 11, y: 4 },
  { x: 4, y: 6 },
  { x: 9, y: 2 },
  { x: 11, y: 6 },
];
const KIND_STATS: Record<MonsterKind, { hp: number; attack: number }> = {
  slime: { hp: 8, attack: 2 },
  imp: { hp: 12, attack: 3 },
  guardian: { hp: 18, attack: 4 },
  bat: { hp: 10, attack: 3 },
  golem: { hp: 22, attack: 3 },
  mimic: { hp: 14, attack: 4 },
  ghost: { hp: 12, attack: 3 },
};
const MONSTER_COLORS: Record<MonsterKind, number> = {
  slime: 0x79b874,
  imp: 0xf3cfa0,
  guardian: 0xa85d7a,
  bat: 0xa77bff,
  golem: 0x9aa3b5,
  mimic: 0xb9774a,
  ghost: 0xc8f2dc,
};
/** where the boss waits */
const BOSS_SPOT = { x: 9, y: 4 };

/** Bright, kid-friendly floors: Moss Grove, Crystal Hollow, Ember Trail, Moonlit Ruins. */
const FLOOR_PALETTES = [
  { dark: 0x5fb85f, light: 0x6cc96a, detail: 0xc8f2dc, edge: 0x2f7d3e },
  { dark: 0x7f8fd6, light: 0x8fa0e2, detail: 0xfff8ec, edge: 0x5aa9ff },
  { dark: 0xe08a5a, light: 0xeda070, detail: 0xffd23f, edge: 0xb9774a },
  { dark: 0x5a4d9a, light: 0x6a5daa, detail: 0xfff8ec, edge: 0xa77bff },
] as const;

export class RpgScene extends Scene {
  private words: string[] = [];
  private player = { x: 1, y: 4 };
  private playerVelocity = { x: 0, y: 0 };
  private heldDirections = new Set<Direction>();
  private monsters: Monster[] = [];
  private playerVisual?: GameObjects.Container;
  private monsterVisuals = new Map<Monster, GameObjects.Container>();
  private targetIndex: number | null = null;
  private wave = 1;
  /** a quest-map area run (null = the endless quest) */
  private area: number | null = null;
  private completedWaves = 0;
  private betweenWaves = false;
  private finished = false;
  private hits = 0;
  private mistakes = 0;
  private mode: QuestMode = "normal";
  private playerHp = playerMaxHp("normal");
  private battleStage: BattleStage = "typing";
  private turnEndsAt = 0;
  private turnRemainingMs = 20_000;
  private turnWords = 0;
  private turnNumber = 0;
  private turnMistakes = 0;
  private wordCursor = 0;
  private lastClock = 0;
  private lastPrompt = "";
  private dialogueOpen = false;
  private startedAt = 0;
  private pausedDurationMs = 0;
  private interruptedAt = 0;
  private interrupted = false;
  private hasMoved = false;
  private safeUntilAt = 0;
  private keydownHandler?: (event: KeyboardEvent) => void;
  private keyupHandler?: (event: KeyboardEvent) => void;
  private windowBlurHandler?: () => void;
  private windowFocusHandler?: () => void;
  private visibilityHandler?: () => void;
  private resizeHandler?: (size: Structs.Size) => void;
  private moveStartHandler?: (direction: Direction) => void;
  private moveStopHandler?: (direction: Direction) => void;
  private nudgeHandler?: (direction: Direction) => void;
  private attackHandler?: () => void;
  private missHandler?: () => void;
  private focusHandler?: () => void;
  private blurHandler?: () => void;
  private closeDialogueHandler?: () => void;

  constructor() {
    super({ key: "Rpg" });
  }

  create(): void {
    this.mode = this.registry.get("rpgMode") === "fast" ? "fast" : "normal";
    const area = this.registry.get("rpgArea") as number | null | undefined;
    this.area = typeof area === "number" ? area : null;
    this.words = (this.registry.get("rpgWords") as string[] | undefined) ?? [
      "forest",
      "river",
      "light",
    ];
    this.playerVelocity = { x: 0, y: 0 };
    this.heldDirections.clear();
    this.player = { x: 1, y: 4 };
    this.wave = 1;
    this.completedWaves = 0;
    this.betweenWaves = false;
    this.spawnWave();
    this.targetIndex = null;
    this.finished = false;
    this.hits = 0;
    this.mistakes = 0;
    this.playerHp = playerMaxHp(this.mode);
    this.wordCursor = 0;
    this.turnNumber = 0;
    this.turnEndsAt = 0;
    this.turnRemainingMs = this.turnMs();
    this.lastPrompt = "";
    this.dialogueOpen = false;
    this.startedAt = performance.now();
    this.pausedDurationMs = 0;
    this.interruptedAt = 0;
    this.interrupted = false;
    this.hasMoved = false;
    this.safeUntilAt = 0;
    this.time.paused = false;
    this.draw();
    // drawn monsters + Tappy load async; redraw once they're ready
    void Promise.all([
      ensureKidFont(),
      addSvgTextures(this, { ...rpgTextureDefs(), ...tappyTextureDefs() }),
    ]).then(() => {
      if (this.sys.isActive() && !this.finished) this.draw();
    });

    this.keydownHandler = (event) => {
      if (!this.sys.isActive()) {
        this.removeDomListeners();
        return;
      }
      if (
        this.finished ||
        this.betweenWaves ||
        this.targetIndex !== null ||
        this.dialogueOpen
      ) {
        return;
      }
      if ((event.target as HTMLElement | null)?.tagName === "INPUT") return;
      const direction = this.directionForKey(event.key);
      if (direction !== undefined) {
        event.preventDefault();
        this.heldDirections.add(direction);
      } else if (event.key === "Enter" || event.key === " ") {
        if ((event.target as HTMLElement | null)?.tagName === "BUTTON") return;
        event.preventDefault();
        if (!event.repeat) this.interact();
      }
    };
    this.keyupHandler = (event) => {
      const direction = this.directionForKey(event.key);
      if (direction !== undefined) this.heldDirections.delete(direction);
    };
    this.windowBlurHandler = () => this.pauseRun();
    this.windowFocusHandler = () => this.resumeRun();
    this.visibilityHandler = () => {
      if (document.hidden) this.pauseRun();
      else this.resumeRun();
    };
    document.addEventListener("keydown", this.keydownHandler);
    document.addEventListener("keyup", this.keyupHandler);
    document.addEventListener("visibilitychange", this.visibilityHandler);
    window.addEventListener("blur", this.windowBlurHandler);
    window.addEventListener("focus", this.windowFocusHandler);
    this.moveStartHandler = (direction) => this.heldDirections.add(direction);
    this.moveStopHandler = (direction) => this.heldDirections.delete(direction);
    this.nudgeHandler = (direction) => this.nudge(direction);
    this.attackHandler = () => this.attack();
    this.missHandler = () => {
      if (
        this.targetIndex !== null &&
        this.battleStage === "typing" &&
        this.turnEndsAt !== 0
      ) {
        this.mistakes++;
        this.turnMistakes++;
      }
    };
    this.game.events.on("rpg-move-start", this.moveStartHandler);
    this.game.events.on("rpg-move-stop", this.moveStopHandler);
    this.game.events.on("rpg-nudge", this.nudgeHandler);
    this.game.events.on("rpg-interact", this.interact, this);
    this.game.events.on("rpg-attack", this.attackHandler);
    this.game.events.on("rpg-miss", this.missHandler);
    this.game.events.on("rpg-continue", this.continueWave, this);
    this.game.events.on("rpg-battle-end", this.onBattleEnd, this);
    this.game.events.on("rpg-leave", this.endRun, this);
    this.focusHandler = () => {
      if (
        this.targetIndex === null ||
        this.battleStage !== "typing" ||
        this.turnEndsAt !== 0 ||
        this.interrupted ||
        document.hidden ||
        !document.hasFocus()
      ) {
        return;
      }
      this.turnEndsAt = performance.now() + this.turnRemainingMs;
      this.emitBattle();
    };
    this.blurHandler = () => {
      if (
        this.targetIndex === null ||
        this.battleStage !== "typing" ||
        this.turnEndsAt === 0
      ) {
        return;
      }
      this.turnRemainingMs = remainingTurnMs(
        this.turnEndsAt,
        performance.now(),
      );
      this.turnEndsAt = 0;
      this.emitBattle();
    };
    this.game.events.on("rpg-input-focus", this.focusHandler);
    this.game.events.on("rpg-input-blur", this.blurHandler);
    this.closeDialogueHandler = () => {
      this.dialogueOpen = false;
    };
    this.game.events.on("rpg-close-dialogue", this.closeDialogueHandler);
    this.resizeHandler = () => this.draw();
    this.scale.on("resize", this.resizeHandler);
    this.events.once("shutdown", this.shutdown, this);
    // game.destroy() (modal closed mid-run) skips "shutdown"
    this.events.once("destroy", this.shutdown, this);
    if (document.hidden || !document.hasFocus()) this.pauseRun();
  }

  private turnMs(): number {
    return turnSecondsForWave(this.diffWave(), this.mode) * 1000;
  }

  /** this floor's look (the area's floor in an area run) */
  private look(wave = this.wave): WaveAppearance {
    return this.area === null
      ? appearanceForWave(wave)
      : areaAppearance(this.area);
  }

  /** how hard this wave is, on the endless scale */
  private diffWave(wave = this.wave): number {
    return this.area === null ? wave : areaDifficultyWave(this.area, wave);
  }

  private isBossWave(wave = this.wave): boolean {
    return this.area !== null && wave >= AREA_BOSS_WAVE;
  }

  private monsterCount(wave = this.wave): number {
    return this.area === null
      ? monsterCountForWave(wave)
      : areaMonsterCount(wave);
  }

  private spawnWave(): void {
    const appearance = this.look();
    const boss = this.area === null ? undefined : AREAS[this.area]?.boss;
    if (this.isBossWave() && boss !== undefined) {
      this.monsters = [
        {
          ...BOSS_SPOT,
          vx: 0,
          vy: 0,
          destinationX: BOSS_SPOT.x,
          destinationY: BOSS_SPOT.y,
          nextDecisionAt: 0,
          name: boss.name,
          kind: boss.kind,
          hp: boss.hp,
          maxHp: boss.hp,
          attack: boss.attack,
          boss: true,
        },
      ];
      return;
    }
    this.monsters = Array.from({ length: this.monsterCount() }, (_, index) => {
      const spawn = SPAWNS[index] ?? { x: 5, y: 3 };
      // wave 1: the 3 classic monsters; later waves add the floor's own
      const typeIndex = (index + this.wave - 1) % appearance.monsters.length;
      const creature = appearance.monsters[typeIndex] ?? {
        name: "Moss Slime",
        kind: "slime" as const,
      };
      const type = KIND_STATS[creature.kind];
      const hp = type.hp + Math.floor((this.diffWave() - 1) / 3) * 2;
      return {
        ...spawn,
        vx: 0,
        vy: 0,
        destinationX: spawn.x,
        destinationY: spawn.y,
        nextDecisionAt: 0,
        name: creature.name,
        kind: creature.kind,
        hp,
        maxHp: hp,
        attack: type.attack,
      };
    });
  }

  private continueWave(): void {
    if (!this.betweenWaves || this.finished) return;
    this.wave++;
    this.betweenWaves = false;
    this.player = { x: 1, y: 4 };
    this.playerVelocity = { x: 0, y: 0 };
    this.heldDirections.clear();
    this.safeUntilAt = performance.now() + POST_BATTLE_SAFETY_MS;
    this.spawnWave();
    this.game.events.emit("rpg-wave-clear", null);
    this.draw();
  }

  private endRun(outcome: "left" | "defeated" | "cleared" = "left"): void {
    if (this.finished || (outcome === "left" && !this.betweenWaves)) return;
    this.finished = true;
    this.betweenWaves = false;
    const elapsed = activeElapsedSeconds(
      this.startedAt,
      performance.now(),
      this.pausedDurationMs,
    );
    this.game.events.emit("rpg-result", {
      score: Math.max(
        100,
        500 + 100 * (this.completedWaves - 1) - elapsed - this.mistakes * 5,
      ),
      elapsed,
      hits: this.hits,
      mistakes: this.mistakes,
      completedWaves: this.completedWaves,
      outcome,
      hp: this.playerHp,
    });
  }

  override update(_time: number, delta: number): void {
    if (this.interrupted) return;
    if (
      !this.finished &&
      !this.betweenWaves &&
      this.targetIndex === null &&
      !this.dialogueOpen
    ) {
      const seconds = Math.min(delta / 1000, 0.05);
      this.movePlayer(seconds);
      if (this.targetIndex === null) this.moveMonsters(seconds);
      const nextPrompt = this.prompt();
      if (nextPrompt !== this.lastPrompt) {
        this.lastPrompt = nextPrompt;
        this.game.events.emit("rpg-prompt", nextPrompt);
      }
    }
    if (
      this.targetIndex === null ||
      this.battleStage !== "typing" ||
      this.turnEndsAt === 0
    ) {
      return;
    }
    const remaining = remainingTurnMs(this.turnEndsAt, performance.now());
    if (remaining === 0) {
      this.endPlayerTurn();
    } else if (performance.now() - this.lastClock >= 100) {
      this.lastClock = performance.now();
      this.emitBattle();
    }
  }

  private pauseRun(): void {
    if (this.interrupted) return;
    this.interruptedAt = performance.now();
    if (this.turnEndsAt !== 0 && this.battleStage === "typing") {
      this.turnRemainingMs = remainingTurnMs(
        this.turnEndsAt,
        this.interruptedAt,
      );
      this.turnEndsAt = 0;
      this.emitBattle();
    }
    this.interrupted = true;
    this.time.paused = true;
    this.heldDirections.clear();
    this.playerVelocity = { x: 0, y: 0 };
    for (const monster of this.monsters) {
      monster.vx = 0;
      monster.vy = 0;
    }
  }

  private resumeRun(): void {
    if (!this.interrupted || document.hidden || !document.hasFocus()) return;
    const pauseMs = performance.now() - this.interruptedAt;
    this.pausedDurationMs += pauseMs;
    if (this.safeUntilAt > 0) this.safeUntilAt += pauseMs;
    for (const monster of this.monsters) {
      if (monster.nextDecisionAt > 0) monster.nextDecisionAt += pauseMs;
    }
    this.interrupted = false;
    this.interruptedAt = 0;
    this.time.paused = false;
    if (this.targetIndex !== null && this.battleStage === "typing") {
      this.game.events.emit("rpg-resume-input");
      this.emitBattle();
    }
  }

  private layout(): { size: number; left: number; top: number } {
    const size = Math.max(
      20,
      Math.floor(
        Math.min(
          (this.scale.width - 24) / COLS,
          (this.scale.height - 100) / ROWS,
        ),
      ),
    );
    return {
      size,
      left: Math.floor((this.scale.width - size * COLS) / 2),
      top: Math.max(25, Math.floor((this.scale.height - 70 - size * ROWS) / 2)),
    };
  }

  private center(x: number, y: number): { x: number; y: number } {
    const { size, left, top } = this.layout();
    return { x: left + (x + 0.5) * size, y: top + (y + 0.5) * size };
  }

  private draw(): void {
    this.children.removeAll(true);
    this.monsterVisuals.clear();
    const { size, left, top } = this.layout();
    const graphics = this.add.graphics();
    const appearance = this.look();
    const palette = FLOOR_PALETTES[appearance.floorIndex] ?? FLOOR_PALETTES[0];
    graphics.fillStyle(hex("ink"));
    graphics.fillRect(0, 0, this.scale.width, this.scale.height);

    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const tileX = left + x * size;
        const tileY = top + y * size;
        const edge = x === 0 || x === COLS - 1 || y === 0 || y === ROWS - 1;
        const marker = (x * 7 + y * 11 + appearance.tier * 3) % 9;
        graphics.fillStyle(
          (x + y + appearance.tier) % 2 ? palette.dark : palette.light,
        );
        graphics.fillRect(tileX, tileY, size, size);
        if (!edge && appearance.floorIndex === 0) {
          const pathCenter = 6 + Math.sin(y * 0.85 + appearance.tier) * 1.45;
          if (Math.abs(x - pathCenter) < 1.5) {
            graphics.fillStyle(hex("tan"), 0.55);
            graphics.fillRoundedRect(
              tileX + size * 0.03,
              tileY + size * 0.03,
              size * 0.94,
              size * 0.94,
              size * 0.18,
            );
          } else if (marker < 3) {
            graphics.lineStyle(Math.max(1, size * 0.025), palette.detail, 0.55);
            graphics.lineBetween(
              tileX + size * 0.4,
              tileY + size * 0.75,
              tileX + size * 0.35,
              tileY + size * 0.58,
            );
            graphics.lineBetween(
              tileX + size * 0.4,
              tileY + size * 0.75,
              tileX + size * 0.48,
              tileY + size * 0.54,
            );
          }
        } else if (!edge && appearance.floorIndex === 1) {
          graphics.lineStyle(Math.max(1, size * 0.025), palette.detail, 0.22);
          graphics.strokeRect(
            tileX + size * 0.08,
            tileY + size * 0.08,
            size * 0.84,
            size * 0.84,
          );
          if (marker < 3) {
            graphics.fillStyle(palette.edge, 0.82);
            graphics.fillTriangle(
              tileX + size * 0.34,
              tileY + size * 0.72,
              tileX + size * 0.51,
              tileY + size * 0.2,
              tileX + size * 0.65,
              tileY + size * 0.72,
            );
            graphics.lineStyle(Math.max(1, size * 0.025), palette.detail, 0.7);
            graphics.lineBetween(
              tileX + size * 0.51,
              tileY + size * 0.2,
              tileX + size * 0.51,
              tileY + size * 0.72,
            );
          }
        } else if (!edge && appearance.floorIndex === 2) {
          graphics.lineStyle(Math.max(1, size * 0.035), palette.dark, 0.7);
          graphics.lineBetween(
            tileX,
            tileY + size * 0.5,
            tileX + size,
            tileY + size * 0.5,
          );
          graphics.lineBetween(
            tileX + size * (y % 2 ? 0.25 : 0.75),
            tileY,
            tileX + size * (y % 2 ? 0.25 : 0.75),
            tileY + size * 0.5,
          );
          if (marker < 2) {
            graphics.lineStyle(Math.max(1, size * 0.04), palette.detail, 0.68);
            graphics.lineBetween(
              tileX + size * 0.3,
              tileY + size * 0.62,
              tileX + size * 0.48,
              tileY + size * 0.4,
            );
            graphics.lineBetween(
              tileX + size * 0.48,
              tileY + size * 0.4,
              tileX + size * 0.7,
              tileY + size * 0.54,
            );
          }
        } else if (!edge) {
          graphics.lineStyle(
            Math.max(1, size * 0.025),
            palette.detail,
            marker < 2 ? 0.62 : 0.15,
          );
          graphics.strokeCircle(
            tileX + size * 0.5,
            tileY + size * 0.5,
            size * 0.18,
          );
          if (marker < 2) {
            graphics.lineBetween(
              tileX + size * 0.5,
              tileY + size * 0.18,
              tileX + size * 0.5,
              tileY + size * 0.82,
            );
            graphics.lineBetween(
              tileX + size * 0.18,
              tileY + size * 0.5,
              tileX + size * 0.82,
              tileY + size * 0.5,
            );
          }
        }
        if (!edge && appearance.tier > 0 && marker === 4) {
          graphics.fillStyle(
            palette.detail,
            Math.min(0.65, 0.25 + appearance.tier * 0.1),
          );
          graphics.fillCircle(
            tileX + size * 0.78,
            tileY + size * 0.22,
            size * 0.045,
          );
        }
        if (edge) {
          const p = this.center(x, y);
          graphics.fillStyle(palette.edge);
          if (appearance.floorIndex === 0) {
            graphics.fillCircle(p.x, p.y + size * 0.06, size * 0.29);
            graphics.fillStyle(palette.detail, 0.56);
            graphics.fillCircle(p.x, p.y - size * 0.12, size * 0.22);
          } else if (appearance.floorIndex === 1) {
            graphics.fillTriangle(
              p.x - size * 0.3,
              p.y + size * 0.3,
              p.x,
              p.y - size * 0.37,
              p.x + size * 0.3,
              p.y + size * 0.3,
            );
            graphics.lineStyle(Math.max(1, size * 0.03), palette.detail, 0.62);
            graphics.lineBetween(p.x, p.y - size * 0.32, p.x, p.y + size * 0.2);
          } else if (appearance.floorIndex === 2) {
            graphics.fillRoundedRect(
              p.x - size * 0.27,
              p.y - size * 0.3,
              size * 0.54,
              size * 0.6,
              size * 0.07,
            );
            graphics.fillStyle(palette.detail, 0.58);
            graphics.fillTriangle(
              p.x - size * 0.1,
              p.y + size * 0.12,
              p.x,
              p.y - size * 0.23,
              p.x + size * 0.1,
              p.y + size * 0.12,
            );
          } else {
            graphics.fillRoundedRect(
              p.x - size * 0.28,
              p.y - size * 0.28,
              size * 0.56,
              size * 0.56,
              size * 0.08,
            );
            graphics.lineStyle(Math.max(1, size * 0.03), palette.detail, 0.58);
            graphics.strokeCircle(p.x, p.y, size * 0.15);
          }
        }
      }
    }

    if (appearance.floorIndex === 3) {
      const center = this.center(6, 4);
      graphics.lineStyle(Math.max(2, size * 0.04), palette.detail, 0.28);
      graphics.strokeCircle(center.x, center.y, size * 2.7);
      graphics.strokeCircle(center.x, center.y, size * 1.9);
    }

    const npc = this.center(1, 2);
    if (this.textures.exists("tappy-happy")) {
      // Tappy is the Guide
      this.add
        .image(npc.x, npc.y + size * 0.36, "tappy-happy")
        .setOrigin(0.5, 1)
        .setDisplaySize(size * 0.7, size * 0.72);
    } else {
      graphics.fillStyle(0x7f68ac);
      graphics.fillRoundedRect(
        npc.x - size * 0.18,
        npc.y - size * 0.15,
        size * 0.36,
        size * 0.48,
        4,
      );
    }
    this.label(npc.x, npc.y - size * 0.46, "Tappy", Math.max(11, size * 0.17));

    for (const monster of this.monsters) {
      if (monster.hp === 0) continue;
      const p = this.center(monster.x, monster.y);
      const visual = this.add.container(p.x, p.y);
      const isBoss = monster.boss === true;
      const key = monsterKey(monster.kind, appearance.floorIndex, isBoss);
      if (this.textures.exists(key)) {
        const s =
          size *
          (isBoss
            ? 1.6
            : monster.kind === "guardian" || monster.kind === "golem"
              ? 1
              : 0.9);
        const img = this.add
          .image(0, size * 0.04, key)
          .setDisplaySize(s, isBoss ? s * 1.125 : s);
        if (monster.kind === "ghost") img.setAlpha(0.8);
        visual.add(img);
        visual.add(
          this.label(
            0,
            -size * (isBoss ? 0.95 : 0.46),
            // a mimic looks like a plain chest until you bump it
            monster.kind === "mimic"
              ? "Treasure chest"
              : `${isBoss ? "👑 " : ""}${monster.name} ${monster.hp}/${monster.maxHp}`,
            Math.max(10, size * 0.14),
          ),
        );
        this.monsterVisuals.set(monster, visual);
        continue;
      }
      const body = this.add.graphics();
      const bodyColor = MONSTER_COLORS[monster.kind];
      body.fillStyle(bodyColor);
      body.fillRoundedRect(
        -size * 0.28,
        -size * 0.2,
        size * 0.56,
        size * 0.48,
        size * 0.16,
      );
      if (monster.kind !== "slime") {
        body.fillStyle(bodyColor);
        body.fillTriangle(
          -size * 0.23,
          -size * 0.11,
          -size * 0.25,
          -size * 0.42,
          -size * 0.04,
          -size * 0.18,
        );
        body.fillTriangle(
          size * 0.23,
          -size * 0.11,
          size * 0.25,
          -size * 0.42,
          size * 0.04,
          -size * 0.18,
        );
      }
      body.fillStyle(0xffffff);
      body.fillCircle(-size * 0.09, 0, size * 0.055);
      body.fillCircle(size * 0.09, 0, size * 0.055);
      body.fillStyle(0x172c2b);
      body.fillCircle(-size * 0.09, 0, size * 0.025);
      body.fillCircle(size * 0.09, 0, size * 0.025);
      visual.add(body);
      visual.add(
        this.label(
          0,
          -size * 0.41,
          `${monster.name} ${monster.hp}/${monster.maxHp}`,
          Math.max(9, size * 0.14),
        ),
      );
      this.monsterVisuals.set(monster, visual);
    }

    const p = this.center(this.player.x, this.player.y);
    this.playerVisual = this.add.container(p.x, p.y);
    const playerBody = this.add.graphics();
    // cape, tunic, belt and boots - the kid's avatar is the head
    playerBody.fillStyle(hex("red"));
    playerBody.fillTriangle(
      -size * 0.24,
      size * 0.44,
      size * 0.24,
      size * 0.44,
      0,
      -size * 0.02,
    );
    playerBody.fillStyle(hex("blue"));
    playerBody.fillRoundedRect(
      -size * 0.17,
      -size * 0.02,
      size * 0.34,
      size * 0.4,
      size * 0.08,
    );
    playerBody.fillStyle(hex("gold"));
    playerBody.fillRect(-size * 0.17, size * 0.2, size * 0.34, size * 0.05);
    playerBody.fillStyle(hex("brownDark"));
    playerBody.fillRoundedRect(
      -size * 0.15,
      size * 0.36,
      size * 0.12,
      size * 0.1,
      3,
    );
    playerBody.fillRoundedRect(
      size * 0.03,
      size * 0.36,
      size * 0.12,
      size * 0.1,
      3,
    );
    playerBody.fillStyle(hex("tan"));
    playerBody.fillCircle(0, -size * 0.16, size * 0.14);
    this.playerVisual.add(playerBody);
    this.emitPlayerPosition();
    this.lastPrompt = this.prompt();
    this.game.events.emit("rpg-prompt", this.lastPrompt);
    const defeated = this.monsters.filter((monster) => monster.hp === 0).length;
    this.game.events.emit(
      "rpg-objective",
      this.betweenWaves
        ? `Wave ${this.wave} cleared · Choose your next move`
        : this.isBossWave()
          ? `${appearance.name} · 👑 Boss · ❤ ${this.playerHp}/${playerMaxHp(this.mode)}`
          : `${this.mode === "fast" ? "Fast · " : ""}${appearance.name} · Wave ${this.wave}${this.area === null ? "" : `/${AREA_BOSS_WAVE - 1}`} · ❤ ${this.playerHp}/${playerMaxHp(this.mode)} · Monsters ${defeated}/${this.monsters.length}`,
    );
  }

  private emitPlayerPosition(): void {
    if (this.playerVisual === undefined) return;
    const { size } = this.layout();
    this.game.events.emit("rpg-player-position", {
      x: this.playerVisual.x,
      y: this.playerVisual.y - size * 0.16,
      size: Math.min(34, size * 0.42),
    });
  }

  private directionForKey(key: string): Direction | undefined {
    const directions: Record<string, Direction> = {
      ArrowUp: "up",
      ArrowDown: "down",
      ArrowLeft: "left",
      ArrowRight: "right",
      w: "up",
      s: "down",
      a: "left",
      d: "right",
    };
    return directions[key.toLowerCase()] ?? directions[key];
  }

  private approach(current: number, target: number, maxChange: number): number {
    return (
      current + Math.max(-maxChange, Math.min(maxChange, target - current))
    );
  }

  private nudge(direction: Direction): void {
    if (
      this.finished ||
      this.betweenWaves ||
      this.targetIndex !== null ||
      this.dialogueOpen
    ) {
      return;
    }
    const impulse = PLAYER_SPEED;
    if (direction === "left") this.playerVelocity.x = -impulse;
    if (direction === "right") this.playerVelocity.x = impulse;
    if (direction === "up") this.playerVelocity.y = -impulse;
    if (direction === "down") this.playerVelocity.y = impulse;
  }

  private encounterSafe(now = performance.now()): boolean {
    return encounterIsSafe(this.hasMoved, this.safeUntilAt, now);
  }

  private label(
    x: number,
    y: number,
    value: string,
    size: number,
  ): GameObjects.Text {
    return this.add
      .text(x, y, value, {
        fontFamily: KID_FONT,
        fontStyle: "bold",
        fontSize: `${size}px`,
        color: PALETTE.cream,
        stroke: PALETTE.ink,
        strokeThickness: 4,
      })
      .setOrigin(0.5);
  }

  private prompt(): string {
    if (this.betweenWaves) {
      return `Wave ${this.wave} cleared. Continue or leave with your reward.`;
    }
    if (Math.hypot(this.player.x - 1, this.player.y - 2) <= 1.2) {
      return "Press Enter to talk to the Guide.";
    }
    if (this.hasMoved && this.encounterSafe()) {
      return "Safe for a moment—move away from nearby monsters.";
    }
    return "Hold arrows or WASD to move. Monsters roam this floor.";
  }

  private movePlayer(seconds: number): void {
    const horizontal =
      Number(this.heldDirections.has("right")) -
      Number(this.heldDirections.has("left"));
    const vertical =
      Number(this.heldDirections.has("down")) -
      Number(this.heldDirections.has("up"));
    const length = Math.hypot(horizontal, vertical) || 1;
    const acceleration =
      horizontal === 0 && vertical === 0 ? PLAYER_DRAG : PLAYER_ACCELERATION;
    this.playerVelocity.x = this.approach(
      this.playerVelocity.x,
      (horizontal / length) * PLAYER_SPEED,
      acceleration * seconds,
    );
    this.playerVelocity.y = this.approach(
      this.playerVelocity.y,
      (vertical / length) * PLAYER_SPEED,
      acceleration * seconds,
    );
    const oldX = this.player.x;
    const oldY = this.player.y;
    this.player.x = Math.max(
      1,
      Math.min(COLS - 2, this.player.x + this.playerVelocity.x * seconds),
    );
    this.player.y = Math.max(
      1,
      Math.min(ROWS - 2, this.player.y + this.playerVelocity.y * seconds),
    );
    if (this.player.x === 1 || this.player.x === COLS - 2) {
      this.playerVelocity.x = 0;
    }
    if (this.player.y === 1 || this.player.y === ROWS - 2) {
      this.playerVelocity.y = 0;
    }
    const guideDistance = Math.hypot(this.player.x - 1, this.player.y - 2);
    if (guideDistance < 0.42) {
      const angle = Math.atan2(this.player.y - 2, this.player.x - 1);
      this.player.x = Math.max(1, 1 + Math.cos(angle) * 0.42);
      this.player.y = 2 + Math.sin(angle) * 0.42;
      this.playerVelocity = { x: 0, y: 0 };
    }
    if (this.player.x === oldX && this.player.y === oldY) return;
    if (!this.hasMoved) {
      this.hasMoved = true;
      this.safeUntilAt = performance.now() + START_SAFETY_MS;
    }
    const visual = this.playerVisual;
    if (visual !== undefined) {
      const position = this.center(this.player.x, this.player.y);
      visual.setPosition(position.x, position.y);
      this.emitPlayerPosition();
    }
    const target = this.encounterSafe()
      ? -1
      : this.monsters.findIndex(
          (monster) =>
            monster.hp > 0 &&
            Math.hypot(monster.x - this.player.x, monster.y - this.player.y) <
              ENCOUNTER_DISTANCE,
        );
    if (target >= 0) {
      this.beginBattle(target);
    }
  }

  private attack(): void {
    if (
      this.targetIndex === null ||
      this.finished ||
      this.battleStage !== "typing" ||
      this.turnEndsAt === 0
    ) {
      return;
    }
    this.turnWords++;
    this.hits++;
    this.wordCursor++;
    this.game.events.emit("rpg-word-hit");
    this.emitBattle();
  }

  private beginBattle(index: number): void {
    if (
      this.targetIndex !== null ||
      this.finished ||
      this.betweenWaves ||
      this.encounterSafe()
    ) {
      return;
    }
    this.targetIndex = index;
    this.heldDirections.clear();
    this.playerVelocity = { x: 0, y: 0 };
    for (const monster of this.monsters) {
      monster.vx = 0;
      monster.vy = 0;
    }
    // the battle itself runs in the modal (BattleScreen); typing turns here
    // stay idle until it reports back with "rpg-battle-end"
    this.battleStage = "enemy";
    this.turnEndsAt = 0;
    this.game.events.emit("rpg-dialogue", null);
    const monster = this.monsters[index];
    if (monster === undefined) return;
    this.game.events.emit("rpg-encounter", {
      name: monster.name,
      kind: monster.kind,
      wave: this.diffWave(),
      floorIndex: this.look().floorIndex,
      hp: monster.hp,
      maxHp: monster.maxHp,
      attack: monster.attack,
      boss: monster.boss === true,
      playerHp: this.playerHp,
    });
  }

  /** The modal's battle finished. */
  private onBattleEnd(r: {
    won: boolean;
    heroHp: number;
    hits: number;
    mistakes: number;
  }): void {
    if (this.targetIndex === null || this.finished) return;
    const monster = this.monsters[this.targetIndex];
    if (monster === undefined) return;
    this.hits += r.hits;
    this.mistakes += r.mistakes;
    this.playerHp = Math.max(0, Math.round(r.heroHp));
    if (!r.won) {
      this.draw();
      this.endRun("defeated");
      return;
    }
    monster.hp = 0;
    this.afterMonsterDefeated();
  }

  private emitBattle(message?: string): void {
    const monster =
      this.targetIndex === null ? undefined : this.monsters[this.targetIndex];
    if (monster === undefined) return;
    this.game.events.emit("rpg-battle", {
      wave: this.wave,
      name: monster.name,
      kind: monster.kind,
      word: this.words[this.wordCursor % this.words.length],
      hp: monster.hp,
      maxHp: monster.maxHp,
      playerHp: this.playerHp,
      stage: this.battleStage,
      ready: this.turnEndsAt !== 0,
      seconds: Math.ceil(
        Math.max(
          0,
          this.turnEndsAt === 0
            ? this.turnRemainingMs
            : this.turnEndsAt - performance.now(),
        ) / 1000,
      ),
      turnSeconds: turnSecondsForWave(this.diffWave(), this.mode),
      wordsTyped: this.turnWords,
      mistakesThisTurn: this.turnMistakes,
      turn: this.turnNumber,
      message,
    });
  }

  private endPlayerTurn(): void {
    if (this.targetIndex === null || this.battleStage !== "typing") return;
    const monster = this.monsters[this.targetIndex];
    if (monster === undefined) return;
    this.battleStage = "enemy";
    const damage = turnDamage(this.turnWords, this.turnMistakes);
    monster.hp = Math.max(0, monster.hp - damage);
    this.game.events.emit("rpg-turn-hit", damage);
    this.emitBattle(
      monster.hp === 0
        ? `You dealt ${damage} damage! ${monster.name} is defeated!`
        : `You dealt ${damage} damage! ${monster.name} is winding up…`,
    );
    this.draw();
    if (monster.hp === 0) {
      this.time.delayedCall(1100, () => this.afterMonsterDefeated());
      return;
    }
    this.time.delayedCall(1200, () => {
      this.enemyTurn(monster);
    });
  }

  /** A monster is down: back to the map (or the wave is cleared). */
  private afterMonsterDefeated(): void {
    this.targetIndex = null;
    this.safeUntilAt = performance.now() + POST_BATTLE_SAFETY_MS;
    this.game.events.emit("rpg-battle", null);
    if (this.monsters.every((next) => next.hp === 0)) {
      this.completedWaves = this.wave;
      if (this.isBossWave()) {
        // the area's boss is down: the area is cleared
        this.draw();
        this.endRun("cleared");
        return;
      }
      this.betweenWaves = true;
      this.heldDirections.clear();
      this.playerVelocity = { x: 0, y: 0 };
      this.game.events.emit("rpg-wave-clear", {
        wave: this.wave,
        hp: this.playerHp,
        nextTurnSeconds: turnSecondsForWave(
          this.diffWave(this.wave + 1),
          this.mode,
        ),
        nextMonsterCount: this.monsterCount(this.wave + 1),
        nextFloorName:
          this.isBossWave(this.wave + 1) && this.area !== null
            ? `👑 ${AREAS[this.area]?.boss.name ?? "Boss"}`
            : this.look(this.wave + 1).name,
        area: this.area,
      });
    }
    this.draw();
  }

  /** Old in-scene typing turn: the monster hits back. */
  private enemyTurn(monster: Monster): void {
    if (this.targetIndex === null || this.finished) return;
    this.playerHp = Math.max(0, this.playerHp - monster.attack);
    this.game.events.emit("rpg-enemy-hit", monster.attack);
    this.emitBattle(`${monster.name} hit you for ${monster.attack}!`);
    this.draw();
    if (this.playerHp === 0) {
      this.time.delayedCall(900, () => this.endRun("defeated"));
    } else {
      this.time.delayedCall(900, () => {
        if (this.finished) return;
        this.battleStage = "typing";
        this.turnWords = 0;
        this.turnNumber++;
        this.turnMistakes = 0;
        this.turnEndsAt = 0;
        this.turnRemainingMs = this.turnMs();
        this.emitBattle();
      });
    }
  }

  private chooseMonsterDestination(monster: Monster): void {
    for (let attempt = 0; attempt < 12; attempt++) {
      const x = 1 + Math.random() * (COLS - 3);
      const y = 1 + Math.random() * (ROWS - 3);
      if (Math.hypot(x - 1, y - 2) < 0.8) {
        continue;
      }
      monster.destinationX = x;
      monster.destinationY = y;
      break;
    }
    monster.nextDecisionAt = performance.now() + 1800 + Math.random() * 2200;
  }

  private moveMonsters(seconds: number): void {
    const now = performance.now();
    const safe = this.encounterSafe(now);
    for (let index = 0; index < this.monsters.length; index++) {
      const monster = this.monsters[index];
      if (monster === undefined || monster.hp === 0) continue;
      // chests (mimics) and bosses wait in their spot
      if (monster.kind === "mimic" || monster.boss === true) continue;
      const playerDistance = Math.hypot(
        monster.x - this.player.x,
        monster.y - this.player.y,
      );
      if (
        now >= monster.nextDecisionAt ||
        Math.hypot(
          monster.x - monster.destinationX,
          monster.y - monster.destinationY,
        ) < 0.25
      ) {
        this.chooseMonsterDestination(monster);
      }
      const fleeing = safe && playerDistance < SAFE_DISTANCE + 0.5;
      const isImp = monster.kind === "imp";
      const isGuardian = monster.kind === "guardian";
      const aggroRange = isImp ? 3.2 : isGuardian ? 1.7 : 2.4;
      const chasing = !safe && playerDistance < aggroRange;
      const awayX =
        playerDistance > 0
          ? (monster.x - this.player.x) / playerDistance
          : index % 2 === 0
            ? 1
            : -1;
      const awayY =
        playerDistance > 0 ? (monster.y - this.player.y) / playerDistance : 0;
      const destinationX = fleeing
        ? monster.x + awayX * 2
        : chasing
          ? this.player.x
          : monster.destinationX;
      const destinationY = fleeing
        ? monster.y + awayY * 2
        : chasing
          ? this.player.y
          : monster.destinationY;
      const distance = Math.hypot(
        destinationX - monster.x,
        destinationY - monster.y,
      );
      const typeSpeed = isImp ? 1.25 : isGuardian ? 0.85 : 1;
      const speed = MONSTER_SPEED * typeSpeed * (chasing ? 1.2 : 1);
      const targetVx =
        distance < 0.15 ? 0 : ((destinationX - monster.x) / distance) * speed;
      const targetVy =
        distance < 0.15 ? 0 : ((destinationY - monster.y) / distance) * speed;
      monster.vx = this.approach(
        monster.vx,
        targetVx,
        MONSTER_ACCELERATION * seconds,
      );
      monster.vy = this.approach(
        monster.vy,
        targetVy,
        MONSTER_ACCELERATION * seconds,
      );
      const x = Math.max(
        1,
        Math.min(COLS - 2, monster.x + monster.vx * seconds),
      );
      const y = Math.max(
        1,
        Math.min(ROWS - 2, monster.y + monster.vy * seconds),
      );
      const blocked =
        Math.hypot(x - 1, y - 2) < 0.55 ||
        (safe &&
          !canMoveNearPlayerDuringSafety(
            playerDistance,
            Math.hypot(x - this.player.x, y - this.player.y),
            SAFE_DISTANCE,
          )) ||
        this.monsters.some(
          (other) =>
            other !== monster &&
            other.hp > 0 &&
            Math.hypot(x - other.x, y - other.y) < 0.54,
        );
      if (blocked) {
        monster.vx = 0;
        monster.vy = 0;
        monster.nextDecisionAt = 0;
        continue;
      }
      monster.x = x;
      monster.y = y;
      const visual = this.monsterVisuals.get(monster);
      if (visual !== undefined) {
        const position = this.center(x, y);
        visual.setPosition(position.x, position.y);
      }
      if (
        !safe &&
        Math.hypot(x - this.player.x, y - this.player.y) < ENCOUNTER_DISTANCE
      ) {
        this.beginBattle(index);
        return;
      }
    }
  }

  private interact(): void {
    if (
      this.finished ||
      this.betweenWaves ||
      this.targetIndex !== null ||
      this.dialogueOpen
    ) {
      return;
    }
    if (Math.hypot(this.player.x - 1, this.player.y - 2) <= 1.2) {
      this.dialogueOpen = true;
      this.heldDirections.clear();
      this.playerVelocity = { x: 0, y: 0 };
      this.game.events.emit(
        "rpg-dialogue",
        `Defeat every monster to clear a wave. You have ${playerMaxHp(this.mode)} HP with no recovery. ${this.mode === "fast" ? "Every typing turn is 8 seconds." : "Typing turns start at 20 seconds and shrink to 8 seconds by wave 7."} Continue or leave after each wave.`,
      );
      return;
    }
  }

  /** Page-wide listeners: these must never outlive the scene. */
  private removeDomListeners(): void {
    if (this.keydownHandler !== undefined) {
      document.removeEventListener("keydown", this.keydownHandler);
    }
    if (this.keyupHandler !== undefined) {
      document.removeEventListener("keyup", this.keyupHandler);
    }
    if (this.windowBlurHandler !== undefined) {
      window.removeEventListener("blur", this.windowBlurHandler);
    }
    if (this.windowFocusHandler !== undefined) {
      window.removeEventListener("focus", this.windowFocusHandler);
    }
    if (this.visibilityHandler !== undefined) {
      document.removeEventListener("visibilitychange", this.visibilityHandler);
    }
  }

  private shutdown(): void {
    this.removeDomListeners();
    if (this.resizeHandler !== undefined) {
      this.scale.off("resize", this.resizeHandler);
    }
    if (this.moveStartHandler !== undefined) {
      this.game.events.off("rpg-move-start", this.moveStartHandler);
    }
    if (this.moveStopHandler !== undefined) {
      this.game.events.off("rpg-move-stop", this.moveStopHandler);
    }
    if (this.nudgeHandler !== undefined) {
      this.game.events.off("rpg-nudge", this.nudgeHandler);
    }
    this.game.events.off("rpg-interact", this.interact, this);
    this.game.events.off("rpg-continue", this.continueWave, this);
    this.game.events.off("rpg-battle-end", this.onBattleEnd, this);
    this.game.events.off("rpg-leave", this.endRun, this);
    if (this.attackHandler !== undefined) {
      this.game.events.off("rpg-attack", this.attackHandler);
    }
    if (this.missHandler !== undefined) {
      this.game.events.off("rpg-miss", this.missHandler);
    }
    if (this.focusHandler !== undefined) {
      this.game.events.off("rpg-input-focus", this.focusHandler);
    }
    if (this.blurHandler !== undefined) {
      this.game.events.off("rpg-input-blur", this.blurHandler);
    }
    if (this.closeDialogueHandler !== undefined) {
      this.game.events.off("rpg-close-dialogue", this.closeDialogueHandler);
    }
  }
}
