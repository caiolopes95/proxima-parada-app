import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export async function browserSession() {
  const workspace = path.resolve(fileURLToPath(new URL('../../', import.meta.url)));
  const root = path.join(workspace, 'tests/.tmp'); await mkdir(root, { recursive: true });
  const profile = await mkdtemp(path.join(root, 'product-cart-browser-'));
  const process = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', [
    '--headless=new', '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1',
    `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions',
    '--disable-sync', '--disable-background-networking', 'about:blank',
  ], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
  let socket;
  const listeners = new Set();
  const exceptions = [];
  const close = async () => {
    socket?.close(); process.kill();
    await new Promise(resolve => { if (process.exitCode !== null) resolve(); else {
      process.once('exit', resolve); setTimeout(resolve, 3000);
    } });
    assert.ok(path.resolve(profile).startsWith(path.resolve(root) + path.sep));
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch(() => {});
  };
  try {
    const endpoint = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Chrome startup timeout')), 15000);
      process.once('error', reject);
      process.stderr.on('data', chunk => { const match = String(chunk).match(/DevTools listening on (ws:\/\/[^\s]+)/);
        if (match) { clearTimeout(timer); resolve(match[1]); } });
    });
    socket = new WebSocket(endpoint);
    await new Promise((resolve, reject) => { socket.addEventListener('open', resolve); socket.addEventListener('error', reject); });
    let sequence = 0; const pending = new Map();
    socket.addEventListener('message', event => {
      const message = JSON.parse(String(event.data));
      if (message.id && pending.has(message.id)) {
        const request = pending.get(message.id); pending.delete(message.id); clearTimeout(request.timer);
        if (message.error) request.reject(new Error(message.error.message)); else request.resolve(message.result);
      }
      if (message.method === 'Runtime.exceptionThrown') exceptions.push(message.params.exceptionDetails.text);
      if (message.method) listeners.forEach(listener => listener(message));
    });
    const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
      const id = ++sequence;
      const timer = setTimeout(() => { pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); }, 15000);
      pending.set(id, { resolve, reject, timer });
      socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
    async function tab() {
      const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
      const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
      const cdp = (method, params) => send(method, params, sessionId);
      await cdp('Runtime.enable'); await cdp('Page.enable');
      const evaluate = async expression => {
        const value = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
        if (value.exceptionDetails) throw new Error('Browser evaluation failed'); return value.result.value;
      };
      const wait = async expression => {
        const deadline = Date.now() + 15000;
        while (Date.now() < deadline) {
          if (await evaluate(expression)) return;
          await new Promise(resolve => setTimeout(resolve, 100));
        }
        throw new Error('Browser condition was not met; evaluation details omitted.');
      };
      return { cdp, evaluate, wait, sessionId,
        async navigate(hash) { await cdp('Page.navigate', { url: `http://localhost:5173/${hash}` }); },
        async screenshot(name) {
          await cdp('Page.bringToFront');
          const image = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
          await writeFile(path.join(workspace, 'tests/evidence', name), Buffer.from(image.data, 'base64'));
        } };
    }
    return { tab, send, exceptions, close, workspace, onEvent(listener) { listeners.add(listener); return () => listeners.delete(listener); } };
  } catch (error) { await close(); throw error; }
}
