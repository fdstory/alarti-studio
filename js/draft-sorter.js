/** DRAFT-SORTER · v3.0.1: Умный распределитель черновиков с уточняющими вопросами автору **/
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const SORTER = {
    blocks: [],
    sourcePath: '',
    sourceFullText: ''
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

    const inboxFiles = GH.tree.filter(f => f.path.includes('00_Inbox_Входящие/') && f.path.endsWith('.md') && !f.path.endsWith('README.md'));
    const pinnedLib = AI.roleModels?.librarian && AI.roleModels.librarian !== 'auto'
      ? aiRouter.findModelLabel(AI.roleModels.librarian)
      : 'Авто-подбор (быстрая модель)';

    box.innerHTML = `
      <div class="hero-card">
        <h2>🧩 Умный Распределитель Черновиков и Входящих</h2>
        <p>Закреплённый ИИ: <b>${esc(pinnedLib)}</b> · Нейросеть разрезает текст на смысловые блоки, определяет целевые файлы и <b>спрашивает ваше уточнение</b> там, где есть выбор, прежде чем записать в базу.</p>
      </div>

      <div class="grid" style="margin-bottom:16px">
        <div class="card">
          <h3>1. Выбрать файл из Inbox (${inboxFiles.length})</h3>
          <select id="srtInboxSel" class="field" style="margin-top:8px">
            <option value="">— Выберите файл из 00_Inbox_Входящие —</option>
            ${inboxFiles.map(f => `<option value="${esc(f.path)}">${esc(f.path.split('/').pop())}</option>`).join('')}
          </select>
          <div style="display:flex;gap:8px;margin-top:8px">
            <button class="btn" id="srtLoadInboxBtn" style="flex:1">📖 Загрузить текст в окно</button>
            <input type="file" id="srtDiskFile" accept=".md,.txt" style="display:none">
            <button class="btn" id="srtPickDiskBtn">📂 С диска</button>
          </div>
          <label style="display:flex;align-items:center;gap:6px;font-size:12px;margin-top:10px;cursor:pointer;color:var(--accent2)">
            <input type="checkbox" id="srtCleanEmochi" checked> 🧹 Очистить от болтовни и дублей (Фильтр Emochi)
          </label>
        </div>

        <div class="card">
          <h3>2. Текст черновика для разбора</h3>
          <textarea id="srtRawText" class="field" style="min-height:110px;font-family:var(--mono)" placeholder="Вставьте сюда кусок чата, заметки с телефона или загрузите файл слева…">${esc(SORTER.sourceFullText)}</textarea>
          <button class="btn p" id="srtAnalyzeBtn" style="margin-top:8px;width:100%">🔍 Проанализировать и задать вопросы</button>
        </div>
      </div>

      <div id="srtStatus" style="display:none;padding:12px;border-radius:10px;background:var(--bg2);border:1px solid var(--accent);margin-bottom:14px;font-size:13px"></div>
      <div id="srtBlocksArea"></div>
    `;

    $('srtPickDiskBtn').onclick = () => $('srtDiskFile').click();
    $('srtDiskFile').onchange = async e => {
      const f = e.target.files[0];
      if (!f) return;
      SORTER.sourcePath = '';
      SORTER.sourceFullText = await f.text();
      $('srtRawText').value = SORTER.sourceFullText;
      if (toastFn) toastFn(`Загружен файл: ${f.name}`);
    };

    $('srtLoadInboxBtn').onclick = async () => {
      const p = $('srtInboxSel').value;
      if (!p) { if (toastFn) toastFn('Выберите файл из списка!'); return; }
      const f = await ghApi.readFile(p, false);
      SORTER.sourcePath = p;
      SORTER.sourceFullText = f.text;
      $('srtRawText').value = f.text;
      if (toastFn) toastFn(`Открыт файл: ${p.split('/').pop()}`);
    };

    $('srtAnalyzeBtn').onclick = () => analyzeDraftText(toastFn, onAfterCommit);

    if (SORTER.blocks.length) {
      renderBlocksCards(toastFn, onAfterCommit);
    }
  }

  async function analyzeDraftText(toastFn, onAfterCommit) {
    const raw = $('srtRawText').value.trim();
    if (!raw) {
      if (toastFn) toastFn('Вставьте текст или выберите файл для анализа!');
      return;
    }
    SORTER.sourceFullText = raw;
    const status = $('srtStatus');
    const area = $('srtBlocksArea');
    const btn = $('srtAnalyzeBtn');
    const cleanEmochi = $('srtCleanEmochi')?.checked ?? true;

    btn.disabled = true;
    status.style.display = 'block';
    status.innerHTML = '⏳ <b>ИИ-Распределитель изучает структуру Вселенной и нарезает текст на смысловые блоки…</b>';
    area.innerHTML = '';

    const u = GH.activeUniv;
    const existingFiles = getTargetFilesList().map(p => p.slice(u.length + 1)).slice(0, 80);

    const sysPrompt = [
      `Ты Умный Распределитель Черновиков студии Omniverse Studio 3.0. Активная Вселенная: ${u}.`,
      cleanEmochi ? 'Отбрось пустую болтовню и приветствия — выдели только содержательные смысловые блоки (лор, герои, миры, сцены, связи, загадки).' : '',
      'ЗАДАЧА: Разбей входной текст на смысловые фрагменты (от 1 до 8 блоков). Для каждого блока определи, к какому файлу Вселенной он относится.',
      'ВАЖНО: Если есть малейшая неоднозначность (например, непонятно к какому герою/миру отнести, это канон или черновик What-If, в какую главу поставить) — сформулируй КОРОТКИЙ уточняющий вопрос автору и 2–3 готовых варианта ответа с точными путями файлов!',
      'ЗАПРЕТ АВТО-ЦЕНЗОРА: Никаких старых имён (Арма, Мурей, Валтас, Камайн, Нитор).',
      `Существующие файлы внутри ${u}/:\n${existingFiles.join('\n')}`,
      'Верни ОТВЕТ СТРОГО В ФОРМАТЕ JSON (без markdown-обёрток, только валидный JSON-массив):',
      `[
  {
    "title": "Краткий заголовок блока",
    "category": "Персонаж | Мир | Канон | Сцена | Связи | Таймлайн",
    "suggestedPath": "${u}/полный/путь/к/файлу.md",
    "question": "Короткий уточняющий вопрос автору (или пустая строка, если всё очевидно на 100%)",
    "options": [
      { "label": "Вариант 1 (например: В досье Уриэля)", "path": "${u}/03_Персонажи_и_Варианты/Уриэль/_index.md" },
      { "label": "Вариант 2 (например: В наброски сцен)", "path": "${u}/07_Мастерская_Набросков/02_Сырые_Сцены_и_Диалоги/Сцена.md" }
    ],
    "cleanedText": "Очищенный и аккуратно оформленный в Markdown текст этого фрагмента"
  }
]`
    ].filter(Boolean).join('\n');

    try {
      const candidates = new Array();
      const pinned = AI.roleModels?.librarian;
      if (pinned && pinned !== 'auto') candidates.push(pinned);
      aiRouter.getAvailableModels().forEach(m => {
        if (!candidates.includes(m.id)) candidates.push(m.id);
      });

      if (!candidates.length) throw new Error('Добавьте хотя бы один ключ ИИ во вкладке «⚙️ Ключи и База»!');

      let rawJson = '';
      let usedModel = '';
      let lastErr = null;

      for (const mid of candidates) {
        try {
          const res = await aiRouter.callSingleModel(mid, [
            { role: 'system', content: sysPrompt },
            { role: 'user', content: `Разбери и распредели этот текст:\n\n${raw.slice(0, 24000)}` }
          ], new Array(), 0.2, null, false, null);
          rawJson = res.text;
          usedModel = aiRouter.findModelLabel(mid);
          break;
        } catch (e) {
          lastErr = e;
        }
      }

      if (!rawJson) throw lastErr || new Error('Не удалось получить ответ от моделей');

      const jsonMatch = rawJson.match(/\[[\s\S]*\]/);
      if (!jsonMatch) throw new Error('Модель вернула некорректный формат. Попробуйте нажать «Проанализировать» ещё раз.');

      const parsed = JSON.parse(jsonMatch[0]);
      if (!Array.isArray(parsed) || !parsed.length) throw new Error('В тексте не найдено содержательных фрагментов.');

      SORTER.blocks = parsed.map((b, i) => ({
        id: i,
        enabled: true,
        title: b.title || `Фрагмент ${i + 1}`,
        category: b.category || 'Заметка',
        targetPath: b.suggestedPath || `${u}/07_Мастерская_Набросков/02_Сырые_Сцены_и_Диалоги/Фрагмент_${Date.now()}.md`,
        question: b.question || '',
        options: Array.isArray(b.options) ? b.options : new Array(),
        pickedOptIdx: 0,
        cleanedText: b.cleanedText || ''
      }));

      status.innerHTML = `✅ <b>Готово (${esc(usedModel)}):</b> выделено смысловых блоков: <b>${SORTER.blocks.length}</b>. Проверьте назначения и ответьте на уточнения ниже:`;
      renderBlocksCards(toastFn, onAfterCommit);
    } catch (err) {
      status.innerHTML = `❌ <b>Ошибка анализа:</b> ${esc(err.message)}`;
    } finally {
      btn.disabled = false;
    }
  }

  function renderBlocksCards(toastFn, onAfterCommit) {
    const area = $('srtBlocksArea');
    if (!area) return;

    const allTargets = getTargetFilesList();
    const u = GH.activeUniv;

    area.innerHTML = SORTER.blocks.map((b, idx) => {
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
            <b style="flex:1;font-size:14px">${esc(b.title)}</b>
            <button class="btn" data-newp="${idx}" title="Указать путь к новому файлу">🆕 Свой путь</button>
          </div>

          ${questionHtml}

          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <span style="font-size:12px;color:var(--txt2)">📂 Куда записать:</span>
            <select class="field" data-bsel="${idx}" style="flex:1;min-width:220px;margin:0">${optsHtml}</select>
          </div>

          <textarea class="field" data-btxt="${idx}" style="min-height:95px;font-family:var(--mono);line-height:1.5">${esc(b.cleanedText)}</textarea>
        </div>
      `;
    }).join('') + `
      <div style="display:flex;gap:10px;margin-top:14px;flex-wrap:wrap;align-items:center">
        <button class="btn p" id="srtCommitAllBtn" style="padding:10px 22px;font-size:13.5px">✅ Разложить выбранные блоки по файлам</button>
        ${SORTER.sourcePath ? `<label style="font-size:12px;display:flex;align-items:center;gap:6px;cursor:pointer"><input type="checkbox" id="srtMarkInboxDone" checked> Пометить исходный файл в Inbox как разобранный</label>` : ''}
      </div>
    `;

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
      if (!byPath.has(b.targetPath)) byPath.set(b.targetPath, new Array());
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
        await ghApi.writeFile(path, prevContent + addition + '\n', `Распределение черновика -> ${path}`);
        writtenFiles++;
      }

      if (SORTER.sourcePath && $('srtMarkInboxDone')?.checked) {
        await ghApi.writeFile(SORTER.sourcePath, '[РАЗОБРАНО ЧЕРЕЗ РАСПРЕДЕЛИТЕЛЬ — МОЖНО УДАЛИТЬ]', `Очистка ${SORTER.sourcePath}`);
      }

      await studioTools.logProgress(`Распределитель разложил ${active.length} блоков в ${writtenFiles} файлов`);
      SORTER.blocks = new Array();
      SORTER.sourceFullText = '';
      SORTER.sourcePath = '';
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
