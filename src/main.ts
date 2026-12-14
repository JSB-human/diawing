import { AIRCRAFT_LIST, getAircraftById } from './game/aircraftData';
import { fetchLeaderboard, fetchOpenRooms, loginPilot, syncProfileToServer } from './game/api';
import { SoundEngine } from './game/audio';
import { DiaWingEngine } from './game/engine';
import { ACHIEVEMENTS } from './game/missions';
import { loadSaveData, saveGameData } from './game/storage';
import { GameMode, MatchResult } from './game/types';
import { HangarUI } from './ui/hangar';
import { HUDRenderer } from './ui/hud';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const hudLayer = document.getElementById('hud-layer') as HTMLElement;
const hangarLayer = document.getElementById('hangar-layer') as HTMLElement;
const resultLayer = document.getElementById('result-layer') as HTMLElement;

const saveData = loadSaveData();
const sound = new SoundEngine();
sound.setEnabled(saveData.soundEnabled);
sound.setAudioSettings(saveData.bgmVolume, saveData.sfxVolume, saveData.voiceAnnouncer);

let currentMode: GameMode = 'dogfight';

const getCustom = () => ({
  skin: saveData.skin,
  catEars: saveData.catEars,
  sharkMouth: saveData.sharkMouth,
});

function grantAchievement(id: string): void {
  if (saveData.unlockedAchievements.includes(id)) return;
  const def = ACHIEVEMENTS.find((a) => a.id === id);
  if (!def) return;
  saveData.unlockedAchievements.push(id);
  saveData.wingMoney += def.rewardMoney;
  saveGameData(saveData);
  sound.playVictory();
}

function advanceMission(missionId: string, amount = 1): void {
  const m = saveData.dailyMissions.find((x) => x.id === missionId);
  if (!m || m.claimed) return;
  m.progress = Math.min(m.target, m.progress + amount);
  saveGameData(saveData);
}

const hudRenderer = new HUDRenderer(
  hudLayer,
  () => engine.togglePause(),
  () => returnToHangar()
);

const hangarUI = new HangarUI(hangarLayer, resultLayer, {
  onSelectAircraft: (id) => {
    if (!saveData.unlockedAircraftIds.includes(id)) return;
    saveData.selectedAircraftId = id;
    saveGameData(saveData);
    engine.rebuildHangarPreview(id, getCustom());
    hangarUI.renderHangar(saveData);
  },
  onPreviewAircraft: (id) => {
    engine.rebuildHangarPreview(id, getCustom());
  },
  onBuyAircraft: (id) => {
    const spec = getAircraftById(id);
    if (saveData.unlockedAircraftIds.includes(id)) return;
    if (saveData.wingMoney < spec.cost) return;
    saveData.wingMoney -= spec.cost;
    saveData.unlockedAircraftIds.push(id);
    saveData.selectedAircraftId = id;
    if (saveData.unlockedAircraftIds.length >= 4) grantAchievement('collector');
    saveGameData(saveData);
    syncProfileToServer(saveData);
    sound.playPickup();
    engine.rebuildHangarPreview(id, getCustom());
    hangarUI.renderHangar(saveData);
  },
  onUnlockAll: () => {
    saveData.unlockedAircraftIds = AIRCRAFT_LIST.map((a) => a.id);
    grantAchievement('collector');
    saveGameData(saveData);
    sound.playVictory();
    hangarUI.renderHangar(saveData);
  },
  onSelectMap: (mapId) => {
    saveData.selectedMapId = mapId;
    saveGameData(saveData);
    engine.setMap(mapId);
    engine.setLobbyMap(mapId);
    hangarUI.renderHangar(saveData);
  },
  onSelectSkin: (skin) => {
    saveData.skin = skin;
    saveGameData(saveData);
    engine.rebuildHangarPreview(saveData.selectedAircraftId, getCustom());
    hangarUI.renderHangar(saveData);
  },
  onToggleCatEars: () => {
    saveData.catEars = !saveData.catEars;
    saveGameData(saveData);
    sound.playPickup();
    engine.rebuildHangarPreview(saveData.selectedAircraftId, getCustom());
    hangarUI.renderHangar(saveData);
  },
  onToggleSharkMouth: () => {
    saveData.sharkMouth = !saveData.sharkMouth;
    saveGameData(saveData);
    sound.playPickup();
    engine.rebuildHangarPreview(saveData.selectedAircraftId, getCustom());
    hangarUI.renderHangar(saveData);
  },
  onUpgradeStat: (stat) => {
    const lv = saveData.upgrades[stat];
    if (lv >= 4) return;
    const cost = 200 + lv * 180;
    if (saveData.wingMoney < cost) return;
    saveData.wingMoney -= cost;
    saveData.upgrades[stat] = lv + 1;
    saveGameData(saveData);
    syncProfileToServer(saveData);
    sound.playPickup();
    hangarUI.renderHangar(saveData);
  },
  onUpdateFlightSettings: (sensitivity, invertY) => {
    saveData.mouseSensitivity = sensitivity;
    saveData.invertY = invertY;
    saveGameData(saveData);
    engine.setFlightSettings(sensitivity, invertY);
    hangarUI.renderHangar(saveData);
  },
  onUpdateSystemSettings: (opts) => {
    saveData.graphicsQuality = opts.graphicsQuality;
    saveData.bgmVolume = opts.bgmVolume;
    saveData.sfxVolume = opts.sfxVolume;
    saveData.showFps = opts.showFps;
    saveData.voiceAnnouncer = opts.voiceAnnouncer;
    saveData.nickname = opts.nickname;
    saveGameData(saveData);
    sound.setAudioSettings(opts.bgmVolume, opts.sfxVolume, opts.voiceAnnouncer);
    engine.setGraphicsSettings(opts.graphicsQuality, opts.showFps);
    syncProfileToServer(saveData);
    hangarUI.renderHangar(saveData);
  },
  onClaimMission: (missionId) => {
    const m = saveData.dailyMissions.find((x) => x.id === missionId);
    if (!m || m.claimed || m.progress < m.target) return;
    m.claimed = true;
    saveData.wingMoney += m.rewardMoney;
    saveGameData(saveData);
    syncProfileToServer(saveData);
    sound.playVictory();
    hangarUI.renderHangar(saveData);
  },
  onOpenLeaderboard: () => fetchLeaderboard(),
  onFetchRooms: () => fetchOpenRooms(),
  onJoinLobby: (roomCode) => {
    saveData.roomCode = roomCode.toUpperCase();
    saveGameData(saveData);
    engine.joinLobbyRoom(saveData.roomCode, saveData.nickname, saveData.selectedAircraftId, saveData.selectedMapId);
  },
  onLeaveLobby: () => {
    engine.leaveLobbyRoom();
    hangarUI.setLobbyState(null, null, saveData);
  },
  onLobbyReady: (ready) => engine.setLobbyReady(ready),
  onLobbyStart: () => engine.startLobbyMatch(),
  onSendChat: (text) => engine.sendChatMessage(text),
  onUpdateOnlineSettings: (nickname, roomCode) => {
    saveData.nickname = nickname;
    saveData.roomCode = roomCode.toUpperCase();
    saveGameData(saveData);
  },
  onStartMatch: (mode) => {
    currentMode = mode;
    startSortie(mode);
  },
  onToggleSound: () => {
    saveData.soundEnabled = !saveData.soundEnabled;
    sound.setEnabled(saveData.soundEnabled);
    saveGameData(saveData);
    hangarUI.renderHangar(saveData);
  },
});

const engine = new DiaWingEngine(
  canvas,
  sound,
  saveData.selectedAircraftId,
  saveData.selectedMapId,
  (hudState) => hudRenderer.render(hudState),
  (result) => handleMatchEnd(result)
);

engine.setLiveHooks({
  onLobbyUpdate: (room, myId) => hangarUI.setLobbyState(room, myId, saveData),
  onLobbyChat: (msg) => hangarUI.appendChat(msg, saveData),
  onLobbyMatchStart: (mapId) => {
    saveData.selectedMapId = mapId;
    currentMode = 'online';
    startSortie('online');
  },
  onGameplayEvent: (ev) => {
    if (ev === 'kill') {
      saveData.totalKills += 1;
      advanceMission('daily_kills', 1);
      grantAchievement('first_kill');
    } else if (ev === 'ring') {
      advanceMission('daily_rings', 1);
    } else if (ev === 'special') {
      advanceMission('daily_special', 1);
    } else if (ev === 'balloon') {
      saveData.totalBalloonsPopped += 1;
      if (saveData.totalBalloonsPopped >= 3) grantAchievement('balloon_pop');
    } else if (ev === 'combo3') {
      grantAchievement('combo_ace');
    }
  },
});

function startSortie(mode: GameMode): void {
  hangarLayer.classList.add('hidden');
  resultLayer.classList.add('hidden');
  hudLayer.classList.remove('hidden');
  engine.startMatch(mode, saveData.selectedAircraftId, saveData.selectedMapId, {
    nickname: saveData.nickname,
    roomCode: saveData.roomCode,
    custom: getCustom(),
    upgrades: saveData.upgrades,
  });
}

function returnToHangar(): void {
  hudLayer.classList.add('hidden');
  resultLayer.classList.add('hidden');
  hangarLayer.classList.remove('hidden');
  engine.enterHangar(saveData.selectedAircraftId, getCustom());
  hangarUI.renderHangar(saveData);
}

function handleMatchEnd(result: MatchResult): void {
  saveData.wingMoney += result.wingMoneyEarned;
  saveData.exp += result.expEarned;
  if (result.score > saveData.bestScore) saveData.bestScore = result.score;
  if (result.mode === 'dogfight' && result.kills > saveData.bestDogfightKills) {
    saveData.bestDogfightKills = result.kills;
  }
  if (result.mode === 'quest' && result.waveReached > saveData.bestQuestWave) {
    saveData.bestQuestWave = result.waveReached;
  }
  if (result.victory) {
    advanceMission('daily_win', 1);
  }
  if (result.bossDefeated) {
    grantAchievement('boss_slayer');
  }
  if (result.mode === 'tutorial' && result.victory) {
    saveData.tutorialDone = true;
    grantAchievement('tutorial_grad');
  }
  saveGameData(saveData);
  syncProfileToServer(saveData);

  hangarUI.renderResult(
    result,
    () => startSortie(currentMode),
    () => returnToHangar()
  );
}

// Initialize pilot settings, server login, and optional ?room= invite link
engine.setFlightSettings(saveData.mouseSensitivity, saveData.invertY);
engine.setGraphicsSettings(saveData.graphicsQuality, saveData.showFps);
engine.rebuildHangarPreview(saveData.selectedAircraftId, getCustom());
hangarUI.renderHangar(saveData);

loginPilot(saveData).then((res) => {
  if (res.ok && res.userId && saveData.userId !== res.userId) {
    saveData.userId = res.userId;
    saveGameData(saveData);
  }
});

const urlRoom = new URLSearchParams(window.location.search).get('room');
if (urlRoom) {
  saveData.roomCode = urlRoom.toUpperCase().slice(0, 14);
  saveGameData(saveData);
  hangarUI.openLobbyForInvite(saveData);
}
