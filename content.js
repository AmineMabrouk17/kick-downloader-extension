function getStreamContext() {
  const titleElement = document.querySelector(
    'h1[data-testid="livestream-title"]'
  );

  const usernameElement = document.querySelector(
    '[data-testid="channel-username"]'
  );

  // VOD pages (/videos/...) do not always render the livestream title
  // test id, so fall back to the Open Graph title scraped by Kick.
  const metaTitle = document
    .querySelector('meta[property="og:title"]')
    ?.getAttribute("content");

  // The title attribute is the cleanest source.
  const title =
    titleElement?.getAttribute("title") ||
    titleElement?.textContent ||
    metaTitle ||
    document.title ||
    "Kick_Stream";

  const username =
    usernameElement?.textContent?.trim() || "Unknown";

  const isKick = /(^|\.)kick\.com$/i.test(location.hostname);
  const cleanTitle = title.replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();

  return {
    title: isKick
      ? cleanTitle.replace(/\s*-\s*Kick(?:\.com)?\s*$/i, "").trim()
      : cleanTitle,

    username,
    pageUrl: location.href
  };
}

function sendContext() {
  chrome.runtime.sendMessage({
    type: "UPDATE_CONTEXT",
    ...getStreamContext()
  }).catch(() => {});
}

// Initial extraction.
sendContext();

// Observe Kick SPA updates.
let debounceTimer;

const observer = new MutationObserver(() => {
  clearTimeout(debounceTimer);

  debounceTimer = setTimeout(sendContext, 500);
});

observer.observe(document.documentElement, {
  subtree: true,
  childList: true,
  characterData: true,
  attributes: true,
  attributeFilter: ["title"]
});
