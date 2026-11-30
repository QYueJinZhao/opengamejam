"""Compare postal runs with player input in the compiled offline Poki build."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

sys.dont_write_bytecode = True
from pitch_qa import FRAME_TEXT, ROOT, label, press_label


def run(out):
    out.mkdir(parents=True, exist_ok=True)
    if any(out.iterdir()):
        raise ValueError(f'Capture directory already contains files: {out}')
    log = {'runs': [], 'errors': [], 'external': [], 'images': {}}
    log['build'] = {name: hashlib.sha256((ROOT / 'dist-pitch' / name).read_bytes()).hexdigest()
                    for name in ('index.html', 'game.bundle.js')}
    server = subprocess.Popen(['node', 'serve.mjs', '--pitch'], cwd=ROOT,
                              env={**os.environ, 'PORT': '0'}, stdout=subprocess.PIPE, text=True)
    log['server_pid'] = server.pid
    try:
        origin = re.search(r'http://127\.0\.0\.1:\d+', server.stdout.readline()).group()
        with sync_playwright() as pw:
            browser = pw.chromium.launch()

            def play(name, tower, action, touch=False, zh=False):
                width, height = (836, 470) if touch else (640, 360)
                ctx = browser.new_context(viewport={'width': width, 'height': height},
                                          has_touch=touch, is_mobile=touch, device_scale_factor=1)
                ctx.add_init_script(FRAME_TEXT)

                def local(route):
                    if route.request.url.startswith(origin + '/'):
                        route.continue_()
                    else:
                        log['external'].append(urlsplit(route.request.url).hostname)
                        route.abort()

                ctx.route('**/*', local)
                page = ctx.new_page()
                page.on('pageerror', lambda err: log['errors'].append(str(err)))
                page.on('console', lambda m: log['errors'].append(m.text) if m.type == 'error' else None)
                tap = page.touchscreen.tap if touch else page.mouse.click
                cdp = ctx.new_cdp_session(page) if touch else None

                def shot(key):
                    path = out / f'{key}.png'
                    data = page.screenshot(path=path)
                    log['images'][key] = {'path': path.name, 'size': [width, height],
                                          'sha256': hashlib.sha256(data).hexdigest()}

                page.goto(origin + '/?lang=en')
                label(page, 'CLICK THE ROOF|TAP THE ROOF')
                if zh:
                    press_label(page, '^EN$', touch)
                    label(page, '车顶上客')
                scale = min(width / 1280, height / 720)
                for x in (485, 543, 657, 715):
                    tap(width / 2 + (x - 640) * scale, height / 2 + 5 * scale)
                    page.wait_for_timeout(210)
                if tower:
                    mark = label(page, '^STACK HERE$|^点这里叠人$')
                    if name == 'tower-timed':
                        shot('01-stack')
                    tap(mark['x'], mark['y'])
                    label(page, 'MAIL IN REACH|够得到邮袋')
                else:
                    tap(width / 2 - 40 * scale, height / 2 + 5 * scale)
                page.wait_for_timeout(320)
                page.mouse.move(4, 4)
                press_label(page, 'GO!|发车$', touch)
                label(page, '^5/5$')
                held = False

                def duck(hold):
                    nonlocal held
                    if held == hold:
                        return
                    if touch:
                        points = []
                        if hold:
                            b = label(page, '^DUCK$|^缩头$')
                            points = [{'x': b['x'], 'y': b['y']}]
                        cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart' if hold else 'touchEnd',
                                                              'touchPoints': points})
                    elif hold:
                        page.keyboard.down('s')
                    else:
                        page.keyboard.up('s')
                    held = hold

                if action == 'early':
                    duck(True)
                seen = set()
                for _ in range(195):
                    labels = page.evaluate('frameLabels.map(v => v.text)')
                    cue = ' '.join(labels)
                    if re.search(r'STAND TALL FOR MAIL|站高接邮袋', cue):
                        seen.add('pickup')
                    if re.search(r'MAIL ABOARD!|接到邮袋', cue) and 'caught' not in seen:
                        seen.add('caught')
                        if name == 'tower-timed':
                            shot('02-catch')
                    if re.search(r'DUCK NOW!|立刻缩头', cue) and 'gate' not in seen:
                        seen.add('gate')
                        if action == 'timed':
                            duck(True)
                    if re.search(r'MAIL SAFE!|邮袋过桥|RELEASE TO BANK|松手存币', cue) and 'clear' not in seen:
                        seen.add('clear')
                        if name == 'tower-timed':
                            shot('03-bridge')
                        if action == 'timed':
                            duck(False)
                    if action == 'timed' and re.search(r'BRAKE!|终点急刹', cue) and 'brake' not in seen:
                        seen.add('brake')
                        duck(True)
                    if re.search(r'RETRY|NEXT STATION|再试一次|重试|再来一趟|下一站', cue):
                        break
                    page.wait_for_timeout(100)
                label(page, '^Trip details$|^行程明细$', timeout=6000)
                if held and not touch:
                    page.keyboard.up('s')
                if held and touch:
                    cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
                if name == 'tower-timed':
                    shot('04-delivery')
                if name == 'touch-zh':
                    shot('05-touch-zh')
                press_label(page, '^Trip details$|^行程明细$', touch)
                label(page, '^TRIP DETAILS$|^行程明细$')
                label(page, r'^(Riders|乘客) \d+ \+')
                results = page.evaluate('frameLabels.map(v => v.text)')
                outcome = next(v for v in results if re.search(r'MAIL DELIVERED|MAIL HIT THE BRIDGE|MAIL TOO HIGH|CARRIER FELL|MISSED MAIL|邮袋送达|邮袋撞桥了|邮袋太高了|邮差跌落了|邮袋掠过了', v))
                formula_index = next(i for i,v in enumerate(results) if re.match(r'^(Riders|乘客) \d+ \+', v))
                record = {'case': name, 'input': 'touch' if touch else 'mouse/keyboard', 'viewport': [width,height],
                          'riders': 5, 'seen': sorted(seen), 'outcome': outcome, 'score': int(results[formula_index-1]),
                          'formula': results[formula_index], 'rank': next(v for v in results if v in ('SS','S','A','B','C'))}
                log['runs'].append(record)
                print(json.dumps(record, ensure_ascii=False), flush=True)
                if action == 'timed':
                    assert 'DELIVERED' in outcome or '送达' in outcome, record
                    assert re.search(r'\+12 (mail|邮袋)', record['formula']), record
                elif not tower:
                    assert 'TOO HIGH' in outcome and record['rank'] != 'C', record
                elif action == 'early':
                    assert 'STAND TO CATCH' in outcome, record
                else:
                    assert 'BRIDGE' in outcome or 'CARRIER FELL' in outcome, record
                if name == 'touch-zh':
                    press_label(page, '^‹ 返回$', True)
                    label(page, '^本站评级$')
                    press_label(page, '^下一站', True)
                    label(page, '^剩余人口$')
                    label(page, '^S3$')
                    assert page.evaluate("JSON.parse(localStorage.getItem('overload_express_poki_v2')).unlockedIdx") == 1
                    record['touch_next_station'] = True
                if name == 'tower-idle':
                    shot('06-missed-bridge')
                    press_label(page, '^Retry$|^RETRY$')
                    label(page, '^CREW SPOTS LEFT$')
                    assert not page.evaluate("frameLabels.some(a => a.text.includes('MAIL HIT THE BRIDGE'))")
                ctx.close()

            play('flat-idle', False, 'none')
            play('tower-idle', True, 'none')
            play('tower-timed', True, 'timed')
            play('tower-early', True, 'early')
            play('touch-zh', True, 'timed', touch=True, zh=True)
            browser.close()
        assert not log['external'] and not log['errors'], (set(log['external']), set(log['errors']))
    finally:
        server.terminate()
        server.wait(timeout=8)
        log['server_stopped'] = server.returncode is not None
        (out / 'runs.json').write_text(json.dumps(log, ensure_ascii=False, indent=2) + '\n', encoding='utf8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--out', required=True, type=Path)
    run(parser.parse_args().out)
