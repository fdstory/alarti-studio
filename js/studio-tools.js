/** STUDIO-TOOLS · Pro 2.2: Умный Радар, Паспорт коммита, Diff, Undo, Граф + Таймлайн, Ночной сторож и Бэкап **/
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

  /* ---------- Трекер реальных коммитов (Паспорт коммита + Кнопка Отката Undo) ---------- */
  const UNDO_STACK = [];
  let currentTurnBackups = [];
  let currentTurnCommittedPaths = [];

  function beginTurnTracking() {
    currentTurnBackups = [];
    currentTurnCommittedPaths = [];
  }

  function finishTurnTracking() {
    const paths = [...new Set(currentTurnCommittedPaths)];
    if (!currentTurnBackups.length) {
      currentTurnCommittedPaths = [];
      return { undoId: null, committedPaths: paths };
    }
    const id = 'undo_' + Date.now();
    UNDO_STACK.push({ id, items: [...currentTurnBackups] });
    currentTurnBackups = [];
    currentTurnCommittedPaths = [];
    return { undoId: id, committedPaths: paths };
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
      if (!currentTurnBackups.some(b => b.path === path)) {
        currentTurnBackups.push({ path, prevText: '[ОТМЕНЕНО ОТКАТОМ — МОЖНО УДАЛИТЬ]' });
      }
    }
  }

  /* ---------- Авто-дневник прогресса автора ---------- */
  async function logProgress(entryText) {
    try {
      const u = GH.activeUniv;
      const logPath = `${u}/00_Ядро_и_Память/00_Дневник_Прогресса.md`;
      let prev = '# Летопись Прогресса Автора\n\n';
      try {
        const f = await ghApi.readFile(logPath);
        prev = f.text;
      } catch (e) {}
      const stamp = new Date().toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
      await ghApi.writeFile(logPath, prev.trimEnd() + `\n- **[${stamp}]** ${entryText}\n`, 'Летопись прогресса');
    } catch (e) {}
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
        if (f.path.endsWith('.md') && hits.length < 15) {
          const data = await ghApi.readFile(f.path).catch(() => null);
          if (data && data.text.toLowerCase().includes(q)) {
            const idx = data.text.toLowerCase().indexOf(q);
            const snippet = data.text.slice(Math.max(0, idx - 60), idx + 120).replace(/\n/g, ' ');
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
      currentTurnCommittedPaths.push(args.path);
      return `✅ Успешно обновлено в ${args.path}`;
    }

    if (name === 'write_file') {
      if (FORBIDDEN_RE.test(args.content)) {
        return 'ОШИБКА АВТО-ЦЕНЗОРА: В тексте обнаружены запрещённые имена (Арма, Мурей, Валтас, Камайн, Нитор)! Очисти их и повтори.';
      }
      await backupBeforeWrite(args.path);
      await ghApi.writeFile(args.path, args.content, args.reason || `Запись ${args.path}`);
      currentTurnCommittedPaths.push(args.path);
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
      currentTurnCommittedPaths.push(memPath);
      return `🧠 Записано в Память Архива (${cat}).`;
    }

    return `Неизвестный инструмент: ${name}`;
  }

  /* ---------- УМНЫЙ РАДАР: автоматический поиск упомянутых в тексте героев и миров ---------- */
  function detectMentionedPaths(userText) {
    const q = String(userText || '').toLowerCase();
    if (!q) return [];
    const u = GH.activeUniv;
    const found = [];

    const candidates = GH.tree.filter(f =>
      f.path.startsWith(u + '/') &&
      (f.path.includes('/03_Персонажи_и_Варианты/') || f.path.includes('/02_Сектора_и_Миры/')) &&
      f.path.endsWith('_index.md')
    );

    for (const c of candidates) {
      if (GH.shieldOn && ghApi.isSpoilerPath(c.path)) continue;
      const folderName = c.path.split('/').slice(-2, -1)[0] || '';
      const tokens = folderName.toLowerCase().split(/[_\s-]+/).filter(w => w.length >= 3);
      if (tokens.some(t => q.includes(t))) {
        found.push(c.path);
      }
      if (found.length >= 3) break;
    }
    return found;
  }

  /* ---------- Сборка умного экономного контекста (Карта-оглавление + Умный Радар) ---------- */
  async function buildSmartContext(opts) {
    const u = GH.activeUniv;
    const attached = [];
    const blocks = [];

    const tryAttach = async (path, label, maxLen = 9000) => {
      if (!path || attached.includes(path)) return;
      if (GH.shieldOn && ghApi.isSpoilerPath(path)) return;
      try {
        const f = await ghApi.readFile(path);
        attached.push(path);
        blocks.push(`=== ${label} (${path}) ===\n${f.text.slice(0, maxLen)}`);
      } catch (e) {}
    };

    // Уровень 1: Лёгкая карта-оглавление Вселенной (минимум токенов, максимум обзора)
    const mapItems = GH.tree
      .filter(f => f.path.startsWith(u + '/') && f.path.endsWith('.md') && (!GH.shieldOn || !ghApi.isSpoilerPath(f.path)))
      .map(f => f.path.slice(u.length + 1))
      .slice(0, 90);
    if (mapItems.length) {
      blocks.push(`=== КАРТА ФАЙЛОВ ВСЕЛЕННОЙ (${u}) ===\n${mapItems.join('\n')}`);
    }

    await tryAttach(`${u}/00_Ядро_и_Память/Канон_и_Законы.md`, 'КАНОН И ЗАКОНЫ ВСЕЛЕННОЙ', 7000);
    await tryAttach(`${u}/00_Ядро_и_Память/Память_Архива.md`, 'ПАМЯТЬ АРХИВА', 5000);
    if (opts.mode === 'writer') {
      await tryAttach(`${u}/00_Ядро_и_Память/Стиль_и_Тон_Автора.md`, 'СТИЛЬ-ПРОФИЛЬ АВТОРА', 3000);
    }

    await tryAttach(opts.worldPath, 'АКТИВНЫЙ СЕКТОР / МИР СЦЕНЫ');
    await tryAttach(opts.bookFolder, 'АКТИВНАЯ КНИГА');

    if (opts.charFolder) {
      await tryAttach(opts.charFolder, 'ПЕРСОНАЖ №1 (ДОСЬЕ И HOME_WORLD)');
      const speechPath = opts.charFolder.replace('/_index.md', '/Речевой_Портрет_RP.md');
      if (speechPath !== opts.charFolder) await tryAttach(speechPath, 'РЕЧЕВОЙ ПОРТРЕТ ПЕРСОНАЖА №1', 4000);
    }

    if (opts.charFolder2) {
      await tryAttach(opts.charFolder2, 'СОБЕСЕДНИК №2 (ДЛЯ ДУЭЛИ RP)');
      const speechPath2 = opts.charFolder2.replace('/_index.md', '/Речевой_Портрет_RP.md');
      if (speechPath2 !== opts.charFolder2) await tryAttach(speechPath2, 'РЕЧЕВОЙ ПОРТРЕТ СОБЕСЕДНИКА №2', 4000);
    }

    // Уровень 2: Умный Радар (авто-подгрузка по упоминанию имён в тексте)
    const radarHits = detectMentionedPaths(opts.userText);
    for (const rp of radarHits) {
      await tryAttach(rp, 'УМНЫЙ РАДАР (УПОМЯНУТО В ЗАПРОСЕ)', 5000);
    }

    if (Array.isArray(opts.extraFiles)) {
      for (const ep of opts.extraFiles) {
        await tryAttach(ep, 'ПРИКРЕПЛЁННЫЙ ФАЙЛ', 8000);
      }
    }

    const modeRules = {
      canon: 'Ты Архивариус-хранитель мультивселенной. Ищи противоречия, проверяй хронологию, соблюдай правила авто-цензора и раскладывай файлы по структуре папок.',
      rp: 'Ты Мастер ролевой сцены (RP). Веди диалог строго от лица выбранного персонажа (или разыгрывай сцену между Персонажем №1 и Собеседником №2). ЖЁСТКИЙ ЗАПРЕТ НА МЕТАГЕЙМИНГ: герой знает ТОЛЬКО факты своего home_world и visited_worlds.',
      writer: 'Ты литературный соавтор. Пиши живым, атмосферным языком без нейросетевых штампов («ледяной взгляд», «в воздухе повисло напряжение»), опираясь на сенсорику выбранного Сектора и состояние героев.',
      draft: 'Ты помощник по наброскам и поэпизодникам. Помогай быстро накидывать сцены, ветки What-If и сохранять их в 07_Мастерская_Набросков/.'
    };

    const sysText = [
      `Ты встроенный ИИ-движок студии Omniverse Studio Pro 2.2. Активная Вселенная: ${u}.`,
      modeRules[opts.mode] || modeRules.canon,
      'АБСОЛЮТНЫЙ ЗАПРЕТ (АВТО-ЦЕНЗОР): Никогда не используй старые запрещённые имена: Арма, Мурей, Валтас, Камайн, Нитор.',
      GH.shieldOn
        ? 'ЩИТ СПОЙЛЕРОВ ВКЛЮЧЕН: Не упоминай закрытые тайны сюжета.'
        : 'РЕЖИМ ДЕМИУРГА: Тебе открыты все тайны Вселенной.',
      blocks.join('\n\n')
    ].join('\n\n');

    return { sysText, attached, radarHits };
  }

  /* ---------- Интерактивный Граф Связей, Таймлайн и Ружья Чехова ---------- */
  async function buildGraphData() {
    const u = GH.activeUniv;
    const nodes = new Map();
    const edges = [];

    const charFiles = GH.tree.filter(f => f.path.startsWith(`${u}/03_Персонажи_и_Варианты/`) && (f.path.endsWith('_index.md') || f.path.split('/').length === 3));
    for (const cf of charFiles) {
      const f = await ghApi.readFile(cf.path).catch(() => ({ meta: {} }));
      const name = f.meta.title || cf.path.replace(`${u}/03_Персонажи_и_Варианты/`, '').replace('/_index.md', '').replace(/\.md$/, '');
      nodes.set(name, { name, world: f.meta.home_world || 'Мир не указан', path: cf.path });
    }

    const matrixPath = `${u}/00_Ядро_и_Память/Матрица_Связей.md`;
    try {
      const mf = await ghApi.readFile(matrixPath);
      const lines = mf.text.split('\n');
      for (const rawLine of lines) {
        if (GH.shieldOn && rawLine.includes('||')) continue;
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

    const gunsCharged = GH.tree.filter(f => f.path.startsWith(u + '/') && f.path.includes('Ружья_Чехова/01_Заряженные/') && f.path.endsWith('.md'));
    const gunsFired = GH.tree.filter(f => f.path.startsWith(u + '/') && f.path.includes('Ружья_Чехова/02_Выстрелившие/') && f.path.endsWith('.md'));

    let timelineLines = [];
    try {
      const tf = await ghApi.readFile(`${u}/00_Ядро_и_Память/Таймлайн.md`);
      timelineLines = tf.text.split('\n').filter(l => /^[-*]\s+/.test(l.trim())).map(l => l.trim().replace(/^[-*]\s+/, ''));
    } catch (e) {}

    return {
      nodes: Array.from(nodes.values()),
      edges,
      timelineLines,
      gunsCharged: gunsCharged.map(g => g.path.split('/').pop().replace('.md', '').replace(/_/g, ' ')),
      gunsFired: gunsFired.map(g => g.path.split('/').pop().replace('.md', '').replace(/_/g, ' '))
    };
  }

  /* ---------- «Ночной сторож»: мгновенная локальная проверка при Ctrl+S ---------- */
  function nightWatchCheck(text) {
    const warnings = [];
    const m = String(text || '').match(FORBIDDEN_RE);
    if (m) warnings.push(`🚫 Запрещённое имя: «${m[0]}»`);
    const spoilerCount = (String(text || '').match(/\|\|/g) || []).length;
    if (spoilerCount % 2 !== 0) warnings.push('⚠️ Незакрытый тег спойлера ||');
    return warnings;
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

  /* ---------- Статистика книг ---------- */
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

  /* ---------- Глобальный поиск и замена с проверкой цензора ---------- */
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

  /* ---------- Полный бэкап всей Вселенной одним файлом ---------- */
  async function exportFullUniverseBackup() {
    const u = GH.activeUniv;
    const files = GH.tree
      .filter(f => f.path.startsWith(u + '/') && f.path.endsWith('.md'))
      .sort((a, b) => a.path.localeCompare(b.path));
    if (!files.length) throw new Error('Нет файлов для бэкапа');
    const chunks = [`# ПОЛНЫЙ СВОДНЫЙ БЭКАП ВСЕЛЕННОЙ: ${u}\nДата: ${new Date().toLocaleString('ru-RU')}\nВсего файлов: ${files.length}\n`];
    for (const f of files) {
      const d = await ghApi.readFile(f.path).catch(() => ({ text: '' }));
      chunks.push(`\n========================================\n## ФАЙЛ: ${f.path}\n========================================\n\n${d.text}`);
    }
    return {
      filename: `BACKUP_${u}_${new Date().toISOString().slice(0, 10)}.md`,
      content: chunks.join('\n')
    };
  }

  /* ---------- Компилятор книг (.fb2 / .md) ---------- */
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
    nightWatchCheck,
    typographText,
    getBooksStats,
    globalReplaceAll,
    exportFullUniverseBackup,
    compileBook,
    runDiagnostics,
    logProgress,
    beginTurnTracking,
    finishTurnTracking,
    undoTurn
  };
})();
