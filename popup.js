let currentTabId = null;

function sanitizeFilename(title) {
  let name = (title || "Kick_Stream")
    .normalize("NFC")
    .replace(/\u00a0/g, " ")
    .replace(/[<>:"/\\|?*]/g, "")
    .replace(/[\x00-\x1F]/g, "")
    .replace(/\s+/g, "_")
    .replace(/[. ]+$/g, "")
    .replace(/_+/g, "_")
    .trim()
    .slice(0, 120);

  if (!name) name = "Kick_Stream";

  if (/^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(\.|$)/i.test(name)) {
    name = "_" + name;
  }

  return name;
}

function quotePowerShell(value) {
  return "'" + value.replace(/'/g, "''") + "'";
}

function generateCommand(item, index, total) {
  let filename = sanitizeFilename(item.title);

  if (total > 1) {
    filename += `_${index + 1}`;
  }

  filename += ".mp4";

  const ytDlpPath = "C:\\Users\\Admin\\Documents\\yt-dlp.exe";
  const outputPath = `C:\\Users\\Admin\\Documents\\${filename}`;

  return `& '${ytDlpPath}' -f 'bestvideo[height<=720]+bestaudio/best[height<=720]' --remux-video mp4 -o '${outputPath}' ${quotePowerShell(item.url)}`;
}

function renderDetection(item) {
  const card = document.createElement("div");
  card.className = "detection";

  const title = document.createElement("strong");
  title.textContent = item.title;

  const type = document.createElement("span");
  type.className = item.type === "master" ? "master" : "playlist";
  type.textContent = item.type.toUpperCase();

  const url = document.createElement("small");
  url.textContent = item.url;

  const copy = document.createElement("button");
  copy.className = "copy-button";
  copy.textContent = "Copy PowerShell command";

  copy.addEventListener("click", async () => {
    const command = generateCommand(item, 0, 1);

    await navigator.clipboard.writeText(command);

    copy.textContent = "Copied!";
  });

  card.append(title, type, url, copy);

  return card;
}

async function loadData() {
  const [tab] = await chrome.tabs.query({
    active: true,
    currentWindow: true
  });

  currentTabId = tab?.id ?? null;

  const data = await chrome.storage.local.get("history");
  const history = data.history || [];

  const current = history.filter(item =>
    item.tabId === currentTabId
  );

  const masters = current.filter(item =>
    item.type === "master"
  );

  document.getElementById("count").textContent = current.length;
  document.getElementById("masterCount").textContent = masters.length;

  const detections = document.getElementById("detections");
  const recentHistory = document.getElementById("history");

  detections.replaceChildren();
  recentHistory.replaceChildren();

  if (!current.length) {
    detections.innerHTML =
      '<div class="empty">No HLS URLs detected yet. Start playing a Kick stream.</div>';
  } else {
    current.forEach(item => {
      detections.appendChild(renderDetection(item));
    });
  }

  history.slice(0, 10).forEach(item => {
    const row = document.createElement("div");
    row.className = "detection";

    const title = document.createElement("strong");
    title.textContent = item.title;

    const date = document.createElement("small");
    date.textContent = new Date(item.timestamp).toLocaleString();

    row.append(title, date);
    recentHistory.appendChild(row);
  });
}

document.getElementById("copyAll").addEventListener("click", async () => {
  const data = await chrome.storage.local.get("history");

  const current = (data.history || []).filter(item =>
    item.tabId === currentTabId
  );

  if (!current.length) return;

  // Prefer master playlists when available.
  const masters = current.filter(item => item.type === "master");

  const selected = masters.length ? masters : current;

  const commands = selected.map((item, index) =>
    generateCommand(item, index, selected.length)
  );

  await navigator.clipboard.writeText(commands.join(" ; "));

  document.getElementById("copyAll").textContent = "Copied!";
});

document.getElementById("refresh").addEventListener("click", loadData);

document.getElementById("clearHistory").addEventListener("click", async () => {
  if (!confirm("Delete all detection history?")) return;

  await chrome.storage.local.set({ history: [] });

  await loadData();
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.history) {
    loadData();
  }
});

loadData();
