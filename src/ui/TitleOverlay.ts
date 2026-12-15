export function createTitleOverlay(onStart: () => void): {
  el: HTMLElement;
  setVisible: (visible: boolean) => void;
} {
  const el = document.createElement('section');
  el.className = 'title-overlay';
  el.setAttribute('aria-label', 'Title Screen');

  el.innerHTML = `
    <div></div>
    <div class="title-hero">
      <svg width="74" height="54" viewBox="0 0 74 54" aria-hidden="true">
        <circle cx="37" cy="27" r="14" fill="none" stroke="#d9b977" stroke-width="2" />
        <circle cx="37" cy="27" r="5" fill="#d9b977" />
        <path d="M37 3 L37 11 M37 43 L37 51 M13 27 L21 27 M53 27 L61 27 M20 10 L26 16 M48 38 L54 44 M54 10 L48 16 M26 38 L20 44" stroke="#a88a4d" stroke-width="2" stroke-linecap="round"/>
      </svg>
      <h1 class="title-heading">THORNWAKE</h1>
      <p class="title-sub">Cross the sunlit flagstones, best the Horned Sentinel, and kindle Pilgrim's Rest.</p>
      <button type="button" class="fantasy-btn fantasy-btn-primary" data-start="true">
        Begin Pilgrimage
      </button>
    </div>
    <div class="title-hints">
      Touch Stick / WASD Move · Tap Slots / J·K Strike · Hold Block / Shift · Space Dodge · Q Parry · R Sunflask · E Interact
    </div>
  `;

  const btn = el.querySelector<HTMLButtonElement>('[data-start="true"]')!;
  btn.addEventListener('click', () => {
    btn.blur();
    onStart();
  });

  return {
    el,
    setVisible(visible: boolean) {
      el.style.display = visible ? 'flex' : 'none';
    },
  };
}
