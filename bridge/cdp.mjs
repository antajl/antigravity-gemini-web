import { sleep } from "./config.mjs";

export async function listCdpTargets(port, timeoutMs = 2000) {
  const res = await fetch(`http://127.0.0.1:${port}/json/list`, {
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`CDP HTTP ${res.status}`);
  const data = await res.json();
  return Array.isArray(data) ? data : [];
}

export async function withCdpSocket(wsUrl, fn, timeoutMs = 15000) {
  const ws = new WebSocket(wsUrl);
  let seq = 0;
  const pending = new Map();
  let closed = false;

  const rejectAll = (err) => {
    for (const { reject, timer } of pending.values()) {
      clearTimeout(timer);
      reject(err);
    }
    pending.clear();
  };

  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("CDP connect timeout")), Math.min(timeoutMs, 8000));
    ws.addEventListener("open", () => {
      clearTimeout(t);
      resolve();
    });
    ws.addEventListener("error", () => {
      clearTimeout(t);
      reject(new Error("CDP WebSocket error"));
    });
  });

  ws.addEventListener("message", (ev) => {
    let msg;
    try {
      msg = JSON.parse(String(ev.data));
    } catch {
      return;
    }
    if (!msg.id || !pending.has(msg.id)) return;
    const entry = pending.get(msg.id);
    pending.delete(msg.id);
    clearTimeout(entry.timer);
    if (msg.error) entry.reject(new Error(msg.error.message || "CDP error"));
    else entry.resolve(msg.result);
  });

  ws.addEventListener("close", () => {
    closed = true;
    rejectAll(new Error("CDP WebSocket closed"));
  });

  const send = (method, params = {}, callTimeoutMs = timeoutMs) =>
    new Promise((resolve, reject) => {
      if (closed) {
        reject(new Error("CDP WebSocket closed"));
        return;
      }
      const id = ++seq;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`CDP timeout: ${method}`));
      }, callTimeoutMs);
      pending.set(id, { resolve, reject, timer });
      ws.send(JSON.stringify({ id, method, params }));
    });

  try {
    return await fn(send);
  } finally {
    closed = true;
    rejectAll(new Error("CDP session closed"));
    try {
      ws.close();
    } catch {
      // ignore
    }
  }
}

export async function evalJs(send, expression, opts = {}) {
  const res = await send(
    "Runtime.evaluate",
    {
      expression,
      returnByValue: opts.returnByValue !== false,
      awaitPromise: Boolean(opts.awaitPromise),
    },
    opts.timeoutMs || 15000
  );
  if (res?.exceptionDetails) {
    const desc = res.exceptionDetails.exception?.description || res.exceptionDetails.text || "JS error";
    throw new Error(desc);
  }
  return res?.result?.value;
}

export async function realClick(send, x, y) {
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
  await sleep(25);
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
  await sleep(35);
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
}

export async function pressKey(send, key, code, vk, modifiers = 0) {
  await send("Input.dispatchKeyEvent", {
    type: "keyDown",
    key,
    code,
    windowsVirtualKeyCode: vk,
    nativeVirtualKeyCode: vk,
    modifiers,
  });
  await sleep(15);
  await send("Input.dispatchKeyEvent", {
    type: "keyUp",
    key,
    code,
    windowsVirtualKeyCode: vk,
    nativeVirtualKeyCode: vk,
    modifiers,
  });
}

export async function setFocus(send, enabled = true) {
  await send("Emulation.setFocusEmulationEnabled", { enabled }).catch(() => {});
}

export async function setFileInputFiles(send, selector, filePaths) {
  if (!Array.isArray(filePaths) || !filePaths.length) return false;
  const doc = await send("DOM.getDocument", { depth: 1 });
  const rootId = doc?.root?.nodeId;
  if (!rootId) return false;
  const q = await send("DOM.querySelector", { nodeId: rootId, selector });
  if (!q?.nodeId) return false;
  await send("DOM.setFileInputFiles", { nodeId: q.nodeId, files: filePaths });
  return true;
}
