import assert from 'node:assert/strict';

// 本机候选版和公网均从站牌进入，用玩家能操作的控件摆阵并实际发车。
export async function verifyBoardingTrip(page, captureBoarding) {
  await page.click('[data-action="play"]');
  const prints = await page.$$eval('.route-art', async (panels) => Promise.all(panels.map(async (panel) => {
    const url = getComputedStyle(panel).backgroundImage.match(/url\(["']?([^"')]+)["']?\)/)?.[1];
    if (!url || !url.startsWith(new URL('./', location.href).href)) return null;
    const image = new Image();
    image.src = url;
    await image.decode();
    return image.naturalWidth === 768 && image.naturalHeight === 256 ? image.src : null;
  })));
  assert.ok(prints.length === 3 && prints.every(Boolean) && new Set(prints).size === 3, '三条线路插画应从当前发布路径解码');
  await page.click('[data-action="vehicle"][data-id="escooter"]');
  await page.click('[data-action="start-level"][data-id="1"]');
  await page.waitForFunction(() => window.__OE3D__.app.vehicleView.stationGroup?.visible);

  const action = (name, value) => page.click(`#screen-station [data-action="${name}"]${value === undefined ? '' : `[data-val="${value}"]`}`);
  const layout = () => page.evaluate(() => window.__OE3D__.app.session.sim.exportLayout());
  assert.deepEqual(await layout(), []);
  await page.waitForFunction(() => {
    const { items, session } = window.__OE3D__.app;
    return items.filter(item => item.pose === 'driver' && !item.slotId).length === 1 && session.sim.count === 0;
  });
  assert.ok(await page.$eval('[data-action="depart"]', (button) => button.disabled), '空车应停在站台');
  await action('load-plus');
  assert.equal((await layout()).length, 1);
  await action('load-minus');
  assert.deepEqual(await layout(), []);

  const slotId = 'slot_t2_front_01';
  const point = await page.evaluate((id) => {
    const { camera, canvas, vehicleView } = window.__OE3D__.app;
    const rect = canvas.getBoundingClientRect();
    const { hit } = vehicleView.slotMarkers.find((marker) => marker.slot.id === id);
    const ndc = hit.getWorldPosition(camera.position.clone()).project(camera);
    const x = rect.left + (ndc.x + 1) * rect.width / 2;
    const y = rect.top + (1 - ndc.y) * rect.height / 2;
    return { x, y, reachable: document.elementFromPoint(x, y) === canvas };
  }, slotId);
  assert.ok(point.reachable, '前排挂点应位于可操作画面');
  await page.mouse.move(point.x, point.y);
  await page.waitForFunction(() => window.__OE3D__.app.vehicleView.placementGhost.visible);
  await page.mouse.click(point.x, point.y);
  assert.equal((await layout())[0]?.slotId, slotId, '点击前排挂点应放置并选中乘客');
  await page.keyboard.press('w');
  await page.waitForFunction(() => !!window.__OE3D__.app.stationEditor.gizmo?.getAxisWorld('x'));
  await page.mouse.wheel({ deltaY: -120 });
  await page.waitForFunction(() => window.__OE3D__.app.stationEditor.zoom > 1);
  await page.keyboard.press('e');
  await page.waitForFunction(() => !!window.__OE3D__.app.stationEditor.gizmo?.getAxisWorld('yaw'));

  await action('station-tools');
  for (const mode of ['grid', 'center', 'symmetry', 'compact', 'free']) {
    await action('align-mode', mode);
    const actual = await page.evaluate(() => {
      const { sim } = window.__OE3D__.app.session;
      return [sim.alignMode, sim.findOverlaps().length, sim.physicsActive];
    });
    assert.deepEqual(actual, [mode, 0, false]);
  }
  for (const pose of ['stand', 'prone', 'cling', 'sit']) {
    await action('set-pose', pose);
    assert.equal((await layout())[0].pose, pose);
  }
  await action('set-yaw', String(Math.PI));
  const beforeNudge = (await layout())[0].offset[0];
  await page.click('#station-drawer [data-action="nudge"][data-dx="0.08"]');
  const formation = await layout();
  assert.ok(formation[0].offset[0] > beforeNudge);
  assert.equal(formation[0].yaw, Math.PI);
  await action('editor-compare');
  assert.equal(await page.$eval('[data-action="depart"]', (button) => button.disabled), true);
  await page.waitForFunction(expected => {
    const app = window.__OE3D__.app;
    const historical = app.stationEditor.previous.riders[0];
    const item = app.items.find(i => i.slotId === historical.slot.id);
    const local = app.camera.position.clone().setFromMatrixPosition(item.matrix).applyMatrix4(app.vehicleView.getChassisMatrix().clone().invert());
    return app.stationEditor.comparing && Math.abs(local.x - app.vehicleView.getSlotAnchor(historical.slot).localPos[0] - expected) < 0.001;
  }, {}, beforeNudge);
  await action('editor-compare');
  assert.deepEqual(await layout(), formation);
  await action('close-station-tools');
  if (captureBoarding) await captureBoarding();
  await action('depart');
  await page.waitForFunction(() => {
    const s = window.__OE3D__.app.session;
    return s.state === 'driving' && s.z > 2;
  }, { timeout: 10000 });
  assert.deepEqual(await layout(), formation, '发车后须保留编辑的阵型');
  const aligned = await page.evaluate(() => {
    const { session, vehicleView, crowd, items, camera } = window.__OE3D__.app;
    const [rider] = session.getRiders();
    const item = items.find((entry) => entry.riding && entry.identity?.id === rider?.identity?.id);
    if (!item || !crowd.m.head.count || items.filter(i => i.pose === 'driver' && !i.slotId).length !== 1) return false;
    const expected = camera.position.clone().set(...vehicleView.getSlotAnchor(rider.slot).localPos);
    expected.add(camera.position.clone().set(...rider.placement.offset)).applyMatrix4(vehicleView.getChassisMatrix());
    return item.pose === rider.placement.pose && expected.distanceTo(camera.position.clone().setFromMatrixPosition(item.matrix)) < 0.001;
  });
  assert.ok(aligned, '驾驶镜头中的乘客应使用已编辑的挂点和姿势');
}
