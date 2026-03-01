'use strict';

(function () {
  const OVERLAY_ID = 'ui-extractor-overlay-root';
  const HIGHLIGHT_CLASS = 'ui-extractor-highlight';
  const HINT_ID = 'ui-extractor-hint';
  const HINT_BAR_ID = 'ui-extractor-hint-bar';

  function getElementUnderOverlay(overlay, clientX, clientY) {
    overlay.style.pointerEvents = 'none';
    const el = document.elementFromPoint(clientX, clientY);
    overlay.style.pointerEvents = 'auto';
    return el && el !== overlay ? el : null;
  }

  function clearHighlight(previous) {
    if (previous && previous.classList) previous.classList.remove(HIGHLIGHT_CLASS);
  }

  function setHighlight(el) {
    if (el && el.classList) el.classList.add(HIGHLIGHT_CLASS);
  }

  function removeOverlay(overlay, listeners) {
    clearHighlight(overlay._lastHighlight);
    var hintBar = document.getElementById(HINT_BAR_ID);
    if (hintBar && hintBar.parentNode) hintBar.parentNode.removeChild(hintBar);
    if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
    listeners.forEach(function (l) {
      document.removeEventListener(l.ev, l.fn, true);
    });
  }

  function showPageToast(msg) {
    var el = document.getElementById(HINT_ID);
    if (el) el.parentNode.removeChild(el);
    el = document.createElement('div');
    el.id = HINT_ID;
    el.textContent = msg;
    el.style.cssText = 'position:fixed;bottom:16px;left:50%;transform:translateX(-50%);background:rgba(0,0,0,0.85);color:#fff;padding:8px 14px;border-radius:6px;font-size:13px;z-index:2147483647;pointer-events:none;';
    document.body.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 2000);
  }

  function startSelection() {
    if (document.getElementById(OVERLAY_ID)) return;

    const overlay = document.createElement('div');
    overlay.id = OVERLAY_ID;
    overlay.className = 'ui-extractor-overlay';
    document.body.appendChild(overlay);

    var hintBar = document.createElement('div');
    hintBar.id = HINT_BAR_ID;
    hintBar.textContent = 'Click an element to extract. Escape to finish.';
    hintBar.style.cssText = 'position:fixed;top:12px;left:50%;transform:translateX(-50%);background:rgba(0,0,0,0.8);color:#fff;padding:6px 12px;border-radius:6px;font-size:12px;z-index:2147483647;pointer-events:none;';
    document.body.appendChild(hintBar);

    let lastHighlight = null;
    overlay._lastHighlight = null;
    overlay._pendingEl = null;
    const listeners = [];

    function onDown(e) {
      e.preventDefault();
      e.stopPropagation();
      const el = getElementUnderOverlay(overlay, e.clientX, e.clientY);
      clearHighlight(lastHighlight);
      if (el && el !== overlay && el !== document.body && el !== document.documentElement) {
        setHighlight(el);
        lastHighlight = el;
        overlay._lastHighlight = el;
        overlay._pendingEl = el;
      } else {
        overlay._pendingEl = null;
      }
    }

    function onUp(e) {
      e.preventDefault();
      e.stopPropagation();
      const pending = overlay._pendingEl;
      overlay._pendingEl = null;
      clearHighlight(lastHighlight);
      overlay._lastHighlight = null;
      if (pending && typeof runExtraction === 'function') {
        runExtraction(pending);
        showPageToast('Component extracted — you can select another or press Escape.');
      }
    }

    function onKey(e) {
      if (e.key === 'Escape') {
        removeOverlay(overlay, listeners);
      }
    }

    document.addEventListener('mousedown', onDown, true);
    listeners.push({ ev: 'mousedown', fn: onDown });
    document.addEventListener('mouseup', onUp, true);
    listeners.push({ ev: 'mouseup', fn: onUp });
    document.addEventListener('keydown', onKey, true);
    listeners.push({ ev: 'keydown', fn: onKey });
  }

  startSelection();
})();
