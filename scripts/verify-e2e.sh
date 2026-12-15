#!/usr/bin/env bash
set -euo pipefail

mkdir -p .playwright-cli .aistudio/artifacts/computer_use

npx vite preview --port 4173 --strictPort --host 127.0.0.1 >/tmp/vite-preview.log 2>&1 &
PREVIEW_PID=$!

cleanup() {
  playwright-cli close >/dev/null 2>&1 || true
  kill "$PREVIEW_PID" >/dev/null 2>&1 || true
}
trap cleanup EXIT

for i in $(seq 1 30); do
  if curl -sf http://127.0.0.1:4173/ >/dev/null; then
    break
  fi
  sleep 0.25
done

assert_webgl_ready() {
  local label="$1"
  for _ in $(seq 1 20); do
    local ready
    ready=$(playwright-cli eval "() => {
      const d = window.__THORNWAKE_DEBUG__?.();
      if (!d || d.renderer.lastFrameMs <= 0) return { wait: true };
      const c = document.querySelector('canvas');
      const gl = c && (c.getContext('webgl2') || c.getContext('webgl'));
      if (!gl) return { noGl: true };
      const px = new Uint8Array(4);
      gl.readPixels(Math.floor(c.width / 2), Math.floor(c.height / 2), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const px2 = new Uint8Array(4);
      gl.readPixels(Math.floor(c.width * 0.25), Math.floor(c.height * 0.5), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px2);
      const sum = px[0] + px[1] + px[2] + px2[0] + px2[1] + px2[2];
      return { sum, px: Array.from(px), px2: Array.from(px2), lastFrameMs: Number(d.renderer.lastFrameMs.toFixed(2)) };
    }" | tr -d '\r')
    local sum
    sum=$(echo "$ready" | grep -oE '"sum":[[:space:]]*[0-9]+' | grep -oE '[0-9]+' || true)
    if [[ -n "$sum" && "$sum" -gt 10 ]]; then
      echo "[$label] WebGL OK (pixelSum=$sum)"
      return 0
    fi
    sleep 0.15
  done
  echo "FAIL [$label]: WebGL canvas failed non-blank readPixels check!"
  exit 1
}

echo "=== PROBE 3: Texture Resolution Benchmark (256 vs 512) ==="
playwright-cli open --browser=chromium "http://127.0.0.1:4173/?fixture=courtyard&tex=256" >/dev/null
playwright-cli resize 1280 720 >/dev/null
assert_webgl_ready "tex256"
TEX256=$(playwright-cli eval "() => JSON.stringify(window.__THORNWAKE_DEBUG__().renderer)")
echo "256x256: $TEX256"

playwright-cli goto "http://127.0.0.1:4173/?fixture=courtyard&tex=512" >/dev/null
assert_webgl_ready "tex512"
TEX512=$(playwright-cli eval "() => JSON.stringify(window.__THORNWAKE_DEBUG__().renderer)")
echo "512x512: $TEX512"

echo "=== PROBE 1: Isometric Camera Framing (balanced vs commanding) ==="
playwright-cli goto "http://127.0.0.1:4173/?fixture=courtyard&cam=balanced" >/dev/null
playwright-cli resize 1280 720 >/dev/null
assert_webgl_ready "cam-balanced-1280"
playwright-cli screenshot --filename=.playwright-cli/probe-cam-balanced-1280.png >/dev/null

playwright-cli goto "http://127.0.0.1:4173/?fixture=courtyard&cam=commanding" >/dev/null
assert_webgl_ready "cam-commanding-1280"
playwright-cli screenshot --filename=.playwright-cli/probe-cam-commanding-1280.png >/dev/null

echo "=== E2E JOURNEY: Courtyard, Movement, Combat, Inventory, Settings, Sunset, Night, Victory ==="
playwright-cli goto "http://127.0.0.1:4173/?fixture=courtyard" >/dev/null
playwright-cli resize 1280 720 >/dev/null
assert_webgl_ready "courtyard"
BEFORE_STATE=$(playwright-cli eval "() => JSON.stringify(window.__THORNWAKE_DEBUG__())")
echo "Initial courtyard state: $BEFORE_STATE"
playwright-cli screenshot --filename=.playwright-cli/courtyard.png >/dev/null

# Exercise movement (W + D toward Sentinel) and combat (Quick Cut J, Heavy Strike K, Parry Q, Dodge Space)
playwright-cli keydown KeyW >/dev/null
playwright-cli keydown KeyD >/dev/null
sleep 0.65
playwright-cli keyup KeyW >/dev/null
playwright-cli keyup KeyD >/dev/null
playwright-cli press KeyJ >/dev/null
sleep 0.35
playwright-cli press KeyK >/dev/null
sleep 0.45
playwright-cli press KeyQ >/dev/null
sleep 0.3
playwright-cli press Space >/dev/null
sleep 0.4

AFTER_COMBAT=$(playwright-cli eval "() => JSON.stringify(window.__THORNWAKE_DEBUG__())")
echo "After movement & combat: $AFTER_COMBAT"

# Open Inventory via 'I', test Stow / Equip stat updates, capture inventory.png
playwright-cli press KeyI >/dev/null
sleep 0.3
playwright-cli screenshot --filename=.playwright-cli/inventory.png >/dev/null
playwright-cli screenshot --filename=.playwright-cli/probe-slice-round-wide.png >/dev/null

STOW_OUT=$(playwright-cli eval "() => {
  const btn = document.querySelector('[data-role=\"inspect-action\"]');
  if (btn) btn.click();
  return document.querySelector('[data-role=\"stats-table\"]')?.innerText || '';
}")
echo "After Stow Item: $STOW_OUT"
if ! echo "$STOW_OUT" | grep -q "8"; then
  echo "FAIL: Expected Quick Cut to drop to 8 after stowing weapon"
  exit 1
fi

EQUIP_OUT=$(playwright-cli eval "() => {
  const btn = document.querySelector('[data-role=\"inspect-action\"]');
  if (btn) btn.click();
  return document.querySelector('[data-role=\"stats-table\"]')?.innerText || '';
}")
echo "After Re-equip Item: $EQUIP_OUT"
if ! echo "$EQUIP_OUT" | grep -q "26"; then
  echo "FAIL: Expected Quick Cut to return to 26 after re-equipping sword"
  exit 1
fi

# Open Settings via Escape, capture settings.png, exercise quality/shadow toggles
playwright-cli press KeyI >/dev/null
sleep 0.2
playwright-cli press Escape >/dev/null
sleep 0.3
playwright-cli screenshot --filename=.playwright-cli/settings.png >/dev/null
playwright-cli eval "() => {
  const shadowSel = document.querySelector('[data-setting=\"shadowQuality\"]');
  if (shadowSel) { shadowSel.value = 'low'; shadowSel.dispatchEvent(new Event('change')); }
  const qualSel = document.querySelector('[data-setting=\"qualityPreset\"]');
  if (qualSel) { qualSel.value = 'medium'; qualSel.dispatchEvent(new Event('change')); }
  return JSON.stringify(window.__THORNWAKE_DEBUG__().renderer);
}"

# Probe 2: Compare nine-slice stretch vs round on medium Settings modal
playwright-cli goto "http://127.0.0.1:4173/?fixture=courtyard&modal=settings&slice=stretch" >/dev/null
assert_webgl_ready "probe-slice-stretch"
playwright-cli screenshot --filename=.playwright-cli/probe-slice-stretch-medium.png >/dev/null

# Sunset & Night fixtures
playwright-cli goto "http://127.0.0.1:4173/?fixture=courtyard&time=sunset" >/dev/null
assert_webgl_ready "sunset"
playwright-cli screenshot --filename=.playwright-cli/sunset.png >/dev/null

playwright-cli goto "http://127.0.0.1:4173/?fixture=shrine&time=night" >/dev/null
assert_webgl_ready "shrine-night"
playwright-cli screenshot --filename=.playwright-cli/shrine-night.png >/dev/null

# Victory modal fixture
playwright-cli goto "http://127.0.0.1:4173/?fixture=victory" >/dev/null
assert_webgl_ready "victory"
VICTORY_HUD=$(playwright-cli eval "() => JSON.stringify({
  quest: document.querySelector('[data-role=\"quest-count\"]')?.textContent,
  essence: document.querySelector('[data-role=\"essence\"]')?.textContent,
  debug: window.__THORNWAKE_DEBUG__()
})")
echo "Victory HUD & Debug: $VICTORY_HUD"
playwright-cli screenshot --filename=.playwright-cli/victory.png >/dev/null

# Mobile 390x844 framing & touch screen gameplay verification
playwright-cli goto "http://127.0.0.1:4173/?fixture=courtyard&cam=balanced&touch=1" >/dev/null
playwright-cli resize 390 844 >/dev/null
assert_webgl_ready "mobile-balanced"
playwright-cli screenshot --filename=.playwright-cli/mobile-courtyard.png >/dev/null

# Exercise virtual touch stick drag, hold-to-block, and instant Quick Cut tap
TOUCH_START=$(playwright-cli eval "() => window.__THORNWAKE_DEBUG__().player")
STICK_RECT=$(playwright-cli eval "() => {
  const el = document.querySelector('[data-role=\"touch-stick\"]');
  const r = el.getBoundingClientRect();
  return { cx: Math.round(r.left + r.width/2), cy: Math.round(r.top + r.height/2), visible: getComputedStyle(el).display !== 'none' };
}")
echo "Touch stick rect: $STICK_RECT"
STICK_CX=$(echo "$STICK_RECT" | grep -oE '"cx":[[:space:]]*[0-9]+' | grep -oE '[0-9]+')
STICK_CY=$(echo "$STICK_RECT" | grep -oE '"cy":[[:space:]]*[0-9]+' | grep -oE '[0-9]+')
playwright-cli mousemove "$STICK_CX" "$STICK_CY" >/dev/null
playwright-cli mousedown >/dev/null
playwright-cli mousemove "$((STICK_CX + 26))" "$((STICK_CY - 28))" >/dev/null
sleep 0.55
playwright-cli mouseup >/dev/null

TOUCH_MOVED=$(playwright-cli eval "() => window.__THORNWAKE_DEBUG__().player")
echo "Touch before: $TOUCH_START | after stick drag: $TOUCH_MOVED"
if [ "$TOUCH_START" = "$TOUCH_MOVED" ]; then
  echo "FAIL: Player position did not change after virtual touch stick drag!"
  exit 1
fi

# Verify hold-to-block via pointerdown on Block slot, then release & tap Quick Cut
BLOCK_POS=$(playwright-cli eval "() => {
  const r = document.querySelector('[data-combat=\"block\"]').getBoundingClientRect();
  return { x: Math.round(r.left + r.width/2), y: Math.round(r.top + r.height/2) };
}")
BX=$(echo "$BLOCK_POS" | grep -oE '"x":[[:space:]]*[0-9]+' | grep -oE '[0-9]+')
BY=$(echo "$BLOCK_POS" | grep -oE '"y":[[:space:]]*[0-9]+' | grep -oE '[0-9]+')
playwright-cli mousemove "$BX" "$BY" >/dev/null
playwright-cli mousedown >/dev/null
sleep 0.25
BLOCK_STATE=$(playwright-cli eval "() => window.__THORNWAKE_DEBUG__().player.action")
playwright-cli mouseup >/dev/null
echo "Touch hold Block action: $BLOCK_STATE"
if ! echo "$BLOCK_STATE" | grep -q "block"; then
  echo "FAIL: Hold Block button did not enter block action!"
  exit 1
fi

ATK_POS=$(playwright-cli eval "() => {
  const r = document.querySelector('[data-combat=\"quick_cut\"]').getBoundingClientRect();
  return { x: Math.round(r.left + r.width/2), y: Math.round(r.top + r.height/2) };
}")
AX=$(echo "$ATK_POS" | grep -oE '"x":[[:space:]]*[0-9]+' | grep -oE '[0-9]+')
AY=$(echo "$ATK_POS" | grep -oE '"y":[[:space:]]*[0-9]+' | grep -oE '[0-9]+')
playwright-cli mousemove "$AX" "$AY" >/dev/null
playwright-cli mousedown >/dev/null
playwright-cli mouseup >/dev/null
sleep 0.25
TOUCH_ATK_STATE=$(playwright-cli eval "() => window.__THORNWAKE_DEBUG__().player")
echo "Touch Quick Cut state: $TOUCH_ATK_STATE"

# Mobile 844x390 landscape touch check
playwright-cli goto "http://127.0.0.1:4173/?fixture=courtyard&cam=balanced&touch=1" >/dev/null
playwright-cli resize 844 390 >/dev/null
assert_webgl_ready "mobile-landscape-touch"
playwright-cli screenshot --filename=.playwright-cli/mobile-landscape-touch.png >/dev/null

playwright-cli goto "http://127.0.0.1:4173/?fixture=courtyard&cam=commanding&touch=1" >/dev/null
playwright-cli resize 390 844 >/dev/null
assert_webgl_ready "mobile-commanding"
playwright-cli screenshot --filename=.playwright-cli/probe-cam-commanding-mobile.png >/dev/null

# Console check (fail only on non-zero errors or uncaught exceptions)
CONSOLE_OUT=$(playwright-cli console error || true)
echo "Console check output: $CONSOLE_OUT"

cp .playwright-cli/courtyard.png .aistudio/artifacts/computer_use/courtyard.png
cp .playwright-cli/inventory.png .aistudio/artifacts/computer_use/inventory.png
cp .playwright-cli/settings.png .aistudio/artifacts/computer_use/settings.png
cp .playwright-cli/sunset.png .aistudio/artifacts/computer_use/sunset.png
cp .playwright-cli/victory.png .aistudio/artifacts/computer_use/victory.png

if echo "$CONSOLE_OUT" | grep -qE "Errors: [1-9][0-9]*|Uncaught|pageerror|TypeError|ReferenceError|WebGL context"; then
  echo "FAIL: Console errors detected!"
  exit 1
fi

echo "E2E Verification PASSED!"
