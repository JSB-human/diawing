import * as THREE from 'three';
import { DailyMission } from './missions';

export type GameMode = 'dogfight' | 'team' | 'quest' | 'online' | 'tutorial';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export type MapId = 'tropical' | 'normandy' | 'toyroom';

export type TeamSide = 'blue' | 'red';

export type AircraftClass = 'prop' | 'jet';

export type SecondaryWeaponType = 'homing' | 'triple' | 'mine' | 'nuke';

export type SkinId = 'default' | 'gold' | 'pink' | 'camo' | 'black';

export interface PlaneCustomization {
  skin: SkinId;
  catEars: boolean;
  sharkMouth: boolean;
}

export interface MapSpec {
  id: MapId;
  name: string;
  subtitle: string;
  badge: string;
  description: string;
}

export interface AircraftSpec {
  id: string;
  name: string;
  koreanName: string;
  tier: number;
  aircraftClass: AircraftClass;
  tree: 'agility' | 'firepower' | 'balanced';
  cost: number;
  description: string;
  primaryColor: number;
  secondaryColor: number;
  accentColor: number;
  wingStyle: 'straight' | 'biplane' | 'elliptical' | 'swept' | 'swing' | 'delta' | 'stealth' | 'flyingwing';
  maxHp: number;
  cruiseSpeed: number;
  boostSpeed: number;
  turnRate: number;
  fireRate: number;
  mgDamage: number;
  maxMissiles: number;
  rollCooldown: number;
  statSpeed: number;
  statAgility: number;
  statArmor: number;
  statFirepower: number;
}

export interface RankInfo {
  title: string;
  badge: string;
  minExp: number;
  color: string;
}

export interface UpgradeLevels {
  engine: number; // 0..4
  armor: number;  // 0..4
  weapon: number; // 0..4
}

export interface SaveData {
  userId: string;
  wingMoney: number;
  exp: number;
  totalKills: number;
  totalBalloonsPopped: number;
  bestScore: number;
  unlockedAircraftIds: string[];
  selectedAircraftId: string;
  selectedMapId: MapId;
  skin: SkinId;
  catEars: boolean;
  sharkMouth: boolean;
  upgrades: UpgradeLevels;
  mouseSensitivity: number;
  invertY: boolean;
  graphicsQuality: GraphicsQuality;
  bgmVolume: number;
  sfxVolume: number;
  showFps: boolean;
  voiceAnnouncer: boolean;
  missionDateKey: string;
  dailyMissions: DailyMission[];
  unlockedAchievements: string[];
  tutorialDone: boolean;
  nickname: string;
  roomCode: string;
  bestDogfightKills: number;
  bestQuestWave: number;
  soundEnabled: boolean;
}

export interface TargetIndicator {
  id: string;
  name: string;
  screenX: number;
  screenY: number;
  inFront: boolean;
  onScreen: boolean;
  distance: number;
  hpRatio: number;
  isBoss: boolean;
  isAlly: boolean;
  isPlayer: boolean;
  isLocked: boolean;
  leadX?: number;
  leadY?: number;
}

export interface RadarBlip {
  x: number;
  z: number;
  isBoss: boolean;
  isPickup: boolean;
  color: string;
}

export interface KillFeedItem {
  id: number;
  text: string;
  color: string;
  timeLeft: number;
}

export interface FloatingDamage {
  id: number;
  text: string;
  screenX: number;
  screenY: number;
  color: string;
  opacity: number;
  crit: boolean;
}

export interface HUDState {
  mode: GameMode;
  mapId: MapId;
  hp: number;
  maxHp: number;
  boost: number;
  isBoosting: boolean;
  isVerticalBoosting: boolean;
  isRolling: boolean;
  rollCooldownRatio: number;
  speedKmh: number;
  altitude: number;
  secondaryWeapon: SecondaryWeaponType;
  homingAmmo: number;
  tripleAmmo: number;
  mineAmmo: number;
  nukeAmmo: number;
  cameraMode: 'third' | 'cockpit';
  score: number;
  kills: number;
  deaths: number;
  targetKills: number;
  blueScore: number;
  redScore: number;
  onlinePlayersCount: number;
  onlineRoomCode: string;
  onlineConnected: boolean;
  timeRemaining: number;
  wave: number;
  enemiesAlive: number;
  bossName: string | null;
  bossHpRatio: number;
  bossTurretsAlive: number;
  mouseNormX: number;
  mouseNormY: number;
  lockProgress: number;
  lockedTargetId: string | null;
  hitMarkerTimer: number;
  damageFlashTimer: number;
  comboCount: number;
  comboBanner: string | null;
  bankRad: number;
  pitchRad: number;
  nearestEnemyAngleRad: number | null;
  floatingDamages: FloatingDamage[];
  tutorialPrompt: string | null;
  fps: number;
  showFps: boolean;
  warningText: string | null;
  targets: TargetIndicator[];
  radarBlips: RadarBlip[];
  killFeed: KillFeedItem[];
  paused: boolean;
}

export interface MatchResult {
  mode: GameMode;
  mapId: MapId;
  victory: boolean;
  kills: number;
  deaths: number;
  score: number;
  blueScore?: number;
  redScore?: number;
  waveReached: number;
  bossDefeated: boolean;
  wingMoneyEarned: number;
  expEarned: number;
  durationSec: number;
}

export interface AircraftMeshBundle {
  root: THREE.Group;
  propeller?: THREE.Object3D;
  afterburners: THREE.Mesh[];
  swingWings?: { left: THREE.Object3D; right: THREE.Object3D };
  wingtipLeft: THREE.Vector3;
  wingtipRight: THREE.Vector3;
}
