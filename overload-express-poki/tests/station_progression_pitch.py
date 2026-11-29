"""Drive the receipt, station workshop and score guide from the compiled pitch."""
import argparse
import base64
from io import BytesIO
import hashlib
import json
import os
import re
import subprocess
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright
from pitch_qa import FRAME_TEXT, ROOT, label, press_label

KEY = 'overload_express_poki_v2'
FIRST_STRETCH_COST = 83


def run(out, cases):
    out.mkdir(parents=True, exist_ok=True)
    if any(out.iterdir()):
        raise ValueError(f'Capture directory already used: {out}')
    root = ROOT
    report = {'checks': [], 'images': {}, 'errors': [], 'external': []}
    report['build'] = hashlib.sha256((root / 'dist-pitch/game.bundle.js').read_bytes()).hexdigest()
    server = subprocess.Popen(['node', 'serve.mjs', '--pitch'], cwd=root, env={**os.environ, 'PORT': '0'},
                              stdout=subprocess.PIPE, text=True, encoding='utf-8')
    report['server_pid'] = server.pid
    try:
        origin = re.search(r'http://127\.0\.0\.1:\d+', server.stdout.readline()).group()
        with sync_playwright() as pw:
            browser = pw.chromium.launch()

            def play(mode, touch=False):
                width, height = (844, 390) if touch else (640, 360)
                ctx = browser.new_context(viewport={'width': width, 'height': height}, has_touch=touch,
                                          is_mobile=touch, device_scale_factor=1)
                ctx.add_init_script(FRAME_TEXT)

                def route(req):
                    if req.request.url.startswith(origin + '/'):
                        req.continue_()
                    else:
                        report['external'].append(req.request.url)
                        req.abort()
                ctx.route('**/*', route)
                page = ctx.new_page()
                page.on('pageerror', lambda err: report['errors'].append(str(err)))
                page.on('console', lambda msg: report['errors'].append(msg.text) if msg.type == 'error' else None)
                tap = page.touchscreen.tap if touch else page.mouse.click
                press = lambda regex: press_label(page, regex, touch)
                save = lambda: page.evaluate("k => JSON.parse(localStorage.getItem(k))", KEY)
                visible = lambda: page.evaluate('frameLabels.map(v => v.text)')
                def shot(name):
                    path = out / (name + '.png')
                    report['images'][name] = {'path': path.name, 'sha256': hashlib.sha256(page.screenshot(path=path)).hexdigest()}
                page.goto(origin + ('/?lang=zh' if touch else '/?lang=en'))
                label(page, '车顶上客|CLICK THE ROOF')
                page.evaluate(r"""capture => {
                  window.tallyTimes = {};
                  window.tallyFrames = [];
                  let previous = -100;
                  const track = now => {
                    const a = frameLabels.map(l => l.text);
                    if (a.includes('BOARDING LAYER') || a.includes('发车层数')) {
                      for (const t of a) if (/^(Layer [1-6]|第 [1-6] 层|COINS COLLECTED|带回金币|TOTAL SCORE|总分|GRADE|本站评级)$/.test(t)) {
                        if (!(t in tallyTimes)) tallyTimes[t] = now;
                      }
                      if (capture && now - previous >= 65 && tallyFrames.length < 34) {
                        tallyFrames.push([now, document.getElementById('game').toDataURL('image/png')]);
                        previous = now;
                      }
                    }
                    requestAnimationFrame(track);
                  };
                  requestAnimationFrame(track);
                }""", mode == 'default')
                if mode == 'book':
                    press('^Ⅱ$')
                    label(page, '^PAUSED$')
                    assert not any('COMBO BOOK' in v for v in visible())
                    # Only the navigation unlock is seeded in this disposable browser profile.
                    page.evaluate("k => {let s=JSON.parse(localStorage.getItem(k))||{};s.unlockedIdx=6;localStorage.setItem(k,JSON.stringify(s))}", KEY)
                    page.goto(origin + '/?level=7&lang=en')
                    press('^MAP$')
                    press('ENDLESS MODE')
                    press('^COMBO BOOK$')
                    label(page, '^ENDLESS COMBO BOOK$')
                    shot('endless-book')
                    press('^✕$')
                    label(page, '^BUDGET$')
                    report['checks'].append({'case': mode, 'navigation_unlock_fixture': True})
                    ctx.close()
                    return
                if mode in ('default', 'touch'):
                    press('^SS .*HIGH|^SS .*高分')
                    label(page, '^HOW TO SCORE$|^本站怎么得分$')
                    label(page, r'^LAYER 5\+$|^5 层及以上$')
                    assert all('+' + str(points) in visible() for points in (1, 5, 10, 15, 20))
                    shot('score-guide-zh' if touch else 'score-guide')
                    press('^✕$')
                    label(page, '^BUDGET$|^预算$')
                scale = min(width / 1280, height / 720)
                def place(x):
                    tap(width / 2 + (x - 640) * scale, height / 2 + 5 * scale)
                    page.wait_for_timeout(260)

                def board(layers):
                    label(page, '^CLICK THE ROOF$|^TAP THE ROOF$|车顶上客')
                    place(535)
                    label(page, '^STACK HERE$|^点这里叠人$')
                    for _ in range(layers - 1):
                        press('^STACK HERE$|^MAIL IN REACH|^↑ .*COINS$|^点这里叠人$|^够得到邮袋|^↑ 第')
                        page.wait_for_timeout(285)
                    for x in (475, 600, 666, 726)[:5-layers]:
                        place(x)

                def ride():
                    if touch:
                        press('▶ 发车')
                    else:
                        page.keyboard.press('Space')
                    label(page, '^5/5$')
                    cdp = ctx.new_cdp_session(page) if touch else None
                    held = False
                    def crouch(on):
                        nonlocal held
                        if held == on:
                            return
                        if touch:
                            pt = label(page, '^缩头$') if on else None
                            cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart' if on else 'touchEnd',
                                     'touchPoints': [{'x': pt['x'], 'y': pt['y']}] if on else []})
                        else:
                            (page.keyboard.down if on else page.keyboard.up)('s')
                        held = on
                    bridge_done = False
                    for _ in range(310):
                        words = ' '.join(visible())
                        if re.search('NEXT STATION|下一站', words):
                            break
                        if not bridge_done and re.search('DUCK NOW!|立刻缩头', words):
                            crouch(True)
                        if held and not bridge_done and re.search('RELEASE TO BANK|PERFECT DUCK|松开存|完美缩头|松手存|极限缩头', words):
                            crouch(False)
                            bridge_done = True
                        if re.search('BRAKE!|终点急刹|急刹.*缩头', words):
                            crouch(True)
                        page.wait_for_timeout(85)
                    crouch(False)
                    label(page, 'NEXT STATION|下一站')

                layers = 3 if mode == 'default' else 2 if mode == 'reload' else 1
                board(layers)
                ride()
                if mode == 'default':
                    label(page, '^Layer 2$')
                    shot('tally-rows')
                label(page, '^GRADE$|^本站评级$')
                page.wait_for_timeout(150)
                timing = page.evaluate('tallyTimes')
                if touch:
                    keys = [f'第 {i} 层' for i in range(1, layers + 1)] + ['带回金币', '总分', '本站评级']
                else:
                    keys = [f'Layer {i}' for i in range(1, layers + 1)] + ['COINS COLLECTED', 'TOTAL SCORE', 'GRADE']
                moments = [timing[k] for k in keys]
                assert all(b > a for a,b in zip(moments,moments[1:])), timing
                assert moments[-1] - moments[-2] >= 300, timing
                before = save()
                state = {'case': mode, 'viewport': [width, height], 'rank': before['rankByLevel']['s1'], 'score': before['bestByLevel']['s1']}
                state['tally_ms'] = {key: round(timing[key] - moments[0]) for key in keys}
                assert before['ownedSquadCards'].get('spring_sprinters') == {'lv': 1, 'copies': 0}
                assert len(before['ownedSquadCards']) == 5
                state['fixed_unlock'] = label(page, '^Unlocked · |^首通解锁 · ')['text']
                assert not any(re.search('pick a card|mystery card|抽卡|翻卡|选一张', t, re.I) for t in visible())
                if mode == 'default':
                    captured = page.evaluate('window.tallyFrames')
                    images = [Image.open(BytesIO(base64.b64decode(frame[1].split(',', 1)[1]))).convert('RGB') for frame in captured]
                    assert len(images) >= 10
                    durations = [max(15, round(b[0] - a[0])) for a, b in zip(captured, captured[1:])] + [1000]
                    images[0].save(out / 'arrival-animation.webp', save_all=True, append_images=images[1:], duration=durations, loop=0, quality=85, method=3)
                    report['animation_frames'] = len(images)
                if mode in ('default', 'touch'):
                    shot('receipt-' + ('zh' if touch else 'en'))
                if mode == 'restack':
                    assert state['rank'] == 'B'
                    press('^Re-stack$')
                    mark = label(page, '^STACK HERE$')
                    point = None
                    for x in (726, 475, 666, 535, 600):
                        sx = width / 2 + (x - 640) * scale
                        if abs(sx - mark['x']) < 22:
                            continue
                        for sy in (172, 168, 175, 178, 165, 181):
                            page.mouse.move(sx, sy)
                            page.wait_for_timeout(65)
                            if page.locator('#game').evaluate("c => c.style.cursor==='grab'"):
                                point = (sx, sy)
                                break
                        if point:
                            break
                    assert point, 'Could not pick a restored rider'
                    page.mouse.down()
                    page.mouse.move(mark['x'], mark['y'], steps=12)
                    page.mouse.up()
                    label(page, 'MAIL IN REACH')
                    page.mouse.move(4, 4)
                    page.wait_for_timeout(350)
                    ride()
                    result = save()
                    assert result['rankByLevel']['s1'] in ('A', 'S') and result['bestByLevel']['s1'] > state['score']
                    state['after'] = {'score': result['bestByLevel']['s1'], 'rank': result['rankByLevel']['s1'], 'riders': 5}
                    label(page, '^GRADE$')
                    assert not any(t.startswith('Unlocked · ') for t in visible())
                    prior = before['bestRewardByLevel']['s1']
                    paid = result['tickets'] - before['tickets']
                    press('^Trip details$')
                    label(page, '^Previous best ' + str(prior) + '$')
                    label(page, rf'^\+{paid}$')
                    assert paid == result['bestRewardByLevel']['s1'] - prior > 0
                    state['improved'] = {'previous_reward': prior, 'paid': paid, 'best_reward': result['bestRewardByLevel']['s1']}
                    shot('restacked')
                else:
                    if mode == 'reload':
                        page.reload()
                        label(page, 'PLAY|出发|BUDGET|预算')
                    else:
                        press('NEXT STATION|下一站')
                        label(page, '^BUDGET$|^预算$')
                    after = save()
                    assert after['ownedSquadCards'] == before['ownedSquadCards']
                    assert after['tickets'] == before['tickets']
                    state['wallet_change_on_exit'] = after['tickets'] - before['tickets']
                    if mode in ('default', 'touch'):
                        label(page, '^LONGER ROOF$|^加长车顶$')
                        if mode == 'touch':
                            label(page, rf'^{FIRST_STRETCH_COST} 金币 · 第1站 S$')
                            shot('locked-workshop-zh')
                            page.goto(origin + '/?level=1&lang=zh')
                            board(3)
                            ride()
                            label(page, '^本站评级$')
                            improved = save()
                            prior = before['bestRewardByLevel']['s1']
                            paid = improved['tickets'] - before['tickets']
                            assert paid == improved['bestRewardByLevel']['s1'] - prior and paid > 0
                            press('^行程明细$')
                            label(page, '^历史最高奖励 ' + str(prior) + '$')
                            label(page, rf'^\+{paid}$')
                            assert improved['rankByLevel']['s1'] == 'S'
                            state['improved'] = {'previous_reward': prior, 'score': improved['bestByLevel']['s1'], 'paid': paid, 'reward': improved['bestRewardByLevel']['s1']}
                            shot('replay-zh')
                            press('^‹ 返回$')
                            press('下一站')
                            label(page, '^预算$')
                        offer = rf'^{FIRST_STRETCH_COST} · Upgrade$|^{FIRST_STRETCH_COST} 金币 · 升级$'
                        shot('workshop-' + mode)
                        wallet = save()['tickets']
                        budget = lambda: int(page.evaluate("() => {const a=frameLabels.map(v=>v.text),i=a.findIndex(t=>/^(BUDGET|预算)$/.test(t));return a[i+1]}"))
                        start_budget = budget()
                        press(offer)
                        label(page, r'CAR STRETCHED|车厢已加长')
                        upgraded = save()
                        assert upgraded['tickets'] == wallet - FIRST_STRETCH_COST and upgraded['trainStretch'][0] == 1
                        label(page, '^BUDGET$|^预算$')
                        assert budget() == start_budget + 1
                        state['scene_upgrade'] = {'spent': FIRST_STRETCH_COST, 'budget_before': start_budget, 'budget_after': budget()}
                        if mode == 'touch':
                            shot('workshop-upgraded')
                        press('^GARAGE$|^车库$')
                        label(page, 'WOOD CART|木板手推车')
                        if mode == 'touch':
                            shot('garage')
                    if mode == 'reload':
                        page.goto(origin + '/?level=1&lang=en')
                        board(1)
                        ride()
                        label(page, '^GRADE$')
                        label(page, r'^GOLD \+0$')
                        after = save()
                        assert after['tickets'] == before['tickets']
                        state['lower_score_paid'] = 0
                        shot('lower-replay')
                    stable = save()
                    page.reload()
                    label(page, 'PLAY|出发|BUDGET|预算')
                    assert save()['charCards'] == stable['charCards'] and save()['tickets'] == stable['tickets']
                    assert save()['ownedSquadCards'] == stable['ownedSquadCards']
                report['checks'].append(state)
                ctx.close()
            for case in cases:
                play(case, case == 'touch')
            browser.close()
        assert not report['external'] and not report['errors'], report
    finally:
        server.terminate()
        server.wait(timeout=8)
        report['server_stopped'] = server.poll() is not None
        (out / 'checks.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--out', required=True, type=Path)
    parser.add_argument('--case', action='append', choices=['default', 'touch', 'reload', 'restack', 'book'])
    args = parser.parse_args()
    run(args.out, args.case or ['default', 'touch', 'reload', 'restack', 'book'])
