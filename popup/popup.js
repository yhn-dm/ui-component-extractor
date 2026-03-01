'use strict';

var listEl = document.getElementById('extractions-list');
var btnSelect = document.getElementById('btn-select');
var resultSection = document.getElementById('result');
var resultLabel = document.getElementById('result-label');
var resultHtml = document.getElementById('result-html');
var resultCss = document.getElementById('result-css');
var btnCopyHtml = document.getElementById('btn-copy-html');
var btnCopyCss = document.getElementById('btn-copy-css');
var btnSave = document.getElementById('btn-save');

var currentExtraction = null;

var lastExtractions = [];

function renderExtractions(extractions) {
  lastExtractions = extractions || [];
  listEl.innerHTML = '';
  if (!extractions || extractions.length === 0) {
    listEl.innerHTML = '<li class="empty">No saved extraction.</li>';
    return;
  }
  extractions.forEach(function (ex, index) {
    var li = document.createElement('li');
    li.className = 'extraction-item';
    li.setAttribute('data-index', index);
    var dateStr = ex.savedAt ? new Date(ex.savedAt).toLocaleString() : '';
    var urlShort = ex.url ? ex.url.replace(/^https?:\/\
    var preview = (ex.html != null && ex.html !== '') ? (ex.css ? ex.css.slice(0, 40).replace(/\s+/g, ' ') + '…' : '—') : 'File downloaded';
    li.innerHTML = '<span class="extraction-date">' + escapeHtml(dateStr) + '</span> — <span class="extraction-url">' + escapeHtml(urlShort) + '</span><br><span class="extraction-preview">' + escapeHtml(preview) + '</span>';
    li.title = 'Click to show detail';
    listEl.appendChild(li);
  });
}

function escapeHtml(str) {
  if (str == null) return '';
  var s = String(str);
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function showDetail(ex) {
  var hasHtml = ex.html != null && ex.html !== '';
  currentExtraction = {
    type: hasHtml ? 'extracted' : 'downloaded',
    html: ex.html || '',
    css: ex.css || '',
    url: ex.url || ''
  };
  showResult(currentExtraction);
}

function loadExtractions() {
  chrome.runtime.sendMessage({ type: 'getExtractions' }, function (res) {
    if (chrome.runtime.lastError) return;
    if (res && res.extractions) renderExtractions(res.extractions);
    else renderExtractions([]);
  });
}

function startSelection() {
  chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
    if (chrome.runtime.lastError) return;
    var tab = tabs[0];
    if (!tab || !tab.id) {
      showError('No active tab.');
      return;
    }
    if (tab.url && (tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://') || tab.url.startsWith('edge://'))) {
      showError('Not available on this page (chrome://, etc.). Open a web page.');
      return;
    }
    chrome.scripting.insertCSS({ target: { tabId: tab.id }, files: ['content/overlay.css'] }, function () {
      if (chrome.runtime.lastError) {
        showError(chrome.runtime.lastError.message);
        return;
      }
      chrome.scripting.executeScript(
        { target: { tabId: tab.id }, files: ['content/extractor.js', 'content/content.js'] },
        function () {
          if (chrome.runtime.lastError) {
            showError(chrome.runtime.lastError.message);
            return;
          }
          showError('');
        }
      );
    });
  });
}

function showError(msg) {
  var el = document.getElementById('error-msg');
  if (el) {
    el.textContent = msg || '';
    el.style.display = msg ? 'block' : 'none';
  }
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

function loadLastExtraction() {
  chrome.runtime.sendMessage({ type: 'getLastExtraction' }, function (res) {
    if (chrome.runtime.lastError) return;
    var last = res && res.lastExtraction;
    if (!last || last.type === 'downloaded') return;
    var age = last.receivedAt ? (Date.now() - last.receivedAt) / 60000 : 999;
    if (age > 10) return;
    showResult({
      type: 'extracted',
      html: last.html,
      css: last.css,
      url: last.url,
      partial: last.partial
    });
  });
}

loadExtractions();
loadLastExtraction();

btnSelect.addEventListener('click', startSelection);

document.getElementById('btn-gallery').addEventListener('click', function (e) {
  e.preventDefault();
  chrome.tabs.create({ url: chrome.runtime.getURL('gallery/index.html') });
});

listEl.addEventListener('click', function (e) {
  var li = e.target.closest('.extraction-item');
  if (!li || lastExtractions.length === 0) return;
  var index = parseInt(li.getAttribute('data-index'), 10);
  if (isNaN(index) || index < 0 || index >= lastExtractions.length) return;
  showDetail(lastExtractions[index]);
});

function showResult(msg) {
  currentExtraction = msg;
  if (!resultSection) return;
  resultSection.classList.remove('hidden');
  if (msg.type === 'downloaded') {
    resultLabel.textContent = 'File downloaded.';
    resultHtml.value = '';
    resultCss.value = 'File downloaded. Content has been saved to your disk.';
    btnCopyHtml.disabled = true;
    btnCopyCss.disabled = true;
    btnSave.disabled = true;
  } else {
    var urlPart = msg.url ? 'Extrait de : ' + msg.url.replace(/^https?:\/\//, '').slice(0, 50) : 'Extraction';
    resultLabel.textContent = msg.partial ? urlPart + ' — Extraction partielle (styles non disponibles)' : urlPart;
    resultHtml.value = msg.html || '';
    resultCss.value = msg.css || '';
    btnCopyHtml.disabled = false;
    btnCopyCss.disabled = false;
    btnSave.disabled = false;
  }
}

chrome.runtime.onMessage.addListener(function (msg) {
  if (msg.type === 'extracted' || msg.type === 'downloaded') {
    showResult(msg);
  }
});

btnCopyHtml.addEventListener('click', function () {
  if (!currentExtraction || currentExtraction.type !== 'extracted' || !currentExtraction.html) return;
  navigator.clipboard.writeText(currentExtraction.html).then(function () {
    btnCopyHtml.textContent = 'Copied!';
    setTimeout(function () { btnCopyHtml.textContent = 'Copy HTML'; }, 1500);
  });
});

btnCopyCss.addEventListener('click', function () {
  if (!currentExtraction || currentExtraction.type !== 'extracted' || !currentExtraction.css) return;
  navigator.clipboard.writeText(currentExtraction.css).then(function () {
    btnCopyCss.textContent = 'Copied!';
    setTimeout(function () { btnCopyCss.textContent = 'Copy CSS'; }, 1500);
  });
});

btnSave.addEventListener('click', function () {
  if (!currentExtraction || currentExtraction.type !== 'extracted') return;
  chrome.runtime.sendMessage({
    type: 'saveExtraction',
    html: currentExtraction.html,
    css: currentExtraction.css,
    url: currentExtraction.url || ''
  }, function (res) {
    if (chrome.runtime.lastError) {
      if (chrome.runtime.lastError.message && chrome.runtime.lastError.message.indexOf('message port closed') === -1) {
        showToast('Error: ' + chrome.runtime.lastError.message, 'error');
      }
      return;
    }
    if (res && res.error) {
      showToast('Error: ' + (res.message || 'quota or storage error'), 'error');
      return;
    }
    if (res === 'ok') {
      showToast('Saved successfully!', 'success');
      chrome.runtime.sendMessage({ type: 'notifySuccess', message: 'Component saved.' }, function () { if (chrome.runtime.lastError) {} });
      chrome.runtime.sendMessage({ type: 'clearLastExtraction' }, function () { if (chrome.runtime.lastError) {} });
      loadExtractions();
      btnSave.textContent = 'Saved!';
      setTimeout(function () { btnSave.textContent = 'Save'; }, 1500);
    }
  });
});
