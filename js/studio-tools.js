/** STUDIO-TOOLS · Интерактивный Граф Связей, Diff Было/Стало, Undo-журнал, Типографика, Глобальная замена **/
(function () {
  'use strict';

  const FORBIDDEN_RE = /(Арма|Мурей|Валтас|Камайн|Нитор)/i;

  const TOOLS_SPEC = [
    {
      type: 'function',
      function: {
        name: 'search_vault',
        description: 'Поиск файлов и фрагментов текста по активной Вселенной и папке входящих.',
        parameters: {
          type: 'object',
          properties: {
            query: { type: 'string', description: 'Ключевое слово, имя героя, сектора или имя папки' }
          },
          required: ['query']
        }
      }
    },
    {
      type: 'function',
      function: {
        name: 'read_file',
        description: 'Прочитать содержимое файла из репозитория по точному пути.',
        parameters: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'Путь к файлу от корня репозитория' }
          },
          required: ['path']
        }
      }
    },
    {
      type: 'function',
      function: {
        name: 'replace_in_file',
        description: 'Точечная замена фрагмента текста в существующем файле канона или досье.',
        parameters: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'Путь к файлу' },
            old_text: { type: 'string', description: 'Точный исходный фрагмент (как было)' },
            new_text: { type: 'string', description: 'Новый текст (как стало)' },
            reason: { type: 'string', description: 'Причина правки для истории Git' }
          },
          required: ['path', 'old_text', 'new_text']
        }
      }
    },
    {
      type: 'function',
      function: {
        name: 'write_file',
        description: 'Создать новый файл или полностью перезаписать существующий (с сохранением копии для отката).',
        parameters: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'Путь к файлу' },
            content: { type: 'string', description: 'Полный текст файла в формате Markdown' },
            reason: { type: 'string', description: 'Описание изменения' }
          },
          required: ['path', 'content']
        }
      }
    },
    {
      type: 'function',
      function: {
        name: 'remember_fact',
        description: 'Записать важное сюжетное решение, изменение статуса героя или правило в Память Архива.',
        parameters: {
          type: 'object',
          properties: {
            fact: { type: 'string', description: 'Краткая и точная формулировка факта' },
            category: { type: 'string', description: 'Категория: Сюжет, Персонаж, Канон, Артефакт, Ружьё' }
          },
          required: ['fact']
        }
      }
    }
  ];

  /* ---------- Журнал резервных копий для кнопки «↩️ Откатить правку» ---------- */
  const UNDO_STACK = [];
  let currentTurnBackups = [];

  function beginTurnTracking() {
    currentTurnBackups = [];
  }

  function finishTurnTracking() {
    if (!currentTurnBackups.length) return null;
    const id = 'undo_' + Date.now();
    UNDO_STACK.push({ id, items: [...currentTurnBackups] });
    currentTurnBackups = [];
    return id;
  }

  async function undoTurn(undoId) {
    const entry = UNDO_STACK.find(x => x.id === undoId);
    if (!entry) throw new Error('Снимок для отката не найден');
    for (const item of [...entry.items].reverse()) {
      await ghApi.writeFile(item.path, item.prevText, `Откат правки ИИ: ${item.path}`);
    }
    return entry.items.length;
  }

  async function backupBeforeWrite(path) {
    try {
      const existing = await ghApi.readFile(path, true);
      if (!currentTurnBackups.some(b => b.path === path)) {
        currentTurnBackups.push({ path, prevText: existing.text });
      }
    } catch (e) {
      // Новый файл — при откате помечаем как отменённый
      if (!currentTurnBackups.some(b => b.path === path)) {
        currentTurnBackups.push({ path, prevText: '[ОТМЕНЕНО ОТКАТОМ — МОЖНО УДАЛИТЬ]' });
      }
    }
  }

  /* ---------- Выполнение инструментов ИИ ---------- */
  async function executeTool(name, args) {
    const u = GH.activeUniv;

    if (name === 'search_vault') {
      const q = String(args.query || '').toLowerCase();
      const hits = [];
      for (const f of GH.tree) {
        if (GH.shieldOn && ghApi.isSpoilerPath(f.path)) continue;
        if (!f.path.startsWith(u + '/') && !f.path.startsWith('00_Издательство_и_Межмирье/')) continue;
        if (f.path.toLowerCase().includes(q)) {
          hits.push(`📄 [Путь] ${f.path}`);
          continue;
        }
        if (f.path.endsWith('.md') && hits.length < 18) {
          const data = await ghApi.readFile(f.path).catch(() => null);
          if (data && data.text.toLowerCase().includes(q)) {
            const idx = data.text.toLowerCase().indexOf(q);
            const snippet = data.text.slice(Math.max(0, idx - 80), idx + 140).replace(/\n/g, ' ');
            hits.push(`📄 ${f.path}: «…${snippet}…»`);
          }
        }
      }
      return hits.length ? hits.join('\n') : `По запросу «${args.query}» совпадений не найдено.`;
    }

    if (name === 'read_file') {
      if (GH.shieldOn && ghApi.isSpoilerPath(args.path)) {
        return 'ДОСТУП ЗАБЛОКИРОВАН: включён Щит спойлеров (_secret_ файл).';
      }
      const f = await ghApi.readFile(args.path, true);
      return f.text;
    }

    if (name === 'replace_in_file') {
      if (FORBIDDEN_RE.test(args.new_text)) {
        return 'ОШИБКА АВТО-ЦЕНЗОРА: Запрещено записывать старые имена (Арма, Мурей, Валтас, Камайн, Нитор)!';
      }
      const f = await ghApi.readFile(args.path, true);
      if (!f.text.includes(args.old_text)) {
        return `Не удалось найти точный фрагмент old_text в файле ${args.path}. Прочитай файл заново через read_file.`;
      }
      await backupBeforeWrite(args.path);
      const updated = f.text.replace(args.old_text, args.new_text);
      await ghApi.writeFile(args.path, updated, args.reason || `Правка в ${args.path}`);
      return `✅ Успешно обновлено в ${args.path}`;
    }

    if (name === 'write_file') {
      if (FORBIDDEN_RE.test(args.content)) {
        return 'ОШИБКА АВТО-ЦЕНЗОРА: В тексте обнаружены запрещённые имена (Арма, Мурей, Валтас, Камайн, Нитор)! Очисти их и повтори.';
      }
      await backupBeforeWrite(args.path);
      await ghApi.writeFile(args.path, args.content, args.reason || `Запись ${args.path}`);
      return `✅ Файл сохранён: ${args.path}`;
    }

    if (name === 'remember_fact') {
      if (FORBIDDEN_RE.test(args.fact)) {
        return 'ОШИБКА АВТО-ЦЕНЗОРА: Запрещённое имя в факте.';
      }
      const memPath = `${u}/00_Ядро_и_Память/Память_Архива.md`;
      let prev = '# Память Архива\n\n';
      try {
        const ex = await ghApi.readFile(memPath, true);
        prev = ex.text;
      } catch (e) {}
      await backupBeforeWrite(memPath);
      const stamp = new Date().toLocaleDateString('ru-RU');
      const cat = args.category || 'Сюжет';
      const next = prev.trimEnd() + `\n- **[${stamp} · ${cat}]** ${args.fact}\n`;
      await ghApi.writeFile(memPath, next, `Память Архива: ${cat}`);
      return `🧠 Записано в Память Архива (${cat}).`;
    }

    return `Неизвестный инструмент: ${name}`;
  }

  /* ---------- Сборка умного контекста (включая Собеседника №2 в RP и Эталон стиля) ---------- */
  async function buildSmartContext(opts) {
    const u = GH.activeUniv;
    const attached = [];
    const blocks = [];

    const tryAttach = async (path, label) => {
      if (!path) return;
      if (GH.shieldOn && ghApi.isSpoilerPath(path)) return;
      try {
        const f = await ghApi.readFile(path);
        attached.push(path);
        blocks.push(`=== ${label} (${path}) ===\n${f.text.slice(0, 12000)}`);
      } catch (e) {}
    };

    await tryAttach(`${u}/00_Ядро_и_Память/Канон_и_Законы.md`, 'КАНОН И ЗАКОНЫ ВСЕЛЕННОЙ');
    await tryAttach(`${u}/00_Ядро_и_Память/Память_Архива.md`, 'ПАМЯТЬ АРХИВА');
    await tryAttach(`${u}/00_Ядро_и_Память/Стиль_и_Тон_Автора.md`, 'СТИЛЬ-ПРОФИЛЬ АВТОРА');
    await tryAttach(opts.worldPath, 'АКТИВНЫЙ СЕКТОР / МИР СЦЕНЫ');
    await tryAttach(opts.bookFolder, 'АКТИВНАЯ КНИГА');

    if (opts.charFolder) {
      await tryAttach(opts.charFolder, 'ПЕРСОНАЖ №1 (ДОСЬЕ И HOME_WORLD)');
      const speechPath = opts.charFolder.replace('/_index.md', '/Речевой_Портрет_RP.md');
      if (speechPath !== opts.charFolder) await tryAttach(speechPath, 'РЕЧЕВОЙ ПОРТРЕТ ПЕРСОНАЖА №1');
    }

    if (opts.charFolder2) {
      await tryAttach(opts.charFolder2, 'СОБЕСЕДНИК №2 (ДЛЯ ДУЭЛИ RP)');
      const speechPath2 = opts.charFolder2.replace('/_index.md', '/Речевой_Портрет_RP.md');
      if (speechPath2 !== opts.charFolder2) await tryAttach(speechPath2, 'РЕЧЕВОЙ ПОРТРЕТ СОБЕСЕДНИКА №2');
    }

    if (Array.isArray(opts.extraFiles)) {
      for (const ep of opts.extraFiles) {
        await tryAttach(ep, 'ПРИКРЕПЛЁННЫЙ ФАЙЛ');
      }
    }

    const modeRules = {
      canon: 'Ты Архивариус-хранитель мультивселенной. Ищи противоречия, проверяй хронологию, соблюдай правила авто-цензора и раскладывай файлы по структуре папок.',
      rp: 'Ты Мастер ролевой сцены (RP). Веди диалог строго от лица выбранного персонажа (или разыгрывай сцену между Персонажем №1 и Собеседником №2). ЖЁСТКИЙ ЗАПРЕТ НА МЕТАГЕЙМИНГ: герой знает ТОЛЬКО факты своего home_world и visited_worlds.',
      writer: 'Ты литературный соавтор. Пиши живым, атмосферным языком без нейросетевых штампов («ледяной взгляд», «в воздухе повисло напряжение»), опираясь на сенсорику выбранного Сектора и актуальные ранения/состояние героев.',
      draft: 'Ты помощник по наброскам и поэпизодникам. Помогай быстро накидывать сцены, ветки What-If и сохранять их в 07_Мастерская_Набросков/.'
    };

    const sysText = [
      `Ты встроенный ИИ-движок студии Omniverse Studio Pro. Активная Вселенная: ${u}.`,
      modeRules[opts.mode] || modeRules.canon,
      'АБСОЛЮТНЫЙ ЗАПРЕТ (АВТО-ЦЕНЗОР): Никогда не используй старые запрещённые имена: Арма, Мурей, Валтас, Камайн, Нитор.',
      GH.shieldOn
        ? 'ЩИТ СПОЙЛЕРОВ ВКЛЮЧЕН: Не упоминай закрытые тайны сюжета.'
        : 'РЕЖИМ ДЕМИУРГА: Тебе открыты все тайны Вселенной.',
      blocks.join('\n\n')
    ].join('\n\n');

    return { sysText, attached };
  }

  /* ---------- Интерактивный Граф Связей (SVG) и Ружья Чехова ---------- */
  async function buildGraphData() {
    const u = GH.activeUniv;
    const nodes = new Map();
    const edges = [];

    // Собираем всех персонажей как узлы
    const charFiles = GH.tree.filter(f => f.path.startsWith(`${u}/03_Персонажи_и_Варианты/`) && (f.path.endsWith('_index.md') || f.path.split('/').length === 3));
    for (const cf of charFiles) {
      const f = await ghApi.readFile(cf.path).catch(() => ({ meta: {} }));
      const name = f.meta.title || cf.path.replace(`${u}/03_Персонажи_и_Варианты/`, '').replace('/_index.md', '').replace(/\.md$/, '');
      nodes.set(name, { name, world: f.meta.home_world || 'Мир не указан', path: cf.path });
    }

    // Парсим Матрица_Связей.md
    const matrixPath = `${u}/00_Ядро_и_Память/Матрица_Связей.md`;
    try {
      const mf = await ghApi.readFile(matrixPath);
      const lines = mf.text.split('\n');
      for (const rawLine of lines) {
        if (GH.shieldOn && rawLine.includes('||')) continue;
        // Формат строки: - Герой А — Герой Б: тип связи (описание) или таблица | Герой А | Герой Б | Связь |
        const m1 = rawLine.match(/^[-*]\s*\**([^—–\-:|]+?)\**\s*[—–\-]+\s*\**([^:|]+?)\**\s*:\s*(.+)$/);
        const m2 = rawLine.match(/^\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|/);
        if (m1) {
          const a = m1[1].trim(), b = m1[2].trim(), rel = m1[3].trim();
          if (!nodes.has(a)) nodes.set(a, { name: a, world: 'Упомянут в матрице', path: '' });
          if (!nodes.has(b)) nodes.set(b, { name: b, world: 'Упомянут в матрице', path: '' });
          edges.push({ from: a, to: b, label: rel });
        } else if (m2 && !m2[1].includes('---') && !/Персонаж|Герой|Кто/i.test(m2[1])) {
          const a = m2[1].trim(), b = m2[2].trim(), rel = m2[3].trim();
          if (!nodes.has(a)) nodes.set(a, { name: a, world: 'Упомянут в матрице', path: '' });
          if (!nodes.has(b)) nodes.set(b, { name: b, world: 'Упомянут в матрице', path: '' });
          edges.push({ from: a, to: b, label: rel });
        }
      }
    } catch (e) {}

    // Считаем Ружья Чехова по всей Вселенной
    const gunsCharged = GH.tree.filter(f => f.path.startsWith(u + '/') && f.path.includes('Ружья_Чехова/01_Заряженные/') && f.path.endsWith('.md'));
    const gunsFired = GH.tree.filter(f => f.path.startsWith(u + '/') && f.path.includes('Ружья_Чехова/02_Выстрелившие/') && f.path.endsWith('.md'));

    return {
      nodes: Array.from(nodes.values()),
      edges,
      gunsCharged: gunsCharged.map(g => g.path.split('/').pop().replace('.md', '').replace(/_/g, ' ')),
      gunsFired: gunsFired.map(g => g.path.split('/').pop().replace('.md', '').replace(/_/g, ' '))
    };
  }

  /* ---------- Умная книжная типографика (— и «ёлочки») ---------- */
  function typographText(raw) {
    return String(raw || '')
      .replace(/(^|\n)\s*-\s+/g, '$1— ')
      .replace(/\s+-\s+/g, ' — ')
      .replace(/"([^"\n]+)"/g, '«$1»')
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/\n{3,}/g, '\n\n');
  }

  /* ---------- Статистика книг (главы, слова, время чтения) ---------- */
  async function getBooksStats() {
    const u = GH.activeUniv;
    const bookIndexes = GH.tree.filter(f => (f.path.startsWith(`${u}/05_Книги_и_Рукописи/`) || f.path.startsWith(`${u}/08_Книги_и_Рукописи/`)) && f.path.endsWith('_index.md'));
    const stats = [];

    for (const bi of bookIndexes) {
      const folder = bi.path.replace('/_index.md', '');
      const title = folder.split('/').pop().replace(/_/g, ' ');
      const chapters = GH.tree.filter(f => f.path.startsWith(folder + '/') && f.path.endsWith('.md') && !f.path.endsWith('_index.md') && !f.path.includes('Ружья_Чехова'));
      let words = 0;
      for (const ch of chapters) {
        const d = await ghApi.readFile(ch.path).catch(() => ({ body: '' }));
        const m = String(d.body || '').trim().match(/\S+/g);
        if (m) words += m.length;
      }
      stats.push({
        folder,
        title,
        chaptersCount: chapters.length,
        words,
        readMins: Math.max(1, Math.round(words / 180))
      });
    }
    return stats;
  }

  /* ---------- Глобальный поиск и авто-замена с проверкой цензора ---------- */
  async function globalReplaceAll(findStr, replaceStr) {
    if (!findStr) throw new Error('Укажите текст для поиска');
    if (FORBIDDEN_RE.test(replaceStr)) {
      throw new Error('Заблокировано Авто-цензором: нельзя заменять на запрещённое имя!');
    }
    const u = GH.activeUniv;
    const files = GH.tree.filter(f => f.path.startsWith(u + '/') && f.path.endsWith('.md'));
    let changedFiles = 0;
    let totalHits = 0;

    for (const f of files) {
      const data = await ghApi.readFile(f.path, true).catch(() => null);
      if (!data || !data.text.includes(findStr)) continue;
      const parts = data.text.split(findStr);
      totalHits += parts.length - 1;
      await ghApi.writeFile(f.path, parts.join(replaceStr), `Глобальная замена: ${findStr} -> ${replaceStr}`);
      changedFiles++;
    }
    return { changedFiles, totalHits };
  }

  /* ---------- Компилятор книг (.fb2 / .md) с режимом «Для бета-ридера» ---------- */
  async function compileBook(folderPath, bookTitle, fmt = 'fb2', cleanForBeta = true) {
    const chapters = GH.tree
      .filter(f => f.path.startsWith(folderPath + '/') && f.path.endsWith('.md') && !f.path.endsWith('_index.md') && !f.path.includes('Ружья_Чехова'))
      .sort((a, b) => a.path.localeCompare(b.path));

    if (!chapters.length) throw new Error('В этой книге пока нет файлов глав!');

    const parts = [];
    for (const ch of chapters) {
      const f = await ghApi.readFile(ch.path);
      let body = f.body;
      if (cleanForBeta) {
        body = body.replace(/\|\|[\s\S]*?\|\|/g, '').replace(/<!--[\s\S]*?-->/g, '');
      }
      parts.push({
        title: f.meta.title || ch.path.split('/').pop().replace('.md', '').replace(/_/g, ' '),
        body: typographText(body)
      });
    }

    if (fmt === 'md') {
      const md = `# ${bookTitle}\n\n` + parts.map(p => `## ${p.title}\n\n${p.body}`).join('\n\n---\n\n');
      return { filename: `${bookTitle}.md`, content: md, mime: 'text/markdown;charset=utf-8' };
    }

    const escXml = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const sections = parts.map(p => {
      const paras = p.body.split(/\n+/).filter(Boolean).map(line => `<p>${escXml(line)}</p>`).join('\n');
      return `<section><title><p>${escXml(p.title)}</p></title>\n${paras}\n</section>`;
    }).join('\n');

    const fb2 = `<?xml version="1.0" encoding="utf-8"?>
<FictionBook xmlns="http://gribuser.ru">
  <description><title-info><book-title>${escXml(bookTitle)}</book-title><lang>ru</lang></title-info></description>
  <body>${sections}</body>
</FictionBook>`;
    return { filename: `${bookTitle}.fb2`, content: fb2, mime: 'application/x-fictionbook+xml;charset=utf-8' };
  }

  /* ---------- Диагностика канона ---------- */
  async function runDiagnostics() {
    const u = GH.activeUniv;
    const files = GH.tree.filter(f => f.path.startsWith(u + '/') && f.path.endsWith('.md'));
    const issues = [];
    for (const f of files) {
      const data = await ghApi.readFile(f.path).catch(() => ({ text: '' }));
      const m = data.text.match(FORBIDDEN_RE);
      if (m) issues.push(`🚫 Найдено запрещённое имя «${m[0]}» в файле: ${f.path}`);
    }
    return issues.length
      ? `Найдены нарушения (${issues.length}):\n\n` + issues.join('\n')
      : `✅ Проверка завершена! Проверено файлов: ${files.length}. Нарушений канона и запрещённых имён не обнаружено.`;
  }

  window.studioTools = {
    TOOLS_SPEC,
    executeTool,
    buildSmartContext,
    buildGraphData,
    typographText,
    getBooksStats,
    globalReplaceAll,
    compileBook,
    runDiagnostics,
    beginTurnTracking,
    finishTurnTracking,
    undoTurn
  };
})();
