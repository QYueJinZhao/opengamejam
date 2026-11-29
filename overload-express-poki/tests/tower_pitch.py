"""Browser comparisons of coin height, unsecured fares and the optional supply stop."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys

from playwright.sync_api import sync_playwright

sys.dont_write_bytecode = True
from pitch_qa import ROOT, FRAME_TEXT, label, press_label


def run(root, out, baseline):
    out.mkdir(parents=True, exist_ok=True)
    if any(out.iterdir()):
        raise ValueError(f'Output already in use: {out}')
    records = {'cases': [], 'errors': [], 'outside': [], 'images': {}}
    records['bundle'] = hashlib.sha256((root / 'dist-pitch/game.bundle.js').read_bytes()).hexdigest()
    child = subprocess.Popen(['node', 'serve.mjs', '--pitch'], cwd=root, env={**os.environ, 'PORT': '0'},
                             stdout=subprocess.PIPE, text=True)
    records['server_pid'] = child.pid
    try:
        origin = re.search(r'http://127\.0\.0\.1:\d+', child.stdout.readline()).group()
        with sync_playwright() as pw:
            browser = pw.chromium.launch()

            def screen(page, name):
                shot = page.screenshot(path=out / (name + '.png'))
                records['images'][name] = {'sha256': hashlib.sha256(shot).hexdigest(), 'viewport': page.viewport_size}

            def open_game(level=1, touch=False):
                wh = {'width': 844, 'height': 390} if touch else {'width': 640, 'height': 360}
                ctx = browser.new_context(viewport=wh, has_touch=touch, is_mobile=touch, device_scale_factor=1)
                ctx.add_init_script(FRAME_TEXT)

                def local(route):
                    if route.request.url.startswith(origin + '/'):
                        route.continue_()
                    else:
                        records['outside'].append(route.request.url)
                        route.abort()
                ctx.route('**/*', local)
                page = ctx.new_page()
                page.on('pageerror', lambda e: records['errors'].append(str(e)))
                page.on('console', lambda m: records['errors'].append(m.text) if m.type == 'error' else None)
                page.goto(origin if level == 1 else origin + '/?level=' + str(level))
                label(page, '^BOARDING TICKETS$')
                return ctx, page

            def place(page, x, y, touch=False):
                size = page.viewport_size
                scale = min(size['width'] / 1280, size['height'] / 720)
                (page.touchscreen.tap if touch else page.mouse.click)(
                    size['width'] / 2 + (x - 640) * scale, size['height'] / 2 + (y - 360) * scale)
                page.wait_for_timeout(245)

            def tower(layers, timely, touch=False):
                ctx, page = open_game(touch=touch)
                tap = page.touchscreen.tap if touch else page.mouse.click
                place(page, 535, 365, touch)
                for _ in range(layers - 1):
                    at = label(page, '^STACK HERE$|^MAIL IN REACH|^↑ .*COINS$|^TOP ROW')
                    tap(at['x'], at['y'])
                    page.wait_for_timeout(275)
                for x in (475, 600, 666, 726)[:5-layers]:
                    place(page, x, 365, touch)
                page.mouse.move(4, 4)
                if layers == 5 and timely and not touch:
                    screen(page, 'five-high')
                press_label(page, 'GO!', touch)
                label(page, '^5/5$')
                cdp = ctx.new_cdp_session(page) if touch else None
                held = False

                def crouch(on):
                    nonlocal held
                    if held == on:
                        return
                    if touch:
                        pt = label(page, '^DUCK$') if on else None
                        cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart' if on else 'touchEnd',
                                 'touchPoints': [{'x': pt['x'], 'y': pt['y']}] if on else []})
                    else:
                        (page.keyboard.down if on else page.keyboard.up)('s')
                    held = on

                peak = 0
                seen = set()
                for _ in range(210):
                    words = page.evaluate('frameLabels.map(v=>v.text)')
                    frame = ' '.join(words)
                    bank = re.search(r'BANKED (\d+)\s+HELD (\d+)', frame)
                    if bank:
                        peak = max(peak, int(bank[2]))
                    if 'HELD COINS' in frame:
                        seen.add('spill_after_' + ('brake' if 'brake' in seen else 'clear' if 'passed' in seen else 'duck' if 'duck' in seen else 'pickup'))
                    if 'MAIL ABOARD!' in frame and 'mail' not in seen:
                        seen.add('mail')
                        if layers == 5 and timely and not touch:
                            screen(page, 'coin-staircase')
                    if timely and 'DUCK NOW!' in frame and 'duck' not in seen:
                        crouch(True)
                        seen.add('duck')
                    if timely and held and ('PERFECT DUCK' in frame or 'RELEASE TO BANK' in frame) and 'passed' not in seen:
                        crouch(False)
                        seen.add('passed')
                    if 'BRAKE!' in frame and timely and 'brake' not in seen:
                        crouch(True)
                        seen.add('brake')
                    if 'Trip details' in words:
                        break
                    page.wait_for_timeout(80)
                crouch(False)
                label(page, '^Trip details$')
                summary = page.evaluate('frameLabels.map(v=>v.text)')
                if layers == 5 and (not timely or touch):
                    screen(page, 'touch-delivery' if timely else 'spilt-coins')
                press_label(page, '^Trip details$', touch)
                result = label(page, r'^STAIR GOLD \d+ · SPILT \d+$')['text']
                kept, spilled = map(int,re.findall(r'\d+', result))
                saved = int(re.search(r'\d+', label(page, r'SAVED \d+')['text'])[0])
                row = dict(layers=layers, actions='timed' if timely else 'idle', touch=touch,
                           peak_held=peak, banked=kept, spilt=spilled, saved=saved, cues=sorted(seen))
                records['cases'].append(row)
                print(row, flush=True)
                if spilled:
                    row['spill_headline'] = next(s for s in summary if s in (f'{spilled} GOLD SPILT', 'TRY AGAIN!'))
                if layers == 3 and timely:
                    press_label(page, '^‹ Back$')
                    press_label(page, '^NEXT STATION')
                    label(page, '^BOARDING TICKETS$')
                    row['advanced_without_opening_rewards'] = True
                ctx.close()
                return row

            def six_stack():
                ctx, page = open_game()
                place(page, 535, 365)
                heights = []
                for _ in range(5):
                    at = label(page, '^STACK HERE$|^MAIL IN REACH|^↑ .*COINS$|^TOP ROW')
                    heights.append(round(at['y'], 1))
                    page.mouse.click(at['x'], at['y'])
                    page.wait_for_timeout(320)
                final = label(page, '^TOP ROW')
                heights.append(round(final['y'], 1))
                assert all(a > b + 5 for a, b in zip(heights, heights[1:])), heights
                page.mouse.move(3, 3)
                screen(page, 'six-high')
                press_label(page, 'GO!')
                label(page, '^6/6$')
                records['cases'].append({'layers': 6, 'boarded': 6, 'stack_marker_y': heights})
                ctx.close()

            def station(stop, touch=False):
                ctx, page = open_game(4, touch)
                place(page, 535, 365, touch)
                press_label(page, 'GO!', touch)
                if baseline:
                    label(page, 'PICK 1 STRATEGY', timeout=30000)
                    screen(page, 'before-mandatory-stop')
                    assert not page.evaluate("frameLabels.some(v => v.text==='▶ GO!')")
                    records['cases'].append({'station': 4, 'old_mandatory_choices': 2})
                else:
                    label(page, '^STOP TO STACK$', timeout=24000)
                    if stop:
                        if touch:
                            press_label(page, '^STOP TO STACK$', True)
                        else:
                            page.keyboard.press('e')
                        label(page, 'BOARD OR GO', timeout=16000)
                        label(page, '^BOARDING TICKETS$')
                        assert not page.evaluate("frameLabels.some(v=> v.text.includes('PICK 1 STRATEGY'))")
                        place(page, 680, 365, touch)
                        press_label(page, 'GO!', touch)
                        label(page, r'^2/2$')
                    else:
                        screen(page, 'optional-stop')
                    label(page, 'RETRY|NEXT STATION', timeout=45000)
                    records['cases'].append({'station': 4, 'requested': stop, 'touch': touch, 'arrived': True})
                ctx.close()

            if baseline:
                station(False)
            else:
                flat = tower(1, False)
                mid = tower(3, True)
                high = tower(5, True)
                spill = tower(5, False)
                mobile = tower(5, True, True)
                assert flat['banked'] < mid['banked'] < high['banked'], records['cases']
                assert high['peak_held'] > 0 and high['banked'] > spill['banked'] and spill['spilt'] > 0
                assert mobile['banked'] == 15 and not mobile['spilt'] and mobile['peak_held'] == 12, mobile
                six_stack()
                station(False)
                station(True)
                station(True, True)
            browser.close()
        assert not records['errors'] and not records['outside'], (set(records['errors']), records['outside'])
    finally:
        child.terminate()
        child.wait(timeout=8)
        records['server_exited'] = child.poll() is not None
        (out / 'results.json').write_text(json.dumps(records, ensure_ascii=False, indent=2), encoding='utf8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--out', type=Path, required=True)
    parser.add_argument('--root', type=Path, default=ROOT)
    parser.add_argument('--baseline', action='store_true')
    args = parser.parse_args()
    run(args.root, args.out, args.baseline)
