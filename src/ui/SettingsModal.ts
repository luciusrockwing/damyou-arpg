import { createDefaultSettings, getTimePhase, setTimePhase } from '../sim/simulation';
import type { CameraPreset, QualityPreset, SettingsState, ShadowQuality, SimWorld, TimePhase, TouchControlsMode } from '../sim/types';

type SettingsTab = 'gameplay' | 'graphics' | 'controls' | 'sound';

export class SettingsModal {
  public readonly el: HTMLElement;
  private readonly modalCard: HTMLElement;
  private readonly navBtns: Map<SettingsTab, HTMLButtonElement>;
  private readonly paneEl: HTMLElement;
  private activeTab: SettingsTab = 'graphics';
  private worldRef: SimWorld | null = null;
  private onChanged: () => void;
  private onResetChapter: () => void;
  private onClose: () => void;

  constructor(
    sliceMode: 'round' | 'stretch',
    onChanged: () => void,
    onResetChapter: () => void,
    onClose: () => void,
  ) {
    this.onChanged = onChanged;
    this.onResetChapter = onResetChapter;
    this.onClose = onClose;

    this.el = document.createElement('div');
    this.el.className = 'modal-backdrop';
    this.el.style.display = 'none';
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-modal', 'true');
    this.el.setAttribute('aria-label', 'Settings');

    this.el.innerHTML = `
      <div class="ornate-modal ornate-modal-medium" data-slice-mode="${sliceMode}">
        <img class="modal-medallion" src="/assets/ui/frame-medallion.png" alt="" />
        <div class="modal-header">
          <div class="modal-kicker">A Moment of Stillness</div>
          <h2 class="modal-title">Settings</h2>
        </div>
        <div class="modal-scroll-body">
          <div class="settings-grid">
            <nav class="settings-nav" aria-label="Settings Categories">
              <button type="button" class="settings-nav-btn" data-tab="gameplay">Gameplay</button>
              <button type="button" class="settings-nav-btn active" data-tab="graphics">Graphics</button>
              <button type="button" class="settings-nav-btn" data-tab="controls">Controls</button>
              <button type="button" class="settings-nav-btn" data-tab="sound">Sound</button>
            </nav>
            <div data-role="settings-pane"></div>
          </div>
        </div>
        <div class="modal-footer">
          <button type="button" class="fantasy-btn" data-action="restore-defaults">Restore Defaults</button>
          <button type="button" class="fantasy-btn fantasy-btn-primary" data-action="continue-journey">Continue Journey</button>
        </div>
      </div>
    `;

    this.modalCard = this.el.querySelector('.ornate-modal')!;
    this.paneEl = this.el.querySelector('[data-role="settings-pane"]')!;
    this.navBtns = new Map();
    for (const tab of ['gameplay', 'graphics', 'controls', 'sound'] as SettingsTab[]) {
      const btn = this.el.querySelector<HTMLButtonElement>(`[data-tab="${tab}"]`)!;
      btn.addEventListener('click', () => {
        this.activeTab = tab;
        if (this.worldRef) this.render(this.worldRef);
      });
      this.navBtns.set(tab, btn);
    }

    this.el.querySelector('[data-action="restore-defaults"]')!.addEventListener('click', () => {
      if (!this.worldRef) return;
      this.worldRef.settings = createDefaultSettings();
      this.onChanged();
      this.render(this.worldRef);
    });
    this.el.querySelector('[data-action="continue-journey"]')!.addEventListener('click', () => {
      this.onClose();
    });
  }

  public setSliceMode(mode: 'round' | 'stretch'): void {
    this.modalCard.dataset.sliceMode = mode;
  }

  public setVisible(visible: boolean, world?: SimWorld): void {
    this.el.style.display = visible ? 'flex' : 'none';
    if (visible && world) {
      this.render(world);
    }
  }

  public render(world: SimWorld): void {
    this.worldRef = world;
    const s = world.settings;

    this.navBtns.forEach((btn, tab) => btn.classList.toggle('active', tab === this.activeTab));

    if (this.activeTab === 'graphics') {
      const pxW = Math.round(window.innerWidth * s.renderScale);
      const pxH = Math.round(window.innerHeight * s.renderScale);
      this.paneEl.innerHTML = `
        <h3 class="settings-pane-title">The living weald</h3>
        <p class="settings-pane-sub">Choose the clarity, lighting, and richness of the forest.</p>
        <div class="setting-row">
          <div>
            <div class="setting-label">Quality preset</div>
            <div class="setting-desc">Balanced resolution, shadows, and foliage density</div>
          </div>
          <select class="fantasy-select" aria-label="Quality preset" data-setting="qualityPreset">
            <option value="low" ${s.qualityPreset === 'low' ? 'selected' : ''}>Low</option>
            <option value="medium" ${s.qualityPreset === 'medium' ? 'selected' : ''}>Medium</option>
            <option value="high" ${s.qualityPreset === 'high' ? 'selected' : ''}>High</option>
          </select>
        </div>
        <div class="setting-row">
          <div>
            <div class="setting-label">Render resolution</div>
            <div class="setting-desc" style="font-family:var(--font-mono);font-size:12px;">${pxW} × ${pxH} pixels</div>
          </div>
          <select class="fantasy-select" aria-label="Render resolution" data-setting="renderScale">
            <option value="0.75" ${s.renderScale === 0.75 ? 'selected' : ''}>75%</option>
            <option value="1" ${s.renderScale === 1 ? 'selected' : ''}>100%</option>
            <option value="1.25" ${s.renderScale === 1.25 ? 'selected' : ''}>125%</option>
            <option value="1.5" ${s.renderScale === 1.5 ? 'selected' : ''}>150%</option>
          </select>
        </div>
        <div class="setting-row">
          <div>
            <div class="setting-label">Shadow quality</div>
            <div class="setting-desc">Definition and softness of sunlit shadows</div>
          </div>
          <select class="fantasy-select" aria-label="Shadow quality" data-setting="shadowQuality">
            <option value="off" ${s.shadowQuality === 'off' ? 'selected' : ''}>Off</option>
            <option value="low" ${s.shadowQuality === 'low' ? 'selected' : ''}>Low</option>
            <option value="high" ${s.shadowQuality === 'high' ? 'selected' : ''}>High</option>
          </select>
        </div>
        <div class="setting-row">
          <div>
            <div class="setting-label">World detail</div>
            <div class="setting-desc">Foliage undergrowth and ground accents</div>
          </div>
          <select class="fantasy-select" aria-label="World detail" data-setting="worldDetail">
            <option value="low" ${s.worldDetail === 'low' ? 'selected' : ''}>Low</option>
            <option value="medium" ${s.worldDetail === 'medium' ? 'selected' : ''}>Medium</option>
            <option value="high" ${s.worldDetail === 'high' ? 'selected' : ''}>High</option>
          </select>
        </div>
        <div class="setting-row">
          <div>
            <div class="setting-label">Contact shadows</div>
            <div class="setting-desc">Ground anchoring beneath characters</div>
          </div>
          <input type="checkbox" aria-label="Contact shadows" data-setting="contactShadows" ${s.contactShadows ? 'checked' : ''} style="width:20px;height:20px;accent-color:var(--gold-mid);cursor:pointer;" />
        </div>
      `;

      this.paneEl.querySelector<HTMLSelectElement>('[data-setting="qualityPreset"]')?.addEventListener('change', (e) => {
        const val = (e.currentTarget as HTMLSelectElement).value as QualityPreset;
        s.qualityPreset = val;
        if (val === 'low') {
          s.renderScale = 0.75;
          s.shadowQuality = 'off';
          s.worldDetail = 'low';
        } else if (val === 'medium') {
          s.renderScale = 1.0;
          s.shadowQuality = 'low';
          s.worldDetail = 'medium';
        } else {
          s.renderScale = 1.0;
          s.shadowQuality = 'high';
          s.worldDetail = 'high';
        }
        this.onChanged();
        this.render(world);
      });

      this.paneEl.querySelector<HTMLSelectElement>('[data-setting="renderScale"]')?.addEventListener('change', (e) => {
        s.renderScale = Number((e.currentTarget as HTMLSelectElement).value) as SettingsState['renderScale'];
        this.onChanged();
        this.render(world);
      });

      this.paneEl.querySelector<HTMLSelectElement>('[data-setting="shadowQuality"]')?.addEventListener('change', (e) => {
        s.shadowQuality = (e.currentTarget as HTMLSelectElement).value as ShadowQuality;
        this.onChanged();
        this.render(world);
      });

      this.paneEl.querySelector<HTMLSelectElement>('[data-setting="worldDetail"]')?.addEventListener('change', (e) => {
        s.worldDetail = (e.currentTarget as HTMLSelectElement).value as QualityPreset;
        this.onChanged();
        this.render(world);
      });

      this.paneEl.querySelector<HTMLInputElement>('[data-setting="contactShadows"]')?.addEventListener('change', (e) => {
        s.contactShadows = (e.currentTarget as HTMLInputElement).checked;
        this.onChanged();
      });
    } else if (this.activeTab === 'gameplay') {
      const curPhase = getTimePhase(world.dayTime);
      this.paneEl.innerHTML = `
        <h3 class="settings-pane-title">Pilgrimage & Time</h3>
        <p class="settings-pane-sub">Tune the solar cycle, camera framing, and chapter state.</p>
        <div class="setting-row">
          <div>
            <div class="setting-label">Time of day</div>
            <div class="setting-desc">Jump directly between Daylight, Sunset, and Night</div>
          </div>
          <select class="fantasy-select" aria-label="Time of day" data-setting="timePhase">
            <option value="day" ${curPhase === 'day' ? 'selected' : ''}>Daylight</option>
            <option value="sunset" ${curPhase === 'sunset' ? 'selected' : ''}>Sunset</option>
            <option value="night" ${curPhase === 'night' ? 'selected' : ''}>Night</option>
          </select>
        </div>
        <div class="setting-row">
          <div>
            <div class="setting-label">Automatic day-night cycle</div>
            <div class="setting-desc">Continuously advance sun and shadow angle during play</div>
          </div>
          <input type="checkbox" aria-label="Automatic day-night cycle" data-setting="autoCycleTime" ${s.autoCycleTime ? 'checked' : ''} style="width:20px;height:20px;accent-color:var(--gold-mid);cursor:pointer;" />
        </div>
        <div class="setting-row">
          <div>
            <div class="setting-label">Isometric camera framing</div>
            <div class="setting-desc">Balanced 35° close read or Commanding 38° wide courtyard view</div>
          </div>
          <select class="fantasy-select" aria-label="Isometric camera framing" data-setting="cameraPreset">
            <option value="balanced" ${s.cameraPreset === 'balanced' ? 'selected' : ''}>Balanced (35°)</option>
            <option value="commanding" ${s.cameraPreset === 'commanding' ? 'selected' : ''}>Commanding (38°)</option>
          </select>
        </div>
        <div class="setting-row">
          <div>
            <div class="setting-label">Chapter progress</div>
            <div class="setting-desc">Restart courtyard encounter, shrine state, and satchel</div>
          </div>
          <button type="button" class="fantasy-btn" data-action="reset-chapter">Reset Chapter</button>
        </div>
      `;

      this.paneEl.querySelector<HTMLSelectElement>('[data-setting="timePhase"]')?.addEventListener('change', (e) => {
        setTimePhase(world, (e.currentTarget as HTMLSelectElement).value as TimePhase);
        this.onChanged();
      });
      this.paneEl.querySelector<HTMLInputElement>('[data-setting="autoCycleTime"]')?.addEventListener('change', (e) => {
        s.autoCycleTime = (e.currentTarget as HTMLInputElement).checked;
        this.onChanged();
      });
      this.paneEl.querySelector<HTMLSelectElement>('[data-setting="cameraPreset"]')?.addEventListener('change', (e) => {
        s.cameraPreset = (e.currentTarget as HTMLSelectElement).value as CameraPreset;
        this.onChanged();
      });
      this.paneEl.querySelector<HTMLButtonElement>('[data-action="reset-chapter"]')?.addEventListener('click', () => {
        this.onResetChapter();
      });
    } else if (this.activeTab === 'controls') {
      this.paneEl.innerHTML = `
        <h3 class="settings-pane-title">Wayfarer Controls</h3>
        <p class="settings-pane-sub">120 ms input buffer chains strikes, parries, and dodges smoothly on keyboard or touch.</p>
        <div class="setting-row">
          <div>
            <div class="setting-label">Touch screen controls</div>
            <div class="setting-desc">Show on-screen movement stick alongside touch combat buttons</div>
          </div>
          <select class="fantasy-select" aria-label="Touch screen controls" data-setting="touchControls">
            <option value="auto" ${s.touchControls === 'auto' ? 'selected' : ''}>Auto (Touch / Narrow)</option>
            <option value="on" ${s.touchControls === 'on' ? 'selected' : ''}>Always On</option>
            <option value="off" ${s.touchControls === 'off' ? 'selected' : ''}>Off</option>
          </select>
        </div>
        <div class="setting-row"><span class="setting-label">Move</span><strong style="font-family:var(--font-mono);font-size:13px;">Left Touch Stick / WASD</strong></div>
        <div class="setting-row"><span class="setting-label">Quick Cut</span><strong style="font-family:var(--font-mono);font-size:13px;">Tap J Slot / J / Left Click</strong></div>
        <div class="setting-row"><span class="setting-label">Heavy Strike</span><strong style="font-family:var(--font-mono);font-size:13px;">Tap K Slot / K / Right Click</strong></div>
        <div class="setting-row"><span class="setting-label">Dodge Roll (i-frames)</span><strong style="font-family:var(--font-mono);font-size:13px;">Tap Spc Slot / Space</strong></div>
        <div class="setting-row"><span class="setting-label">Shield Block</span><strong style="font-family:var(--font-mono);font-size:13px;">Hold Shield Slot / Shift</strong></div>
        <div class="setting-row"><span class="setting-label">Deflect Parry</span><strong style="font-family:var(--font-mono);font-size:13px;">Tap Q Slot / Q</strong></div>
        <div class="setting-row"><span class="setting-label">Drink Sunflask</span><strong style="font-family:var(--font-mono);font-size:13px;">Tap R Slot / R</strong></div>
        <div class="setting-row"><span class="setting-label">Interact (Shrine / Altar)</span><strong style="font-family:var(--font-mono);font-size:13px;">Tap Prompt / E</strong></div>
      `;
      this.paneEl.querySelector<HTMLSelectElement>('[data-setting="touchControls"]')?.addEventListener('change', (e) => {
        s.touchControls = (e.currentTarget as HTMLSelectElement).value as TouchControlsMode;
        this.onChanged();
      });
    } else {
      this.paneEl.innerHTML = `
        <h3 class="settings-pane-title">Echoes of the Weald</h3>
        <p class="settings-pane-sub">Procedural steel clangs, footsteps, and shrine chimes.</p>
        <div class="setting-row">
          <div>
            <div class="setting-label">Sound enabled</div>
            <div class="setting-desc">Toggle all synthesized combat and shrine audio</div>
          </div>
          <input type="checkbox" aria-label="Sound enabled" data-setting="soundEnabled" ${s.soundEnabled ? 'checked' : ''} style="width:20px;height:20px;accent-color:var(--gold-mid);cursor:pointer;" />
        </div>
        <div class="setting-row">
          <div>
            <div class="setting-label">Master volume</div>
            <div class="setting-desc" style="font-family:var(--font-mono);font-size:12px;">${Math.round(s.masterVolume * 100)}%</div>
          </div>
          <input type="range" aria-label="Master volume" min="0" max="100" value="${Math.round(s.masterVolume * 100)}" data-setting="masterVolume" style="accent-color:var(--gold-mid);cursor:pointer;" />
        </div>
      `;
      this.paneEl.querySelector<HTMLInputElement>('[data-setting="soundEnabled"]')?.addEventListener('change', (e) => {
        s.soundEnabled = (e.currentTarget as HTMLInputElement).checked;
        this.onChanged();
      });
      this.paneEl.querySelector<HTMLInputElement>('[data-setting="masterVolume"]')?.addEventListener('input', (e) => {
        s.masterVolume = Number((e.currentTarget as HTMLInputElement).value) / 100;
        this.onChanged();
        const desc = this.paneEl.querySelector('.setting-row:nth-of-type(2) .setting-desc');
        if (desc) desc.textContent = `${Math.round(s.masterVolume * 100)}%`;
      });
    }
  }
}
