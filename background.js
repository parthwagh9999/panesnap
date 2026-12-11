// PaneSnap — Multi-Monitor WorkArea Window Engine
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getActiveWorkArea(win) {
  const displays = await chrome.system.display.getInfo();
  const cx = (win.left || 0) + (win.width || 800) / 2;
  const cy = (win.top || 0) + (win.height || 600) / 2;
  const match = displays.find((d) =>
    cx >= d.bounds.left && cx <= d.bounds.left + d.bounds.width &&
    cy >= d.bounds.top && cy <= d.bounds.top + d.bounds.height
  ) || displays.find((d) => d.isPrimary) || displays[0];
  return match.workArea;
}

async function setNormalBounds(win, left, top, width, height) {
  const target = {
    left: Math.round(left),
    top: Math.round(top),
    width: Math.round(width),
    height: Math.round(height)
  };
  if (win.state && win.state !== "normal") {
    await chrome.windows.update(win.id, { state: "normal" }).catch(() => {});
    await sleep(120);
  }
  await chrome.windows.update(win.id, target).catch(() => {});
  let updated = await chrome.windows.get(win.id).catch(() => null);
  // Verify and retry once if OS animation delayed bounds application
  if (updated && (Math.abs(updated.width - target.width) > 40 || Math.abs(updated.left - target.left) > 40)) {
    await sleep(100);
    await chrome.windows.update(win.id, target).catch(() => {});
    updated = await chrome.windows.get(win.id).catch(() => updated);
  }
  return updated;
}

async function savePreBoundsIfNeeded(win) {
  const { psPreBounds } = await chrome.storage.session.get("psPreBounds");
  if (!psPreBounds || psPreBounds.windowId !== win.id) {
    await chrome.storage.session.set({
      psPreBounds: {
        windowId: win.id,
        state: win.state || "normal",
        left: win.left,
        top: win.top,
        width: win.width,
        height: win.height
      }
    });
  }
}

async function restoreWindowBounds(winId, bounds) {
  if (!bounds) return null;
  if (bounds.state === "maximized" || bounds.state === "fullscreen") {
    return await chrome.windows.update(winId, { state: bounds.state, focused: true }).catch(() => null);
  }
  const win = await chrome.windows.get(winId).catch(() => null);
  if (!win) return null;
  return await setNormalBounds(win, bounds.left, bounds.top, bounds.width, bounds.height);
}

chrome.runtime.onMessage.addListener((msg, _s, sendResponse) => {
  (async () => {
    try {
      const win = await chrome.windows.getLastFocused({ populate: true, windowTypes: ["normal"] }).catch(() => null)
        || await chrome.windows.getCurrent({ populate: true });
      if (!win) {
        sendResponse({ ok: false, error: "No browser window found" });
        return;
      }

      if (msg.type === "GET_INFO") {
        const { psPreBounds, psPair } = await chrome.storage.session.get(["psPreBounds", "psPair"]);
        sendResponse({
          ok: true,
          width: win.width,
          height: win.height,
          state: win.state,
          hasPreBounds: Boolean(psPreBounds),
          hasPair: Boolean(psPair?.pairIds?.length)
        });
        return;
      }

      const wa = await getActiveWorkArea(win);

      if (msg.type === "SPLIT") {
        await savePreBoundsIfNeeded(win);
        const ratio = msg.ratio || 0.5;
        const tabs = (win.tabs || []).filter((t) => !t.url?.startsWith("chrome-extension://"));
        const activeIdx = tabs.findIndex((t) => t.active);
        // Keep active tab in primary Left/Top pane; move an adjacent secondary tab to Right/Bottom pane
        let secondaryTab = null;
        if (tabs.length > 1) {
          secondaryTab = tabs[activeIdx + 1] || tabs[activeIdx - 1] || tabs.find((t) => !t.active);
        }

        const w1 = Math.round(wa.width * ratio);
        const w2 = wa.width - w1;
        const h1 = Math.round(wa.height * 0.5);
        const h2 = wa.height - h1;

        const pane1 = msg.vertical
          ? { left: wa.left, top: wa.top, width: wa.width, height: h1 }
          : { left: wa.left, top: wa.top, width: w1, height: wa.height };
        const pane2 = msg.vertical
          ? { left: wa.left, top: wa.top + h1, width: wa.width, height: h2 }
          : { left: wa.left + w1, top: wa.top, width: w2, height: wa.height };

        const updatedPrimary = await setNormalBounds(win, pane1.left, pane1.top, pane1.width, pane1.height);
        const createOpts = {
          left: Math.round(pane2.left),
          top: Math.round(pane2.top),
          width: Math.round(pane2.width),
          height: Math.round(pane2.height)
        };
        if (secondaryTab) createOpts.tabId = secondaryTab.id;
        const nw = await chrome.windows.create(createOpts);
        await chrome.windows.update(win.id, { focused: true }).catch(() => {});

        await chrome.storage.session.set({
          psPair: { primaryId: win.id, pairIds: [win.id, nw.id] }
        });
        sendResponse({
          ok: true,
          width: updatedPrimary?.width || pane1.width,
          height: updatedPrimary?.height || pane1.height,
          movedSecondary: Boolean(secondaryTab)
        });
      } else if (msg.type === "MERGE_PAIR") {
        const { psPair, psPreBounds } = await chrome.storage.session.get(["psPair", "psPreBounds"]);
        const allWins = await chrome.windows.getAll({ populate: true, windowTypes: ["normal"] });
        const byId = new Map(allWins.map((w) => [w.id, w]));

        if (!psPair?.pairIds?.length) {
          sendResponse({ ok: false, error: "No active split pair to merge" });
          return;
        }
        const primary = byId.get(psPair.primaryId) || byId.get(psPair.pairIds[0]) || win;
        const secondaryIds = psPair.pairIds.filter((id) => id !== primary.id && byId.has(id));
        if (!secondaryIds.length) {
          await chrome.storage.session.remove("psPair");
          sendResponse({ ok: false, error: "Paired window is already closed" });
          return;
        }
        for (const sid of secondaryIds) {
          const sw = byId.get(sid);
          const tabIds = (sw?.tabs || []).map((t) => t.id);
          if (tabIds.length) {
            await chrome.tabs.move(tabIds, { windowId: primary.id, index: -1 }).catch(() => {});
          }
        }
        await chrome.storage.session.remove("psPair");
        const restored = psPreBounds && psPreBounds.windowId === primary.id
          ? await restoreWindowBounds(primary.id, psPreBounds)
          : await chrome.windows.update(primary.id, { state: "maximized", focused: true }).catch(() => null);
        sendResponse({ ok: true, width: restored?.width, height: restored?.height });
      } else if (msg.type === "MERGE_ALL") {
        const wins = await chrome.windows.getAll({ populate: true, windowTypes: ["normal"] });
        const target = wins.find((w) => w.id === win.id) || wins[0];
        if (target) {
          for (const w of wins) {
            if (w.id === target.id) continue;
            const ids = (w.tabs || []).map((t) => t.id);
            if (ids.length) await chrome.tabs.move(ids, { windowId: target.id, index: -1 }).catch(() => {});
          }
          await chrome.storage.session.remove("psPair");
          const maxWin = await chrome.windows.update(target.id, { state: "maximized", focused: true }).catch(() => null);
          sendResponse({ ok: true, width: maxWin?.width, height: maxWin?.height });
          return;
        }
        sendResponse({ ok: false, error: "No windows to merge" });
      } else if (msg.type === "RESIZE") {
        await savePreBoundsIfNeeded(win);
        const reqW = Math.min(msg.w, wa.width);
        const reqH = Math.min(msg.h, wa.height);
        const left = wa.left + Math.round((wa.width - reqW) / 2);
        const top = wa.top + Math.round((wa.height - reqH) / 2);
        const updated = await setNormalBounds(win, left, top, reqW, reqH);
        const actualW = updated?.width || reqW;
        const actualH = updated?.height || reqH;
        sendResponse({
          ok: true,
          requestedW: reqW,
          requestedH: reqH,
          width: actualW,
          height: actualH,
          osClamped: actualW > reqW + 15
        });
      } else if (msg.type === "COMPACT_POPUP") {
        const tabs = win.tabs || [];
        const activeTab = tabs.find((t) => t.active) || tabs[0];
        const url = activeTab?.url && /^https?:/i.test(activeTab.url) ? activeTab.url : undefined;
        const reqW = Math.min(msg.w || 390, wa.width);
        const reqH = Math.min(msg.h || 844, wa.height);
        const nw = await chrome.windows.create({
          url,
          type: "popup",
          left: Math.round(wa.left + (wa.width - reqW) / 2),
          top: Math.round(wa.top + (wa.height - reqH) / 2),
          width: Math.round(reqW),
          height: Math.round(reqH)
        });
        sendResponse({ ok: true, width: nw?.width || reqW, height: nw?.height || reqH });
      } else if (msg.type === "RESTORE") {
        const { psPreBounds } = await chrome.storage.session.get("psPreBounds");
        if (!psPreBounds) {
          sendResponse({ ok: false, error: "No saved window bounds to restore" });
          return;
        }
        const restored = await restoreWindowBounds(psPreBounds.windowId, psPreBounds);
        await chrome.storage.session.remove("psPreBounds");
        sendResponse({
          ok: Boolean(restored),
          width: restored?.width || psPreBounds.width,
          height: restored?.height || psPreBounds.height,
          error: restored ? undefined : "Original window was closed"
        });
      }
    } catch (err) {
      sendResponse({ ok: false, error: err?.message || "Window operation failed" });
    }
  })();
  return true;
});
