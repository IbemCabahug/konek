import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { access, mkdtemp, readFile, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';

// --preview serves the current dist on an ephemeral loopback port and closes it on exit.
// node validation/explorer-walk.mjs --preview validation/explorer-world5.json
// node validation/explorer-walk.mjs --preview --all   (D20 through D50 in one session)
if (process.argv[2] === '--preview') {
  const { preview } = await import('vite');
  const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } });
  try {
    const address = server.httpServer.address();
    assert(address && typeof address === 'object');
    await walkthrough('http://127.0.0.1:' + address.port, process.argv[3]);
  } finally {
    await new Promise((resolve) => server.httpServer.close(resolve));
  }
} else {
  await walkthrough(process.argv[2], process.argv[3]);
}

// Run against a production preview. Pass a JSON array of mission cases to also walk a new world.
// node validation/explorer-walk.mjs http://127.0.0.1:4173 path/to/cases.json
// Case fields are id, guided (ordered action IDs), independent (ordered action IDs), correct,
// and optional lab (e.g. "L05") to follow the course bridge before the final reload.
async function walkthrough(url, caseFile) {
  assert(url, 'Pass the local production preview URL');
  assert(['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname), 'Use a loopback preview');
  const cases = [];
  if (caseFile === '--all') {
    for (let world = 5; world <= 10; world++) {
      const file = new URL('./explorer-world' + world + '.json', import.meta.url);
      cases.push(...JSON.parse(await readFile(file, 'utf8')));
    }
    assert.deepEqual(cases.map(({ id }) => id), Array.from({ length: 30 }, (_, i) => 'D' + (21 + i)));
  } else if (caseFile) cases.push(...JSON.parse(await readFile(caseFile, 'utf8')));
  const preview = await fetch(url, { signal: AbortSignal.timeout(10000) });
  assert(preview.ok, 'Production preview returned HTTP ' + preview.status);
  assert.match(await preview.text(), /KONEK/);

  async function until(description, check, timeout = 20000) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      const value = await check();
      if (value) return value;
      await pause(50);
    }
    throw Error('Timed out waiting for ' + description);
  }

  async function browserExecutable() {
    const paths = [
      process.env.KONEK_CHROME,
      'C:/Program Files/Google/Chrome/Application/chrome.exe',
      'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
      '/usr/bin/google-chrome',
      '/usr/bin/chromium',
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    ];
    for (const path of paths.filter(Boolean)) {
      if (
        await access(path).then(
          () => true,
          () => false,
        )
      )
        return path;
    }
    throw Error('Set KONEK_CHROME to an installed Chrome or Edge executable');
  }

  const executable = await browserExecutable();
  const profile = await mkdtemp(join(tmpdir(), 'konek-chrome-'));
  const chrome = spawn(
    executable,
    [
      '--headless=new',
      '--no-first-run',
      '--disable-background-networking',
      '--disable-default-apps',
      '--disable-extensions',
      '--disable-gpu',
      ...(process.env.KONEK_SINGLE_PROCESS === '1'
        ? ['--single-process', '--in-process-gpu', '--disable-software-rasterizer']
        : []),
      '--disable-sync',
      '--no-proxy-server',
      '--remote-debugging-port=0',
      '--user-data-dir=' + profile,
      url,
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  );
  let diagnostics = '';
  let launchError;
  chrome.stderr.on('data', (chunk) => {
    diagnostics = (diagnostics + chunk).slice(-2400);
  });
  chrome.on('error', (error) => {
    launchError = error;
  });
  let socket;
  let debugPage;
  try {
    const port = await until(
      'Chrome DevTools port',
      async () => {
        if (launchError) throw launchError;
        if (chrome.exitCode !== null) throw Error('Chrome exited with code ' + chrome.exitCode);
        const marker = await readFile(join(profile, 'DevToolsActivePort'), 'utf8').catch(() => '');
        return marker.split('\n')[0];
      },
      20000,
    );
    const target = await until('Chrome page target', async () => {
      const targets = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
      return targets.find((item) => item.type === 'page' && item.webSocketDebuggerUrl);
    });

    socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      socket.addEventListener('open', resolve, { once: true });
      socket.addEventListener('error', reject, { once: true });
    });
    const pending = new Map();
    const errors = [];
    let sequence = 0;
    socket.addEventListener('message', (event) => {
      const message = JSON.parse(event.data);
      if (message.method === 'Runtime.exceptionThrown') {
        errors.push(
          message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text,
        );
      }
      const request = pending.get(message.id);
      if (request) {
        pending.delete(message.id);
        if (message.error) request.reject(Error(message.error.message));
        else request.resolve(message.result);
      }
    });
    function cdp(method, params = {}) {
      return new Promise((resolve, reject) => {
        const id = ++sequence;
        const timeout = setTimeout(() => {
          pending.delete(id);
          reject(Error('Chrome did not respond to ' + method));
        }, 8000);
        pending.set(id, {
          resolve(value) {
            clearTimeout(timeout);
            resolve(value);
          },
          reject(error) {
            clearTimeout(timeout);
            reject(error);
          },
        });
        socket.send(JSON.stringify({ id, method, params }));
      });
    }
    async function evaluate(fn, ...args) {
      const result = await cdp('Runtime.evaluate', {
        expression: '(' + fn + ')(...' + JSON.stringify(args) + ')',
        returnByValue: true,
        awaitPromise: true,
      });
      if (result.exceptionDetails)
        throw Error(result.exceptionDetails.exception?.description ?? 'Page evaluation failed');
      return result.result.value;
    }
    debugPage = () =>
      evaluate(() => ({
        href: location.href,
        title: document.title,
        ready: document.readyState,
        heading: document.querySelector('h1')?.textContent,
        content: document.querySelector('main')?.innerText.slice(-3000),
      }));

    async function visible(selector, startsWith, action) {
      const el = Array.from(document.querySelectorAll(selector)).find(
        (element) =>
          element.getClientRects().length &&
          !element.matches(':disabled') &&
          (!startsWith || element.textContent.trim().startsWith(startsWith)),
      );
      if (!el) return false;
      if (action === 'click') {
        el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const box = el.getBoundingClientRect();
        const x = box.x + box.width / 2,
          y = box.y + box.height / 2;
        if (!el.isConnected || !el.contains(document.elementFromPoint(x, y))) return false;
        el.focus({ preventScroll: true });
        if (document.activeElement !== el) return false;
        el.click();
        return true;
      }
      return true;
    }
    const see = (selector, label) => until(label ?? selector, () => evaluate(visible, selector, label));
    async function click(selector, label) {
      await until(label ?? selector, () => evaluate(visible, selector, label, 'click'));
    }
    const button = (label) => click('button', label);
    const action = (id) => click('[data-action="' + id + '"]');
    const state = (title) => see('h2', title);
    const mission = (id) => see('.ex-card > small', 'Discover · ' + id);
    async function loadHome() {
      const before = await evaluate(() => performance.timeOrigin);
      await cdp('Page.reload');
      await until('a fresh Home document', async () => {
        try {
          return (await evaluate(() => performance.timeOrigin)) !== before;
        } catch (error) {
          if (error.message.includes('Cannot find context')) return false;
          throw error;
        }
      });
      await see('.ex-entry');
    }
    async function enter(mode) {
      await click('.ex-entry');
      await button(mode);
      await see('h1', 'Your missions');
      assert.equal(await evaluate(() => document.body.innerText.includes('Facilitator forms')), false);
    }
    async function start(id) {
      const world = 'World ' + Math.ceil(Number(id.slice(1)) / 5);
      if (await evaluate(visible, 'details:not([open]) > summary', world)) {
        await click('details:not([open]) > summary', world);
      }
      if (await evaluate(visible, 'button', 'Revisit ' + id)) await button('Revisit ' + id);
      else await button('Start ' + id);
      await mission(id);
    }
    async function viewport(width, height, largeText = false) {
      await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
      await evaluate((large) => {
        document.documentElement.style.fontSize = large ? '150%' : '';
      }, largeText);
      await until(width + 'px layout', () =>
        evaluate(
          (expected) => innerWidth === expected && document.documentElement.scrollWidth <= expected,
          width,
        ),
      );
    }
    async function checkKeyboard() {
      await cdp('Input.dispatchKeyEvent', {
        type: 'keyDown',
        key: 'Tab',
        code: 'Tab',
        windowsVirtualKeyCode: 9,
      });
      await cdp('Input.dispatchKeyEvent', {
        type: 'keyUp',
        key: 'Tab',
        code: 'Tab',
        windowsVirtualKeyCode: 9,
      });
      assert(
        await evaluate(() => {
          const element = document.activeElement;
          return (
            element.matches('button:focus-visible, summary:focus-visible, textarea:focus-visible') &&
            getComputedStyle(element).outlineStyle !== 'none'
          );
        }),
        'Tab reaches a visible focus target',
      );
    }
    async function importCode(record) {
      await evaluate((value) => {
        const field = document.querySelector('.ex-transfer textarea');
        const nativeSetter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
        nativeSetter.call(field, JSON.stringify({ format: 'konek-explorer-v1', skills: [value] }));
        field.dispatchEvent(new Event('input', { bubbles: true }));
      }, record);
      await button('Import missing missions');
    }
    async function solveD20() {
      await start('D20');
      await button('I’m not sure');
      await button('Test near and far');
      await see('.ex-scores li', 'Classroom switch');
      await until('D20 working control and failed far trip', () =>
        evaluate(
          () =>
            document.body.innerText.includes('Nearby trip · Reply') &&
            document.body.innerText.includes('Far trip · No reply'),
        ),
      );
      await click('[aria-label="Message experiment"] > button', 'Connect ');
      await button('Test near and far');
      await state('Which device carried the successful test');
      const router = await evaluate(() => {
        const answers = [
          ...document.querySelectorAll('[aria-label="Message experiment"] .ex-answers button'),
        ];
        return answers
          .find((button) => !['Classroom switch', 'Library switch'].includes(button.textContent.trim()))
          ?.textContent.trim();
      });
      assert(router);
      await button(router);
      await button('To check the repair and the connection that already worked.');
      await state('You figured it out!');
    }
    async function solve(setup, edits) {
      await action('test');
      for (const id of edits) await action(id);
      await action('test');
      await action('continue');
      await see('[aria-label="Your test record"] summary');
      if (setup.id === 'D50') {
        const record = '[aria-label="Your test record"]';
        const expectedCable = edits.includes('fix-PUB') ? 'Shared page' : 'Guest';
        await click(record + ' summary', 'With a loose cable');
        await see(record + ' li', 'Disconnected · ' + expectedCable);
        await click(record + ' summary', 'After the repair');
        await see(record + ' li', 'Reconnected · ' + expectedCable);
        await viewport(320, 640, true);
      }
      await click('[data-answer="' + setup.correct + '"]');
      await see('[aria-label="Your test record"] summary');
    }

    await cdp('Runtime.enable');
    await cdp('Page.enable');
    await cdp('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
    });
    await see('.ex-entry');
    await enter('On this device');
    await see('.ex-map > p', '0 of ');
    await click('.ex-transfer summary');
    const oldRecord = {
      missionId: 'D01',
      version: 1,
      discovered: 1,
      understood: 2,
      variation: 0,
      blocked: ['a'],
      last: 'a',
    };
    await importCode(oldRecord);
    await see('.ex-transfer [role="status"]', 'Imported progress for 1 mission');
    await importCode({ ...oldRecord, blocked: [], last: 'guided' });
    await see('.ex-transfer [role="status"]', 'These missions already have progress');
    await loadHome();
    await enter('On this device');
    await see('.ex-map > p', '1 of ');
    await click('.ex-transfer summary');
    await button('Copy my progress');
    await until('unchanged record with assistance flag after reload', () =>
      evaluate((expected) => {
        const textarea = document.querySelector('.ex-transfer textarea');
        if (!textarea?.value) return false;
        const actual = JSON.parse(textarea.value).skills[0];
        return actual.missionId === expected.missionId && actual.blocked[0] === 'a' && actual.last === 'a';
      }, oldRecord),
    );
    await button('‹ Home');
    await until('focus returned to Explorer on Home', () =>
      evaluate(() => document.activeElement.matches('.ex-entry')),
    );
    await enter('Guest practice');
    await see('.ex-map > p', '0 of ');
    await viewport(320, 640);
    await checkKeyboard();
    await viewport(360, 640, true);
    await viewport(640, 360, true);
    await viewport(360, 640);
    await solveD20();
    if (cases.length) {
      await button('Next · D21');
      await mission('D21');
      if (cases[0].id !== 'D21') {
        const previousWorld = Math.floor((Number(cases[0].id.slice(1)) - 1) / 5);
        const previous = JSON.parse(
          await readFile(new URL('./explorer-world' + previousWorld + '.json', import.meta.url), 'utf8'),
        ).at(-1);
        await button('All missions');
        await start(previous.id);
        await button('I’m not sure');
        await solve(previous, previous.guided);
        await button('Next · ' + cases[0].id);
      }
      for (const [index, setup] of cases.entries()) {
        if (index) await button('Next · ' + setup.id);
        await mission(setup.id);
        if (index === 0) {
          await button('Yes');
          await action('test');
          await action('test');
          await action('test');
          await see('.ex-focus-node', 'Try this');
          await button('Retry');
          await mission(setup.id);
        }
        await button('I’m not sure');
        await viewport(320, 640, true);
        await solve(setup, setup.guided);
        await state('You figured it out!');
        if (setup.id === 'D50') {
          await state('Your school passed the final test');
          await see('button', 'Back to the mission map');
          assert.equal(await evaluate(() => document.body.innerText.includes('D51')), false);
        }
        await see('button', 'Practice in ' + setup.lab);
        await button('Try it on your own');
        await see('.ex-card > small', 'Your turn · ' + setup.id);
        assert.equal(await evaluate(() => document.querySelector('[aria-label="Your test record"]') === null), true);
        await solve(setup, setup.independent);
        await state('You finished the challenge!');
        console.log('PASS ' + setup.id + ' guided and independent');
      }
      const last = cases.at(-1);
      if (last.id === 'D50') {
        await button('Back to the mission map');
        assert.equal(await evaluate(() => document.querySelectorAll('.ex-map article').length), 50);
        await start('D50');
        await button('I’m not sure');
        await solve(last, last.guided);
        await state('Your school passed the final test');
      }
      if (last.lab) {
        await button('Practice in ' + last.lab);
        await see('.lab-brief strong', last.lab + ':');
      }
    }
    await loadHome();
    await enter('Guest practice');
    await see('.ex-map > p', '0 of ');
    await button('‹ Home');
    await enter('On this device');
    await see('.ex-map > p', '1 of ');
    if (cases.length) {
      const first = cases[0];
      await start(first.id);
      await button('No');
      await solve(first, first.guided);
      await button('Try it on your own');
      await button('Show me');
      await until('assistance recorded', () => evaluate(() => !document.querySelector('aside button')));
      await button('Retry');
      await action('test');
      await see('.ex-focus-node', 'Try this');
      await loadHome();
      await enter('On this device');
      await see('.ex-map > p', '2 of ');
      await click('.ex-transfer summary');
      await button('Copy my progress');
      await until('saved progress and assistance for ' + first.id, () =>
        evaluate((id) => {
          const text = document.querySelector('.ex-transfer textarea')?.value;
          if (!text) return false;
          const record = JSON.parse(text).skills.find((r) => r.missionId === id);
          return (
            record?.understood !== undefined && record.applied === undefined && record.blocked.includes('a')
          );
        }, first.id),
      );
    }
    assert.deepEqual(errors, [], 'Unexpected JavaScript exceptions');
    console.log(
      'PASS Home, D20, duplicate import, preserved assistance flag, reload, guest isolation, focus and layout',
    );
  } catch (error) {
    if (debugPage) console.error('Last page:', await debugPage().catch(() => undefined));
    if (diagnostics) console.error(diagnostics);
    throw error;
  } finally {
    socket?.close();
    if (chrome.exitCode === null && chrome.pid) {
      const exited = new Promise((resolve) => chrome.once('exit', resolve));
      chrome.kill();
      await exited;
    }
    const resolvedProfile = await realpath(profile);
    if (
      dirname(resolvedProfile) === (await realpath(tmpdir())) &&
      basename(resolvedProfile).startsWith('konek-chrome-')
    ) {
      await rm(resolvedProfile, { recursive: true, force: true, maxRetries: 4, retryDelay: 200 }).catch(
        (error) => console.warn('Chrome profile cleanup: ' + error.message),
      );
    }
  }
}
