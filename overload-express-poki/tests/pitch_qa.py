"""Poki Pitch Build Real-Browser QA & Submission Screenshot Generator.
Starts `node serve.mjs --pitch` on an ephemeral localhost port, verifies:
  1. Zero pageerror / console.error across Desktop & Mobile viewports.
  2. Zero external network requests (100% self-contained Pitch bundle).
  3. Clean 1280x720 submission screenshots: title, stacking/synergy, running action.
  4. Mobile Portrait rotate overlay displays & dismisses cleanly; Landscape hides it.
"""
import json
import os
import re
import subprocess
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'pitch-assets'
OUT.mkdir(parents=True, exist_ok=True)


def main():
    child = subprocess.Popen(
        ['node', 'serve.mjs', '--pitch'],
        cwd=ROOT,
        env={**os.environ, 'PORT': '0'},
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        encoding='utf-8',
    )
    errors = []
    external_requests = []
    checks = {}

    try:
        line = child.stdout.readline()
        m = re.search(r'http://127\.0\.0\.1:\d+', line)
        assert m, f'Failed to start serve.mjs --pitch: {line!r}'
        origin = m.group(0)

        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)

            def attach_monitors(page):
                page.on('pageerror', lambda err: errors.append(f'pageerror: {err}'))
                page.on('console', lambda msg: errors.append(f'console.error: {msg.text}') if msg.type == 'error' else None)
                def on_req(req):
                    url = req.url
                    if not url.startswith(origin + '/') and not url.startswith('data:') and not url.startswith('blob:'):
                        external_requests.append(url)
                page.on('request', on_req)

            # --- 1) Desktop 1280x720: Title, Stacking/Synergy, Running Action ---
            ctx = browser.new_context(viewport={'width': 1280, 'height': 720}, device_scale_factor=1)
            page = ctx.new_page()
            attach_monitors(page)

            # Shot 1: Sunny Live-Train Title Screen
            page.goto(f'{origin}/?reset=1', wait_until='networkidle')
            page.wait_for_timeout(850)
            page.screenshot(path=str(OUT / 'shot-1-title.png'))
            checks['shot_1_title'] = True

            # Shot 2: Full-Roster Card Stacking on Station 6 (Royal Sunset, Metro Train)
            page.goto(f'{origin}/?level=6&tier=2&stretch=1', wait_until='networkidle')
            page.wait_for_timeout(500)
            # Pick [2] Sumo anchors -> [4] Stretchy -> [1] Sprinters -> [3] Gecko -> [6] King + [F] Lv Up!
            seq_s6 = [
                ('Digit2', 565, 356), ('Digit2', 645, 356),
                ('Digit4', 605, 315),
                ('Digit1', 550, 295), ('Digit1', 610, 295),
                ('Digit3', 515, 420),
                ('Digit6', 605, 265),
            ]
            for idx, (key, sx, sy) in enumerate(seq_s6):
                page.keyboard.press(key)
                page.wait_for_timeout(110)
                page.mouse.click(sx, sy)
                page.wait_for_timeout(170)
            # Move cursor off play area & let transient toast fade for a spotless marketing screenshot
            page.mouse.move(10, 10)
            page.wait_for_timeout(2200)
            page.screenshot(path=str(OUT / 'shot-2-stacking.png'))
            checks['shot_2_stacking'] = True

            # Extra QA shot: Simplified Chinese UI preview (?lang=zh) in isolated context (no localStorage bleed)
            zh_ctx = browser.new_context(viewport={'width': 1280, 'height': 720}, device_scale_factor=2)
            zh_page = zh_ctx.new_page()
            attach_monitors(zh_page)
            zh_page.goto(f'{origin}/?level=6&tier=2&stretch=1&lang=zh', wait_until='networkidle')
            zh_page.wait_for_timeout(450)
            for (key, sx, sy) in [('Digit2', 565, 356), ('Digit4', 610, 315), ('Digit1', 565, 300), ('Digit5', 495, 356)]:
                zh_page.keyboard.press(key)
                zh_page.wait_for_timeout(100)
                zh_page.mouse.click(sx, sy)
                zh_page.wait_for_timeout(160)
            zh_page.mouse.move(10, 10)
            zh_page.wait_for_timeout(1800)
            zh_page.screenshot(path=str(OUT / 'qa-zh-preview.png'))
            zh_ctx.close()
            checks['qa_zh_preview'] = True

            # Shot 3: High-Speed Action approaching Yellow Skywalk Bridge on Station 3 (Skywalk City)
            page.goto(f'{origin}/?level=3&tier=1&stretch=1', wait_until='networkidle')
            page.wait_for_timeout(450)
            page.keyboard.press('Digit1')
            page.wait_for_timeout(100)
            for (sx, sy) in [(550, 356), (605, 356), (665, 356), (550, 310), (605, 310), (578, 268), (645, 310)]:
                page.mouse.click(sx, sy)
                page.wait_for_timeout(150)
            page.mouse.move(10, 10)
            page.wait_for_timeout(220)
            page.keyboard.press('Space')  # GO!
            # Wait until yellow Skywalk Bridge enters right side of frame, then Jump!
            page.wait_for_timeout(5650)
            page.keyboard.press('KeyW')
            page.wait_for_timeout(180)
            page.screenshot(path=str(OUT / 'shot-3-action.png'))
            checks['shot_3_action'] = True

            # Extra QA comparison shot: Station 9 Lava Gorge + Tier 4 XL Hyper Maglev + 6-Card Loadout
            page.goto(f'{origin}/?level=9&tier=4&stretch=2', wait_until='networkidle')
            page.wait_for_timeout(450)
            lava_seq = [
                ('Digit2', 520, 356), ('Digit2', 640, 356), ('Digit4', 580, 315),
                ('Digit5', 450, 356), ('Digit1', 530, 295), ('Digit1', 610, 295),
                ('Digit3', 735, 420), ('Digit6', 580, 268),
            ]
            for (key, sx, sy) in lava_seq:
                page.keyboard.press(key)
                page.wait_for_timeout(100)
                page.mouse.click(sx, sy)
                page.wait_for_timeout(140)
            page.mouse.move(10, 10)
            page.wait_for_timeout(1800)
            page.screenshot(path=str(OUT / 'qa-lava-maglev.png'))
            checks['qa_lava_maglev'] = True

            # Extra QA shot: Garage 8-Card Deck Builder tab
            page.mouse.click(1150, 34)  # Open Garage
            page.wait_for_timeout(250)
            page.mouse.click(741, 144)  # CARDS / DECK Builder tab
            page.wait_for_timeout(300)
            page.screenshot(path=str(OUT / 'qa-deck-builder.png'))
            checks['qa_deck_builder'] = True

            # Extra QA shot: Clear Station 1 -> Real Rank Loot Draft (3-Pick-1)
            page.goto(f'{origin}/?level=1&reset=1', wait_until='networkidle')
            page.wait_for_timeout(400)
            for (sx, sy) in [(540, 360), (590, 360), (640, 360), (540, 320), (590, 320), (640, 320)]:
                page.mouse.click(sx, sy)
                page.wait_for_timeout(140)
            page.keyboard.press('Space')  # GO!
            page.wait_for_timeout(15400)  # Arrive at terminal station + complete 5-stage progressive result reveal
            page.screenshot(path=str(OUT / 'qa-loot-draft.png'))
            checks['qa_loot_draft'] = True
            ctx.close()

            # --- 2) Mobile Portrait (390x844, touch) -> #rotate-hint visible & dismissible ---
            p_ctx = browser.new_context(
                viewport={'width': 390, 'height': 844},
                device_scale_factor=2,
                has_touch=True,
                is_mobile=True,
            )
            p_page = p_ctx.new_page()
            attach_monitors(p_page)
            p_page.goto(f'{origin}/', wait_until='networkidle')
            p_page.wait_for_timeout(450)
            hint = p_page.locator('#rotate-hint')
            assert hint.is_visible(), 'Mobile portrait must show #rotate-hint'
            p_page.screenshot(path=str(OUT / 'qa-mobile-portrait.png'))
            p_page.locator('#rotate-hint button').first.click()
            p_page.wait_for_timeout(200)
            assert not hint.is_visible(), 'Clicking CONTINUE ANYWAY must hide #rotate-hint'
            checks['mobile_portrait_rotate_hint'] = True
            p_ctx.close()

            # --- 3) Mobile Landscape (844x390, touch) -> #rotate-hint hidden ---
            l_ctx = browser.new_context(
                viewport={'width': 844, 'height': 390},
                device_scale_factor=2,
                has_touch=True,
                is_mobile=True,
            )
            l_page = l_ctx.new_page()
            attach_monitors(l_page)
            l_page.goto(f'{origin}/?level=3&tier=1&stretch=1', wait_until='networkidle')
            l_page.wait_for_timeout(500)
            assert not l_page.locator('#rotate-hint').is_visible(), 'Mobile landscape must NOT show #rotate-hint'
            l_page.screenshot(path=str(OUT / 'qa-mobile-landscape.png'))
            checks['mobile_landscape_clean'] = True
            l_ctx.close()

            browser.close()
    finally:
        child.terminate()
        try:
            child.wait(timeout=4)
        except subprocess.TimeoutExpired:
            child.kill()

    summary = {
        'checks': checks,
        'errors': errors,
        'external_requests': external_requests,
        'screenshots': sorted([f.name for f in OUT.glob('*.png')]),
    }
    print(json.dumps(summary, indent=2, ensure_ascii=False))
    if errors or external_requests:
        sys.exit(1)


if __name__ == '__main__':
    main()
