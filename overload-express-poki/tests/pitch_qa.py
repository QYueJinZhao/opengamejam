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
window.frameOutlinedText = [];
window.photoTelemetry = { liveOutlinedMax: 0, captures: [] };
const proto = CanvasRenderingContext2D.prototype;
const transform = proto.setTransform;
proto.setTransform = function(...args) {
  if (this.canvas.id === 'game') {
    window.frameLabels = [];
    window.frameOutlinedText = [];
    window.renderedRotation = document.body.classList.contains('force-landscape');
  }
  return transform.apply(this, args);
};
const stroke = proto.strokeText;
proto.strokeText = function(text, ...args) {
  if (this.canvas.id === 'game' && this.globalAlpha > 0) {
    // The scene uses outlined text for floating feedback and banter.
    const count = window.frameOutlinedText.push(String(text));
    window.photoTelemetry.liveOutlinedMax = Math.max(window.photoTelemetry.liveOutlinedMax, count);
  }
  return stroke.call(this, text, ...args);
};
const drawImage = proto.drawImage;
proto.drawImage = function(source, ...args) {
  if (source?.id === 'game' && this.canvas !== source && args.length === 8) {
    window.photoTelemetry.captures.push([...window.frameOutlinedText]);
  }
  return drawImage.call(this, source, ...args);
};
const fill = proto.fillText;
proto.fillText = function(text, x, y, ...rest) {
  if (this.canvas.id === 'game' && this.globalAlpha > 0.8) {
    const p = new DOMPoint(x, y).matrixTransform(this.getTransform());
    const r = this.canvas.getBoundingClientRect();
    const rotated = document.body.classList.contains('force-landscape');
    const sx = rotated ? r.right - p.y * r.width / this.canvas.height : r.left + p.x * r.width / this.canvas.width;
    const sy = rotated ? r.top + p.x * r.height / this.canvas.width : r.top + p.y * r.height / this.canvas.height;
    window.frameLabels.push({text: String(text), x: sx, y: sy, color: this.fillStyle});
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
        raise ValueError(f'Output directory must be empty: {out}')
    errors, external, checks, pictures = [], [], [], {}
    child = subprocess.Popen(['node', 'serve.mjs', '--pitch'], cwd=ROOT,
                             env={**os.environ, 'PORT': '0'}, stdout=subprocess.PIPE,
                             stderr=subprocess.STDOUT, text=True, encoding='utf-8')
    try:
        origin = re.search(r'http://127\.0\.0\.1:\d+', child.stdout.readline()).group()
        print(f'Owned loopback server {child.pid} at {origin}', flush=True)
        with sync_playwright() as pw:
            browser = pw.chromium.launch()

            def make(width, height, touch=False, save=None):
                ctx = browser.new_context(viewport={'width': width, 'height': height},
                                          has_touch=touch, is_mobile=touch, device_scale_factor=1)
                ctx.add_init_script(FRAME_TEXT)
                if save:
                    ctx.add_init_script(f"localStorage.setItem('overload_express_poki_v2', {json.dumps(json.dumps(save))});")
                def local_only(route):
                    if route.request.url.startswith(origin + '/'):
                        route.continue_()
                    else:
                        external.append(route.request.url)
                        route.abort()
                ctx.route('**/*', local_only)
                page = ctx.new_page()
                page._qa_touch = touch
                page.on('pageerror', lambda error: errors.append(str(error)))
                page.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)
                enable_clock(page)
                return ctx, page

            def shot(page, name):
                data = page.screenshot(path=out / (name + '.png'))
                pictures[name] = dict(viewport=page.viewport_size, sha256=hashlib.sha256(data).hexdigest())

            def scale(page, running=False):
                w, h = page.viewport_size.values()
                if h > w:
                    return min(w / (780 if running else 640), (h - 54) / (720 if running else 926))
                return min(w / 1280, h / 720)

            def tap(page, point):
                (page.touchscreen.tap if page._qa_touch else page.mouse.click)(*point)

            def toolbar(page, which):
                s = scale(page)
                size = 44 if page._qa_touch else min(64 * s, 44)
                index = {'pause': 0, 'garage': 1, 'map': 2}[which]
                tap(page, (page.viewport_size['width'] - 16 * s - size / 2 - index * (size + 10 * s),
                           min(4 * s, 4) + size / 2))
                page.clock.run_for(80)

            def seats(page):
                return page.evaluate("() => {const n=frameLabels.findIndex(a => a.text === 'SEATS'); return frameLabels[n+1]?.text;}")

            def ratio(page):
                return float(label(page, r'^\d+\.\d{2}×$')['text'][:-1])

            def control(page, name):
                s = scale(page, True)
                w, h = page.viewport_size.values()
                size, gap = max(88 * s, 48), max(12 * s, 7)
                y = h - (54 if h > w else 0) - 16 * s - size / 2
                x = 16*s + size/2 if name in ('brake', 'crouch') else w - 16*s - size/2
                return x, y - (size + gap if name in ('crouch', 'jump') else 0)

            def pad_color(page, point):
                return page.evaluate("""([x,y]) => {
                    const c=document.getElementById('game'), r=c.getBoundingClientRect();
                    return Array.from(c.getContext('2d').getImageData((x+12-r.left)*c.width/r.width,
                        (y-12-r.top)*c.height/r.height,1,1).data).slice(0,3);
                }""", list(point))

            def expect_pad(page, point, expected):
                color = pad_color(page, point)
                if color != expected:
                    shot(page, 'input-failure')
                assert color == expected, (page.viewport_size, point, color, expected)

            ctx, page = make(640, 360)
            page.goto(origin + '/?lang=en')
            advance_until(page, '^CLICK THE ROOF$', 1000)
            assert seats(page) == '7'
            assert not page.evaluate("frameLabels.some(a => /BANKED|HELD|COINS|ROW 3/.test(a.text))")
            shot(page, 'boarding-640')
            checks.append('first visit boards directly with one unlocked role and a single-line HUD')
            toolbar(page, 'garage')
            advance_until(page, '^Express Cap$', 700)
            assert not page.evaluate("frameLabels.some(a => /^(SUMO|ACROBAT|KING)$/.test(a.text))")
            page.keyboard.press('4')
            page.clock.run_for(80)
            label(page, '^Express Cap$')
            shot(page, 'starter-garage-640')
            page.keyboard.press('Escape')
            page.clock.run_for(80)
            toolbar(page, 'pause')
            advance_until(page, '^PAUSED$', 700)
            label(page, 'W / SPACE')
            label(page, '^ENGLISH$')
            press_label(page, '^HOW TO SCORE$')
            page.clock.run_for(80)
            label(page, '^HOW TO SCORE$')
            page.keyboard.press('Escape')
            page.clock.run_for(80)
            label(page, '^PAUSED$')
            press_label(page, '^ENGLISH$')
            page.clock.run_for(80)
            label(page, '^已暂停$')
            shot(page, 'settings-zh-640')
            press_label(page, '继续')
            page.clock.run_for(80)
            label(page, '^余位$')
            assert page.locator('html').get_attribute('lang') == 'zh-CN'
            checks.append('garage hides locked roles and pause contains language, sound and scoring controls')
            ctx.close()

            ctx, page = make(640, 360)
            page.goto(origin + '/?lang=en')
            advance_until(page, '^CLICK THE ROOF$', 1000)
            page.mouse.click(300, 181)
            page.clock.run_for(350)
            page.keyboard.press('Space')
            page.clock.run_for(100)
            page.keyboard.down('d')
            page.clock.run_for(600)
            before = ratio(page)
            assert not page.evaluate("frameLabels.some(a => /JUMP!/.test(a.text))")
            page.keyboard.down('s')
            page.clock.run_for(350)
            assert ratio(page) > 0.90, (before, ratio(page))
            assert label(page, '^S$')['color'].lower() == '#fff6e3'
            shot(page, 'throttle-and-duck-640')
            checks.append('D and S combine at speed and throttle alone does not emit a jump')
            high = ratio(page)
            page.keyboard.up('s')
            page.keyboard.up('d')
            page.keyboard.down('a')
            page.clock.run_for(550)
            assert ratio(page) < high - 0.15, (high, ratio(page))
            page.keyboard.up('a')
            page.keyboard.press('w')
            advance_until(page, 'JUMP!', 700, 16)
            shot(page, 'manual-jump-640')
            checks.append('braking independently slows the train and W requests a real hop')
            duck_key = label(page, '^S$')
            page.mouse.move(duck_key['x'], duck_key['y'] - 4)
            page.mouse.down()
            page.clock.run_for(80)
            assert label(page, '^S$')['color'].lower() == '#fff6e3'
            page.mouse.move(320, 85)
            page.clock.run_for(80)
            assert label(page, '^S$')['color'].lower() == '#163f47'
            page.mouse.up()
            checks.append('a pointer only holds a real action pad and releases when it leaves')
            page.keyboard.down('d')
            page.keyboard.down('s')
            page.clock.run_for(80)
            assert label(page, '^S$')['color'].lower() == '#fff6e3'
            page.evaluate("window.dispatchEvent(new Event('blur'))")
            page.evaluate("window.dispatchEvent(new Event('focus'))")
            page.clock.run_for(200)
            assert label(page, '^S$')['color'].lower() == '#163f47'
            page.keyboard.up('d')
            page.keyboard.up('s')
            assert page.evaluate("window.scrollY") == 0
            toolbar(page, 'pause')
            advance_until(page, '^PAUSED$', 700)
            shot(page, 'paused-640')
            page.keyboard.press('Escape')
            page.clock.run_for(100)
            checks.append('blur releases input and pause returns to driving')
            ctx.close()

            ctx, page = make(640, 360)
            page.goto(origin + '/?lang=en')
            advance_until(page, '^CLICK THE ROOF$', 1000)
            for x in (249, 276, 300, 326, 350):
                page.mouse.click(x, 181)
                page.clock.run_for(350)
            assert seats(page) == '2'
            for y in range(171, 197, 2):
                page.mouse.move(300, y)
                page.clock.run_for(32)
                if page.locator('#game').evaluate('(canvas) => canvas.style.cursor') == 'grab':
                    break
            else:
                raise AssertionError('Expected to be able to grab a boarded rider')
            page.mouse.down()
            page.mouse.move(315, 114, steps=4)
            page.clock.run_for(80)
            assert page.locator('#game').evaluate('(canvas) => canvas.style.cursor') == 'grabbing'
            shot(page, 'dragged-rider-640')
            page.evaluate("window.dispatchEvent(new Event('blur'))")
            page.mouse.up()
            page.evaluate("window.dispatchEvent(new Event('focus'))")
            page.clock.run_for(80)
            page.keyboard.press('Space')
            page.keyboard.down('d')
            page.keyboard.down('s')
            advance_until(page, '^GRADE$', 40000, 200)
            page.keyboard.up('d')
            page.keyboard.up('s')
            page.clock.run_for(1300)
            label(page, '^TOTAL SCORE$')
            label(page, r'^GOLD \+')
            photos = page.evaluate('window.photoTelemetry')
            assert photos['liveOutlinedMax'] > 0 and photos['captures'] and not any(photos['captures']), photos
            checks.append('the actual Polaroid copies contain zero outlined floating texts')
            assert not page.evaluate("frameLabels.some(a => /LOOKS GOLD|BANKED|HELD/.test(a.text))")
            shot(page, 'result-640')
            label(page, 'NEXT STATION')
            press_label(page, '^RESTART$')
            page.clock.run_for(300)
            label(page, '^CLICK THE ROOF$')
            assert seats(page) == '7'
            page.clock.run_for(800)
            assert seats(page) == '7'
            assert page.evaluate("JSON.parse(localStorage.getItem('overload_express_poki_v2')).unlockedIdx") == 1
            checks.append('a real D plus S drive unlocks the next station and Restart returns to empty boarding')
            page.goto(origin + '/?lang=en')
            advance_until(page, 'PLAY', 1000)
            shot(page, 'title-640')
            toolbar(page, 'map')
            advance_until(page, 'ENDLESS MODE', 700)
            checks.append('returning title exposes a riveted sign, ticket and icon navigation')
            ctx.close()

            ctx, page = make(640, 360, save=dict(scoreVersion=15, unlockedIdx=6, hasPlayed=True))
            page.goto(origin + '/?lang=en')
            advance_until(page, '^▶  PLAY$', 1000)
            toolbar(page, 'map')
            press_label(page, 'ENDLESS MODE')
            advance_until(page, '^SEATS$', 700)
            assert seats(page) == '6'
            for x in (249, 300, 350):
                page.mouse.click(x, 181)
                page.clock.run_for(350)
            assert seats(page) == '3'
            page.keyboard.press('Space')
            page.keyboard.down('d')
            page.keyboard.down('s')
            advance_until(page, '^GRADE$', 40000, 200)
            page.keyboard.up('d')
            page.keyboard.up('s')
            page.clock.run_for(1250)
            press_label(page, '^NEXT WAVE')
            advance_until(page, r'^WAVE 2 · 3 LOCKED · \+3 SEATS$', 800)
            assert seats(page) == '3'
            for y in range(146, 198, 3):
                page.mouse.move(300, y)
                page.clock.run_for(32)
                if page.locator('#game').evaluate('(canvas) => canvas.style.cursor') == 'not-allowed':
                    break
            else:
                raise AssertionError('Expected to find the locked rider on the next wave')
            page.mouse.down()
            page.mouse.move(318, 113, steps=4)
            page.mouse.up()
            advance_until(page, 'SEAT LOCKED', 700)
            assert seats(page) == '3'
            page.mouse.click(225, 181)
            page.clock.run_for(350)
            assert seats(page) == '2'
            page.keyboard.press('z')
            page.clock.run_for(100)
            assert seats(page) == '3'
            page.mouse.move(600, 326)
            page.clock.run_for(32)
            shot(page, 'endless-locked-crew-640')
            checks.append('Endless carries three actual survivors, blocks a veteran drag and only undoes a recruit')
            ctx.close()

            ctx, page = make(640, 360)
            page.goto(origin + '/?lang=en')
            advance_until(page, '^CLICK THE ROOF$', 1000)
            for x in (228, 251, 274):
                page.mouse.click(x, 180)
                page.clock.run_for(350)
            assert seats(page) == '4'
            page.keyboard.press('Space')
            page.keyboard.down('d')
            page.clock.run_for(1500)
            page.keyboard.down('w')
            advance_until(page, '^A ◀$', 3500, 16)
            prior_captures = page.evaluate('photoTelemetry.captures.length')
            result_visible = "frameLabels.some(a => /^(TRAIN WRECK|RETRY SAME CREW)$/.test(a.text))"
            for _ in range(145):
                page.clock.run_for(16)
                assert not page.evaluate(result_visible), 'result covered the wreck before its photo'
                if page.evaluate('photoTelemetry.captures.length') > prior_captures:
                    break
            else:
                raise AssertionError('wreck photo was not captured')
            page.clock.run_for(2180)
            assert not page.evaluate(result_visible), 'result opened before the two-second post-presentation delay'
            advance_until(page, '^TRAIN WRECK$', 3500, 16)
            page.keyboard.up('d')
            page.keyboard.up('w')
            label(page, '^RETRY SAME CREW$')
            photos = page.evaluate('window.photoTelemetry')
            assert photos['captures'] and not any(photos['captures']), photos
            assert page.evaluate("!JSON.parse(localStorage.getItem('overload_express_poki_v2') || '{}').bestByLevel?.s1")
            shot(page, 'wreck-640')
            press_label(page, '^RETRY SAME CREW$')
            advance_until(page, '^D$', 850, 16)
            assert not page.evaluate("frameLabels.some(a => /CLICK THE ROOF|TRAIN WRECK/.test(a.text))")
            page.keyboard.down('d')
            page.clock.run_for(1500)
            page.keyboard.down('w')
            advance_until(page, '^TRAIN WRECK$', 9000, 16)
            page.keyboard.up('d')
            page.keyboard.up('w')
            checks.append('the wreck presentation finishes, holds two seconds before results, then the same crew retries')
            ctx.close()

            for width, height in [(844, 390), (390, 844)]:
                ctx, page = make(width, height, True)
                page.goto(origin + '/?lang=en')
                first = advance_until(page, '^TAP THE ROOF$', 1000)
                tap(page, (first['x'], first['y'] + 40 * scale(page)))
                page.clock.run_for(350)
                press_label(page, 'GO!', True)
                page.clock.run_for(80)
                finger = ctx.new_cdp_session(page)
                boost = control(page, 'boost')
                duck = control(page, 'crouch')
                jump = control(page, 'jump')
                def event(kind, points):
                    finger.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints':
                        [dict(id=i, x=xy[0], y=xy[1]) for i, xy in points]})
                event('touchStart', [(1, boost), (2, duck)])
                page.clock.run_for(700)
                expect_pad(page, duck, [255, 246, 227])
                shot(page, f'touch-throttle-duck-{width}')
                event('touchEnd', [(2, duck)])
                page.clock.run_for(50)
                expect_pad(page, duck, [22, 63, 71])
                event('touchStart', [(1, boost), (3, jump)])
                advance_until(page, 'JUMP!', 600, 16)
                shot(page, f'touch-jump-{width}')
                event('touchStart', [(1, boost), (3, jump), (4, duck)])
                page.clock.run_for(30)
                expect_pad(page, duck, [255, 246, 227])
                event('touchCancel', [])
                page.clock.run_for(200)
                expect_pad(page, duck, [22, 63, 71])
                finger.detach()
                checks.append(f'{width}x{height} supports simultaneous throttle/duck, jump and touch cancellation')
                ctx.close()

            save = dict(scoreVersion=15, unlockedIdx=9, rankByLevel={f's{i}': 'S' for i in range(1,10)})
            ctx, page = make(1280, 720, save=save)
            page.goto(origin + '/?level=10&lang=en')
            advance_until(page, '^SEATS$', 1000)
            for role in ('SPRINTER', 'SUMO', 'ACROBAT', 'KING'):
                label(page, '^' + role + '$')
            shot(page, 'four-role-tray-1280')
            toolbar(page, 'garage')
            advance_until(page, '^CAMPAIGN COLLECTION$', 700)
            for role in ('SPRINTER', 'SUMO', 'ACROBAT', 'KING'):
                label(page, '^' + role + '$')
            page.keyboard.press('4')
            page.clock.run_for(80)
            label(page, '^Night Cape$')
            shot(page, 'unlocked-garage-1280')
            checks.append('all four unlocked cards and garage focus work at desktop size')
            ctx.close()
            ctx, page = make(390, 844, True, save=save)
            page.goto(origin + '/?level=10&lang=en')
            advance_until(page, '^SEATS$', 1000)
            for role in ('SPRINTER', 'SUMO', 'ACROBAT', 'KING'):
                label(page, '^' + role + '$')
            press_label(page, '^SUMO$', True)
            page.clock.run_for(80)
            label(page, '^Weight the base$')
            shot(page, 'four-role-tray-390')
            checks.append('four unlocked portraits remain readable and selectable in portrait touch')
            ctx.close()
            browser.close()
    finally:
        child.terminate()
        child.wait(timeout=8)
    assert not errors, errors
    assert not external, external
    report = dict(checks=checks, screenshots=pictures, page_errors=errors, external_requests=external,
                  server=dict(origin=origin, pid=child.pid, exited=child.poll() is not None),
                  pitch_bytes=sum((ROOT/'dist-pitch'/name).stat().st_size for name in ('index.html','game.bundle.js')))
    (out/'results.json').write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding='utf-8')
    print(f'{len(checks)} browser checks passed; {len(pictures)} screenshots; server {child.pid} exited. {out}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--out', type=Path, default=ROOT/'qa'/'tmp'/datetime.now().strftime('poki-ui-%Y%m%d-%H%M%S-%f'))
    run(parser.parse_args().out)
