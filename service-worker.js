'use strict';

const STORAGE_KEY = 'extractions';
const LAST_EXTRACTION_KEY = 'lastExtraction';
const MAX_EXTRACTIONS = 20;
const GALLERY_URL = 'gallery/index.html';

const CAPTURE_FORMAT = 'png';

const FORBIDDEN_CAPTURE_SCHEMES = ['chrome:', 'edge:', 'chrome-extension:', 'about:', 'devtools:'];

function isCaptureForbidden(url) {
  if (!url || typeof url !== 'string') return true;
  var lower = url.trim().toLowerCase();
  for (var i = 0; i < FORBIDDEN_CAPTURE_SCHEMES.length; i++) {
    if (lower.indexOf(FORBIDDEN_CAPTURE_SCHEMES[i]) === 0) return true;
  }
  return false;
}

function openGalleryTab(hash) {
  var url = chrome.runtime.getURL(GALLERY_URL);
  if (hash) url += hash;
  chrome.tabs.create({ url: url });
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === 'getExtractions') {
    chrome.storage.local.get(STORAGE_KEY, (data) => {
      const extractions = Array.isArray(data[STORAGE_KEY]) ? data[STORAGE_KEY] : [];
      sendResponse({ extractions });
    });
    return true;
  }

  if (message.type === 'getLastExtraction') {
    chrome.storage.local.get(LAST_EXTRACTION_KEY, (data) => {
      sendResponse({ lastExtraction: data[LAST_EXTRACTION_KEY] || null });
    });
    return true;
  }

  if (message.type === 'clearLastExtraction') {
    chrome.storage.local.remove(LAST_EXTRACTION_KEY, () => sendResponse('ok'));
    return true;
  }

  if (message.type === 'extracted' || message.type === 'downloaded') {
    const tabId = _sender && _sender.tab && _sender.tab.id;
    const boundingRect = message.boundingRect || null;
    const devicePixelRatio = message.devicePixelRatio || 1;
    const offscreen = !!message.offscreen;
    const imagePartial = !!message.imagePartial;

    function finish(screenshotDataUrl, screenshotCropRect, captureError) {
      function doSet(payload) {
        chrome.storage.local.set({ [LAST_EXTRACTION_KEY]: payload }, () => {
          if (chrome.runtime.lastError) {
            const errMsg = chrome.runtime.lastError.message || 'Storage error';
            openGalleryTab('#error=' + encodeURIComponent(errMsg));
            sendResponse({ error: true, message: errMsg });
          } else {
            setTimeout(() => openGalleryTab(), 200);
            sendResponse('ok');
          }
        });
      }
      const full = {
        type: message.type,
        html: message.html || '',
        css: message.css || '',
        url: message.url || '',
        partial: message.partial || false,
        receivedAt: Date.now(),
        offscreen: offscreen,
        imagePartial: imagePartial,
        captureError: captureError || null,
        screenshotDataUrl: screenshotDataUrl || null,
        screenshotCropRect: screenshotCropRect || null,
        devicePixelRatio: devicePixelRatio
      };
      doSet(full);
    }

    if (message.type === 'downloaded' || !boundingRect) {
      finish(null, null);
      return true;
    }

    function tryCapture(id) {
      if (!id) {
        finish(null, null, 'Unknown tab: cannot capture.');
        return;
      }
      chrome.tabs.get(id, function (tab) {
        if (chrome.runtime.lastError || !tab || tab.windowId == null) {
          var err = chrome.runtime.lastError ? chrome.runtime.lastError.message : 'Unknown tab or window';
          console.error('[UI Component Extractor] Capture impossible:', err);
          finish(null, null, 'Capture failed: ' + err);
          return;
        }
        if (isCaptureForbidden(tab.url)) {
          console.warn('[UI Component Extractor] Capture refusée pour page protégée:', tab.url);
          finish(null, null, 'Capture not available on this page (chrome://, settings, etc.).');
          return;
        }
        var windowId = tab.windowId;
        chrome.tabs.captureVisibleTab(windowId, { format: CAPTURE_FORMAT }, function (dataUrl) {
          if (chrome.runtime.lastError || !dataUrl) {
            var errMsg = chrome.runtime.lastError ? chrome.runtime.lastError.message : 'No image returned';
            console.error('[UI Component Extractor] captureVisibleTab échec:', errMsg);
            finish(null, null, 'Capture failed: ' + errMsg);
          } else {
            finish(dataUrl, boundingRect);
          }
        });
      });
    }

    if (tabId) {
      tryCapture(tabId);
    } else {
      chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
        if (chrome.runtime.lastError || !tabs || !tabs.length) {
          finish(null, null, 'No active tab for capture.');
          return;
        }
        tryCapture(tabs[0].id);
      });
    }
    return true;
  }

  if (message.type === 'notifySuccess') {
    chrome.notifications.create({
      type: 'basic',
      title: 'Saved successfully',
      message: message.message || 'Component saved to gallery.',
      requireInteraction: false
    });
    sendResponse('ok');
    return false;
  }

  if (message.type === 'saveExtraction') {
    const { html, css, url, screenshot } = message;
    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
      html: html !== undefined ? html : null,
      css: typeof css === 'string' ? css : '',
      url: typeof url === 'string' ? url : '',
      savedAt: Date.now(),
      screenshot: typeof screenshot === 'string' && screenshot.length > 0 ? screenshot : null
    };

    chrome.storage.local.get([STORAGE_KEY, LAST_EXTRACTION_KEY], (data) => {
      const list = Array.isArray(data[STORAGE_KEY]) ? data[STORAGE_KEY] : [];
      list.push(entry);
      const trimmed = list.slice(-MAX_EXTRACTIONS);
      chrome.storage.local.set({ [STORAGE_KEY]: trimmed }, () => {
        if (chrome.runtime.lastError) {
          sendResponse({ error: true, message: chrome.runtime.lastError.message });
          return;
        }
        if (data[LAST_EXTRACTION_KEY]) {
          chrome.storage.local.remove(LAST_EXTRACTION_KEY, () => {
            sendResponse('ok');
          });
        } else {
          sendResponse('ok');
        }
      });
    });
    return true;
  }

  return false;
});
