const DEFAULT_SETTINGS = {
  quality: "1080",
  source: "page",
  subtitles: "none",
  subLangs: "fr.*,en.*",
  updateYtDlp: false
};

const QUALITY_FORMATS = {
  best: "bestvideo+bestaudio/best",
  "1080": "bestvideo[height<=1080]+bestaudio/best[height<=1080]",
  "720": "bestvideo[height<=720]+bestaudio/best[height<=720]",
  "480": "bestvideo[height<=480]+bestaudio/best[height<=480]",
  "360": "bestvideo[height<=360]+bestaudio/best[height<=360]"
};

const SUBTITLE_HINTS = {
  none: "No subtitles will be downloaded.",
  embed: "Subtitles will be embedded in the MP4.",
  sidecar: "Subtitles will be saved as .srt files next to the video."
};

const YT_DLP_PATH = "C:\\Users\\Admin\\Documents\\yt-dlp.exe";
const OUTPUT_DIR = "C:\\Users\\Admin\\Documents";

// Kick serves HLS; parallel fragment downloads make VODs much faster.
const CONCURRENT_FRAGMENTS = 8;

const COPY_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
  'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<rect x="9" y="9" width="13" height="13" rx="2"></rect>' +
  '<path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>' +
  "</svg>";

const CHECK_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" ' +
  'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M20 6 9 17l-5-5"></path>' +
  "</svg>";

let currentTabId = null;
let settings = { ...DEFAULT_SETTINGS };

function el(tag, className, text) {
  const node = document.createElement(tag);

  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;

  return node;
}

function sanitizeFilename(title) {
  let name = (title || "Stream")
    .normalize("NFC")
    .replace(/\u00a0/g, " ")
    .replace(/[<>:"/\\|?*]/g, "")
    .replace(/[\x00-\x1F]/g, "")
    .replace(/\s+/g, "_")
    .replace(/[. ]+$/g, "")
    .replace(/_+/g, "_")
    .trim()
    .slice(0, 120);

  if (!name) name = "Stream";

  if (/^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(\.|$)/i.test(name)) {
    name = "_" + name;
  }

  return name;
}

function quotePowerShell(value) {
  return "'" + value.replace(/'/g, "''") + "'";
}

// Drop empty query params (e.g. subtitle-languages=) but keep
// signed params such as aws.sessionId that the CDN needs.
function cleanMasterUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);

    for (const key of [...parsed.searchParams.keys()]) {
      if (parsed.searchParams.get(key) === "") {
        parsed.searchParams.delete(key);
      }
    }

    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

function formatSelector() {
  return QUALITY_FORMATS[settings.quality] || QUALITY_FORMATS.best;
}

function subtitleArgs() {
  if (settings.subtitles === "none") return "";

  let args =
    " --write-subs --write-auto-subs --sub-langs " +
    quotePowerShell(settings.subLangs);

  if (settings.subtitles === "embed") {
    args += " --embed-subs";
  } else {
    args += " --convert-subs srt";
  }

  return args;
}

function buildCommand({ url, title, isYouTube = false, index = 0, total = 1 }) {
  let filename = sanitizeFilename(title);

  if (total > 1) filename += `_${index + 1}`;
  if (settings.quality !== "best") filename += `_${settings.quality}p`;

  filename += ".mp4";

  const outputPath = `${OUTPUT_DIR}\\${filename}`;
  const subtitles = isYouTube ? subtitleArgs() : "";
  const fragments = isYouTube ? "" : ` -N ${CONCURRENT_FRAGMENTS}`;

  // Always target the configured executable, never a bare `yt-dlp --update`:
  // a pip-installed yt-dlp earlier in PATH would otherwise be updated instead.
  const updatePrefix =
    !isYouTube && settings.updateYtDlp
      ? `${ytDlpUpdateCommand()} ; `
      : "";

  return (
    updatePrefix +
    `& ${quotePowerShell(YT_DLP_PATH)} -f ${quotePowerShell(formatSelector())}` +
    `${fragments} --remux-video mp4${subtitles} -o ${quotePowerShell(outputPath)} ` +
    quotePowerShell(url)
  );
}

function ytDlpUpdateCommand() {
  return `& ${quotePowerShell(YT_DLP_PATH)} -U`;
}

function kickPagePath(item) {
  const raw = item.pageUrl || "";

  try {
    return new URL(raw).pathname;
  } catch {
    return raw;
  }
}

function isKickVod(item) {
  return /\/videos\//i.test(kickPagePath(item));
}

function getYouTubeVideo(tab) {
  if (!tab?.url) return null;

  try {
    const parsed = new URL(tab.url);
    const host = parsed.hostname.replace(/^(www|m)\./, "");

    let id = null;

    if (host === "youtube.com" && parsed.pathname === "/watch") {
      id = parsed.searchParams.get("v");
    } else if (host === "youtu.be") {
      id = parsed.pathname.slice(1).split("/")[0];
    } else if (host === "youtube.com" && parsed.pathname.startsWith("/shorts/")) {
      id = parsed.pathname.split("/")[2];
    }

    if (!id) return null;

    const title = (tab.title || "YouTube video")
      .replace(/\s*-\s*YouTube$/i, "")
      .trim();

    return {
      id,
      title,
      url: `https://www.youtube.com/watch?v=${id}`
    };
  } catch {
    return null;
  }
}

function qualityLabel() {
  return settings.quality === "best" ? "best" : `${settings.quality}p`;
}

function subtitleLabel() {
  if (settings.subtitles === "embed") return "Subs embedded";
  if (settings.subtitles === "sidecar") return "Subs .srt";
  return "No subs";
}

function kickSourceUrl(item) {
  if (settings.source === "page" && item.pageUrl) {
    return item.pageUrl;
  }

  return cleanMasterUrl(item.url);
}

async function rememberYouTube(video, history) {
  const exists = history.some(item =>
    item.type === "youtube" &&
    item.url === video.url
  );

  if (exists) return history;

  history.unshift({
    id: crypto.randomUUID(),
    tabId: currentTabId,
    url: video.url,
    title: video.title,
    username: "YouTube",
    pageUrl: video.url,
    type: "youtube",
    platform: "youtube",
    timestamp: Date.now()
  });

  history = history.slice(0, 100);

  await chrome.storage.local.set({ history });

  return history;
}

async function copyText(command, button) {
  try {
    await navigator.clipboard.writeText(command);

    const label = button.querySelector("span");
    const original = label ? label.textContent : button.textContent;

    button.classList.add("copied");

    if (label) {
      label.textContent = "Copied!";
    } else {
      button.textContent = "Copied!";
    }

    setTimeout(() => {
      button.classList.remove("copied");

      if (label) {
        label.textContent = original;
      } else {
        button.textContent = original;
      }
    }, 1500);
  } catch (error) {
    console.error(error);
  }
}

function createCopyButton(command) {
  const button = el("button", "copy-button");
  button.innerHTML = `${COPY_ICON}<span>Copy command</span>`;
  button.addEventListener("click", () => copyText(command, button));

  return button;
}

function createDetectionCard({ title, badge, platform, chips, url, command }) {
  const card = el("article", "detection");

  const head = el("div", "detection-head");
  const titleNode = el("strong", "detection-title", title);
  titleNode.title = title;
  head.append(titleNode, badge);

  const meta = el("div", "meta");
  meta.append(el("span", `platform ${platform}`, platform === "youtube" ? "YouTube" : "Kick"));

  for (const chipText of chips) {
    meta.append(el("span", "chip", chipText));
  }

  const urlNode = el("div", "url", url);
  urlNode.title = url;

  card.append(head, meta, urlNode, createCopyButton(command));

  return card;
}

function renderYouTube(video) {
  const chips = [qualityLabel()];
  if (settings.subtitles !== "none") {
    chips.push(subtitleLabel());
  }

  return createDetectionCard({
    title: video.title,
    badge: el("span", "badge youtube", "YOUTUBE"),
    platform: "youtube",
    chips,
    url: video.url,
    command: buildCommand({
      url: video.url,
      title: video.title,
      isYouTube: true
    })
  });
}

function renderDetection(item) {
  const source = kickSourceUrl(item);
  const type =
    item.type === "master"
      ? "master"
      : item.type === "youtube"
        ? "youtube"
        : "playlist";

  const chips = [qualityLabel()];
  if (isKickVod(item)) chips.push("VOD");

  return createDetectionCard({
    title: item.title,
    badge: el("span", `badge ${type}`, type.toUpperCase()),
    platform: item.platform === "youtube" ? "youtube" : "kick",
    chips,
    url: source,
    command: buildCommand({
      url: source,
      title: item.title
    })
  });
}

function renderHistoryItem(item) {
  const row = el("div", "history-item");

  const dot = el(
    "span",
    `history-dot ${item.type === "youtube" ? "youtube" : "kick"}`
  );

  const title = el("strong", "history-title", item.title || "Untitled");
  title.title = item.title || "Untitled";

  const date = el(
    "small",
    "history-date",
    new Date(item.timestamp).toLocaleString()
  );

  row.append(dot, title, date);

  return row;
}

function syncControls() {
  document.getElementById("quality").value = settings.quality;
  document.getElementById("source").value = settings.source;
  document.getElementById("subtitles").value = settings.subtitles;
  document.getElementById("subLangs").value = settings.subLangs;
  document.getElementById("updateYtDlp").checked = !!settings.updateYtDlp;

  updateSubtitleState();
}

function updateSubtitleState() {
  document.getElementById("subLangs").disabled =
    settings.subtitles === "none";

  document.getElementById("subHint").textContent =
    SUBTITLE_HINTS[settings.subtitles] || SUBTITLE_HINTS.none;
}

function saveSettings() {
  chrome.storage.local.set({ settings });
}

async function loadData(readSettings = true) {
  const [tab] = await chrome.tabs.query({
    active: true,
    currentWindow: true
  });

  currentTabId = tab?.id ?? null;

  const tabHost = document.getElementById("tabHost");

  if (tabHost) {
    try {
      tabHost.textContent = tab?.url
        ? new URL(tab.url).hostname.replace(/^www\./, "")
        : "—";
    } catch {
      tabHost.textContent = "—";
    }
  }

  const data = await chrome.storage.local.get(["history", "settings"]);

  if (readSettings) {
    settings = { ...DEFAULT_SETTINGS, ...(data.settings || {}) };
  }

  syncControls();

  let history = data.history || [];
  const video = getYouTubeVideo(tab);

  if (video) {
    history = await rememberYouTube(video, history);
  }

  // YouTube is rendered from the live tab; ignore stored copies here
  // so the current video does not appear twice.
  const current = history.filter(item =>
    item.tabId === currentTabId &&
    !(video && item.type === "youtube")
  );

  const masters = current.filter(item =>
    item.type === "master"
  );

  document.getElementById("count").textContent =
    current.length + (video ? 1 : 0);
  document.getElementById("masterCount").textContent = masters.length;

  const detections = document.getElementById("detections");
  const recentHistory = document.getElementById("history");

  detections.replaceChildren();
  recentHistory.replaceChildren();

  if (video) {
    detections.appendChild(renderYouTube(video));
  }

  current.forEach(item => {
    detections.appendChild(renderDetection(item));
  });

  if (!current.length && !video) {
    detections.innerHTML = `
      <div class="empty">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <rect x="2" y="5" width="20" height="14" rx="3"></rect>
          <path d="m10 9 5 3-5 3V9Z"></path>
        </svg>
        <strong>No media detected yet</strong>
        <span>Play a Kick stream or open a YouTube video, then reopen this popup.</span>
      </div>`;
  }

  history.slice(0, 10).forEach(item => {
    recentHistory.appendChild(renderHistoryItem(item));
  });
}

for (const [elementId, key] of [
  ["quality", "quality"],
  ["source", "source"],
  ["subtitles", "subtitles"],
  ["subLangs", "subLangs"]
]) {
  document.getElementById(elementId).addEventListener("change", event => {
    settings[key] = event.target.value;

    updateSubtitleState();
    saveSettings();
    loadData(false);
  });
}

document.getElementById("copyAll").addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({
    active: true,
    currentWindow: true
  });

  const data = await chrome.storage.local.get("history");
  const history = data.history || [];

  const current = history.filter(item =>
    item.tabId === currentTabId &&
    item.type !== "youtube"
  );

  // VOD master URLs expire quickly; prefer the clean /videos/<id> page when
  // the tab is a VOD. Otherwise keep preferring the captured master playlist.
  const vodPages = current.filter(isKickVod);
  const masters = current.filter(item =>
    item.type === "master" && !isKickVod(item)
  );
  const selected = vodPages.length
    ? vodPages
    : masters.length
      ? masters
      : current;
  const video = getYouTubeVideo(tab);

  const commands = [];

  if (video) {
    commands.push(
      buildCommand({
        url: video.url,
        title: video.title,
        isYouTube: true
      })
    );
  }

  selected.forEach((item, index) => {
    commands.push(
      buildCommand({
        url: kickSourceUrl(item),
        title: item.title,
        index,
        total: selected.length
      })
    );
  });

  if (!commands.length) return;

  await navigator.clipboard.writeText(commands.join(" ; "));

  const button = document.getElementById("copyAll");
  const label = button.querySelector("span");
  const original = label.textContent;

  button.classList.add("copied");
  label.textContent = "Copied!";

  setTimeout(() => {
    button.classList.remove("copied");
    label.textContent = original;
  }, 1500);
});

document.getElementById("refresh").addEventListener("click", () => loadData());

// Copy the exact update command, e.g. & 'C:\Users\Admin\Documents\yt-dlp.exe' -U
// Using the executable avoids the "installed with pip" error from `yt-dlp --update`.
document.getElementById("updateYtDlpNow").addEventListener("click", event => {
  copyText(ytDlpUpdateCommand(), event.currentTarget);
});

document.getElementById("updateYtDlp").addEventListener("change", event => {
  settings.updateYtDlp = event.target.checked;
  saveSettings();
  loadData(false);
});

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
