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

# The first canvas scale maps the viewport and the second applies the stage camera.
FRAME_CAMERA = """
(() => {
  const ctx = CanvasRenderingContext2D.prototype;
  const startFrame = ctx.setTransform;
  const scale = ctx.scale;
  let scalesInFrame = 0;
  window.cameraScales = [];
  ctx.setTransform = function(...args) {
    if (this.canvas.id === 'game') scalesInFrame = 0;
    return startFrame.apply(this, args);
  };
  ctx.scale = function(x, y) {
    if (this.canvas.id === 'game' && ++scalesInFrame === 2) cameraScales.push(x);
    return scale.call(this, x, y);
  };
})();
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


def enable_clock(page):
    page.clock.install(time='2026-11-29T01:00:00Z')
    page.clock.pause_at('2026-11-29T01:00:02Z')


def advance_until(page, pattern, duration=26000, step=100):
    for _ in range(duration // step):
        result = page.evaluate('p => frameLabels.findLast(a => new RegExp(p).test(a.text))', pattern)
        if result:
            return result
        page.clock.run_for(step)
    raise AssertionError(f'Missing {pattern!r} in {page.evaluate("frameLabels.map(a => a.text)")}')


def run(out):
    out.mkdir(parents=True, exist_ok=True)
    if any(out.iterdir()):
        raise ValueError(f'Output directory must be empty to preserve captures: {out}')
    errors, external, checks, pictures = [], [], [], {}
    platform_pickups = []
    slope_speeds = {}
    tower_camera = {}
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
                assert on_floor == ['4', None, False], on_floor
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
                    assert resources() == ['4', None, False]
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
                assert on_roof == ['4', None, False], on_roof
                shot(page, 'qa-platform-returned-' + str(width))
                refund_hint = None
                if not touch:
                    tap(*screen(710, 348))
                    page.wait_for_timeout(300)
                    page.mouse.move(*screen(710, 330))
                    page.mouse.down()
                    page.mouse.move(*screen(264, 555), steps=8)
                    page.mouse.up()
                    page.mouse.move(3, 3)
                    refund_hint = label(page, 'LEAVE 1 WAITING')['text']
                    assert resources() == ['3', None, False]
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
                enable_clock(page)
                page.goto(origin + '/?lang=en')
                roof = advance_until(page, '^CLICK THE ROOF$', 1000)
                assert not page.evaluate("frameLabels.some(a => /▶\\s*PLAY/.test(a.text))")
                label(page, '^Formation$')
                assert not page.evaluate("frameLabels.some(a => a.text === 'Hide marks')")
                if width == 640:
                    shot(page, 'qa-first-visit-640')
                page.mouse.click(roof['x'], roof['y'] + 43 * min(width / 1280, height / 720))
                page.clock.run_for(450)
                press_label(page, 'GO!')
                advance_until(page, '^1/1$', 600)
                label(page, '^BRAKE \\+ DUCK$')
                label(page, '^THROTTLE$')
                if width == 640:
                    advance_until(page, '^SAME CREW AGAIN$', 174000, 600)
                    press_label(page, '^SAME CREW AGAIN$')
                    advance_until(page, '^1/1$', 700)
                    advance_until(page, '^ADJUST CREW$', 174000, 600)
                    press_label(page, '^ADJUST CREW$')
                    advance_until(page, '^Hide marks$', 600)
                    assert page.evaluate("frameLabels.some(a => a.text === '4')")
                    shot(page, 'qa-second-failure-formation-640')
                    press_label(page, r'^S \d+\s+·\s+SS \d+.*COINS')
                    advance_until(page, '^HOW TO SCORE$', 600)
                    page.keyboard.press('Escape')
                    advance_until(page, '^CREW SPOTS LEFT$', 600)
                    checks.append('formation opens automatically after two actual failed trips and the score strip still works')
                checks.append(f'{width}x{height} direct boarding, GO and first-station controls')
                ctx.close()

            # Sample low coasting speed, a real uphill stall and immediate throttle recovery.
            ctx, page = make(640, 360)
            enable_clock(page)
            page.goto(origin + '/?level=3&lang=en')
            advance_until(page, '^CREW SPOTS LEFT$', 700)
            page.keyboard.press('1')
            page.mouse.click(300, 181)
            page.clock.run_for(420)
            press_label(page, 'GO!')
            advance_until(page, '^1/1$', 700)
            def speed_ratio():
                return float(label(page, r'^\d+\.\d{2}×$')['text'][:-1])

            page.clock.run_for(500)
            label(page, '^COAST$')
            slope_speeds['flat'] = speed_ratio()
            advance_until(page, '^STEEP CLIMB · HOLD D$', 70000, 500)
            page.clock.run_for(2100)
            slope_speeds['uphill'] = speed_ratio()
            shot(page, 'qa-coast-uphill-640')
            page.keyboard.down('d')
            page.clock.run_for(310)
            label(page, '^BOOSTING$')
            slope_speeds['throttle_310ms'] = speed_ratio()
            shot(page, 'qa-throttle-recovery-640')
            assert 0.18 <= slope_speeds['flat'] <= 0.30, slope_speeds
            assert slope_speeds['uphill'] < 0.19, slope_speeds
            assert slope_speeds['throttle_310ms'] > slope_speeds['uphill'] + 0.19, slope_speeds
            advance_until(page, '^GRADE$', 32000)
            page.keyboard.up('d')
            checks.append('low coast stalls below its flat pace uphill and throttle recovers within 310 ms')
            ctx.close()

            ctx, page = make(640, 360)
            page.add_init_script(FRAME_CAMERA)
            enable_clock(page)
            page.goto(origin + '/?level=3&lang=en')
            advance_until(page, '^CREW SPOTS LEFT$', 700)
            page.keyboard.press('1')
            page.mouse.click(300, 181)
            page.clock.run_for(400)
            stack_point = r'^(STACK HERE|MAIL IN REACH ↑|TOP ROW · 5 COINS|↑ \d+ HIGH · \d+ COINS)$'
            for layer in range(2, 5):
                point = advance_until(page, stack_point, 600, 50)
                x, y = point['x'], point['y'] - 2
                page.mouse.move(x, y)
                advance_until(page, f'^LAYER {layer}$', 350, 50)
                page.mouse.click(x, y)
                page.clock.run_for(400)

            page.clock.run_for(650)
            wide = page.evaluate('cameraScales.at(-1)')
            assert abs(wide - 0.9) < 0.002, wide

            def sample_camera(name, duration):
                page.evaluate('cameraScales.length = 0')
                page.clock.run_for(duration)
                scales = page.evaluate('cameraScales.splice(0)')
                assert len(scales) >= 5, scales
                assert max(abs(scale - wide) for scale in scales) < 0.002, (name, min(scales), max(scales))
                tower_camera[name] = [round(min(scales), 4), round(max(scales), 4)]

            point = advance_until(page, stack_point, 600, 50)
            page.mouse.move(point['x'], point['y'] + 19)
            page.clock.run_for(50)
            canvas = page.locator('#game')
            assert canvas.evaluate('(node) => node.style.cursor') == 'grab'
            page.mouse.down()
            sample_camera('grab', 625)
            assert canvas.evaluate('(node) => node.style.cursor') == 'grabbing'
            shot(page, 'qa-tower-camera-grab-640')
            page.mouse.up()
            sample_camera('release', 350)
            page.keyboard.press('Space')
            advance_until(page, '^4/4$', 700)
            sample_camera('cruise', 750)
            for turn in range(2):
                page.keyboard.down('a')
                sample_camera(f'brake_{turn + 1}', 670)
                label(page, '^BRAKING$')
                if turn == 0:
                    shot(page, 'qa-tower-camera-braking-640')
                page.keyboard.up('a')
                sample_camera(f'stand_{turn + 1}', 740)
                label(page, '^COAST$')
            label(page, '^4/4$')
            shot(page, 'qa-tower-camera-standing-640')
            checks.append('four-layer tower holds a single camera through a grab and repeated brake release')
            ctx.close()

            ctx, page = make(640, 360)
            enable_clock(page)
            page.goto(origin + '/?level=1&lang=en')
            advance_until(page, '^CLICK THE ROOF$', 1000)
            page.mouse.click(300, 181)
            page.clock.run_for(400)
            for layer in range(2, 6):
                point = advance_until(page, stack_point, 700, 50)
                x, y = point['x'], point['y'] - 2
                page.mouse.move(x, y)
                advance_until(page, f'^LAYER {layer}$', 400, 50)
                page.mouse.click(x, y)
                page.clock.run_for(420)
            page.keyboard.press('Space')
            advance_until(page, '^5/5$', 1000)
            page.keyboard.down('d')
            advance_until(page, '^SNAP!$', 15500, 33)
            shot(page, 'qa-tower-snap-640')
            page.keyboard.down('a')
            page.keyboard.up('d')
            advance_until(page, '^BRAKING$', 500, 33)
            page.keyboard.up('a')
            advance_until(page, '^COAST$', 450, 50)
            checks.append('a real tower break shows SNAP and accepts the opposite pedal during the impact')
            ctx.close()

            ctx, page = make(1280, 720)
            page.goto(origin + '/?lang=en')
            label(page, '^SPRINTER$')
            locked_crew_visible = r"frameLabels.some(a => /\b(?:SUMO|ACROBAT|KINGS?)\b/i.test(a.text))"
            assert not page.evaluate(locked_crew_visible)
            press_label(page, '^GARAGE$')
            label(page, '^Express Cap$')
            page.keyboard.press('4')
            page.evaluate("() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))")
            assert not page.evaluate(locked_crew_visible)
            assert page.evaluate("frameLabels.some(a => a.text === 'Express Cap')")
            shot(page, 'qa-starter-crew-collection')
            page.keyboard.press('Escape')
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
            label(page, 'Clear unlocks · New crew member')
            assert not page.evaluate(locked_crew_visible)
            assert not page.evaluate("frameLabels.some(a => a.text === 'GO!' || a.text === '▶ GO!')")
            shot(page, 'qa-route-map')
            page.keyboard.press('Escape')
            label(page, '^PAUSED$')
            press_label(page, 'RESUME')
            label(page, '^CLICK THE ROOF$')
            checks.append('returning menu, nested map, pause and resume')
            checks.append('locked roles stay hidden at boarding, in the garage and on the map even after a garage hotkey')

            # Board, launch on the first crest and brake for the bridge and terminal.
            ctx.close()
            ctx, page = make(640, 360)
            enable_clock(page)
            page.goto(origin + '/?lang=en')
            advance_until(page, '^CLICK THE ROOF$', 700)
            for x in (249, 276, 300, 326, 350):
                page.mouse.click(x, 181)
                page.clock.run_for(310)
            page.mouse.move(4, 4)
            page.keyboard.press('Space')
            advance_until(page, '^5/5$', 700)
            page.keyboard.down('d')
            advance_until(page, '^AIRBORNE$', 2200, 50)
            label(page, '^BOOSTING$')
            shot(page, 'shot-3-action')
            advance_until(page, '^×[234]$', 1100, 50)
            page.keyboard.down('ArrowLeft')
            advance_until(page, '^BRAKING$', 300, 50)
            page.evaluate("window.dispatchEvent(new Event('blur')); window.dispatchEvent(new Event('focus'))")
            page.keyboard.up('d')
            page.keyboard.up('ArrowLeft')
            advance_until(page, '^COAST$', 500, 50)
            def advance_boost(pattern, duration):
                if 'qa-crate-smash' not in pictures:
                    matched = advance_until(page, '(?:^CRATE SMASH!$|' + pattern + ')', duration, 50)
                    if matched['text'] != 'CRATE SMASH!':
                        return
                    shot(page, 'qa-crate-smash')
                advance_until(page, pattern, duration, 50)

            page.keyboard.down('ArrowRight')
            advance_boost('^LOW BRIDGE · HOLD A$', 9500)
            page.keyboard.up('ArrowRight')
            page.keyboard.down('a')
            advance_until(page, 'PERFECT DUCK', 9500)
            shot(page, 'qa-low-bridge-keyboard')
            page.keyboard.up('a')
            page.keyboard.down('d')
            advance_boost('^STATION AHEAD · HOLD A$', 13000)
            assert 'qa-crate-smash' in pictures
            page.keyboard.up('d')
            page.keyboard.down('a')
            advance_until(page, 'NEXT STATION', 9600)
            page.keyboard.up('a')
            label(page, '^GRADE$')
            label(page, '^LOOKS GOLD ')
            label(page, '^ROUTE LOOT$')
            label(page, '^ON-TIME BONUS$')
            assert not page.evaluate("frameLabels.some(a => /pick a card|mystery card/i.test(a.text))")
            shot(page, 'qa-arrival-ticket')
            press_label(page, 'NEXT STATION')
            advance_until(page, '^CREW SPOTS LEFT$', 1200)
            assert page.evaluate("JSON.parse(localStorage.getItem('overload_express_poki_v2')).unlockedIdx") == 1
            checks.append('keyboard launch, toy chain, opposite keys, blur release, braking and direct next station')
            checks.append('a driving impact breaks a crate and the arrival ticket shows loot and schedule')
            ctx.close()

            ctx, page = make(1280, 720)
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
            label(page, '^LIFT GATE$')
            board_first(page)
            press_label(page, 'GO!')
            label(page, '^THROTTLE$')
            page.mouse.move(880, 210)
            page.mouse.down()
            label(page, '^BOOSTING$')
            page.mouse.move(360, 210)
            label(page, '^BRAKING$')
            page.mouse.up()
            label(page, '^COAST$')
            page.keyboard.press('r')
            page.wait_for_timeout(160)
            label(page, '^1/1$')
            press_label(page, '^Ⅱ$')
            label(page, '^PAUSED$')
            press_label(page, 'RESUME')
            label(page, '^CREW$')
            checks.append('split pointer controls, crossing the screen midpoint, immediate R restart and mid-run pause')

            page.goto(origin + '/?level=10&lang=en')
            label(page, '^CREW SPOTS LEFT$')
            page.keyboard.press('1')
            for x in (549, 651):
                page.mouse.click(x, 362)
                page.wait_for_timeout(330)
            page.keyboard.press('4')
            page.mouse.click(549, 283)
            page.wait_for_timeout(330)
            page.mouse.click(651, 283)
            label(page, '^RIVAL KINGS!$')
            shot(page, 'qa-rival-kings')
            page.keyboard.press('1')
            page.mouse.move(548, 225)
            label(page, '^CROWN!$')
            shot(page, 'qa-crown-block')
            page.mouse.click(548, 225)
            page.wait_for_timeout(330)
            assert page.evaluate("frameLabels[frameLabels.findIndex(a => a.text === 'CREW SPOTS LEFT') + 1].text") == '3'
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
            assert page.evaluate("frameLabels[frameLabels.findIndex(a => a.text === 'CREW SPOTS LEFT') + 1].text") == '4'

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
            for role in ('SPRINTER', 'SUMO', 'ACROBAT', 'KING'):
                label(page, '^' + role + '$')
            page.keyboard.press('4')
            label(page, '^Night Cape$')
            page.keyboard.press('1')
            label(page, '^Express Cap$')
            shot(page, 'qa-campaign-collection')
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
                    enable_clock(page)
                    page.goto(origin + '/?level=2&lang=en')
                    roof = advance_until(page, '^TAP THE ROOF$', 1000)
                    scale = min(width / 1280, height / 720)
                    for dx in (0, -82):
                        page.touchscreen.tap(roof['x'] + dx * scale, roof['y'] + 46 * scale)
                        page.clock.run_for(330)
                    press_label(page, 'GO!', True)
                    advance_until(page, '^2/2$', 500)
                    finger = ctx.new_cdp_session(page)

                    def pedal(kind, x=None, y=160):
                        points = [{'x': x, 'y': y}] if x is not None else []
                        finger.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': points})

                    try:
                        pedal('touchStart', 700)
                        advance_until(page, '^AIRBORNE$', 2400, 50)
                        label(page, '^BOOSTING$')
                        shot(page, 'qa-boost-touch')
                        pedal('touchMove', 170)
                        advance_until(page, '^BRAKING$', 400, 50)
                        pedal('touchCancel')
                        advance_until(page, '^COAST$', 400, 50)
                        advance_until(page, '^LOW BRIDGE · HOLD LEFT$', 15000)
                        pedal('touchStart', 170)
                        advance_until(page, '^LOW BRIDGE · KEEP HOLDING$', 500)
                        shot(page, 'qa-low-bridge-touch')
                        advance_until(page, 'PERFECT DUCK', 10500)
                    finally:
                        pedal('touchEnd')
                        finger.detach()
                    advance_until(page, '^COAST$', 400)
                    checks.append('touch launch on the right, slide left, cancel to cruise and crouch under a bridge')
                checks.append(f'{width}x{height} touch boarding, GO, pause and resume')
                ctx.close()

            ctx, page = make(844, 390, touch=True)
            page.goto(origin + '/?lang=zh')
            label(page, '^剩余人口$')
            press_label(page, '^阵型提示$', True)
            label(page, '^收起站位$')
            label(page, '^跑酷仔 · 第 1/3 层$')
            shot(page, 'qa-touch-formation')
            press_label(page, '^收起站位$', True)
            label(page, '^阵型提示$')
            checks.append('landscape Chinese touch can reveal and hide the station formation')
            ctx.close()

            # Reduced motion keeps the same sequence with stationary rows and stamp.
            ctx, page = make(640, 360)
            page.emulate_media(reduced_motion='reduce')
            enable_clock(page)
            page.goto(origin + '/?lang=en')
            page.clock.run_for(350)
            for x in (251, 277, 306, 337, 361):
                page.mouse.click(x, 183)
                page.clock.run_for(270)
            page.keyboard.press('Space')
            page.keyboard.down('d')
            advance_until(page, '^LOW BRIDGE · HOLD A$', 18000, 50)
            page.keyboard.up('d')
            page.keyboard.down('a')
            advance_until(page, 'PERFECT DUCK', 9500, 50)
            page.keyboard.up('a')
            page.keyboard.down('d')
            advance_until(page, '^ARRIVED LAYERS$', 31000)
            page.keyboard.up('d')
            saw_total_before_grade = False
            for _ in range(44):
                page.clock.run_for(16)
                words = page.evaluate('frameLabels.map(a => a.text)')
                assert not any(text.startswith('LOOKS GOLD +') for text in words)
                if 'GRADE' in words:
                    assert saw_total_before_grade and 'Garage' not in words, words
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
    report = dict(checks=checks, platform_pickups=platform_pickups, slope_speeds=slope_speeds, tower_camera=tower_camera,
                  screenshots=pictures, page_errors=errors, external_requests=external,
                  server={'origin': origin, 'pid': child.pid, 'exited': child.poll() is not None},
                  pitch_bytes=sum((ROOT / 'dist-pitch' / n).stat().st_size for n in ('index.html', 'game.bundle.js')))
    (out / 'results.json').write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding='utf-8')
    print(f'{len(checks)} browser checks passed; {len(pictures)} screenshots; server {child.pid} exited. {out}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--out', type=Path, default=ROOT / 'qa' / 'tmp' / datetime.now().strftime('poki-ui-%Y%m%d-%H%M%S-%f'))
    run(parser.parse_args().out)
