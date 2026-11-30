"""Follow the on-screen formation targets and drive the featured routes."""
import argparse
import hashlib
import json
import os
import re
import subprocess
from pathlib import Path

from playwright.sync_api import sync_playwright
from pitch_qa import FRAME_TEXT, ROOT

CREW = ['sprinter_trio', 'sumo_anchor', 'gecko_pair', 'king_vip']
ROLES = ['SPRINTER', 'SUMO', 'ACROBAT', 'KING']
STATIONS = (6, 10, 12, 13, 14, 17, 18)
DUCK_CUE = r'^▼ (DUCK NOW|STAY LOW|TOWER TIPPING|STEADY)|BRAKE!|EXPRESS PASSING'
FORMATION_TARGET = r"""
const canvasPath = CanvasRenderingContext2D.prototype;
const originalArc = canvasPath.arc;
const originalFill = canvasPath.fill;
const originalTransform = canvasPath.setTransform;
canvasPath.setTransform = function(...args) {
  if (this.canvas.id === 'game') window.formationTarget = null;
  return originalTransform.apply(this, args);
};
canvasPath.arc = function(x, y, radius, ...args) {
  if (this.canvas.id === 'game' && radius === 10) {
    const pt = new DOMPoint(x, y).matrixTransform(this.getTransform());
    const rect = this.canvas.getBoundingClientRect();
    this.targetDot = { x: rect.x + pt.x * rect.width / this.canvas.width,
                       y: rect.y + pt.y * rect.height / this.canvas.height };
  } else this.targetDot = null;
  return originalArc.call(this, x, y, radius, ...args);
};
canvasPath.fill = function(...args) {
  if (this.canvas.id === 'game' && this.fillStyle === '#ffe3a1' && this.targetDot) {
    window.formationTarget = this.targetDot;
  }
  return originalFill.apply(this, args);
};
"""


def play_route(page, station, touch, captures, out, expect_ss=True, interval=42, placement_ms=265, leave_spots=0):
    def tick(ms):
        page.clock.run_for(ms)

    def frame():
        labels = page.evaluate('window.frameLabels')
        assert not any(re.search(r'[\u3400-\u9fff]', label['text']) for label in labels)
        return labels

    def tap(x, y):
        (page.touchscreen.tap if touch else page.mouse.click)(x, y)

    def press(label):
        hit = next((v for v in reversed(frame()) if v['text'] == label), None)
        assert hit, (station, label, frame())
        tap(hit['x'], hit['y'] - 4)
        tick(120)

    def shot(label):
        image = page.screenshot(path=out / (label + '.png'))
        captures[label] = hashlib.sha256(image).hexdigest()

    mode = 'touch' if touch else 'keyboard'
    press('Formation')
    placement = re.compile(r'^(SPRINTER|SUMO|ACROBAT|KING) · (?:L\d+/\d+|TIE|PYRAMID|IRON SEAT|CABLE SEAT)$')
    targets = []
    selected_role = None
    for _ in range(36):
        labels = frame()
        counts = [label['text'] for label in labels]
        left = int(counts[counts.index('CREW SPOTS LEFT') + 1])
        if left <= leave_spots:
            break
        tag = next((label for label in counts if placement.fullmatch(label)), None)
        point = page.evaluate('window.formationTarget')
        assert tag and point, (station, mode, left, counts)
        role = tag.split(' · ')[0]
        if role != selected_role:
            if touch:
                press(role)
            else:
                page.keyboard.press(str(ROLES.index(role) + 1))
                tick(16)
            selected_role = role
        point = page.evaluate('window.formationTarget')
        assert point and 20 < point['y'] < page.viewport_size['height'] - 40, (station, mode, tag, point)
        if 'KING' in tag and not any(x.startswith('KING') for x in targets):
            shot(f's{station}-{mode}-crown')
        tap(point['x'], point['y'])
        tick(placement_ms)
        new = [label['text'] for label in frame()]
        assert 'CREW SPOTS LEFT' in new, (station, mode, 'boarding closed after a placement', tag, point, new)
        assert int(new[new.index('CREW SPOTS LEFT') + 1]) == left - 1, (station, mode, left, tag, point, new)
        targets.append(tag)
    else:
        raise AssertionError((station, mode, targets))

    shot(f's{station}-{mode}-boarded')
    press('▶ GO!')
    touch_input = page.context.new_cdp_session(page) if touch else None
    held = jump = False
    jumps = 0
    driving_cues = []
    previous_cue = ''
    for frame_no in range(1100):
        labels = frame()
        counts = [label['text'] for label in labels]
        if 'GRADE' in counts:
            break
        cue = next((v for v in reversed(counts) if re.search(DUCK_CUE, v) or
                    re.search(r'BONK!|KING FELL|JUMP NOW!|PULL UP!|SAVE CREW!|SKYWALK \+', v)), '')
        if cue and cue != previous_cue:
            driving_cues.append((frame_no * interval, cue))
        previous_cue = cue
        duck = any(re.search(DUCK_CUE, v) for v in counts)
        if duck != held:
            if touch_input:
                button = next((label for label in labels if label['text'] == 'DUCK'), None)
                assert not duck or button, (station, counts)
                touch_input.send('Input.dispatchTouchEvent', {
                    'type': 'touchStart' if duck else 'touchEnd',
                    'touchPoints': [{'x': button['x'], 'y': button['y'] - 5}] if duck else [],
                })
            else:
                (page.keyboard.down if duck else page.keyboard.up)('s')
            held = duck
        wants_jump = any(re.search(r'JUMP NOW!|PULL UP!|SAVE CREW!', label) for label in counts)
        if wants_jump and not jump and not duck:
            if touch:
                button = next((label for label in labels if label['text'] == 'JUMP'), None)
                assert button, (station, mode, counts)
                tap(button['x'], button['y'] - 5)
            else:
                page.keyboard.press('w')
            jumps += 1
        jump = wants_jump
        tick(interval)
    if held:
        if touch_input:
            touch_input.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
        else:
            page.keyboard.up('s')
    assert 'GRADE' in counts, (station, mode, counts)
    score = int(counts[counts.index('TOTAL SCORE') + 1])
    grade = counts[counts.index('GRADE') + 1]
    shot(f's{station}-{mode}-stamp')
    tick(650)
    words = [label['text'] for label in frame()]
    assert any(word.startswith('LOOKS GOLD +') for word in words), (station, mode, words)
    shot(f's{station}-{mode}-result')
    if expect_ss:
        assert grade == 'SS', (station, mode, score, counts, driving_cues)
    return {'station': station, 'mode': mode, 'score': score, 'grade': grade, 'jumps': jumps,
            'placement': targets, 'cues': driving_cues}


def run(out, stations, interval=42, placement_ms=265, expect_ss=True):
    out.mkdir(parents=True, exist_ok=False)
    data = {'runs': [], 'captures': {}, 'errors': [], 'external': []}
    server = subprocess.Popen(['node', 'serve.mjs', '--pitch'], cwd=ROOT, env={**os.environ, 'PORT': '0'},
                              stdout=subprocess.PIPE, text=True)
    data['pid'] = server.pid
    try:
        origin = re.search(r'http://127\.0\.0\.1:\d+', server.stdout.readline()).group()
        data['origin'] = origin
        data['bundle'] = hashlib.sha256((ROOT / 'dist-pitch/game.bundle.js').read_bytes()).hexdigest()
        with sync_playwright() as pw:
            browser = pw.chromium.launch()
            for station in stations:
                for touch in (False, True):
                    context = browser.new_context(viewport={'width': 640, 'height': 360},
                                                  device_scale_factor=1, has_touch=touch, is_mobile=touch)
                    context.add_init_script(FRAME_TEXT + FORMATION_TARGET)
                    save = {'scoreVersion': 10, 'unlockedIdx': station - 1}
                    context.add_init_script(f"localStorage.setItem('overload_express_poki_v2', {json.dumps(json.dumps(save))});")

                    def local(route):
                        if route.request.url.startswith(origin + '/'):
                            route.continue_()
                        else:
                            data['external'].append(route.request.url)
                            route.abort()

                    context.route('**/*', local)
                    page = context.new_page()
                    page.on('pageerror', lambda error: data['errors'].append(str(error)))
                    page.clock.install(time='2026-11-29T01:00:00Z')
                    page.clock.pause_at('2026-11-29T01:00:02Z')
                    page.goto(f'{origin}/?lang=en&level={station}')
                    page.clock.run_for(320)
                    result = play_route(page, station, touch, data['captures'], out, expect_ss=expect_ss, interval=interval, placement_ms=placement_ms)
                    data['runs'].append(result)
                    print(result['station'], result['mode'], result['score'], result['grade'], flush=True)
                    context.close()
            browser.close()
        assert not data['errors'] and not data['external'], data
    finally:
        server.terminate()
        server.wait(timeout=6)
        data['server_stopped'] = server.poll() is not None
        (out / 'routes.json').write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding='utf-8')


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', required=True, type=Path)
    ap.add_argument('--station', type=int, choices=STATIONS, action='append')
    ap.add_argument('--interval', type=int, default=42)
    ap.add_argument('--placement-ms', type=int, default=265)
    ap.add_argument('--measure', action='store_true')
    args = ap.parse_args()
    run(args.out, args.station or STATIONS, args.interval, args.placement_ms, expect_ss=not args.measure)
