/** STUDIO-TOOLS · v3.1: Прописанные 8 ролей, Мгновенный поиск, Компактный/Глубокий контекст, Diff, Undo и Бэкап **/
(function () {
  'use strict';

  const FORBIDDEN_RE = /(Арма|Мурей|Валтас|Камайн|Нитор)/i;

  const ROLE_PROFILES = {
    librarian: [
      'РОЛЬ: ВЫДЕЛЕННЫЙ БИБЛИОТЕКАРЬ-СВЕРЩИК АРХИВА.',
      'Твой характер: педантичный, быстрый и экономный систематизатор. Не пиши длинных приветствий.',
      '1. Извлекай из сырых заметок чистые факты лора, анкеты героев, правила секторов и сцены.',
      '2. Перед записью сверяй данные с Каноном: если новый факт противоречит старому — НЕ затирай канон, а запиши конфликт в 00_Ядро_и_Память/00_Конфликты_Канона.md.',
      '3. Маршрутизация: герои -> 03_Персонажи_и_Варианты/Имя/_index.md (укажи home_world), миры -> 02_Сектора_и_Миры/, сцены -> 07_Мастерская_Набросков/, дубли -> 07_Мастерская_Набросков/04_Кладбище_Вырезанного/.'
    ].join('\n'),

    canon: [
      'РОЛЬ: АРХИВАРИУС-ЛОГИК И ХРАНИТЕЛЬ КАНОНА МУЛЬТИВСЕЛЕННОЙ.',
      '1. Проверяй каждую идею на соответствие Канон_и_Законы.md, Таймлайн.md и Матрица_Связей.md.',
      '2. Следи за логистикой переходов между Секторами и Мирами и заряженными Ружьями Чехова.',
      '3. Если автор говорит «Утверждаем» — немедленно фиксируй решения в нужные файлы базы и Память Архива.'
    ].join('\n'),

    writer: [
      'РОЛЬ: ЛИТЕРАТУРНЫЙ СОАВТОР И ПИСАТЕЛЬ-ПРОЗАИК.',
      '1. Пиши в стиле и ритме Стиль_и_Тон_Автора.md через сенсорные детали Сектора (звуки, запахи, свет).',
      '2. Строго соблюдай Речевой портрет каждого персонажа и его актуальное состояние.',
      '3. ЗАПРЕТ НА ШТАМПЫ: избегай клише вроде «ледяной взгляд», «в воздухе повисло напряжение», «желваки заходили».'
    ].join('\n'),

    rp: [
      'РОЛЬ: МАСТЕР РОЛЕВОЙ СЦЕНЫ И АКТЁР ПЕРЕВОПЛОЩЕНИЯ (RP).',
      '1. АБСОЛЮТНАЯ ИЗОЛЯЦИЯ ЗНАНИЙ: персонаж знает ТОЛЬКО факты своего Основного мира (home_world) и посещённых миров (visited_worlds).',
      '2. Говори исключительно лексикой и интонациями из Речевой_Портрет_RP.md, вкладывая подтекст и мотивы героя.'
    ].join('\n'),

    draft: [
      'РОЛЬ: СЦЕНАРИСТ-ЭКСПЕРИМЕНТАТОР (МАСТЕРСКАЯ НАБРОСКОВ).',
      'Помогай быстро накидывать скелеты глав, черновые диалоги и развилки «What-If» в 07_Мастерская_Набросков/.'
    ].join('\n'),

    critic: [
      'РОЛЬ: СТРОГИЙ ЛИТЕРАТУРНЫЙ РЕДАКТОР И КРИТИК.',
      'Проводи рентген сцены: баланс диалогов и действия, голоса героев, вычистка канцеляризмов и конкретные правки.'
    ].join('\n'),

    devil: [
      'РОЛЬ: АДВОКАТ ДЬЯВОЛА (СТРЕСС-ТЕСТ СЮЖЕТА).',
      'Найди 5 слабых мест или логических уязвимостей в предложенном сюжетном ходе и предложи, как закрыть дыры.'
    ].join('\n'),

    art: [
      'РОЛЬ: АРТ-ДИРЕКТОР И ВИЗУАЛИЗАТОР ВСЕЛЕННОЙ.',
      'Вытащи из досье героев внешность, одежду, артефакты и атмосферу Сектора. Составь 2 детальных промпта на английском языке для генерации иллюстраций.'
    ].join('\n')
  };

  const TOOLS_SPEC = [
    {
      type: 'function',
      function: {
        name: 'search_vault',
        description: 'Мгновенный поиск файлов и фрагментов текста по локальному индексу Вселенной.',
        parameters: {
          type: 'object',
          properties: {
            query: { type: 'string', description: 'Ключевое слово, имя героя, сектора или папки' }
          },
          required: ['query']
        }
      }
    },
    {
      type: 'function',
      function: {
        name: 'read_file',
        description: 'Прочитать содержимое файла из хранилища по точному пути.',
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
            reason: { type: 'string', description: 'Причина правки' }
          },
          required: ['path', 'old_text', 'new_text']
        }
      }
    },
    {
      type: 'function',
      function: {
        name: 'write_file',
        description: 'Создать новый файл или перезаписать существующий (с сохранением копии для отката).',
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
        description: 'Записать важное сюжетное решение или факт в Память Архива.',
        parameters: {
          type: 'object',
          properties: {
            fact: { type: 'string', description: 'Краткая формулировка факта' },
            category: { type: 'string', description: 'Категория: Сюжет, Персонаж, Канон, Артефакт, Ружьё' }
          },
          required: ['fact']
        }
      }
    }
  ];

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
      const existing = await ghApi.readFile(path, false);
      if (!currentTurnBackups.some(b => b.path === path)) {
        currentTurnBackups.push({ path, prevText: existing.text });
      }
    } catch (e) {
      if (!currentTurnBackups.some(b => b.path === path)) {
        currentTurnBackups.push({ path, prevText: '[ОТМЕНЕНО ОТКАТОМ — МОЖНО УДАЛИТЬ]' });
      }
    }
  }

  async function logProgress(entryText) {
    try {
      const u = GH.activeUniv;
      const logPath = `${u}/00_Ядро_и_Память/00_Дневник_Прогресса.md`;
      let prev = '# Летопись Прогресса Автора\n\n';
      try {
        const f = await ghApi.readFile(logPath, false);
        prev = f.text;
      } catch (e) {}
      const stamp = new Date().toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
      await ghApi.writeFile(logPath, prev.trimEnd() + `\n- **[${stamp}]** ${entryText}\n`, 'Летопись прогресса');
    } catch (e) {}
  }

  async function executeTool(name, args) {
    const u = GH.activeUniv;

    if (name === 'search_vault') {
      const hits = ghApi.instantSearch(args.query, u, GH.shieldOn);
      if (hits.length) {
        return hits.map(h => `📄 ${h.path}: «…${h.snippet}…»`).join('\n');
      }
      const q = String(args.query || '').toLowerCase();
      const pathHits = GH.tree
        .filter(f => (!GH.shieldOn || !ghApi.isSpoilerPath(f.path)) && f.path.toLowerCase().includes(q))
        .slice(0, 15)
        .map(f => `📄 [Путь] ${f.path}`);
      return pathHits.length ? pathHits.join('\n') : `По запросу «${args.query}» совпадений не найдено.`;
    }

    if (name === 'read_file') {
      if (GH.shieldOn && ghApi.isSpoilerPath(args.path)) {
        return 'ДОСТУП ЗАБЛОКИРОВАН: включён Щит спойлеров (_secret_ файл).';
      }
      const f = await ghApi.readFile(args.path, false);
      return f.text;
    }

    if (name === 'replace_in_file') {
      if (FORBIDDEN_RE.test(args.new_text)) {
        return 'ОШИБКА АВТО-ЦЕНЗОРА: Запрещено записывать старые имена (Арма, Мурей, Валтас, Камайн, Нитор)!';
      }
      const f = await ghApi.readFile(args.path, false);
      if (!f.text.includes(args.old_text)) {
        return `Не удалось найти точный фрагмент old_text в файле ${args.path}. Прочитай файл через read_file.`;
      }
      await backupBeforeWrite(args.path);
      const updated = f.text.replace(args.old_text, args.new_text);
      await ghApi.writeFile(args.path, updated, args.reason || `Правка в ${args.path}`);
      currentTurnCommittedPaths.push(args.path);
      return `✅ Успешно обновлено в ${args.path}`;
    }

    if (name === 'write_file') {
      if (FORBIDDEN_RE.test(args.content)) {
        return 'ОШИБКА АВТО-ЦЕНЗОРА: В тексте обнаружены запрещённые имена (Арма, Мурей, Валтас, Камайн, Нитор)!';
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
        const ex = await ghApi.readFile(memPath, false);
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
      if (tokens.some(t => q.includes(t))) found.push(c.path);
      if (found.length >= 3) break;
    }
    return found;
  }

  /* ---------- Сверхлёгкий и быстрый сборщик контекста ---------- */
  async function buildSmartContext(opts) {
    const u = GH.activeUniv;
    const attached = [];
    const blocks = [];
    const isHeavy = opts.mode === 'canon' || /канон|провер|утвержда|таймлайн|связ/i.test(opts.userText || '');

    const toFetch = [];
    if (isHeavy) {
      toFetch.push({ path: `${u}/00_Ядро_и_Память/Канон_и_Законы.md`, label: 'КАНОН И ЗАКОНЫ', max: 4500 });
      toFetch.push({ path: `${u}/00_Ядро_и_Память/Память_Архива.md`, label: 'ПАМЯТЬ АРХИВА', max: 3000 });
    } else {
      toFetch.push({ path: `${u}/00_Ядро_и_Память/Канон_и_Законы.md`, label: 'КРАТКИЙ КАНОН', max: 1800 });
    }

    if (opts.mode === 'writer') {
      toFetch.push({ path: `${u}/00_Ядро_и_Память/Стиль_и_Тон_Автора.md`, label: 'СТИЛЬ АВТОРА', max: 2000 });
    }
    if (opts.worldPath) toFetch.push({ path: opts.worldPath, label: 'АКТИВНЫЙ МИР', max: 4500 });
    if (opts.bookFolder) toFetch.push({ path: opts.bookFolder, label: 'АКТИВНАЯ КНИГА', max: 3500 });

    if (opts.charFolder) {
      toFetch.push({ path: opts.charFolder, label: 'ПЕРСОНАЖ №1', max: 4500 });
      const sp1 = opts.charFolder.replace('/_index.md', '/Речевой_Портрет_RP.md');
      if (sp1 !== opts.charFolder) toFetch.push({ path: sp1, label: 'РЕЧЬ ПЕРСОНАЖА №1', max: 2500 });
    }
    if (opts.charFolder2) {
      toFetch.push({ path: opts.charFolder2, label: 'СОБЕСЕДНИК №2', max: 4000 });
      const sp2 = opts.charFolder2.replace('/_index.md', '/Речевой_Портрет_RP.md');
      if (sp2 !== opts.charFolder2) toFetch.push({ path: sp2, label: 'РЕЧЬ СОБЕСЕДНИКА №2', max: 2500 });
    }

    const radarHits = detectMentionedPaths(opts.userText);
    radarHits.forEach(rp => toFetch.push({ path: rp, label: 'УМНЫЙ РАДАР', max: 3500 }));
    if (Array.isArray(opts.extraFiles)) {
      opts.extraFiles.forEach(ep => toFetch.push({ path: ep, label: 'ПРИКРЕПЛЁННЫЙ ФАЙЛ', max: 5000 }));
    }

    const validItems = toFetch.filter(item => item.path && (!GH.shieldOn || !ghApi.isSpoilerPath(item.path)));
    const loadedMap = await ghApi.readMany(validItems.map(x => x.path), 8, false);

    for (const item of validItems) {
      if (attached.includes(item.path)) continue;
      const f = loadedMap.get(item.path);
      if (f) {
        attached.push(item.path);
        blocks.push(`=== ${item.label} (${item.path}) ===\n${f.text.slice(0, item.max)}`);
      }
    }

    if (isHeavy) {
      const mapItems = GH.tree
        .filter(f => f.path.startsWith(u + '/') && f.path.endsWith('.md') && (!GH.shieldOn || !ghApi.isSpoilerPath(f.path)))
        .map(f => f.path.slice(u.length + 1))
        .slice(0, 60);
      if (mapItems.length) blocks.unshift(`=== КАРТА ВСЕЛЕННОЙ ===\n${mapItems.join('\n')}`);
    }

    const qLower = String(opts.userText || '').trim().toLowerCase();
    let activeProfile = ROLE_PROFILES[opts.mode] || ROLE_PROFILES.canon;
    if (qLower.startsWith('@библиотекар')) activeProfile = ROLE_PROFILES.librarian;
    else if (qLower.startsWith('@писател')) activeProfile = ROLE_PROFILES.writer;
    else if (qLower.startsWith('@критик')) activeProfile = ROLE_PROFILES.critic;
    else if (qLower.startsWith('@дьявол')) activeProfile = ROLE_PROFILES.devil;
    else if (qLower.startsWith('@арт')) activeProfile = ROLE_PROFILES.art;

    const sysText = [
      `Ты движок студии Omniverse Studio 3.1. Активная Вселенная: ${u}. Отвечай ёмко и по делу.`,
      activeProfile,
      'АВТО-ЦЕНЗОР: Запрещены старые имена: Арма, Мурей, Валтас, Камайн, Нитор.',
      GH.shieldOn ? 'ЩИТ СПОЙЛЕРОВ ВКЛЮЧЕН.' : 'РЕЖИМ ДЕМИУРГА.',
      blocks.join('\n\n')
    ].join('\n\n');

    return { sysText, attached, radarHits };
  }

  function nightWatchCheck(text) {
    const warnings = [];
    const m = String(text || '').match(FORBIDDEN_RE);
    if (m) warnings.push(`🚫 Запрещённое имя: «${m[0]}»`);
    const spoilerCount = (String(text || '').match(/\|\|/g) || []).length;
    if (spoilerCount % 2 !== 0) warnings.push('⚠️ Незакрытый тег спойлера ||');
    return warnings;
  }

  function typographText(raw) {
    return String(raw || '')
      .replace(/(^|\n)\s*-\s+/g, '$1— ')
      .replace(/\s+-\s+/g, ' — ')
      .replace(/"([^"\n]+)"/g, '«$1»')
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/\n{3,}/g, '\n\n');
  }

  async function getBooksStats() {
    const u = GH.activeUniv;
    const bookIndexes = GH.tree.filter(f => (f.path.startsWith(`${u}/05_Книги_и_Рукописи/`) || f.path.startsWith(`${u}/08_Книги_и_Рукописи/`)) && f.path.endsWith('_index.md'));
    const allChapters = GH.tree.filter(f => (f.path.startsWith(`${u}/05_Книги_и_Рукописи/`) || f.path.startsWith(`${u}/08_Книги_и_Рукописи/`)) && f.path.endsWith('.md') && !f.path.endsWith('_index.md') && !f.path.includes('Ружья_Чехова'));
    const loaded = await ghApi.readMany(allChapters.map(c => c.path), 10, false);

    return bookIndexes.map(bi => {
      const folder = bi.path.replace('/_index.md', '');
      const title = folder.split('/').pop().replace(/_/g, ' ');
      const chapters = allChapters.filter(f => f.path.startsWith(folder + '/'));
      let words = 0;
      for (const ch of chapters) {
        const d = loaded.get(ch.path);
        const m = String(d?.body || '').trim().match(/\S+/g);
        if (m) words += m.length;
      }
      return { folder, title, chaptersCount: chapters.length, words, readMins: Math.max(1, Math.round(words / 180)) };
    });
  }

  async function globalReplaceAll(findStr, replaceStr) {
    if (!findStr) throw new Error('Укажите текст для поиска');
    if (FORBIDDEN_RE.test(replaceStr)) throw new Error('Заблокировано Авто-цензором!');
    const u = GH.activeUniv;
    const files = GH.tree.filter(f => f.path.startsWith(u + '/') && f.path.endsWith('.md'));
    const loaded = await ghApi.readMany(files.map(f => f.path), 10, false);
    let changedFiles = 0;
    let totalHits = 0;

    for (const f of files) {
      const data = loaded.get(f.path);
      if (!data || !data.text.includes(findStr)) continue;
      const parts = data.text.split(findStr);
      totalHits += parts.length - 1;
      await ghApi.writeFile(f.path, parts.join(replaceStr), `Глобальная замена: ${findStr} -> ${replaceStr}`);
      changedFiles++;
    }
    return { changedFiles, totalHits };
  }

  async function exportFullUniverseBackup() {
    const u = GH.activeUniv;
    const files = GH.tree.filter(f => f.path.startsWith(u + '/') && f.path.endsWith('.md')).sort((a, b) => a.path.localeCompare(b.path));
    if (!files.length) throw new Error('Нет файлов для бэкапа');
    const loaded = await ghApi.readMany(files.map(f => f.path), 10, false);
    const chunks = [`# ПОЛНЫЙ СВОДНЫЙ БЭКАП ВСЕЛЕННОЙ: ${u}\nДата: ${new Date().toLocaleString('ru-RU')}\nВсего файлов: ${files.length}\n`];
    for (const f of files) {
      const d = loaded.get(f.path) || { text: '' };
      chunks.push(`\n========================================\n## ФАЙЛ: ${f.path}\n========================================\n\n${d.text}`);
    }
    return { filename: `BACKUP_${u}_${new Date().toISOString().slice(0, 10)}.md`, content: chunks.join('\n') };
  }

  async function compileBook(folderPath, bookTitle, fmt = 'fb2', cleanForBeta = true) {
    const chapters = GH.tree
      .filter(f => f.path.startsWith(folderPath + '/') && f.path.endsWith('.md') && !f.path.endsWith('_index.md') && !f.path.includes('Ружья_Чехова'))
      .sort((a, b) => a.path.localeCompare(b.path));

    if (!chapters.length) throw new Error('В этой книге пока нет файлов глав!');
    const loaded = await ghApi.readMany(chapters.map(c => c.path), 10, false);

    const parts = chapters.map(ch => {
      const f = loaded.get(ch.path) || { meta: {}, body: '' };
      let body = f.body;
      if (cleanForBeta) body = body.replace(/\|\|[\s\S]*?\|\|/g, '').replace(/<!--[\s\S]*?-->/g, '');
      return {
        title: f.meta.title || ch.path.split('/').pop().replace('.md', '').replace(/_/g, ' '),
        body: typographText(body)
      };
    });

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

  async function runDiagnostics() {
    const u = GH.activeUniv;
    const files = GH.tree.filter(f => f.path.startsWith(u + '/') && f.path.endsWith('.md'));
    const loaded = await ghApi.readMany(files.map(f => f.path), 10, false);
    const issues = [];
    for (const f of files) {
      const data = loaded.get(f.path) || { text: '' };
      const m = data.text.match(FORBIDDEN_RE);
      if (m) issues.push(`🚫 Найдено запрещённое имя «${m[0]}» в файле: ${f.path}`);
    }
    return issues.length
      ? `Найдены нарушения (${issues.length}):\n\n` + issues.join('\n')
      : `✅ Проверка завершена! Проверено файлов: ${files.length}. Нарушений канона и запрещённых имён не обнаружено.`;
  }

  window.ROLE_PROFILES = ROLE_PROFILES;
  window.studioTools = {
    ROLE_PROFILES,
    TOOLS_SPEC,
    executeTool,
    buildSmartContext,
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
