import { HUDState } from '../game/types';
import { ICONS } from './icons';

export class HUDRenderer {
  private container: HTMLElement;
  private onResume: () => void;
  private onExitToHangar: () => void;

  private damageOverlay!: HTMLElement;
  private speedLines!: HTMLElement;
  private comboEl!: HTMLElement;
  private tutorialEl!: HTMLElement;
  private fpsEl!: HTMLElement;
  private damagePopupsLayer!: HTMLElement;
  private horizonEl!: HTMLElement;
  private noseArrowEl!: HTMLElement;
  private armedTagEl!: HTMLElement;
  private targetsLayer!: HTMLElement;
  private mouseRing!: HTMLElement;
  private tetherLine!: SVGLineElement;
  private hitMarker!: HTMLElement;
  private radarDots!: HTMLElement;
  private topInfo!: HTMLElement;
  private bossBarWrap!: HTMLElement;
  private warningEl!: HTMLElement;
  private killFeedEl!: HTMLElement;
  private bottomCenter!: HTMLElement;
  private weaponBox!: HTMLElement;
  private pauseModal!: HTMLElement;

  constructor(container: HTMLElement, onResume: () => void, onExitToHangar: () => void) {
    this.container = container;
    this.onResume = onResume;
    this.onExitToHangar = onExitToHangar;
    this.buildDOM();
  }

  private buildDOM(): void {
    this.container.innerHTML = `
      <div class="hud-damage-flash"></div>
      <div class="hud-speed-lines"></div>
      <div class="hud-targets-layer"></div>
      <div class="hud-damage-popups"></div>

      <svg class="hud-tether-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
        <line class="hud-tether-line" x1="50" y1="50" x2="50" y2="50" />
      </svg>

      <div class="hud-horizon">
        <div class="hz-tick left"></div>
        <div class="hz-tick right"></div>
      </div>

      <!-- Nearest-Enemy Direction Chevron orbiting center -->
      <div class="hud-nose-arrow hidden">
        <div class="nose-chevron">▶</div>
      </div>

      <div class="hud-crosshair">
        <div class="ch-ring"></div>
        <div class="ch-dot"></div>
        <div class="hud-hit-marker">✕</div>
        <div class="ch-armed-tag"></div>
      </div>

      <div class="hud-mouse-ring"></div>

      <div class="hud-fps hidden">60 FPS</div>

      <div class="hud-top-bar">
        <div class="gw-scoreboard"></div>
      </div>

      <div class="hud-boss-bar hidden"></div>
      <div class="hud-tutorial-banner hidden"></div>
      <div class="hud-combo-banner hidden"></div>
      <div class="hud-warning hidden"></div>
      <div class="hud-kill-feed"></div>

      <div class="hud-radar">
        <div class="radar-ring-inner"></div>
        <div class="radar-cross-h"></div>
        <div class="radar-cross-v"></div>
        <div class="radar-sweep"></div>
        <div class="radar-player">▲</div>
        <div class="radar-dots"></div>
      </div>

      <div class="hud-flight-panel"></div>

      <div class="hud-bottom-right">
        <div class="hud-weapon-rack"></div>
        <div class="hud-key-hint">
          <span><kbd>휠/1-4</kbd> 무장</span>
          <span><kbd>Space</kbd> 롤링</span>
          <span><kbd>Shift/E</kbd> 부스트</span>
          <span><kbd>V</kbd> 시점</span>
          <span><kbd>ESC</kbd> 정지</span>
        </div>
      </div>

      <div class="hud-pause-modal hidden">
        <div class="gw-sheet pause-sheet">
          <div class="res-badge">PAUSED</div>
          <h2>일시 정지</h2>
          <p class="pause-msg">ESC 또는 P 키를 누르면 바로 비행으로 복귀합니다.</p>
          <div class="res-actions">
            <button id="btn-hud-resume" class="btn-gw-orange">계속 비행</button>
            <button id="btn-hud-hangar" class="btn-gw-light">격납고로</button>
          </div>
        </div>
      </div>
    `;

    this.damageOverlay = this.container.querySelector('.hud-damage-flash')!;
    this.speedLines = this.container.querySelector('.hud-speed-lines')!;
    this.comboEl = this.container.querySelector('.hud-combo-banner')!;
    this.tutorialEl = this.container.querySelector('.hud-tutorial-banner')!;
    this.fpsEl = this.container.querySelector('.hud-fps')!;
    this.damagePopupsLayer = this.container.querySelector('.hud-damage-popups')!;
    this.horizonEl = this.container.querySelector('.hud-horizon')!;
    this.noseArrowEl = this.container.querySelector('.hud-nose-arrow')!;
    this.armedTagEl = this.container.querySelector('.ch-armed-tag')!;
    this.targetsLayer = this.container.querySelector('.hud-targets-layer')!;
    this.mouseRing = this.container.querySelector('.hud-mouse-ring')!;
    this.tetherLine = this.container.querySelector('.hud-tether-line')!;
    this.hitMarker = this.container.querySelector('.hud-hit-marker')!;
    this.radarDots = this.container.querySelector('.radar-dots')!;
    this.topInfo = this.container.querySelector('.gw-scoreboard')!;
    this.bossBarWrap = this.container.querySelector('.hud-boss-bar')!;
    this.warningEl = this.container.querySelector('.hud-warning')!;
    this.killFeedEl = this.container.querySelector('.hud-kill-feed')!;
    this.bottomCenter = this.container.querySelector('.hud-flight-panel')!;
    this.weaponBox = this.container.querySelector('.hud-weapon-rack')!;
    this.pauseModal = this.container.querySelector('.hud-pause-modal')!;

    this.container.querySelector('#btn-hud-resume')!.addEventListener('click', () => this.onResume());
    this.container.querySelector('#btn-hud-hangar')!.addEventListener('click', () => this.onExitToHangar());
  }

  public render(hud: HUDState): void {
    this.pauseModal.classList.toggle('hidden', !hud.paused);

    this.damageOverlay.style.opacity =
      hud.damageFlashTimer > 0 ? String(Math.min(0.55, hud.damageFlashTimer * 2.4)) : '0';
    this.speedLines.style.opacity = hud.isBoosting || hud.isVerticalBoosting ? '0.68' : '0';

    this.fpsEl.classList.toggle('hidden', !hud.showFps);
    if (hud.showFps) this.fpsEl.textContent = `${hud.fps} FPS`;

    if (hud.tutorialPrompt) {
      this.tutorialEl.classList.remove('hidden');
      this.tutorialEl.textContent = hud.tutorialPrompt;
    } else {
      this.tutorialEl.classList.add('hidden');
    }

    if (hud.comboBanner) {
      this.comboEl.classList.remove('hidden');
      this.comboEl.textContent = hud.comboBanner;
    } else {
      this.comboEl.classList.add('hidden');
    }
    this.hitMarker.style.opacity = hud.hitMarkerTimer > 0 ? '1' : '0';

    // Mouse steering cursor + tether
    const mx = (hud.mouseNormX * 0.5 + 0.5) * 100;
    const my = (hud.mouseNormY * 0.5 + 0.5) * 100;
    this.mouseRing.style.left = `${mx}%`;
    this.mouseRing.style.top = `${my}%`;
    this.tetherLine.setAttribute('x2', mx.toFixed(2));
    this.tetherLine.setAttribute('y2', my.toFixed(2));

    // Artificial Horizon
    const bankDeg = (-hud.bankRad * 180) / Math.PI;
    const pitchPx = hud.pitchRad * 28;
    this.horizonEl.style.transform = `translate(-50%, calc(-50% + ${pitchPx.toFixed(1)}px)) rotate(${bankDeg.toFixed(1)}deg)`;

    // Nearest enemy direction arrow around nose crosshair
    if (hud.nearestEnemyAngleRad !== null) {
      this.noseArrowEl.classList.remove('hidden');
      const deg = (hud.nearestEnemyAngleRad * 180) / Math.PI;
      this.noseArrowEl.style.transform = `translate(-50%, -50%) rotate(${deg.toFixed(1)}deg)`;
    } else {
      this.noseArrowEl.classList.add('hidden');
    }

    // Armed secondary weapon micro-tag beside reticle
    const armedMap = {
      homing: `유도탄 ${hud.homingAmmo}`,
      triple: `트리플 ${hud.tripleAmmo}`,
      mine: `공뢰 ${hud.mineAmmo}`,
      nuke: `핵 ${hud.nukeAmmo}`,
    };
    this.armedTagEl.textContent = armedMap[hud.secondaryWeapon];

    // Floating Damage Popups
    this.damagePopupsLayer.innerHTML = hud.floatingDamages
      .map(
        (dp) =>
          `<div class="dmg-pop ${dp.crit ? 'crit' : ''}" style="left:${(dp.screenX * 100).toFixed(2)}%;top:${(dp.screenY * 100).toFixed(2)}%;color:${dp.color};opacity:${dp.opacity.toFixed(2)}">${dp.text}</div>`
      )
      .join('');

    // Top Scoreboard
    const mins = Math.floor(hud.timeRemaining / 60);
    const secs = String(hud.timeRemaining % 60).padStart(2, '0');
    let leftBlock = '';
    if (hud.mode === 'dogfight') {
      leftBlock = `<span class="sb-tag blue">개인전</span><span class="sb-val">격추 <b>${hud.kills}/${hud.targetKills}</b></span>`;
    } else if (hud.mode === 'team') {
      leftBlock = `<span class="sb-tag blue">BLUE ${hud.blueScore}</span><span class="sb-vs">:</span><span class="sb-tag red">RED ${hud.redScore}</span>`;
    } else if (hud.mode === 'online') {
      leftBlock = `<span class="sb-tag purple">방 ${hud.onlineRoomCode}</span><span class="sb-val">${hud.onlinePlayersCount}명 · ${hud.kills}킬</span>`;
    } else if (hud.mode === 'tutorial') {
      leftBlock = `<span class="sb-tag blue">비행 훈련</span>`;
    } else {
      leftBlock = `<span class="sb-tag red">WAVE ${hud.wave}/3</span><span class="sb-val">적 ${hud.enemiesAlive} · 잔기 ${Math.max(0, 3 - hud.deaths)}</span>`;
    }

    this.topInfo.innerHTML = `
      <div class="sb-left">${leftBlock}</div>
      <div class="sb-time">${mins}:${secs}</div>
      <div class="sb-pts">${hud.score.toLocaleString()} <small>PTS</small></div>
    `;

    if (hud.bossName) {
      this.bossBarWrap.classList.remove('hidden');
      this.bossBarWrap.innerHTML = `
        <div class="boss-head"><span>${hud.bossName}</span><small>${hud.bossTurretsAlive > 0 ? `방어 포탑 ${hud.bossTurretsAlive}` : '코어 노출!'}</small></div>
        <div class="boss-track"><div class="boss-fill" style="width:${(hud.bossHpRatio * 100).toFixed(1)}%"></div></div>
      `;
    } else {
      this.bossBarWrap.classList.add('hidden');
    }

    if (hud.warningText) {
      this.warningEl.classList.remove('hidden');
      this.warningEl.textContent = hud.warningText;
    } else {
      this.warningEl.classList.add('hidden');
    }

    this.killFeedEl.innerHTML = hud.killFeed
      .map((item) => `<div class="feed-line" style="border-left-color:${item.color}">${item.text}</div>`)
      .join('');

    const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
    const hpColor = hpPct > 50 ? '#16a34a' : hpPct > 25 ? '#eab308' : '#dc2626';
    const rollReady = hud.rollCooldownRatio <= 0.01;

    this.bottomCenter.innerHTML = `
      <div class="fp-top">
        <span><b>${hud.speedKmh}</b> <small>KM/H</small></span>
        <span class="fp-pills">
          <i class="fp-pill ${rollReady ? 'ready' : ''}">${hud.isRolling ? '롤링 회피' : rollReady ? '롤링 READY' : `${Math.ceil(hud.rollCooldownRatio * 100)}%`}</i>
          <i class="fp-pill ${hud.boost >= 25 ? 'ready' : ''}">버티컬</i>
        </span>
        <span><b>${hud.altitude}</b> <small>M</small></span>
      </div>
      <div class="fp-bars">
        <div class="fp-row">
          <span class="fp-lbl">HP</span>
          <div class="fp-track"><div class="fp-fill" style="width:${hpPct.toFixed(1)}%;background:${hpColor}"></div></div>
          <span class="fp-num">${hud.hp}</span>
        </div>
        <div class="fp-row">
          <span class="fp-lbl">BST</span>
          <div class="fp-track"><div class="fp-fill boost" style="width:${hud.boost.toFixed(1)}%"></div></div>
          <span class="fp-num">${Math.round(hud.boost)}</span>
        </div>
      </div>
    `;

    this.weaponBox.innerHTML = `
      <div class="wk-slot ${hud.secondaryWeapon === 'homing' ? 'active' : ''}">
        <kbd>1</kbd>
        <div class="wk-ico">${ICONS.missile}</div>
        <div class="wk-lbl">유도탄</div>
        <div class="wk-cnt">${hud.homingAmmo}</div>
      </div>
      <div class="wk-slot ${hud.secondaryWeapon === 'triple' ? 'active' : ''}">
        <kbd>2</kbd>
        <div class="wk-ico">${ICONS.triple}</div>
        <div class="wk-lbl">트리플</div>
        <div class="wk-cnt">${hud.tripleAmmo}</div>
      </div>
      <div class="wk-slot ${hud.secondaryWeapon === 'mine' ? 'active' : ''}">
        <kbd>3</kbd>
        <div class="wk-ico">${ICONS.mine}</div>
        <div class="wk-lbl">공뢰</div>
        <div class="wk-cnt">${hud.mineAmmo}</div>
      </div>
      <div class="wk-slot ${hud.secondaryWeapon === 'nuke' ? 'active' : ''}">
        <kbd>4</kbd>
        <div class="wk-ico">${ICONS.nuke}</div>
        <div class="wk-lbl">핵미사일</div>
        <div class="wk-cnt">${hud.nukeAmmo}</div>
      </div>
    `;

    this.radarDots.innerHTML = hud.radarBlips
      .map((b) => {
        const left = 50 + b.x * 43;
        const top = 50 + b.z * 43;
        const cls = b.isBoss ? 'radar-dot boss' : b.isPickup ? 'radar-dot pickup' : 'radar-dot';
        return `<div class="${cls}" style="left:${left.toFixed(1)}%;top:${top.toFixed(1)}%;background:${b.color}"></div>`;
      })
      .join('');

    let targetsHtml = '';
    for (const t of hud.targets) {
      const left = (t.screenX * 100).toFixed(2);
      const top = (t.screenY * 100).toFixed(2);
      if (t.onScreen) {
        const lockedFull = t.isLocked && hud.lockProgress >= 0.99;
        const lockCls = lockedFull ? 'locked' : t.isLocked ? 'locking' : '';
        const teamCls = t.isAlly ? 'ally' : t.isPlayer ? 'pvp' : '';
        targetsHtml += `
          <div class="target-box ${t.isBoss ? 'boss' : ''} ${teamCls} ${lockCls}" style="left:${left}%;top:${top}%">
            <div class="t-name">${t.name} <span>${t.distance}m</span></div>
            <div class="t-hp"><div style="width:${(t.hpRatio * 100).toFixed(0)}%"></div></div>
            ${lockedFull ? '<div class="t-lock-tag">LOCK</div>' : ''}
          </div>
        `;
        if (t.leadX !== undefined && t.leadY !== undefined) {
          targetsHtml += `<div class="lead-dot" style="left:${(t.leadX * 100).toFixed(2)}%;top:${(t.leadY * 100).toFixed(2)}%"></div>`;
        }
      } else if (!t.isAlly) {
        targetsHtml += `
          <div class="offscreen-arrow ${t.isBoss ? 'boss' : ''}" style="left:${left}%;top:${top}%">
            ${t.isBoss ? '★' : '◆'}
          </div>
        `;
      }
    }
    this.targetsLayer.innerHTML = targetsHtml;
  }
}
