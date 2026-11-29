const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.BROWSER_PATH });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.addInitScript(() => {
    window.typeSamples = [];
    new MutationObserver(records => records.forEach(record => {
      const el = record.target;
      if (el.nodeType !== 1 || !el.matches('.chat-message .message-body')) return;
      const message = el.closest('.chat-message');
      window.typeSamples.push({ speaker: message.dataset.speaker, text: el.textContent, time: performance.now(), id: [...message.parentElement.children].indexOf(message) });
    })).observe(document, { childList: true, subtree: true });
  });
  const output = path.join(__dirname, 'output');
  fs.mkdirSync(output, { recursive: true });
  const geometry = async () => {
    const g = await page.evaluate(() => ({ body: document.body.scrollHeight <= innerHeight, horizontal: document.documentElement.scrollWidth <= innerWidth, main: document.querySelector('#workspaceMain').scrollHeight <= document.querySelector('#workspaceMain').clientHeight, composer: document.querySelector('#discussionForm').getBoundingClientRect().bottom <= innerHeight }));
    assert.ok(Object.values(g).every(Boolean), JSON.stringify(g));
  };
  try {
    await page.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
    await page.fill('#discussionInput', '工作三年遇到瓶颈，脱产读研还是边工作边转岗 AI 方向？');
    await page.click('#sendDiscussion');
    await page.waitForSelector('#home[data-phase="awaiting-start"]', { timeout: 20000 });
    await page.click('#kanshanStartDebateBtn');
    await page.waitForSelector('.is-host[data-typing="true"]');
    const firstLength = await page.locator('.is-host .message-body').last().innerText();
    await page.waitForTimeout(180);
    assert.ok((await page.locator('.is-host .message-body').last().innerText()).length > firstLength.length);
    await page.waitForSelector('#discussionForm .answer-card:not([hidden])');
    assert.equal(await page.locator('#chatMessages [data-intake]').count(), 0);
    assert.equal(await page.locator('.is-host .message-body').last().evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(237, 240, 243)');
    const question = await page.locator('#answerQuestion').innerText();
    await page.click('#sendDiscussion');
    assert.equal(await page.locator('#answerQuestion').innerText(), question);
    await page.locator('.answer-option').first().click();
    assert.equal(await page.locator('.answer-option[aria-checked="true"]').count(), 1);
    assert.equal(await page.locator('#answerQuestion').innerText(), question);
    assert.equal(await page.locator('.is-user').count(), 1);
    for (const [width, height] of [[1440, 900], [1280, 720]]) {
      await page.setViewportSize({ width, height }); await geometry();
      await page.screenshot({ path: path.join(output, `answer-card-${width}x${height}.png`) });
    }
    const selected = await page.locator('.answer-option[aria-checked="true"]').innerText();
    await page.click('#sendDiscussion');
    await page.waitForFunction(q => document.querySelector('#answerQuestion')?.textContent !== q && document.querySelector('.answer-card:not([hidden])'), question);
    assert.ok(selected.includes(await page.locator('.is-user .message-body').last().innerText()));
    const custom = '储蓄可覆盖两年，当前工资也可以保留';
    await page.locator('.answer-option').first().click();
    await page.fill('#discussionInput', custom);
    await page.click('#sendDiscussion');
    assert.equal(await page.locator('.is-user .message-body').last().innerText(), custom);
    await page.waitForFunction(() => document.querySelectorAll('.is-role[data-typing="false"]').length >= 2, null, { timeout: 30000 });
    assert.equal(await page.locator('.message-name small').count(), 0);
    assert.equal(await page.locator('.chat-message:not(:has(.message-avatar))').count(), 0);
    const bubbles = await page.locator('.is-role').evaluateAll(nodes => nodes.slice(0, 2).map(node => {
      const body = node.querySelector('.message-body'); const citation = node.querySelector('.citation-button');
      const b = body.getBoundingClientRect(), c = citation.getBoundingClientRect();
      return { speaker: node.dataset.speaker, color: getComputedStyle(body).backgroundColor, right: c.left >= b.right, sameRow: c.top < b.bottom && c.bottom > b.top };
    }));
    for (const b of bubbles) {
      assert.ok(b.right && b.sameRow, JSON.stringify(b));
      assert.equal(b.color, b.speaker === 'degree' ? 'rgb(255, 240, 229)' : 'rgb(234, 244, 255)');
    }
    for (const [width, height] of [[1440, 900], [1280, 720]]) {
      await page.setViewportSize({ width, height }); await geometry();
      await page.screenshot({ path: path.join(output, `chat-bubbles-${width}x${height}.png`) });
    }
    const timing = await page.evaluate(() => {
      const result = {};
      for (const kind of ['host', 'onjob', 'degree']) {
        const items = typeSamples.filter(s => s.speaker === kind && s.text.length > 0);
        const deltas = items.slice(1).filter((s, i) => s.id === items[i].id && s.text.length - items[i].text.length === 2).map((s, i) => s.time - items[items.indexOf(s) - 1].time).filter(d => d < 200).sort((a,b) => a-b);
        if (deltas.length) result[kind] = deltas[Math.floor(deltas.length / 2)];
      }
      return result;
    });
    assert.ok(timing.host >= 25 && timing.host < 65, JSON.stringify(timing));
    assert.ok(timing.onjob >= 60 && timing.onjob < 115, JSON.stringify(timing));
    await page.waitForSelector('.chat-message[data-typing="true"]', { timeout: 20000 });
    await page.click('#newDiscussion');
    await page.waitForTimeout(600);
    assert.equal(await page.locator('.chat-message').count(), 0);
    assert.equal(await page.locator('#home').getAttribute('data-phase'), 'idle');
    assert.deepEqual(errors, []);
    console.log('PASS: typing, host gray, select/send/custom answers, avatars/names, colored bubbles/right citations, reset cancellation, 1440/1280 no overflow; measured ms per 2 chars:', JSON.stringify(timing));
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
