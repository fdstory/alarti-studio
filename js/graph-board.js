/** GRAPH-BOARD · v3.0: Интерактивная тактическая карта связей (Drag&Drop, Зум, Группировка по мирам, Редактор связей) **/
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const GB = {
    nodes: [],
    edges: [],
    timelineLines: [],
    gunsCharged: [],
    gunsFired: [],
    positions: JSON.parse(localStorage.getItem('omni.graph_pos_v1') || '{}'),
    selectedNode: null,
    filterWorld: '',
    searchQ: '',
    pan: { x: 0, y: 0, scale: 1 },
    dragNode: null,
    panStart: null
  };

  function savePositions() {
    try {
      localStorage.setItem('omni.graph_pos_v1', JSON.stringify(GB.positions));
    } catch (e) {}
  }

  function classifyEdgeColor(label) {
    const l = String(label || '').toLowerCase();
    if (/враг|соперник|конфликт|ненавист|убийц|предател|противник|бой/i.test(l)) return { color: '#ef4444', tag: '🔴 Конфликт' };
    if (/союз|друг|напарник|довери|поддерж|любов|брат|сестр|семь/i.test(l)) return { color: '#22c55e', tag: '🟢 Союз / Близкие' };
    if (/наставник|ученик|долг|учител|глав|подчин|командир/i.test(l)) return { color: '#f59e0b', tag: '🟡 Иерархия / Наставник' };
    if (/тайн|секрет|шпион|скрыт|подозр/i.test(l)) return { color: '#a855f7', tag: '🟣 Тайна' };
    return { color: '#38bdf8', tag: '🔵 Связь' };
  }

  async function loadGraphData() {
    const u = GH.activeUniv;
    const nodesMap = new Map();
    const edges = [];

    const charFiles = GH.tree.filter(f =>
      f.path.startsWith(`${u}/03_Персонажи_и_Варианты/`) &&
      (f.path.endsWith('_index.md') || f.path.split('/').length === 3) &&
      !f.path.endsWith('README.md')
    );

    const loadedChars = await ghApi.readMany(charFiles.map(c => c.path), 8, false);

    for (const cf of charFiles) {
      const f = loadedChars.get(cf.path) || { meta: {}, body: '' };
      const name = f.meta.title || cf.path.replace(`${u}/03_Персонажи_и_Варианты/`, '').replace('/_index.md', '').replace(/\.md$/, '');
      nodesMap.set(name, {
        name,
        world: (f.meta.home_world || 'Не указан').replace(/_/g, ' '),
        path: cf.path,
        excerpt: (f.body || '').replace(/[#*>-]/g, '').trim().slice(0, 180)
      });
    }

    const matrixPath = `${u}/00_Ядро_и_Память/Матрица_Связей.md`;
    try {
      const mf = await ghApi.readFile(matrixPath, false);
      const lines = mf.text.split('\n');
      for (const rawLine of lines) {
        if (GH.shieldOn && rawLine.includes('||')) continue;
        const m1 = rawLine.match(/^[-*]\s*\**([^—–\-:|]+?)\**\s*[—–\-]+\s*\**([^:|]+?)\**\s*:\s*(.+)$/);
        const m2 = rawLine.match(/^\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|/);
        let a = '', b = '', rel = '';
        if (m1) { a = m1[1].trim(); b = m1[2].trim(); rel = m1[3].trim(); }
        else if (m2 && !m2[1].includes('---') && !/Персонаж|Герой|Кто/i.test(m2[1])) { a = m2[1].trim(); b = m2[2].trim(); rel = m2[3].trim(); }

        if (a && b && rel) {
          if (!nodesMap.has(a)) nodesMap.set(a, { name: a, world: 'Упомянут в матрице', path: '', excerpt: '' });
          if (!nodesMap.has(b)) nodesMap.set(b, { name: b, world: 'Упомянут в матрице', path: '', excerpt: '' });
          edges.push({ from: a, to: b, label: rel, style: classifyEdgeColor(rel) });
        }
      }
    } catch (e) {}

    const gunsCharged = GH.tree.filter(f => f.path.startsWith(u + '/') && f.path.includes('Ружья_Чехова/01_Заряженные/') && f.path.endsWith('.md') && !f.path.endsWith('README.md'));
    const gunsFired = GH.tree.filter(f => f.path.startsWith(u + '/') && f.path.includes('Ружья_Чехова/02_Выстрелившие/') && f.path.endsWith('.md') && !f.path.endsWith('README.md'));

    let timelineLines = [];
    try {
      const tf = await ghApi.readFile(`${u}/00_Ядро_и_Память/Таймлайн.md`, false);
      timelineLines = tf.text.split('\n').filter(l => /^[-*]\s+/.test(l.trim())).map(l => l.trim().replace(/^[-*]\s+/, ''));
    } catch (e) {}

    GB.nodes = Array.from(nodesMap.values());
    GB.edges = edges;
    GB.timelineLines = timelineLines;
    GB.gunsCharged = gunsCharged.map(g => g.path.split('/').pop().replace('.md', '').replace(/_/g, ' '));
    GB.gunsFired = gunsFired.map(g => g.path.split('/').pop().replace('.md', '').replace(/_/g, ' '));

    ensureInitialPositions(false);
  }

  function ensureInitialPositions(forceGroupByWorld = false) {
    const u = GH.activeUniv;
    if (!GB.positions[u]) GB.positions[u] = {};
    const posMap = GB.positions[u];

    if (forceGroupByWorld) {
      const byWorld = new Map();
      GB.nodes.forEach(n => {
        if (!byWorld.has(n.world)) byWorld.set(n.world, []);
        byWorld.get(n.world).push(n);
      });
      const worlds = Array.from(byWorld.keys());
      const cols = Math.max(1, Math.ceil(Math.sqrt(worlds.length)));
      worlds.forEach((wName, wi) => {
        const cx = 220 + (wi % cols) * 380;
        const cy = 180 + Math.floor(wi / cols) * 280;
        const group = byWorld.get(wName);
        const r = Math.min(130, 45 + group.length * 16);
        group.forEach((n, ni) => {
          const ang = (2 * Math.PI * ni) / group.length - Math.PI / 2;
          posMap[n.name] = { x: Math.round(cx + r * Math.cos(ang)), y: Math.round(cy + r * Math.sin(ang)) };
        });
      });
      savePositions();
      return;
    }

    const cx = 460, cy = 250, r = Math.max(140, Math.min(220, GB.nodes.length * 22));
    GB.nodes.forEach((n, i) => {
      if (!posMap[n.name]) {
        const ang = (2 * Math.PI * i) / Math.max(1, GB.nodes.length) - Math.PI / 2;
        posMap[n.name] = { x: Math.round(cx + r * Math.cos(ang)), y: Math.round(cy + r * Math.sin(ang)) };
      }
    });
    savePositions();
  }

  async function renderGraphBoard(callbacks) {
    const container = $('graphContainer');
    if (!container) return;

    container.innerHTML = '<div class="empty-msg">Строю тактическую карту связей из локального кэша…</div>';
    await loadGraphData();

    const worldsList = [...new Set(GB.nodes.map(n => n.world))];

    container.innerHTML = `
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:12px;flex-wrap:wrap">
        <h2 style="flex:1;min-width:200px">🕸 Тактическая Карта Связей и Хронология</h2>
        <input id="gbSearchInp" class="field" style="width:170px;margin:0" placeholder="🔍 Найти героя…" value="${esc(GB.searchQ)}">
        <select id="gbWorldSel" class="field" style="width:auto;margin:0">
          <option value="">🌍 Все миры (${worldsList.length})</option>
          ${worldsList.map(w => `<option value="${esc(w)}" ${GB.filterWorld === w ? 'selected' : ''}>${esc(w)}</option>`).join('')}
        </select>
        <button class="btn" id="gbGroupBtn" title="Разложить героев по кластерам их миров">🪐 По мирам</button>
        <button class="btn" id="gbAddEdgeBtn">+ Связь</button>
        <button class="btn p" id="gbRefreshBtn">🔄</button>
      </div>

      <div class="graph-layout">
        <div class="graph-wrap" id="gbCanvasWrap">
          <div class="graph-hud">
            <button class="btn" id="gbZoomIn" title="Приблизить">➕</button>
            <button class="btn" id="gbZoomOut" title="Отдалить">➖</button>
            <button class="btn" id="gbZoomReset" title="Сбросить масштаб">🎯 Центр</button>
          </div>
          <svg id="gbSvg" viewBox="0 0 920 520"></svg>
          <div class="graph-legend">
            <span>🟢 Союз</span>
            <span>🔴 Конфликт</span>
            <span>🟡 Наставник</span>
            <span>🟣 Тайна</span>
            <span style="color:var(--txt3)">· Тяните карточки мышкой</span>
          </div>
        </div>

        <div class="graph-side" id="gbSidePanel"></div>
      </div>

      <div class="grid">
        <div class="card">
          <div style="display:flex;align-items:center;justify-content:space-between">
            <h3>⏳ Мульти-таймлайн (${GB.timelineLines.length})</h3>
            <button class="btn" id="gbEditTimeBtn">✎</button>
          </div>
          <div style="margin-top:8px;display:flex;flex-direction:column;gap:6px;max-height:200px;overflow-y:auto;font-size:12px">
            ${GB.timelineLines.length ? GB.timelineLines.map(t => `<div style="padding:5px 8px;border-left:2px solid var(--info);background:var(--bg2);border-radius:4px">${esc(t)}</div>`).join('') : '<span style="color:var(--txt3)">Заполните Таймлайн.md для отображения хронологии.</span>'}
          </div>
        </div>
        <div class="card">
          <h3>🔫 Ружья Чехова (${GB.gunsCharged.length} / ${GB.gunsFired.length})</h3>
          <div style="margin-top:8px;font-size:12px;display:flex;flex-direction:column;gap:5px;max-height:200px;overflow-y:auto">
            ${GB.gunsCharged.map(g => `<div style="color:var(--warn)">🟠 Заряжено: <b>${esc(g)}</b></div>`).join('')}
            ${GB.gunsFired.map(g => `<div style="color:var(--ok)">🟢 Выстрелило: ${esc(g)}</div>`).join('')}
            ${(!GB.gunsCharged.length && !GB.gunsFired.length) ? '<span style="color:var(--txt3)">Карточки в папках Ружья_Чехова пока не добавлены.</span>' : ''}
          </div>
        </div>
      </div>
    `;

    $('gbSearchInp').oninput = e => { GB.searchQ = e.target.value.trim().toLowerCase(); drawSvg(callbacks); };
    $('gbWorldSel').onchange = e => { GB.filterWorld = e.target.value; drawSvg(callbacks); };
    $('gbGroupBtn').onclick = () => { ensureInitialPositions(true); GB.pan = { x: 0, y: 0, scale: 1 }; drawSvg(callbacks); };
    $('gbRefreshBtn').onclick = () => renderGraphBoard(callbacks);
    $('gbEditTimeBtn').onclick = () => callbacks?.openFile?.(`${GH.activeUniv}/00_Ядро_и_Память/Таймлайн.md`);
    $('gbAddEdgeBtn').onclick = () => openAddEdgeDialog(callbacks);

    $('gbZoomIn').onclick = () => { GB.pan.scale = Math.min(2.2, GB.pan.scale + 0.15); applyTransform(); };
    $('gbZoomOut').onclick = () => { GB.pan.scale = Math.max(0.45, GB.pan.scale - 0.15); applyTransform(); };
    $('gbZoomReset').onclick = () => { GB.pan = { x: 0, y: 0, scale: 1 }; applyTransform(); };

    setupSvgInteractions(callbacks);
    drawSvg(callbacks);
    renderSideDetails(callbacks);
  }

  function applyTransform() {
    const vp = $('gbViewport');
    if (vp) vp.setAttribute('transform', `translate(${GB.pan.x}, ${GB.pan.y}) scale(${GB.pan.scale})`);
  }

  function drawSvg(callbacks) {
    const svg = $('gbSvg');
    if (!svg) return;

    const u = GH.activeUniv;
    const posMap = GB.positions[u] || {};

    const visibleNodes = GB.nodes.filter(n => {
      if (GB.filterWorld && n.world !== GB.filterWorld) return false;
      if (GB.searchQ && !n.name.toLowerCase().includes(GB.searchQ) && !n.world.toLowerCase().includes(GB.searchQ)) return false;
      return true;
    });
    const visSet = new Set(visibleNodes.map(n => n.name));

    const visibleEdges = GB.edges.filter(e => visSet.has(e.from) && visSet.has(e.to));

    if (!visibleNodes.length) {
      svg.innerHTML = `<text x="460" y="260" text-anchor="middle" fill="#71717a" font-size="14">Нет героев по выбранному фильтру. Нажмите «🪐 По мирам» или создайте героя во вкладке «📇 Герои».</text>`;
      return;
    }

    const linesSvg = visibleEdges.map(e => {
      const p1 = posMap[e.from] || { x: 200, y: 200 };
      const p2 = posMap[e.to] || { x: 400, y: 200 };
      const mx = (p1.x + p2.x) / 2;
      const my = (p1.y + p2.y) / 2;
      const isHighlight = GB.selectedNode && (e.from === GB.selectedNode || e.to === GB.selectedNode);
      const opacity = !GB.selectedNode || isHighlight ? '0.85' : '0.18';
      const w = isHighlight ? '3' : '1.8';

      return `
        <g opacity="${opacity}">
          <line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke="${e.style.color}" stroke-width="${w}" />
          <rect x="${mx - 58}" y="${my - 10}" width="116" height="19" rx="6" fill="#141418" stroke="${e.style.color}" stroke-width="1" />
          <text x="${mx}" y="${my + 3}" text-anchor="middle" fill="#ececef" font-size="10" font-family="sans-serif">${esc(e.label.slice(0, 19))}</text>
        </g>
      `;
    }).join('');

    const nodesSvg = visibleNodes.map(n => {
      const p = posMap[n.name] || { x: 300, y: 250 };
      const isSel = GB.selectedNode === n.name;
      const isNeighbor = GB.selectedNode && GB.edges.some(e => (e.from === GB.selectedNode && e.to === n.name) || (e.to === GB.selectedNode && e.from === n.name));
      const opacity = !GB.selectedNode || isSel || isNeighbor ? '1' : '0.35';
      const stroke = isSel ? '#ffffff' : (isNeighbor ? '#a78bfa' : '#7c5cfc');

      return `
        <g class="g-node" data-gname="${esc(n.name)}" transform="translate(${p.x}, ${p.y})" opacity="${opacity}">
          <rect class="node-box" x="-64" y="-26" width="128" height="52" rx="12" fill="#1c1c22" stroke="${stroke}" stroke-width="${isSel ? 2.5 : 1.5}" />
          <circle cx="-42" cy="0" r="14" fill="#7c5cfc" />
          <text x="-42" y="4" text-anchor="middle" fill="#fff" font-size="11" font-weight="bold">${esc(n.name.slice(0, 2).toUpperCase())}</text>
          <text x="-20" y="-3" fill="#ececef" font-size="11.5" font-weight="600">${esc(n.name.slice(0, 13))}</text>
          <text x="-20" y="12" fill="#a1a1aa" font-size="9.5">${esc(n.world.slice(0, 15))}</text>
        </g>
      `;
    }).join('');

    svg.innerHTML = `<g id="gbViewport" transform="translate(${GB.pan.x}, ${GB.pan.y}) scale(${GB.pan.scale})">${linesSvg}${nodesSvg}</g>`;

    svg.querySelectorAll('.g-node').forEach(g => {
      g.onpointerdown = e => {
        e.stopPropagation();
        const name = g.dataset.gname;
        GB.selectedNode = name;
        const p = (GB.positions[u] || {})[name] || { x: 300, y: 250 };
        GB.dragNode = { name, startX: e.clientX, startY: e.clientY, origX: p.x, origY: p.y, moved: false };
        drawSvg(callbacks);
        renderSideDetails(callbacks);
      };
    });
  }

  function setupSvgInteractions(callbacks) {
    const svg = $('gbSvg');
    if (!svg) return;
    const u = GH.activeUniv;

    svg.onpointerdown = e => {
      if (e.target === svg) {
        GB.selectedNode = null;
        GB.panStart = { x: e.clientX - GB.pan.x, y: e.clientY - GB.pan.y };
        drawSvg(callbacks);
        renderSideDetails(callbacks);
      }
    };

    window.onpointermove = e => {
      if (GB.dragNode) {
        const dx = (e.clientX - GB.dragNode.startX) / GB.pan.scale;
        const dy = (e.clientY - GB.dragNode.startY) / GB.pan.scale;
        if (Math.abs(dx) > 3 || Math.abs(dy) > 3) GB.dragNode.moved = true;
        if (!GB.positions[u]) GB.positions[u] = {};
        GB.positions[u][GB.dragNode.name] = {
          x: Math.round(GB.dragNode.origX + dx),
          y: Math.round(GB.dragNode.origY + dy)
        };
        drawSvg(callbacks);
      } else if (GB.panStart) {
        GB.pan.x = e.clientX - GB.panStart.x;
        GB.pan.y = e.clientY - GB.panStart.y;
        applyTransform();
      }
    };

    window.onpointerup = () => {
      if (GB.dragNode) {
        if (GB.dragNode.moved) savePositions();
        GB.dragNode = null;
      }
      GB.panStart = null;
    };

    svg.onwheel = e => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.1 : -0.1;
      GB.pan.scale = Math.max(0.45, Math.min(2.2, GB.pan.scale + delta));
      applyTransform();
    };
  }

  function renderSideDetails(callbacks) {
    const side = $('gbSidePanel');
    if (!side) return;

    if (!GB.selectedNode) {
      side.innerHTML = `
        <h3>📌 Карточка узла</h3>
        <p style="font-size:12px;color:var(--txt2)">Кликните на любого героя на карте слева, чтобы увидеть его связи, открыть досье или отправить в RP.</p>
        <div style="border-top:1px solid var(--line);padding-top:10px;margin-top:4px">
          <div style="font-size:12px;color:var(--txt2)">Всего героев на карте: <b>${GB.nodes.length}</b></div>
          <div style="font-size:12px;color:var(--txt2)">Активных связей: <b>${GB.edges.length}</b></div>
        </div>
        <button class="btn" id="gbOpenMatrixSide" style="margin-top:auto">✎ Открыть Матрица_Связей.md</button>
      `;
      $('gbOpenMatrixSide').onclick = () => callbacks?.openFile?.(`${GH.activeUniv}/00_Ядро_и_Память/Матрица_Связей.md`);
      return;
    }

    const node = GB.nodes.find(n => n.name === GB.selectedNode);
    const rels = GB.edges.filter(e => e.from === GB.selectedNode || e.to === GB.selectedNode);

    side.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between">
        <h3>👤 ${esc(node.name)}</h3>
        <button class="iconbtn" id="gbClearSel">✕</button>
      </div>
      <div style="font-size:11.5px;color:var(--accent2)">Мир: <b>${esc(node.world)}</b></div>
      ${node.excerpt ? `<div style="font-size:12px;color:var(--txt2);background:var(--bg3);padding:8px;border-radius:8px">${esc(node.excerpt)}…</div>` : ''}

      <div style="font-size:11.5px;font-weight:600;margin-top:4px">Связи героя (${rels.length}):</div>
      <div style="display:flex;flex-direction:column;gap:5px;max-height:170px;overflow-y:auto">
        ${rels.length ? rels.map(r => {
          const other = r.from === node.name ? r.to : r.from;
          return `<div style="font-size:11.5px;padding:5px 8px;background:var(--bg3);border-left:3px solid ${r.style.color};border-radius:5px">
            <b>${esc(other)}</b>: ${esc(r.label)}
          </div>`;
        }).join('') : '<span style="font-size:11.5px;color:var(--txt3)">Пока нет прописанных связей.</span>'}
      </div>

      <div style="display:flex;flex-direction:column;gap:6px;margin-top:auto">
        <button class="btn p" id="gbNodeAddRel">+ Добавить связь для героя</button>
        ${node.path ? `<button class="btn" id="gbNodeRp">🎭 Отыграть в RP</button>` : ''}
        ${node.path ? `<button class="btn" id="gbNodeEdit">✎ Открыть досье</button>` : ''}
      </div>
    `;

    $('gbClearSel').onclick = () => { GB.selectedNode = null; drawSvg(callbacks); renderSideDetails(callbacks); };
    $('gbNodeAddRel').onclick = () => openAddEdgeDialog(callbacks, node.name);
    if ($('gbNodeRp')) $('gbNodeRp').onclick = () => callbacks?.startRp?.(node.path, node.name);
    if ($('gbNodeEdit')) $('gbNodeEdit').onclick = () => callbacks?.openFile?.(node.path);
  }

  async function openAddEdgeDialog(callbacks, prefillFrom = '') {
    if (GB.nodes.length < 2) {
      callbacks?.toast?.('Нужно минимум 2 героя для создания связи!');
      return;
    }
    const names = GB.nodes.map(n => n.name);
    const from = prefillFrom || prompt(`Первый персонаж (${names.join(', ')}):`, names[0]);
    if (!from) return;
    const to = prompt(`Второй персонаж (${names.filter(x => x !== from).join(', ')}):`, names.find(x => x !== from) || '');
    if (!to) return;
    const rel = prompt(`Характер связи между «${from}» и «${to}» (например: союзники, наставник и ученик, скрытые враги):`);
    if (!rel) return;

    const u = GH.activeUniv;
    const matrixPath = `${u}/00_Ядро_и_Память/Матрица_Связей.md`;
    let prev = '# Матрица Связей Персонажей\n\n';
    try {
      const f = await ghApi.readFile(matrixPath, false);
      prev = f.text;
    } catch (e) {}

    await ghApi.writeFile(matrixPath, prev.trimEnd() + `\n- ${from.trim()} — ${to.trim()}: ${rel.trim()}\n`, `Новая связь: ${from} — ${to}`);
    callbacks?.toast?.(`🔗 Связь «${from} — ${to}» добавлена!`);
    await renderGraphBoard(callbacks);
  }

  window.graphBoard = { renderGraphBoard };
})();
