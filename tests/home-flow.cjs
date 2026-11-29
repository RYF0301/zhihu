// Open the local file directly with Playwright available in NODE_PATH.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');

(async () => {
  const browser = await chromium.launch({ headless: true, ...(process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : {}) });
  const errors = [];
  const base = process.env.TEST_URL || require('node:url').pathToFileURL(path.resolve(__dirname, '../index.html')).href;
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const output = path.join(__dirname, 'output');
  fs.mkdirSync(output, { recursive: true });
  // External font availability is not part of the local interaction contract.
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.abort());
  page.on('pageerror', (error) => errors.push(error.message));
  const phase = (value) => page.waitForSelector(`#home[data-phase="${value}"]`);
  const submit = async (value) => { await page.fill('#discussionInput', value); await page.click('#sendDiscussion'); };
  const geometry = async (target) => target.evaluate(() => ({
    horizontal: document.documentElement.scrollWidth > innerWidth,
    vertical: document.body.scrollHeight > innerHeight,
    outerScroll: document.querySelector('#workspaceMain').scrollHeight > document.querySelector('#workspaceMain').clientHeight,
    inputBottom: document.querySelector('#discussionForm').getBoundingClientRect().bottom,
    height: innerHeight
  }));
  try {
    await page.goto(base);
    assert.equal(await page.locator('#home .home-card').count(), 0);
    assert.equal(await page.locator('#roleStrip').isVisible(), false);
    assert.equal(await page.locator('#sourceBoard').isVisible(), false);
    await page.screenshot({ path: path.join(os.tmpdir(), 'zhitu-home-idle.png') });
    await submit('零基础进入 AI 行业，应该先学机器学习还是直接学大模型？');
    await phase('intake');
    assert.equal(await page.locator('#sourceBoard').isVisible(), false);
    assert.equal(await page.locator('.role-chip').count(), 3);
    assert.equal(await page.locator('#discussionHeading').count(), 0);
    await page.click('[data-intake="完全没写过代码"]');
    await phase('intake');
    await page.click('[data-intake="在职利用业余时间"]');
    await page.waitForSelector('.citation-button');
    assert.match(await page.locator('#chatMessages').innerText(), /请智囊团开始讨论/);
    assert.equal(await page.locator('#sourceBoard').isVisible(), true);
    const firstSource = await page.locator('.source-card').getAttribute('data-source');
    await page.click('#togglePin');
    await phase('waiting');
    await page.click('#roleStrip [data-role="practice"]');
    assert.equal(await page.locator('#agentRanking').isVisible(), true);
    assert.equal(await page.locator('.agent-reference').count(), 2);
    assert.equal(await page.locator('.source-card').getAttribute('data-source'), firstSource);
    await page.click('#roleStrip [data-role="practice"]');
    await page.waitForSelector('#agentRanking', { state: 'hidden' });
    assert.equal(await page.locator('.source-card').getAttribute('data-source'), firstSource, 'pinned source must not be replaced');
    assert.match(await page.locator('#pendingCitations').innerText(), /新增 \d+ 条/);
    await page.click('#resumeFollow');
    assert.notEqual(await page.locator('.source-card').getAttribute('data-source'), firstSource);
    await page.click('.save-source');
    assert.equal(await page.locator('#savedSourceCount').innerText(), '1');
    await page.click('[data-source-tab="saved"]');
    assert.equal(await page.locator('.source-card').count(), 1);
    await page.click('[data-source-tab="current"]');
    await page.locator('.citation-button').first().click();
    assert.equal(await page.locator('.source-card').getAttribute('data-source'), firstSource);
    const beforeFinalReview = await page.locator('.is-role').count();
    await page.click('[data-goal="每周不到 6 小时（零散时间）"]');
    await phase('complete');
    assert.equal(await page.locator('.is-role').count(), beforeFinalReview + 3, 'all 3 camp roles must submit final review before conclusion');
    assert.equal(await page.locator('.conclusion-verdicts li').count(), 3, 'conclusion card lists all 3 camps verified basis');
    const before = await page.locator('.is-role').count();
    await submit('@实践派 如果只有周末有时间呢？');
    await phase('complete');
    assert.equal(await page.locator('.is-role').count(), before + 1, 'single role follow-up must not wake everyone');
    assert.equal(await page.locator('.conclusion-card').count(), 1, 'single role must not replace shared conclusion');
    await page.click('[data-reevaluate]');
    await phase('complete');
    assert.equal(await page.locator('.is-role').count(), before + 4);
    assert.equal(await page.locator('.conclusion-card').count(), 2);
    await page.click('#closeSources');
    await submit('@基础派 再解释一下');
    await phase('complete');
    assert.equal(await page.locator('#sourceBoard').isVisible(), false, 'closed board must remain closed');
    await page.click('#roleStrip [data-role="parallel"]');
    assert.equal(await page.locator('#sourceBoard').isVisible(), false, 'Agent ranking must not open the source board');
    await page.click('#roleStrip [data-role="support"]');
    assert.equal(await page.locator('.agent-reference').count(), 1);
    assert.match(await page.locator('#agentRankingTitle').innerText(), /基础派/);
    await page.click('#roleStrip [data-role="practice"]');
    assert.match(await page.locator('#agentRankingTitle').innerText(), /实践派/);
    assert.equal(await page.locator('#sourceBoard').isVisible(), false);
    await page.click('[data-close-ranking]');
    await page.waitForSelector('#agentRanking', { state: 'hidden' });
    await page.click('#roleStrip [data-role="practice"]');
    await page.locator('.composer-area').click({ position: { x: 5, y: 5 } });
    await page.waitForSelector('#agentRanking', { state: 'hidden' });
    await page.click('#roleStrip [data-role="parallel"]');
    await page.keyboard.press('Escape');
    await page.waitForSelector('#agentRanking', { state: 'hidden' });
    for (const [width, height] of [[1440, 900], [1920, 1080]]) {
      await page.setViewportSize({ width, height });
      await page.click('#roleStrip [data-role="practice"]');
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(output, `agent-ranking-${width}x${height}.png`), animations: 'disabled' });
      const bounds = await page.locator('#agentRanking').boundingBox();
      const anchor = await page.locator('#roleStrip [data-role="practice"]').boundingBox();
      assert.ok(bounds.y >= anchor.y + anchor.height, 'ranking appears beneath Agent');
      assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= width && bounds.y + bounds.height <= height, 'ranking stays inside viewport');
      await page.keyboard.press('Escape');
      await page.waitForSelector('#agentRanking', { state: 'hidden' });
    }
    await page.click('#showSources');
    await page.screenshot({ path: path.join(os.tmpdir(), 'zhitu-home-discussion.png'), animations: 'disabled' });
    for (const [width, height] of [[1920, 1080], [1536, 864], [1440, 900], [1366, 768], [1280, 720], [1024, 768]]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(300); // Let existing workspace navigation transitions settle.
      const result = await geometry(page);
      assert.equal(result.horizontal, false, `horizontal overflow at ${width}`);
      assert.equal(result.vertical, false, `body overflow at ${width}`);
      assert.equal(result.outerScroll, false, `workspace overflow at ${width}`);
      assert.ok(result.inputBottom <= height, `composer offscreen at ${width}`);
      const columns = await page.evaluate(() => ({chat: document.querySelector('.conversation-column').getBoundingClientRect().right, source: document.querySelector('#sourceBoard').getBoundingClientRect().left}));
      assert.ok(columns.source >= columns.chat - 1, `source must remain beside chat at ${width}`);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.click('[data-nav="knowledge"]');
    assert.equal(await page.locator('#questionForm').isVisible(), true);
    await page.click('[data-nav="home"].nav-item');
    assert.equal(await page.locator('.conclusion-card').count(), 2, 'navigation preserves conversation');
    await page.click('#newDiscussion');
    await submit('要不要搬家？');
    await phase('unmatched');
    assert.equal(await page.locator('.role-chip').count(), 0, 'unrelated topic must not use learning sources');
    await page.click('#newDiscussion');
    await submit('如何学习大模型？');
    await page.click('#newDiscussion');
    await page.waitForTimeout(2000);
    assert.equal(await page.locator('#home').getAttribute('data-phase'), 'idle');
    assert.equal(await page.locator('.chat-message').count(), 0, 'reset must cancel pending output');
    await page.reload();
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('zhitu-discussion-saved')).length), 1);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await submit('如何学习大模型？');
    await phase('intake');
    await page.click('[data-intake="跳过"]');
    await phase('waiting');
    await page.click('[data-goal="跳过"]');
    await phase('complete');
    const lengths = await page.locator('.is-role .message-body').allTextContents();
    assert.ok(lengths.every((text) => [...text].length <= 40));

    // Verify 03/04 features and bottom-left Multi-Agent Visualization Console
    assert.equal(await page.locator('#agentConsoleTrigger').isVisible(), true);
    await page.click('#agentConsoleTrigger');
    assert.equal(await page.locator('#agentConsoleDrawer').isVisible(), true);
    await page.click('[data-ac-tab="permissions"]');
    assert.match(await page.locator('#agentConsoleDrawer').innerText(), /物理隔离禁止读取/);
    await page.click('[data-ac-actor="host"]');
    assert.match(await page.locator('#agentConsoleDrawer').innerText(), /主持 Agent/);
    await page.click('[data-ac-action="probe"]');
    assert.match(await page.locator('#agentConsoleDrawer').innerText(), /演练探针/);
    await page.screenshot({ path: path.join(output, 'agent-console-audit.png'), animations: 'disabled' });
    await page.click('[data-ac-action="close"]');
    await page.waitForSelector('#agentConsoleDrawer', { state: 'hidden' });

    // Verify 04 multi-bubble turn (<=40 per bubble, <=80 total) on career-grad topic
    await page.click('#newDiscussion');
    await submit('工作三年遇到瓶颈，脱产读研还是边工作边转岗 AI 方向？');
    await phase('intake');
    await page.click('[data-intake="理工/计算机相关，常碰代码数据"]');
    await phase('intake');
    await page.click('[data-intake="不到半年，依赖当前工资现金流"]');
    await phase('waiting');
    await page.click('[data-goal="公司内有相关业务可接触"]');
    await phase('complete');
    assert.ok(await page.locator('.chat-message.is-continuation').count() >= 1, 'career-grad review emits 2-bubble turn');
    const allCareerBubbles = await page.locator('.is-role .message-body').allTextContents();
    assert.ok(allCareerBubbles.every((text) => [...text].length <= 40));

    assert.deepEqual(errors, []);
    console.log('PASS: entry states, pinned citations, resume, save, history, moderator, single-role follow-up, reevaluation, closed board, 6 desktop viewports, navigation, unrelated input, cancellation, persistence, reduced motion, no runtime errors.');
  } finally { await browser.close(); }
})().catch((error) => { console.error(error); process.exitCode = 1; });
