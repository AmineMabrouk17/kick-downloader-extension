const MAX_HISTORY = 100;

function isMasterPlaylist(url) {
  try {
    const parsed = new URL(url);

    // Matches both /master.m3u8 and Kick's /kick-master.m3u8.
    return /(^|\/)[^/]*master\.m3u8$/i.test(parsed.pathname);
  } catch {
    return false;
  }
}

async function saveContext(tabId, context) {
  const data = await chrome.storage.local.get([
    "contexts",
    "history"
  ]);

  const contexts = data.contexts || {};
  const history = data.history || [];

  contexts[tabId] = {
    ...context,
    updatedAt: Date.now()
  };

  // Update detections already captured before the title arrived.
  const updatedHistory = history.map(item => {
    if (item.tabId !== tabId) return item;

    return {
      ...item,
      title: context.title || item.title,
      username: context.username || item.username,
      pageUrl: context.pageUrl || item.pageUrl
    };
  });

  await chrome.storage.local.set({
    contexts,
    history: updatedHistory
  });
}

async function saveDetection(details) {
  if (details.tabId < 0 || !isMasterPlaylist(details.url)) {
    return;
  }

  const data = await chrome.storage.local.get([
    "history",
    "contexts"
  ]);

  const history = data.history || [];
  const contexts = data.contexts || {};

  const tabId = details.tabId;
  const context = contexts[tabId] || {};

  const duplicate = history.some(item =>
    item.tabId === tabId &&
    item.url === details.url
  );

  if (duplicate) return;

  const detection = {
    id: crypto.randomUUID(),
    tabId,
    url: details.url,
    title: context.title || "Kick_Stream",
    username: context.username || "Unknown",
    pageUrl: context.pageUrl || "",
    type: "master",
    timestamp: Date.now()
  };

  history.unshift(detection);

  await chrome.storage.local.set({
    history: history.slice(0, MAX_HISTORY)
  });
}

// Listen ONLY for master.m3u8 requests.
chrome.webRequest.onBeforeRequest.addListener(
  details => {
    saveDetection(details).catch(console.error);
  },
  {
    urls: ["<all_urls>"]
  }
);

// Receive title and username from Kick.
chrome.runtime.onMessage.addListener((message, sender) => {
  if (
    message.type === "UPDATE_CONTEXT" &&
    sender.tab?.id !== undefined
  ) {
    saveContext(sender.tab.id, {
      title: message.title,
      username: message.username,
      pageUrl: message.pageUrl
    }).catch(console.error);
  }
});

// Clean up closed tabs.
chrome.tabs.onRemoved.addListener(async tabId => {
  const data = await chrome.storage.local.get("contexts");
  const contexts = data.contexts || {};

  delete contexts[tabId];

  await chrome.storage.local.set({ contexts });
});
