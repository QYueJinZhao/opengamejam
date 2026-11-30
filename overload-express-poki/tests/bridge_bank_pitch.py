"""Compare bridge exits and immediate retries through the compiled game's normal controls."""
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
from pitch_qa import FRAME_TEXT, ROOT, label, press_label


def run(root, out, baseline=False):
    out.mkdir(parents=True, exist_ok=False)
    cases, errors, external = {}, [], []
    server = subprocess.Popen(['node', 'serve.mjs', '--pitch'], cwd=root, env={**os.environ, 'PORT': '0'},
                              stdout=subprocess.PIPE, text=True)
    origin = None
    try:
        origin = re.search(r'http://127\.0\.0\.1:\d+', server.stdout.readline()).group()
        with sync_playwright() as pw:
            browser = pw.chromium.launch()

            def trip(name, release, touch=False, replay=False):
                zh = touch
                size = dict(width=844, height=390) if touch else dict(width=640, height=360)
                ctx = browser.new_context(viewport=size, has_touch=touch, is_mobile=touch,
                                          locale='zh-CN' if zh else 'en-US', device_scale_factor=1)
                ctx.add_init_script(FRAME_TEXT)
                def local(route):
                    if route.request.url.startswith(origin + '/'):
                        route.continue_()
                    else:
                        external.append(route.request.url)
                        route.abort()
                ctx.route('**/*', local)
                page = ctx.new_page()
                page.on('pageerror', lambda e: errors.append(str(e)))
                page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
                tap = page.touchscreen.tap if touch else page.mouse.click
                cdp = ctx.new_cdp_session(page) if touch else None
                page.goto(origin + '/?lang=en')
                if zh and page.locator('html').get_attribute('lang') != 'zh-CN':
                    press_label(page, '^EN$', True)
                row = cases[name] = {'input': 'touch-zh' if touch else 'keyboard-en', 'stages': []}

                def duck(on):
                    if not touch:
                        (page.keyboard.down if on else page.keyboard.up)('s')
                    elif on:
                        at = label(page, '^缩头$')
                        cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [dict(x=at['x'], y=at['y'])]})
                    else:
                        cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})

                def photo(tag):
                    page.screenshot(path=out / f'{name}-{tag}.png')

                for stage in range(1, 2 if replay or touch else 3):
                    label(page, '^剩余人口$|^CREW SPOTS LEFT$')
                    if stage == 2:
                        press_label(page, '^SPRINTER$|^跑者$', touch)
                    scale = min(size['width'] / 1280, size['height'] / 720)
                    tap(size['width']/2 - 105 * scale, size['height']/2 + 5 * scale)
                    if stage == 1:
                        label(page, '^STACK HERE$|^点这里叠人$')
                        if not baseline:
                            row['first_goal'] = label(page, '1/5 (PTS|分)')['text']
                        if name == 'release':
                            photo('boarding')
                    for _ in range(4):
                        marker = label(page, '^STACK HERE$|^MAIL IN REACH|^↑ .*COINS$|^TOP ROW|^点这里叠人$|^够得到邮袋|^↑ 第|^顶排')
                        tap(marker['x'], marker['y'])
                        page.wait_for_timeout(300)
                    press_label(page, 'GO!|▶ 发车', touch)
                    label(page, '^5/5$')
                    if replay:
                        wallet = page.evaluate("JSON.parse(localStorage.getItem('overload_express_poki_v2')).tickets")
                        label(page, 'HELD COINS|掉了 .* 枚金币', timeout=16000)
                        if touch:
                            press_label(page, '^Ⅱ$', True)
                            press_label(page, '原阵型重跑|重新开始本站', True)
                        else:
                            page.keyboard.press('r')
                        if baseline:
                            label(page, '^CLICK THE ROOF$|轻点车顶上客')
                            row['riders_on_restart'] = 0
                            break
                        label(page, '^5/5$')
                        label(page, '^BANKED 0 +HELD 0$|^已存 0 +随身 0$')
                        assert page.evaluate("JSON.parse(localStorage.getItem('overload_express_poki_v2')).tickets") == wallet
                        row['riders_on_restart'] = 5
                    label(page, 'DUCK NOW!|立刻缩头', timeout=16000)
                    duck(True)
                    label(page, 'PERFECT DUCK|极限缩头' if baseline else 'RELEASE TO BANK|松手存币', timeout=6000)
                    held = label(page, '^BANKED .*HELD|^已存 .*随身')['text']
                    cargo = int(re.findall(r'\d+', held)[-1])
                    if not baseline:
                        assert cargo > 0, (stage, held)
                    if stage == 1 and (name == 'release' or touch):
                        photo('exit')
                    if not release and not touch:
                        page.wait_for_timeout(1550)
                    if name == 'retry' and not baseline:
                        page.keyboard.down('ArrowDown')
                        duck(False)
                        label(page, 'RELEASE TO BANK')
                        assert int(re.findall(r'\d+', label(page, '^BANKED .*HELD')['text'])[-1]) == cargo
                        page.keyboard.up('ArrowDown')
                        row['both_duck_keys_must_release'] = True
                    elif touch and not release:
                        cdp.send('Input.dispatchTouchEvent', {'type': 'touchCancel', 'touchPoints': []})
                    else:
                        duck(False)
                    if not baseline and release:
                        label(page, f'{cargo} COINS SAFE|{cargo} 枚金币已存')
                    page.wait_for_timeout(130)
                    after = label(page, '^BANKED .*HELD|^已存 .*随身')['text']
                    if touch and not release:
                        assert int(re.findall(r'\d+', after)[-1]) == cargo, after
                        row['cancel_kept_at_risk'] = cargo
                    if stage == 1 and name == 'release':
                        photo('settled')
                    # Deliberately miss subsequent bridges in both station-two runs.
                    label(page, 'BRAKE!|终点急刹|急刹·', timeout=25000)
                    duck(True)
                    label(page, '^Trip details$|^行程明细$', timeout=16000)
                    duck(False)
                    press_label(page, '^Trip details$|^行程明细$', touch)
                    detail = label(page, '^STAIR GOLD [0-9]+ · SPILT|^阶梯金币 [0-9]+ 枚 · 散落')['text']
                    gold, lost = map(int, re.findall(r'\d+', detail))
                    row['stages'].append(dict(station=stage, held_at_exit=held, after_release=after, gold=gold, lost=lost))
                    if stage == 2:
                        photo('later-spill')
                    elif not touch and not replay:
                        press_label(page, '^‹ Back$')
                        press_label(page, '^NEXT STATION')
                ctx.close()
                print(name, row, flush=True)

            trip('release', True)
            trip('hold', False)
            trip('retry', True, replay=True)
            if not baseline:
                trip('touch', True, touch=True, replay=True)
                trip('cancel', False, touch=True)
            browser.close()
        assert not errors and not external, (errors, external)
        bank = cases['release']['stages'][-1]
        risk = cases['hold']['stages'][-1]
        if baseline:
            assert int(re.findall(r'\d+', bank['after_release'])[-1]) > 0, bank
        else:
            assert int(re.findall(r'\d+', bank['held_at_exit'])[-1]) == 12, bank
            assert int(re.findall(r'\d+', bank['after_release'])[-1]) == 0, bank
            assert int(re.findall(r'\d+', risk['after_release'])[-1]) > 0, risk
            assert bank['gold'] > risk['gold'] and bank['lost'] < risk['lost'], cases
    finally:
        server.terminate()
        server.wait(timeout=8)
        report = dict(cases=cases, errors=errors, external=external, origin=origin, server_pid=server.pid,
                      server_exited=server.poll() is not None,
                      bundle_sha256=hashlib.sha256((root / 'dist-pitch/game.bundle.js').read_bytes()).hexdigest())
        (out / 'results.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--out', type=Path, required=True)
    parser.add_argument('--root', type=Path, default=ROOT)
    parser.add_argument('--baseline', action='store_true')
    args = parser.parse_args()
    run(args.root, args.out, args.baseline)
