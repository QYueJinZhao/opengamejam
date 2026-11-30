"""Follow the shipping progression, verify both wallets, and reload the result."""
import argparse
import hashlib
import json
import os
import re
import subprocess
from pathlib import Path

from playwright.sync_api import sync_playwright
from featured_routes_pitch import FORMATION_TARGET, ROLES, play_route
from pitch_qa import FRAME_TEXT, ROOT


def run(out, campaign_only=False):
    out.mkdir(parents=True, exist_ok=False)
    data = {'stations': [], 'endless': [], 'captures': {}, 'errors': [], 'external': []}
    server = subprocess.Popen(['node', 'serve.mjs', '--pitch'], cwd=ROOT,
                              env={**os.environ, 'PORT': '0'}, stdout=subprocess.PIPE, text=True)
    try:
        origin = re.search(r'http://127\.0\.0\.1:\d+', server.stdout.readline()).group()
        data.update(origin=origin, pid=server.pid, bundle=hashlib.sha256((ROOT / 'dist-pitch/game.bundle.js').read_bytes()).hexdigest())
        with sync_playwright() as pw:
            browser = pw.chromium.launch()
            page = browser.new_page(viewport={'width': 640, 'height': 360})
            page.add_init_script(FRAME_TEXT + FORMATION_TARGET)

            def local(route):
                if route.request.url.startswith(origin + '/'):
                    route.continue_()
                else:
                    data['external'].append(route.request.url)
                    route.abort()

            page.route('**/*', local)
            page.on('pageerror', lambda err: data['errors'].append(str(err)))
            page.clock.install(time='2026-11-29T01:00:00Z')
            page.clock.pause_at('2026-11-29T01:00:02Z')

            def tick(ms=160):
                page.clock.run_for(ms)

            def wordlist():
                return page.evaluate('window.frameLabels') or []

            def match(pattern):
                return next((row for row in reversed(wordlist()) if re.search(pattern, row['text'])), None)

            def words():
                return [row['text'] for row in wordlist()]

            def press(pattern):
                hit = match(pattern)
                assert hit, (pattern, words())
                page.mouse.click(hit['x'], hit['y'] - 4)
                tick()

            def shot(name):
                capture = page.screenshot(path=out / (name + '.png'))
                data['captures'][name] = hashlib.sha256(capture).hexdigest()

            def save():
                return page.evaluate("JSON.parse(localStorage.getItem('overload_express_poki_v2'))") or {}

            def drive_simple():
                page.keyboard.press('Space')
                tick()
                held = jumped = False
                for _ in range(250):
                    labels = words()
                    if 'GRADE' in labels:
                        score = int(labels[labels.index('TOTAL SCORE') + 1])
                        grade = labels[labels.index('GRADE') + 1]
                        break
                    duck = any(re.search(r'^▼ (DUCK NOW|STAY LOW)|BRAKE!|EXPRESS PASSING', text) for text in labels)
                    jump = any(re.search(r'JUMP NOW!|PULL UP!|SAVE CREW!', text) for text in labels)
                    if held != duck:
                        (page.keyboard.down if duck else page.keyboard.up)('s')
                    if jump and not jumped and not duck:
                        page.keyboard.press('w')
                    held, jumped = duck, jump
                    tick(110)
                else:
                    raise AssertionError(labels)
                if held:
                    page.keyboard.up('s')
                tick(1950)
                return score, grade

            page.goto(origin + '/?lang=en')
            tick(360)
            for station in range(1, 19):
                assert 'CREW SPOTS LEFT' in words(), (station, words())
                assert all(role in words() for role in ROLES), (station, words())
                for unlocked_at in (3, 6, 10):
                    assert (f'S{unlocked_at}' in words()) == (station < unlocked_at), (station, unlocked_at, words())
                assert not any(re.fullmatch('[★☆]{3}', text) for text in words())
                before = save().get('tickets', 0)
                result = play_route(page, station, False, data['captures'], out, expect_ss=False)
                tick(1900)
                state = save()
                assert result['grade'] != 'C', (station, result)
                assert state['bestByLevel'][f's{station}'] == result['score']
                assert state.get('endlessGold', 0) == 0
                unlocked = min(station, 17)
                assert state['unlockedIdx'] == unlocked, (station, state['rankByLevel'], words())
                result['earned'] = state['tickets'] - before
                assert result['earned'] == state['bestRewardByLevel'][f's{station}']
                data['stations'].append(result)
                print(station, result['score'], result['grade'], state['tickets'], flush=True)
                if station < 18:
                    press('^NEXT STATION')
                else:
                    assert state['ownedSkins'] == ['classic', 'mint', 'gold', 'sky']
                    assert state['equippedSkin'] == 'classic'
                    shot('campaign-finished')
                    press('^CAMPAIGN RECORD')
            campaign_gold = save()['tickets']
            if not campaign_only:
                press('^∞  ENDLESS MODE$')
                for wave in range(1, 7):
                    assert all(role in words() for role in ROLES), (wave, words())
                    page.keyboard.press('1')
                    tick()
                    for x in (245, 266, 289, 320, 348, 374, 399):
                        page.mouse.click(x, 187)
                        tick(275)
                    score, grade = drive_simple()
                    state = save()
                    assert grade != 'C' and state['bestEndlessWave'] == wave, (wave, words())
                    assert state['endlessGold'] > 0 and state['tickets'] == campaign_gold
                    data['endless'].append({'wave': wave, 'score': score, 'grade': grade, 'wallet': state['endlessGold']})
                    print('endless', wave, score, grade, state['endlessGold'], flush=True)
                    if wave != 6:
                        press('^NEXT WAVE')
                        press('^(SUPER GRIP|INFINITE DUCK|IRON SUMO|ACROBAT CREW|ROYAL DROP)$')
                    else:
                        assert state['ownedEndlessSkins'] == ['classic', 'cyber']
                        press('View paint')
                        assert 'ENDLESS COLLECTION' in words()
                        press('^Equip$')
                        assert save()['equippedEndlessSkin'] == 'cyber'
                        assert save()['equippedSkin'] == 'classic'
                        shot('endless-wallet-and-paint')
            page.reload()
            tick(450)
            assert save()['tickets'] == campaign_gold
            assert all(f's{station}' in save()['rankByLevel'] for station in range(1, 19))
            browser.close()
        assert not data['errors'] and not data['external'], data
    finally:
        server.terminate()
        server.wait(timeout=6)
        data['server_stopped'] = server.poll() is not None
        (out / 'flow.json').write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding='utf-8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--out', type=Path, required=True)
    parser.add_argument('--campaign-only', action='store_true')
    args = parser.parse_args()
    run(args.out, args.campaign_only)
