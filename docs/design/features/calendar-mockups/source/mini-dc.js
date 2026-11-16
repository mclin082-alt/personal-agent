// Minimal stand-in for the canvas runtime: evaluates renderVals() once and expands
// {{holes}}, <sc-for> and <sc-if> so a .dc.html file can be screenshotted outside the canvas.
(function () {
  class DCLogic { constructor() { this.props = {}; this.state = {}; } setState() {} forceUpdate() {} }
  window.DCLogic = DCLogic;
  document.addEventListener('DOMContentLoaded', () => {
    const src = document.querySelector('script[data-dc-script]').textContent;
    const Component = new Function('DCLogic', src + '\nreturn Component;')(DCLogic);
    const vals = new Component().renderVals() || {};
    const root = document.querySelector('x-dc');
    const helmet = root.querySelector('helmet');
    if (helmet) { document.head.insertAdjacentHTML('beforeend', helmet.innerHTML); helmet.remove(); }
    const look = (path, scope) => path.trim().split('.').reduce((o, k) => (o == null ? o : o[k]), scope);
    const fill = (s, scope) => s.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (_, p) => { const v = look(p, scope); return v == null ? '' : String(v); });
    function walk(node, scope) {
      for (const child of [...node.childNodes]) {
        if (child.nodeType === 3) { child.textContent = fill(child.textContent, scope); continue; }
        if (child.nodeType !== 1) continue;
        const tag = child.tagName.toLowerCase();
        if (tag === 'sc-for') {
          const list = look(child.getAttribute('list').replace(/[{}]/g, ''), scope) || [];
          const as = child.getAttribute('as');
          const frag = document.createDocumentFragment();
          list.forEach((item, i) => {
            const box = document.createElement('div'); box.innerHTML = child.innerHTML;
            walk(box, Object.assign({}, scope, { [as]: item, $index: i }));
            while (box.firstChild) frag.appendChild(box.firstChild);
          });
          child.replaceWith(frag); continue;
        }
        if (tag === 'sc-if') {
          const ok = look(child.getAttribute('value').replace(/[{}]/g, ''), scope);
          if (!ok) { child.remove(); continue; }
          walk(child, scope); child.replaceWith(...child.childNodes); continue;
        }
        for (const a of [...child.attributes]) if (a.value.includes('{{')) child.setAttribute(a.name, fill(a.value, scope));
        walk(child, scope);
      }
    }
    walk(root, vals);
    document.body.dataset.ready = '1';
  });
})();
