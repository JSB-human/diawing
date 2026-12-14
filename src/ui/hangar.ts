import { AIRCRAFT_LIST, getAircraftById, getRankForExp } from '../game/aircraftData';
import { LeaderboardEntry, RoomSummary } from '../game/api';
import { ACHIEVEMENTS } from '../game/missions';
import { ChatMessage, LobbyRoomState } from '../game/network';
import { MAP_LIST } from '../game/storage';
import { GameMode, GraphicsQuality, MapId, MatchResult, SaveData, SkinId } from '../game/types';
import { ICONS } from './icons';

export interface HangarCallbacks {
  onSelectAircraft: (id: string) => void;
  onPreviewAircraft: (id: string) => void;
  onBuyAircraft: (id: string) => void;
  onUnlockAll: () => void;
  onSelectMap: (mapId: MapId) => void;
  onSelectSkin: (skin: SkinId) => void;
  onToggleCatEars: () => void;
  onToggleSharkMouth: () => void;
  onUpgradeStat: (stat: 'engine' | 'armor' | 'weapon') => void;
  onUpdateFlightSettings: (sensitivity: number, invertY: boolean) => void;
  onUpdateSystemSettings: (opts: {
    graphicsQuality: GraphicsQuality;
    bgmVolume: number;
    sfxVolume: number;
    showFps: boolean;
    voiceAnnouncer: boolean;
    nickname: string;
  }) => void;
  onClaimMission: (missionId: string) => void;
  onOpenLeaderboard: () => Promise<LeaderboardEntry[]>;
  onFetchRooms: () => Promise<RoomSummary[]>;
  onJoinLobby: (roomCode: string) => void;
  onLeaveLobby: () => void;
  onLobbyReady: (ready: boolean) => void;
  onLobbyStart: () => void;
  onSendChat: (text: string) => void;
  onUpdateOnlineSettings: (nickname: string, roomCode: string) => void;
  onStartMatch: (mode: GameMode) => void;
  onToggleSound: () => void;
}

export class HangarUI {
  private container: HTMLElement;
  private resultContainer: HTMLElement;
  private callbacks: HangarCallbacks;
  private selectedMode: GameMode = 'dogfight';
  private showSettings = false;
  private activeTab: 'hangar' | 'lobby' | 'missions' | 'leaderboard' = 'hangar';
  private leaderboardData: LeaderboardEntry[] = [];
  private openRooms: RoomSummary[] = [];
  private lobbyRoom: LobbyRoomState | null = null;
  private lobbyMyId: string | null = null;
  private chatLog: ChatMessage[] = [];
  private copyToast = '';

  constructor(container: HTMLElement, resultContainer: HTMLElement, callbacks: HangarCallbacks) {
    this.container = container;
    this.resultContainer = resultContainer;
    this.callbacks = callbacks;
  }

  public setLobbyState(room: LobbyRoomState | null, myId: string | null, save: SaveData): void {
    this.lobbyRoom = room;
    this.lobbyMyId = myId;
    if (this.activeTab === 'lobby') this.renderHangar(save);
  }

  public appendChat(msg: ChatMessage, save: SaveData): void {
    this.chatLog.push(msg);
    if (this.chatLog.length > 30) this.chatLog.shift();
    if (this.activeTab === 'lobby') this.renderHangar(save);
  }

  public openLobbyForInvite(save: SaveData): void {
    this.activeTab = 'lobby';
    this.renderHangar(save);
    this.callbacks.onJoinLobby(save.roomCode);
  }

  public renderHangar(save: SaveData): void {
    const rankInfo = getRankForExp(save.exp);
    const activePlane = getAircraftById(save.selectedAircraftId);
    const allUnlocked = AIRCRAFT_LIST.every((a) => save.unlockedAircraftIds.includes(a.id));
    const claimableCount = save.dailyMissions.filter((m) => m.progress >= m.target && !m.claimed).length;

    const mapSegHtml = MAP_LIST.map((m) => {
      const active = save.selectedMapId === m.id;
      return `<button class="seg-btn ${active ? 'active' : ''}" data-map="${m.id}" title="${m.description}">${m.name}</button>`;
    }).join('');

    const dockCardsHtml = AIRCRAFT_LIST.map((plane) => {
      const unlocked = save.unlockedAircraftIds.includes(plane.id);
      const selected = save.selectedAircraftId === plane.id;
      const canAfford = save.wingMoney >= plane.cost;

      return `
        <div class="gw-plane-slot ${selected ? 'selected' : ''} ${!unlocked ? 'locked' : ''}" data-id="${plane.id}">
          <div class="slot-meta">
            <span class="tier-tag">T${plane.tier}</span>
            <span class="type-tag ${plane.aircraftClass}">${plane.aircraftClass === 'prop' ? 'PROP' : 'JET'}</span>
          </div>
          <div class="slot-name">${plane.koreanName}</div>
          <div class="slot-en">${plane.name}</div>
          <div class="slot-foot">
            ${
              selected
                ? `<span class="tag-ready"><span class="ico-xs">${ICONS.check}</span> 출격 대기</span>`
                : unlocked
                ? `<button class="btn-slot-pick" data-equip="${plane.id}">탑승</button>`
                : `<button class="btn-slot-buy ${canAfford ? '' : 'disabled'}" data-buy="${plane.id}" ${canAfford ? '' : 'disabled'}>
                    <span class="ico-xs">${ICONS.lock}</span> ${plane.cost.toLocaleString()} W
                  </button>`
            }
          </div>
        </div>
      `;
    }).join('');

    const settingsPopover = this.showSettings
      ? `
        <div class="gw-popover">
          <div class="pop-head">
            <strong>환경 설정</strong>
            <button id="btn-close-help" class="pop-close">✕</button>
          </div>
          <div class="pop-body">
            <label class="f-row">
              <span>파일럿 콜사인</span>
              <input id="inp-sys-nick" type="text" maxlength="12" value="${save.nickname}" />
            </label>
            <label class="f-row">
              <span>그래픽 품질</span>
              <select id="sel-gfx">
                <option value="low" ${save.graphicsQuality === 'low' ? 'selected' : ''}>낮음 (고속)</option>
                <option value="medium" ${save.graphicsQuality === 'medium' ? 'selected' : ''}>중간 (권장)</option>
                <option value="high" ${save.graphicsQuality === 'high' ? 'selected' : ''}>높음 (최상)</option>
              </select>
            </label>
            <label class="f-row">
              <span>마우스 민감도 (${save.mouseSensitivity.toFixed(1)}x)</span>
              <input id="inp-sens" type="range" min="0.5" max="1.8" step="0.1" value="${save.mouseSensitivity}" />
            </label>
            <label class="f-row">
              <span>BGM 음량 (${Math.round(save.bgmVolume * 100)}%)</span>
              <input id="inp-bgm" type="range" min="0" max="1" step="0.05" value="${save.bgmVolume}" />
            </label>
            <label class="f-row">
              <span>효과음 음량 (${Math.round(save.sfxVolume * 100)}%)</span>
              <input id="inp-sfx" type="range" min="0" max="1" step="0.05" value="${save.sfxVolume}" />
            </label>
            <label class="f-check"><span>Y축 상하 반전</span><input id="inp-inverty" type="checkbox" ${save.invertY ? 'checked' : ''} /></label>
            <label class="f-check"><span>FPS 표시</span><input id="inp-fps" type="checkbox" ${save.showFps ? 'checked' : ''} /></label>
            <label class="f-check"><span>보이스 아나운서</span><input id="inp-voice" type="checkbox" ${save.voiceAnnouncer ? 'checked' : ''} /></label>
          </div>
        </div>
      `
      : '';

    let overlayContent = '';
    if (this.activeTab === 'missions') {
      overlayContent = `
        <div class="gw-overlay">
          <div class="gw-sheet">
            <div class="sheet-head">
              <h3>일일 미션 & 파일럿 업적</h3>
              <button class="btn-close-sheet">닫기</button>
            </div>
            <div class="sheet-label">오늘의 작전 목표</div>
            <div class="mission-stack">
              ${save.dailyMissions
                .map((m) => {
                  const done = m.progress >= m.target;
                  const pct = Math.min(100, (m.progress / m.target) * 100);
                  return `
                    <div class="m-card">
                      <div class="m-main">
                        <strong>${m.title}</strong>
                        <div class="m-track"><i style="width:${pct}%"></i></div>
                        <small>${Math.min(m.progress, m.target)} / ${m.target} · 보상 +${m.rewardMoney} W</small>
                      </div>
                      ${
                        m.claimed
                          ? `<span class="m-state done">완료</span>`
                          : done
                          ? `<button class="btn-gw-orange sm" data-claim="${m.id}">수령</button>`
                          : `<span class="m-state">진행중</span>`
                      }
                    </div>
                  `;
                })
                .join('')}
            </div>
            <div class="sheet-label" style="margin-top:14px">파일럿 훈장 (${save.unlockedAchievements.length}/${ACHIEVEMENTS.length})</div>
            <div class="medal-grid">
              ${ACHIEVEMENTS.map((a) => {
                const got = save.unlockedAchievements.includes(a.id);
                return `<div class="medal-card ${got ? 'earned' : ''}">
                  <div class="medal-dot">${got ? ICONS.check : ICONS.lock}</div>
                  <div><strong>${a.title}</strong><small>${a.desc}</small></div>
                </div>`;
              }).join('')}
            </div>
          </div>
        </div>
      `;
    } else if (this.activeTab === 'leaderboard') {
      overlayContent = `
        <div class="gw-overlay">
          <div class="gw-sheet">
            <div class="sheet-head">
              <h3>글로벌 에이스 랭킹</h3>
              <button class="btn-close-sheet">닫기</button>
            </div>
            <div class="rank-table">
              ${
                this.leaderboardData.length === 0
                  ? `<div class="empty-msg">랭킹 불러오는 중...</div>`
                  : this.leaderboardData
                      .map((row) => {
                        const rInfo = getRankForExp(row.exp);
                        const isMe = row.nickname === save.nickname;
                        return `<div class="rk-row ${isMe ? 'me' : ''}">
                          <span class="rk-no">${row.rank}</span>
                          <span class="rk-name"><b>${row.nickname}</b> <small>${rInfo.current.title}</small></span>
                          <span class="rk-kills">${row.totalKills} 격추</span>
                          <span class="rk-exp">${row.exp.toLocaleString()} EXP</span>
                        </div>`;
                      })
                      .join('')
              }
            </div>
          </div>
        </div>
      `;
    } else if (this.activeTab === 'lobby') {
      const me = this.lobbyRoom?.players.find((p) => p.id === this.lobbyMyId);
      const isHost = Boolean(me?.isHost);
      overlayContent = `
        <div class="gw-overlay">
          <div class="gw-sheet wide">
            <div class="sheet-head">
              <h3>멀티플레이어 대전 로비</h3>
              <button class="btn-close-sheet">닫기</button>
            </div>
            ${
              !this.lobbyRoom
                ? `
                  <div class="lobby-bar">
                    <input id="inp-lobby-room" type="text" maxlength="12" value="${save.roomCode}" placeholder="방 코드 (예: SKY-1)" />
                    <button id="btn-lobby-join" class="btn-gw-blue">방 입장 / 생성</button>
                    <button id="btn-lobby-refresh" class="btn-gw-light">새로고침</button>
                  </div>
                  <div class="sheet-label">열린 대전 방 (${this.openRooms.length})</div>
                  <div class="room-stack">
                    ${
                      this.openRooms.length === 0
                        ? `<div class="empty-msg">현재 대기 중인 방이 없습니다. 방 코드를 입력해 새 방을 열어보세요.</div>`
                        : this.openRooms
                            .map(
                              (rm) => `
                            <div class="room-item">
                              <div><b>[${rm.roomCode}]</b> 방장 ${rm.hostName} · ${rm.mapId}</div>
                              <div class="room-act">
                                <span>${rm.playerCount}/${rm.maxPlayers}명</span>
                                <button class="btn-gw-blue sm" data-join-room="${rm.roomCode}">입장</button>
                              </div>
                            </div>
                          `
                            )
                            .join('')
                    }
                  </div>
                `
                : `
                  <div class="wr-header">
                    <div>
                      <strong>대기실 [${this.lobbyRoom.roomCode}]</strong>
                      <small>방장 ${this.lobbyRoom.hostName} · ${this.lobbyRoom.players.length}/8명</small>
                    </div>
                    <div class="wr-tools">
                      <button id="btn-copy-invite" class="btn-gw-light sm"><span class="ico-xs">${ICONS.link}</span> 초대 링크</button>
                      <button id="btn-leave-lobby" class="btn-gw-light sm">나가기</button>
                    </div>
                  </div>
                  ${this.copyToast ? `<div class="toast-ok">${this.copyToast}</div>` : ''}
                  <div class="wr-grid">
                    <div class="wr-list">
                      ${this.lobbyRoom.players
                        .map(
                          (p) => `
                        <div class="wr-player ${p.team}">
                          <span><b>${p.name}</b> <small>${getAircraftById(p.aircraftId).koreanName}</small></span>
                          <span class="wr-state ${p.ready || p.isHost ? 'ok' : ''}">${p.isHost ? 'HOST' : p.ready ? 'READY' : '대기'}</span>
                        </div>
                      `
                        )
                        .join('')}
                    </div>
                    <div class="wr-chat">
                      <div class="wr-chat-log">
                        ${
                          this.chatLog.length === 0
                            ? `<div class="empty-msg">대기실 채팅을 입력해 보세요.</div>`
                            : this.chatLog.map((c) => `<div><b>${c.fromName}</b>: ${c.text}</div>`).join('')
                        }
                      </div>
                      <div class="wr-chat-form">
                        <input id="inp-lobby-chat" type="text" maxlength="100" placeholder="메시지 입력..." />
                        <button id="btn-send-chat" class="btn-gw-blue sm">전송</button>
                      </div>
                    </div>
                  </div>
                  <div class="wr-foot">
                    ${
                      isHost
                        ? `<button id="btn-lobby-start" class="btn-gw-orange">전원 동시 출격</button>`
                        : `<button id="btn-lobby-ready" class="btn-gw-blue">${me?.ready ? '준비 해제' : '출격 준비 (READY)'}</button>`
                    }
                  </div>
                `
            }
          </div>
        </div>
      `;
    }

    this.container.innerHTML = `
      <header class="gw-topbar">
        <div class="gw-brand">
          <span class="gw-emblem">${ICONS.wing}</span>
          <div class="gw-title-wrap">
            <span class="gw-title">DIAWING</span>
            <span class="gw-ver">GOLDWING REMASTER</span>
          </div>
        </div>

        <nav class="gw-tabs">
          <button class="gw-tab ${this.activeTab === 'hangar' ? 'active' : ''}" data-tab="hangar"><span class="ico-sm">${ICONS.hangar}</span>격납고</button>
          <button class="gw-tab ${this.activeTab === 'lobby' ? 'active' : ''}" data-tab="lobby"><span class="ico-sm">${ICONS.lobby}</span>멀티 로비</button>
          <button class="gw-tab ${this.activeTab === 'missions' ? 'active' : ''}" data-tab="missions"><span class="ico-sm">${ICONS.mission}</span>미션·업적${claimableCount > 0 ? `<i class="tab-badge">${claimableCount}</i>` : ''}</button>
          <button class="gw-tab ${this.activeTab === 'leaderboard' ? 'active' : ''}" data-tab="leaderboard"><span class="ico-sm">${ICONS.trophy}</span>랭킹</button>
          <button id="btn-open-tutorial" class="gw-tab"><span class="ico-sm">${ICONS.school}</span>비행 훈련</button>
        </nav>

        <div class="gw-pilot-bar">
          <div class="pilot-pill">
            <span class="p-rank">${rankInfo.current.title}</span>
            <b class="p-nick">${save.nickname}</b>
            <span class="p-money">${save.wingMoney.toLocaleString()} <small>W</small></span>
          </div>
          <button id="btn-help-toggle" class="gw-icon-btn ${this.showSettings ? 'active' : ''}" title="환경 설정">${ICONS.gear}</button>
          <button id="btn-sound-toggle" class="gw-icon-btn" title="사운드">${save.soundEnabled ? ICONS.soundOn : ICONS.soundOff}</button>
        </div>
      </header>

      ${settingsPopover}
      ${overlayContent}

      <div class="gw-middle">
        <aside class="gw-left-panel">
          <div class="gw-card">
            <div class="card-head-row">
              <div>
                <span class="tier-tag">TIER ${activePlane.tier}</span>
                <span class="type-tag ${activePlane.aircraftClass}">${activePlane.aircraftClass === 'prop' ? '프로펠러' : '제트기'}</span>
                <h1 class="p-heading">${activePlane.koreanName}</h1>
              </div>
            </div>
            <p class="p-desc">${activePlane.description}</p>

            <div class="stat-grid">
              <div class="st-row"><span>속도</span><div class="st-bar"><i style="width:${Math.min(100, activePlane.statSpeed + save.upgrades.engine * 4)}%"></i></div><b>${Math.min(100, activePlane.statSpeed + save.upgrades.engine * 4)}</b></div>
              <div class="st-row"><span>기동</span><div class="st-bar"><i style="width:${Math.min(100, activePlane.statAgility + save.upgrades.engine * 3)}%"></i></div><b>${Math.min(100, activePlane.statAgility + save.upgrades.engine * 3)}</b></div>
              <div class="st-row"><span>장갑</span><div class="st-bar"><i style="width:${Math.min(100, activePlane.statArmor + save.upgrades.armor * 5)}%"></i></div><b>${Math.min(100, activePlane.statArmor + save.upgrades.armor * 5)}</b></div>
              <div class="st-row"><span>화력</span><div class="st-bar"><i style="width:${Math.min(100, activePlane.statFirepower + save.upgrades.weapon * 5)}%"></i></div><b>${Math.min(100, activePlane.statFirepower + save.upgrades.weapon * 5)}</b></div>
            </div>

            <div class="upg-row">
              ${(['engine', 'armor', 'weapon'] as const)
                .map((key) => {
                  const labels = { engine: '엔진', armor: '장갑', weapon: '화력' };
                  const lv = save.upgrades[key];
                  const cost = 200 + lv * 180;
                  const maxed = lv >= 4;
                  const afford = save.wingMoney >= cost;
                  return `<button class="gw-upg-btn ${maxed ? 'max' : afford ? '' : 'disabled'}" data-upg="${key}" ${maxed || !afford ? 'disabled' : ''}>
                    <b>${labels[key]} Lv.${lv + 1}</b>
                    <span>${maxed ? 'MAX' : `${cost} W`}</span>
                  </button>`;
                })
                .join('')}
            </div>

            <div class="paint-row">
              <div class="swatches">
                <button class="sw ${save.skin === 'default' ? 'active' : ''}" data-skin="default" style="background:linear-gradient(135deg,#0078e7,#f59e0b)" title="기본"></button>
                <button class="sw ${save.skin === 'gold' ? 'active' : ''}" data-skin="gold" style="background:#f59e0b" title="골드"></button>
                <button class="sw ${save.skin === 'pink' ? 'active' : ''}" data-skin="pink" style="background:#ec4899" title="핑크"></button>
                <button class="sw ${save.skin === 'camo' ? 'active' : ''}" data-skin="camo" style="background:#4d7c0f" title="카모"></button>
                <button class="sw ${save.skin === 'black' ? 'active' : ''}" data-skin="black" style="background:#1e293b" title="블랙"></button>
              </div>
              <div class="deco-toggles">
                <button id="btn-cat-ears" class="deco-btn ${save.catEars ? 'active' : ''}">고양이 귀</button>
                <button id="btn-shark-mouth" class="deco-btn ${save.sharkMouth ? 'active' : ''}">상어 입</button>
              </div>
            </div>
          </div>

          <div class="gw-card sortie-box">
            <div class="box-label">전장 선택</div>
            <div class="seg-group">${mapSegHtml}</div>

            <div class="box-label" style="margin-top:9px">전투 모드</div>
            <div class="mode-2x2">
              <button class="m-opt ${this.selectedMode === 'dogfight' ? 'active' : ''}" data-mode="dogfight"><b>개인전</b><span>AI 10킬</span></button>
              <button class="m-opt ${this.selectedMode === 'team' ? 'active' : ''}" data-mode="team"><b>4:4 팀전</b><span>BLUE vs RED</span></button>
              <button class="m-opt ${this.selectedMode === 'quest' ? 'active' : ''}" data-mode="quest"><b>보스 퀘스트</b><span>하늘요새</span></button>
              <button class="m-opt ${this.selectedMode === 'online' ? 'active' : ''}" data-mode="online"><b>빠른 온라인</b><span>방 ${save.roomCode}</span></button>
            </div>

            <button id="btn-sortie" class="btn-gw-orange launch">
              <span class="ico-sm">${ICONS.play}</span>
              <span>출격하기</span>
            </button>
          </div>
        </aside>

        <div class="stage-hint">드래그: 기체 회전 · 스크롤: 확대/축소</div>
      </div>

      <footer class="gw-dock">
        <div class="dock-bar">
          <span class="dock-label">격납고 기체 (${AIRCRAFT_LIST.length}기)</span>
          ${!allUnlocked ? `<button id="btn-unlock-all" class="btn-gw-light sm">전체 기체 무료 해금</button>` : ''}
        </div>
        <div class="gw-dock-scroll">
          ${dockCardsHtml}
        </div>
      </footer>
    `;

    this.bindHangarEvents(save);
  }

  private bindHangarEvents(save: SaveData): void {
    this.container.querySelector('#btn-sound-toggle')?.addEventListener('click', () => this.callbacks.onToggleSound());
    this.container.querySelector('#btn-help-toggle')?.addEventListener('click', () => {
      this.showSettings = !this.showSettings;
      this.renderHangar(save);
    });
    this.container.querySelector('#btn-close-help')?.addEventListener('click', () => {
      this.showSettings = false;
      this.renderHangar(save);
    });
    this.container.querySelector('#btn-open-tutorial')?.addEventListener('click', () => {
      this.callbacks.onStartMatch('tutorial');
    });

    this.container.querySelectorAll<HTMLButtonElement>('.gw-tab[data-tab]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const tab = btn.dataset.tab as 'hangar' | 'lobby' | 'missions' | 'leaderboard';
        this.activeTab = tab;
        this.renderHangar(save);
        if (tab === 'leaderboard') {
          this.leaderboardData = await this.callbacks.onOpenLeaderboard();
          if (this.activeTab === 'leaderboard') this.renderHangar(save);
        } else if (tab === 'lobby') {
          this.openRooms = await this.callbacks.onFetchRooms();
          if (this.activeTab === 'lobby') this.renderHangar(save);
        }
      });
    });

    this.container.querySelector('.btn-close-sheet')?.addEventListener('click', () => {
      this.activeTab = 'hangar';
      this.renderHangar(save);
    });

    this.container.querySelector('#btn-unlock-all')?.addEventListener('click', () => this.callbacks.onUnlockAll());
    this.container.querySelector('#btn-cat-ears')?.addEventListener('click', () => this.callbacks.onToggleCatEars());
    this.container.querySelector('#btn-shark-mouth')?.addEventListener('click', () => this.callbacks.onToggleSharkMouth());

    this.container.querySelectorAll<HTMLButtonElement>('.sw').forEach((btn) => {
      btn.addEventListener('click', () => this.callbacks.onSelectSkin(btn.dataset.skin as SkinId));
    });
    this.container.querySelectorAll<HTMLButtonElement>('.seg-btn[data-map]').forEach((btn) => {
      btn.addEventListener('click', () => this.callbacks.onSelectMap(btn.dataset.map as MapId));
    });
    this.container.querySelectorAll<HTMLButtonElement>('.m-opt').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedMode = btn.dataset.mode as GameMode;
        this.renderHangar(save);
      });
    });
    this.container.querySelector('#btn-sortie')?.addEventListener('click', () => {
      this.callbacks.onStartMatch(this.selectedMode);
    });

    this.container.querySelectorAll<HTMLButtonElement>('[data-upg]').forEach((btn) => {
      btn.addEventListener('click', () => this.callbacks.onUpgradeStat(btn.dataset.upg as 'engine' | 'armor' | 'weapon'));
    });
    this.container.querySelectorAll<HTMLButtonElement>('[data-equip]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.callbacks.onSelectAircraft(btn.dataset.equip!);
      });
    });
    this.container.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.callbacks.onBuyAircraft(btn.dataset.buy!);
      });
    });
    this.container.querySelectorAll<HTMLElement>('.gw-plane-slot').forEach((card) => {
      card.addEventListener('click', () => {
        const id = card.dataset.id!;
        if (save.unlockedAircraftIds.includes(id)) this.callbacks.onSelectAircraft(id);
        else this.callbacks.onPreviewAircraft(id);
      });
    });

    const sensInput = this.container.querySelector<HTMLInputElement>('#inp-sens');
    const invInput = this.container.querySelector<HTMLInputElement>('#inp-inverty');
    const syncFlight = () => {
      if (sensInput && invInput) this.callbacks.onUpdateFlightSettings(Number(sensInput.value), invInput.checked);
    };
    sensInput?.addEventListener('change', syncFlight);
    invInput?.addEventListener('change', syncFlight);

    const sysNick = this.container.querySelector<HTMLInputElement>('#inp-sys-nick');
    const selGfx = this.container.querySelector<HTMLSelectElement>('#sel-gfx');
    const inpBgm = this.container.querySelector<HTMLInputElement>('#inp-bgm');
    const inpSfx = this.container.querySelector<HTMLInputElement>('#inp-sfx');
    const inpFps = this.container.querySelector<HTMLInputElement>('#inp-fps');
    const inpVoice = this.container.querySelector<HTMLInputElement>('#inp-voice');
    const syncSys = () => {
      if (!selGfx || !inpBgm || !inpSfx || !inpFps || !inpVoice || !sysNick) return;
      this.callbacks.onUpdateSystemSettings({
        graphicsQuality: selGfx.value as GraphicsQuality,
        bgmVolume: Number(inpBgm.value),
        sfxVolume: Number(inpSfx.value),
        showFps: inpFps.checked,
        voiceAnnouncer: inpVoice.checked,
        nickname: sysNick.value.trim() || save.nickname,
      });
    };
    [sysNick, selGfx, inpBgm, inpSfx, inpFps, inpVoice].forEach((el) => el?.addEventListener('change', syncSys));

    this.container.querySelectorAll<HTMLButtonElement>('[data-claim]').forEach((btn) => {
      btn.addEventListener('click', () => this.callbacks.onClaimMission(btn.dataset.claim!));
    });
    this.container.querySelector('#btn-lobby-join')?.addEventListener('click', () => {
      const code = this.container.querySelector<HTMLInputElement>('#inp-lobby-room')?.value.trim() || 'SKY-1';
      this.callbacks.onJoinLobby(code);
    });
    this.container.querySelector('#btn-lobby-refresh')?.addEventListener('click', async () => {
      this.openRooms = await this.callbacks.onFetchRooms();
      this.renderHangar(save);
    });
    this.container.querySelectorAll<HTMLButtonElement>('[data-join-room]').forEach((btn) => {
      btn.addEventListener('click', () => this.callbacks.onJoinLobby(btn.dataset.joinRoom!));
    });
    this.container.querySelector('#btn-leave-lobby')?.addEventListener('click', () => this.callbacks.onLeaveLobby());
    this.container.querySelector('#btn-copy-invite')?.addEventListener('click', () => {
      if (!this.lobbyRoom) return;
      const url = `${window.location.origin}/?room=${encodeURIComponent(this.lobbyRoom.roomCode)}`;
      navigator.clipboard?.writeText(url).catch(() => {});
      this.copyToast = `초대 링크가 복사되었습니다: ${url}`;
      this.renderHangar(save);
      setTimeout(() => {
        this.copyToast = '';
      }, 3000);
    });
    this.container.querySelector('#btn-lobby-ready')?.addEventListener('click', () => {
      const me = this.lobbyRoom?.players.find((p) => p.id === this.lobbyMyId);
      this.callbacks.onLobbyReady(!me?.ready);
    });
    this.container.querySelector('#btn-lobby-start')?.addEventListener('click', () => {
      this.activeTab = 'hangar';
      this.callbacks.onLobbyStart();
    });
    const sendChat = () => {
      const inp = this.container.querySelector<HTMLInputElement>('#inp-lobby-chat');
      if (inp && inp.value.trim()) {
        this.callbacks.onSendChat(inp.value.trim());
        inp.value = '';
      }
    };
    this.container.querySelector('#btn-send-chat')?.addEventListener('click', sendChat);
    this.container.querySelector('#inp-lobby-chat')?.addEventListener('keydown', (e) => {
      if ((e as KeyboardEvent).key === 'Enter') sendChat();
    });
  }

  public renderResult(result: MatchResult, onRetry: () => void, onBackToHangar: () => void): void {
    const modeNames: Record<GameMode, string> = {
      dogfight: '개인전 도그파이트',
      team: '4:4 팀전',
      quest: '보스 퀘스트',
      online: '온라인 대전',
      tutorial: '비행 훈련',
    };
    this.resultContainer.classList.remove('hidden');
    this.resultContainer.innerHTML = `
      <div class="gw-sheet result-sheet ${result.victory ? 'win' : 'lose'}">
        <div class="res-badge">${result.victory ? 'MISSION CLEAR' : 'MISSION FAILED'}</div>
        <h2>${result.victory ? '작전 성공!' : '기체 격추'}</h2>
        <div class="res-grid">
          <div class="res-cell"><span>전투 모드</span><b>${modeNames[result.mode]}</b></div>
          <div class="res-cell"><span>격추</span><b>${result.kills} 기</b></div>
          <div class="res-cell"><span>점수</span><b>${result.score.toLocaleString()}</b></div>
          <div class="res-cell"><span>비행 시간</span><b>${result.durationSec}초</b></div>
          ${result.mode === 'team' ? `<div class="res-cell wide"><span>팀 스코어</span><b>BLUE ${result.blueScore} : ${result.redScore} RED</b></div>` : ''}
        </div>
        <div class="res-rewards">
          <span class="rw-pill gold">+${result.wingMoneyEarned.toLocaleString()} W</span>
          <span class="rw-pill blue">+${result.expEarned.toLocaleString()} EXP</span>
        </div>
        <div class="res-actions">
          <button id="btn-result-retry" class="btn-gw-orange">다시 출격</button>
          <button id="btn-result-hangar" class="btn-gw-light">격납고로</button>
        </div>
      </div>
    `;

    this.resultContainer.querySelector('#btn-result-retry')!.addEventListener('click', () => {
      this.resultContainer.classList.add('hidden');
      onRetry();
    });
    this.resultContainer.querySelector('#btn-result-hangar')!.addEventListener('click', () => {
      this.resultContainer.classList.add('hidden');
      onBackToHangar();
    });
  }
}
