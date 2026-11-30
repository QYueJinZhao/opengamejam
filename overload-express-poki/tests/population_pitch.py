"""Target the v6 population and support interactions in the compiled browser build."""
import argparse
import hashlib
import json
import os
import re
import subprocess
from pathlib import Path

from playwright.sync_api import sync_playwright

from featured_routes_pitch import FORMATION_TARGET
from pitch_qa import FRAME_TEXT, ROOT


def run(out):
    out.mkdir(parents=True, exist_ok=False)
    bundle = ROOT / 'dist-pitch' / 'game.bundle.js'
    evidence = {'bundle': hashlib.sha256(bundle.read_bytes()).hexdigest(), 'screens': {},
                'cases': [], 'errors': [], 'external': []}
    server = subprocess.Popen(['node', 'serve.mjs', '--pitch'], cwd=ROOT,
                              env={**os.environ, 'PORT': '0'}, stdout=subprocess.PIPE, text=True)
    try:
        origin = re.search(r'http://127\.0\.0\.1:\d+', server.stdout.readline()).group()
        evidence.update(origin=origin, pid=server.pid)
        with sync_playwright() as pw:
            browser = pw.chromium.launch()
            for touch in (False, True):
                context = browser.new_context(viewport={'width': 640, 'height': 360},
                                              has_touch=touch, is_mobile=touch)

                def local(route):
                    if route.request.url.startswith(origin + '/'):
                        route.continue_()
                    else:
                        evidence['external'].append(route.request.url)
                        route.abort()

                context.route('**/*', local)
                page = context.new_page()
                page.on('pageerror', lambda error: evidence['errors'].append(str(error)))
                page.add_init_script(FRAME_TEXT + FORMATION_TARGET)
                page.clock.install(time='2026-11-30T02:00:00Z')
                page.clock.pause_at('2026-11-30T02:00:02Z')
                tap = page.touchscreen.tap if touch else page.mouse.click

                def tick(ms=330):
                    page.clock.run_for(ms)

                def labels():
                    return page.evaluate('window.frameLabels')

                def words():
                    return [label['text'] for label in labels()]

                def remaining():
                    board = words()
                    return int(board[board.index('CREW SPOTS LEFT') + 1])

                def press(text):
                    mark = next(label for label in labels() if label['text'] == text)
                    tap(mark['x'], mark['y'] - 4)
                    tick(130)

                def shot(name):
                    image = page.screenshot(path=out / (name + '.png'))
                    evidence['screens'][name] = hashlib.sha256(image).hexdigest()

                def open_station(n):
                    page.goto(f'{origin}/?lang=en&level={n}')
                    tick()
                    assert 'CREW SPOTS LEFT' in words(), words()
                    assert not any(re.search(r'boarding tickets|\btix\b', text, re.I) for text in words())

                if not touch:
                    open_station(3)
                    assert remaining() == 12
                    page.keyboard.press('1')
                    tap(300, 181)
                    tick()
                    assert remaining() == 11
                    page.keyboard.press('2')
                    page.mouse.move(300, 151)
                    tick(120)
                    assert 'TOO HEAVY!' in words(), words()
                    shot('sumo-rejects-light-roof')
                    tap(300, 151)
                    tick()
                    assert remaining() == 11
                    page.keyboard.press('z')
                    tick(120)
                    assert remaining() == 12
                    evidence['cases'].append('Sumo rejects a light shoulder without consuming population; undo returns one')

                    open_station(10)
                    page.keyboard.press('4')
                    page.mouse.move(300, 181)
                    tick(120)
                    assert 'MY SHOES!' in words(), words()
                    tap(300, 181)
                    tick()
                    assert remaining() == 17
                    shot('king-rejects-bare-roof')
                    page.keyboard.press('1')
                    for x in (274.5, 325.5):
                        tap(x, 181)
                        tick()
                    page.keyboard.press('4')
                    for x in (274.5, 325.5):
                        tap(x, 151)
                        tick()
                    assert remaining() == 13
                    assert 'RIVAL KINGS!' in words() and words().count('×2') == 2, words()
                    shot('royal-rivals-keep-multipliers')
                    page.keyboard.press('1')
                    page.mouse.move(274, 128)
                    tick(120)
                    assert 'CROWN!' in words(), words()
                    evidence['cases'].append('Kings refuse the bare roof, hold two shoulders, and show both royal multipliers')
                else:
                    open_station(4)
                    press('Formation')
                    for step in range(3):
                        press('SUMO')
                        point = page.evaluate('window.formationTarget')
                        assert point and (step != 2 or 'SUMO · PYRAMID' in words()), words()
                        if step == 2:
                            shot('touch-pyramid-target')
                        tap(point['x'], point['y'])
                        tick()
                        assert remaining() == 12 - step
                    assert 'PYRAMID LOCKED!' in words(), words()
                    shot('touch-pyramid-built')
                    press('UNDO')
                    assert remaining() == 11
                    evidence['cases'].append('Touch places and undoes a Sumo pyramid through the guide, one population per Sumo')
                context.close()
            browser.close()
        assert not evidence['errors'] and not evidence['external'], evidence
    finally:
        server.terminate()
        server.wait(timeout=6)
        evidence['server_stopped'] = server.poll() is not None
        (out / 'results.json').write_text(json.dumps(evidence, ensure_ascii=False, indent=2), encoding='utf-8')
    print(f'{len(evidence["cases"])} v6 browser interaction checks passed')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--out', type=Path, required=True)
    run(parser.parse_args().out)
