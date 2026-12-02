import assert from 'node:assert/strict';

const ROOM = '#screen-station';
const FRONT_SLOT = 'slot_t2_front_01';

export async function verifyDriverRig(page) {
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const rig = await page.evaluate(() => {
    const { items, vehicleView, crowd } = window.__OE3D__.app;
    const drivers = items.filter((item) => item.pose === 'driver');
    const [driver] = drivers;
    if (!driver) return { drivers: 0 };
    const hands = driver.driverHands.map((grip, index) => {
      const matrix = new driver.matrix.constructor();
      crowd.m.hand.getMatrixAt(index, matrix);
      return grip.clone().setFromMatrixPosition(matrix).distanceTo(grip);
    });
    const expected = vehicleView.driverHands[0].clone().set(...vehicleView.vehicleDef.driver.seat)
      .applyMatrix4(vehicleView.getChassisMatrix());
    return {
      drivers: drivers.length,
      hands,
      fixedSeat: expected.distanceTo(expected.clone().setFromMatrixPosition(driver.matrix)),
    };
  });
  assert.equal(rig.drivers, 1, '装车和驾驶使用同一个固定司机');
  assert.ok(rig.fixedSeat < 0.0001 && rig.hands.every((hand) => hand < 0.005), `坐位或握把错位 ${JSON.stringify(rig)}`);
}

export async function openBoardingRoom(page, touch = false) {
  const activate = (selector) => touch ? page.tap(selector) : page.click(selector);
  await activate('[data-action="play"]');
  await activate('[data-action="start-level"][data-id="1"]');
  await page.waitForSelector(ROOM, { visible: true });
  await page.waitForFunction(() => window.__OE3D__.app.vehicleView.stationGroup?.visible);
  await verifyDriverRig(page);
  assert.equal(await page.$eval(`${ROOM} [data-action="depart"]`, (button) => button.disabled), true);
  if (!touch) {
    await page.keyboard.press('Space');
    assert.equal(await page.evaluate(() => window.__OE3D__.state().session.state), 'station');
  }
}

export async function editBoardingRoom(page, { touch = false, capture } = {}) {
  const action = (id, value) => {
    const selector = `${ROOM} [data-action="${id}"]${value === undefined ? '' : `[data-val="${value}"]`}`;
    return touch ? page.tap(selector) : page.click(selector);
  };
  const layout = () => page.evaluate(() => window.__OE3D__.app.session.sim.exportLayout());
  assert.deepEqual(await layout(), [], '首关应以空车进入装车站台');
  await action('align-mode', 'grid');
  const frame = await page.evaluate((slotId) => {
    const { canvas, camera, vehicleView } = window.__OE3D__.app;
    const panel = document.querySelector('.station-panel').getBoundingClientRect();
    const rect = canvas.getBoundingClientRect();
    const project = (point) => {
      const ndc = point.project(camera);
      return {
        x: rect.left + (ndc.x + 1) * rect.width / 2,
        y: rect.top + (1 - ndc.y) * rect.height / 2,
      };
    };
    const { hit } = vehicleView.slotMarkers.find((marker) => marker.slot.id === slotId);
    const point = project(hit.getWorldPosition(camera.position.clone()));
    const body = vehicleView.model.chassis.getObjectByName('body_chassis');
    body.geometry.computeBoundingBox();
    const { min, max } = body.geometry.boundingBox;
    const corners = [min.x, max.x].flatMap((x) =>
      [min.y, max.y].flatMap((y) =>
        [min.z, max.z].map((z) => project(body.localToWorld(camera.position.clone().set(x, y, z)))),
      ),
    );
    return {
      ...point,
      canTap: document.elementFromPoint(point.x, point.y) === canvas,
      bodyAbovePanel: corners.every(({ x, y }) => x >= 0 && x <= rect.right && y >= 0 && y < panel.top),
    };
  }, FRONT_SLOT);
  assert.ok(frame.bodyAbovePanel, `装车面板遮住了车身 ${JSON.stringify(frame)}`);
  assert.ok(frame.canTap, `车头位无法点击 ${JSON.stringify(frame)}`);
  let preview;
  if (!touch) {
    await page.mouse.move(frame.x, frame.y);
    preview = await page.evaluate(() => {
      const ghost = window.__OE3D__.app.vehicleView.placementGhost;
      return ghost.visible ? ghost.position.toArray() : null;
    });
    assert.ok(preview, '桌面悬停空挂点应显示落位预览');
  }
  if (touch) await page.touchscreen.tap(frame.x, frame.y);
  else await page.mouse.click(frame.x, frame.y);
  assert.equal((await layout())[0]?.slotId, FRONT_SLOT, '点击 3D 车头位应放上一人');
  if (preview) {
    const actual = await page.evaluate((id) => window.__OE3D__.app.session.sim.slotLocalPos(id), FRONT_SLOT);
    assert.deepEqual(preview, actual, '悬停环应提前显示网格吸附后的真实坐标');
  }
  await action('align-mode', 'free');

  for (const pose of ['stand', 'prone', 'cling', 'sit']) {
    await action('set-pose', pose);
    assert.equal((await layout())[0].pose, pose);
  }
  await action('set-pose', 'prone');
  await action('set-yaw', String(Math.PI));
  const beforeNudge = (await layout())[0].offset;
  const nudge = `${ROOM} [data-action="nudge"][aria-label="右移"]`;
  if (touch) await page.tap(nudge);
  else await page.click(nudge);
  assert.ok((await layout())[0].offset[0] < beforeNudge[0], '右移按钮应沿朝前驾驶时的右侧移动');
  const edited = (await layout())[0];
  await action('load-plus');
  assert.equal((await layout()).length, 2);
  assert.deepEqual((await layout()).find((rider) => rider.slotId === FRONT_SLOT), edited);
  await action('load-minus');
  assert.deepEqual(await layout(), [edited]);

  const formations = new Set();
  for (const mode of ['free', 'grid', 'center', 'symmetry', 'compact']) {
    await action('align-mode', mode);
    const state = await page.evaluate(() => {
      const { sim } = window.__OE3D__.app.session;
      return { mode: sim.alignMode, overlaps: sim.findOverlaps(), physics: sim.physicsActive };
    });
    assert.deepEqual(state, { mode, overlaps: [], physics: false });
    assert.equal(await page.$eval(`${ROOM} [data-action="align-mode"][data-val="${mode}"]`, (button) =>
      button.getAttribute('aria-pressed')), 'true');
    const [rider] = await layout();
    assert.equal(rider.pose, 'prone');
    assert.equal(rider.yaw, Math.PI);
    formations.add(JSON.stringify(rider.offset));
  }
  assert.ok(formations.size >= 3, '对齐方案应生成不同的落点');
  if (touch) {
    const clipped = await page.$$eval(
      '.station-panel, .station-panel .align-bar, .station-panel .inspector-box, .station-panel .depart-col',
      ([panel, ...controls]) => {
        const frame = panel.getBoundingClientRect();
        return controls.filter((element) => {
          const rect = element.getBoundingClientRect();
          return rect.top < frame.top || rect.bottom > frame.bottom;
        }).map((element) => element.className);
      },
    );
    assert.deepEqual(clipped, [], '触屏竖屏的阵型、姿势和发车控件应位于同一屏');
  }
  if (capture) await capture();
  return layout();
}
