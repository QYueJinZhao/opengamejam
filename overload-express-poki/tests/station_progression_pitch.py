"""Verify both chapter gates in the shipped browser UI and open them by improving old stations."""
import argparse
import hashlib
import json
import os
import re
import subprocess
from pathlib import Path

from playwright.sync_api import sync_playwright
from featured_routes_pitch import FORMATION_TARGET, play_route
from pitch_qa import FRAME_TEXT, ROOT

SAVE_KEY = 'overload_express_poki_v2'


def run(out):
    out.mkdir(parents=True, exist_ok=False)
    evidence = {'gates': [], 'captures': {}, 'errors': [], 'external': []}
    server = subprocess.Popen(['node', 'serve.mjs', '--pitch'], cwd=ROOT,
                              env={**os.environ, 'PORT': '0'}, stdout=subprocess.PIPE, text=True)
    try:
        origin = re.search(r'http://127\.0\.0\.1:\d+', server.stdout.readline()).group()
        evidence['origin'] = origin
        evidence['pid'] = server.pid
        evidence['bundle'] = hashlib.sha256((ROOT / 'dist-pitch/game.bundle.js').read_bytes()).hexdigest()
        with sync_playwright() as pw:
            browser = pw.chromium.launch()
            for station, target, history_tab, locked_tab, title, leave_tickets in [
                (3, 7, 'RUSH HOUR', 'SHORTCUT', 'LAVA ROOF GAP', 4),
                (7, 13, 'SHORTCUT', 'ORBITAL', 'NEON EXPRESS', 7),
            ]:
                context = browser.new_context(viewport={'width': 640, 'height': 360})
                ranks = {f's{i}': ('S' if i < station else 'B') for i in range(1, target)}
                replay_id = f's{station}'
                state = {'scoreVersion': 7, 'rankByLevel': ranks, 'unlockedIdx': target - 2,
                         'bestByLevel': {replay_id: 17}, 'bestRewardByLevel': {replay_id: 15},
                         'tickets': 840, 'endlessGold': 117, 'bestEndlessWave': 3}
                context.add_init_script(FRAME_TEXT + FORMATION_TARGET)
                context.add_init_script(f"localStorage.setItem('{SAVE_KEY}', {json.dumps(json.dumps(state))});")

                def local(route):
                    if route.request.url.startswith(origin + '/'):
                        route.continue_()
                    else:
                        evidence['external'].append(route.request.url)
                        route.abort()

                context.route('**/*', local)
                page = context.new_page()
                page.on('pageerror', lambda err: evidence['errors'].append(str(err)))
                page.clock.install(time='2026-11-29T01:00:00Z')
                page.clock.pause_at('2026-11-29T01:00:02Z')
                page.goto(f'{origin}/?lang=en&level={station}')
                page.clock.run_for(380)

                def labels():
                    return page.evaluate('window.frameLabels')

                def press(pattern):
                    mark = next((mark for mark in reversed(labels()) if re.search(pattern, mark['text'])), None)
                    assert mark, (target, pattern, [row['text'] for row in labels()])
                    page.mouse.click(mark['x'], mark['y'] - 4)
                    page.clock.run_for(210)

                def read_save():
                    return page.evaluate(f"JSON.parse(localStorage.getItem('{SAVE_KEY}'))")

                page.keyboard.press('p')
                page.clock.run_for(190)
                press('^ROUTE MAP$')
                press('^' + locked_tab + '$')
                assert any(f'{station - 1}/{station} S MEDALS' in row['text'] for row in labels()), labels()
                press('^#' + str(target) + '$')
                assert read_save()['unlockedIdx'] == target - 2
                press('^' + history_tab + '$')
                press('^#' + str(station) + '$')
                result = play_route(page, station, False, evidence['captures'], out, expect_ss=False, leave_tickets=leave_tickets)
                page.clock.run_for(1950)
                saved = read_save()
                assert result['grade'] == 'S', result
                assert saved['unlockedIdx'] == target - 1
                assert saved['bestByLevel'][replay_id] == result['score']
                assert saved['endlessGold'] == state['endlessGold']
                earned = saved['tickets'] - state['tickets']
                assert earned == saved['bestRewardByLevel'][replay_id] - state['bestRewardByLevel'][replay_id]
                assert earned > 0
                press('^NEW CHAPTER')
                assert any(title in row['text'] for row in labels()), labels()
                evidence['gates'].append({'priorStation': station, 'opened': target, 'score': result['score'],
                                          'grade': result['grade'], 'earned': earned})
                print(f'Chapter {target} opened by {station} {result["grade"]}', flush=True)
                context.close()
            browser.close()
        assert not evidence['errors'] and not evidence['external'], evidence
    finally:
        server.terminate()
        server.wait(timeout=6)
        evidence['server_stopped'] = server.poll() is not None
        (out / 'gates.json').write_text(json.dumps(evidence, ensure_ascii=False, indent=2), encoding='utf-8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--out', required=True, type=Path)
    run(parser.parse_args().out)
