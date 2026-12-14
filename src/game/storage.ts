import { createDefaultDailyMissions, getTodayKey } from './missions';
import { MapSpec, SaveData } from './types';

export const MAP_LIST: MapSpec[] = [
  {
    id: 'tropical',
    name: '열대 하늘섬',
    subtitle: 'Tropical Sky Island',
    badge: '🏝️',
    description: '무지개와 등대, 풍차, 열기구가 떠다니는 밝고 상쾌한 골드윙 클래식 맵',
  },
  {
    id: 'normandy',
    name: '노르망디 해변',
    subtitle: 'WW2 Normandy 1944',
    badge: '⚓',
    description: '2차 세계대전 노르망디 상륙작전! 해안 벙커, 상륙정, 전함, 저지 기구 상공의 격전',
  },
  {
    id: 'toyroom',
    name: '아기 장난감 방',
    subtitle: 'Cute Kids Toy Room',
    badge: '🧸',
    description: '거대한 곰인형, 나무 블록 탑, 레고, 기차, 풍선 사이를 누비는 귀여운 미니어처 공중전!',
  },
];

const STORAGE_KEY = 'diawing_save_v2';

const DEFAULT_SAVE: SaveData = {
  userId: '',
  wingMoney: 1000,
  exp: 0,
  totalKills: 0,
  totalBalloonsPopped: 0,
  bestScore: 0,
  unlockedAircraftIds: ['rookie-biplane', 'mustang-sd'],
  selectedAircraftId: 'rookie-biplane',
  selectedMapId: 'tropical',
  skin: 'default',
  catEars: false,
  sharkMouth: false,
  upgrades: { engine: 0, armor: 0, weapon: 0 },
  mouseSensitivity: 1.0,
  invertY: false,
  graphicsQuality: 'high',
  bgmVolume: 0.65,
  sfxVolume: 0.85,
  showFps: false,
  voiceAnnouncer: true,
  missionDateKey: getTodayKey(),
  dailyMissions: createDefaultDailyMissions(),
  unlockedAchievements: [],
  tutorialDone: false,
  nickname: `파일럿${Math.floor(100 + Math.random() * 899)}`,
  roomCode: 'SKY-1',
  bestDogfightKills: 0,
  bestQuestWave: 0,
  soundEnabled: true,
};

export function loadSaveData(): SaveData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const today = getTodayKey();
    if (!raw) {
      return {
        ...DEFAULT_SAVE,
        unlockedAircraftIds: [...DEFAULT_SAVE.unlockedAircraftIds],
        dailyMissions: createDefaultDailyMissions(),
      };
    }
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const sameDay = parsed.missionDateKey === today && Array.isArray(parsed.dailyMissions) && parsed.dailyMissions.length > 0;
    return {
      userId: parsed.userId ?? '',
      wingMoney: typeof parsed.wingMoney === 'number' ? parsed.wingMoney : DEFAULT_SAVE.wingMoney,
      exp: typeof parsed.exp === 'number' ? parsed.exp : DEFAULT_SAVE.exp,
      totalKills: parsed.totalKills ?? 0,
      totalBalloonsPopped: parsed.totalBalloonsPopped ?? 0,
      bestScore: parsed.bestScore ?? 0,
      unlockedAircraftIds:
        Array.isArray(parsed.unlockedAircraftIds) && parsed.unlockedAircraftIds.length > 0
          ? parsed.unlockedAircraftIds
          : [...DEFAULT_SAVE.unlockedAircraftIds],
      selectedAircraftId: parsed.selectedAircraftId ?? DEFAULT_SAVE.selectedAircraftId,
      selectedMapId: parsed.selectedMapId ?? DEFAULT_SAVE.selectedMapId,
      skin: parsed.skin ?? DEFAULT_SAVE.skin,
      catEars: parsed.catEars ?? DEFAULT_SAVE.catEars,
      sharkMouth: parsed.sharkMouth ?? DEFAULT_SAVE.sharkMouth,
      upgrades: {
        engine: parsed.upgrades?.engine ?? 0,
        armor: parsed.upgrades?.armor ?? 0,
        weapon: parsed.upgrades?.weapon ?? 0,
      },
      mouseSensitivity: typeof parsed.mouseSensitivity === 'number' ? parsed.mouseSensitivity : 1.0,
      invertY: Boolean(parsed.invertY),
      graphicsQuality: parsed.graphicsQuality ?? 'high',
      bgmVolume: typeof parsed.bgmVolume === 'number' ? parsed.bgmVolume : 0.65,
      sfxVolume: typeof parsed.sfxVolume === 'number' ? parsed.sfxVolume : 0.85,
      showFps: Boolean(parsed.showFps),
      voiceAnnouncer: parsed.voiceAnnouncer ?? true,
      missionDateKey: today,
      dailyMissions: sameDay ? parsed.dailyMissions! : createDefaultDailyMissions(),
      unlockedAchievements: Array.isArray(parsed.unlockedAchievements) ? parsed.unlockedAchievements : [],
      tutorialDone: Boolean(parsed.tutorialDone),
      nickname: parsed.nickname ?? DEFAULT_SAVE.nickname,
      roomCode: parsed.roomCode ?? DEFAULT_SAVE.roomCode,
      bestDogfightKills: parsed.bestDogfightKills ?? 0,
      bestQuestWave: parsed.bestQuestWave ?? 0,
      soundEnabled: parsed.soundEnabled ?? true,
    };
  } catch {
    return {
      ...DEFAULT_SAVE,
      unlockedAircraftIds: [...DEFAULT_SAVE.unlockedAircraftIds],
      dailyMissions: createDefaultDailyMissions(),
    };
  }
}

export function saveGameData(data: SaveData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}
