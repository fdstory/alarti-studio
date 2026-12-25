/** DRAFT-SORTER · v3.1: Пакетный Систематизатор, Мульти-файловый разбор и Аудитор проекта **/
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const SORTER = {
    blocks: [],
    processedSources: new Set(),
    running: false,
    abortCtrl: null,
    selectedPaths: new Set(),
    extraRawText: ''
  };

  function getTargetFilesList() {
    const u = GH.activeUniv;
    const files = GH.tree
      .filter(f => f.path.startsWith(u + '/') && f.path.endsWith('.md') && !f.path.endsWith('README.md'))
      .map(f => f.path);

    const defaults = [
      `${u}/00_Ядро_и_Память/Канон_и_Законы.md`,
      `${u}/00_Ядро_и_Память/Память_Архива.md`,
      `${u}/00_Ядро_и_Память/Матрица_Связей.md`,
      `${u}/00_Ядро_и_Память/Таймлайн.md`,
      `${u}/00_Ядро_и_Память/00_Конфликты_Канона.md`,
      `${u}/07_Мастерская_Набросков/02_Сырые_Сцены_и_Диалоги/Сборник_Сцен.md`,
      `${u}/07_Мастерская_Набросков/04_Кладбище_Вырезанного/Архив_Inbox.md`
    ];

    return [...new Set([...defaults, ...files])];
  }

  function renderSorterView(toastFn, onAfterCommit) {
    const box = $('sorterContainer');
    if (!box) return;

    const u = GH.activeUniv;
    const inboxFiles = GH.tree.filter(f =>
      (f.path.includes('00_Inbox_Входящие/') || f.path.startsWith(`${u}/07_Мастерская_Набросков/`)) &&
      f.path.endsWith('.md') &&
      !f.path.endsWith('README.md')
    );

    const pinnedLib = AI.roleModels?.librarian && AI.roleModels.librarian !== 'auto'
      ? aiRouter.findModelLabel(AI.roleModels.librarian)
      : 'Авто-подбор (быстрая модель)';

    box.innerHTML = `
      <div class="hero-card">
        <h2>🧩 Пакетный Систематизатор и Аудитор Вселенной</h2>
        <p>Закреплённый ИИ: <b>${esc(pinnedLib)}</b> · Выберите сразу несколько файлов из очереди или запустите полный аудит проекта — система разложит всё по нужным папкам и задаст уточняющие вопросы.</p>
      </div>

      <div class="grid" style="margin-bottom:16px">
        <div class="card">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px">
            <h3>1. Пакет файлов (${inboxFiles.length})</h3>
            <div style="display:flex;gap:4px">
              <button class="btn" id="srtSelAllBtn">☑ Все</button>
              <input type="file" id="srtMultiDisk" multiple accept=".md,.txt" style="display:none">
              <button class="btn" id="srtAddDiskBtn">⬆️ С диска</button>
            </div>
          </div>

          <div id="srtFilesList" style="max-height:175px;overflow-y:auto;display:flex;flex-direction:column;gap:4px;border:1px solid var(--line);border-radius:8px;padding:6px;background:var(--bg)">
            ${inboxFiles.length ? inboxFiles.map(f => {
              const chk = SORTER.selectedPaths.has(f.path) ? 'checked' : '';
              const shortName = f.path.includes('00_Inbox') ? `📥 ${f.path.split('/').pop()}` : `📝 ${f.path.slice(u.length + 1)}`;
              return `<label style="display:flex;align-items:center;gap:7px;font-size:12px;cursor:pointer;padding:4px 6px;border-radius:6px;background:var(--bg2)">
                <input type="checkbox" class="srt-fchk" value="${esc(f.path)}" ${chk}>
                <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(shortName)}</span>
              </label>`;
            }).join('') : '<div style="font-size:12px;color:var(--txt3);text-align:center;padding:16px">Нет файлов в Inbox и черновиках</div>'}
          </div>

          <label style="display:flex;align-items:center;gap:6px;font-size:12px;margin-top:8px;cursor:pointer;color:var(--accent2)">
            <input type="checkbox" id="srtCleanEmochi" checked> 🧹 Фильтр «Пылесос Emochi» (убрать воду и дубли)
          </label>
        </div>

        <div class="card" style="display:flex;flex-direction:column;gap:8px">
          <h3>2. Дополнительный текст и запуск</h3>
          <textarea id="srtRawText" class="field" style="flex:1;min-height:95px;font-family:var(--mono);margin:0" placeholder="Опционально: вставьте сюда сырой текст или заметку из буфера…">${esc(SORTER.extraRawText)}</textarea>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn p" id="srtAnalyzeBatchBtn" style="flex:1">🔍 Разобрать выбранные файлы</button>
            <button class="btn" id="srtAuditProjectBtn" title="Проверить структуру всех файлов Вселенной, дубли и нестыковки">🩺 Аудит всего проекта</button>
            <button class="btn" id="srtStopBtn" style="display:none;background:var(--bad);color:#fff">⏹ Стоп</button>
          </div>
        </div>
      </div>

      <div id="srtStatus" style="display:none;padding:12px;border-radius:10px;background:var(--bg2);border:1px solid var(--accent);margin-bottom:14px;font-size:13px"></div>
      <div id="srtBlocksArea"></div>
    `;

    box.querySelectorAll('.srt-fchk').forEach(ch => {
      ch.onchange = () => {
        if (ch.checked) SORTER.selectedPaths.add(ch.value);
        else SORTER.selectedPaths.delete(ch.value);
      };
    });

    $('srtSelAllBtn').onclick = () => {
      const chks = Array.from(box.querySelectorAll('.srt-fchk'));
      const allOn = chks.length > 0 && chks.every(c => c.checked);
      chks.forEach(c => {
        c.checked = !allOn;
        if (!allOn) SORTER.selectedPaths.add(c.value);
        else SORTER.selectedPaths.delete(c.value);
      });
    };

    $('srtAddDiskBtn').onclick = () => $('srtMultiDisk').click();
    $('srtMultiDisk').onchange = async e => {
      const files = Array.from(e.target.files || []);
      if (!files.length) return;
      for (const f of files) {
        const txt = await f.text();
        const safe = f.name.replace(/[^\wа-яА-ЯёЁ._-]/g, '_');
        const dest = `00_Издательство_и_Межмирье/00_Inbox_Входящие/${safe}`;
        await ghApi.writeFile(dest, txt, `Загрузка в пакетный разбор: ${safe}`);
        SORTER.selectedPaths.add(dest);
      }
      if (toastFn) toastFn(`Загружено в очередь: ${files.length} файлов`);
      renderSorterView(toastFn, onAfterCommit);
    };

    $('srtRawText').oninput = e => { SORTER.extraRawText = e.target.value; };
    $('srtStopBtn').onclick = () => { if (SORTER.abortCtrl) SORTER.abortCtrl.abort(); };
    $('srtAnalyzeBatchBtn').onclick = () => runBatchAnalysis(toastFn, onAfterCommit);
    $('srtAuditProjectBtn').onclick = () => runFullProjectAudit(toastFn, onAfterCommit);

    if (SORTER.blocks.length) {
      renderBlocksCards(toastFn, onAfterCommit);
    }
  }

  async function askModelForBlocks(sourceLabel, sourcePath, textChunk, cleanEmochi, signal) {
    const u = GH.activeUniv;
    const existingFiles = getTargetFilesList().map(p => p.slice(u.length + 1)).slice(0, 85);

    const sysPrompt = [
      `Ты Пакетный Систематизатор студии Omniverse Studio 3.1. Активная Вселенная: ${u}.`,
      cleanEmochi ? 'Отбрось светскую болтовню и пустые реплики — выдели только содержательные смысловые блоки.' : '',
      `Анализируемый источник: ${sourceLabel}.`,
      'ЗАДАЧА: Разбей текст на смысловые фрагменты (1–6 блоков). Для каждого укажи точный целевой файл.',
      'Если есть малейшая развилка (непонятно в досье какого героя, в какую главу или в канон/What-If) — сформулируй КОРОТКИЙ уточняющий вопрос и 2–3 кнопки-ответа с точными путями.',
      'ЗАПРЕТ АВТО-ЦЕНЗОРА: Никаких старых имён (Арма, Мурей, Валтас, Камайн, Нитор).',
      `Существующие файлы внутри ${u}/:\n${existingFiles.join('\n')}`,
      'Верни СТРОГО валидный JSON-массив без обёрток:',
      `[
  {
    "title": "Заголовок блока",
    "category": "Персонаж | Мир | Канон | Сцена | Связи | Таймлайн",
    "suggestedPath": "${u}/путь/к/файлу.md",
    "question": "Короткий вопрос автору (или пусто, если всё очевидно)",
    "options": [
      { "label": "Вариант 1", "path": "${u}/путь_1.md" },
      { "label": "Вариант 2", "path": "${u}/путь_2.md" }
    ],
    "cleanedText": "Чистый текст в Markdown"
  }
]`
    ].filter(Boolean).join('\n');

    const candidates = [];
    const pinned = AI.roleModels?.librarian;
    if (pinned && pinned !== 'auto') candidates.push(pinned);
    aiRouter.getAvailableModels().forEach(m => {
      if (!candidates.includes(m.id)) candidates.push(m.id);
    });

    if (!candidates.length) throw new Error('Добавьте хотя бы один ключ ИИ во вкладке «⚙️ Ключи и База»!');

    let lastErr = null;
    for (const mid of candidates) {
      if (signal?.aborted) throw new Error('Остановлено пользователем');
      try {
        const res = await aiRouter.callSingleModel(mid, [
          { role: 'system', content: sysPrompt },
          { role: 'user', content: `Разбери и систематизируй:\n\n${textChunk.slice(0, 22000)}` }
        ], [], 0.2, signal, false, null);

        const match = res.text.match(/\[[\s\S]*\]/);
        if (!match) throw new Error('Некорректный JSON от модели');
        const arr = JSON.parse(match[0]);
        if (!Array.isArray(arr)) throw new Error('Ожидался массив блоков');

        return {
          modelLabel: aiRouter.findModelLabel(mid),
          items: arr.map(b => ({
            id: 'blk_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
            enabled: true,
            sourceLabel,
            sourcePath,
            title: b.title || 'Без названия',
            category: b.category || 'Заметка',
            targetPath: b.suggestedPath || `${u}/07_Мастерская_Набросков/02_Сырые_Сцены_и_Диалоги/Фрагмент.md`,
            question: b.question || '',
            options: Array.isArray(b.options) ? b.options : [],
            pickedOptIdx: 0,
            cleanedText: b.cleanedText || ''
          }))
        };
      } catch (e) {
        if (signal?.aborted) throw e;
        lastErr = e;
      }
    }
    throw lastErr || new Error('Модели недоступны');
  }

  async function runBatchAnalysis(toastFn, onAfterCommit) {
    if (SORTER.running) return;
    const paths = Array.from(SORTER.selectedPaths);
    const extraTxt = ($('srtRawText')?.value || '').trim();

    if (!paths.length && !extraTxt) {
      if (toastFn) toastFn('Отметьте галочками файлы слева или вставьте текст справа!');
      return;
    }

    const status = $('srtStatus');
    const btnRun = $('srtAnalyzeBatchBtn');
    const btnAudit = $('srtAuditProjectBtn');
    const btnStop = $('srtStopBtn');
    const cleanEmochi = $('srtCleanEmochi')?.checked ?? true;

    SORTER.running = true;
    SORTER.abortCtrl = new AbortController();
    SORTER.blocks = [];
    SORTER.processedSources.clear();

    btnRun.disabled = true;
    btnAudit.disabled = true;
    btnStop.style.display = 'inline-flex';
    status.style.display = 'block';

    const tasks = [];
    for (const p of paths) tasks.push({ type: 'file', path: p, label: p.split('/').pop() });
    if (extraTxt) tasks.push({ type: 'text', path: '', label: 'Текст из окна ввода', text: extraTxt });

    let lastModel = '';
    try {
      for (let i = 0; i < tasks.length; i++) {
        if (SORTER.abortCtrl.signal.aborted) break;
        const t = tasks[i];
        status.innerHTML = `⏳ <b>Обрабатываю [${i + 1} из ${tasks.length}]:</b> ${esc(t.label)}… (найдено блоков: ${SORTER.blocks.length})`;

        let content = t.text || '';
        if (t.type === 'file') {
          const fileObj = await ghApi.readFile(t.path, false);
          if (fileObj.text.includes('[РАЗОБРАНО')) continue;
          content = fileObj.text;
        }
        if (!content.trim()) continue;

        const out = await askModelForBlocks(t.label, t.path, content, cleanEmochi, SORTER.abortCtrl.signal);
        lastModel = out.modelLabel;
        SORTER.blocks.push(...out.items);
        if (t.path) SORTER.processedSources.add(t.path);

        renderBlocksCards(toastFn, onAfterCommit);

        if (i < tasks.length - 1 && !SORTER.abortCtrl.signal.aborted) {
          await new Promise(r => setTimeout(r, 2000));
        }
      }

      status.innerHTML = `✅ <b>Пакетный анализ завершён (${esc(lastModel)}):</b> обработано источников: <b>${tasks.length}</b>, выделено блоков: <b>${SORTER.blocks.length}</b>.`;
    } catch (err) {
      status.innerHTML = `⚠️ <b>Прервано:</b> ${esc(err.message)} (уже найденные блоки сохранены ниже).`;
    } finally {
      SORTER.running = false;
      SORTER.abortCtrl = null;
      btnRun.disabled = false;
      btnAudit.disabled = false;
      btnStop.style.display = 'none';
      renderBlocksCards(toastFn, onAfterCommit);
    }
  }

  /* ---------- Глобальный аудит и систематизация всего проекта ---------- */
  async function runFullProjectAudit(toastFn, onAfterCommit) {
    if (SORTER.running) return;
    const status = $('srtStatus');
    const btnRun = $('srtAnalyzeBatchBtn');
    const btnAudit = $('srtAuditProjectBtn');

    SORTER.running = true;
    SORTER.blocks = [];
    btnRun.disabled = true;
    btnAudit.disabled = true;
    status.style.display = 'block';
    status.innerHTML = '🩺 <b>Сканирую всю архитектуру Вселенной, проверяю папки, пустые карточки и канон…</b>';

    const u = GH.activeUniv;
    const allFiles = GH.tree.filter(f => f.path.startsWith(u + '/') && f.path.endsWith('.md'));
    const loaded = await ghApi.readMany(allFiles.map(f => f.path), 10, false);

    const reportLines = [];
    let orphanCount = 0;

    for (const f of allFiles) {
      const rel = f.path.slice(u.length + 1);
      const data = loaded.get(f.path) || { text: '', meta: {} };

      if (!rel.includes('/')) {
        orphanCount++;
        reportLines.push(`- Файл в корне Вселенной (нужно перенести в подпапку): ${rel}`);
      }
      if (rel.startsWith('03_Персонажи_и_Варианты/') && rel.endsWith('_index.md') && !data.meta.home_world) {
        reportLines.push(`- У персонажа не указан home_world в YAML-шапке: ${rel}`);
      }
      const forbidden = data.text.match(/(Арма|Мурей|Валтас|Камайн|Нитор)/i);
      if (forbidden) {
        reportLines.push(`- Нарушение Авто-цензора (имя «${forbidden[0]}») в файле: ${rel}`);
      }
    }

    if (!reportLines.length) {
      status.innerHTML = `✅ <b>Идеальный порядок!</b> Проверено файлов: <b>${allFiles.length}</b>. Все документы лежат в своих корнях, метаданные заполнены, нарушений канона нет.`;
      SORTER.running = false;
      btnRun.disabled = false;
      btnAudit.disabled = false;
      return;
    }

    try {
      const summaryText = `Отчёт аудита Вселенной ${u} (${allFiles.length} файлов):\n` + reportLines.join('\n');
      const out = await askModelForBlocks('Аудит структуры проекта', '', summaryText, false, null);
      SORTER.blocks = out.items;
      status.innerHTML = `🩺 <b>Аудит завершён:</b> найдено замечаний: <b>${reportLines.length}</b> (файлов вне папок: ${orphanCount}). Проверьте предложенные шаги систематизации ниже:`;
      renderBlocksCards(toastFn, onAfterCommit);
    } catch (err) {
      status.innerHTML = `🩺 <b>Найдены замечания (${reportLines.length}):</b><br><pre style="margin-top:8px;white-space:pre-wrap;font-size:12px">${esc(reportLines.join('\n'))}</pre>`;
    } finally {
      SORTER.running = false;
      btnRun.disabled = false;
      btnAudit.disabled = false;
    }
  }

  function renderBlocksCards(toastFn, onAfterCommit) {
    const area = $('srtBlocksArea');
    if (!area || !SORTER.blocks.length) {
      if (area) area.innerHTML = '';
      return;
    }

    const allTargets = getTargetFilesList();
    const u = GH.activeUniv;

    area.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;flex-wrap:wrap;gap:8px">
        <b>📋 План систематизации (${SORTER.blocks.length} блоков):</b>
        <div style="display:flex;gap:6px">
          <button class="btn" id="srtAcceptAllBtn">✨ Принять все варианты ИИ</button>
          <button class="btn" id="srtClearBlocksBtn" style="color:var(--bad)">🗑 Очистить список</button>
        </div>
      </div>
    ` + SORTER.blocks.map((b, idx) => {
      const optsHtml = allTargets.includes(b.targetPath)
        ? allTargets.map(p => `<option value="${esc(p)}" ${p === b.targetPath ? 'selected' : ''}>${esc(p.slice(u.length + 1))}</option>`).join('')
        : `<option value="${esc(b.targetPath)}" selected>🆕 ${esc(b.targetPath.slice(u.length + 1))}</option>` +
          allTargets.map(p => `<option value="${esc(p)}">${esc(p.slice(u.length + 1))}</option>`).join('');

      const questionHtml = b.question ? `
        <div class="sorter-q">
          <div style="font-size:12.5px;font-weight:600;color:var(--accent2)">❓ Уточнение от ИИ: ${esc(b.question)}</div>
          <div class="sorter-opts">
            ${b.options.map((o, oi) => `
              <button class="sorter-opt-btn ${b.pickedOptIdx === oi ? 'picked' : ''}" data-bidx="${idx}" data-oidx="${oi}">
                ${esc(o.label)}
              </button>
            `).join('')}
          </div>
        </div>
      ` : '';

      return `
        <div class="sorter-card" style="opacity:${b.enabled ? '1' : '0.45'}">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <input type="checkbox" data-ben="${idx}" ${b.enabled ? 'checked' : ''} title="Включить блок в запись">
            <span style="padding:2px 8px;border-radius:6px;background:var(--bg4);font-size:11px;color:var(--accent2);font-weight:600">${esc(b.category)}</span>
            <span style="font-size:11px;color:var(--txt3)">из: ${esc(b.sourceLabel)}</span>
            <b style="flex:1;font-size:14px;min-width:160px">${esc(b.title)}</b>
            <button class="btn" data-newp="${idx}">🆕 Свой путь</button>
          </div>

          ${questionHtml}

          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <span style="font-size:12px;color:var(--txt2)">📂 Куда записать:</span>
            <select class="field" data-bsel="${idx}" style="flex:1;min-width:220px;margin:0">${optsHtml}</select>
          </div>

          <textarea class="field" data-btxt="${idx}" style="min-height:90px;font-family:var(--mono);line-height:1.5">${esc(b.cleanedText)}</textarea>
        </div>
      `;
    }).join('') + `
      <div style="display:flex;gap:12px;margin-top:14px;flex-wrap:wrap;align-items:center">
        <button class="btn p" id="srtCommitAllBtn" style="padding:10px 22px;font-size:13.5px">🚀 Применить и разложить всё по местам</button>
        ${SORTER.processedSources.size ? `<label style="font-size:12px;display:flex;align-items:center;gap:6px;cursor:pointer"><input type="checkbox" id="srtMarkInboxDone" checked> Пометить разобранные исходники (${SORTER.processedSources.size} ф.) как готовые</label>` : ''}
      </div>
    `;

    $('srtAcceptAllBtn').onclick = () => {
      SORTER.blocks.forEach(b => {
        b.enabled = true;
        if (b.options[0]?.path) {
          b.pickedOptIdx = 0;
          b.targetPath = b.options[0].path;
        }
      });
      renderBlocksCards(toastFn, onAfterCommit);
      if (toastFn) toastFn('✨ Приняты рекомендованные варианты для всех блоков');
    };

    $('srtClearBlocksBtn').onclick = () => {
      SORTER.blocks = [];
      renderBlocksCards(toastFn, onAfterCommit);
    };

    area.querySelectorAll('[data-ben]').forEach(ch => {
      ch.onchange = () => {
        SORTER.blocks[Number(ch.dataset.ben)].enabled = ch.checked;
        renderBlocksCards(toastFn, onAfterCommit);
      };
    });

    area.querySelectorAll('[data-bidx]').forEach(btn => {
      btn.onclick = () => {
        const b = SORTER.blocks[Number(btn.dataset.bidx)];
        const oi = Number(btn.dataset.oidx);
        b.pickedOptIdx = oi;
        if (b.options[oi]?.path) b.targetPath = b.options[oi].path;
        renderBlocksCards(toastFn, onAfterCommit);
      };
    });

    area.querySelectorAll('[data-bsel]').forEach(sel => {
      sel.onchange = () => {
        SORTER.blocks[Number(sel.dataset.bsel)].targetPath = sel.value;
      };
    });

    area.querySelectorAll('[data-btxt]').forEach(ta => {
      ta.oninput = () => {
        SORTER.blocks[Number(ta.dataset.btxt)].cleanedText = ta.value;
      };
    });

    area.querySelectorAll('[data-newp]').forEach(btn => {
      btn.onclick = () => {
        const b = SORTER.blocks[Number(btn.dataset.newp)];
        const custom = prompt(`Введите путь нового файла внутри ${u}/:`, b.targetPath.slice(u.length + 1));
        if (!custom) return;
        b.targetPath = `${u}/${custom.replace(/^\/+/, '')}`;
        renderBlocksCards(toastFn, onAfterCommit);
      };
    });

    $('srtCommitAllBtn').onclick = () => commitSortedBlocks(toastFn, onAfterCommit);
  }

  async function commitSortedBlocks(toastFn, onAfterCommit) {
    const active = SORTER.blocks.filter(b => b.enabled && b.cleanedText.trim());
    if (!active.length) {
      if (toastFn) toastFn('Отметьте хотя бы один блок для записи!');
      return;
    }

    const btn = $('srtCommitAllBtn');
    const status = $('srtStatus');
    btn.disabled = true;
    status.innerHTML = `⏳ <b>Раскладываю ${active.length} фрагментов по файлам Вселенной…</b>`;

    const byPath = new Map();
    for (const b of active) {
      if (!byPath.has(b.targetPath)) byPath.set(b.targetPath, []);
      byPath.get(b.targetPath).push(b);
    }

    let writtenFiles = 0;
    try {
      for (const [path, items] of byPath.entries()) {
        let prevContent = '';
        try {
          const existing = await ghApi.readFile(path, false);
          prevContent = existing.text.trimEnd();
        } catch (e) {
          const title = path.split('/').pop().replace('.md', '').replace(/_/g, ' ');
          prevContent = `# ${title}\n`;
        }

        const addition = items.map(it => `\n\n## ${it.title}\n\n${it.cleanedText.trim()}`).join('');
        await ghApi.writeFile(path, prevContent + addition + '\n', `Систематизация -> ${path}`);
        writtenFiles++;
      }

      if (SORTER.processedSources.size && $('srtMarkInboxDone')?.checked) {
        for (const srcPath of SORTER.processedSources) {
          if (srcPath.includes('00_Inbox_Входящие/')) {
            await ghApi.writeFile(srcPath, '[РАЗОБРАНО ЧЕРЕЗ СИСТЕМАТИЗАТОР — МОЖНО УДАЛИТЬ]', `Очистка ${srcPath}`);
          }
        }
      }

      await studioTools.logProgress(`Пакетный систематизатор разложил ${active.length} блоков в ${writtenFiles} файлов`);
      SORTER.blocks = [];
      SORTER.processedSources.clear();
      SORTER.selectedPaths.clear();
      SORTER.extraRawText = '';
      if (onAfterCommit) await onAfterCommit();
      renderSorterView(toastFn, onAfterCommit);
      if (toastFn) toastFn(`✅ Успешно разложено в файлов: ${writtenFiles}!`);
    } catch (err) {
      status.innerHTML = `❌ <b>Ошибка при записи:</b> ${esc(err.message)}`;
      btn.disabled = false;
    }
  }

  window.draftSorter = { renderSorterView };
})();
