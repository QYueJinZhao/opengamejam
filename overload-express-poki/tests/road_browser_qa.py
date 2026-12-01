"""User-input checks for the four playable road vehicles in the local Pitch build."""
import argparse
import json
import os
import re
import subprocess
import tempfile
from pathlib import Path

from playwright.sync_api import sync_playwright
from pitch_qa import FRAME_TEXT, ROOT, advance_until, enable_clock, press_label


VEHICLE_AUDIO = """() => {
    const state = window.vehicleAudio = { cues: [], rail: [], air: [] };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
        if (Math.abs((this.buffer?.duration ?? 0) - 0.39) < 0.001) {
            const pcm = this.buffer.getChannelData(0);
            let peak = 0;
            let energy = 0;
            for (const sample of pcm) {
                peak = Math.max(peak, Math.abs(sample));
                energy += sample * sample;
            }
            state.cues.push({peak, rms: Math.sqrt(energy / pcm.length)});
        }
        return start.apply(this, args);
    };
    const automate = AudioParam.prototype.setTargetAtTime;
    AudioParam.prototype.setTargetAtTime = function (target, time, decay) {
        if (decay === 0.004) state.rail.push(target);
        if (decay === 0.008 && target < 1) state.air.push(target);
        return automate.call(this, target, time, decay);
    };
}"""


def hud_seats(page):
    return page.evaluate("""() => {
        const i = frameLabels.findIndex(label => label.text === 'SEATS');
        return Number(frameLabels[i + 1]?.text);
    }""")


def english_frame(page):
    assert not page.evaluate(r"frameLabels.some(label => /[\u3400-\u9fff]/.test(label.text))")


def run(out):
    out.mkdir(parents=True, exist_ok=True)
    child = subprocess.Popen(['node', 'serve.mjs', '--pitch'], cwd=ROOT, stdout=subprocess.PIPE,
                             env={**os.environ, 'PORT': '0'}, text=True)
    errors, checks = [], []
    try:
        origin = re.search(r'http://127\.0\.0\.1:\d+', child.stdout.readline()).group()
        print(f'Owned loopback server {child.pid} at {origin}', flush=True)
        with sync_playwright() as pw:
            browser = pw.chromium.launch()

            def open_page(station, touch=False, unlocked=False, lang='en', unlocked_idx=None, viewport=None):
                width, height = viewport or ((844, 390) if touch else (640, 360))
                context = browser.new_context(viewport={'width': width, 'height': height},
                                              device_scale_factor=1, has_touch=touch, is_mobile=touch)
                context.add_init_script(FRAME_TEXT)
                context.add_init_script(f'({VEHICLE_AUDIO})();')
                if unlocked or station is None or unlocked_idx is not None:
                    index = 17 if unlocked else (unlocked_idx or 0)
                    state = json.dumps(dict(scoreVersion=18, unlockedIdx=index, hasPlayed=True))
                    context.add_init_script(f"localStorage.setItem('overload_express_poki_v2', {json.dumps(state)});")

                def local_only(route):
                    if route.request.url.startswith(origin + '/'):
                        route.continue_()
                    else:
                        errors.append('Unexpected outbound request')
                        route.abort()

                context.route('**/*', local_only)
                page = context.new_page()
                page.on('pageerror', lambda error: errors.append(str(error)))
                enable_clock(page)
                level = '' if station is None else f'&level={station}'
                page.goto(f'{origin}/?lang={lang}{level}')
                return context, page

            context, page = open_page(None)
            advance_until(page, '^OVERLOAD$', 1000)
            english_frame(page)
            page.screenshot(path=out / 'title.png')
            page.keyboard.press('Tab')
            page.clock.run_for(32)
            page.screenshot(path=out / 'keyboard-focus.png')
            page.keyboard.press('Tab')
            page.keyboard.press('Enter')
            advance_until(page, '^MAP$', 700)
            assert page.evaluate("""() => {
                const order = ['SNOWY CLIMB', 'RAIL MARKET', 'RUSH HOUR TERMINUS'];
                const xs = order.map(text => frameLabels.findLast(label => label.text === text)?.x);
                return xs[0] < xs[1] && xs[1] < xs[2];
            }"""), 'The lower row should read left to right'
            page.screenshot(path=out / 'route-map.png')
            page.keyboard.press('Tab')
            page.keyboard.press('Tab')
            page.keyboard.press('Enter')
            advance_until(page, '^LAVA VIADUCT$', 700)
            english_frame(page)
            page.keyboard.press('Escape')
            advance_until(page, r'^▶  (PLAY|CONTINUE)$', 700)
            page.keyboard.press('Enter')
            advance_until(page, '^MAP$', 700)
            page.keyboard.press('Escape')
            advance_until(page, r'^▶  (PLAY|CONTINUE)$', 700)
            page.keyboard.press('Shift+Tab')
            page.keyboard.press('Enter')
            advance_until(page, '^CLICK TO BOARD$', 1000)
            page.keyboard.press('p')
            advance_until(page, '^PAUSED$', 700)
            page.screenshot(path=out / 'pause.png')
            press_label(page, '^HOW TO SCORE$')
            advance_until(page, '^Riders score their boarding layer$', 700)
            english_frame(page)
            page.screenshot(path=out / 'score-guide.png')
            press_label(page, '^✕$')
            advance_until(page, '^PAUSED$', 700)
            press_label(page, 'RESUME')
            advance_until(page, '^SEATS$', 700)
            context.close()
            checks.append('title, map tabs, pause and guide share the panel style and return to the right screen')

            context, page = open_page(1)
            hint = advance_until(page, '^CLICK TO BOARD$', 1000)
            assert hud_seats(page) == 5
            page.mouse.click(hint['x'], hint['y'] + 20)
            advance_until(page, r'^\+2$', 250, 16)
            page.clock.run_for(290)
            assert hud_seats(page) == 4
            source = None
            for x in (hint['x'], hint['x'] + 7, hint['x'] - 7):
                for y in range(round(hint['y']) - 60, round(hint['y']) + 10, 3):
                    page.mouse.move(x, y)
                    page.clock.run_for(32)
                    if page.evaluate("frameLabels.some(label => label.text === '2F (+5)')"):
                        source = (x, y)
                        break
                if source:
                    break
            assert source, page.evaluate("frameLabels.map(label => label.text)")
            page.mouse.click(*source)
            advance_until(page, r'^\+5$', 250, 16)
            page.clock.run_for(210)
            assert hud_seats(page) == 3
            page.screenshot(path=out / 'scooter-boarded.png')
            page.keyboard.press('Space')
            page.keyboard.down('d')
            page.clock.run_for(32)
            assert page.evaluate('vehicleAudio.cues.length') == 1, 'Throttle missed the first two frames'
            page.keyboard.up('d')
            page.clock.run_for(64)
            page.keyboard.down('d')
            page.clock.run_for(154)
            page.keyboard.press('w')
            advance_until(page, 'JUMP!', 700, 16)
            page.clock.run_for(80)
            cues = page.evaluate('vehicleAudio')
            assert len(cues['cues']) == 1, cues['cues']
            cue = cues['cues'][0]
            assert 0.04 < cue['peak'] < 0.16 and 0.01 < cue['rms'] < 0.05, cue
            assert max(cues['rail']) > 0 and cues['rail'][-1] == 0, cues['rail'][-5:]
            assert cues['air'][-1] > 0, cues['air'][-5:]
            page.keyboard.up('d')
            english_frame(page)
            checks.append('keyboard boarding, live layer preview and whole-vehicle ollie')
            checks.append('initial throttle PCM and wheel-to-air Web Audio gain routing')
            context.close()

            for rescue in (True, False):
                context, page = open_page(1)
                hint = advance_until(page, '^CLICK TO BOARD$', 1000)
                page.mouse.click(hint['x'], hint['y'] + 20)
                page.clock.run_for(400)
                for floor, points in [(2, 5), (3, 8)]:
                    for y in range(round(hint['y']) - 12, round(hint['y']) - 112, -4):
                        page.mouse.move(hint['x'], y)
                        page.clock.run_for(16)
                        if page.evaluate("""label => frameLabels.some(el => el.text === label)""", f'{floor}F (+{points})'):
                            page.mouse.click(hint['x'], y)
                            page.clock.run_for(360)
                            break
                    else:
                        raise AssertionError(f'No floor {floor} placement for the loaded wheelie')
                page.keyboard.press('Space')
                page.keyboard.down('d')
                advance_until(page, '^A ◀$', 4200, 16)
                if rescue:
                    page.screenshot(path=out / 's1-roll-warning.png')
                    page.keyboard.up('d')
                    page.keyboard.down('a')
                    page.clock.run_for(420)
                    page.keyboard.up('a')
                    page.clock.run_for(560)
                    assert page.evaluate("frameLabels.every(label => !['A ◀', 'D ▶', 'RETRY'].includes(label.text))")
                    assert page.evaluate("photoTelemetry.captures.length === 0")
                    page.screenshot(path=out / 's1-roll-recovered.png')
                else:
                    advance_until(page, '^RETRY$', 9500, 100)
                    page.keyboard.up('d')
                    assert page.evaluate('photoTelemetry.captures.length > 0')
                context.close()
            checks.append('S1 keyboard counter-pedal saves the same wheelie that sustained throttle wrecks')

            context, page = open_page(1)
            hint = advance_until(page, '^CLICK TO BOARD$', 1000)
            page.mouse.click(hint['x'], hint['y'] + 20)
            page.clock.run_for(400)
            page.keyboard.press('Space')
            advance_until(page, r'^\+20$', 200, 16)
            page.clock.run_for(6000)
            predicted = page.evaluate(r"Number(frameLabels.find(label => label.y < 42 && /^[+]\d+$/.test(label.text))?.text)")
            assert 0 <= predicted < 20, predicted
            page.screenshot(path=out / 'schedule-hud.png')
            page.keyboard.down('d')
            page.clock.run_for(1000)
            page.keyboard.up('d')
            advance_until(page, r'^\+8!$', 3500, 16)
            page.screenshot(path=out / 'crate-score-burst.png')
            advance_until(page, '^GRADE$', 90000, 250)
            page.clock.run_for(700)
            assert page.evaluate("photoTelemetry.captures.length > 0 && photoTelemetry.captures.every(layer => !layer.length)")
            assert page.evaluate("photoTelemetry.scoreBursts.includes('+8!')")
            assert page.evaluate(r"frameLabels.filter(label => /^\d+\/\d+$/.test(label.text)).length === 3")
            assert page.evaluate("frameLabels.some(label => label.text.includes('LEFT · Mint Enamel'))")
            english_frame(page)
            page.screenshot(path=out / 'arrival-clean-photo.png')
            context.close()
            checks.append('boarded layer points, ticking schedule, crate reward, three result ratios, paint goal and clean Polaroid')

            context, page = open_page(14, unlocked=True)
            hint = advance_until(page, '^CLICK TO BOARD$', 1000)
            page.mouse.click(hint['x'] - 20, hint['y'] + 20)
            page.clock.run_for(400)
            assert hud_seats(page) == 11
            page.keyboard.press('Space')
            result_visible = "frameLabels.some(label => label.text === 'RETRY')"
            for _ in range(250):
                page.clock.run_for(100)
                assert not page.evaluate(result_visible), 'Results covered the wreck before its photo'
                if page.evaluate('photoTelemetry.captures.length'):
                    break
            else:
                raise AssertionError('The long-gap wreck did not produce a photo')
            page.clock.run_for(300)
            assert not page.evaluate(result_visible), 'Retry covered the short wreck presentation'
            advance_until(page, '^RETRY$', 520, 16)
            assert page.evaluate("frameLabels.every(label => !['GRADE', 'TOTAL SCORE'].includes(label.text))")
            assert page.evaluate('photoTelemetry.captures.every(layer => !layer.length)')
            english_frame(page)
            page.screenshot(path=out / 's14-wipeout.png')
            page.keyboard.press('Space')
            advance_until(page, '^SEATS$', 200, 16)
            assert not page.evaluate(result_visible)
            assert hud_seats(page) == 11
            press_label(page, '^CLEAR$')
            page.clock.run_for(80)
            assert hud_seats(page) == 12
            context.close()
            checks.append('real gap wreck, clean Polaroid, lightweight retry restores crew and clear refunds all seats')

            populations = [5, 6, 6, 7, 8, 8, 9, 9, 10, 10, 11, 11, 11, 12, 12, 13, 13, 14]
            captures = {4: 'moto', 7: 'trike', 8: 'deep-mine', 13: 'car'}
            for station, population in enumerate(populations, 1):
                context, page = open_page(station, unlocked=True)
                hint = advance_until(page, '^CLICK TO BOARD$', 1000)
                assert hud_seats(page) == population, station
                assert page.evaluate('number => frameLabels.some(label => label.text === number)', f'{station:02d}'), station
                english_frame(page)
                if station in captures:
                    page.screenshot(path=out / f's{station}-{captures[station]}.png')
                if station == 4:
                    page.mouse.click(hint['x'], hint['y'] + 20)
                    page.clock.run_for(400)
                    page.keyboard.press('Space')
                    page.keyboard.down('d')
                    page.clock.run_for(32)
                    motor = page.evaluate('vehicleAudio.cues')
                    assert len(motor) == 1 and 0.04 < motor[0]['peak'] < 0.16, motor
                    page.keyboard.up('d')
                context.close()
            checks.append('all 18 actual stations render and show their authored starting population')

            context, page = open_page(1, unlocked=True)
            advance_until(page, '^CLICK TO BOARD$', 1000)
            page.mouse.click(587, 18)
            page.clock.run_for(120)
            advance_until(page, '^Vehicles$', 500)
            press_label(page, '^Car$')
            page.clock.run_for(300)
            chosen = page.evaluate("JSON.parse(localStorage.getItem('overload_express_poki_v2')).campaignVehicle")
            assert chosen == 'car', chosen
            english_frame(page)
            page.screenshot(path=out / 'garage-car.png')
            press_label(page, '^Crew looks$')
            advance_until(page, '^Express Cap$', 650)
            page.screenshot(path=out / 'garage-crew.png')
            press_label(page, '^Paint$')
            advance_until(page, '^Equipped$', 650)
            page.screenshot(path=out / 'garage-paint.png')
            press_label(page, '^Mint Enamel$')
            advance_until(page, '^Clear station 6$', 650)
            advance_until(page, 'Or buy .*120 gold$', 650)
            page.screenshot(path=out / 'garage-paint-locked.png')
            press_label(page, '^Endless paint$')
            advance_until(page, '^Endless gold$', 650)
            press_label(page, '^Aurora Limited$')
            advance_until(page, '^Wave 3 .*510 gold$', 650)
            page.screenshot(path=out / 'garage-endless-paint.png')
            context.close()
            checks.append('the garage equips an unlocked vehicle and stores the choice')

            context, page = open_page(6, unlocked_idx=6)
            advance_until(page, '^CLICK TO BOARD$', 1000)
            page.mouse.click(544, 18)
            advance_until(page, '^MAP$', 700)
            press_label(page, 'ENDLESS MODE')
            advance_until(page, '^CHOOSE AN ENDLESS VEHICLE$', 700)
            press_label(page, '^Car$')
            page.clock.run_for(80)
            default = advance_until(page, '^Selected$', 700)
            scooter = advance_until(page, '^Scooter$', 700)
            assert abs(default['x'] - scooter['x']) < 22, 'Locked Car replaced the current selection'
            press_label(page, '^Moto$')
            page.clock.run_for(80)
            page.keyboard.press('Escape')
            advance_until(page, '^MAP$', 700)
            save = "JSON.parse(localStorage.getItem('overload_express_poki_v2'))"
            assert page.evaluate(f"({save}.endlessVehicle || 'auto') === 'auto'")
            press_label(page, 'ENDLESS MODE')
            advance_until(page, '^CHOOSE AN ENDLESS VEHICLE$', 700)
            press_label(page, '^Moto$')
            page.clock.run_for(80)
            english_frame(page)
            page.screenshot(path=out / 'endless-vehicle.png')
            press_label(page, '^START ENDLESS$')
            advance_until(page, '^CLICK TO BOARD$', 1000)
            assert hud_seats(page) == 6
            assert page.evaluate(f"{save}.endlessVehicle === 'moto' && {save}.campaignVehicle === 'auto'")
            page.screenshot(path=out / 'endless-moto-boarding.png')
            context.close()
            checks.append('Endless chooses an unlocked vehicle before Wave 1 without changing campaign selection')

            context, page = open_page(1, touch=True)
            hint = advance_until(page, '^TAP TO BOARD$', 1000)
            scale = min(844 / 1280, 390 / 720)
            page.touchscreen.tap(hint['x'], hint['y'] + 40 * scale)
            page.clock.run_for(350)
            assert hud_seats(page) == 4
            press_label(page, 'GO!', True)
            page.clock.run_for(80)
            finger = context.new_cdp_session(page)
            size, gap = max(88 * scale, 48), max(12 * scale, 7)
            x, y = 844 - 16 * scale - size / 2, 390 - 16 * scale - size / 2

            def event(name, points):
                finger.send('Input.dispatchTouchEvent', {'type': name, 'touchPoints':
                    [dict(id=idx, x=px, y=py) for idx, px, py in points]})

            event('touchStart', [(1, x, y)])
            page.clock.run_for(160)
            event('touchStart', [(1, x, y), (2, x, y - size - gap)])
            advance_until(page, 'JUMP!', 650, 16)
            event('touchCancel', [])
            page.clock.run_for(100)
            english_frame(page)
            page.screenshot(path=out / 'touch-ollie.png')
            context.close()
            checks.append('touch throttle and ollie work simultaneously')

            context, page = open_page(1, touch=True, lang='zh')
            advance_until(page, '^轻点载具上客$', 1000)
            page.touchscreen.tap(813, 26)
            advance_until(page, '^已暂停$', 700)
            advance_until(page, '^左侧踏板', 700)
            page.screenshot(path=out / 'touch-pause-zh.png')
            press_label(page, '^✕$', True)
            advance_until(page, '^轻点载具上客$', 700)
            context.close()
            checks.append('Chinese touch pause uses pedal instructions and returns to boarding')

            context, page = open_page(1, touch=True, lang='zh', viewport=(390, 844))
            advance_until(page, '^轻点载具上客$', 1000)
            page.screenshot(path=out / 'portrait-boarding-zh.png')
            page.keyboard.press('p')
            advance_until(page, '^已暂停$', 700)
            press_label(page, '^计分说明$', True)
            advance_until(page, '^本站怎么得分$', 700)
            page.screenshot(path=out / 'portrait-score-guide-zh.png')
            press_label(page, '^✕$', True)
            advance_until(page, '^已暂停$', 700)
            press_label(page, '^✕$', True)
            advance_until(page, '^轻点载具上客$', 700)
            context.close()
            checks.append('portrait touch boarding and nested score guide remain operable')
            browser.close()
    finally:
        child.terminate()
        child.wait(timeout=8)
    assert not errors, errors
    result = dict(checks=checks, initial_throttle=cue, motor_throttle=motor[0], owned_server_exited=child.poll() is not None)
    (out / 'results.json').write_text(json.dumps(result, indent=2), encoding='utf-8')
    print(json.dumps(result))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--out', type=Path)
    args = parser.parse_args()
    run(args.out or Path(tempfile.mkdtemp(prefix='poki-road-qa-')))
