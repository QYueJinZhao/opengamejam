import assert from 'node:assert/strict';
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';

const action = (name, val) =>
  '[data-action="' + name + '"]' + (val === undefined ? '' : '[data-val="' + val + '"]');
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function station(page, url) {
  await page.goto(url);
  await page.click(action('play'));
  await page.click('[data-action="vehicle"][data-id="escooter"]');
  await page.click('[data-action="start-level"][data-id="1"]');
  await page.waitForFunction(
    () =>
      window.__OE3D__.app.items.some((item) => item.pose === 'driver') &&
      window.__OE3D__.app.vehicleView.stationGroup.visible,
  );
}

async function personPoint(page, slotId) {
  return page.evaluate((id) => {
    const { camera, canvas, crowd, stationEditor } = window.__OE3D__.app;
    for (const mesh of [crowd.m.head, crowd.m.torso]) {
      for (let i = 0; i < mesh.count; i++) {
        const owner = mesh.userData.stationOwners[i];
        if (id ? owner?.slotId !== id : owner?.pose !== 'driver') continue;
        const matrix = camera.matrixWorld.clone();
        mesh.getMatrixAt(i, matrix);
        const center = camera.position
          .clone()
          .setFromMatrixPosition(matrix)
          .applyMatrix4(mesh.matrixWorld)
          .project(camera);
        const rect = canvas.getBoundingClientRect();
        const x = rect.left + ((center.x + 1) * rect.width) / 2,
          y = rect.top + ((1 - center.y) * rect.height) / 2;
        stationEditor.setRay(x, y);
        const hit = stationEditor.hit();
        if (
          document.elementFromPoint(x, y) === canvas &&
          (id ? hit?.slotId === id && hit?.distance > 0 : hit?.kind === 'driver')
        )
          return { x, y };
      }
    }
    return null;
  }, slotId);
}

async function handlePoints(page, axis) {
  return page.evaluate((axis) => {
    const { stationEditor, camera, canvas } = window.__OE3D__.app;
    const segment = stationEditor.gizmo.getAxisWorld(axis);
    if (!segment) return null;
    const screen = (point) => {
      const p = point.clone().project(camera);
      return { x: ((p.x + 1) * canvas.clientWidth) / 2, y: ((1 - p.y) * canvas.clientHeight) / 2 };
    };
    if (axis === 'yaw') {
      // 从真实朝向抓手绕竖轴转过直角，起终点均为同一水平环的投影。
      const v = segment.end.clone().sub(segment.origin);
      const up = v.clone().set(0, 1, 0);
      const p = screen(segment.end);
      stationEditor.setRay(p.x, p.y);
      return {
        start: p,
        end: screen(segment.origin.clone().add(v.applyAxisAngle(up, Math.PI / 2))),
        hit: stationEditor.gizmo.pickHandle(stationEditor.ray),
      };
    }
    const v = segment.end.clone().sub(segment.origin);
    for (const t of [0.88, 0.78, 0.68, 0.58]) {
      const start = screen(segment.origin.clone().addScaledVector(v, t));
      stationEditor.setRay(start.x, start.y);
      if (
        stationEditor.gizmo.pickHandle(stationEditor.ray) === axis &&
        document.elementFromPoint(start.x, start.y) === canvas
      ) {
        return {
          start,
          end: screen(segment.origin.clone().addScaledVector(v, t + 0.2 / v.length())),
          hit: axis,
        };
      }
    }
    return null;
  }, axis);
}

async function drag(page, points) {
  await page.mouse.move(points.start.x, points.start.y);
  await page.mouse.down();
  await page.mouse.move(points.end.x, points.end.y, { steps: 8 });
  await page.mouse.up();
}

async function vehicleState(page) {
  return page.evaluate(() => {
    const { session, items, vehicleView, camera } = window.__OE3D__.app;
    const drivers = items.filter((i) => i.pose === 'driver');
    const driver = drivers[0];
    const seat = camera.position
      .clone()
      .set(...session.vehicle.driver.seat)
      .applyMatrix4(vehicleView.getChassisMatrix());
    const distance = driver
      ? seat.distanceTo(camera.position.clone().setFromMatrixPosition(driver.matrix))
      : Infinity;
    return {
      vehicle: session.vehicle.id,
      phase: session.state,
      drivers: drivers.length,
      hasPassengerSlot: !!driver?.slotId,
      visualSeatError: distance,
      count: session.sim.count,
      capacity: session.capacity,
      overlaps: session.sim.findOverlaps(),
    };
  });
}

export async function verifyStationEditor(browser, url, dir) {
  const page = await browser.newPage();
  const errors = [];
  const observed = {};
  const logError = (error) => errors.push(String(error));
  page.on('pageerror', logError);
  const layout = () => page.evaluate(() => window.__OE3D__.app.session.sim.exportLayout());
  const snap = (name) => page.screenshot({ path: join(dir, name + '.png') });
  try {
    await page.setViewport({ width: 1280, height: 720 });
    await station(page, url);
    const empty = await vehicleState(page);
    assert.ok(
      empty.drivers === 1 && empty.count === 0 && !empty.hasPassengerSlot && empty.visualSeatError < 0.001,
    );
    const driver = await personPoint(page, null);
    assert.ok(driver, '空车能看到驾驶者');
    await page.mouse.click(driver.x, driver.y);
    assert.deepEqual(await layout(), [], '驾驶者不可占用');
    await snap('driver-empty');
    await page.click(action('load-plus'));
    const [first] = await layout();
    await wait(260);
    const head = await personPoint(page, first.slotId);
    assert.ok(head, '第一个真实人体应可点选');
    await page.mouse.click(head.x, head.y);
    assert.equal(await page.evaluate(() => window.__OE3D__.app.selectedSlotId), first.slotId);
    await page.keyboard.press('w');
    await page.waitForFunction(() => window.__OE3D__.app.stationEditor.gizmo.getAxisWorld('x'));
    const before = await layout();
    const x = await handlePoints(page, 'x');
    assert.equal(x?.hit, 'x', 'X 轴可拾取');
    await drag(page, x);
    const translated = await layout();
    assert.ok(translated[0].offset[0] > before[0].offset[0] + 0.07, '拖动 X 轴实际改变挂点偏移');
    await page.click(action('editor-compare'));
    await page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
    );
    const compared = await page.evaluate(() => {
      const { stationEditor, items, session, vehicleView, camera } = window.__OE3D__.app;
      const { slot, placement } = stationEditor.previous.riders[0];
      const expected = camera.position
        .clone()
        .set(...vehicleView.getSlotAnchor(slot).localPos)
        .add(camera.position.clone().set(...placement.offset))
        .applyMatrix4(vehicleView.getChassisMatrix());
      const item = items.find((i) => i.slotId === slot.id);
      return {
        preview: stationEditor.comparing,
        offset: placement.offset,
        renderError: expected.distanceTo(camera.position.clone().setFromMatrixPosition(item.matrix)),
        live: session.sim.getPlacement(slot.id).offset,
        physics: session.sim.physicsActive,
      };
    });
    assert.ok(compared.preview && !compared.physics);
    assert.deepEqual(compared.offset, before[0].offset);
    assert.deepEqual(compared.live, translated[0].offset);
    assert.ok(compared.renderError < 0.001, '比较画面的坐标误差 ' + compared.renderError);
    await page.keyboard.press('Delete');
    assert.deepEqual(await layout(), translated);
    await page.click(action('editor-compare'));
    for (const [axis, index] of [
      ['y', 1],
      ['z', 2],
    ]) {
      await wait(80);
      const prev = (await layout())[0].offset[index];
      const points = await handlePoints(page, axis);
      assert.equal(points?.hit, axis, axis + ' 轴可拾取');
      await drag(page, points);
      assert.ok((await layout())[0].offset[index] > prev + 0.04, axis + ' 轴实际改变偏移');
    }
    await page.keyboard.press('e');
    await wait(100);
    const ring = await handlePoints(page, 'yaw');
    assert.equal(ring?.hit, 'yaw', '旋转抓手可拾取');
    await drag(page, ring);
    const rotated = await layout();
    assert.ok(Math.abs(rotated[0].yaw - translated[0].yaw) > 1, '转向环以 90° 吸附');
    await page.click(action('load-plus'));
    const [kept, second] = await layout();
    assert.deepEqual(kept, rotated[0], '加人保留已有摆位');
    assert.ok(second);
    await page.mouse.move(250, 250);
    await page.mouse.wheel({ deltaY: -250 });
    await page.waitForFunction(() => window.__OE3D__.app.stationEditor.zoom > 1.2);
    const readNav = () =>
      page.evaluate(() => {
        const e = window.__OE3D__.app.stationEditor;
        return { zoom: e.zoom, orbit: e.orbit, pitch: e.pitchDelta, y: e.pivot.y, mode: e.mode };
      });
    const startNav = await readNav();
    await page.mouse.down({ button: 'right' });
    await page.mouse.move(280, 275, { steps: 3 });
    const afterLook = await readNav();
    await page.keyboard.down('e');
    await wait(220);
    await page.keyboard.up('e');
    const raised = await readNav();
    await page.keyboard.down('q');
    await wait(200);
    await page.keyboard.up('q');
    await page.mouse.up({ button: 'right' });
    const lowered = await readNav();
    assert.ok(
      raised.y > afterLook.y + 0.12 &&
        lowered.y < raised.y - 0.1 &&
        Math.abs(raised.orbit - startNav.orbit) > 0.1 &&
        raised.pitch !== startNav.pitch &&
        lowered.mode === 'rotate',
    );
    await page.keyboard.press('q');
    await page.keyboard.press('f');
    assert.equal((await readNav()).mode, 'select');
    assert.equal((await readNav()).zoom, 1.75);
    const pivot = () => page.evaluate(() => window.__OE3D__.app.stationEditor.pivot.toArray());
    const beforePan = await pivot();
    await page.mouse.move(225, 260);
    await page.mouse.down({ button: 'middle' });
    await page.mouse.move(252, 256, { steps: 4 });
    await page.mouse.up({ button: 'middle' });
    assert.notDeepEqual(await pivot(), beforePan);
    await page.keyboard.down('Alt');
    await page.mouse.down({ button: 'right' });
    await page.mouse.move(252, 233, { steps: 4 });
    await page.mouse.up({ button: 'right' });
    await page.keyboard.up('Alt');
    assert.ok((await readNav()).zoom > 1.8);
    await page.click(action('station-tools'));
    await page.click('.rider-picker > summary');
    await page.click(action('editor-select', second.slotId));
    assert.equal(await page.evaluate(() => window.__OE3D__.app.selectedSlotId), second.slotId);
    if (await page.$eval('.rider-picker', (el) => el.open)) await page.click('.rider-picker > summary');
    await page.keyboard.press('w');
    await page.keyboard.press('f');
    await wait(900);
    await snap('desktop-inspector');
    await page.click(action('close-station-tools'));
    await page.click(action('editor-compare'));
    await wait(150);
    await snap('desktop-compare');
    await page.click(action('editor-compare'));
    // 方案 A：验证一键零重叠紧抱（H）+ 乘客越肩动作挤车模式（B）
    await page.keyboard.press('h');
    await wait(240);
    const hugState = await page.evaluate(() => {
      const sim = window.__OE3D__.app.session.sim;
      return { overlaps: sim.findOverlaps().length, hugCount: sim.getStabilityReport().hugCount };
    });
    assert.equal(hugState.overlaps, 0, '紧抱后零穿模重叠');
    assert.ok(hugState.hugCount >= 1, '应触发真实抱团连接');
    await snap('hug-closeup');
    await page.click(action('action-board'));
    await page.waitForFunction(() => window.__OE3D__.app.actionBoarder.active);
    await wait(420);
    await snap('action-boarding');
    const beforeBoard = await page.evaluate(() => window.__OE3D__.app.session.sim.count);
    await page.keyboard.press('Space');
    await wait(140);
    await page.keyboard.press('KeyE');
    await wait(200);
    const afterBoard = await page.evaluate(() => {
      const sim = window.__OE3D__.app.session.sim;
      return { count: sim.count, overlaps: sim.findOverlaps().length };
    });
    assert.equal(afterBoard.count, beforeBoard + 1, '动作挤车按 E 应成功登车');
    assert.equal(afterBoard.overlaps, 0, '动作挤车登车后严守零重叠');
    await page.click(action('depart'));
    await page.waitForFunction(() => {
      const a = window.__OE3D__.app;
      return a.session.z > 2 && a.items.some((i) => i.riding);
    });
    assert.ok((await vehicleState(page)).drivers === 1);
    assert.equal(
      await page.evaluate(() =>
        window.__OE3D__.app.stationEditor.gizmo.pickHandle(window.__OE3D__.app.stationEditor.ray),
      ),
      null,
    );
    await page.evaluate(() => window.__OE3D__.arriveNow());
    await page.waitForFunction(() => window.__OE3D__.app.session.state === 'unloading');
    assert.equal((await vehicleState(page)).drivers, 1);
    await page.waitForFunction(() => window.__OE3D__.app.session.state === 'station', { timeout: 10000 });
    const returned = await vehicleState(page);
    assert.ok(returned.drivers === 1 && returned.count === 0 && returned.visualSeatError < 0.001);
    const vehicles = [];
    for (const id of ['escooter', 'moto', 'tuktuk']) {
      await page.evaluate((id) => {
        const a = window.__OE3D__.app;
        a.profile.maxCompleted = 18;
        return a.startCampaign(18, id);
      }, id);
      await page.waitForFunction(
        (id) => {
          const a = window.__OE3D__.app;
          return (
            a.session.vehicle.id === id &&
            a.session.state === 'station' &&
            a.items.filter((i) => i.pose === 'driver').length === 1
          );
        },
        {},
        id,
      );
      await wait(120);
      const initial = await vehicleState(page);
      const driverGear = await page.evaluate(() => {
        const m = window.__OE3D__.app.crowd.m;
        return { cap: m.driverCap.count, vest: m.driverVest.count, scarf: m.driverScarf.count };
      });
      assert.ok(
        initial.count === 0 &&
          initial.drivers === 1 &&
          !initial.hasPassengerSlot &&
          initial.visualSeatError < 0.001 &&
          driverGear.cap === 1 &&
          driverGear.vest === 1 &&
          driverGear.scarf === 1,
        id + ' 司机应佩戴专属三件套以与乘客明显区分',
      );
      assert.ok(await personPoint(page, null), id + ' 新开站台能直接看到驾驶者');
      await page.click(action('station-tools'));
      await page.click(action('load-max'));
      await page.click(action('close-station-tools'));
      const full = await vehicleState(page);
      const physVis = await page.evaluate(() => {
        const g = window.__OE3D__.app.stationEditor.gizmo;
        const rep = window.__OE3D__.app.session.sim.getStabilityReport();
        return {
          overlayVisible: Boolean(g?.physicsRoot?.visible),
          links: rep.links.length,
          hasPlanes: (g?.planeTargets?.length ?? 0) === 3,
        };
      });
      assert.ok(
        full.count === full.capacity &&
          full.drivers === 1 &&
          full.overlaps.length === 0 &&
          physVis.overlayVisible &&
          physVis.links > 0 &&
          physVis.hasPlanes,
        id + ' 可满载、显示 UE 双轴平面手柄与 3D 重心/连接线',
      );
      vehicles.push({ id, seats: full.capacity, emptyDriver: initial.drivers, fullDriver: full.drivers, links: physVis.links });
      if (id === 'moto') await snap('moto-full');
      if (id === 'tuktuk') await snap('tuktuk-full');
    }
    observed.desktop = {
      before: before[0].offset,
      after: translated[0].offset,
      quarterTurn: rotated[0].yaw,
      raised,
      lowered,
      vehicles,
    };
    await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    await station(page, url);
    await page.tap(action('load-plus'));
    const client = await page.createCDPSession();
    const touch = (type, points) =>
      client.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: points.map(([id, x, y]) => ({ id, x, y })),
      });
    const mobileLoad = await layout();
    await touch('touchStart', [
      [1, 90, 360],
      [2, 180, 360],
    ]);
    for (let i = 1; i <= 5; i++)
      await touch('touchMove', [
        [1, 90 - i * 6, 360 + i],
        [2, 180 + i * 6, 360 + i],
      ]);
    await touch('touchEnd', []);
    await client.detach();
    assert.ok((await readNav()).zoom > 1.3);
    assert.deepEqual(await layout(), mobileLoad, '捏合结束不会放人或改阵型');
    await page.tap('[data-ref="editor-camera-menu"] > summary');
    await page.tap(action('editor-camera', 'reset'));
    assert.equal((await readNav()).zoom, 1);
    if (await page.$eval('[data-ref="editor-camera-menu"]', (el) => el.open))
      await page.tap('[data-ref="editor-camera-menu"] > summary');
    const person = await personPoint(page, mobileLoad[0].slotId);
    assert.ok(person);
    await page.touchscreen.tap(person.x, person.y);
    await page.tap(action('editor-tool', 'translate'));
    await wait(350);
    await snap('mobile-viewport');
    await page.tap(action('station-tools'));
    await snap('mobile-inspector');
    const mobileDialog = await page.$eval('#station-drawer', (el) => ({
      width: el.clientWidth,
      height: el.clientHeight,
      visible: !el.hidden,
      overflow: document.documentElement.scrollWidth > innerWidth,
    }));
    assert.ok(mobileDialog.visible && !mobileDialog.overflow && mobileDialog.width <= 390);
    await page.setViewport({ width: 667, height: 375, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    await snap('mobile-landscape');
    await page.tap(action('close-station-tools'));
    await page.tap(action('depart'));
    await page.waitForFunction(() => window.__OE3D__.app.session.state === 'driving');
    observed.mobile = mobileDialog;
    assert.deepEqual(errors, []);
    writeFileSync(join(dir, 'station-editor.json'), JSON.stringify(observed, null, 2));
    return observed;
  } finally {
    await page.close();
  }
}
