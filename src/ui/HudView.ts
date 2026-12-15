import { ITEM_CATALOG } from '../sim/inventory';
import { getQuestCompletedCount, getTimePhase } from '../sim/simulation';
import type { BufferedActionType, SimWorld, TimePhase } from '../sim/types';
import { CIRCLE_OBSTACLES, isNearAltar, isNearShrine, WORLD_CONSTANTS } from '../sim/worldLayout';

export interface HudCallbacks {
  onToggleInventory: () => void;
  onToggleSettings: () => void;
  onToggleSound: () => void;
  onSetTimePhase: (phase: TimePhase) => void;
  onTriggerAction: (action: BufferedActionType) => void;
  onSetBlockHeld: (held: boolean) => void;
  onSetTouchMove: (sx: number, sy: number) => void;
  onTriggerInteract: () => void;
}

export class HudView {
  public readonly el: HTMLElement;
  private readonly questProgressEl: HTMLElement;
  private readonly questItems: HTMLLIElement[];
  private readonly bossBarWrap: HTMLElement;
  private readonly bossHpText: HTMLElement;
  private readonly bossFill: HTMLElement;
  private readonly bossGhost: HTMLElement;
  private readonly soundBtn: HTMLButtonElement;
  private readonly minimapCanvas: HTMLCanvasElement;
  private readonly minimapCtx: CanvasRenderingContext2D;
  private readonly timeButtons: Map<TimePhase, HTMLButtonElement>;
  private readonly orbFill: HTMLElement;
  private readonly orbGhost: HTMLElement;
  private readonly hpNumEl: HTMLElement;
  private readonly hpMaxEl: HTMLElement;
  private readonly staminaFill: HTMLElement;
  private readonly sunflaskCountEl: HTMLElement;
  private readonly essenceEl: HTMLElement;
  private readonly interactBtn: HTMLButtonElement;
  private readonly equipMiniEl: HTMLElement;
  private readonly actionFrames: Map<string, HTMLElement>;
  private readonly touchStickEl: HTMLElement;
  private readonly touchKnobEl: HTMLElement;
  private readonly onSetTouchMove: (sx: number, sy: number) => void;
  private readonly onSetBlockHeld: (held: boolean) => void;

  private activeStickPointer: number | null = null;
  private activeBlockPointer: number | null = null;
  private lastSignature = '';

  constructor(cb: HudCallbacks) {
    this.el = document.createElement('div');
    this.el.className = 'hud-layer';

    this.el.innerHTML = `
      <div class="hud-top-left">
        <div class="brand-wordmark">THORNWAKE</div>
        <div class="quest-block">
          <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;">
            <span class="quest-title">A light beneath the leaves</span>
            <span class="quest-progress" data-role="quest-count">0/3</span>
          </div>
          <ul class="quest-list">
            <li data-quest="shrine">Rest at Pilgrim's Rest</li>
            <li data-quest="sentinel">Best the Horned Sentinel</li>
            <li data-quest="altar">Claim the Fallen Sun Crest</li>
          </ul>
        </div>
      </div>

      <div class="hud-top-center">
        <div class="boss-bar-wrap" data-role="boss-wrap">
          <div class="boss-bar-head">
            <span>Horned Sentinel of Thornwake</span>
            <span data-role="boss-hp" style="font-family:var(--font-mono);font-variant-numeric:tabular-nums;">260 / 260</span>
          </div>
          <div class="boss-bar-track">
            <div class="boss-bar-ghost" data-role="boss-ghost"></div>
            <div class="boss-bar-fill" data-role="boss-fill"></div>
          </div>
        </div>
      </div>

      <div class="hud-top-right interactive">
        <div class="hud-util-row">
          <button type="button" class="hud-chip-btn" data-action="sound">Sound On</button>
          <button type="button" class="hud-chip-btn" data-action="inventory">Inventory · I</button>
          <button type="button" class="hud-chip-btn" data-action="settings">Settings · Esc</button>
        </div>
        <div class="minimap-wrap" aria-label="Area Minimap">
          <canvas class="minimap-canvas" width="92" height="92"></canvas>
          <img class="minimap-bezel" src="/assets/ui/minimap-bezel.png" alt="" />
        </div>
        <div class="time-bar-row" role="group" aria-label="Time of day">
          <button type="button" class="time-btn" data-time="day">Day</button>
          <button type="button" class="time-btn" data-time="sunset">Sunset</button>
          <button type="button" class="time-btn" data-time="night">Night</button>
        </div>
      </div>

      <div class="hud-bottom-left">
        <div class="equip-strip" data-role="equip-strip"></div>
        <div class="archetype-label">Knight of the Fallen Sun</div>
      </div>

      <div class="hud-bottom-center">
        <button type="button" class="interact-prompt interactive" data-role="interact-prompt" style="display:none;"></button>
        <div class="combat-dock">
          <div class="vitality-orb-wrap" aria-label="Vitality">
            <div class="vitality-orb-well">
              <div class="vitality-orb-ghost" data-role="orb-ghost"></div>
              <div class="vitality-orb-fill" data-role="orb-fill"></div>
            </div>
            <img class="vitality-orb-bezel" src="/assets/ui/orb-bezel.png" alt="" />
            <div class="vitality-orb-text">
              <span class="vitality-hp-num" data-role="hp-num">110</span>
              <span class="vitality-hp-max" data-role="hp-max">/ 110</span>
            </div>
          </div>
          <div class="bars-and-slots">
            <div class="stamina-track" aria-label="Stamina">
              <div class="stamina-fill" data-role="stamina-fill"></div>
            </div>
            <div class="action-slots-row">
              <button type="button" class="action-slot" data-combat="quick_cut" aria-label="Quick Cut (J)">
                <div class="action-slot-frame" data-frame="quick_cut"><img src="/assets/ui/icon-quick-cut.png" alt="Quick Cut"/></div>
                <span class="slot-key-tag">J</span>
              </button>
              <button type="button" class="action-slot" data-combat="heavy_strike" aria-label="Heavy Strike (K)">
                <div class="action-slot-frame" data-frame="heavy_strike"><img src="/assets/ui/icon-heavy-strike.png" alt="Heavy Strike"/></div>
                <span class="slot-key-tag">K</span>
              </button>
              <button type="button" class="action-slot" data-combat="dodge" aria-label="Dodge (Space)">
                <div class="action-slot-frame" data-frame="dodge"><img src="/assets/ui/icon-dodge.png" alt="Dodge"/></div>
                <span class="slot-key-tag">Spc</span>
              </button>
              <button type="button" class="action-slot" data-combat="block" aria-label="Block (Shift)">
                <div class="action-slot-frame" data-frame="block"><img src="/assets/ui/icon-block.png" alt="Block"/></div>
                <span class="slot-key-tag">Shf</span>
              </button>
              <button type="button" class="action-slot" data-combat="parry" aria-label="Parry (Q)">
                <div class="action-slot-frame" data-frame="parry"><img src="/assets/ui/icon-parry.png" alt="Parry"/></div>
                <span class="slot-key-tag">Q</span>
              </button>
              <button type="button" class="action-slot" data-combat="heal" aria-label="Sunflask (R)">
                <div class="action-slot-frame" data-frame="heal">
                  <img src="/assets/ui/icon-sunflask.png" alt="Sunflask"/>
                  <span class="slot-charge-count" data-role="sunflask-count">3</span>
                </div>
                <span class="slot-key-tag">R</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <div class="touch-stick-zone interactive" data-role="touch-stick" aria-label="Movement Stick">
        <div class="touch-stick-base">
          <div class="touch-stick-ring"></div>
          <div class="touch-stick-cross"></div>
          <div class="touch-stick-knob" data-role="touch-knob"></div>
        </div>
        <span class="touch-stick-label">MOVE</span>
      </div>

      <div class="hud-bottom-right" data-role="essence">700 ESSENCE</div>
    `;

    this.questProgressEl = this.el.querySelector('[data-role="quest-count"]')!;
    this.questItems = Array.from(this.el.querySelectorAll('.quest-list li'));
    this.bossBarWrap = this.el.querySelector('[data-role="boss-wrap"]')!;
    this.bossHpText = this.el.querySelector('[data-role="boss-hp"]')!;
    this.bossFill = this.el.querySelector('[data-role="boss-fill"]')!;
    this.bossGhost = this.el.querySelector('[data-role="boss-ghost"]')!;
    this.soundBtn = this.el.querySelector('[data-action="sound"]')!;
    this.minimapCanvas = this.el.querySelector('.minimap-canvas')!;
    this.minimapCtx = this.minimapCanvas.getContext('2d')!;
    this.orbFill = this.el.querySelector('[data-role="orb-fill"]')!;
    this.orbGhost = this.el.querySelector('[data-role="orb-ghost"]')!;
    this.hpNumEl = this.el.querySelector('[data-role="hp-num"]')!;
    this.hpMaxEl = this.el.querySelector('[data-role="hp-max"]')!;
    this.staminaFill = this.el.querySelector('[data-role="stamina-fill"]')!;
    this.sunflaskCountEl = this.el.querySelector('[data-role="sunflask-count"]')!;
    this.essenceEl = this.el.querySelector('[data-role="essence"]')!;
    this.interactBtn = this.el.querySelector('[data-role="interact-prompt"]')!;
    this.equipMiniEl = this.el.querySelector('[data-role="equip-strip"]')!;
    this.touchStickEl = this.el.querySelector('[data-role="touch-stick"]')!;
    this.touchKnobEl = this.el.querySelector('[data-role="touch-knob"]')!;
    this.onSetTouchMove = cb.onSetTouchMove;
    this.onSetBlockHeld = cb.onSetBlockHeld;

    this.timeButtons = new Map();
    for (const phase of ['day', 'sunset', 'night'] as TimePhase[]) {
      const btn = this.el.querySelector<HTMLButtonElement>(`[data-time="${phase}"]`)!;
      btn.addEventListener('click', () => {
        btn.blur();
        cb.onSetTimePhase(phase);
      });
      this.timeButtons.set(phase, btn);
    }

    this.soundBtn.addEventListener('click', () => {
      this.soundBtn.blur();
      cb.onToggleSound();
    });
    this.el.querySelector('[data-action="inventory"]')!.addEventListener('click', (e) => {
      (e.currentTarget as HTMLButtonElement).blur();
      cb.onToggleInventory();
    });
    this.el.querySelector('[data-action="settings"]')!.addEventListener('click', (e) => {
      (e.currentTarget as HTMLButtonElement).blur();
      cb.onToggleSettings();
    });

    this.interactBtn.addEventListener('click', () => {
      this.interactBtn.blur();
      cb.onTriggerInteract();
    });

    // Multi-touch virtual movement joystick
    const updateStickFromEvent = (e: PointerEvent) => {
      const rect = this.touchStickEl.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const maxR = Math.max(24, rect.width * 0.36);
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      const dist = Math.hypot(dx, dy);
      const clampedDist = Math.min(dist, maxR);
      const nx = dist > 0.001 ? dx / dist : 0;
      const ny = dist > 0.001 ? dy / dist : 0;
      const kx = nx * clampedDist;
      const ky = ny * clampedDist;
      this.touchKnobEl.style.transform = `translate3d(${kx.toFixed(1)}px, ${ky.toFixed(1)}px, 0)`;

      const normMag = clampedDist / maxR;
      if (normMag < 0.12) {
        this.onSetTouchMove(0, 0);
      } else {
        const scaled = (normMag - 0.12) / 0.88;
        this.onSetTouchMove(nx * scaled, ny * scaled);
      }
    };

    const releaseStick = (e?: PointerEvent) => {
      if (e && this.activeStickPointer !== null && e.pointerId !== this.activeStickPointer) return;
      this.activeStickPointer = null;
      this.touchStickEl.classList.remove('active');
      this.touchKnobEl.style.transform = 'translate3d(0px, 0px, 0)';
      this.onSetTouchMove(0, 0);
    };

    this.touchStickEl.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault();
      this.activeStickPointer = e.pointerId;
      this.touchStickEl.classList.add('active');
      try {
        this.touchStickEl.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic events without active pointer id
      }
      updateStickFromEvent(e);
    });
    this.touchStickEl.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.activeStickPointer) return;
      e.preventDefault();
      updateStickFromEvent(e);
    });
    this.touchStickEl.addEventListener('pointerup', releaseStick);
    this.touchStickEl.addEventListener('pointercancel', releaseStick);
    this.touchStickEl.addEventListener('lostpointercapture', releaseStick);

    // Multi-touch instant combat slots + hold-to-block shield
    this.actionFrames = new Map();
    this.el.querySelectorAll<HTMLButtonElement>('[data-combat]').forEach((btn) => {
      const act = btn.dataset.combat!;
      const frame = btn.querySelector<HTMLElement>('[data-frame]')!;
      this.actionFrames.set(act, frame);

      if (act === 'block') {
        const endBlock = (e: PointerEvent) => {
          if (this.activeBlockPointer !== null && e.pointerId !== this.activeBlockPointer) return;
          this.activeBlockPointer = null;
          frame.classList.remove('touch-held');
          this.onSetBlockHeld(false);
        };
        btn.addEventListener('pointerdown', (e) => {
          if (e.button !== 0 && e.pointerType === 'mouse') return;
          e.preventDefault();
          btn.blur();
          this.activeBlockPointer = e.pointerId;
          frame.classList.add('touch-held');
          try {
            btn.setPointerCapture(e.pointerId);
          } catch {
            // Synthetic events without active pointer id
          }
          this.onSetBlockHeld(true);
        });
        btn.addEventListener('pointerup', endBlock);
        btn.addEventListener('pointercancel', endBlock);
        btn.addEventListener('lostpointercapture', endBlock);
      } else {
        btn.addEventListener('pointerdown', (e) => {
          if (e.button !== 0 && e.pointerType === 'mouse') return;
          e.preventDefault();
          btn.blur();
          cb.onTriggerAction(act as BufferedActionType);
        });
      }

      // Keyboard accessibility if focused via Tab
      btn.addEventListener('keydown', (e) => {
        if ((e.code === 'Enter' || e.code === 'Space') && act !== 'block') {
          e.preventDefault();
          cb.onTriggerAction(act as BufferedActionType);
        }
      });
    });
  }

  public setTouchVisible(visible: boolean): void {
    this.el.dataset.touch = visible ? 'on' : 'off';
  }

  public resetTouchControls(): void {
    this.activeStickPointer = null;
    this.activeBlockPointer = null;
    this.touchStickEl.classList.remove('active');
    this.touchKnobEl.style.transform = 'translate3d(0px, 0px, 0)';
    this.actionFrames.get('block')?.classList.remove('touch-held');
    this.onSetTouchMove(0, 0);
    this.onSetBlockHeld(false);
  }

  public setVisible(visible: boolean): void {
    this.el.style.display = visible ? 'block' : 'none';
  }

  public update(world: SimWorld): void {
    // High-frequency transform-only bar updates (zero DOM reflow)
    const hpRatio = Math.max(0, Math.min(1, world.player.hp / Math.max(1, world.player.maxHp)));
    const ghostRatio = Math.max(0, Math.min(1, world.player.ghostHp / Math.max(1, world.player.maxHp)));
    this.orbFill.style.transform = `scaleY(${hpRatio.toFixed(4)})`;
    this.orbGhost.style.transform = `scaleY(${ghostRatio.toFixed(4)})`;
    this.staminaFill.style.transform = `scaleX(${Math.max(0, Math.min(1, world.player.stamina / world.player.maxStamina)).toFixed(4)})`;

    const bossRatio = Math.max(0, Math.min(1, world.boss.hp / world.boss.maxHp));
    const bossGhostRatio = Math.max(0, Math.min(1, world.boss.ghostHp / world.boss.maxHp));
    this.bossFill.style.transform = `scaleX(${bossRatio.toFixed(4)})`;
    this.bossGhost.style.transform = `scaleX(${bossGhostRatio.toFixed(4)})`;

    this.drawMinimap(world);

    // Discrete state signature check to avoid unnecessary innerHTML/textContent churn
    const phase = getTimePhase(world.dayTime);
    const nearShrine = isNearShrine(world.player.x, world.player.z);
    const nearAltar = isNearAltar(world.player.x, world.player.z);
    const promptMode = nearShrine
      ? 'shrine'
      : nearAltar
        ? world.quest.sentinelSlain
          ? world.quest.altarClaimed
            ? 'none'
            : 'altar'
          : 'locked-altar'
        : 'none';

    const sig = [
      Math.round(world.player.hp),
      world.player.maxHp,
      world.player.sunflasks,
      Math.round(world.boss.hp),
      world.boss.alive,
      world.inventory.essence,
      world.quest.shrineLit,
      world.quest.sentinelSlain,
      world.quest.altarClaimed,
      world.settings.soundEnabled,
      phase,
      world.player.action,
      promptMode,
      world.inventory.equipped.weapon ?? '',
      world.inventory.equipped.shield ?? '',
      world.inventory.equipped.helm ?? '',
      world.inventory.equipped.armor ?? '',
    ].join('|');

    if (sig === this.lastSignature) return;
    this.lastSignature = sig;

    this.hpNumEl.textContent = String(Math.round(world.player.hp));
    this.hpMaxEl.textContent = `/ ${world.player.maxHp}`;
    this.sunflaskCountEl.textContent = String(world.player.sunflasks);
    this.essenceEl.textContent = `${world.inventory.essence} ESSENCE`;

    this.bossBarWrap.style.display = world.boss.alive ? 'block' : 'none';
    this.bossHpText.textContent = `${Math.round(world.boss.hp)} / ${world.boss.maxHp}`;

    const qCount = getQuestCompletedCount(world);
    this.questProgressEl.textContent = `${qCount}/3`;
    this.questItems[0].classList.toggle('done', world.quest.shrineLit);
    this.questItems[1].classList.toggle('done', world.quest.sentinelSlain);
    this.questItems[2].classList.toggle('done', world.quest.altarClaimed);

    this.soundBtn.textContent = world.settings.soundEnabled ? 'Sound On' : 'Muted';
    this.timeButtons.forEach((btn, p) => btn.classList.toggle('active', p === phase));
    this.actionFrames.forEach((frame, key) => frame.classList.toggle('active', world.player.action === key));

    if (promptMode === 'shrine') {
      this.interactBtn.style.display = 'block';
      this.interactBtn.textContent = "[ E ] Rest at Pilgrim's Rest";
    } else if (promptMode === 'altar') {
      this.interactBtn.style.display = 'block';
      this.interactBtn.textContent = '[ E ] Claim Fallen Sun Crest';
    } else if (promptMode === 'locked-altar') {
      this.interactBtn.style.display = 'block';
      this.interactBtn.textContent = 'Sentinel Guards the Relic';
    } else {
      this.interactBtn.style.display = 'none';
    }

    // Mini equipped slots
    const miniSlots = ['weapon', 'shield', 'helm', 'armor'] as const;
    this.equipMiniEl.innerHTML = miniSlots
      .map((slot) => {
        const id = world.inventory.equipped[slot];
        const def = id ? ITEM_CATALOG[id] : null;
        return `<div class="equip-mini-slot" title="${def ? def.name : slot}">${
          def ? `<img src="${def.icon}" alt="${def.name}" />` : ''
        }</div>`;
      })
      .join('');
  }

  private drawMinimap(world: SimWorld): void {
    const ctx = this.minimapCtx;
    const S = 92;
    const cx = S / 2;
    const cy = S / 2;
    const scale = 2.0;

    ctx.clearRect(0, 0, S, S);
    ctx.fillStyle = '#0e130e';
    ctx.fillRect(0, 0, S, S);

    const toMini = (wx: number, wz: number): [number, number] => [
      cx + (wx - world.player.x) * scale,
      cy + (wz - world.player.z) * scale,
    ];

    // Courtyard floor outline
    const [c0x, c0y] = toMini(-14, -14);
    ctx.fillStyle = '#252820';
    ctx.fillRect(c0x, c0y, 28 * scale, 28 * scale);

    // Forest path strip
    const [p0x, p0y] = toMini(-6.5, 14);
    ctx.fillStyle = '#272b1b';
    ctx.fillRect(p0x, p0y, 9 * scale, 18 * scale);

    // Pillars
    ctx.fillStyle = '#6a6554';
    for (const obs of CIRCLE_OBSTACLES) {
      if (!obs.id.startsWith('pillar-')) continue;
      const [ox, oy] = toMini(obs.x, obs.z);
      ctx.beginPath();
      ctx.arc(ox, oy, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Pilgrim's Rest Shrine marker
    const [sx, sy] = toMini(WORLD_CONSTANTS.SHRINE_X, WORLD_CONSTANTS.SHRINE_Z);
    ctx.fillStyle = world.quest.shrineLit ? '#f2c864' : '#d47c2e';
    ctx.beginPath();
    ctx.arc(sx, sy, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // Altar marker
    if (!world.quest.altarClaimed) {
      const [ax, ay] = toMini(WORLD_CONSTANTS.ALTAR_X, WORLD_CONSTANTS.ALTAR_Z);
      ctx.fillStyle = '#e6cf7a';
      ctx.fillRect(ax - 2.5, ay - 2.5, 5, 5);
    }

    // Boss marker
    if (world.boss.alive) {
      const [bx, by] = toMini(world.boss.x, world.boss.z);
      ctx.fillStyle = '#d6453a';
      ctx.beginPath();
      ctx.arc(bx, by, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player marker at center
    ctx.fillStyle = '#eae4d3';
    ctx.beginPath();
    ctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
}
