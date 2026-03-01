'use strict';

var newSection = document.getElementById('new-extraction');
var newUrlEl = document.getElementById('new-extraction-url');
var newContentEl = document.getElementById('new-extraction-content');
var btnCopyNew = document.getElementById('btn-copy-new');
var btnSaveNew = document.getElementById('btn-save-new');
var listEl = document.getElementById('extractions-list');
var emptyEl = document.getElementById('empty-list');
var detailPanel = document.getElementById('detail-panel');
var detailUrlEl = document.getElementById('detail-url');
var detailContentEl = document.getElementById('detail-content');
var btnCopyDetail = document.getElementById('btn-copy-detail');
var btnBackDetail = document.getElementById('btn-back-detail');

var lastExtraction = null;
var lastExtractionCroppedImage = null;
var savedExtractions = [];
var currentDetailIndex = -1;
var currentTab = 'html';

var STORAGE_JPEG_FALLBACK_QUALITY = 0.95;

var DOWNLOAD_JPEG_QUALITY = 0.98;

function dataUrlToJpeg(dataUrl, quality, callback) {
  if (!dataUrl || typeof quality !== 'number' || quality <= 0 || quality > 1) { callback(null); return; }
  var img = new Image();
  img.onload = function () {
    var canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    var ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0);
    try {
      callback(canvas.toDataURL('image/jpeg', quality));
    } catch (e) {
      callback(null);
    }
  };
  img.onerror = function () { callback(null); };
  img.src = dataUrl;
}

function dataUrlToPng(dataUrl, callback) {
  if (!dataUrl) { callback(null); return; }
  var img = new Image();
  img.onload = function () {
    var canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    var ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0);
    try {
      callback(canvas.toDataURL('image/png'));
    } catch (e) {
      callback(null);
    }
  };
  img.onerror = function () { callback(null); };
  img.src = dataUrl;
}

function escapeHtml(str) {
  if (str == null) return '';
  var s = String(str);
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function cropScreenshot(dataUrl, rect, dpr, callback) {
  if (!dataUrl || !rect || typeof rect.left !== 'number' || typeof rect.top !== 'number') { callback(null); return; }
  var dprNum = typeof dpr === 'number' && dpr > 0 ? dpr : 1;
  var img = new Image();
  img.onload = function () {
    var sx = Math.max(0, Math.floor(rect.left * dprNum));
    var sy = Math.max(0, Math.floor(rect.top * dprNum));
    var sw = Math.min(img.width - sx, Math.max(0, Math.floor((rect.width || 0) * dprNum)));
    var sh = Math.min(img.height - sy, Math.max(0, Math.floor((rect.height || 0) * dprNum)));
    if (sw <= 0 || sh <= 0) { callback(null); return; }
    var canvas = document.createElement('canvas');
    canvas.width = sw;
    canvas.height = sh;
    var ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
    try {
      callback(canvas.toDataURL('image/png'));
    } catch (e) {
      callback(null);
    }
  };
  img.onerror = function () { callback(null); };
  img.src = dataUrl;
}

function loadLastExtraction(retry) {
  chrome.runtime.sendMessage({ type: 'getLastExtraction' }, function (res) {
    if (chrome.runtime.lastError) return;
    lastExtraction = res && res.lastExtraction ? res.lastExtraction : null;
    if (!lastExtraction) {
      if (!retry) {
        setTimeout(function () { loadLastExtraction(true); }, 400);
        return;
      }
      newSection.classList.add('hidden');
      return;
    }
    newSection.classList.remove('hidden');
    newUrlEl.textContent = lastExtraction.url ? lastExtraction.url.replace(/^https?:\/\//, '') : '';
    currentTab = 'html';
    lastExtractionCroppedImage = null;
    if (!lastExtraction.offscreen && lastExtraction.screenshotDataUrl && lastExtraction.screenshotCropRect) {
      cropScreenshot(lastExtraction.screenshotDataUrl, lastExtraction.screenshotCropRect, lastExtraction.devicePixelRatio || 1, function (cropped) {
        lastExtractionCroppedImage = cropped;
        lastExtraction.cropFailed = !cropped;
        var imgEl = document.getElementById('new-screenshot-img');
        if (imgEl) imgEl.src = (cropped || lastExtraction.screenshotDataUrl) || '';
        updateNewContent();
      });
    } else {
      lastExtraction.cropFailed = false;
      updateNewContent();
    }
    updateTabs('new');
  });
}

function updateNewContent() {
  if (!lastExtraction) return;
  var isImage = currentTab === 'image';
  var contentArea = document.getElementById('new-extraction-content');
  var imageArea = document.getElementById('new-extraction-image');
  if (contentArea) contentArea.classList.toggle('hidden', isImage);
  if (imageArea) imageArea.classList.toggle('hidden', !isImage);
  if (isImage) {
    var img = document.getElementById('new-screenshot-img');
    var msgEl = document.getElementById('new-screenshot-message');
    var msgText = '';
    var imageArea = document.getElementById('new-extraction-image');
    if (lastExtraction.captureError) {
      msgText = lastExtraction.captureError;
      if (imageArea) imageArea.classList.add('image-message-mode');
      if (img) { img.src = ''; img.alt = msgText; img.classList.add('hidden'); }
      if (msgEl) { msgEl.textContent = msgText; msgEl.classList.remove('hidden'); }
    } else if (lastExtraction.offscreen) {
      msgText = 'Element off-screen: no capture available. Scroll then retry capture.';
      if (imageArea) imageArea.classList.add('image-message-mode');
      if (img) { img.src = ''; img.alt = msgText; img.classList.add('hidden'); }
      if (msgEl) { msgEl.textContent = msgText; msgEl.classList.remove('hidden'); }
    } else {
      if (imageArea) imageArea.classList.remove('image-message-mode');
      if (img) {
        img.classList.remove('hidden');
        var src = lastExtractionCroppedImage || (lastExtraction.screenshotDataUrl && lastExtraction.cropFailed ? lastExtraction.screenshotDataUrl : '');
        img.src = src;
        if (lastExtraction.cropFailed && lastExtraction.screenshotDataUrl) {
          img.alt = 'Crop unavailable; viewport preview shown.';
          if (msgEl) { msgEl.textContent = 'Crop unavailable; full viewport preview shown.'; msgEl.classList.remove('hidden'); }
        } else if (lastExtractionCroppedImage) {
          img.alt = lastExtraction.imagePartial ? 'Partial capture (element partially visible).' : 'Component preview';
          if (msgEl) msgEl.classList.add('hidden');
        } else {
          img.alt = 'No capture available';
          if (msgEl) {
            msgEl.textContent = 'Capture was not saved. Check that the element was visible and the page is allowed (http/https).';
            msgEl.classList.remove('hidden');
          }
        }
      } else if (msgEl) msgEl.classList.add('hidden');
    }
  } else {
    newContentEl.value = currentTab === 'html' ? (lastExtraction.html || '') : (lastExtraction.css || '');
  }
}

function updateTabs(context) {
  var tabs = document.querySelectorAll('#' + (context === 'new' ? 'new-extraction' : 'detail-panel') + ' .tab');
  tabs.forEach(function (t) {
    var tab = t.getAttribute('data-tab');
    var match = (currentTab === 'html' && (tab === 'html' || tab === 'detail-html')) ||
      (currentTab === 'css' && (tab === 'css' || tab === 'detail-css')) ||
      (currentTab === 'image' && (tab === 'image' || tab === 'detail-image'));
    t.classList.toggle('active', !!match);
  });
}

function showToast(message, type) {
  type = type || 'success';
  var el = document.getElementById('toast');
  if (!el) return;
  el.textContent = message;
  el.className = 'toast toast--' + type + ' toast--visible';
  clearTimeout(showToast._tid);
  showToast._tid = setTimeout(function () {
    el.classList.remove('toast--visible');
  }, 3000);
}

function loadExtractions() {
  chrome.runtime.sendMessage({ type: 'getExtractions' }, function (res) {
    if (chrome.runtime.lastError) return;
    savedExtractions = (res && res.extractions) ? res.extractions : [];
    renderList();
  });
}

function renderList() {
  listEl.innerHTML = '';
  if (savedExtractions.length === 0) {
    emptyEl.classList.remove('hidden');
    return;
  }
  emptyEl.classList.add('hidden');
  savedExtractions.forEach(function (ex, index) {
    var li = document.createElement('li');
    li.className = 'extraction-card';
    li.setAttribute('data-index', index);
    var dateStr = ex.savedAt ? new Date(ex.savedAt).toLocaleString() : '';
    var urlShort = ex.url ? ex.url.replace(/^https?:\/\//, '').slice(0, 60) : '';
    var preview = (ex.html != null && ex.html !== '') ? (ex.css ? ex.css.slice(0, 60).replace(/\s+/g, ' ') + '…' : '—') : 'File downloaded';
    li.innerHTML = '<span class="date">' + escapeHtml(dateStr) + '</span><br><span class="url">' + escapeHtml(urlShort) + '</span><br><span class="preview">' + escapeHtml(preview) + '</span>';
    if (ex.screenshot) {
      var thumbImg = document.createElement('img');
      thumbImg.className = 'thumb';
      thumbImg.src = ex.screenshot;
      thumbImg.alt = '';
      li.appendChild(thumbImg);
    }
    listEl.appendChild(li);
  });
}

listEl.addEventListener('click', function (e) {
  var card = e.target.closest('.extraction-card');
  if (!card) return;
  var index = parseInt(card.getAttribute('data-index'), 10);
  if (isNaN(index) || index < 0 || index >= savedExtractions.length) return;
  currentDetailIndex = index;
  var ex = savedExtractions[index];
  detailPanel.classList.remove('hidden');
  document.getElementById('saved-list').classList.add('hidden');
  detailUrlEl.textContent = ex.url ? ex.url.replace(/^https?:\/\//, '') : '';
  currentTab = 'html';
  detailContentEl.value = (ex.html != null && ex.html !== '') ? (ex.html || '') : (ex.css || '');
  var detailImg = document.getElementById('detail-screenshot-img');
  if (detailImg) detailImg.src = ex.screenshot || '';
  var detailImageArea = document.getElementById('detail-image');
  if (detailImageArea) detailImageArea.classList.toggle('hidden', !ex.screenshot);
  updateTabs('detail');
  updateDetailVisibility();
});

btnBackDetail.addEventListener('click', function () {
  detailPanel.classList.add('hidden');
  document.getElementById('saved-list').classList.remove('hidden');
  currentDetailIndex = -1;
});

function updateDetailVisibility() {
  var isImage = currentTab === 'image';
  var detailImageArea = document.getElementById('detail-image');
  var hasScreenshot = currentDetailIndex >= 0 && savedExtractions[currentDetailIndex] && savedExtractions[currentDetailIndex].screenshot;
  if (detailContentEl) detailContentEl.classList.toggle('hidden', isImage);
  if (detailImageArea) detailImageArea.classList.toggle('hidden', !isImage || !hasScreenshot);
}

document.querySelectorAll('#new-extraction .tab').forEach(function (btn) {
  btn.addEventListener('click', function () {
    var tab = btn.getAttribute('data-tab');
    currentTab = tab === 'html' ? 'html' : (tab === 'css' ? 'css' : 'image');
    updateNewContent();
    updateTabs('new');
  });
});

document.querySelectorAll('#detail-panel .tab').forEach(function (btn) {
  btn.addEventListener('click', function () {
    var tab = btn.getAttribute('data-tab');
    currentTab = tab === 'detail-html' ? 'html' : (tab === 'detail-css' ? 'css' : 'image');
    if (currentDetailIndex >= 0 && savedExtractions[currentDetailIndex]) {
      var ex = savedExtractions[currentDetailIndex];
      detailContentEl.value = currentTab === 'html' ? (ex.html || '') : (ex.css || '');
    }
    updateTabs('detail');
    updateDetailVisibility();
  });
});

btnCopyNew.addEventListener('click', function () {
  if (!lastExtraction || !newContentEl.value) return;
  navigator.clipboard.writeText(newContentEl.value).then(function () {
    btnCopyNew.textContent = 'Copied!';
    setTimeout(function () { btnCopyNew.textContent = 'Copy'; }, 1500);
  });
});

document.getElementById('btn-download-new-image').addEventListener('click', function () {
  if (!lastExtractionCroppedImage) return;
  var a = document.createElement('a');
  a.href = lastExtractionCroppedImage;
  a.download = 'component-' + Date.now() + '.png';
  a.click();
});

document.getElementById('btn-download-new-image-jpeg').addEventListener('click', function () {
  if (!lastExtractionCroppedImage) return;
  dataUrlToJpeg(lastExtractionCroppedImage, DOWNLOAD_JPEG_QUALITY, function (jpegUrl) {
    if (!jpegUrl) return;
    var a = document.createElement('a');
    a.href = jpegUrl;
    a.download = 'component-' + Date.now() + '.jpg';
    a.click();
  });
});

document.getElementById('btn-download-detail-image').addEventListener('click', function () {
  if (currentDetailIndex < 0 || !savedExtractions[currentDetailIndex] || !savedExtractions[currentDetailIndex].screenshot) return;
  var dataUrl = savedExtractions[currentDetailIndex].screenshot;
  dataUrlToPng(dataUrl, function (pngUrl) {
    if (!pngUrl) return;
    var a = document.createElement('a');
    a.href = pngUrl;
    a.download = 'component-' + Date.now() + '.png';
    a.click();
  });
});

document.getElementById('btn-download-detail-image-jpeg').addEventListener('click', function () {
  if (currentDetailIndex < 0 || !savedExtractions[currentDetailIndex] || !savedExtractions[currentDetailIndex].screenshot) return;
  var dataUrl = savedExtractions[currentDetailIndex].screenshot;
  dataUrlToJpeg(dataUrl, DOWNLOAD_JPEG_QUALITY, function (jpegUrl) {
    if (!jpegUrl) return;
    var a = document.createElement('a');
    a.href = jpegUrl;
    a.download = 'component-' + Date.now() + '.jpg';
    a.click();
  });
});

btnSaveNew.addEventListener('click', function () {
  if (!lastExtraction || lastExtraction.type === 'downloaded') return;
  var screenshotToSave = lastExtractionCroppedImage || undefined;
  doSaveExtraction(screenshotToSave, false);
});

function doSaveExtraction(screenshot, isJpegFallback) {
  chrome.runtime.sendMessage({
    type: 'saveExtraction',
    html: lastExtraction.html,
    css: lastExtraction.css,
    url: lastExtraction.url || '',
    screenshot: screenshot
  }, function (res) {
    if (chrome.runtime.lastError) {
      showToast('Error: ' + (chrome.runtime.lastError.message || 'save failed'), 'error');
      return;
    }
    if (res && res.error) {
      var msg = (res.message || '').toLowerCase();
      if (!isJpegFallback && screenshot && (msg.indexOf('quota') !== -1 || msg.indexOf('storage') !== -1)) {
        dataUrlToJpeg(screenshot, STORAGE_JPEG_FALLBACK_QUALITY, function (jpegUrl) {
          if (jpegUrl) doSaveExtraction(jpegUrl, true);
          else showToast('Error: ' + (res.message || 'quota exceeded'), 'error');
        });
        return;
      }
      showToast('Error: ' + (res.message || 'quota or storage error'), 'error');
      return;
    }
    if (res === 'ok') {
      showToast('Saved successfully!', 'success');
      chrome.runtime.sendMessage({ type: 'notifySuccess', message: 'Component saved to gallery.' });
      chrome.runtime.sendMessage({ type: 'clearLastExtraction' });
      lastExtraction = null;
      newSection.classList.add('hidden');
      loadExtractions();
      btnSaveNew.textContent = 'Saved!';
      setTimeout(function () { btnSaveNew.textContent = 'Save to gallery'; }, 1500);
    }
  });
}

btnCopyDetail.addEventListener('click', function () {
  if (!detailContentEl.value) return;
  navigator.clipboard.writeText(detailContentEl.value).then(function () {
    btnCopyDetail.textContent = 'Copied!';
    setTimeout(function () { btnCopyDetail.textContent = 'Copy'; }, 1500);
  });
});

var IMAGE_ZOOM_STORAGE_KEY = 'ui-extractor-image-zoom';

function applyImageZoom(wrapEl, pct) {
  if (!wrapEl) return;
  var v = parseInt(pct, 10);
  wrapEl.classList.remove('zoom-125', 'zoom-150');
  if (v === 125) wrapEl.classList.add('zoom-125');
  if (v === 150) wrapEl.classList.add('zoom-150');
}

function initImageZoomSelect(selectId, wrapClass) {
  var sel = document.getElementById(selectId);
  var wrap = document.querySelector(wrapClass);
  if (!sel || !wrap) return;
  try {
    var saved = localStorage.getItem(IMAGE_ZOOM_STORAGE_KEY);
    if (saved === '125' || saved === '150') sel.value = saved;
  } catch (e) {}
  applyImageZoom(wrap, sel.value);
  sel.addEventListener('change', function () {
    var v = sel.value;
    try { localStorage.setItem(IMAGE_ZOOM_STORAGE_KEY, v); } catch (e) {}
    applyImageZoom(wrap, v);
    var otherSel = selectId === 'new-image-zoom' ? document.getElementById('detail-image-zoom') : document.getElementById('new-image-zoom');
    var otherWrap = wrapClass === '#new-extraction-image .screenshot-image-wrap' ? document.querySelector('#detail-image .screenshot-image-wrap') : document.querySelector('#new-extraction-image .screenshot-image-wrap');
    if (otherSel && otherWrap) { otherSel.value = v; applyImageZoom(otherWrap, v); }
  });
}

function init() {
  var hash = window.location.hash || '';
  if (hash.indexOf('error=') !== -1) {
    try {
      var err = decodeURIComponent(hash.replace(/^#?error=/, '').split('&')[0]);
      showToast('Error: ' + err, 'error');
    } catch (e) {
      showToast('Error saving extraction.', 'error');
    }
    window.location.hash = '';
  }
  initImageZoomSelect('new-image-zoom', '#new-extraction-image .screenshot-image-wrap');
  initImageZoomSelect('detail-image-zoom', '#detail-image .screenshot-image-wrap');
  loadLastExtraction(false);
  loadExtractions();
}

init();
