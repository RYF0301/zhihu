const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.BROWSER_PATH });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route(/fonts\.(googleapis|gstatic)\.com/, route => route.abort());
  const output = path.join(__dirname, 'output');
  fs.mkdirSync(output, { recursive: true });
  const hiddenRanking = () => page.waitForSelector('#agentRanking', { state: 'hidden' });
  const actor = id => page.locator(`.kanshan-spawn-actor[data-role="${id}"]`);
  const roles = [
    { id: 'onjob', name: '在职转岗派', claim: '保住现金流边干边转', titles: ['边干边攒内部转岗筹码代价最小', '断薪两年的心理与HC收缩压力常被低估'] },
    { id: 'degree', name: '深造读研派', claim: '视核心算法门槛定深造', titles: ['核心算法岗仍把硕士学历当硬门槛', '读研性价比取决于储蓄底线与研究方向'] }
  ];
  try {
    await page.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
    assert.equal(await page.locator('#agentRanking').isVisible(), false);
    assert.equal(await page.locator('#sourceBoard').isVisible(), false);
    await page.fill('#discussionInput', '工作三年遇到瓶颈，脱产读研还是边工作边转岗 AI 方向？');
    await page.click('#sendDiscussion');
    await page.waitForSelector('#home[data-phase="awaiting-start"]', { timeout: 20000 });
    assert.equal(await page.locator('#kanshanStageText').innerText(), '点击看山agent查看经验榜单');
    assert.equal(await page.locator('.kanshan-spawn-actor').count(), 2);
    assert.equal(await page.locator('#kanshanStartDebateBtn').isVisible(), true);
    assert.equal(await page.locator('#sourceBoard').isVisible(), false);
    await actor('onjob').hover();
    await page.waitForTimeout(300);
    const hover = await actor('onjob').evaluate(el => ({ transform: getComputedStyle(el.querySelector('img')).transform, filter: getComputedStyle(el.querySelector('img')).filter, glow: getComputedStyle(el, '::before').opacity }));
    assert.ok(Math.abs(Number(hover.transform.match(/matrix\(([^,]+)/)[1]) - 1.09) < .01);
    assert.match(hover.filter, /drop-shadow/);
    assert.equal(hover.glow, '1');
    for (const role of roles) {
      await actor(role.id).click();
      assert.equal(await page.locator('#agentRankingTitle').innerText(), `${role.name}的参考榜单`);
      assert.equal(await page.locator('.ranking-role-stance p').innerText(), role.claim);
      assert.deepEqual(await page.locator('.agent-reference h3').allTextContents(), role.titles);
      assert.equal(await page.locator('#sourceBoard').isVisible(), false);
      assert.ok(await page.locator('#agentRanking').evaluate(el => el.getAnimations().length > 0), 'opening animates');
    }
    await actor('degree').click();
    assert.ok(await page.locator('#agentRanking').evaluate(el => el.getAnimations().length > 0), 'closing animates');
    await hiddenRanking();
    await actor('onjob').click();
    await page.keyboard.press('Escape');
    await hiddenRanking();
    await actor('degree').click();
    await page.locator('.composer-area').click({ position: { x: 3, y: 3 } });
    await hiddenRanking();
    await actor('onjob').click();
    await page.click('[data-close-ranking]');
    await hiddenRanking();
    for (const [width, height] of [[1440, 900], [1920, 1080]]) {
      await page.setViewportSize({ width, height });
      await actor('onjob').hover();
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(output, `kanshan-ready-hover-${width}x${height}.png`) });
      await actor('onjob').click();
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(output, `kanshan-ready-ranking-${width}x${height}.png`) });
      const bounds = await page.locator('#agentRanking').boundingBox();
      assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= width && bounds.y + bounds.height <= height);
      await page.keyboard.press('Escape');
      await hiddenRanking();
    }
    await actor('degree').click();
    await page.click('#kanshanStartDebateBtn');
    await hiddenRanking();
    await page.waitForSelector('#home[data-phase="intake"]');
    assert.equal(await page.locator('.role-chip').count(), 2);
    assert.equal(await page.locator('.kanshan-spawn-actor').count(), 0);
    assert.equal(await page.locator('.is-stage-expanded').count(), 0);
    assert.equal(await page.locator('#sourceBoard').isVisible(), false);
    assert.ok(await page.locator('[data-intake]').count() > 0);
    assert.deepEqual(errors, []);
    console.log('PASS: non-reduced summon, ready hint, hover scale/glow, two correct role claims and lists, animations, all dismiss methods, source independence, start docking/intake, two desktop viewports, no runtime errors.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
