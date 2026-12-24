/** STUDIO-TOOLS · Инструменты ИИ-агента, Context Builder, Граф связей и Компилятор книг **/
(function () {
  'use strict';

  /* ---------- 1. СПЕЦИФИКАЦИЯ ИНСТРУМЕНТОВ ДЛЯ ИИ-АГЕНТА ---------- */
  const TOOLS_SPEC = [
    {
      type: 'function',
      function: {
        name: 'search_vault',
        description: 'Поиск файлов и текста в активной Вселенной по ключевым словам или тегам.',
        parameters: {
          type: 'object',
          properties: { query: { type: 'string', description: 'Поисковый запрос' } },
          required: ['query']
        }
      }
    },
    {
      type: 'function',
      function: {
        name: 'read_file',
        description: 'Прочитать содержимое любого файла из базы по его пути.',
        parameters: {
          type: 'object',
          properties: { path: { type: 'string', description: 'Полный путь к файлу в репозитории' } },
          required: ['path']
        }
      }
    },
    {
      type: 'function',
      function: {
        name: 'replace_in_file',
        description: 'Точечно заменить фрагмент текста в файле (для правки канона, анкет и глав).',
        parameters: {
          type: 'object',
          properties: {
            path: { type: 'string' },
            old_text: { type: 'string', description: 'Точный старый фрагмент' },
            new_text: { type: 'string', description: 'Новый текст' }
          },
          required: ['path', 'old_text', 'new_text']
        }
      }
    },
    {
      type: 'function',
      function: {
        name: 'write_file',
        description: 'Создать новый файл или полностью перезаписать существующий (анкету, главу, набросок).',
        parameters: {
          type: 'object',
          properties: {
            path: { type: 'string' },
            content: { type: 'string' }
          },
          required: ['path', 'content']
        }
      }
    },
    {
      type: 'function',
      function: {
        name: 'remember_fact',
        description: 'Записать важное утверждённое решение, факт или итог в Память Архива на GitHub.',
        parameters: {
          type: 'object',
          properties: {
            summary: { type: 'string', description: 'Краткая суть решения для запоминания' }
          },
          required: ['summary']
        }
      }
    }
  ];

  /* ---------- 2. ВЫПОЛНЕНИЕ ИНСТРУМЕНТОВ АГЕНТА ---------- */
  async function executeTool(name, args) {
    const u = GH.activeUniv;
    if (name === 'search_vault') {
      const q = String(args.query || '').toLowerCase();
      const hits = [];
      for (const f of GH.tree) {
        if (!f.path.startsWith(u) && !f.path.startsWith('00_')) continue;
        if (GH.shieldOn && ghApi.isSpoilerPath(f.path)) continue;
        if (f.path.toLowerCase().includes(q)) hits.push(f.path);
        else if (GH.cache[f.path] && GH.cache[f.path].text.toLowerCase().includes(q)) hits.push(f.path);
      }
      return hits.length ? `Найдены файлы:\n${hits.slice(0, 20).join('\n')}` : 'Совпадений не найдено.';
    }

    if (name === 'read_file') {
      if (GH.shieldOn && ghApi.isSpoilerPath(args.path)) {
        return 'Доступ заблокирован Щитом спойлеров. Отключите щит в боковой панели, чтобы читать тайные файлы.';
      }
      const f = await ghApi.readFile(args.path);
      return ghApi.sanitizeTextForAI(f.text).slice(0, 25000);
    }

    if (name === 'replace_in_file') {
      const f = await ghApi.readFile(args.path);
      if (!f.text.includes(args.old_text)) {
        return `Ошибка: фрагмент не найден в файле ${args.path}. Проверь точное написание.`;
      }
      const updated = f.text.replace(args.old_text, args.new_text);
      await ghApi.writeFile(args.path, updated, `ИИ-правка канона: ${args.path}`);
      return `✅ Файл ${args.path} успешно обновлён и сохранён в GitHub.`;
    }

    if (name === 'write_file') {
      await ghApi.writeFile(args.path, args.content, `ИИ-запись: ${args.path}`);
      return `✅ Файл ${args.path} записан в GitHub.`;
    }

    if (name === 'remember_fact') {
      const dt = new Date();
      const ym = `${dt.getFullYear()}_${String(dt.getMonth() + 1).padStart(2, '0')}`;
      const stamp = dt.toLocaleString('ru-RU');
      const memPath = `${u}/00_Ядро_и_Память/Память_Архива/${ym}.md`;
      let cur = '';
      try { cur = (await ghApi.readFile(memPath)).text; } catch (e) { cur = `# Журнал памяти (${ym})\n`; }
      const next = `${cur.trim()}\n\n### [${stamp}]\n${args.summary.trim()}\n`;
      await ghApi.writeFile(memPath, next, 'Обновление Памяти Архива');
      return `🧠 Записано в ${memPath}`;
    }

    return 'Неизвестный инструмент';
  }

  /* ---------- 3. УМНЫЙ СБОРЩИК КОНТЕКСТА (С ИЗОЛЯЦИЕЙ МИРОВ И СПОЙЛЕРОВ) ---------- */
  async function buildSmartContext({ mode, worldPath, charFolder, bookFolder, extraFiles = [] }) {
    const u = GH.activeUniv;
    const attached = [];

    async function tryAttach(path, label) {
      if (!path || (GH.shieldOn && ghApi.isSpoilerPath(path))) return;
      if (!GH.tree.some(f => f.path === path)) return;
      try {
        const f = await ghApi.readFile(path);
        attached.push({ path, label, text: ghApi.sanitizeTextForAI(f.text).slice(0, 12000) });
      } catch (e) {}
    }

    await tryAttach(`${u}/00_Ядро_и_Память/Канон_и_Законы.md`, 'Канон и Законы');

    const memFiles = GH.tree.filter(f => f.path.startsWith(`${u}/00_Ядро_и_Память/Память_Архива/`) && f.path.endsWith('.md')).sort((a, b) => b.path.localeCompare(a.path));
    if (memFiles[0]) await tryAttach(memFiles[0].path, 'Свежая Память Архива');

    if (worldPath) {
      const baseDir = worldPath.replace(/\/_index\.md$/, '');
      await tryAttach(`${baseDir}/_index.md`, 'Паспорт Мира');
      const worldSub = GH.tree.filter(f => f.path.startsWith(baseDir + '/') && f.path.endsWith('.md')).slice(0, 4);
      for (const wf of worldSub) await tryAttach(wf.path, 'Лор Мира');
    }

    if (charFolder) {
      const cDir = charFolder.replace(/\/_index\.md$/, '');
      await tryAttach(`${cDir}/_index.md`, 'Паспорт Героя (Основной мир)');
      await tryAttach(`${cDir}/Маршрут_по_Мирам.md`, 'Маршрут по Мирам');
      if (mode === 'rp') {
        await tryAttach(`${cDir}/Речевой_Портрет_RP.md`, 'Речевой портрет');
        await tryAttach(`${cDir}/RP_Карточка_Быстрая.md`, 'RP Карточка');
      } else {
        await tryAttach(`${cDir}/Психология_и_Границы.md`, 'Психология героя');
      }
    }

    if (bookFolder) {
      const bDir = bookFolder.replace(/\/_index\.md$/, '');
      await tryAttach(`${bDir}/_index.md`, 'Паспорт Книги');
      const guns = GH.tree.filter(f => f.path.startsWith(`${bDir}/Ружья_Чехова/01_Заряженные/`) && f.path.endsWith('.md')).slice(0, 5);
      for (const g of guns) await tryAttach(g.path, 'Заряженное ружьё книги');
    }

    for (const ep of extraFiles) await tryAttach(ep, 'Выбрано вручную');

    const rolePrompts = {
      canon: 'Ты — Главный Архивариус и Хранитель Канона. Проверяй факты, хронологию и связи. Используй инструменты read_file, replace_in_file, write_file и remember_fact для правки файлов на GitHub по запросу автора.',
      rp: 'Ты — Мастер Ролевой Игры (RP). Отыгрывай выбранного персонажа максимально живо, опираясь на его Основной мир (home_world), Маршрут по мирам и Речевой портрет. СТРОГО соблюдай анти-метагейминг: персонаж знает только то, что есть в его текущем контексте.',
      writer: 'Ты — Профессиональный Соавтор и Писатель художественной прозы. Пиши атмосферные, глубокие главы в стиле автора, соблюдая законы выбранного Мира и Ружья Чехова активной книги.',
      draft: 'Ты — Генератор Скетчей и Поэпизодников. Помогай быстро набрасывать сцены, диалоги и ветки «What-If», сохраняя их в папку 07_Мастерская_Набросков.'
    };

    const sysText =
      `${rolePrompts[mode] || rolePrompts.canon}\n` +
      `Активная Вселенная: ${u}. Щит спойлеров: ${GH.shieldOn ? 'ВКЛЮЧЁН (тайны скрыты)' : 'ВЫКЛЮЧЕН (Режим Демиурга)'}.\n` +
      `Отвечай по-русски. Если меняешь или создаёшь файлы, всегда соблюдай правила авто-цензора.\n\n` +
      (attached.length ? '=== АКТИВНЫЙ КОНТЕКСТ ИЗ БАЗЫ ===\n' + attached.map(a => `--- [${a.label}: ${a.path}] ---\n${a.text}`).join('\n\n') : '');

    return { sysText, attached };
  }

  /* ---------- 4. ИНТЕРАКТИВНЫЙ ГРАФ СВЯЗЕЙ (VIS-NETWORK) ---------- */
  async function renderUniverseGraph(containerId) {
    const el = document.getElementById(containerId);
    if (!el || typeof vis === 'undefined') return;
    const u = GH.activeUniv;
    const nodes = [{ id: 'ROOT', label: u.replace(/^\d+_/, ''), shape: 'diamond', size: 28, color: '#ffffff', font: { color: '#fff', size: 15 } }];
    const edges = [];
    const seen = new Set(['ROOT']);

    const relevant = GH.tree.filter(f => f.path.startsWith(u + '/') && f.path.endsWith('.md') && (!GH.shieldOn || !ghApi.isSpoilerPath(f.path)));

    for (const f of relevant) {
      const rel = f.path.slice(u.length + 1);
      const parts = rel.split('/');
      if (parts[0].startsWith('02_Сектора_и_Миры') && parts.length >= 2) {
        const secId = `sec:${parts[1]}`;
        if (!seen.has(secId) && !parts[1].startsWith('_')) {
          seen.add(secId);
          nodes.push({ id: secId, label: parts[1].replace(/^Сектор_\d+_/, ''), shape: 'dot', size: 20, color: '#f59e0b', font: { color: '#fcd34d' } });
          edges.push({ from: 'ROOT', to: secId, color: '#444' });
        }
        if (parts.length >= 3 && !parts[2].endsWith('.md') && !parts[2].startsWith('01_')) {
          const wId = `world:${parts[2]}`;
          if (!seen.has(wId)) {
            seen.add(wId);
            nodes.push({ id: wId, label: parts[2].replace(/^(Мир|Планета)_/, ''), shape: 'dot', size: 15, color: '#38bdf8', path: f.path, font: { color: '#bae6fd' } });
            edges.push({ from: secId, to: wId, color: '#38bdf8' });
          }
        }
      }

      if (parts[0].startsWith('03_Персонажи') && parts.length >= 2) {
        const charName = parts[1].replace(/\.md$/, '');
        const cId = `char:${charName}`;
        if (!seen.has(cId)) {
          seen.add(cId);
          nodes.push({ id: cId, label: charName.replace(/_/g, ' '), shape: 'dot', size: 13, color: '#a855f7', path: f.path, font: { color: '#e9d5ff' } });
          edges.push({ from: 'ROOT', to: cId, dashes: true, color: 'rgba(168,85,247,0.4)' });
        }
        const cached = GH.cache[f.path];
        if (cached && cached.meta) {
          if (cached.meta.home_world) {
            const hwId = `world:${cached.meta.home_world}`;
            if (seen.has(hwId)) edges.push({ from: cId, to: hwId, label: 'основной мир', color: '#22c55e', width: 2 });
          }
          (cached.links || []).forEach(lk => {
            const targetId = `char:${lk.replace(/\s+/g, '_')}`;
            if (seen.has(targetId) && targetId !== cId) {
              edges.push({ from: cId, to: targetId, dashes: [4, 4], color: '#ec4899' });
            }
          });
        }
      }
    }

    const net = new vis.Network(el, { nodes: new vis.DataSet(nodes), edges: new vis.DataSet(edges) }, {
      physics: { barnesHut: { gravitationalConstant: -3500, springLength: 110 } },
      interaction: { hover: true }
    });
    return net;
  }

  /* ---------- 5. КОМПИЛЯТОР КНИГ (.FB2 / .MD) И ПРОВЕРКА КАНОНА ---------- */
  async function compileBook(folderPrefix, bookTitle, format = 'fb2') {
    const chapters = GH.tree
      .filter(f => f.path.startsWith(folderPrefix) && f.path.endsWith('.md') && !f.path.endsWith('_index.md') && !f.path.includes('Ружья_Чехова'))
      .sort((a, b) => a.path.localeCompare(b.path));

    if (!chapters.length) throw new Error('В выбранной папке книги нет глав (.md)');

    const parts = [];
    for (const ch of chapters) {
      const f = await ghApi.readFile(ch.path);
      parts.push({ title: f.meta.title || ch.path.split('/').pop().replace(/\.md$/, ''), body: f.body });
    }

    if (format === 'md') {
      const md = `# ${bookTitle}\n\n` + parts.map(p => `## ${p.title}\n\n${p.body.trim()}`).join('\n\n---\n\n');
      return { filename: `${bookTitle}.md`, content: md, mime: 'text/markdown' };
    }

    const escXml = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const sections = parts.map(p => {
      const paras = p.body.split('\n').filter(l => l.trim()).map(l => `<p>${escXml(l.replace(/^#+\s*/, ''))}</p>`).join('\n');
      return `<section><title><p>${escXml(p.title)}</p></title>\n${paras}\n</section>`;
    }).join('\n');

    const fb2 = `<?xml version="1.0" encoding="utf-8"?>
<FictionBook xmlns="http://gribuser.ru">
  <description><title-info><book-title>${escXml(bookTitle)}</book-title><lang>ru</lang></title-info></description>
  <body>${sections}</body>
</FictionBook>`;
    return { filename: `${bookTitle}.fb2`, content: fb2, mime: 'application/xml' };
  }

  async function runDiagnostics() {
    const u = GH.activeUniv;
    const files = GH.tree.filter(f => f.path.startsWith(u + '/') && f.path.endsWith('.md'));
    const report = [`🩺 Диагностика Вселенной: ${u}`, `Всего текстовых файлов: ${files.length}`, ''];
    let issues = 0;

    for (const f of files) {
      const data = await ghApi.readFile(f.path);
      const err = ghApi.checkCensor(f.path, data.text);
      if (err) {
        issues++;
        report.push(`❌ [Цензор] ${f.path} → ${err}`);
      }
    }
    if (!issues) report.push('✅ Запрещённых имён и нарушений канона не обнаружено!');
    return report.join('\n');
  }

  window.studioTools = {
    TOOLS_SPEC, executeTool, buildSmartContext, renderUniverseGraph, compileBook, runDiagnostics
  };
})();
