"""Exercise the compiled Poki build using real canvas input on a loopback origin."""
import argparse
import hashlib
import json
import os
import re
import subprocess
from datetime import datetime
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent

# Read labels and their screen positions from the current frame of the real canvas.
# Tests drive the same buttons and world coordinates as a player.
FRAME_TEXT = """
window.frameLabels = [];
const proto = CanvasRenderingContext2D.prototype;
const transform = proto.setTransform;
proto.setTransform = function(...args) {
  if (this.canvas.id === 'game') {
    window.frameLabels = [];
    window.renderedRotation = document.body.classList.contains('force-landscape');
  }
  return transform.apply(this, args);
};
const fill = proto.fillText;
proto.fillText = function(text, x, y, ...rest) {
  if (this.canvas.id === 'game' && this.globalAlpha > 0.88) {
    const p = new DOMPoint(x, y).matrixTransform(this.getTransform());
    const r = this.canvas.getBoundingClientRect();
    const rotated = document.body.classList.contains('force-landscape');
    const sx = rotated ? r.right - p.y * r.width / this.canvas.height : r.left + p.x * r.width / this.canvas.width;
    const sy = rotated ? r.top + p.x * r.height / this.canvas.width : r.top + p.y * r.height / this.canvas.height;
    window.frameLabels.push({text: String(text), x: sx, y: sy});
  }
  return fill.call(this, text, x, y, ...rest);
};
"""


def label(page, pattern, timeout=6000):
    try:
        return page.wait_for_function(
            "p => window.frameLabels.findLast(a => new RegExp(p).test(a.text))",
            arg=pattern, timeout=timeout,
        ).json_value()
    except Exception as exc:
        seen = page.evaluate("frameLabels.map(a => a.text).slice(-65)")
        raise AssertionError(f'Missing {pattern!r} in {seen}') from exc


def press_label(page, pattern, touch=False):
    at = label(page, pattern)
    assert 0 <= at['x'] < page.viewport_size['width'] and 0 <= at['y'] < page.viewport_size['height'], at
    (page.touchscreen.tap if touch else page.mouse.click)(at['x'], at['y'])


def board_first(page, touch=False):
    at = label(page, '^(TAP|CLICK) THE ROOF$')
    s = min(page.viewport_size['width'] / 1280, page.viewport_size['height'] / 720)
    point = (at['x'], at['y'] + max(12, 45 * s))
    (page.touchscreen.tap if touch else page.mouse.click)(*point)
    page.wait_for_function("() => !frameLabels.some(a => /^(TAP|CLICK) THE ROOF$/.test(a.text)) && frameLabels.some(a => a.text === 'CREW SPOTS LEFT')")
    return point


def run(out):
    out.mkdir(parents=True, exist_ok=True)
    if any(out.iterdir()):
        raise ValueError(f'Output directory must be empty to preserve captures: {out}')
    errors, external, checks, pictures = [], [], [], {}
    platform_pickups = []
    child = subprocess.Popen(['node', 'serve.mjs', '--pitch'], cwd=ROOT,
                             env={**os.environ, 'PORT': '0'}, stdout=subprocess.PIPE,
                             stderr=subprocess.STDOUT, text=True, encoding='utf-8')
    try:
        line = child.stdout.readline()
        origin = re.search(r'http://127\.0\.0\.1:\d+', line).group()
        with sync_playwright() as pw:
            browser = pw.chromium.launch()

            def make(width, height, touch=False):
                ctx = browser.new_context(viewport={'width': width, 'height': height}, has_touch=touch,
                                          is_mobile=touch, device_scale_factor=1)
                ctx.add_init_script(FRAME_TEXT)

                def local_only(route):
                    if route.request.url.startswith(origin + '/'):
                        route.continue_()
                    else:
                        external.append(route.request.url)
                        route.abort()
                ctx.route('**/*', local_only)
                page = ctx.new_page()
                page.on('pageerror', lambda err: errors.append(str(err)))
                page.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)
                return ctx, page

            def shot(page, name):
                data = page.screenshot(path=out / (name + '.png'))
                pictures[name] = {'viewport': page.viewport_size, 'sha256': hashlib.sha256(data).hexdigest()}

            # Use the same tail placement in both clients to produce a real physics fall.
            for width, height, touch in [(640, 360, False), (844, 390, True)]:
                ctx, page = make(width, height, touch)
                page.goto(origin + ('/?lang=zh' if touch else '/?lang=en'))
                label(page, '轻点车顶上客' if touch else '^CLICK THE ROOF$')
                scale = min(width / 1280, height / 720)

                def screen(x, y):
                    return (width / 2 + (x - 640) * scale, height / 2 + (y - 360) * scale)

                def resources():
                    return page.evaluate(r"""() => {
                      const a = frameLabels.map(v => v.text);
                      const after = re => a[a.findIndex(v => re.test(v)) + 1];
                      return [after(/^(CREW SPOTS LEFT|剩余人口)$/), a.find(v => /^[★☆]{3}$/.test(v)), a.some(v => /^(LINEUP|阵型分|SCORE|得分)$/.test(v))];
                    }""")

                tap = page.touchscreen.tap if touch else page.mouse.click
                tap(*screen(388, 348))
                if not touch:
                    page.mouse.move(3, 3)
                hint = label(page, 'DRAG TO ROOF|拖回车顶')
                body = (hint['x'], hint['y'] + 30 * scale)
                roof = screen(600, 356)
                tap(*screen(264, 555))
                tap(*body)
                label(page, 'DRAG TO ROOF|拖回车顶')
                on_floor = resources()
                assert on_floor == ['9', None, False], on_floor
                if not touch:
                    page.wait_for_function("document.getElementById('game').style.cursor === 'grab'")
                shot(page, 'qa-platform-floor-' + str(width))
                if touch:
                    finger = ctx.new_cdp_session(page)

                    def touch_event(kind, at=None):
                        pts = [{'x': at[0], 'y': at[1]}] if at else []
                        finger.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': pts})

                    touch_event('touchStart', body)
                    touch_event('touchMove', roof)
                    touch_event('touchCancel')
                    again = label(page, '拖回车顶')
                    assert abs(again['x'] - hint['x']) < 1 and abs(again['y'] - hint['y']) < 1
                    assert resources() == ['9', None, False]
                    touch_event('touchStart', body)
                    touch_event('touchMove', roof)
                    touch_event('touchEnd')
                    finger.detach()
                else:
                    page.mouse.move(*body)
                    page.mouse.down()
                    page.mouse.move(*roof, steps=8)
                    page.mouse.up()
                    page.mouse.move(3, 3)
                label(page, 'STACK HERE|点这里叠人')
                on_roof = resources()
                assert on_roof == ['9', None, False], on_roof
                shot(page, 'qa-platform-returned-' + str(width))
                refund_hint = None
                if not touch:
                    tap(*screen(388, 348))
                    refund_hint = label(page, 'REFUND 1 WAITING')['text']
                    assert resources() == ['8', None, False]
                press_label(page, '▶ 发车|GO!', touch)
                crew = label(page, '^1/1$')['text']
                platform_pickups.append(dict(input='touch' if touch else 'mouse', viewport=[width, height],
                                             on_floor=on_floor, on_roof=on_roof, departed=crew,
                                             cancelled_drag_restored=True if touch else None, refund_hint=refund_hint))
                checks.append(f'{width}x{height} platform pickup, no duplicate boarding charge, single rider aboard')
                ctx.close()

            # All three Poki embeds must allow a first meaningful action without a menu.
            for width, height in [(640, 360), (836, 470), (1031, 580)]:
                ctx, page = make(width, height)
                page.goto(origin + '/?lang=en')
                label(page, '^CLICK THE ROOF$')
                assert not page.evaluate("frameLabels.some(a => /▶\\s*PLAY/.test(a.text))")
                if width == 640:
                    shot(page, 'qa-first-visit-640')
                board_first(page)
                press_label(page, 'GO!')
                label(page, '^1/1$')
                label(page, '^DUCK$')
                assert not page.evaluate("frameLabels.some(a => a.text === 'JUMP')")
                if width == 640:
                    label(page, '^ADJUST CREW$', timeout=30000)
                    label(page, r'Stack a rider on another rider.s shoulders')
                    shot(page, 'qa-retry-640')
                    press_label(page, '^ADJUST CREW$')
                    label(page, '^CREW SPOTS LEFT$')
                    label(page, '^See where each rider fits$')
                    assert page.evaluate("frameLabels.some(a => a.text === '9') && !frameLabels.some(a => a.text === 'Hide marks')")
                    press_label(page, r'^S \d+\s+·\s+SS \d+.*COINS')
                    label(page, '^HOW TO SCORE$')
                    page.keyboard.press('Escape')
                    label(page, '^CREW SPOTS LEFT$')
                    checks.append('failed arrival, one-tap formation retry, and score strip opens and closes')
                checks.append(f'{width}x{height} direct boarding, GO and first-station controls')
                ctx.close()

            ctx, page = make(1280, 720)
            page.goto(origin + '/?lang=en')
            board_first(page)
            page.goto(origin)
            label(page, '▶\\s*PLAY')
            shot(page, 'shot-1-title')
            press_label(page, '▶\\s*PLAY')
            label(page, '^CLICK THE ROOF$')
            # Opening a menu before boarding must never place a passenger behind it.
            press_label(page, '^Ⅱ$')
            label(page, '^PAUSED$')
            page.mouse.click(240, 400)
            label(page, '^PAUSED$')
            press_label(page, 'ROUTE MAP')
            label(page, 'DAILY EXPRESS')
            assert not page.evaluate("frameLabels.some(a => a.text === 'GO!' || a.text === '▶ GO!')")
            shot(page, 'qa-route-map')
            page.keyboard.press('Escape')
            label(page, '^PAUSED$')
            press_label(page, 'RESUME')
            label(page, '^CLICK THE ROOF$')
            checks.append('returning menu, nested map, pause and resume')

            # Spread the first station's Sprinters over the roof and hold duck during braking.
            for key, x, y in [('2', 711, 350), ('2', 510, 350), ('4', 611, 350),
                              ('1', 555, 339), ('1', 661, 339), ('1', 585, 304),
                              ('3', 491, 395), ('1', 645, 300)]:
                page.keyboard.press(key)
                page.mouse.click(x, y)
                page.wait_for_timeout(175)
            page.mouse.move(4, 4)
            label(page, '^▶ GO!$')
            page.keyboard.press('Space')
            label(page, '^CREW$')
            label(page, 'HOLD.*BRAKE!', timeout=25000)
            page.keyboard.down('s')
            label(page, 'NEXT STATION', timeout=22000)
            page.keyboard.up('s')
            label(page, '^GRADE$')
            label(page, '^LOOKS GOLD ')
            assert not page.evaluate("frameLabels.some(a => /pick a card|mystery card/i.test(a.text))")
            shot(page, 'qa-arrival-ticket')
            press_label(page, 'NEXT STATION')
            label(page, '^CREW SPOTS LEFT$')
            assert page.evaluate("JSON.parse(localStorage.getItem('overload_express_poki_v2')).unlockedIdx") == 1
            checks.append('boarding, keyboard departure, terminal brake, single-role introduction and direct next station')

            page.goto(origin + '/?level=4&lang=en')
            label(page, '^CREW SPOTS LEFT$')
            for key, x, y in [('2', 540, 352), ('2', 695, 352), ('1', 600, 325), ('3', 483, 405)]:
                page.keyboard.press(key)
                page.mouse.click(x, y)
                page.wait_for_timeout(170)
            page.mouse.move(5, 5)
            page.wait_for_timeout(1200)
            shot(page, 'shot-2-stacking')

            page.goto(origin + '/?level=2&lang=en')
            board_first(page)
            press_label(page, 'GO!')
            label(page, '^JUMP$')
            page.mouse.click(620, 205)
            label(page, '^JUMP!$')
            page.mouse.move(860, 215)
            page.mouse.down()
            label(page, '^DUCKING$')
            page.mouse.up()
            page.keyboard.press('r')
            label(page, '^1/1$')
            label(page, 'JUMP NOW!', timeout=25000)
            shot(page, 'shot-3-action')
            page.keyboard.press('w')
            press_label(page, '^Ⅱ$')
            label(page, '^PAUSED$')
            press_label(page, 'RESUME')
            label(page, '^CREW$')
            checks.append('split pointer controls, immediate R restart, skywalk warning and mid-run pause')

            page.goto(origin + '/?level=10&lang=en')
            label(page, '^CREW SPOTS LEFT$')
            page.keyboard.press('4')
            page.mouse.click(549, 364)
            page.wait_for_timeout(330)
            page.mouse.click(651, 364)
            label(page, '^RIVAL KINGS!$')
            shot(page, 'qa-rival-kings')
            page.keyboard.press('1')
            page.mouse.move(548, 307)
            label(page, '^CROWN!$')
            shot(page, 'qa-crown-block')
            page.mouse.click(548, 307)
            page.wait_for_timeout(330)
            assert page.evaluate("frameLabels[frameLabels.findIndex(a => a.text === 'CREW SPOTS LEFT') + 1].text") == '14'
            checks.append('fourth hotkey, royal conflict line, crown warning and sideways placement')

            page.goto(origin + '/?level=6&lang=en')
            label(page, '^CREW SPOTS LEFT$')
            page.keyboard.press('1')
            for x in (548, 652):
                page.mouse.click(x, 364)
                page.wait_for_timeout(330)
            page.keyboard.press('3')
            page.mouse.move(600, 336)
            label(page, '^TIE BOTH SIDES$')
            shot(page, 'qa-gecko-tie-preview')
            page.mouse.click(600, 336)
            page.wait_for_timeout(330)
            page.mouse.move(476, 426)
            label(page, '^ROOF ONLY!$')
            shot(page, 'qa-acrobat-roof-only')
            page.mouse.click(476, 426)
            page.wait_for_timeout(330)
            assert page.evaluate("frameLabels[frameLabels.findIndex(a => a.text === 'CREW SPOTS LEFT') + 1].text") == '12'

            page.goto(origin + '/?level=7&lang=en')
            label(page, '^CREW SPOTS LEFT$')
            page.keyboard.press('3')
            page.mouse.move(600, 332)
            label(page, '^SPAN GAP')
            shot(page, 'qa-gecko-span-preview')
            page.mouse.click(600, 332)
            page.keyboard.press('1')
            page.wait_for_timeout(370)
            page.mouse.move(601, 284)
            label(page, '^LAYER 2$')
            checks.append('Acrobat ties two riders, refuses the car side and supports a tower above the gap')

            page.goto(origin + '/?level=13&lang=en')
            label(page, '^CREW SPOTS LEFT$')
            for role in ('SPRINTER', 'SUMO', 'ACROBAT', 'KING'):
                label(page, '^' + role + '$')
            assert not page.evaluate("frameLabels.some(a => /choose slot|STAR UP/i.test(a.text))")
            press_label(page, '^GARAGE$')
            label(page, '^CAMPAIGN COLLECTION$')
            shot(page, 'qa-campaign-collection')
            press_label(page, '^Train paint$')
            press_label(page, '^Steam Livery$')
            label(page, 'Clear station 6')
            assert not page.evaluate("frameLabels.some(a => a.text === 'Equip')")
            shot(page, 'qa-train-liveries')
            page.keyboard.press('Escape')
            press_label(page, '^EN$')
            label(page, '^剩余人口$')
            assert page.locator('html').get_attribute('lang') == 'zh-CN'
            shot(page, 'qa-zh-preview')
            checks.append('all four roles, paint collection and Chinese switch')
            ctx.close()

            ctx, page = make(844, 390, True)
            page.goto(origin + '/?level=13&lang=en')
            for role in ('SPRINTER', 'SUMO', 'ACROBAT', 'KING'):
                label(page, '^' + role + '$')
            shot(page, 'qa-four-roles-landscape')
            ctx.close()

            ctx, page = make(1280, 720)
            ranks = {f's{i}': 'SS' for i in range(1, 13)}
            initial = {'scoreVersion': 10, 'unlockedIdx': 12, 'tickets': 900, 'endlessGold': 520,
                       'bestEndlessWave': 6, 'rankByLevel': ranks}
            page.add_init_script(f"localStorage.setItem('overload_express_poki_v2', {json.dumps(json.dumps(initial))});")
            page.goto(origin + '/?level=13&lang=en')
            press_label(page, '^GARAGE$')
            label(page, '^CAMPAIGN COLLECTION$')
            press_label(page, r'^Buy · 160 G$')
            page.wait_for_function("JSON.parse(localStorage.getItem('overload_express_poki_v2')).tickets === 740")
            press_label(page, '^Endless paint$')
            label(page, '^ENDLESS COLLECTION$')
            press_label(page, '^Aurora Limited$')
            press_label(page, r'^Buy · 510 G$')
            page.wait_for_function("JSON.parse(localStorage.getItem('overload_express_poki_v2')).endlessGold === 10")
            saved = page.evaluate("JSON.parse(localStorage.getItem('overload_express_poki_v2'))")
            assert saved['tickets'] == 740 and saved['equippedEndlessSkin'] == 'aurora'
            assert saved['equippedSkin'] == 'classic' and saved['equippedRiderSkins']['thin'] == 'express_cap'
            shot(page, 'qa-separated-wallets')
            checks.append('distinct wallet debits and equipped looks')
            ctx.close()

            for width, height in [(390, 844), (844, 390)]:
                ctx, page = make(width, height, True)
                page.goto(origin + '/?lang=en')
                label(page, '^TAP THE ROOF$')
                rotate = page.locator('#rotate-hint')
                assert rotate.is_visible() == (height > width)
                shot(page, 'qa-mobile-portrait' if height > width else 'qa-mobile-landscape')
                board_first(page, True)
                if height > width:
                    rotate.tap()
                    page.wait_for_function("document.body.classList.contains('force-landscape') && window.renderedRotation")
                press_label(page, 'GO!', True)
                label(page, '^1/1$')
                assert not page.evaluate("frameLabels.some(a => /HOLD S|SPACE/.test(a.text))")
                press_label(page, '^Ⅱ$', True)
                label(page, '^PAUSED$')
                press_label(page, 'RESUME', True)
                label(page, '^CREW$')
                if height > width:
                    rotate.tap()
                    page.wait_for_function("!document.body.classList.contains('force-landscape') && !window.renderedRotation")
                if width > height:
                    page.goto(origin + '/?level=2')
                    x, y = board_first(page, True)
                    page.touchscreen.tap(x - 48, y)
                    press_label(page, 'GO!', True)
                    label(page, '^2/2$')
                    label(page, 'DUCK NOW!', timeout=20000)
                    finger = ctx.new_cdp_session(page)
                    finger.send('Input.dispatchTouchEvent', {
                        'type': 'touchStart', 'touchPoints': [{'x': 580, 'y': 160}],
                    })
                    try:
                        label(page, '^DUCKING$')
                        shot(page, 'qa-low-bridge-touch')
                        label(page, 'PERFECT DUCK', timeout=3500)
                    finally:
                        finger.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
                        finger.detach()
                    label(page, '^DUCK$')
                    checks.append('low bridge touch hold, perfect duck and release')
                checks.append(f'{width}x{height} touch boarding, GO, pause and resume')
                ctx.close()

            ctx, page = make(844, 390, touch=True)
            page.goto(origin + '/?lang=zh')
            label(page, '^剩余人口$')
            press_label(page, '^查看阵型$', True)
            label(page, '^收起站位$')
            label(page, '^跑酷仔 · 第 1/5 层$')
            shot(page, 'qa-touch-formation')
            press_label(page, '^收起站位$', True)
            label(page, '^查看阵型$')
            checks.append('landscape Chinese touch can reveal and hide the station formation')
            ctx.close()

            # Reduced motion keeps the same sequence with stationary rows and stamp.
            ctx, page = make(640, 360)
            page.emulate_media(reduced_motion='reduce')
            page.clock.install(time='2026-11-29T01:00:00Z')
            page.clock.pause_at('2026-11-29T01:00:02Z')
            page.goto(origin + '/?lang=en')
            page.clock.run_for(350)
            for x in (251, 277, 306, 337, 361):
                page.mouse.click(x, 183)
                page.clock.run_for(270)
            page.keyboard.press('Space')
            saw_total_before_grade = False
            for _ in range(160):
                page.clock.run_for(110)
                words = page.evaluate('frameLabels.map(a => a.text)')
                assert not any(text.startswith('LOOKS GOLD +') for text in words)
                if 'GRADE' in words:
                    assert saw_total_before_grade and 'Garage' not in words
                    break
                saw_total_before_grade |= 'TOTAL SCORE' in words
            else:
                raise AssertionError(words)
            shot(page, 'qa-reduced-motion-grade')
            page.clock.run_for(1600)
            words = page.evaluate('frameLabels.map(a => a.text)')
            assert 'Garage' in words and any(text.startswith('LOOKS GOLD +') for text in words)
            checks.append('reduced motion keeps score, grade and gold in sequence')
            ctx.close()

            # Use the production HTML and its bundle with a local SDK test double.
            # No SDK request leaves the browser; event order is observable on first input and focus.
            ctx, page = make(640, 360)
            formal = (ROOT / 'dist/index.html').read_text(encoding='utf-8')
            bundled = (ROOT / 'dist/game.bundle.js').read_bytes()
            assert bundled == (ROOT / 'dist-pitch/game.bundle.js').read_bytes()
            fake = """<script>window.calls=[];window.PokiSDK={init:()=>Promise.resolve(),
            gameLoadingFinished:()=>calls.push('ready'),gameplayStart:()=>calls.push('start'),
            gameplayStop:()=>calls.push('stop')};</script>"""
            shell, replaced = re.subn(r'<script src="https://game-cdn\.poki\.com/[^"]+"[^>]*></script>', fake, formal)
            assert replaced == 1
            page.route(origin + '/sdk-check?lang=en', lambda route: route.fulfill(body=shell, content_type='text/html'))
            page.goto(origin + '/sdk-check?lang=en')
            label(page, '^CLICK THE ROOF$')
            page.evaluate("window.dispatchEvent(new Event('blur')); window.dispatchEvent(new Event('focus'))")
            assert page.evaluate('calls') == ['ready']
            board_first(page)
            press_label(page, '^Ⅱ$')
            label(page, '^PAUSED$')
            press_label(page, 'RESUME')
            label(page, '^CREW SPOTS LEFT$')
            assert page.evaluate('calls') == ['ready', 'start', 'stop', 'start']
            checks.append('local SDK event sequence across first input and pause')
            ctx.close()
            browser.close()
    finally:
        child.terminate()
        try:
            child.wait(timeout=4)
        except subprocess.TimeoutExpired:
            child.kill()
            child.wait(timeout=4)
    assert not errors and not external, (errors, external)
    report = dict(checks=checks, platform_pickups=platform_pickups, screenshots=pictures, page_errors=errors, external_requests=external,
                  server={'origin': origin, 'pid': child.pid, 'exited': child.poll() is not None},
                  pitch_bytes=sum((ROOT / 'dist-pitch' / n).stat().st_size for n in ('index.html', 'game.bundle.js')))
    (out / 'results.json').write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding='utf-8')
    print(f'{len(checks)} browser checks passed; {len(pictures)} screenshots; server {child.pid} exited. {out}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--out', type=Path, default=ROOT / 'qa' / 'tmp' / datetime.now().strftime('poki-ui-%Y%m%d-%H%M%S-%f'))
    run(parser.parse_args().out)
