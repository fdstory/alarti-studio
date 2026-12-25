/** APP.JS · Pro 2.3 (Safe-Bind + Единый Мульти-чат + Библиотекарь + Конструктор Тем) **/
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const on = (id, ev, fn) => { const el = $(id); if (el) el.addEventListener(ev, fn); };
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const ST = {
    mode: 'canon',
    chats: [],
    activeChatId: null,
    extraContext: new Set(),
    pinnedFiles: new Set(JSON.parse(localStorage.getItem('omni.pinned') || '[]')),
    selectedSketches: new Set(),
    snapshots: JSON.parse(localStorage.getItem('omni.snapshots') || '{}'),
    busy: false,
    abortCtrl: null,
    inboxRunning: false,
    inboxAbort: null,
    sprintTimer: null,
    sprintLeft: 0,
    dualMode: false,
    initialized: false
  };

  const SLASH_COMMANDS = [
    { cmd: '/утверждаем', desc: 'Записать все решения в файлы канона и Память', fill: 'Утверждаем! Запиши все принятые решения и изменения в нужные файлы канона и Память Архива.' },
    { cmd: '/бриф', desc: 'Собрать шпаргалку перед новой главой (ружья, герои, мир)', fill: 'Собери компактный бриф перед следующей главой: на чём закончили прошлую, какие ружья заряжены и какое состояние у героев.' },
    { cmd: '/набросок', desc: 'Сохранить сцену или ветку What-If в Мастерскую', fill: 'В наброски: сохрани этот фрагмент в Мастерскую Набросков.' },
    { cmd: '/чистовик', desc: 'Оформить текст как главу в активную книгу', fill: 'В чистовик: оформи текст как главу с YAML-шапкой и сохрани в активную книгу.' },
    { cmd: '/проверить', desc: 'Аудит канона, хронологии и авто-цензора', fill: 'Проверь канон, хронологию, связи и отсутствие запрещённых имён.' },
    { cmd: '/ружьё', desc: 'Зарядить новое Ружьё Чехова в активной книге', fill: 'Заряди ружьё Чехова: создай карточку загадки в папке активной книги.' },
    { cmd: '/отыграй', desc: 'Запустить ролевую сцену (1 или 2 героя)', fill: 'Отыграй сцену от лица выбранных персонажей, строго соблюдая их речевые портреты и миры.' },
    { cmd: '@консилиум', desc: 'Спор 3-х моделей (Логик + Драматург + Скептик)', fill: '@консилиум ' },
    { cmd: '@дьявол', desc: 'Адвокат Дьявола: 5 способов сломать сюжетный ход', fill: '@дьявол ' },
    { cmd: '@арт', desc: 'Промпт для иллюстрации по внешности героя и мира', fill: '@арт ' },
    { cmd: '@библиотекарь', desc: 'Вызвать закреплённого ИИ-Библиотекаря в чат', fill: '@библиотекарь ' },
    { cmd: '@писатель', desc: 'Вызвать закреплённого ИИ-Писателя для сцены', fill: '@писатель ' },
    { cmd: '@критик', desc: 'Рентген текста: баланс, голоса героев и штампы', fill: '@критик ' }
  ];

  function saveChats() {
    try {
      const clean = ST.chats.slice(0, 30).map(c => ({
        ...c,
        msgs: c.msgs.map(m => ({ ...m, running: false }))
      }));
      localStorage.setItem('omni.chats_v1', JSON.stringify(clean));
    } catch (e) {}
  }

  function loadChats() {
    try {
      const raw = JSON.parse(localStorage.getItem('omni.chats_v1') || '[]');
      if (Array.isArray(raw)) ST.chats = raw;
    } catch (e) { ST.chats = []; }
  }

  function toast(msg) {
    const t = $('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(t._tm);
    t._tm = setTimeout(() => t.classList.remove('on'), 3600);
  }

  function countWords(str) {
    const m = String(str || '').trim().match(/\S+/g);
    return m ? m.length : 0;
  }

  /* ---------- КОНСТРУКТОР ГИБКИХ ТЕМ И ПРЕСЕТОВ НА ДИСКЕ ---------- */
  const BUILTIN_THEMES = {
    obsidian: { name: '🌌 Obsidian Purple', bg: '#0d0d0f', bg2: '#141418', bg3: '#1c1c22', txt: '#ececef', accent: '#7c5cfc', line: '#2a2a33', font: "'Inter', -apple-system, 'Segoe UI', sans-serif", size: 14, width: 840, rad: 12 },
    sepia: { name: '📜 Книжный пергамент', bg: '#f4ecd8', bg2: '#fbf5e6', bg3: '#efe4c8', txt: '#3b2f1e', accent: '#b45309', line: '#d6c59f', font: "Georgia, 'Times New Roman', serif", size: 15, width: 780, rad: 10 },
    light: { name: '☀️ Дневная бумага', bg: '#f4f4f6', bg2: '#ffffff', bg3: '#eceef2', txt: '#18181b', accent: '#6d28d9', line: '#dcdfe6', font: "'Inter', -apple-system, 'Segoe UI', sans-serif", size: 14, width: 840, rad: 10 },
    emerald: { name: '🌲 Изумрудный архив', bg: '#09110e', bg2: '#0f1c17', bg3: '#162821', txt: '#e6f2ed', accent: '#10b981', line: '#223c32', font: "'Inter', -apple-system, 'Segoe UI', sans-serif", size: 14, width: 860, rad: 12 },
    noir: { name: '🩸 Ночной нуар', bg: '#0e0a0c', bg2: '#171014', bg3: '#22171d', txt: '#f3e8ee', accent: '#e11d48', line: '#36232d', font: "'Inter', -apple-system, 'Segoe UI', sans-serif", size: 14, width: 840, rad: 8 }
  };

  function applyCustomThemeObj(t) {
    if (!t || typeof t !== 'object') return;
    const r = document.documentElement.style;
    if (t.bg) r.setProperty('--bg', t.bg);
    if (t.bg2) r.setProperty('--bg2', t.bg2);
    if (t.bg3) {
      r.setProperty('--bg3', t.bg3);
      r.setProperty('--bg4', t.bg3);
    }
    if (t.txt) r.setProperty('--txt', t.txt);
    if (t.accent) {
      r.setProperty('--accent', t.accent);
      r.setProperty('--accent2', t.accent);
    }
    if (t.line) {
      r.setProperty('--line', t.line);
      r.setProperty('--line2', t.line);
    }
    if (t.font) r.setProperty('--sans', t.font);
    if (t.size) r.setProperty('--font-size', `${t.size}px`);
    if (t.width) r.setProperty('--chat-max-w', `${t.width}px`);
    if (t.rad !== undefined) r.setProperty('--radius', `${t.rad}px`);
    localStorage.setItem('omni.custom_theme_v1', JSON.stringify(t));
  }

  function initThemeStudio() {
    let cur = BUILTIN_THEMES.obsidian;
    try {
      const saved = JSON.parse(localStorage.getItem('omni.custom_theme_v1') || 'null');
      if (saved && saved.bg) cur = { ...cur, ...saved };
    } catch (e) {}
    applyCustomThemeObj(cur);

    const syncInputsFromObj = t => {
      if ($('thBg')) $('thBg').value = t.bg || '#0d0d0f';
      if ($('thBg2')) $('thBg2').value = t.bg2 || '#141418';
      if ($('thBg3')) $('thBg3').value = t.bg3 || '#1c1c22';
      if ($('thTxt')) $('thTxt').value = t.txt || '#ececef';
      if ($('thAccent')) $('thAccent').value = t.accent || '#7c5cfc';
      if ($('thLine')) $('thLine').value = t.line || '#2a2a33';
      if ($('thFont')) $('thFont').value = t.font || BUILTIN_THEMES.obsidian.font;
      if ($('thSize')) $('thSize').value = t.size || 14;
      if ($('thSizeVal')) $('thSizeVal').textContent = `${t.size || 14}px`;
      if ($('thWidth')) $('thWidth').value = t.width || 840;
      if ($('thWidthVal')) $('thWidthVal').textContent = `${t.width || 840}px`;
      if ($('thRad')) $('thRad').value = t.rad ?? 12;
      if ($('thRadVal')) $('thRadVal').textContent = `${t.rad ?? 12}px`;
      if ($('thPresetName')) $('thPresetName').value = t.name || 'Моя_тема';
    };

    const readObjFromInputs = () => ({
      name: ($('thPresetName')?.value || '').trim() || 'Моя_тема',
      bg: $('thBg')?.value,
      bg2: $('thBg2')?.value,
      bg3: $('thBg3')?.value,
      txt: $('thTxt')?.value,
      accent: $('thAccent')?.value,
      line: $('thLine')?.value,
      font: $('thFont')?.value,
      size: Number($('thSize')?.value || 14),
      width: Number($('thWidth')?.value || 840),
      rad: Number($('thRad')?.value || 12)
    });

    const presetsRow = $('themePresetsRow');
    if (presetsRow) {
      presetsRow.innerHTML = Object.keys(BUILTIN_THEMES).map(k =>
        `<button class="theme-swatch" data-thp="${k}">${BUILTIN_THEMES[k].name}</button>`
      ).join('');
      presetsRow.querySelectorAll('[data-thp]').forEach(btn => {
        btn.onclick = () => {
          cur = { ...BUILTIN_THEMES[btn.dataset.thp] };
          syncInputsFromObj(cur);
          applyCustomThemeObj(cur);
        };
      });
    }

    ['thBg', 'thBg2', 'thBg3', 'thTxt', 'thAccent', 'thLine', 'thFont', 'thSize', 'thWidth', 'thRad'].forEach(id => {
      on(id, 'input', () => {
        cur = readObjFromInputs();
        syncInputsFromObj(cur);
        applyCustomThemeObj(cur);
      });
    });

    on('btnTheme', 'click', () => {
      syncInputsFromObj(cur);
      if ($('themeModal')) $('themeModal').style.display = 'flex';
    });
    on('btnCloseTheme', 'click', () => { if ($('themeModal')) $('themeModal').style.display = 'none'; });

    on('btnDownloadTheme', 'click', () => {
      const obj = readObjFromInputs();
      const slug = obj.name.replace(/[^\wа-яА-ЯёЁ_-]/g, '_');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' }));
      a.download = `theme_${slug}.json`;
      a.click();
      toast(`🎨 Пресет «${obj.name}» сохранён на диск!`);
    });

    on('btnUploadTheme', 'click', () => $('fileThemePick')?.click());
    on('fileThemePick', 'change', async e => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        const parsed = JSON.parse(await f.text());
        if (!parsed.bg || !parsed.txt) throw new Error('Неверный формат файла темы');
        cur = { ...BUILTIN_THEMES.obsidian, ...parsed };
        syncInputsFromObj(cur);
        applyCustomThemeObj(cur);
        toast(`🎨 Тема «${cur.name || f.name}» загружена и применена!`);
      } catch (err) { toast(`❌ Ошибка чтения темы: ${err.message}`); }
    });
  }

  /* ---------- Слэш-меню / и @-вызовы ---------- */
  function handleSlashMenu(val) {
    const menu = $('slashMenu');
    const list = $('slashList');
    if (!menu || !list) return;
    if (!val.startsWith('/') && !val.startsWith('@')) {
      menu.classList.remove('on');
      return;
    }
    const q = val.toLowerCase();
    const matched = SLASH_COMMANDS.filter(c => c.cmd.startsWith(q) || c.desc.toLowerCase().includes(q.slice(1)));
    if (!matched.length) {
      menu.classList.remove('on');
      return;
    }
    list.innerHTML = matched.map((c, i) => `
      <button class="slash-item" data-sl="${i}">
        <b>${esc(c.cmd)}</b>
        <span>${esc(c.desc)}</span>
      </button>
    `).join('');
    menu.classList.add('on');
    list.querySelectorAll('[data-sl]').forEach((btn, idx) => {
      btn.onclick = () => {
        const inp = $('chatInput');
        if (inp) {
          inp.value = matched[idx].fill;
          inp.focus();
        }
        menu.classList.remove('on');
      };
    });
  }

  function renderContextPills() {
    const box = $('ctxPills');
    if (!box) return;
    const pills = [];

    const wVal = $('selWorld')?.value;
    const cVal = $('selChar')?.value;
    const cVal2 = $('selChar2')?.value;
    const bVal = $('selBook')?.value;

    if (wVal) pills.push(`<span class="ctx-pill">🌍 <b>${esc(wVal.split('/').slice(-2, -1)[0] || 'Мир')}</b></span>`);
    if (cVal) pills.push(`<span class="ctx-pill">👤 <b>${esc(cVal.split('/').slice(-2, -1)[0] || cVal.split('/').pop())}</b></span>`);
    if (cVal2) pills.push(`<span class="ctx-pill">⚔️ <b>${esc(cVal2.split('/').slice(-2, -1)[0] || cVal2.split('/').pop())}</b></span>`);
    if (bVal) pills.push(`<span class="ctx-pill">📖 <b>${esc(bVal.split('/').slice(-2, -1)[0] || 'Книга')}</b></span>`);
    if (ST.extraContext.size > 0) pills.push(`<span class="ctx-pill">📎 Файлов: <b>${ST.extraContext.size}</b></span>`);

    const quickCmds = [
      { label: '✅ Утверждаем', text: 'Утверждаем! Запиши все принятые решения и изменения в нужные файлы канона и Память Архива.' },
      { label: '🎬 Бриф главы', text: 'Собери компактный бриф перед следующей главой: на чём закончили прошлую, какие ружья заряжены и какое состояние у героев.' },
      { label: '🏛 Консилиум', text: '@консилиум Помоги придумать сильный сюжетный поворот для текущей сцены.' },
      { label: '🤖 Конвейер Inbox', action: () => setView('import') }
    ];

    const cmdHtml = quickCmds.map((c, i) => `<button class="cmd-chip" data-qcmd="${i}">${c.label}</button>`).join('');
    box.innerHTML = pills.join('') + (pills.length ? '<span style="flex:1"></span>' : '') + cmdHtml;

    box.querySelectorAll('[data-qcmd]').forEach(btn => {
      btn.onclick = () => {
        const item = quickCmds[Number(btn.dataset.qcmd)];
        if (item.action) return item.action();
        const inp = $('chatInput');
        if (inp) {
          inp.value = item.text;
          if (item.text.endsWith(' ')) inp.focus();
          else sendMessage();
        }
      };
    });
  }

  /* ---------- Менеджер ключей, моделей и закрепления ролей ---------- */
  function renderKeysUI() {
    const box = $('keysList');
    if (!box) return;
    if (!AI.pool.length) {
      box.innerHTML = '<div style="font-size:12px;color:var(--txt3);padding:10px;border:1px dashed var(--line);border-radius:8px;text-align:center">Пока не добавлено ни одного ключа ИИ. Нажмите «+ Добавить ключ» сверху.</div>';
    } else {
      box.innerHTML = AI.pool.map(item => {
        const provName = window.PROVIDERS?.[item.prov]?.name || item.prov;
        const masked = item.key.length > 8 ? `${item.key.slice(0, 5)}•••${item.key.slice(-4)}` : '••••••';
        return `<div style="display:flex;align-items:center;gap:8px;padding:8px 10px;background:var(--bg);border:1px solid var(--line);border-radius:8px;font-size:12.5px">
          <div style="flex:1;min-width:0">
            <div style="font-weight:600;color:var(--accent2)">${esc(provName)} ${item.label ? `· <span style="color:var(--txt)">${esc(item.label)}</span>` : ''}</div>
            <div style="font:11px var(--mono);color:var(--txt3)">${esc(masked)}</div>
          </div>
          <button class="btn" data-delkey="${esc(item.id)}" style="padding:4px 8px;color:var(--bad)" title="Удалить ключ">✕</button>
        </div>`;
      }).join('');

      box.querySelectorAll('[data-delkey]').forEach(btn => {
        btn.onclick = () => {
          AI.pool = AI.pool.filter(x => x.id !== btn.dataset.delkey);
          localStorage.setItem('omni.keypool_list', JSON.stringify(AI.pool));
          renderKeysUI();
          refreshModelDropdown();
          toast('Ключ удалён. Нажмите «💾 Сохранить и зашифровать всё».');
        };
      });
    }
    refreshModelDropdown();
  }

  function refreshModelDropdown() {
    const sel = $('modelSelect');
    if (!sel || !window.aiRouter) return;
    const avail = aiRouter.getAvailableModels();
    const optsHtml = avail.map(m => `<option value="${esc(m.id)}">${esc(m.label)}</option>`).join('');
    sel.innerHTML = `<option value="auto">🧠 Авто-подбор (${AI.pool.length} кл. / ${avail.length} мод.)</option>` + optsHtml;
    if (AI.selected && Array.from(sel.options).some(o => o.value === AI.selected)) {
      sel.value = AI.selected;
    }

    document.querySelectorAll('.role-sel').forEach(rs => {
      const rKey = rs.dataset.role;
      rs.innerHTML = `<option value="auto">🧠 Авто-подбор по умолчанию</option>` + optsHtml;
      const saved = AI.roleModels?.[rKey];
      if (saved && Array.from(rs.options).some(o => o.value === saved)) {
        rs.value = saved;
      }
      rs.onchange = () => {
        AI.roleModels[rKey] = rs.value;
        localStorage.setItem('omni.role_models', JSON.stringify(AI.roleModels));
        toast(`Модель закреплена за ролью! Нажмите «💾 Сохранить и зашифровать всё».`);
      };
    });
  }

  function setView(v) {
    document.querySelectorAll('.view').forEach(el => el.classList.toggle('on', el.id === `v-${v}`));
    document.querySelectorAll('#tabs .tab').forEach(b => b.classList.toggle('on', b.dataset.v === v));
    if (v === 'graph') renderGraphView();
    if (v === 'cards') renderCards();
    if (v === 'files') renderFileTree();
    if (v === 'sketch') renderSketches();
    if (v === 'books') renderBooksView();
    if (v === 'settings') renderKeysUI();
    if (v === 'import') renderImportConveyor();
  }

  /* ---------- ВЫДЕЛЕННЫЙ ИИ-БИБЛИОТЕКАРЬ И СВЕРЩИК (ЭКОНОМНЫЙ КОНВЕЙЕР) ---------- */
  function renderImportConveyor() {
    const view = $('v-import');
    if (!view) return;
    const container = view.querySelector('.container');
    if (!container) return;

    const inboxFiles = GH.tree.filter(f => f.path.includes('00_Inbox_Входящие/') && f.path.endsWith('.md') && !f.path.endsWith('README.md'));
    const pinnedLib = AI.roleModels?.librarian && AI.roleModels.librarian !== 'auto'
      ? aiRouter.findModelLabel(AI.roleModels.librarian)
      : 'Авто-подбор (быстрая экономная модель)';

    container.innerHTML = `
      <div class="hero-card">
        <h2>🤖 Выделенный ИИ-Библиотекарь и Сверщик Архива</h2>
        <p>Закреплённая модель: <b>${esc(pinnedLib)}</b> · Режим жёсткой экономии токенов (без истории чата, обработка по 1 файлу с авто-паузой 3.5с, детектором конфликтов в <code>00_Конфликты_Канона.md</code> и очисткой Inbox).</p>
      </div>

      <div class="grid" style="margin-bottom:14px">
        <div class="card">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
            <h3>1. Очередь файлов в Inbox (${inboxFiles.length})</h3>
            <div style="display:flex;gap:6px">
              <button class="btn" id="btnSelectAllInbox">☑ Все</button>
              <button class="btn" id="btnRefreshInboxList">🔄</button>
            </div>
          </div>
          <label style="display:flex;align-items:center;gap:6px;font-size:12px;margin-bottom:8px;cursor:pointer;color:var(--accent2)">
            <input type="checkbox" id="chkEmochiFilter" checked> 🧹 Фильтр «Пылесос Emochi» (вырезать болтовню)
          </label>
          <div id="inboxQueueList" style="max-height:240px;overflow-y:auto;display:flex;flex-direction:column;gap:5px;border:1px solid var(--line);border-radius:8px;padding:8px;background:var(--bg)">
            ${inboxFiles.length ? inboxFiles.map((f, i) => `
              <label style="display:flex;align-items:center;gap:8px;font-size:12px;cursor:pointer;padding:4px 6px;border-radius:6px;background:var(--bg2)">
                <input type="checkbox" class="inb-chk" value="${esc(f.path)}" ${i < 5 ? 'checked' : ''}>
                <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(f.path.split('/').pop())}</span>
              </label>
            `).join('') : '<div style="font-size:12px;color:var(--txt3);text-align:center;padding:20px">Папка 00_Inbox_Входящие пуста!</div>'}
          </div>
          <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">
            <button class="btn p" id="btnStartInboxRobot" style="flex:1">▶️ Запустить разбор выбранных</button>
            <button class="btn" id="btnStopInboxRobot" style="display:none;background:var(--bad);color:#fff">⏹ Остановить</button>
          </div>
        </div>

        <div class="card">
          <h3>2. Загрузить новые файлы в Inbox</h3>
          <p style="font-size:12px;color:var(--txt2);margin:6px 0">Выберите файлы (.md / .txt) с устройства или вставьте сырую переписку:</p>
          <input type="file" id="batchFilesInput" multiple accept=".md,.txt,.markdown" style="display:none">
          <button class="btn" id="btnPickBatchFiles" style="width:100%;margin-bottom:8px">⬆️ Загрузить файлы с ПК / телефона</button>
          <textarea id="importText" class="field" style="min-height:115px;font-family:var(--mono)" placeholder="Или вставьте текст чата сюда…"></textarea>
          <button class="btn p" id="btnSaveRawImport" style="margin-top:8px;width:100%">💾 Сохранить текст в очередь Inbox</button>
        </div>
      </div>

      <div class="card">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px">
          <b>📋 Журнал работы Библиотекаря:</b>
          <span id="inboxProgressBadge" style="font:11.5px var(--mono);color:var(--accent2)">Ожидание запуска</span>
        </div>
        <pre id="importLog" style="background:var(--bg);border:1px solid var(--line);padding:12px;border-radius:9px;min-height:140px;max-height:320px;overflow-y:auto;white-space:pre-wrap;font:12px var(--mono);color:var(--txt2)">Выберите файлы слева и нажмите «▶️ Запустить разбор выбранных».</pre>
      </div>
    `;

    on('btnRefreshInboxList', 'click', async () => {
      await ghApi.syncTree();
      renderImportConveyor();
    });

    on('btnSelectAllInbox', 'click', () => {
      const chks = Array.from(document.querySelectorAll('.inb-chk'));
      const allChecked = chks.every(c => c.checked);
      chks.forEach(c => c.checked = !allChecked);
    });

    on('btnPickBatchFiles', 'click', () => $('batchFilesInput')?.click());
    on('batchFilesInput', 'change', async e => {
      const files = Array.from(e.target.files || []);
      if (!files.length) return;
      const log = $('importLog');
      log.textContent = `⏳ Загружаю ${files.length} файлов в 00_Inbox_Входящие…\n`;
      for (const f of files) {
        try {
          const txt = await f.text();
          const safeName = f.name.replace(/[^\wа-яА-ЯёЁ._-]/g, '_');
          await ghApi.writeFile(`00_Издательство_и_Межмирье/00_Inbox_Входящие/${safeName}`, txt, `Импорт ${safeName}`);
          log.textContent += `✅ Загружен: ${safeName}\n`;
        } catch (err) {
          log.textContent += `❌ Ошибка (${f.name}): ${err.message}\n`;
        }
      }
      await ghApi.syncTree();
      renderImportConveyor();
    });

    on('btnSaveRawImport', 'click', async () => {
      const txt = $('importText')?.value.trim();
      if (!txt) return;
      const p = `00_Издательство_и_Межмирье/00_Inbox_Входящие/Чат_${Date.now()}.md`;
      await ghApi.writeFile(p, txt, 'Сохранение чата в Inbox');
      if ($('importText')) $('importText').value = '';
      await ghApi.syncTree();
      renderImportConveyor();
      toast('Добавлено в очередь Inbox!');
    });

    on('btnStopInboxRobot', 'click', () => {
      if (ST.inboxAbort) ST.inboxAbort.abort();
      ST.inboxRunning = false;
      if ($('btnStopInboxRobot')) $('btnStopInboxRobot').style.display = 'none';
      if ($('btnStartInboxRobot')) $('btnStartInboxRobot').disabled = false;
      if ($('inboxProgressBadge')) $('inboxProgressBadge').textContent = '⏹ Остановлено';
    });

    on('btnStartInboxRobot', 'click', runInboxConveyor);
  }

  async function runInboxConveyor() {
    if (ST.inboxRunning) return;
    const selectedPaths = Array.from(document.querySelectorAll('.inb-chk:checked')).map(c => c.value);
    if (!selectedPaths.length) {
      toast('Отметьте галочками хотя бы один файл в очереди!');
      return;
    }

    const log = $('importLog');
    const badge = $('inboxProgressBadge');
    const startBtn = $('btnStartInboxRobot');
    const stopBtn = $('btnStopInboxRobot');
    const cleanEmochi = $('chkEmochiFilter')?.checked ?? true;

    ST.inboxRunning = true;
    ST.inboxAbort = new AbortController();
    if (startBtn) startBtn.disabled = true;
    if (stopBtn) stopBtn.style.display = 'inline-flex';
    log.textContent = `🚀 Запуск экономного ИИ-Библиотекаря для ${selectedPaths.length} файлов…\n\n`;

    const u = GH.activeUniv;
    const canonSummary = await ghApi.readFile(`${u}/00_Ядро_и_Память/Канон_и_Законы.md`).then(r => r.text.slice(0, 2500)).catch(() => '');
    let processedCount = 0;

    for (let i = 0; i < selectedPaths.length; i++) {
      if (ST.inboxAbort.signal.aborted) break;
      const filePath = selectedPaths[i];
      const fileName = filePath.split('/').pop();
      if (badge) badge.textContent = `Файл ${i + 1} из ${selectedPaths.length}: ${fileName}`;
      log.textContent += `----------------------------------------\n📄 [${i + 1}/${selectedPaths.length}] Читаю: ${fileName}\n`;
      log.scrollTop = log.scrollHeight;

      try {
        const fileData = await ghApi.readFile(filePath, true);
        if (fileData.text.includes('[РАЗОБРАНО')) {
          log.textContent += `⏭ Пропущен (уже разобран ранее).\n`;
          continue;
        }

        const sysPrompt = [
          window.ROLE_PROFILES?.librarian || `Ты ИИ-Библиотекарь Вселенной «${u}».`,
          `Активная Вселенная: ${u}. Работай максимально сжато и экономь токены.`,
          cleanEmochi ? 'ФИЛЬТР EMOCHI: Отбрось светскую болтовню, приветствия и повторные реплики — оставь только факты лора, анкеты и чистые сцены.' : '',
          'Правила маршрутизации через write_file / remember_fact:',
          `- Досье героев -> ${u}/03_Персонажи_и_Варианты/Имя_Героя/_index.md (укажи home_world)`,
          `- Описания миров/секторов -> ${u}/02_Сектора_и_Миры/`,
          `- Законы/лор -> ${u}/00_Ядро_и_Память/Канон_и_Законы.md`,
          `- Противоречия с каноном -> ${u}/00_Ядро_и_Память/00_Конфликты_Канона.md`,
          `- Сцены/наброски -> ${u}/07_Мастерская_Набросков/02_Сырые_Сцены_и_Диалоги/`,
          `- Мусор/дубли -> ${u}/07_Мастерская_Набросков/04_Кладбище_Вырезанного/Архив_Inbox.md`,
          `ЗАПРЕТ АВТО-ЦЕНЗОРА: Никаких старых имён (Арма, Мурей, Валтас, Камайн, Нитор).`,
          `В конце вызови write_file для «${filePath}» с текстом «[РАЗОБРАНО И ПЕРЕНЕСЕНО В КАНОН — МОЖНО УДАЛИТЬ]».`,
          `Краткий Канон:\n${canonSummary}`
        ].filter(Boolean).join('\n');

        const res = await aiRouter.generateAgentic([
          { role: 'system', content: sysPrompt },
          { role: 'user', content: `Разбери файл (${filePath}):\n\n${fileData.text.slice(0, 22000)}` }
        ], 'canon', studioTools.TOOLS_SPEC, 0.2, step => {
          if (step.type === 'tool_start') {
            log.textContent += `  🛠 ${step.name}: ${step.args.path || step.args.fact || ''}\n`;
            log.scrollTop = log.scrollHeight;
          }
        }, ST.inboxAbort.signal, 'librarian');

        processedCount++;
        log.textContent += `✅ Готово (${res.usedModel}): ${res.text.slice(0, 180).replace(/\n/g, ' ')}\n`;

        if (i < selectedPaths.length - 1 && !ST.inboxAbort.signal.aborted) {
          await new Promise(r => setTimeout(r, 3500));
        }
      } catch (err) {
        if (ST.inboxAbort.signal.aborted) {
          log.textContent += `⏹ Прервано пользователем.\n`;
          break;
        }
        log.textContent += `⚠️ Ошибка на файле ${fileName}: ${err.message}\n`;
      }
      log.scrollTop = log.scrollHeight;
    }

    if (processedCount > 0) {
      await studioTools.logProgress(`Библиотекарь разобрал файлов из Inbox: ${processedCount}`);
    }

    ST.inboxRunning = false;
    ST.inboxAbort = null;
    if (startBtn) startBtn.disabled = false;
    if (stopBtn) stopBtn.style.display = 'none';
    if (badge) badge.textContent = '✅ Конвейер завершён';
    await ghApi.syncTree();
    refreshSelectors();
    log.textContent += `\n🎉 Пакетная обработка завершена! Разобрано: ${processedCount}.`;
    toast(`Библиотекарь завершил работу (${processedCount} файлов)`);
  }
  function refreshSelectors() {
    const u = GH.activeUniv;
    const uSel = $('selUniverse');
    if (uSel) uSel.innerHTML = GH.universes.map(x => `<option value="${esc(x)}" ${x === u ? 'selected' : ''}>🌌 ${esc(x.replace(/^\d+_/, ''))}</option>`).join('');

    const worlds = GH.tree.filter(f => f.path.startsWith(`${u}/02_Сектора_и_Миры/`) && f.path.endsWith('_index.md'));
    if ($('selWorld')) {
      $('selWorld').innerHTML = '<option value="">— Все миры Вселенной —</option>' +
        worlds.map(w => {
          const label = w.path.replace(`${u}/02_Сектора_и_Миры/`, '').replace('/_index.md', '').replace(/\//g, ' → ');
          return `<option value="${esc(w.path)}">${esc(label)}</option>`;
        }).join('');
    }

    const chars = GH.tree.filter(f => f.path.startsWith(`${u}/03_Персонажи_и_Варианты/`) && (f.path.endsWith('_index.md') || f.path.split('/').length === 3));
    const charOpts = chars.map(c => {
      const name = c.path.replace(`${u}/03_Персонажи_и_Варианты/`, '').replace('/_index.md', '').replace(/\.md$/, '');
      return `<option value="${esc(c.path)}">👤 ${esc(name)}</option>`;
    }).join('');
    if ($('selChar')) $('selChar').innerHTML = '<option value="">— Без привязки к герою —</option>' + charOpts;
    if ($('selChar2')) $('selChar2').innerHTML = '<option value="">— Один герой —</option>' + charOpts;

    const books = GH.tree.filter(f => (f.path.startsWith(`${u}/05_Книги_и_Рукописи/`) || f.path.startsWith(`${u}/08_Книги_и_Рукописи/`)) && f.path.endsWith('_index.md'));
    if ($('selBook')) {
      $('selBook').innerHTML = '<option value="">— Без привязки к книге —</option>' +
        books.map(b => {
          const name = b.path.replace(/^[^/]+\/\d+_Книги_и_Рукописи\//, '').replace('/_index.md', '');
          return `<option value="${esc(b.path)}">📖 ${esc(name)}</option>`;
        }).join('');
    }

    renderInspector();
    renderContextPills();
  }

  function renderInspector() {
    const box = $('inspList');
    if (!box) return;
    const u = GH.activeUniv;
    const mdFiles = GH.tree.filter(f => f.path.startsWith(u + '/') && f.path.endsWith('.md'));
    box.innerHTML = `<div style="font-size:11.5px;color:var(--txt2)">Отметьте файлы, которые ИИ держит в памяти:</div>`;
    mdFiles.slice(0, 75).forEach(f => {
      if (GH.shieldOn && ghApi.isSpoilerPath(f.path)) return;
      const row = document.createElement('label');
      row.className = 'insp-item';
      row.style.cssText = 'display:flex;align-items:center;gap:8px;cursor:pointer';
      const checked = ST.extraContext.has(f.path) ? 'checked' : '';
      row.innerHTML = `<input type="checkbox" ${checked}> <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(f.path.slice(u.length + 1))}</span>`;
      row.querySelector('input').onchange = e => {
        if (e.target.checked) ST.extraContext.add(f.path);
        else ST.extraContext.delete(f.path);
        renderContextPills();
      };
      box.appendChild(row);
    });
  }

  function newChat() {
    const id = 'chat_' + Date.now();
    ST.chats.unshift({ id, title: 'Новая сессия', mode: ST.mode, msgs: [], summary: '' });
    ST.activeChatId = id;
    saveChats();
    renderChatList();
    renderMessages();
  }

  function renderChatList() {
    const box = $('chatList');
    if (!box) return;
    box.innerHTML = ST.chats.map(c => `
      <div class="ci ${c.id === ST.activeChatId ? 'on' : ''}" data-id="${c.id}">
        <span class="ct">${esc(c.title)}</span>
        <button class="del" data-exp="${c.id}" title="Скачать чат (.md)">↓</button>
        <button class="del" data-del="${c.id}" title="Удалить">✕</button>
      </div>
    `).join('');
    box.querySelectorAll('.ci').forEach(el => {
      el.onclick = e => {
        if (e.target.dataset.exp) {
          const c = ST.chats.find(x => x.id === e.target.dataset.exp);
          if (c) {
            const md = `# ${c.title}\n\n` + c.msgs.map(m => `### ${m.role === 'user' ? 'Автор' : (m.speaker || 'Omniverse ИИ')}\n\n${m.content}`).join('\n\n---\n\n');
            const a = document.createElement('a');
            a.href = URL.createObjectURL(new Blob([md], { type: 'text/markdown' }));
            a.download = `${c.title.replace(/[^\wа-яА-ЯёЁ_-]/g, '_')}.md`;
            a.click();
          }
          return;
        }
        if (e.target.dataset.del) {
          ST.chats = ST.chats.filter(x => x.id !== e.target.dataset.del);
          if (ST.activeChatId === e.target.dataset.del) ST.activeChatId = ST.chats[0]?.id || null;
          saveChats();
          renderChatList(); renderMessages();
          return;
        }
        ST.activeChatId = el.dataset.id;
        renderChatList(); renderMessages();
      };
    });
  }

  function formatToolLabel(name, args) {
    if (name === 'search_vault') return `🔍 Поиск: «${args.query || ''}»`;
    if (name === 'read_file') return `📖 Читаю: ${args.path || ''}`;
    if (name === 'replace_in_file') return `✏️ Правлю: ${args.path || ''}`;
    if (name === 'write_file') return `💾 Записываю: ${args.path || ''}`;
    if (name === 'remember_fact') return `🧠 Память Архива`;
    return `🛠 ${name}`;
  }

  async function compressHistoryIfNeeded(chat) {
    if (chat.msgs.length <= 12) return;
    const oldSlice = chat.msgs.slice(0, chat.msgs.length - 6);
    const digest = oldSlice
      .map(m => `${m.role === 'user' ? 'Автор' : 'ИИ'}: ${String(m.content || '').slice(0, 140).replace(/\n/g, ' ')}`)
      .join(' | ');
    chat.summary = (chat.summary ? chat.summary + ' -> ' : '') + digest.slice(0, 1200);
    chat.msgs = chat.msgs.slice(-6);
    saveChats();
  }

  function renderMessages() {
    const box = $('chatInner');
    if (!box) return;
    const chat = ST.chats.find(c => c.id === ST.activeChatId);
    if (!chat || !chat.msgs.length) {
      const inboxCount = GH.tree.filter(f => f.path.includes('00_Inbox_Входящие/') && f.path.endsWith('.md') && !f.path.endsWith('README.md')).length;
      box.innerHTML = `<div class="hero-card" style="margin-top:24px">
        <h2>✨ Единый Мульти-чат Omniverse Studio Pro 2.3</h2>
        <p style="margin-bottom:10px">Меняйте модель вверху прямо посреди разговора или вызывайте специалистов через <b>@</b> / <b>/</b>. В Inbox сейчас файлов: <b>${inboxCount}</b>.</p>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px;font-size:12px;color:var(--txt2)">
          <div style="background:var(--bg2);padding:8px 10px;border-radius:8px;border:1px solid var(--line)"><b>@консилиум</b> — спор 3-х моделей (Логик + Драматург + Скептик)</div>
          <div style="background:var(--bg2);padding:8px 10px;border-radius:8px;border:1px solid var(--line)"><b>@дьявол</b> — Адвокат Дьявола (5 способов сломать сюжетный ход)</div>
          <div style="background:var(--bg2);padding:8px 10px;border-radius:8px;border:1px solid var(--line)"><b>@писатель / @библиотекарь</b> — вызов закреплённой нейросети</div>
          <div style="background:var(--bg2);padding:8px 10px;border-radius:8px;border:1px solid var(--line)"><b>🎨 Палитра (внизу слева)</b> — конструктор тем и пресетов на диск</div>
        </div>
      </div>`;
      return;
    }
    box.innerHTML = '';
    chat.msgs.forEach((m, idx) => {
      const row = document.createElement('div');
      row.className = `msg ${m.role === 'user' ? 'user' : 'ai'}`;

      let passportHtml = '';
      if (m.role === 'ai' && m.committedPaths && m.committedPaths.length) {
        const links = m.committedPaths.map(p => `<button class="commit-link" data-opencommit="${esc(p)}">📄 ${esc(p.split('/').pop())}</button>`).join('');
        passportHtml = `<div class="commit-passport">
          <div class="commit-passport-hdr">✅ Паспорт коммита: реально записано в GitHub (${m.committedPaths.length})</div>
          <div class="commit-links">${links}</div>
        </div>`;
      }

      let qwenHtml = '';
      if (m.role === 'ai' && m.steps && m.steps.length) {
        const isRunning = m.running;
        const headerTitle = isRunning
          ? `<span class="qwen-spin"></span> <span>${esc(m.liveStatus || 'ИИ думает и работает с базой…')}</span>`
          : `<span>🧠 Ход мыслей и действий ИИ (${m.steps.length} шагов · ${m.elapsed || '1.0'}с)</span>`;

        const stepsHtml = m.steps.map(s => {
          if (s.type === 'cmd') return `<div class="q-step ok">⚡ <b>${esc(s.text)}</b></div>`;
          if (s.type === 'think') return `<div class="q-think">💭 ${esc(s.text)}</div>`;
          if (s.type === 'tool') {
            const diffPart = s.diff
              ? `<div class="diff-box"><div class="diff-del">− ${esc(s.diff.old.slice(0, 220))}</div><div class="diff-add">+ ${esc(s.diff.next.slice(0, 220))}</div></div>`
              : '';
            return `<div class="q-step ${s.done ? 'ok' : 'run'}"><div>${s.done ? '✅' : '⏳'} <span>${esc(s.label)}</span></div>${diffPart}</div>`;
          }
          return '';
        }).join('');

        qwenHtml = `<div class="qwen-box ${isRunning ? '' : 'collapsed'}" id="qbox_${idx}">
          <div class="qwen-hdr" onclick="this.parentElement.classList.toggle('collapsed')">
            ${headerTitle}
            <span style="margin-left:auto;font-size:10px;opacity:.7">▼</span>
          </div>
          <div class="qwen-body">${stepsHtml}</div>
        </div>`;
      }

      row.innerHTML = `
        <div class="av">${m.role === 'user' ? 'Я' : 'Ω'}</div>
        <div class="msg-body">
          ${m.role === 'ai' && m.speaker ? `<div class="speaker-tag">🤖 ${esc(m.speaker)}</div>` : ''}
          ${passportHtml}
          ${qwenHtml}
          <div class="bubble">${m.role === 'user' ? esc(m.content) : formatRichText(m.content)}</div>
          ${m.meta ? `<div class="meta">${esc(m.meta)}</div>` : ''}
          ${m.role === 'user' && !ST.busy ? `<div class="acts"><button data-act="edit">✏️ Изменить</button></div>` : ''}
          ${m.role === 'ai' && !m.running ? `<div class="acts">
            <button data-act="approve">✅ Утвердить в базу</button>
            <button data-act="cont">✍️ Продолжить</button>
            <button data-act="altmodel">⚖️ Другой ИИ</button>
            <button data-act="copy">📋 Копировать</button>
            <button data-act="sketch">📝 В Наброски</button>
            ${m.undoId ? `<button class="undo-btn" data-act="undo">↩️ Откатить правку</button>` : ''}
            <button data-act="regen">🔄 Повторить</button>
          </div>` : ''}
        </div>
      `;

      row.querySelectorAll('[data-opencommit]').forEach(b => {
        b.onclick = () => {
          setView('files');
          openFileInEditor(b.dataset.opencommit);
        };
      });

      if (m.role === 'user' && !ST.busy) {
        row.querySelector('[data-act="edit"]').onclick = () => {
          $('chatInput').value = m.content;
          chat.msgs.splice(idx);
          saveChats();
          renderMessages();
          $('chatInput').focus();
        };
      }
      if (m.role === 'ai' && !m.running) {
        row.querySelector('[data-act="approve"]').onclick = () => {
          $('chatInput').value = 'Утверждаем! Запиши это в нужные файлы канона и Память Архива.';
          sendMessage();
        };
        row.querySelector('[data-act="cont"]').onclick = () => {
          $('chatInput').value = 'Продолжи сцену дальше в том же стиле, сохраняя динамику и ритм.';
          sendMessage();
        };
        row.querySelector('[data-act="altmodel"]').onclick = () => {
          const prevUser = chat.msgs[idx - 1];
          if (!prevUser || prevUser.role !== 'user') return;
          const avail = aiRouter.getAvailableModels();
          if (avail.length > 1) {
            const nextM = avail.find(x => x.label !== m.speaker) || avail[0];
            AI.selected = nextM.id;
            if ($('modelSelect')) $('modelSelect').value = nextM.id;
            toast(`Переключено на ${nextM.label} для второго мнения!`);
          }
          $('chatInput').value = prevUser.content;
          sendMessage();
        };
        row.querySelector('[data-act="copy"]').onclick = () => { navigator.clipboard.writeText(m.content); toast('Скопировано'); };
        row.querySelector('[data-act="sketch"]').onclick = async () => {
          const p = `${GH.activeUniv}/07_Мастерская_Набросков/02_Сырые_Сцены_и_Диалоги/Сцена_${Date.now()}.md`;
          await ghApi.writeFile(p, m.content, 'Сохранение сцены из студии');
          toast('Сохранено в Мастерскую Набросков!');
        };
        const undoBtn = row.querySelector('[data-act="undo"]');
        if (undoBtn) {
          undoBtn.onclick = async () => {
            if (!confirm('Откатить все изменения файлов, сделанные в этом ответе ИИ?')) return;
            try {
              const cnt = await studioTools.undoTurn(m.undoId);
              m.undoId = null;
              m.committedPaths = [];
              saveChats();
              await ghApi.syncTree();
              refreshSelectors();
              renderMessages();
              toast(`↩️ Откачено файлов: ${cnt}`);
            } catch (err) { toast(`❌ ${err.message}`); }
          };
        }
        row.querySelector('[data-act="regen"]').onclick = () => {
          const prevUser = chat.msgs[idx - 1];
          if (prevUser && prevUser.role === 'user') {
            chat.msgs.splice(idx - 1, 2);
            $('chatInput').value = prevUser.content;
            sendMessage();
          }
        };
      }
      box.appendChild(row);
    });
    if ($('chatScroll')) $('chatScroll').scrollTop = $('chatScroll').scrollHeight;
  }

  function formatRichText(txt) {
    const bt = String.fromCharCode(96, 96, 96);
    const parts = esc(txt).split(bt);
    const html = parts.map((chunk, i) => (i % 2 === 1 ? `<pre>${chunk.replace(/^\w+\n/, '')}</pre>` : chunk)).join('');
    return html
      .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
      .replace(/^###\s+(.*)$/gm, '<h3>$1</h3>')
      .replace(/^##\s+(.*)$/gm, '<h2>$1</h2>')
      .replace(/\n/g, '<br>');
  }

  function setBusyState(isBusy) {
    ST.busy = isBusy;
    const btn = $('btnSend');
    if (!btn) return;
    if (isBusy) {
      btn.textContent = '⏹';
      btn.style.background = 'var(--bad)';
      btn.title = 'Остановить генерацию';
    } else {
      btn.textContent = '↑';
      btn.style.background = 'var(--accent)';
      btn.title = 'Отправить (Enter)';
    }
  }

  async function sendMessage() {
    if (ST.busy) {
      if (ST.abortCtrl) ST.abortCtrl.abort();
      return;
    }
    const inp = $('chatInput');
    if (!inp) return;
    const text = inp.value.trim();
    if (!text) return;
    inp.value = '';
    $('slashMenu')?.classList.remove('on');
    localStorage.removeItem('omni.draft_input');
    if ($('inputCounter')) $('inputCounter').textContent = '0 сл.';

    const detected = aiRouter.detectCommand(text);
    if (detected?.forceMode) setMode(detected.forceMode);

    if (!ST.activeChatId) newChat();
    const chat = ST.chats.find(c => c.id === ST.activeChatId);
    if (!chat.msgs.length) chat.title = text.slice(0, 42);
    await compressHistoryIfNeeded(chat);
    chat.msgs.push({ role: 'user', content: text });

    const aiMsg = {
      role: 'ai',
      speaker: '',
      content: 'Анализирую контекст и подключаю агента…',
      running: true,
      liveStatus: 'Инициализация агента…',
      steps: [],
      committedPaths: []
    };
    chat.msgs.push(aiMsg);
    renderChatList();
    renderMessages();

    ST.abortCtrl = new AbortController();
    setBusyState(true);
    studioTools.beginTurnTracking();
    const t0 = performance.now();

    try {
      const ctx = await studioTools.buildSmartContext({
        mode: ST.mode,
        userText: text,
        worldPath: $('selWorld')?.value || '',
        charFolder: $('selChar')?.value || '',
        charFolder2: $('selChar2')?.value || '',
        bookFolder: $('selBook')?.value || '',
        extraFiles: Array.from(ST.extraContext)
      });

      const sysFull = chat.summary
        ? `${ctx.sysText}\n\n=== СЖАТЫЙ КОНСПЕКТ РАННЕЙ ЧАСТИ ДИАЛОГА ===\n${chat.summary}`
        : ctx.sysText;

      const history = [
        { role: 'system', content: sysFull },
        ...chat.msgs.slice(0, -1).map(m => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.content }))
      ];

      const tools = studioTools.TOOLS_SPEC;
      const res = await aiRouter.generateAgentic(history, ST.mode, tools, ST.mode === 'rp' ? 0.8 : 0.55, step => {
        if (step.type === 'cmd') {
          aiMsg.steps.push({ type: 'cmd', text: step.text });
        } else if (step.type === 'status') {
          aiMsg.liveStatus = step.text;
        } else if (step.type === 'think') {
          aiMsg.steps.push({ type: 'think', text: step.text });
        } else if (step.type === 'tool_start') {
          aiMsg.liveStatus = formatToolLabel(step.name, step.args);
          const diffObj = step.name === 'replace_in_file' ? { old: step.args.old_text || '', next: step.args.new_text || '' } : null;
          aiMsg.steps.push({ type: 'tool', label: formatToolLabel(step.name, step.args), diff: diffObj, done: false });
        } else if (step.type === 'tool_done') {
          const lastTool = [...aiMsg.steps].reverse().find(s => s.type === 'tool' && !s.done);
          if (lastTool) lastTool.done = true;
        }
        renderMessages();
      }, ST.abortCtrl.signal);

      const track = studioTools.finishTurnTracking();
      if (track.undoId) aiMsg.undoId = track.undoId;
      if (track.committedPaths.length) {
        aiMsg.committedPaths = track.committedPaths;
        await studioTools.logProgress(`Обновлено файлов в чате: ${track.committedPaths.map(p => p.split('/').pop()).join(', ')}`);
      }

      if (res.didWrite) {
        await ghApi.syncTree();
        refreshSelectors();
      }

      const sec = ((performance.now() - t0) / 1000).toFixed(1);
      aiMsg.running = false;
      aiMsg.elapsed = sec;
      aiMsg.speaker = res.usedModel;
      aiMsg.content = res.text || 'Готово.';
      const radarNote = ctx.radarHits.length ? ` · Радар: +${ctx.radarHits.length}` : '';
      aiMsg.meta = `Время: ${sec}с · Контекст: ${ctx.attached.length} ф.${radarNote}`;
    } catch (e) {
      studioTools.finishTurnTracking();
      aiMsg.running = false;
      aiMsg.content = `⚠️ ${e.message}`;
    } finally {
      ST.abortCtrl = null;
      setBusyState(false);
      saveChats();
      renderMessages();
    }
  }

  async function renderGraphView() {
    const canvas = $('graphCanvas');
    const details = $('graphDetails');
    if (!canvas || !details) return;
    canvas.innerHTML = '<div class="empty-msg">Строю интерактивный граф Вселенной…</div>';

    const data = await studioTools.buildGraphData();
    const nodes = data.nodes;
    const edges = data.edges;

    if (!nodes.length) {
      canvas.innerHTML = '<div class="empty-msg">Пока нет карточек персонажей для графа. Создайте героев во вкладке «📇 Герои».</div>';
    } else {
      const w = 960, h = 400, cx = w / 2, cy = h / 2, r = Math.min(w, h) * 0.35;
      const pos = new Map();
      nodes.forEach((n, i) => {
        const ang = (2 * Math.PI * i) / nodes.length - Math.PI / 2;
        pos.set(n.name, { x: cx + r * Math.cos(ang), y: cy + r * Math.sin(ang) });
      });

      const linesSvg = edges.map(e => {
        const p1 = pos.get(e.from), p2 = pos.get(e.to);
        if (!p1 || !p2) return '';
        const mx = (p1.x + p2.x) / 2, my = (p1.y + p2.y) / 2;
        return `
          <line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke="#7c5cfc" stroke-opacity="0.55" stroke-width="2" />
          <rect x="${mx - 54}" y="${my - 10}" width="108" height="18" rx="6" fill="#1c1c22" stroke="#383844" />
          <text x="${mx}" y="${my + 3}" text-anchor="middle" fill="#a78bfa" font-size="10" font-family="sans-serif">${esc(e.label.slice(0, 18))}</text>
        `;
      }).join('');

      const nodesSvg = nodes.map(n => {
        const p = pos.get(n.name);
        return `
          <g class="g-node" data-gpath="${esc(n.path)}" data-gname="${esc(n.name)}">
            <circle cx="${p.x}" cy="${p.y}" r="23" fill="#25252d" stroke="#7c5cfc" stroke-width="2.5" />
            <text x="${p.x}" y="${p.y + 4}" text-anchor="middle" fill="#ececef" font-size="12" font-weight="bold">${esc(n.name.slice(0, 2).toUpperCase())}</text>
            <text x="${p.x}" y="${p.y + 39}" text-anchor="middle" fill="#ececef" font-size="12" font-weight="600">${esc(n.name)}</text>
            <text x="${p.x}" y="${p.y + 52}" text-anchor="middle" fill="#71717a" font-size="10">${esc(n.world)}</text>
          </g>
        `;
      }).join('');

      canvas.innerHTML = `<svg viewBox="0 0 ${w} ${h}">${linesSvg}${nodesSvg}</svg>`;
      canvas.querySelectorAll('.g-node').forEach(g => {
        g.onclick = () => {
          if (g.dataset.gpath) {
            setView('files');
            openFileInEditor(g.dataset.gpath);
          } else {
            toast(`Герой «${g.dataset.gname}» упомянут в Матрице связей`);
          }
        };
      });
    }

    details.innerHTML = `
      <div class="card">
        <h3>🔗 Связи персонажей (${edges.length})</h3>
        <div style="margin-top:8px;display:flex;flex-direction:column;gap:6px;max-height:220px;overflow-y:auto">
          ${edges.length ? edges.map(e => `<div style="font-size:12px;padding:6px 8px;background:var(--bg2);border-radius:7px"><b>${esc(e.from)}</b> ↔ <b>${esc(e.to)}</b>: <span style="color:var(--accent2)">${esc(e.label)}</span></div>`).join('') : '<span style="font-size:12px;color:var(--txt3)">Добавьте строки формата «- Герой А — Герой Б: союзники» в Матрица_Связей.md</span>'}
        </div>
      </div>
      <div class="card">
        <h3>⏳ Мульти-таймлайн (${data.timelineLines.length})</h3>
        <div style="margin-top:8px;display:flex;flex-direction:column;gap:6px;max-height:220px;overflow-y:auto;font-size:12px">
          ${data.timelineLines.length ? data.timelineLines.map(t => `<div style="padding:5px 8px;border-left:2px solid var(--info);background:var(--bg2);border-radius:4px">${esc(t)}</div>`).join('') : '<span style="font-size:12px;color:var(--txt3)">Заполните файл Таймлайн.md для отображения хронологии.</span>'}
        </div>
      </div>
      <div class="card">
        <h3>🔫 Ружья Чехова (${data.gunsCharged.length} / ${data.gunsFired.length})</h3>
        <div style="margin-top:8px;font-size:12px;display:flex;flex-direction:column;gap:5px">
          ${data.gunsCharged.map(g => `<div style="color:var(--warn)">🟠 Заряжено: <b>${esc(g)}</b></div>`).join('')}
          ${data.gunsFired.map(g => `<div style="color:var(--ok)">🟢 Выстрелило: ${esc(g)}</div>`).join('')}
          ${(!data.gunsCharged.length && !data.gunsFired.length) ? '<span style="color:var(--txt3)">Пока нет карточек в папках Ружья_Чехова.</span>' : ''}
        </div>
      </div>
    `;
  }

  async function renderSketches() {
    const grid = $('sketchGrid');
    if (!grid) return;
    const u = GH.activeUniv;
    const files = GH.tree.filter(f => f.path.startsWith(`${u}/07_Мастерская_Набросков/`) && f.path.endsWith('.md'));
    if (!files.length) {
      grid.innerHTML = '<div class="empty-msg">В Мастерской пока пусто. Создайте первый набросок сверху!</div>';
      return;
    }
    grid.innerHTML = files.map(f => {
      const parts = f.path.replace(`${u}/07_Мастерская_Набросков/`, '').split('/');
      const chk = ST.selectedSketches.has(f.path) ? 'checked' : '';
      return `<div class="card">
        <div style="display:flex;align-items:center;justify-content:space-between">
          <span style="font-size:11px;color:var(--accent2)">${esc(parts[0])}</span>
          <input type="checkbox" data-skchk="${esc(f.path)}" ${chk} title="Выбрать для склейки в главу">
        </div>
        <h4 style="margin:4px 0 10px">${esc(parts.slice(1).join('/'))}</h4>
        <div style="display:flex;gap:6px">
          <button class="btn" data-open="${esc(f.path)}">✎ Открыть</button>
          <button class="btn p" data-promote="${esc(f.path)}">🚀 В чистовик</button>
        </div>
      </div>`;
    }).join('');

    grid.querySelectorAll('[data-skchk]').forEach(ch => ch.onchange = () => {
      if (ch.checked) ST.selectedSketches.add(ch.dataset.skchk);
      else ST.selectedSketches.delete(ch.dataset.skchk);
    });
    grid.querySelectorAll('[data-open]').forEach(b => b.onclick = () => { setView('files'); openFileInEditor(b.dataset.open); });
    grid.querySelectorAll('[data-promote]').forEach(b => b.onclick = async () => {
      const book = $('selBook')?.value;
      if (!book) { toast('Сначала выберите Активную Книгу в левой панели!'); return; }
      const src = await ghApi.readFile(b.dataset.promote);
      const name = b.dataset.promote.split('/').pop();
      const target = `${book.replace('/_index.md', '')}/${name}`;
      await ghApi.writeFile(target, src.text, `Перенос наброска в чистовик: ${name}`);
      toast(`Перенесено в ${target}!`);
    });
  }

  async function renderCards() {
    const grid = $('cardsGrid');
    if (!grid) return;
    const u = GH.activeUniv;
    const chars = GH.tree.filter(f => f.path.startsWith(`${u}/03_Персонажи_и_Варианты/`) && (f.path.endsWith('_index.md') || f.path.split('/').length === 3));
    if (!chars.length) {
      grid.innerHTML = '<div class="empty-msg">Персонажей пока нет. Нажмите «+ Новый герой» сверху.</div>';
      return;
    }
    grid.innerHTML = '';
    for (const c of chars) {
      const f = await ghApi.readFile(c.path).catch(() => ({ meta: {}, body: '' }));
      const name = f.meta.title || c.path.replace(`${u}/03_Персонажи_и_Варианты/`, '').replace('/_index.md', '').replace(/\.md$/, '');
      const card = document.createElement('div');
      card.className = 'card';
      card.innerHTML = `
        <h3>👤 ${esc(name)}</h3>
        <div style="font-size:11.5px;color:var(--accent2);margin:4px 0">Основной мир: ${esc(f.meta.home_world || 'не указан')}</div>
        <div style="font-size:12px;color:var(--txt2);margin-bottom:10px">${esc((f.body || '').slice(0, 120))}…</div>
        <div style="display:flex;gap:6px">
          <button class="btn p" data-rp="${esc(c.path)}">🎭 Отыграть RP</button>
          <button class="btn" data-ed="${esc(c.path)}">✎ Досье</button>
        </div>
      `;
      card.querySelector('[data-rp]').onclick = () => {
        if ($('selChar')) $('selChar').value = c.path;
        setMode('rp');
        setView('chat');
        renderContextPills();
        toast(`Выбран герой для RP: ${name}`);
      };
      card.querySelector('[data-ed]').onclick = () => { setView('files'); openFileInEditor(c.path); };
      grid.appendChild(card);
    }
  }

  function renderFileTree() {
    const treeBox = $('fTree');
    if (!treeBox) return;
    const q = ($('fSearch')?.value || '').trim().toLowerCase();
    const all = GH.tree.filter(f => (!GH.shieldOn || !ghApi.isSpoilerPath(f.path)) && (!q || f.path.toLowerCase().includes(q)));
    const pinned = all.filter(f => ST.pinnedFiles.has(f.path));
    const regular = all.filter(f => !ST.pinnedFiles.has(f.path));

    const itemHtml = (f, isPin) => `
      <div class="f-item" data-p="${esc(f.path)}">
        <span class="star ${isPin ? 'pinned' : ''}" data-pin="${esc(f.path)}" title="Закрепить в избранном">${isPin ? '★' : '☆'}</span>
        <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(f.path)}</span>
      </div>`;

    treeBox.innerHTML = (pinned.length ? `<div style="font-size:10px;color:var(--warn);padding:4px 6px;font-weight:600">★ ЗАКРЕПЛЁННЫЕ</div>` + pinned.map(f => itemHtml(f, true)).join('') + `<div style="border-bottom:1px solid var(--line);margin:6px 0"></div>` : '') +
      regular.map(f => itemHtml(f, false)).join('');

    treeBox.querySelectorAll('.f-item').forEach(el => {
      el.onclick = e => {
        if (e.target.dataset.pin) {
          const p = e.target.dataset.pin;
          if (ST.pinnedFiles.has(p)) ST.pinnedFiles.delete(p);
          else ST.pinnedFiles.add(p);
          localStorage.setItem('omni.pinned', JSON.stringify(Array.from(ST.pinnedFiles)));
          renderFileTree();
          return;
        }
        treeBox.querySelectorAll('.f-item').forEach(x => x.classList.remove('on'));
        el.classList.add('on');
        openFileInEditor(el.dataset.p);
      };
    });
  }

  async function openFileInEditor(path) {
    const main = $('fMain');
    if (!main) return;
    main.innerHTML = '<div class="empty-msg">Загрузка файла с GitHub…</div>';
    try {
      const f = await ghApi.readFile(path, true);
      const mdOpts = GH.tree.filter(x => x.path.endsWith('.md') && (!GH.shieldOn || !ghApi.isSpoilerPath(x.path)))
        .map(x => `<option value="${esc(x.path)}">${esc(x.path)}</option>`).join('');

      main.innerHTML = `
        <div style="display:flex;align-items:center;gap:6px;margin-bottom:10px;flex-wrap:wrap">
          <b style="flex:1;font-size:13.5px;min-width:180px">${esc(path)}</b>
          <span id="edWordCount" style="font:11px var(--mono);color:var(--txt3)">${countWords(f.text)} сл.</span>
          <button class="btn" id="btnTypo" title="Расставить длинные тире и «ёлочки»">✨ Типографика</button>
          <button class="btn" id="btnReader" title="Открыть в режиме книги">📖 Читать</button>
          <button class="btn" id="btnDual" title="Открыть второй документ рядом">◫ Split</button>
          <button class="btn" id="btnSnap" title="Сохранить локальный снимок сцены">📸 Снимок</button>
          <button class="btn" id="btnFileHist">🕰 Git</button>
          <button class="btn" id="btnFileArchive" style="color:var(--warn)">🗑</button>
          <button class="btn p" id="btnFileSave">💾 Сохранить</button>
        </div>
        <div id="nightWatchBar" style="display:none;margin-bottom:8px;padding:7px 10px;border-radius:8px;background:rgba(245,158,11,.15);border:1px solid var(--warn);font-size:12px;color:var(--warn)"></div>
        <div class="ed-split ${ST.dualMode ? 'dual' : ''}" id="edSplitBox">
          <div style="display:flex;flex-direction:column;min-height:0">
            <textarea id="edArea" class="field" style="flex:1;min-height:460px;font-family:var(--mono);line-height:1.6">${esc(f.text)}</textarea>
          </div>
          <div class="ed-ref" id="edRefPane" style="display:${ST.dualMode ? 'flex' : 'none'}">
            <b>📑 Справочник рядом (Split-Screen)</b>
            <select id="selRefFile" class="field">${mdOpts}</select>
            <div id="refContent" style="font-size:12.5px;white-space:pre-wrap;color:var(--txt2);line-height:1.55">Выберите файл сверху для сверки…</div>
          </div>
        </div>
        <div id="histBox" style="margin-top:12px"></div>
      `;

      const area = $('edArea');
      const runNightWatch = () => {
        const warns = studioTools.nightWatchCheck(area.value);
        const bar = $('nightWatchBar');
        if (!bar) return;
        if (warns.length) {
          bar.style.display = 'block';
          bar.textContent = `🛡 Ночной сторож: ${warns.join(' · ')}`;
        } else {
          bar.style.display = 'none';
        }
      };
      runNightWatch();

      area.oninput = () => {
        if ($('edWordCount')) $('edWordCount').textContent = `${countWords(area.value)} сл.`;
        runNightWatch();
      };

      on('btnTypo', 'click', () => {
        area.value = studioTools.typographText(area.value);
        toast('✨ Типографика применена (— и «ёлочки»)');
      });

      on('btnReader', 'click', () => {
        const ov = document.createElement('div');
        ov.className = 'reader-overlay';
        ov.innerHTML = `
          <div class="reader-bar">
            <b style="flex:1">📖 ${esc(path.split('/').pop())} (${countWords(area.value)} слов)</b>
            <button class="btn p" id="closeReader">✕ Закрыть книгу</button>
          </div>
          <div class="reader-page"><div class="reader-text">${esc(area.value)}</div></div>
        `;
        document.body.appendChild(ov);
        ov.querySelector('#closeReader').onclick = () => ov.remove();
      });

      on('btnDual', 'click', () => {
        ST.dualMode = !ST.dualMode;
        $('edSplitBox')?.classList.toggle('dual', ST.dualMode);
        if ($('edRefPane')) $('edRefPane').style.display = ST.dualMode ? 'flex' : 'none';
      });

      on('selRefFile', 'change', async function () {
        if ($('refContent')) $('refContent').textContent = 'Загрузка…';
        const rf = await ghApi.readFile(this.value).catch(() => ({ text: 'Ошибка чтения' }));
        if ($('refContent')) $('refContent').textContent = rf.text;
      });

      on('btnSnap', 'click', () => {
        ST.snapshots[path] = { time: new Date().toLocaleTimeString('ru-RU'), text: area.value };
        localStorage.setItem('omni.snapshots', JSON.stringify(ST.snapshots));
        toast('📸 Снимок текущей версии сохранён!');
      });

      const saveFn = async () => {
        runNightWatch();
        try {
          await ghApi.writeFile(path, area.value, `Правка файла ${path}`);
          toast('✅ Сохранено и закоммичено в GitHub!');
        } catch (e) { toast(`❌ ${e.message}`); }
      };
      on('btnFileSave', 'click', saveFn);
      on('btnFileArchive', 'click', async () => {
        if (!confirm(`Перенести «${path}» в Кладбище Вырезанного?`)) return;
        const name = path.split('/').pop();
        await ghApi.writeFile(`${GH.activeUniv}/07_Мастерская_Набросков/04_Кладбище_Вырезанного/${name}`, area.value, `В вырезанное: ${name}`);
        await ghApi.writeFile(path, '[ПЕРЕНЕСЕНО В ВЫРЕЗАННОЕ — МОЖНО УДАЛИТЬ]', `Очистка ${path}`);
        toast('Перенесено в Кладбище Вырезанного!');
        renderFileTree();
      });
      area.onkeydown = e => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
          e.preventDefault();
          saveFn();
        }
      };
      on('btnFileHist', 'click', async () => {
        const commits = await ghApi.getFileHistory(path);
        const snapHtml = ST.snapshots[path]
          ? `<div style="padding:8px;background:var(--accent-soft);border-radius:8px;margin-bottom:8px;font-size:12px">📸 Есть локальный снимок от <b>${ST.snapshots[path].time}</b> <button class="btn" id="btnRestoreSnap" style="margin-left:8px">Восстановить снимок</button></div>`
          : '';
        if ($('histBox')) {
          $('histBox').innerHTML = snapHtml + '<h4>Последние коммиты Git:</h4>' + commits.map(c =>
            `<div style="font-size:12px;padding:6px 0;border-bottom:1px solid var(--line)">
              <b>${new Date(c.commit.author.date).toLocaleString('ru-RU')}</b> — ${esc(c.commit.message)}
            </div>`
          ).join('');
          on('btnRestoreSnap', 'click', () => {
            area.value = ST.snapshots[path].text;
            toast('Снимок восстановлен в редактор!');
          });
        }
      });
    } catch (e) { main.innerHTML = `<div class="empty-msg">Ошибка: ${esc(e.message)}</div>`; }
  }

  async function renderBooksView() {
    const u = GH.activeUniv;
    const books = GH.tree.filter(f => (f.path.startsWith(`${u}/05_Книги_и_Рукописи/`) || f.path.startsWith(`${u}/08_Книги_и_Рукописи/`)) && f.path.endsWith('_index.md'));
    if ($('bookFolder')) $('bookFolder').innerHTML = books.map(b => `<option value="${esc(b.path.replace('/_index.md', ''))}">${esc(b.path.replace('/_index.md', ''))}</option>`).join('');

    const statsGrid = $('booksStatsGrid');
    if (!statsGrid) return;
    statsGrid.innerHTML = '<div style="font-size:12px;color:var(--txt3)">Подсчитываю объём глав…</div>';
    const stats = await studioTools.getBooksStats();
    statsGrid.innerHTML = stats.length ? stats.map(s => `
      <div class="card">
        <div style="font-size:11px;color:var(--accent2)">ПРОГРЕСС КНИГИ</div>
        <h3 style="margin:4px 0">${esc(s.title)}</h3>
        <div style="font-size:12.5px;color:var(--txt2)">Глав: <b>${s.chaptersCount}</b> · Слов: <b>${s.words.toLocaleString('ru-RU')}</b> · Чтение: ~${s.readMins} мин.</div>
      </div>
    `).join('') : '';
  }

  function setMode(m) {
    ST.mode = m;
    document.querySelectorAll('#modeBox .m-btn').forEach(b => b.classList.toggle('on', b.dataset.m === m));
  }

  function init() {
    if (ST.initialized) return;
    ST.initialized = true;

    initThemeStudio();
    ghApi.loadCfg();
    loadChats();

    try { AI.pool = JSON.parse(localStorage.getItem('omni.keypool_list') || '[]'); } catch (e) { AI.pool = []; }
    try { AI.roleModels = JSON.parse(localStorage.getItem('omni.role_models') || '{}'); } catch (e) { AI.roleModels = {}; }

    if ($('cfgRepo')) $('cfgRepo').value = GH.cfg.repo || 'fdstory/creative-vault';
    if ($('cfgGhToken')) $('cfgGhToken').value = GH.cfg.token || '';
    if ($('cfgBranch')) $('cfgBranch').value = GH.cfg.branch || 'main';
    renderKeysUI();

    const savedDraft = localStorage.getItem('omni.draft_input');
    if (savedDraft && $('chatInput')) {
      $('chatInput').value = savedDraft;
      if ($('inputCounter')) $('inputCounter').textContent = `${countWords(savedDraft)} сл.`;
    }

    on('tabs', 'click', e => { const b = e.target.closest('.tab'); if (b) setView(b.dataset.v); });
    on('modeBox', 'click', e => { const b = e.target.closest('.m-btn'); if (b) setMode(b.dataset.m); });
    on('btnNewChat', 'click', newChat);
    on('btnSend', 'click', sendMessage);
    on('chatInput', 'keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); } });
    on('chatInput', 'input', function () {
      localStorage.setItem('omni.draft_input', this.value);
      if ($('inputCounter')) $('inputCounter').textContent = `${countWords(this.value)} сл.`;
      handleSlashMenu(this.value);
    });

    window.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setView('files');
        setTimeout(() => $('fSearch')?.focus(), 50);
      }
    });

    on('btnQuickIdea', 'click', () => {
      if ($('quickIdeaText')) $('quickIdeaText').value = '';
      if ($('ideaModal')) $('ideaModal').style.display = 'flex';
      $('quickIdeaText')?.focus();
    });
    on('btnCancelIdea', 'click', () => { if ($('ideaModal')) $('ideaModal').style.display = 'none'; });
    on('btnSaveIdea', 'click', async () => {
      const txt = $('quickIdeaText')?.value.trim();
      if (!txt) return;
      const p = `00_Издательство_и_Межмирье/00_Inbox_Входящие/Идея_${Date.now()}.md`;
      await ghApi.writeFile(p, `# Быстрая заметка (${new Date().toLocaleString('ru-RU')})\n\n${txt}\n`, 'Быстрая заметка на ходу');
      if ($('ideaModal')) $('ideaModal').style.display = 'none';
      toast('⚡ Заметка отправлена в Inbox!');
    });

    on('btnSprint', 'click', () => {
      if (ST.sprintTimer) {
        clearInterval(ST.sprintTimer);
        ST.sprintTimer = null;
        if ($('btnSprint')) $('btnSprint').textContent = '⏱ Спринт';
        toast('Спринт остановлен');
        return;
      }
      ST.sprintLeft = 15 * 60;
      toast('⏱ Писательский спринт 15 минут запущен!');
      ST.sprintTimer = setInterval(() => {
        ST.sprintLeft--;
        const m = String(Math.floor(ST.sprintLeft / 60)).padStart(2, '0');
        const s = String(ST.sprintLeft % 60).padStart(2, '0');
        if ($('btnSprint')) $('btnSprint').textContent = `⏱ ${m}:${s}`;
        if (ST.sprintLeft <= 0) {
          clearInterval(ST.sprintTimer);
          ST.sprintTimer = null;
          if ($('btnSprint')) $('btnSprint').textContent = '⏱ Спринт';
          toast('🎉 Спринт завершён! Отличная работа!');
        }
      }, 1000);
    });

    on('btnRefreshGraph', 'click', renderGraphView);
    on('btnEditMatrix', 'click', () => { setView('files'); openFileInEditor(`${GH.activeUniv}/00_Ядро_и_Память/Матрица_Связей.md`); });
    on('btnEditTimeline', 'click', () => { setView('files'); openFileInEditor(`${GH.activeUniv}/00_Ядро_и_Память/Таймлайн.md`); });

    on('btnStitchSketches', 'click', () => {
      const paths = Array.from(ST.selectedSketches);
      if (paths.length < 2) { toast('Отметьте галочками минимум 2 наброска!'); return; }
      ST.extraContext = new Set([...ST.extraContext, ...paths]);
      setMode('writer');
      setView('chat');
      renderContextPills();
      if ($('chatInput')) $('chatInput').value = 'Сшей прикреплённые наброски в единую связную главу: выровняй стыки, время суток и сохрани единый стиль.';
      sendMessage();
    });

    on('btnGlobalReplace', 'click', async () => {
      const f = $('repFind')?.value.trim();
      const w = $('repWith')?.value.trim();
      if (!f) { toast('Введите искомый текст!'); return; }
      if (!confirm(`Заменить «${f}» на «${w}» во всех файлах активной Вселенной?`)) return;
      try {
        const res = await studioTools.globalReplaceAll(f, w);
        await ghApi.syncTree();
        toast(`✅ Заменено совпадений: ${res.totalHits} (в ${res.changedFiles} файлах)`);
      } catch (err) { toast(`❌ ${err.message}`); }
    });

    on('btnFullBackup', 'click', async () => {
      toast('📦 Собираю полный бэкап Вселенной…');
      try {
        const b = await studioTools.exportFullUniverseBackup();
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([b.content], { type: 'text/markdown;charset=utf-8' }));
        a.download = b.filename;
        a.click();
        toast(`✅ Бэкап ${b.filename} скачан!`);
      } catch (err) { toast(`❌ ${err.message}`); }
    });

    on('modelSelect', 'change', function () { AI.selected = this.value; });
    on('selUniverse', 'change', function () { GH.activeUniv = this.value; refreshSelectors(); toast(`Вселенная: ${this.value}`); });
    on('selWorld', 'change', renderContextPills);
    on('selChar', 'change', renderContextPills);
    on('selChar2', 'change', renderContextPills);
    on('selBook', 'change', renderContextPills);

    on('shieldToggle', 'click', () => {
      GH.shieldOn = !GH.shieldOn;
      $('shieldSw')?.classList.toggle('on', GH.shieldOn);
      $('shieldToggle')?.classList.toggle('off', !GH.shieldOn);
      if ($('shieldTxt')) $('shieldTxt').textContent = GH.shieldOn ? '🙈 Щит спойлеров: ВКЛ' : '👁 Режим Демиурга (Спойлеры)';
      renderInspector();
    });

    on('btnInspector', 'click', () => $('app')?.classList.toggle('insp-open'));
    on('btnCloseInsp', 'click', () => $('app')?.classList.remove('insp-open'));
    on('btnMenu', 'click', () => $('side')?.classList.toggle('open'));
    on('btnLock', 'click', () => window.vaultLock && window.vaultLock.lockNow());

    on('btnAddKeyModal', 'click', () => {
      if ($('newKeyLabel')) $('newKeyLabel').value = '';
      if ($('newKeyVal')) $('newKeyVal').value = '';
      if ($('keyModal')) $('keyModal').style.display = 'flex';
      $('newKeyVal')?.focus();
    });
    on('btnCancelKey', 'click', () => { if ($('keyModal')) $('keyModal').style.display = 'none'; });
    on('btnConfirmKey', 'click', () => {
      const prov = $('newKeyProv')?.value || 'gem';
      const label = $('newKeyLabel')?.value.trim() || '';
      const key = $('newKeyVal')?.value.trim() || '';
      if (!key) { toast('Вставьте сам ключ!'); return; }
      AI.pool.push({ id: 'k_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), prov, label, key });
      localStorage.setItem('omni.keypool_list', JSON.stringify(AI.pool));
      if ($('keyModal')) $('keyModal').style.display = 'none';
      renderKeysUI();
      toast('Ключ добавлен! Нажмите «💾 Сохранить и зашифровать всё».');
    });

    on('btnSaveCfg', 'click', async () => {
      const repoClean = ($('cfgRepo')?.value || '').trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\/$/, '');
      const tokenClean = ($('cfgGhToken')?.value || '').trim();
      const branchClean = ($('cfgBranch')?.value || '').trim() || 'main';
      ghApi.saveCfg({ repo: repoClean, token: tokenClean, branch: branchClean });
      localStorage.setItem('omni.keypool_list', JSON.stringify(AI.pool));
      localStorage.setItem('omni.role_models', JSON.stringify(AI.roleModels));
      if (window.vaultLock) await window.vaultLock.saveEncryptedVault();
      await connectVault();
    });

    on('btnExportKeys', 'click', () => {
      const bundle = {
        gh: {
          repo: ($('cfgRepo')?.value || '').trim(),
          token: ($('cfgGhToken')?.value || '').trim(),
          branch: ($('cfgBranch')?.value || '').trim() || 'main'
        },
        keypool_list: AI.pool,
        role_models: AI.roleModels
      };
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' }));
      a.download = 'omni-keys.json';
      a.click();
      toast('Файл omni-keys.json скачан!');
    });

    on('btnImportKeys', 'click', () => $('fileKeysPick')?.click());
    on('fileKeysPick', 'change', async e => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        const data = JSON.parse(await f.text());
        if (data.gh) {
          ghApi.saveCfg(data.gh);
          if ($('cfgRepo')) $('cfgRepo').value = data.gh.repo || '';
          if ($('cfgGhToken')) $('cfgGhToken').value = data.gh.token || '';
          if ($('cfgBranch')) $('cfgBranch').value = data.gh.branch || 'main';
        }
        if (Array.isArray(data.keypool_list)) {
          AI.pool = data.keypool_list;
          localStorage.setItem('omni.keypool_list', JSON.stringify(AI.pool));
        }
        if (data.role_models && typeof data.role_models === 'object') {
          AI.roleModels = data.role_models;
          localStorage.setItem('omni.role_models', JSON.stringify(AI.roleModels));
        }
        renderKeysUI();
        if (window.vaultLock) await window.vaultLock.saveEncryptedVault();
        await connectVault();
        toast('Все ключи и ролевые настройки загружены!');
      } catch (err) { toast('Ошибка чтения файла ключей'); }
    });

    on('btnSync', 'click', connectVault);
    on('btnScaffold', 'click', async () => {
      toast('Создаю базовые системные файлы…');
      const n = await ghApi.scaffoldBaseFiles();
      await connectVault();
      toast(`Создано файлов: ${n}`);
    });

    on('btnNewSketch', 'click', async () => {
      const title = ($('skTitle')?.value || '').trim() || `Набросок_${Date.now()}`;
      const folder = $('skType')?.value || '02_Сырые_Сцены_и_Диалоги';
      const path = `${GH.activeUniv}/07_Мастерская_Набросков/${folder}/${title.replace(/\s+/g, '_')}.md`;
      await ghApi.writeFile(path, `---\ntitle: ${title}\ntype: набросок\nstatus: идея\n---\n\n# ${title}\n\n`, 'Новый набросок');
      if ($('skTitle')) $('skTitle').value = '';
      renderSketches();
      toast('Набросок создан!');
    });

    on('btnCreateChar', 'click', async () => {
      const name = prompt('Введите имя нового персонажа:');
      if (!name) return;
      const slug = name.trim().replace(/\s+/g, '_');
      const base = `${GH.activeUniv}/03_Персонажи_и_Варианты/${slug}`;
      await ghApi.writeFile(`${base}/_index.md`, `---\ntitle: ${name}\ntype: персона\nhome_world: Мир_База_Отделов\ncurrent_world: Мир_База_Отделов\nvisited_worlds: [Мир_База_Отделов]\nstatus: канон\n---\n\n# ${name}\n\n## Паспорт и Внешность\n\n## Актуальное состояние, травмы и инвентарь\n`, `Новый персонаж: ${name}`);
      await ghApi.writeFile(`${base}/Речевой_Портрет_RP.md`, `# Речевой портрет: ${name}\n\n- Манера речи:\n`, 'Речь персонажа');
      await ghApi.writeFile(`${base}/_secret_Тайны_и_Спойлеры.md`, `# Скрытые мотивы и тайны: ${name}\n\n`, 'Секретный файл персонажа');
      await ghApi.syncTree();
      refreshSelectors();
      renderCards();
      toast(`Папка персонажа «${name}» создана!`);
    });

    on('btnAddFile', 'click', async () => {
      const p = prompt(`Путь нового файла внутри ${GH.activeUniv}/:`, '00_Ядро_и_Память/Новая_Заметка.md');
      if (!p) return;
      const full = `${GH.activeUniv}/${p}`;
      await ghApi.writeFile(full, `# Новый документ\n\n`, 'Создание файла');
      await ghApi.syncTree();
      renderFileTree();
      openFileInEditor(full);
    });

    on('fSearch', 'input', renderFileTree);
    on('btnRunDiag', 'click', async () => {
      if ($('diagOut')) {
        $('diagOut').style.display = 'block';
        $('diagOut').textContent = 'Проверяю базу…';
        $('diagOut').textContent = await studioTools.runDiagnostics();
      }
    });

    on('btnBuildFb2', 'click', () => downloadCompiledBook('fb2'));
    on('btnBuildMd', 'click', () => downloadCompiledBook('md'));

    if (!ST.chats.length) newChat();
    else {
      ST.activeChatId = ST.chats[0].id;
      renderChatList();
      renderMessages();
    }
    renderContextPills();
    if (GH.cfg.repo && GH.cfg.token) connectVault();
    else setView('settings');
  }

  async function downloadCompiledBook(fmt) {
    try {
      const folder = $('bookFolder')?.value;
      const title = ($('bookTitle')?.value || '').trim() || 'Книга_Аларти';
      const cleanBeta = $('chkBetaClean')?.checked ?? true;
      const res = await studioTools.compileBook(folder, title, fmt, cleanBeta);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([res.content], { type: res.mime }));
      a.download = res.filename;
      a.click();
      toast(`Скачивается ${res.filename}`);
    } catch (e) { toast(`❌ ${e.message}`); }
  }

  async function connectVault() {
    try {
      if ($('ghStat')) $('ghStat').textContent = 'Подключение…';
      await ghApi.syncTree();
      if ($('ghDot')) $('ghDot').className = 'dot ok';
      if ($('ghStat')) $('ghStat').textContent = `${GH.cfg.repo} (${GH.tree.length} файлов)`;
      refreshSelectors();
      toast('База успешно подключена!');
    } catch (e) {
      if ($('ghDot')) $('ghDot').className = 'dot err';
      if ($('ghStat')) $('ghStat').textContent = 'Ошибка подключения';
      toast(`❌ ${e.message}`);
    }
  }

  window.addEventListener('omni-unlocked', init);
})();
