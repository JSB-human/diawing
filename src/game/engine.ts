import * as THREE from 'three';
import { AIManager } from './ai';
import { getAircraftById } from './aircraftData';
import { SoundEngine } from './audio';
import { CombatSystem } from './combat';
import { FlightInput, PlayerFlightController } from './flightPhysics';
import { createSDAircraftMesh } from './models';
import { ChatMessage, LobbyRoomState, MultiplayerClient } from './network';
import {
  AircraftMeshBundle,
  AircraftSpec,
  FloatingDamage,
  GameMode,
  GraphicsQuality,
  HUDState,
  KillFeedItem,
  MapId,
  MatchResult,
  PlaneCustomization,
  RadarBlip,
  SecondaryWeaponType,
  TargetIndicator,
  UpgradeLevels,
} from './types';
import { SkyWorld } from './world';

interface RemotePlayerEntity {
  id: string;
  name: string;
  aircraftId: string;
  bundle: AircraftMeshBundle;
  position: THREE.Vector3;
  targetPos: THREE.Vector3;
  targetQuat: THREE.Quaternion;
  hp: number;
  maxHp: number;
  boosting: boolean;
}

export class DiaWingEngine {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private world: SkyWorld;
  private combat: CombatSystem;
  private ai: AIManager;
  private sound: SoundEngine;
  private net: MultiplayerClient;

  // Player state
  private playerSpec: AircraftSpec;
  private playerCustom: PlaneCustomization = { skin: 'default', catEars: false, sharkMouth: false };
  private playerMesh!: AircraftMeshBundle;
  private flight: PlayerFlightController;
  private playerHp = 100;
  private secondaryWeapon: SecondaryWeaponType = 'homing';
  private homingAmmo = 6;
  private tripleAmmo = 4;
  private mineAmmo = 4;
  private nukeAmmo = 1;
  private cameraMode: 'third' | 'cockpit' = 'third';
  private contrailTimer = 0;
  private ringCooldown = 0;
  private mgCooldown = 0;
  private secondaryCooldown = 0;
  private muzzleToggle = 1;
  private lastAttackerName = '적 파일럿';

  // Remote online players
  private remotePlayers = new Map<string, RemotePlayerEntity>();
  private netSyncTimer = 0;

  // Lock-on system
  private lockedTargetId: string | null = null;
  private lockProgress = 0;

  // Camera & VFX feel
  private camPos = new THREE.Vector3(0, 105, 250);
  private camLook = new THREE.Vector3(0, 95, 200);
  private screenShake = 0;
  private hitMarkerTimer = 0;
  private damageFlashTimer = 0;
  private smokeTimer = 0;
  private comboCount = 0;
  private comboTimer = 0;
  private comboBanner: string | null = null;
  private comboBannerTimer = 0;
  private damagePopups: { id: number; worldPos: THREE.Vector3; text: string; color: string; life: number; maxLife: number; crit: boolean }[] = [];
  private nextPopupId = 1;
  private mouseSensitivity = 1.0;
  private invertY = false;
  private showFps = false;
  private fps = 60;
  private fpsFrames = 0;
  private fpsAccum = 0;
  private tutorialStep = 0;
  private tutorialPrompt: string | null = null;
  private onLobbyUpdate?: (room: LobbyRoomState | null, myId: string | null) => void;
  private onLobbyChat?: (msg: ChatMessage) => void;
  private onLobbyMatchStart?: (mapId: MapId) => void;
  private onGameplayEvent?: (event: 'kill' | 'ring' | 'special' | 'balloon' | 'combo3') => void;

  // Match state
  private mode: GameMode = 'dogfight';
  private mapId: MapId = 'tropical';
  private state: 'hangar' | 'playing' | 'paused' | 'ended' = 'hangar';
  private score = 0;
  private kills = 0;
  private deaths = 0;
  private targetKills = 10;
  private blueScore = 0;
  private redScore = 0;
  private timeRemaining = 180;
  private matchElapsed = 0;
  private wave = 1;
  private bossDefeated = false;
  private killFeed: KillFeedItem[] = [];
  private nextFeedId = 1;
  private pickupSpawnTimer = 8;

  // Hangar preview camera orbit & interactive drag-to-rotate
  private hangarOrbit = 0;
  private hangarPitch = 0.2;
  private hangarZoom = 12.8;
  private hangarDragging = false;
  private lastDragX = 0;
  private lastDragY = 0;
  private hangarPreviewMesh: AircraftMeshBundle | null = null;

  // Input state
  private mouseNormX = 0;
  private mouseNormY = 0;
  private mouseReadyInMatch = false;
  private mouseLeftDown = false;
  private keys = new Set<string>();
  private queuedRoll = false;
  private queuedVerticalBoost = false;
  private queuedSecondaryFire = false;

  private onHUDUpdate: (hud: HUDState) => void;
  private onMatchEnd: (result: MatchResult) => void;

  private lastTime = 0;

  constructor(
    canvas: HTMLCanvasElement,
    sound: SoundEngine,
    initialAircraftId: string,
    initialMapId: MapId,
    onHUDUpdate: (hud: HUDState) => void,
    onMatchEnd: (result: MatchResult) => void
  ) {
    this.sound = sound;
    this.mapId = initialMapId;
    this.onHUDUpdate = onHUDUpdate;
    this.onMatchEnd = onMatchEnd;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.5, 3200);

    // Procedural PMREM Sky Environment Map for glossy metallic/canopy reflections!
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x87ceeb);
    const envLight1 = new THREE.Mesh(
      new THREE.SphereGeometry(4, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xfffbeb })
    );
    envLight1.position.set(12, 16, 10);
    const envLight2 = new THREE.Mesh(
      new THREE.SphereGeometry(6, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    envLight2.position.set(-14, -8, -10);
    envScene.add(envLight1, envLight2);
    this.scene.environment = pmrem.fromScene(envScene).texture;
    pmrem.dispose();

    this.world = new SkyWorld(this.scene, initialMapId);
    this.combat = new CombatSystem(this.scene);
    this.ai = new AIManager(this.scene);

    this.net = new MultiplayerClient({
      onConnected: (myId, room) => {
        this.pushFeed(`🌐 방 [${room.roomCode}] 접속 완료!`, '#38bdf8');
        this.onLobbyUpdate?.(room, myId);
      },
      onDisconnected: () => {
        this.clearRemotePlayers();
        this.onLobbyUpdate?.(null, null);
      },
      onRoomUpdate: (room) => {
        this.onLobbyUpdate?.(room, this.net.myId);
      },
      onMatchStart: (mapId, _mode, room) => {
        this.onLobbyUpdate?.(room, this.net.myId);
        this.onLobbyMatchStart?.(mapId);
      },
      onPlayerJoin: (id, name, aircraftId) => {
        this.spawnRemotePlayer(id, name, aircraftId);
        this.pushFeed(`✈️ ${name} 님이 공역에 진입했습니다!`, '#4ade80');
      },
      onPlayerLeave: (id, name) => {
        this.removeRemotePlayer(id);
        this.pushFeed(`👋 ${name} 님이 퇴장했습니다.`, '#94a3b8');
      },
      onPlayerState: (st) => {
        let rp = this.remotePlayers.get(st.id);
        if (!rp) {
          rp = this.spawnRemotePlayer(st.id, st.name, st.aircraftId);
        }
        rp.targetPos.copy(st.targetPos);
        rp.targetQuat.copy(st.targetQuat);
        rp.hp = st.hp;
        rp.maxHp = st.maxHp;
        rp.boosting = st.boosting;
      },
      onRemoteShoot: (_fromId, kind, origin, dir) => {
        if (kind === 'mg') {
          this.combat.spawnMachineGun(origin, dir, 'enemy', 0, 320);
        } else if (kind === 'homing') {
          this.combat.spawnHomingMissile(origin, dir, 'enemy', undefined, 0);
        } else {
          this.combat.spawnMachineGun(origin, dir, 'enemy', 0, 240);
        }
      },
      onTakeDamage: (_fromId, fromName, _damage, newHp) => {
        if (this.state !== 'playing' || this.flight.invulnerableTimer > 0) return;
        this.lastAttackerName = fromName;
        this.playerHp = Math.max(0, newHp);
        this.damageFlashTimer = 0.25;
        this.screenShake = 0.7;
        if (this.playerHp <= 0) {
          this.onPlayerDestroyed();
        }
      },
      onKillFeed: (killerName, victimName) => {
        this.pushFeed(`💥 ${killerName} ➔ ${victimName} 격추!`, '#fde047');
      },
      onChat: (msg) => {
        this.onLobbyChat?.(msg);
        if (this.state === 'playing') {
          this.pushFeed(`💬 ${msg.fromName}: ${msg.text}`, '#bae6fd');
        }
      },
    });

    this.playerSpec = getAircraftById(initialAircraftId);
    this.flight = new PlayerFlightController(this.playerSpec);

    this.rebuildHangarPreview(initialAircraftId);
    this.bindEvents();

    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  private spawnRemotePlayer(id: string, name: string, aircraftId: string): RemotePlayerEntity {
    const existing = this.remotePlayers.get(id);
    if (existing) return existing;
    const spec = getAircraftById(aircraftId);
    const bundle = createSDAircraftMesh(spec, false);
    this.scene.add(bundle.root);
    const rp: RemotePlayerEntity = {
      id,
      name,
      aircraftId,
      bundle,
      position: new THREE.Vector3(0, 140, 0),
      targetPos: new THREE.Vector3(0, 140, 0),
      targetQuat: new THREE.Quaternion(),
      hp: spec.maxHp,
      maxHp: spec.maxHp,
      boosting: false,
    };
    this.remotePlayers.set(id, rp);
    return rp;
  }

  private removeRemotePlayer(id: string): void {
    const rp = this.remotePlayers.get(id);
    if (!rp) return;
    this.scene.remove(rp.bundle.root);
    this.remotePlayers.delete(id);
  }

  private clearRemotePlayers(): void {
    for (const rp of this.remotePlayers.values()) {
      this.scene.remove(rp.bundle.root);
    }
    this.remotePlayers.clear();
  }

  public setMap(mapId: MapId): void {
    if (this.mapId === mapId) return;
    this.mapId = mapId;
    this.world.setMap(mapId);
  }

  public rebuildHangarPreview(aircraftId: string, custom?: PlaneCustomization): void {
    this.playerSpec = getAircraftById(aircraftId);
    if (custom) this.playerCustom = { ...custom };
    if (this.hangarPreviewMesh) {
      this.scene.remove(this.hangarPreviewMesh.root);
    }
    this.hangarPreviewMesh = createSDAircraftMesh(this.playerSpec, false, this.playerCustom);
    this.hangarPreviewMesh.root.position.set(0, 125, 0);
    this.scene.add(this.hangarPreviewMesh.root);
  }

  public enterHangar(aircraftId: string, custom?: PlaneCustomization): void {
    this.state = 'hangar';
    document.body.classList.remove('in-flight');
    this.sound.stopEngineHum();
    this.sound.stopBGM();
    this.net.disconnect();
    this.clearRemotePlayers();
    this.combat.clear();
    this.ai.clear();
    if (this.playerMesh) {
      this.scene.remove(this.playerMesh.root);
    }
    this.rebuildHangarPreview(aircraftId, custom);
  }

  public setLiveHooks(hooks: {
    onLobbyUpdate: (room: LobbyRoomState | null, myId: string | null) => void;
    onLobbyChat: (msg: ChatMessage) => void;
    onLobbyMatchStart: (mapId: MapId) => void;
    onGameplayEvent: (event: 'kill' | 'ring' | 'special' | 'balloon' | 'combo3') => void;
  }): void {
    this.onLobbyUpdate = hooks.onLobbyUpdate;
    this.onLobbyChat = hooks.onLobbyChat;
    this.onLobbyMatchStart = hooks.onLobbyMatchStart;
    this.onGameplayEvent = hooks.onGameplayEvent;
  }

  public joinLobbyRoom(roomCode: string, nickname: string, aircraftId: string, mapId: MapId): void {
    const spec = getAircraftById(aircraftId);
    this.net.connect(roomCode, nickname, aircraftId, { mapId, maxHp: spec.maxHp, autoStart: false });
  }

  public leaveLobbyRoom(): void {
    this.net.disconnect();
  }

  public setLobbyReady(ready: boolean): void {
    this.net.setReady(ready);
  }

  public setLobbyMap(mapId: MapId): void {
    this.net.updateRoomConfig(mapId);
  }

  public startLobbyMatch(): void {
    this.net.requestStartMatch();
  }

  public sendChatMessage(text: string): void {
    this.net.sendChat(text);
  }

  public setGraphicsSettings(quality: GraphicsQuality, showFps: boolean): void {
    this.showFps = showFps;
    const dpr = quality === 'low' ? 1 : quality === 'medium' ? Math.min(window.devicePixelRatio, 1.5) : Math.min(window.devicePixelRatio, 2);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  public setFlightSettings(sensitivity: number, invertY: boolean): void {
    this.mouseSensitivity = THREE.MathUtils.clamp(sensitivity, 0.5, 1.8);
    this.invertY = invertY;
  }

  public startMatch(
    mode: GameMode,
    aircraftId: string,
    mapId: MapId,
    options?: {
      nickname?: string;
      roomCode?: string;
      custom?: PlaneCustomization;
      upgrades?: UpgradeLevels;
    }
  ): void {
    this.mode = mode;
    this.setMap(mapId);
    const baseSpec = getAircraftById(aircraftId);
    const up = options?.upgrades ?? { engine: 0, armor: 0, weapon: 0 };
    this.playerSpec = {
      ...baseSpec,
      maxHp: Math.round(baseSpec.maxHp * (1 + up.armor * 0.14)),
      cruiseSpeed: baseSpec.cruiseSpeed * (1 + up.engine * 0.06),
      boostSpeed: baseSpec.boostSpeed * (1 + up.engine * 0.07),
      turnRate: baseSpec.turnRate * (1 + up.engine * 0.05),
      mgDamage: Math.round(baseSpec.mgDamage * (1 + up.weapon * 0.14)),
      maxMissiles: baseSpec.maxMissiles + up.weapon * 2,
    };
    if (options?.custom) this.playerCustom = { ...options.custom };
    this.comboCount = 0;
    this.comboTimer = 0;
    this.comboBanner = null;
    this.comboBannerTimer = 0;
    this.damagePopups = [];

    if (mode !== 'online') {
      this.net.disconnect();
      this.clearRemotePlayers();
    }

    if (this.hangarPreviewMesh) {
      this.scene.remove(this.hangarPreviewMesh.root);
      this.hangarPreviewMesh = null;
    }
    if (this.playerMesh) {
      this.scene.remove(this.playerMesh.root);
    }

    this.combat.clear();
    this.ai.clear();

    this.playerMesh = createSDAircraftMesh(this.playerSpec, false, this.playerCustom);
    this.scene.add(this.playerMesh.root);

    this.flight.reset(this.playerSpec);
    this.playerHp = this.playerSpec.maxHp;
    this.secondaryWeapon = 'homing';
    this.homingAmmo = this.playerSpec.maxMissiles;
    this.tripleAmmo = 5;
    this.mineAmmo = 4;
    this.nukeAmmo = 1;
    this.cameraMode = 'third';
    this.ringCooldown = 0;
    this.mgCooldown = 0;
    this.secondaryCooldown = 0;
    this.lockedTargetId = null;
    this.lockProgress = 0;

    this.score = 0;
    this.kills = 0;
    this.deaths = 0;
    this.blueScore = 0;
    this.redScore = 0;
    this.targetKills = mode === 'team' ? 15 : 10;
    this.timeRemaining = mode === 'quest' ? 300 : mode === 'online' ? 600 : 180;
    this.matchElapsed = 0;
    this.wave = 1;
    this.bossDefeated = false;
    this.killFeed = [];
    this.pickupSpawnTimer = 6;
    this.mouseNormX = 0;
    this.mouseNormY = 0;
    this.mouseReadyInMatch = false;

    this.camPos.copy(this.flight.position).add(new THREE.Vector3(0, 8, 22));
    this.camLook.copy(this.flight.position).add(new THREE.Vector3(0, 0, -40));

    if (mode === 'dogfight') {
      for (let i = 0; i < 5; i++) {
        this.ai.spawnEnemy(Math.min(3, Math.floor(i / 2)), undefined, 'red');
      }
      this.pushFeed('⚔️ AI 도그파이트 시작! 10기 격추 시 승리!', '#38bdf8');
    } else if (mode === 'team') {
      for (let i = 0; i < 3; i++) {
        this.ai.spawnEnemy(1, this.flight.position, 'blue');
      }
      for (let i = 0; i < 4; i++) {
        this.ai.spawnEnemy(Math.min(3, Math.floor(i / 2)), new THREE.Vector3(0, 120, -220), 'red');
      }
      this.pushFeed('🔵 BLUE vs RED 4:4 팀전! 먼저 15점 달성 시 승리!', '#38bdf8');
    } else if (mode === 'quest') {
      this.spawnQuestWave(1);
    } else if (mode === 'tutorial') {
      this.tutorialStep = 0;
      this.tutorialPrompt = '1/4 · [Space] 키를 눌러 롤링 회피를 시전해 보세요!';
      this.pushFeed('🎓 DIAWING 파일럿 비행 훈련을 시작합니다!', '#4ade80');
    } else {
      // Online PvP Mode (keep existing lobby WS if already connected!)
      const room = options?.roomCode || 'SKY-1';
      const nick = options?.nickname || '파일럿';
      if (!this.net.connected) {
        this.net.connect(room, nick, aircraftId, { mapId, maxHp: this.playerSpec.maxHp, autoStart: true });
      }
      this.ai.spawnEnemy(1, undefined, 'red');
      this.ai.spawnEnemy(1, undefined, 'red');
      this.pushFeed(`🌐 온라인 방 [${room}] 출격 완료!`, '#38bdf8');
    }

    this.combat.spawnPickup(new THREE.Vector3(-85, 105, 40), 'homing');
    this.combat.spawnPickup(new THREE.Vector3(90, 115, -30), 'triple');

    this.state = 'playing';
    document.body.classList.add('in-flight');
    this.sound.startEngineHum();
    this.sound.startBGM();
  }

  public togglePause(): void {
    if (this.state === 'playing') {
      this.state = 'paused';
      document.body.classList.remove('in-flight');
      this.sound.stopEngineHum();
      this.sound.stopBGM();
      this.emitHUD();
    } else if (this.state === 'paused') {
      this.state = 'playing';
      document.body.classList.add('in-flight');
      this.sound.startEngineHum();
      this.sound.startBGM();
    }
  }

  private spawnQuestWave(waveNum: number): void {
    this.wave = waveNum;
    if (waveNum < 3) {
      const count = 3 + waveNum * 2;
      for (let i = 0; i < count; i++) {
        this.ai.spawnEnemy(waveNum, undefined, 'red');
      }
      this.pushFeed(`WAVE ${waveNum} — 적 편대 ${count}기 출현!`, '#facc15');
    } else {
      this.ai.spawnBoss(waveNum);
      for (let i = 0; i < 3; i++) {
        this.ai.spawnEnemy(2, undefined, 'red');
      }
      this.pushFeed('⚠️ 보스 출현! 하늘요새 골드타이탄을 격파하라!', '#ef4444');
      this.sound.playExplosion(true);
    }
  }

  private pushDamagePopup(pos: THREE.Vector3, text: string, color = '#fde047', crit = false): void {
    this.damagePopups.push({
      id: this.nextPopupId++,
      worldPos: pos.clone().add(new THREE.Vector3(0, 3, 0)),
      text,
      color,
      life: 0.78,
      maxLife: 0.78,
      crit,
    });
    if (this.damagePopups.length > 14) this.damagePopups.shift();
  }

  private pushFeed(text: string, color = '#ffffff'): void {
    this.killFeed.unshift({ id: this.nextFeedId++, text, color, timeLeft: 4.5 });
    if (this.killFeed.length > 4) this.killFeed.pop();
  }

  private bindEvents(): void {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    window.addEventListener('mousemove', (e) => {
      if (this.state === 'hangar' && this.hangarDragging) {
        const dx = e.clientX - this.lastDragX;
        const dy = e.clientY - this.lastDragY;
        this.hangarOrbit -= dx * 0.01;
        this.hangarPitch = THREE.MathUtils.clamp(this.hangarPitch + dy * 0.006, -0.35, 0.65);
        this.lastDragX = e.clientX;
        this.lastDragY = e.clientY;
      }
      if (this.state === 'playing') {
        this.mouseReadyInMatch = true;
      }
      this.mouseNormX = (e.clientX / window.innerWidth) * 2 - 1;
      this.mouseNormY = (e.clientY / window.innerHeight) * 2 - 1;
    });

    window.addEventListener('mousedown', (e) => {
      if (this.state === 'hangar' && e.button === 0 && (e.target as HTMLElement)?.id === 'game-canvas') {
        this.hangarDragging = true;
        this.lastDragX = e.clientX;
        this.lastDragY = e.clientY;
        return;
      }
      if (this.state !== 'playing') return;
      if (e.button === 0) this.mouseLeftDown = true;
      else if (e.button === 2) this.queuedSecondaryFire = true;
    });

    window.addEventListener('mouseup', (e) => {
      this.hangarDragging = false;
      if (e.button === 0) this.mouseLeftDown = false;
    });

    window.addEventListener('wheel', (e) => {
      if (this.state === 'hangar' && (e.target as HTMLElement)?.id === 'game-canvas') {
        this.hangarZoom = THREE.MathUtils.clamp(this.hangarZoom + e.deltaY * 0.008, 8.5, 20);
      } else if (this.state === 'playing') {
        const order: SecondaryWeaponType[] = ['homing', 'triple', 'mine', 'nuke'];
        const idx = order.indexOf(this.secondaryWeapon);
        const step = e.deltaY > 0 ? 1 : -1;
        this.secondaryWeapon = order[(idx + step + order.length) % order.length];
      }
    });

    window.addEventListener('contextmenu', (e) => {
      if (this.state === 'playing') e.preventDefault();
    });

    window.addEventListener('keydown', (e) => {
      const code = e.code;
      this.keys.add(code);

      if (this.state === 'playing' || this.state === 'paused') {
        if (code === 'Escape' || code === 'KeyP') {
          this.togglePause();
          return;
        }
      }

      if (this.state !== 'playing') return;

      if (code === 'Space') {
        e.preventDefault();
        this.queuedRoll = true;
      } else if (code === 'KeyE') {
        this.queuedVerticalBoost = true;
      } else if (code === 'KeyV') {
        this.cameraMode = this.cameraMode === 'third' ? 'cockpit' : 'third';
        this.pushFeed(
          this.cameraMode === 'cockpit' ? '🎥 1인칭 조종석 시점 (V)' : '🎥 3인칭 아케이드 시점 (V)',
          '#7dd3fc'
        );
      } else if (code === 'KeyQ' || code === 'Tab' || code === 'KeyR') {
        e.preventDefault();
        const order: SecondaryWeaponType[] = ['homing', 'triple', 'mine', 'nuke'];
        const idx = order.indexOf(this.secondaryWeapon);
        this.secondaryWeapon = order[(idx + 1) % order.length];
      } else if (code === 'Digit1') {
        this.secondaryWeapon = 'homing';
      } else if (code === 'Digit2') {
        this.secondaryWeapon = 'triple';
      } else if (code === 'Digit3') {
        this.secondaryWeapon = 'mine';
      } else if (code === 'Digit4') {
        this.secondaryWeapon = 'nuke';
      } else if (code === 'KeyZ') {
        this.pushFeed('💬 나이스 샷! 👍', '#4ade80');
      } else if (code === 'KeyX') {
        this.pushFeed('💬 지원 요청! 🆘', '#fb923c');
      } else if (code === 'KeyC') {
        this.pushFeed('💬 창공의 에이스! 😆', '#facc15');
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
  }

  private loop = (now: number): void => {
    requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    this.world.update(dt);

    if (this.state === 'hangar') {
      this.updateHangarScene(dt);
    } else if (this.state === 'playing') {
      this.updateGameplay(dt);
    }

    this.renderer.render(this.scene, this.camera);
  };

  private updateHangarScene(dt: number): void {
    if (!this.hangarDragging) {
      this.hangarOrbit += dt * 0.32;
    }
    if (this.hangarPreviewMesh) {
      const root = this.hangarPreviewMesh.root;
      root.position.set(0.8, 125 + Math.sin(performance.now() * 0.0022) * 0.9, 0);
      root.rotation.set(
        Math.sin(performance.now() * 0.0014) * 0.06,
        0,
        Math.cos(performance.now() * 0.0012) * 0.1
      );
      if (this.hangarPreviewMesh.propeller) {
        this.hangarPreviewMesh.propeller.rotation.z += dt * 28;
      }
      for (const flame of this.hangarPreviewMesh.afterburners) {
        flame.scale.setScalar(0.85 + Math.random() * 0.35);
      }
      if (this.hangarPreviewMesh.swingWings) {
        const sweep = 0.25 + Math.sin(performance.now() * 0.0018) * 0.22;
        this.hangarPreviewMesh.swingWings.left.rotation.y = sweep;
        this.hangarPreviewMesh.swingWings.right.rotation.y = -sweep;
      }
    }

    const r = this.hangarZoom;
    const horiz = Math.cos(this.hangarPitch) * r;
    const vert = Math.sin(this.hangarPitch) * r;
    this.camera.position.set(
      0.8 + Math.cos(this.hangarOrbit) * horiz,
      125.8 + vert,
      Math.sin(this.hangarOrbit) * horiz
    );
    this.camera.lookAt(0.2, 125.2, 0);
  }

  private updateGameplay(dt: number): void {
    this.matchElapsed += dt;
    this.fpsFrames++;
    this.fpsAccum += dt;
    if (this.fpsAccum >= 0.5) {
      this.fps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsFrames = 0;
      this.fpsAccum = 0;
    }
    this.timeRemaining = Math.max(0, this.timeRemaining - dt);
    if (this.hitMarkerTimer > 0) this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - dt);
    if (this.damageFlashTimer > 0) this.damageFlashTimer = Math.max(0, this.damageFlashTimer - dt);
    if (this.screenShake > 0) this.screenShake = Math.max(0, this.screenShake - dt * 3.5);
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.comboCount = 0;
    }
    if (this.comboBannerTimer > 0) {
      this.comboBannerTimer -= dt;
      if (this.comboBannerTimer <= 0) this.comboBanner = null;
    }

    for (let i = this.killFeed.length - 1; i >= 0; i--) {
      this.killFeed[i].timeLeft -= dt;
      if (this.killFeed[i].timeLeft <= 0) this.killFeed.splice(i, 1);
    }
    for (let i = this.damagePopups.length - 1; i >= 0; i--) {
      const dp = this.damagePopups[i];
      dp.life -= dt;
      dp.worldPos.y += dt * 16;
      if (dp.life <= 0) this.damagePopups.splice(i, 1);
    }

    const effMouseX = this.mouseReadyInMatch ? this.mouseNormX : 0;
    const effMouseY = this.mouseReadyInMatch ? this.mouseNormY : 0;
    const input: FlightInput = {
      mouseNormX: THREE.MathUtils.clamp(effMouseX * this.mouseSensitivity, -1, 1),
      mouseNormY: THREE.MathUtils.clamp(
        (this.invertY ? -effMouseY : effMouseY) * this.mouseSensitivity,
        -1,
        1
      ),
      boostHeld: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
      brakeHeld: this.keys.has('KeyS') || this.keys.has('ControlLeft'),
      rollPressed: this.queuedRoll,
      verticalBoostPressed: this.queuedVerticalBoost,
      keyYaw: (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0),
      keyPitch: this.keys.has('KeyW') ? 1 : 0,
    };
    this.queuedRoll = false;
    this.queuedVerticalBoost = false;

    this.flight.update(dt, input, this.world, {
      onRoll: () => {
        this.sound.playRollSwoosh();
        if (this.mode === 'tutorial' && this.tutorialStep === 0) {
          this.tutorialStep = 1;
          this.tutorialPrompt = '2/4 · [Shift] 키를 눌러 터보 부스트로 가속하세요!';
          this.sound.playPickup();
        }
      },
      onBoostStart: () => {
        this.sound.playBoost();
        if (this.mode === 'tutorial' && this.tutorialStep === 1) {
          this.tutorialStep = 2;
          this.tutorialPrompt = '3/4 · 하늘에 떠 있는 [황금 스카이 링]을 통과하세요!';
          this.sound.playPickup();
        }
      },
    });

    this.playerMesh.root.position.copy(this.flight.position);
    this.playerMesh.root.quaternion.copy(this.flight.getQuaternion());

    if (this.playerMesh.propeller) {
      this.playerMesh.propeller.rotation.z += dt * (this.flight.isBoosting ? 58 : 36);
    }
    for (const flame of this.playerMesh.afterburners) {
      const s = this.flight.isBoosting ? 1.55 + Math.random() * 0.55 : 0.75 + Math.random() * 0.25;
      flame.scale.set(s * 0.8, s * 1.4, s * 0.8);
    }
    // F-14 Tomcat Dynamic Swing-Wings!
    if (this.playerMesh.swingWings) {
      const targetSweep = this.flight.isBoosting ? 0.62 : 0.08;
      this.playerMesh.swingWings.left.rotation.y = THREE.MathUtils.lerp(
        this.playerMesh.swingWings.left.rotation.y,
        targetSweep,
        Math.min(1, dt * 6)
      );
      this.playerMesh.swingWings.right.rotation.y = -this.playerMesh.swingWings.left.rotation.y;
    }

    this.smokeTimer -= dt;
    if (this.smokeTimer <= 0) {
      if (this.flight.isBoosting || this.flight.isRolling) {
        const back = this.flight.getForward().multiplyScalar(-3.2);
        this.combat.spawnSmokePuff(this.flight.position.clone().add(back), 0xe0f2fe, 0.75);
        this.smokeTimer = 0.04;
      } else if (this.playerHp < this.playerSpec.maxHp * 0.35) {
        this.combat.spawnSmokePuff(this.flight.position.clone(), 0x475569, 0.9);
        this.smokeTimer = 0.09;
      }
    }

    // Wingtip Contrails when banking hard, boosting, or rolling
    this.contrailTimer -= dt;
    if (
      this.contrailTimer <= 0 &&
      (this.flight.isBoosting || this.flight.isRolling || Math.abs(this.flight.bank) > 0.32)
    ) {
      const q = this.flight.getQuaternion();
      const leftTip = this.playerMesh.wingtipLeft.clone().applyQuaternion(q).add(this.flight.position);
      const rightTip = this.playerMesh.wingtipRight.clone().applyQuaternion(q).add(this.flight.position);
      const trailCol = this.flight.isBoosting ? 0x7dd3fc : 0xffffff;
      this.combat.spawnContrailDot(leftTip, trailCol);
      this.combat.spawnContrailDot(rightTip, trailCol);
      this.contrailTimer = 0.025;
    }

    // Golden Sky Ring pass-through boost & score bonus
    if (this.ringCooldown > 0) this.ringCooldown -= dt;
    if (this.ringCooldown <= 0) {
      for (const ring of this.world.skyRings) {
        if (this.flight.position.distanceTo(ring.position) < 19) {
          this.ringCooldown = 4.0;
          this.flight.boostEnergy = 100;
          this.score += 250;
          this.sound.playPickup();
          this.onGameplayEvent?.('ring');
          this.pushFeed('💍 황금 스카이 링 통과! 부스트 풀충전 (+250)', '#facc15');
          if (this.mode === 'tutorial' && this.tutorialStep === 2) {
            this.tutorialStep = 3;
            this.tutorialPrompt = '4/4 · [좌클릭] 기총 또는 [우클릭] 유도탄으로 훈련 드론을 격추하세요!';
            this.ai.spawnEnemy(0, this.flight.position, 'red');
          }
          break;
        }
      }
    }

    const speedRatio =
      (this.flight.speed - this.playerSpec.cruiseSpeed * 0.5) /
      (this.playerSpec.boostSpeed - this.playerSpec.cruiseSpeed * 0.5);
    this.sound.updateEngineHum(THREE.MathUtils.clamp(speedRatio, 0, 1), this.flight.isBoosting);

    // Online state broadcast (20Hz) & remote player interpolation
    if (this.mode === 'online') {
      this.netSyncTimer -= dt;
      if (this.netSyncTimer <= 0) {
        this.net.sendState(
          this.flight.position,
          this.flight.getQuaternion(),
          Math.ceil(this.playerHp),
          this.playerSpec.maxHp,
          this.flight.isBoosting
        );
        this.netSyncTimer = 0.05;
      }
      for (const rp of this.remotePlayers.values()) {
        rp.position.lerp(rp.targetPos, Math.min(1, dt * 12));
        rp.bundle.root.position.copy(rp.position);
        rp.bundle.root.quaternion.slerp(rp.targetQuat, Math.min(1, dt * 12));
        if (rp.bundle.propeller) rp.bundle.propeller.rotation.z += dt * 42;
        for (const flame of rp.bundle.afterburners) {
          flame.scale.setScalar(rp.boosting ? 1.45 : 0.8);
        }
      }
    }

    this.updateCamera(dt);
    this.updateLockOn(dt);
    this.updatePlayerWeapons(dt);
    this.ai.update(dt, this.flight.position, this.world, this.combat);
    this.combat.update(dt, (id) => {
      const rp = this.remotePlayers.get(id);
      if (rp) return rp.position.clone();
      return this.ai.getTargetWorldPosition(id);
    });
    this.handleCollisions();

    this.pickupSpawnTimer -= dt;
    if (this.pickupSpawnTimer <= 0 && this.combat.pickups.length < 5) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 120 + Math.random() * 260;
      this.combat.spawnPickup(
        new THREE.Vector3(Math.cos(ang) * dist, 80 + Math.random() * 110, Math.sin(ang) * dist)
      );
      this.pickupSpawnTimer = 11;
    }

    this.checkModeConditions();
    this.emitHUD();
  }

  private updateCamera(dt: number): void {
    const forward = this.flight.getForward();
    const up = new THREE.Vector3(0, 1, 0);

    if (this.cameraMode === 'cockpit') {
      this.playerMesh.root.visible = false;
      const cockpitPos = this.flight.position.clone().addScaledVector(forward, 1.2).addScaledVector(up, 1.0);
      this.camera.position.copy(cockpitPos);
      this.camera.lookAt(cockpitPos.clone().addScaledVector(forward, 80));
    } else {
      this.playerMesh.root.visible = true;
      const camDist = this.flight.isBoosting ? 18.5 : 15.5;
      const desiredCamPos = this.flight.position
        .clone()
        .addScaledVector(forward, -camDist)
        .addScaledVector(up, 4.6);
      desiredCamPos.y = Math.max(desiredCamPos.y, 4);

      this.camPos.lerp(desiredCamPos, Math.min(1, dt * 9.5));
      const desiredLook = this.flight.position.clone().addScaledVector(forward, 55);
      this.camLook.lerp(desiredLook, Math.min(1, dt * 12));

      this.camera.position.copy(this.camPos);
      if (this.screenShake > 0) {
        this.camera.position.x += (Math.random() - 0.5) * this.screenShake * 1.4;
        this.camera.position.y += (Math.random() - 0.5) * this.screenShake * 1.4;
      }
      this.camera.lookAt(this.camLook);
    }

    const targetFov = this.flight.isBoosting ? 76 : 62;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 6));
      this.camera.updateProjectionMatrix();
    }
  }

  private updateLockOn(dt: number): void {
    const forward = this.flight.getForward();
    let bestId: string | null = null;
    let bestScore = 0.88;

    const consider = (id: string, pos: THREE.Vector3) => {
      const to = pos.clone().sub(this.flight.position);
      const dist = to.length();
      if (dist > 460 || dist < 12) return;
      const dot = forward.dot(to.normalize());
      if (dot > bestScore) {
        bestScore = dot;
        bestId = id;
      }
    };

    for (const e of this.ai.enemies) {
      if (e.team === 'red') consider(e.id, e.position);
    }
    for (const rp of this.remotePlayers.values()) {
      consider(rp.id, rp.position);
    }
    if (this.ai.boss && this.ai.boss.alive) {
      consider(this.ai.boss.id, this.ai.boss.position);
      for (const t of this.ai.boss.turrets) {
        if (t.alive) consider(t.id, t.mesh.getWorldPosition(new THREE.Vector3()));
      }
    }

    if (bestId && bestId === this.lockedTargetId) {
      this.lockProgress = Math.min(1, this.lockProgress + dt * 1.65);
      if (this.secondaryWeapon === 'homing' && this.homingAmmo > 0) {
        this.sound.playLockBeep(this.lockProgress >= 1);
      }
    } else {
      this.lockedTargetId = bestId;
      this.lockProgress = bestId ? 0.12 : 0;
    }
  }

  private updatePlayerWeapons(dt: number): void {
    if (this.mgCooldown > 0) this.mgCooldown -= dt;
    if (this.secondaryCooldown > 0) this.secondaryCooldown -= dt;

    const forward = this.flight.getForward();
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.flight.getQuaternion());

    if ((this.mouseLeftDown || this.keys.has('KeyJ')) && this.mgCooldown <= 0) {
      this.muzzleToggle *= -1;
      const spawnPos = this.flight.position
        .clone()
        .addScaledVector(forward, 3.2)
        .addScaledVector(right, this.muzzleToggle * 1.45);

      let fireDir = forward.clone();
      if (this.lockedTargetId) {
        const rp = this.remotePlayers.get(this.lockedTargetId);
        const targetPos = rp ? rp.position.clone() : this.ai.getTargetWorldPosition(this.lockedTargetId);
        if (targetPos) {
          const toTarget = targetPos.sub(spawnPos).normalize();
          if (forward.dot(toTarget) > 0.965) {
            fireDir.lerp(toTarget, 0.55).normalize();
          }
        }
      }

      this.combat.spawnMachineGun(spawnPos, fireDir, 'player', this.playerSpec.mgDamage, 330);
      this.combat.spawnMuzzleFlash(spawnPos);
      if (this.mode === 'online') this.net.sendShoot('mg', spawnPos, fireDir);
      this.sound.playMachineGun();
      this.mgCooldown = 1 / this.playerSpec.fireRate;
    }

    if ((this.queuedSecondaryFire || this.keys.has('KeyK')) && this.secondaryCooldown <= 0) {
      this.queuedSecondaryFire = false;
      const spawnPos = this.flight.position.clone().addScaledVector(forward, 3.5);

      if (this.secondaryWeapon === 'homing' && this.homingAmmo > 0) {
        this.homingAmmo--;
        const lockId = this.lockProgress >= 0.45 ? (this.lockedTargetId ?? undefined) : undefined;
        this.combat.spawnHomingMissile(spawnPos, forward, 'player', lockId, 62);
        if (this.mode === 'online') this.net.sendShoot('homing', spawnPos, forward);
        this.sound.playMissileLaunch();
        this.onGameplayEvent?.('special');
        this.secondaryCooldown = 0.65;
      } else if (this.secondaryWeapon === 'triple' && this.tripleAmmo > 0) {
        this.tripleAmmo--;
        this.combat.spawnTripleRocket(spawnPos, forward, right, 'player', 38);
        if (this.mode === 'online') this.net.sendShoot('rocket', spawnPos, forward);
        this.sound.playMissileLaunch();
        this.onGameplayEvent?.('special');
        this.secondaryCooldown = 0.85;
      } else if (this.secondaryWeapon === 'mine' && this.mineAmmo > 0) {
        this.mineAmmo--;
        const dropPos = this.flight.position.clone().addScaledVector(forward, -6);
        this.combat.spawnAirMine(dropPos);
        this.sound.playPickup();
        this.onGameplayEvent?.('special');
        this.pushFeed('💣 공뢰(공중 지뢰) 투하! 뒤쫓는 적을 유도하세요', '#facc15');
        this.secondaryCooldown = 0.9;
      } else if (this.secondaryWeapon === 'nuke' && this.nukeAmmo > 0) {
        this.nukeAmmo--;
        this.combat.spawnNukeMissile(spawnPos, forward);
        this.sound.playMissileLaunch();
        this.onGameplayEvent?.('special');
        this.pushFeed('☢️ 핵 미사일 발사!!', '#ef4444');
        this.secondaryCooldown = 1.5;
      }
    } else {
      this.queuedSecondaryFire = false;
    }
  }

  private handleCollisions(): void {
    for (let i = this.combat.projectiles.length - 1; i >= 0; i--) {
      const p = this.combat.projectiles[i];
      let hit = false;

      if (p.owner === 'player' || p.owner === 'ally') {
        // Check Red AI planes
        for (let j = this.ai.enemies.length - 1; j >= 0; j--) {
          const e = this.ai.enemies[j];
          if (e.team !== 'red') continue;
          const hitR = e.hitRadius + (p.kind === 'mg' ? 1.5 : 3.2);
          if (p.position.distanceTo(e.position) < hitR) {
            e.hp -= p.damage;
            hit = true;
            if (p.owner === 'player') {
              this.hitMarkerTimer = 0.16;
              this.sound.playHit();
              const isCrit = p.kind !== 'mg';
              this.pushDamagePopup(p.position, `-${Math.round(p.damage)}`, isCrit ? '#fb923c' : '#fef08a', isCrit);
            }
            this.combat.spawnExplosion(p.position, 5, 0.7);
            if (e.hp <= 0) {
              this.onEnemyDestroyed(j, p.owner === 'player');
            }
            break;
          }
        }

        // Check Remote Online Players (player shots only)
        if (!hit && p.owner === 'player' && this.mode === 'online') {
          for (const rp of this.remotePlayers.values()) {
            const hitR = 6.5 + (p.kind === 'mg' ? 1.5 : 3.2);
            if (p.position.distanceTo(rp.position) < hitR) {
              hit = true;
              this.hitMarkerTimer = 0.18;
              this.sound.playHit();
              this.combat.spawnExplosion(p.position, 7, 1.0);
              this.net.sendHit(rp.id, p.damage);
              this.score += 35;
              break;
            }
          }
        }

        // Poppable Map Balloons (Toy Room party balloons / Normandy barrage balloons / Tropical hot air!)
        if (!hit && p.owner === 'player') {
          for (const b of this.world.balloons) {
            if (!b.alive) continue;
            if (p.position.distanceTo(b.mesh.position) < 16) {
              b.alive = false;
              b.mesh.visible = false;
              hit = true;
              this.score += 120;
              this.sound.playPickup();
              this.onGameplayEvent?.('balloon');
              this.combat.spawnExplosion(b.mesh.position, 22, 2.2, [0xff6b6b, 0xfacc15, 0x38bdf8, 0xf472b6, 0x4ade80]);
              this.pushDamagePopup(b.mesh.position, 'POP! +120', '#f472b6', true);
              this.pushFeed('🎈 하늘 풍선 격파! (+120)', '#f472b6');
              break;
            }
          }
        }

        // Check Boss turrets & core
        if (!hit && this.ai.boss && this.ai.boss.alive) {
          const b = this.ai.boss;
          for (const t of b.turrets) {
            if (!t.alive) continue;
            const tPos = t.mesh.getWorldPosition(new THREE.Vector3());
            if (p.position.distanceTo(tPos) < 6.5) {
              t.hp -= p.damage;
              hit = true;
              if (p.owner === 'player') {
                this.hitMarkerTimer = 0.16;
                this.sound.playHit();
              }
              this.combat.spawnExplosion(p.position, 6, 0.9);
              if (t.hp <= 0) {
                t.alive = false;
                t.mesh.visible = false;
                this.score += 350;
                this.screenShake = 0.8;
                this.sound.playExplosion(true);
                this.combat.spawnExplosion(tPos, 24, 2.5);
                this.pushFeed('💥 보스 방어 포탑 파괴! (+350)', '#facc15');
              }
              break;
            }
          }

          if (!hit && p.position.distanceTo(b.position) < b.hitRadius) {
            const turretsAlive = b.turrets.filter((t) => t.alive).length;
            const dmgMult = turretsAlive > 0 ? 0.55 : 1.0;
            b.hp -= p.damage * dmgMult;
            hit = true;
            if (p.owner === 'player') {
              this.hitMarkerTimer = 0.16;
              this.sound.playHit();
              const isCrit = p.kind !== 'mg';
              this.pushDamagePopup(p.position, `-${Math.round(p.damage)}`, isCrit ? '#fb923c' : '#fef08a', isCrit);
            }
            this.combat.spawnExplosion(p.position, 6, 0.9);
            if (b.hp <= 0) {
              const bossPos = b.position.clone();
              this.ai.destroyBoss();
              this.bossDefeated = true;
              this.score += 1500;
              this.kills += 1;
              this.screenShake = 1.8;
              this.sound.playExplosion(true);
              this.combat.spawnExplosion(bossPos, 48, 4.5);
              this.pushFeed('🏆 하늘요새 골드타이탄 격침!! (+1500)', '#22d3ee');
            }
          }
        }
      } else {
        // Enemy projectile vs Player
        if (
          p.damage > 0 &&
          this.flight.invulnerableTimer <= 0 &&
          p.position.distanceTo(this.flight.position) < 4.5
        ) {
          this.playerHp = Math.max(0, this.playerHp - p.damage);
          hit = true;
          this.damageFlashTimer = 0.25;
          this.screenShake = 0.7;
          this.combat.spawnExplosion(p.position, 6, 0.8, [0xef4444, 0xf97316]);
          if (this.playerHp <= 0) {
            this.onPlayerDestroyed();
          }
        }

        // Enemy projectile vs Blue Wingmen (Team Battle)
        if (!hit && p.damage > 0 && this.mode === 'team') {
          for (let j = this.ai.enemies.length - 1; j >= 0; j--) {
            const ally = this.ai.enemies[j];
            if (ally.team !== 'blue') continue;
            if (p.position.distanceTo(ally.position) < ally.hitRadius + 1.5) {
              ally.hp -= p.damage;
              hit = true;
              this.combat.spawnExplosion(p.position, 4, 0.6);
              if (ally.hp <= 0) {
                const pos = ally.position.clone();
                const name = ally.name;
                this.ai.removeEnemy(j);
                this.redScore += 1;
                this.combat.spawnExplosion(pos, 18, 2.0);
                this.pushFeed(`🔴 아군 ${name} 격추됨! (RED +1)`, '#f87171');
                this.ai.spawnEnemy(1, this.flight.position, 'blue');
              }
              break;
            }
          }
        }
      }

      if (hit) {
        if (p.kind === 'nuke') {
          this.detonateNuke(p.position);
        }
        this.scene.remove(p.mesh);
        this.combat.projectiles.splice(i, 1);
      } else if (p.kind === 'nuke' && p.life <= 0.08) {
        this.detonateNuke(p.position);
        this.scene.remove(p.mesh);
        this.combat.projectiles.splice(i, 1);
      }
    }

    // Air Mines vs Red Enemies
    for (let mIdx = this.combat.airMines.length - 1; mIdx >= 0; mIdx--) {
      const m = this.combat.airMines[mIdx];
      if (m.armTimer > 0) continue;
      let triggered = false;
      for (let j = this.ai.enemies.length - 1; j >= 0; j--) {
        const e = this.ai.enemies[j];
        if (e.team !== 'red') continue;
        if (m.position.distanceTo(e.position) < 28) {
          triggered = true;
          e.hp -= 120;
          this.combat.spawnExplosion(m.position, 28, 3.0);
          this.combat.spawnShockwave(m.position, 32, 0xf97316);
          this.sound.playExplosion(true);
          this.screenShake = 0.8;
          if (e.hp <= 0) {
            this.onEnemyDestroyed(j, true);
          }
          break;
        }
      }
      if (triggered) {
        this.scene.remove(m.mesh);
        this.combat.airMines.splice(mIdx, 1);
      }
    }

    // Player vs Pickups
    for (let i = this.combat.pickups.length - 1; i >= 0; i--) {
      const pk = this.combat.pickups[i];
      if (pk.position.distanceTo(this.flight.position) < 12) {
        this.sound.playPickup();
        if (pk.kind === 'repair') {
          this.playerHp = Math.min(this.playerSpec.maxHp, this.playerHp + 45);
          this.pushFeed('💚 기체 수리 완료! (+45 HP)', '#4ade80');
        } else if (pk.kind === 'homing') {
          this.homingAmmo = Math.min(this.playerSpec.maxMissiles + 4, this.homingAmmo + 4);
          this.pushFeed('🚀 유도탄 보급! (+4)', '#fb923c');
        } else if (pk.kind === 'triple') {
          this.tripleAmmo = Math.min(10, this.tripleAmmo + 3);
          this.pushFeed('🎆 트리플 로켓 보급! (+3)', '#c084fc');
        } else {
          this.flight.boostEnergy = 100;
          this.pushFeed('⚡ 터보 부스트 풀충전!', '#38bdf8');
        }
        this.scene.remove(pk.mesh);
        this.combat.pickups.splice(i, 1);
      }
    }
  }

  private onEnemyDestroyed(index: number, byPlayer: boolean): void {
    const e = this.ai.enemies[index];
    const pos = e.position.clone();
    this.ai.removeEnemy(index);

    if (byPlayer) {
      this.kills += 1;
      this.comboCount += 1;
      this.comboTimer = 8.0;
      this.onGameplayEvent?.('kill');
      const comboBonus = this.comboCount >= 2 ? this.comboCount * 50 : 0;
      this.score += e.scoreValue + comboBonus;
      this.screenShake = 0.65;
      this.sound.playExplosion(false);
      if (this.comboCount >= 2) {
        const labels = ['', '', 'DOUBLE KILL!', 'TRIPLE KILL!', 'ACE STREAK!', 'SKY GOD!!'];
        const label = labels[Math.min(5, this.comboCount)];
        this.comboBanner = `${label} (${this.comboCount}x +${comboBonus})`;
        this.comboBannerTimer = 2.2;
        this.sound.playComboChime(this.comboCount);
        this.sound.speakAnnouncer(label);
        if (this.comboCount === 3) this.onGameplayEvent?.('combo3');
      }
      this.pushFeed(`✈️ ${e.name} 격추! (+${e.scoreValue + comboBonus})`, '#fde047');
      if (this.mode === 'tutorial' && this.tutorialStep === 3) {
        this.tutorialPrompt = '🎓 비행 훈련 완료!! 정식 파일럿 임명을 축하합니다!';
        setTimeout(() => {
          if (this.state === 'playing' && this.mode === 'tutorial') this.finishMatch(true);
        }, 1200);
      }
    } else {
      this.pushFeed(`🔵 아군이 ${e.name} 격추! (BLUE +1)`, '#38bdf8');
    }

    if (this.mode === 'team') {
      this.blueScore += 1;
    }

    this.combat.spawnExplosion(pos, 24, 2.3);
    this.combat.spawnDebrisBurst(pos);
    this.combat.spawnShockwave(pos, 18, 0xfb923c);

    if (Math.random() < 0.42) {
      this.combat.spawnPickup(pos);
    }

    if (this.mode === 'dogfight' && this.kills < this.targetKills) {
      this.ai.spawnEnemy(Math.min(4, Math.floor(this.kills / 2)), this.flight.position, 'red');
    } else if (this.mode === 'team' && this.blueScore < this.targetKills) {
      this.ai.spawnEnemy(Math.min(3, Math.floor(this.blueScore / 3)), undefined, 'red');
    } else if (this.mode === 'online') {
      this.ai.spawnEnemy(1, undefined, 'red');
    }
  }

  private onPlayerDestroyed(): void {
    this.deaths += 1;
    if (this.mode === 'team') this.redScore += 1;
    this.sound.playExplosion(true);
    this.combat.spawnExplosion(this.flight.position.clone(), 28, 2.8);
    this.screenShake = 1.5;

    if (this.mode === 'quest' && this.deaths >= 3) {
      this.finishMatch(false);
      return;
    }

    this.playerHp = this.playerSpec.maxHp;
    this.flight.position.set((Math.random() - 0.5) * 160, 140, 220);
    this.flight.yaw = 0;
    this.flight.pitch = 0;
    this.flight.invulnerableTimer = 2.8;
    this.pushFeed('🔄 비상 재출격! (잠시 무적)', '#f87171');
  }

  private checkModeConditions(): void {
    if (this.mode === 'dogfight') {
      if (this.kills >= this.targetKills) this.finishMatch(true);
      else if (this.timeRemaining <= 0) this.finishMatch(this.kills >= 5);
    } else if (this.mode === 'team') {
      if (this.blueScore >= this.targetKills) this.finishMatch(true);
      else if (this.redScore >= this.targetKills) this.finishMatch(false);
      else if (this.timeRemaining <= 0) this.finishMatch(this.blueScore >= this.redScore);
    } else if (this.mode === 'quest') {
      const bossAlive = this.ai.boss !== null && this.ai.boss.alive;
      const redLeft = this.ai.enemies.filter((e) => e.team === 'red').length;
      if (this.wave < 3 && redLeft === 0) {
        this.spawnQuestWave(this.wave + 1);
      } else if (this.wave >= 3 && !bossAlive && this.bossDefeated) {
        this.finishMatch(true);
      } else if (this.timeRemaining <= 0) {
        this.finishMatch(false);
      }
    } else if (this.mode === 'online' && this.timeRemaining <= 0) {
      this.finishMatch(true);
    }
  }

  private detonateNuke(center: THREE.Vector3): void {
    this.sound.playNukeBlast();
    this.combat.spawnShockwave(center, 115, 0xfef08a);
    this.combat.spawnExplosion(center, 55, 5.2, [0xfef08a, 0xf97316, 0xef4444, 0xffffff]);
    this.screenShake = 2.2;

    for (let j = this.ai.enemies.length - 1; j >= 0; j--) {
      const e = this.ai.enemies[j];
      if (e.team !== 'red') continue;
      if (e.position.distanceTo(center) < 120) {
        e.hp -= 260;
        if (e.hp <= 0) {
          this.onEnemyDestroyed(j, true);
        }
      }
    }
    if (this.ai.boss && this.ai.boss.alive && this.ai.boss.position.distanceTo(center) < 140) {
      this.ai.boss.hp -= 280;
    }
    this.pushFeed('☢️ 핵 미사일 대폭발! 광역 타격!!', '#facc15');
  }

  private finishMatch(victory: boolean): void {
    this.state = 'ended';
    document.body.classList.remove('in-flight');
    this.sound.stopEngineHum();
    this.sound.stopBGM();
    this.net.disconnect();
    if (victory) this.sound.playVictory();

    const bonus = victory ? (this.mode === 'quest' ? 600 : 450) : 150;
    const wingMoneyEarned = Math.round(bonus + this.kills * 70 + (this.bossDefeated ? 500 : 0));
    const expEarned = Math.round(this.score * 0.25 + (victory ? 180 : 60));

    this.onMatchEnd({
      mode: this.mode,
      mapId: this.mapId,
      victory,
      kills: this.kills,
      deaths: this.deaths,
      score: this.score,
      blueScore: this.mode === 'team' ? this.blueScore : undefined,
      redScore: this.mode === 'team' ? this.redScore : undefined,
      waveReached: this.wave,
      bossDefeated: this.bossDefeated,
      wingMoneyEarned,
      expEarned,
      durationSec: Math.round(this.matchElapsed),
    });
  }

  private emitHUD(): void {
    const targets: TargetIndicator[] = [];
    const radarBlips: RadarBlip[] = [];

    const playerYaw = this.flight.yaw;
    const cosY = Math.cos(-playerYaw);
    const sinY = Math.sin(-playerYaw);
    const radarRange = 520;

    const projectTarget = (
      id: string,
      name: string,
      worldPos: THREE.Vector3,
      vel: THREE.Vector3 | null,
      hpRatio: number,
      isBoss: boolean,
      isAlly: boolean,
      isPlayer: boolean
    ) => {
      const dist = worldPos.distanceTo(this.flight.position);
      const projected = worldPos.clone().project(this.camera);
      const inFront = projected.z < 1;
      let sx = (projected.x + 1) * 0.5;
      let sy = (1 - projected.y) * 0.5;
      const onScreen = inFront && sx >= 0.03 && sx <= 0.97 && sy >= 0.04 && sy <= 0.96;

      if (!onScreen) {
        let dx = sx - 0.5;
        let dy = sy - 0.5;
        if (!inFront) {
          dx = -dx;
          dy = -dy;
        }
        const len = Math.hypot(dx, dy) || 1;
        sx = 0.5 + (dx / len) * 0.44;
        sy = 0.5 + (dy / len) * 0.42;
      }

      let leadX: number | undefined;
      let leadY: number | undefined;
      if (vel && onScreen && !isAlly && dist < 340) {
        const timeToHit = dist / 330;
        const leadPos = worldPos.clone().addScaledVector(vel, timeToHit);
        const lp = leadPos.project(this.camera);
        if (lp.z < 1) {
          leadX = (lp.x + 1) * 0.5;
          leadY = (1 - lp.y) * 0.5;
        }
      }

      targets.push({
        id,
        name,
        screenX: sx,
        screenY: sy,
        inFront,
        onScreen,
        distance: Math.round(dist),
        hpRatio: Math.max(0, Math.min(1, hpRatio)),
        isBoss,
        isAlly,
        isPlayer,
        isLocked: this.lockedTargetId === id,
        leadX,
        leadY,
      });

      const rx = worldPos.x - this.flight.position.x;
      const rz = worldPos.z - this.flight.position.z;
      const localX = (rx * cosY - rz * sinY) / radarRange;
      const localZ = (rx * sinY + rz * cosY) / radarRange;
      const rLen = Math.hypot(localX, localZ);
      const clampScale = rLen > 0.92 ? 0.92 / rLen : 1;
      radarBlips.push({
        x: localX * clampScale,
        z: localZ * clampScale,
        isBoss,
        isPickup: false,
        color: isBoss ? '#facc15' : isAlly ? '#38bdf8' : isPlayer ? '#f472b6' : '#ef4444',
      });
    };

    for (const e of this.ai.enemies) {
      projectTarget(e.id, e.name, e.position, e.velocity, e.hp / e.maxHp, false, e.team === 'blue', false);
    }
    for (const rp of this.remotePlayers.values()) {
      projectTarget(rp.id, `🌐 ${rp.name}`, rp.position, null, rp.hp / rp.maxHp, false, false, true);
    }
    if (this.ai.boss && this.ai.boss.alive) {
      projectTarget(
        this.ai.boss.id,
        this.ai.boss.name,
        this.ai.boss.position,
        null,
        this.ai.boss.hp / this.ai.boss.maxHp,
        true,
        false,
        false
      );
    }

    for (const pk of this.combat.pickups) {
      const rx = pk.position.x - this.flight.position.x;
      const rz = pk.position.z - this.flight.position.z;
      const localX = (rx * cosY - rz * sinY) / radarRange;
      const localZ = (rx * sinY + rz * cosY) / radarRange;
      if (Math.hypot(localX, localZ) <= 0.95) {
        radarBlips.push({ x: localX, z: localZ, isBoss: false, isPickup: true, color: '#4ade80' });
      }
    }

    const bossAlive = this.ai.boss && this.ai.boss.alive;

    const floatingDamages: FloatingDamage[] = [];
    for (const dp of this.damagePopups) {
      const proj = dp.worldPos.clone().project(this.camera);
      if (proj.z < 1) {
        floatingDamages.push({
          id: dp.id,
          text: dp.text,
          screenX: (proj.x + 1) * 0.5,
          screenY: (1 - proj.y) * 0.5,
          color: dp.color,
          opacity: Math.max(0, dp.life / dp.maxLife),
          crit: dp.crit,
        });
      }
    }

    // Nearest off-center enemy direction angle for center crosshair pointer
    let nearestEnemyAngleRad: number | null = null;
    let closestDist = Infinity;
    for (const t of targets) {
      if (t.isAlly) continue;
      if (t.distance < closestDist) {
        closestDist = t.distance;
        const dx = t.screenX - 0.5;
        const dy = t.screenY - 0.5;
        if (Math.hypot(dx, dy) > 0.14 || !t.inFront) {
          nearestEnemyAngleRad = Math.atan2(dy, dx);
        } else {
          nearestEnemyAngleRad = null;
        }
      }
    }

    this.onHUDUpdate({
      mode: this.mode,
      mapId: this.mapId,
      hp: Math.ceil(this.playerHp),
      maxHp: this.playerSpec.maxHp,
      boost: this.flight.boostEnergy,
      isBoosting: this.flight.isBoosting,
      isVerticalBoosting: this.flight.isVerticalBoosting,
      isRolling: this.flight.isRolling,
      rollCooldownRatio: this.flight.getRollCooldownRatio(),
      speedKmh: Math.round(this.flight.speed * 7.2),
      altitude: Math.round(this.flight.position.y * 3),
      secondaryWeapon: this.secondaryWeapon,
      homingAmmo: this.homingAmmo,
      tripleAmmo: this.tripleAmmo,
      mineAmmo: this.mineAmmo,
      nukeAmmo: this.nukeAmmo,
      cameraMode: this.cameraMode,
      score: this.score,
      kills: this.kills,
      deaths: this.deaths,
      targetKills: this.targetKills,
      blueScore: this.blueScore,
      redScore: this.redScore,
      onlinePlayersCount: this.remotePlayers.size + 1,
      onlineRoomCode: this.net.roomCode,
      onlineConnected: this.net.connected,
      timeRemaining: Math.ceil(this.timeRemaining),
      wave: this.wave,
      enemiesAlive: this.ai.enemies.filter((e) => e.team === 'red').length + (bossAlive ? 1 : 0),
      bossName: bossAlive ? this.ai.boss!.name : null,
      bossHpRatio: bossAlive ? Math.max(0, this.ai.boss!.hp / this.ai.boss!.maxHp) : 0,
      bossTurretsAlive: bossAlive ? this.ai.boss!.turrets.filter((t) => t.alive).length : 0,
      mouseNormX: this.mouseNormX,
      mouseNormY: this.mouseNormY,
      lockProgress: this.lockProgress,
      lockedTargetId: this.lockedTargetId,
      hitMarkerTimer: this.hitMarkerTimer,
      damageFlashTimer: this.damageFlashTimer,
      comboCount: this.comboCount,
      comboBanner: this.comboBanner,
      bankRad: this.flight.bank,
      pitchRad: this.flight.pitch,
      nearestEnemyAngleRad,
      floatingDamages,
      tutorialPrompt: this.mode === 'tutorial' ? this.tutorialPrompt : null,
      fps: this.fps,
      showFps: this.showFps,
      warningText: this.flight.warningText,
      targets,
      radarBlips,
      killFeed: [...this.killFeed],
      paused: this.state === 'paused',
    });
  }
}
