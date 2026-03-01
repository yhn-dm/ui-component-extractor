'use strict';

var MAX_DEPTH = 15;
var MAX_BYTES = 800 * 1024;
var EXTRACTOR_ATTR = 'data-ui-extractor-id';

var CSS_PROPERTIES = [
  'color', 'backgroundColor', 'fontSize', 'fontFamily', 'fontWeight', 'lineHeight',
  'padding', 'margin', 'border', 'borderRadius', 'borderColor', 'borderWidth',
  'textAlign', 'display', 'width', 'height', 'minWidth', 'minHeight',
  'boxShadow', 'backgroundImage', 'opacity'
];

function collectDepthFirst(node, maxDepth, out, depth) {
  if (!node || depth > maxDepth) return;
  out.push(node);
  if (depth === maxDepth) return;
  var children = node.children || [];
  for (var i = 0; i < children.length; i++) {
    collectDepthFirst(children[i], maxDepth, out, depth + 1);
  }
}

function getOuterHTML(el, maxDepth) {
  var depth = maxDepth !== undefined ? maxDepth : MAX_DEPTH;
  var clone = el.cloneNode(true);
  function stripBeyondDepth(node, d) {
    if (d > depth) {
      while (node.firstChild) node.removeChild(node.firstChild);
      return;
    }
    var children = Array.prototype.slice.call(node.children || []);
    for (var i = 0; i < children.length; i++) stripBeyondDepth(children[i], d + 1);
  }
  stripBeyondDepth(clone, 0);
  return clone.outerHTML;
}

function getComputedStyles(el, maxDepth) {
  var depth = maxDepth !== undefined ? maxDepth : MAX_DEPTH;
  var nodes = [];
  collectDepthFirst(el, depth, nodes, 0);

  var css = '';
  var partial = false;
  for (var i = 0; i < nodes.length; i++) {
    var selector = '[' + EXTRACTOR_ATTR + '="' + i + '"]';
    try {
      var s = document.defaultView.getComputedStyle(nodes[i]);
      var decl = [];
      for (var p = 0; p < CSS_PROPERTIES.length; p++) {
        var prop = CSS_PROPERTIES[p];
        var val = s.getPropertyValue(prop.replace(/([A-Z])/g, '-$1').toLowerCase().replace(/^-/, ''));
        if (val) decl.push('  ' + prop.replace(/([A-Z])/g, '-$1').toLowerCase().replace(/^-/, '') + ': ' + val + ';');
      }
      if (decl.length) css += selector + ' {\n' + decl.join('\n') + '\n}\n';
    } catch (err) {
      partial = true;
    }
  }
  if (partial) css = '/* Extraction partielle (styles non disponibles sur certains nœuds) */\n' + css;
  return { css: css, partial: partial };
}

function byteLength(str) {
  if (str == null) return 0;
  return new TextEncoder().encode(String(str)).length;
}

function downloadExtraction(html, css, url) {
  var title = 'Extraction';
  var doc = '<!DOCTYPE html>\n<html lang="en">\n<head><meta charset="UTF-8"><title>' + title + '</title>\n<style>\n' + css + '\n</style>\n</head>\n<body>\n' + html + '\n</body>\n</html>';
  var blob = new Blob([doc], { type: 'text/html;charset=utf-8' });
  var blobUrl = URL.createObjectURL(blob);
  var filename = 'ui-extractor-' + Date.now() + '.html';
  chrome.downloads.download({ url: blobUrl, filename: filename, saveAs: true }, function () {
    URL.revokeObjectURL(blobUrl);
  });
}

function stripSensitiveInputs(node) {
  if (!node || !node.querySelectorAll) return;
  var inputs = node.querySelectorAll('input[type="password"]');
  for (var i = 0; i < inputs.length; i++) {
    inputs[i].value = '';
    inputs[i].removeAttribute('value');
  }
}

function cloneWithIds(el, maxDepth) {
  var clone = el.cloneNode(true);
  function stripBeyondDepth(node, d) {
    if (d > maxDepth) {
      while (node.firstChild) node.removeChild(node.firstChild);
      return;
    }
    var children = Array.prototype.slice.call(node.children || []);
    for (var i = 0; i < children.length; i++) stripBeyondDepth(children[i], d + 1);
  }
  stripBeyondDepth(clone, 0);
  stripSensitiveInputs(clone);
  var nodes = [];
  collectDepthFirst(clone, maxDepth, nodes, 0);
  for (var i = 0; i < nodes.length; i++) nodes[i].setAttribute(EXTRACTOR_ATTR, String(i));
  return clone;
}

function runExtraction(selectedElement) {
  if (!selectedElement || !selectedElement.cloneNode) return;

  var maxDepth = MAX_DEPTH;
  var html = '';
  var cssResult = { css: '', partial: false };

  var clone = cloneWithIds(selectedElement, maxDepth);
  html = clone.outerHTML;

  try {
    cssResult = getComputedStyles(selectedElement, maxDepth);
  } catch (e) {
    cssResult = { css: '/* Extraction partielle (styles non disponibles) */\n', partial: true };
  }

  var css = cssResult.css;
  var url = document.location.href;
  var totalBytes = byteLength(html) + byteLength(css);

  if (totalBytes > MAX_BYTES) {
    downloadExtraction(html, css, url);
    if (chrome.runtime && chrome.runtime.sendMessage) {
      chrome.runtime.sendMessage({ type: 'downloaded', url: url });
    }
    return;
  }

  if (chrome.runtime && chrome.runtime.sendMessage) {
    var rect = selectedElement.getBoundingClientRect();
    var vw = (window.innerWidth || document.documentElement.clientWidth || 0);
    var vh = (window.innerHeight || document.documentElement.clientHeight || 0);
    var fullyOffscreen = (rect.right <= 0 || rect.bottom <= 0 || rect.left >= vw || rect.top >= vh);
    var partiallyVisible = !fullyOffscreen && (rect.left < 0 || rect.top < 0 || rect.right > vw || rect.bottom > vh);

    var message = {
      type: 'extracted',
      html: html,
      css: css,
      url: url,
      partial: cssResult.partial,
      devicePixelRatio: typeof window.devicePixelRatio === 'number' ? window.devicePixelRatio : 1
    };

    if (!fullyOffscreen) {
      message.boundingRect = { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
      if (partiallyVisible) {
        message.imagePartial = true;
      }
    } else {
      message.offscreen = true;
    }

    chrome.runtime.sendMessage(message);
  }
}
