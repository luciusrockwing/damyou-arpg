export type GameMode = 'title' | 'playing' | 'paused' | 'victory' | 'gameover';

export type ModalKind = 'none' | 'inventory' | 'settings' | 'victory';

export type TimePhase = 'day' | 'sunset' | 'night';

export type PlayerActionKind =
  | 'idle'
  | 'move'
  | 'quick_cut'
  | 'heavy_strike'
  | 'dodge'
  | 'block'
  | 'parry'
  | 'heal'
  | 'staggered'
  | 'ko';

export type BossActionKind =
  | 'idle'
  | 'stalk'
  | 'windup_sweep'
  | 'active_sweep'
  | 'recover_sweep'
  | 'windup_slam'
  | 'active_slam'
  | 'recover_slam'
  | 'staggered'
  | 'ko';

export type BufferedActionType = 'quick_cut' | 'heavy_strike' | 'dodge' | 'parry' | 'heal';

export interface BufferedAction {
  type: BufferedActionType;
  ttl: number;
  dirX: number;
  dirZ: number;
}

export type EquipSlot = 'weapon' | 'shield' | 'helm' | 'armor' | 'boots' | 'cloak' | 'ring';

export interface ItemBonuses {
  quickCutBonus?: number;
  heavyStrikeBonus?: number;
  maxHpBonus?: number;
  staminaRegenBonus?: number;
  armorReduction?: number;
  blockMitigation?: number;
}

export interface ItemDef {
  id: string;
  name: string;
  category: 'equipment' | 'supplies';
  slot?: EquipSlot;
  rarity: 'Common' | 'Relic';
  description: string;
  loreNote: string;
  icon: string;
  bonuses: ItemBonuses;
}

export interface SatchelEntry {
  itemId: string;
  qty: number;
}

export interface InventoryState {
  equipped: Partial<Record<EquipSlot, string>>;
  satchel: SatchelEntry[];
  essence: number;
  selectedItemId: string;
  filter: 'all' | 'equipment' | 'supplies';
}

export interface DerivedStats {
  maxHp: number;
  quickCutDamage: number;
  heavyStrikeDamage: number;
  staminaRegenPerSec: number;
  armorReduction: number;
  blockMitigation: number;
}

export type QualityPreset = 'low' | 'medium' | 'high';
export type ShadowQuality = 'off' | 'low' | 'high';
export type CameraPreset = 'balanced' | 'commanding';
export type TouchControlsMode = 'auto' | 'on' | 'off';

export interface SettingsState {
  qualityPreset: QualityPreset;
  renderScale: 0.75 | 1.0 | 1.25 | 1.5;
  shadowQuality: ShadowQuality;
  worldDetail: QualityPreset;
  contactShadows: boolean;
  soundEnabled: boolean;
  masterVolume: number;
  autoCycleTime: boolean;
  cameraPreset: CameraPreset;
  touchControls: TouchControlsMode;
}

export interface PlayerState {
  x: number;
  z: number;
  vx: number;
  vz: number;
  facingX: number;
  facingZ: number;
  radius: number;
  hp: number;
  maxHp: number;
  ghostHp: number;
  stamina: number;
  maxStamina: number;
  staminaDelay: number;
  sunflasks: number;
  maxSunflasks: number;
  action: PlayerActionKind;
  actionTimer: number;
  actionDuration: number;
  attackHitApplied: boolean;
  invulnerable: boolean;
  parryWindowActive: boolean;
  dodgeDirX: number;
  dodgeDirZ: number;
  hitFlashTimer: number;
  distanceMoved: number;
}

export interface BossState {
  id: string;
  name: string;
  x: number;
  z: number;
  vx: number;
  vz: number;
  facingX: number;
  facingZ: number;
  radius: number;
  hp: number;
  maxHp: number;
  ghostHp: number;
  action: BossActionKind;
  actionTimer: number;
  actionDuration: number;
  attackHitApplied: boolean;
  phase2: boolean;
  attackCooldown: number;
  comboToggle: number;
  hitFlashTimer: number;
  distanceMoved: number;
  alive: boolean;
}

export interface QuestState {
  shrineLit: boolean;
  sentinelSlain: boolean;
  altarClaimed: boolean;
}

export type SimEventType =
  | 'swing_light'
  | 'swing_heavy'
  | 'hit_enemy'
  | 'hit_player'
  | 'parry_success'
  | 'block_deflect'
  | 'dodge_whoosh'
  | 'heal'
  | 'shrine_rest'
  | 'altar_claim'
  | 'boss_telegraph'
  | 'boss_slam_impact'
  | 'boss_ko'
  | 'player_ko';

export interface SimEvent {
  type: SimEventType;
  x: number;
  z: number;
  amount?: number;
}

export interface SimInput {
  moveX: number;
  moveZ: number;
  blockHeld: boolean;
  bufferedAction: BufferedAction | null;
  interactPressed: boolean;
}

export interface SimRunStats {
  elapsedTime: number;
  hitsLanded: number;
  parriesLanded: number;
  damageTaken: number;
  dodgesUsed: number;
}

export interface SimWorld {
  mode: GameMode;
  modal: ModalKind;
  player: PlayerState;
  boss: BossState;
  inventory: InventoryState;
  settings: SettingsState;
  quest: QuestState;
  dayTime: number; // 0..1 continuous cycle
  accumulator: number;
  hitstopTimer: number;
  trauma: number;
  koBeatTimer: number;
  stats: SimRunStats;
  events: SimEvent[];
}
