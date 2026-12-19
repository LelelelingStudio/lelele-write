/* lelele-write / graph.js  人物关系图谱（SVG 纯前端） */
(function () {
  'use strict';

  function render(mount, characters, onSelect) {
    mount.innerHTML = '';
    if (!characters.length) {
      mount.appendChild(WUI.el('div', { class: 'small muted', text: window.WI18N.t('graphEmpty') }));
      return;
    }
    const W = mount.clientWidth || 260, H = 220;
    const svg = WUI.el('svg', { viewBox: '0 0 ' + W + ' ' + H, style: 'width:100%;height:220px' });

    const n = characters.length;
    const cx = W / 2, cy = H / 2, R = Math.min(W, H) / 2 - 30;
    const nodes = characters.map(function (c, i) {
      const ang = (Math.PI * 2 * i) / n - Math.PI / 2;
      return { c: c, x: cx + R * Math.cos(ang), y: cy + R * Math.sin(ang) };
    });

    // 关系连线
    nodes.forEach(function (node) {
      (node.c.relations || []).forEach(function (rel) {
        const target = nodes.find(function (x) { return x.c.id === rel.targetId; });
        if (!target) return;
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', node.x); line.setAttribute('y1', node.y);
        line.setAttribute('x2', target.x); line.setAttribute('y2', target.y);
        line.setAttribute('stroke', 'var(--line)');
        line.setAttribute('stroke-dasharray', '4 3');
        svg.appendChild(line);
      });
    });

    nodes.forEach(function (node) {
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.style.cursor = 'pointer';
      const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      circle.setAttribute('cx', node.x); circle.setAttribute('cy', node.y); circle.setAttribute('r', 22);
      circle.setAttribute('fill', 'var(--accent-soft)'); circle.setAttribute('stroke', 'var(--accent)');
      const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      text.setAttribute('x', node.x); text.setAttribute('y', node.y + 4);
      text.setAttribute('text-anchor', 'middle'); text.setAttribute('font-size', '11');
      text.textContent = (node.c.name || '?').slice(0, 4);
      g.appendChild(circle); g.appendChild(text);
      g.addEventListener('click', function () { if (onSelect) onSelect(node.c); });
      svg.appendChild(g);
    });
    mount.appendChild(svg);
  }

  window.WGraph = { render };
})();
