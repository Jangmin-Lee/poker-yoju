/* Localize GTOpen's display at the DOM boundary. Its protocol and saved data use the original keys. */
(() => {
  'use strict';

  const labels = new Map();
  const patterns = [];
  const cache = new Map();
  const normalize = text => text.trim().replace(/\s+/g, ' ');
  function add(strings, rules = []) {
    for (const [source, label] of Object.entries(strings)) labels.set(normalize(source).toLowerCase(), label);
    patterns.push(...rules);
    cache.clear();
  }

  function lookup(source) {
    const compact = normalize(source);
    const exact = labels.get(compact.toLowerCase());
    if (exact !== undefined) return exact;
    for (const [pattern, replacement] of patterns) {
      if (pattern.test(compact)) return compact.replace(pattern, replacement);
    }
    return null;
  }
  function translate(source) {
    if (typeof source !== 'string' || !/[a-z]/i.test(source)) return source;
    if (cache.has(source)) return cache.get(source);
    const original = source.trim();
    let translated = lookup(original);
    // Upstream builds status/hint lines from separately translatable pieces.
    if (translated === null) {
      const parts = original.split(/(\n+| · | — |(?<=[.!?]) (?=[A-Z]))/);
      if (parts.length > 1) translated = parts.map((part, i) => i % 2 ? part : lookup(part) ?? part).join('');
    }
    const result = translated && translated !== original
      ? source.slice(0, source.indexOf(original)) + translated + source.slice(source.indexOf(original) + original.length)
      : source;
    if (cache.size > 4096) cache.clear();
    cache.set(source, result);
    return result;
  }

  const attributes = ['aria-label', 'aria-description', 'aria-valuetext', 'title', 'placeholder', 'alt', 'label'];
  const ignore = 'script, style, textarea, [contenteditable=true], [translate=no], #rn-engine-guide, #rn-term-dialog, ' +
    '.report-item > b, .bs-title, #pfl-savedsel option:not([value=""]), #pfl-preset optgroup[data-rn-user-names] option, #rep-title';
  function renderText(node) {
    const el = node.parentElement;
    if (!el || !/[a-z]/i.test(node.data) || el.closest(ignore)) return;
    if (el.matches('#preset-select option[value^="pfl:"]') && !node.data.includes(' · Pre-solved GTO charts · ')) return;
    if (el.matches('#load-select option:not([value=""])')) {
      // This caption is a stored name, optionally followed by the three-player marker.
      if (node.data.endsWith(' · 3 players')) node.data = node.data.replace(/ · 3 players$/, ' · 3인');
      return;
    }
    // A suited hand such as 98s is also a valid elapsed-time label.
    const localized = el.id === 'elapsed-now' ? node.data.replace(/^(\d+)s$/, '$1초') : translate(node.data);
    if (localized === node.data) return;
    if (el.tagName === 'OPTION' && !el.hasAttribute('value')) el.setAttribute('value', el.value);
    node.data = localized;
  }
  function renderAttribute(el, name) {
    const value = el.getAttribute(name);
    if (!value) return;
    if (name === 'label' && el.tagName !== 'OPTGROUP' && el.tagName !== 'OPTION') return;
    if (name === 'label' && el.parentElement?.id === 'pfl-preset' && value === 'my scenarios') {
      el.dataset.rnUserNames = '';
    }
    const localized = translate(value);
    if (localized !== value) el.setAttribute(name, localized);
  }
  function render(root) {
    if (root.nodeType === 3) return renderText(root);
    if (root.nodeType !== 1 || root.closest(ignore)) return;
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        return node.nodeType === 1 && node.matches(ignore) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
      }
    });
    for (let node = root; node; node = walk.nextNode()) {
      if (node.nodeType === 3) renderText(node);
      else if (node.hasAttributes()) for (const name of attributes) renderAttribute(node, name);
    }
  }

  function start() {
    render(document.body);
    new MutationObserver(changes => {
      for (const change of changes) {
        if (change.type === 'attributes') renderAttribute(change.target, change.attributeName);
        else if (change.type === 'characterData') renderText(change.target);
        else for (const node of change.addedNodes) if (node.isConnected) render(node);
      }
    }).observe(document.body, {subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: attributes});
  }

  globalThis.RiverKorean = {add, translate, render, start};
  if (typeof window === 'undefined') return;
  // Native dialogs keep their original return values and user input.
  for (const name of ['confirm', 'alert', 'prompt']) {
    const original = window[name].bind(window);
    window[name] = (message, ...args) => original(translate(message), ...args);
  }
  // Only these solver canvases draw interface text outside the document.
  const fillText = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (text, ...args) {
    if (['convergence-chart', 'equity-chart', 'rep-canvas'].includes(this.canvas.id)) text = translate(text);
    return fillText.call(this, text, ...args);
  };
})();
