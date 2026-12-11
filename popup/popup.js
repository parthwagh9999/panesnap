const $ = (id) => document.getElementById(id);

function showNote(text, warn = false) {
  const el = $("statusNote");
  el.textContent = text;
  el.className = "status-note" + (warn ? " warn" : "");
  el.style.display = "block";
}

async function refreshWinInfo() {
  const res = await chrome.runtime.sendMessage({ type: "GET_INFO" }).catch(() => null);
  if (res?.ok) {
    $("winDimPill").textContent = `${res.width} × ${res.height}`;
    $("restoreBtn").disabled = !res.hasPreBounds;
    $("mergePairBtn").disabled = !res.hasPair;
  }
}

document.querySelectorAll("[data-split]").forEach((b) => {
  b.addEventListener("click", async () => {
    const [ratio, vert] = b.dataset.split.split(",").map(Number);
    const res = await chrome.runtime.sendMessage({ type: "SPLIT", ratio, vertical: Boolean(vert) });
    await refreshWinInfo();
    if (res?.ok) {
      showNote(res.movedSecondary
        ? `Split active! Kept active tab in primary pane (${res.width}×${res.height}).`
        : `Split active! Opened companion pane (${res.width}×${res.height}).`);
    } else {
      showNote(res?.error || "Could not split window", true);
    }
  });
});

$("mergePairBtn").addEventListener("click", async () => {
  const res = await chrome.runtime.sendMessage({ type: "MERGE_PAIR" });
  await refreshWinInfo();
  if (res?.ok) {
    showNote("Merged split pair back into primary window.");
  } else {
    showNote(res?.error || "No active split pair", true);
  }
});

$("mergeAllBtn").addEventListener("click", async () => {
  const res = await chrome.runtime.sendMessage({ type: "MERGE_ALL" });
  await refreshWinInfo();
  if (res?.ok) {
    showNote("Merged all browser windows and maximized.");
  } else {
    showNote(res?.error || "Could not merge windows", true);
  }
});

$("restoreBtn").addEventListener("click", async () => {
  const res = await chrome.runtime.sendMessage({ type: "RESTORE" });
  await refreshWinInfo();
  if (res?.ok) {
    showNote(`Restored previous window (${res.width}×${res.height}).`);
  } else {
    showNote(res?.error || "Nothing to restore", true);
  }
});

document.querySelectorAll("[data-vp]").forEach((b) => {
  b.addEventListener("click", async () => {
    const [w, h] = b.dataset.vp.split(",").map(Number);
    const res = await chrome.runtime.sendMessage({ type: "RESIZE", w, h });
    await refreshWinInfo();
    if (!res?.ok) {
      showNote(res?.error || "Resize failed", true);
      return;
    }
    if (res.osClamped) {
      showNote(
        `Resized to ${res.width}×${res.height} (OS/Windows enforces ~500px minimum outer width on normal windows; use "Open Exact 390×844 Popup Preview" above for exact 390px).`,
        true
      );
    } else {
      showNote(`Resized window to ${res.width}×${res.height}.`);
    }
  });
});

$("mobilePopupBtn").addEventListener("click", async () => {
  const res = await chrome.runtime.sendMessage({ type: "COMPACT_POPUP", w: 390, h: 844 });
  if (res?.ok) {
    showNote(`Opened compact popup preview (${res.width}×${res.height}).`);
  } else {
    showNote(res?.error || "Could not open compact preview", true);
  }
});

refreshWinInfo();
