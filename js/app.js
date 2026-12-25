/** APP.JS · Главный контроллер Omniverse Studio Pro (Qwen-шаги ИИ, Умные команды и UX) **/
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const ST = {
    mode: 'canon',
    chats: [],
    activeChatId: null,
    extraContext: new Set(),
    busy: false,
    theme: localStorage.getItem('omni.theme') || 'dark'
  };

  function toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(t._tm);
    t._tm = setTimeout(() => t.classList.remove('on'), 3400);
  }

  function applyTheme(th) {
    ST.theme = th;
    localStorage.setItem('omni.theme', th);
    if (th === 'dark') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', th);
  }

  function countWords(str) {
    const m = String(str || '').trim().match(/\S+/g);
    return m ? m.length : 0;
  }

  /* ---------- Бейджи активной памяти и быстрых команд над полем ввода ---------- */
  function renderContextPills() {
    const box = $('ctxPills');
    if (!box) return;
    const pills = [];

    const wVal = $('selWorld')?.value;
    const cVal = $('selChar')?.value;
    const bVal = $('selBook')?.value;

    if (wVal) pills.push(`<span class="ctx-pill">🌍 <b>${esc(wVal.split('/').slice(-2, -1)[0] || 'Мир')}</b></span>`);
    if (cVal) pills.push(`<span class="ctx-pill">👤 <b>${esc(cVal.split('/').slice(-2, -1)[0] || cVal.split('/').pop())}</b></span>`);
    if (bVal) pills.push(`<span class="ctx-pill">📖 <b>${esc(bVal.split('/').slice(-2, -1)[0] || 'Книга')}</b></span>`);
    if (ST.extraContext.size > 0) pills.push(`<span class="ctx-pill">📎 Доп. файлов: <b>${ST.extraContext.size}</b></span>`);

    // Кнопки быстрых команд в 1 клик
    const quickCmds = [
      { label: '✅ Утверждаем', text: 'Утверждаем! Запиши все принятые решения и изменения в нужные файлы канона и Память Архива.' },
      { label: '📝 В наброски', text: 'Сохрани это в Мастерскую Набросков.' },
      { label: '🩺 Проверить канон', text: 'Проверь канон, хронологию и отсутствие запрещённых имён.' },
      { label: '📥 Разбери Inbox', text: 'Разбери входящие файлы из папки 00_Inbox_Входящие и разложи по базе.' }
    ];

    const cmdHtml = quickCmds.map((c, i) => `<button class="cmd-chip" data-qcmd="${i}">${c.label}</button>`).join('');
    box.innerHTML = pills.join('') + (pills.length ? '<span style="flex:1"></span>' : '') + cmdHtml;

    box.querySelectorAll('[data-qcmd]').forEach(btn => {
      btn.onclick = () => {
        $('chatInput').value = quickCmds[Number(btn.dataset.qcmd)].text;
        sendMessage();
      };
    });
  }

  /* ---------- Управление списком ключей и меню моделей ---------- */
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
          toast('Ключ удалён. Нажмите «Сохранить и зашифровать всё».');
        };
      });
    }
    refreshModelDropdown();
  }

  function refreshModelDropdown() {
    const sel = $('modelSelect');
    if (!sel || !window.aiRouter) return;
    const avail = aiRouter.getAvailableModels();
    sel.innerHTML = `<option value="auto">🧠 Авто-подбор (${AI.pool.length} кл. / ${avail.length} мод.)</option>` +
      avail.map(m => `<option value="${esc(m.id)}">${esc(m.label)}</option>`).join('');
  }

  function setView(v) {
    document.querySelectorAll('.view').forEach(el => el.classList.toggle('on', el.id === `v-${v}`));
    document.querySelectorAll('#tabs .tab').forEach(b => b.classList.toggle('on', b.dataset.v === v));
    if (v === 'cards') renderCards();
    if (v === 'files') renderFileTree();
    if (v === 'sketch') renderSketches();
    if (v === 'books') populateBookFolders();
    if (v === 'settings') renderKeysUI();
  }

  function refreshSelectors() {
    const u = GH.activeUniv;
    const uSel = $('selUniverse');
    uSel.innerHTML = GH.universes.map(x => `<option value="${esc(x)}" ${x === u ? 'selected' : ''}>🌌 ${esc(x.replace(/^\d+_/, ''))}</option>`).join('');

    const worlds = GH.tree.filter(f => f.path.startsWith(`${u}/02_Сектора_и_Миры/`) && f.path.endsWith('_index.md'));
    $('selWorld').innerHTML = '<option value="">— Все миры Вселенной —</option>' +
      worlds.map(w => {
        const label = w.path.replace(`${u}/02_Сектора_и_Миры/`, '').replace('/_index.md', '').replace(/\//g, ' → ');
        return `<option value="${esc(w.path)}">${esc(label)}</option>`;
      }).join('');

    const chars = GH.tree.filter(f => f.path.startsWith(`${u}/03_Персонажи_и_Варианты/`) && (f.path.endsWith('_index.md') || f.path.split('/').length === 3));
    $('selChar').innerHTML = '<option value="">— Без привязки к герою —</option>' +
      chars.map(c => {
        const name = c.path.replace(`${u}/03_Персонажи_и_Варианты/`, '').replace('/_index.md', '').replace(/\.md$/, '');
        return `<option value="${esc(c.path)}">👤 ${esc(name)}</option>`;
      }).join('');

    const books = GH.tree.filter(f => (f.path.startsWith(`${u}/05_Книги_и_Рукописи/`) || f.path.startsWith(`${u}/08_Книги_и_Рукописи/`)) && f.path.endsWith('_index.md'));
    $('selBook').innerHTML = '<option value="">— Без привязки к книге —</option>' +
      books.map(b => {
        const name = b.path.replace(/^[^/]+\/\d+_Книги_и_Рукописи\//, '').replace('/_index.md', '');
        return `<option value="${esc(b.path)}">📖 ${esc(name)}</option>`;
      }).join('');

    renderInspector();
    renderContextPills();
  }

  function renderInspector() {
    const box = $('inspList');
    const u = GH.activeUniv;
    const mdFiles = GH.tree.filter(f => f.path.startsWith(u + '/') && f.path.endsWith('.md'));
    box.innerHTML = `<div style="font-size:11.5px;color:var(--txt2)">Отметьте файлы, которые ИИ должен держать в памяти:</div>`;
    mdFiles.slice(0, 60).forEach(f => {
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
    ST.chats.unshift({ id, title: 'Новая сессия', mode: ST.mode, msgs: [] });
    ST.activeChatId = id;
    renderChatList();
    renderMessages();
  }

  function renderChatList() {
    $('chatList').innerHTML = ST.chats.map(c => `
      <div class="ci ${c.id === ST.activeChatId ? 'on' : ''}" data-id="${c.id}">
        <span class="ct">${esc(c.title)}</span>
        <button class="del" data-del="${c.id}">✕</button>
      </div>
    `).join('');
    $('chatList').querySelectorAll('.ci').forEach(el => {
      el.onclick = e => {
        if (e.target.dataset.del) {
          ST.chats = ST.chats.filter(x => x.id !== e.target.dataset.del);
          if (ST.activeChatId === e.target.dataset.del) ST.activeChatId = ST.chats[0]?.id || null;
          renderChatList(); renderMessages();
          return;
        }
        ST.activeChatId = el.dataset.id;
        renderChatList(); renderMessages();
      };
    });
  }

  function formatToolLabel(name, args) {
    if (name === 'search_vault') return `🔍 Поиск в базе: «${args.query || ''}»`;
    if (name === 'read_file') return `📖 Читаю файл: ${args.path || ''}`;
    if (name === 'replace_in_file') return `✏️ Правлю канон в: ${args.path || ''}`;
    if (name === 'write_file') return `💾 Записываю файл: ${args.path || ''}`;
    if (name === 'remember_fact') return `🧠 Записываю в Память Архива`;
    return `🛠 ${name}`;
  }

  function renderMessages() {
    const box = $('chatInner');
    const chat = ST.chats.find(c => c.id === ST.activeChatId);
    if (!chat || !chat.msgs.length) {
      box.innerHTML = `<div class="hero-card" style="margin-top:24px">
        <h2>✨ Студия готова к работе</h2>
        <p style="margin-bottom:10px">Пишите задачи обычным языком — студия понимает голосовые/текстовые команды и показывает каждый шаг работы ИИ:</p>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px;font-size:12px;color:var(--txt2)">
          <div style="background:var(--bg2);padding:8px 10px;border-radius:8px;border:1px solid var(--line)"><b>«Утверждаем»</b> — сама запишет всё в файлы канона и память</div>
          <div style="background:var(--bg2);padding:8px 10px;border-radius:8px;border:1px solid var(--line)"><b>«В наброски»</b> — сохранит сцену или ветку What-If в мастерскую</div>
          <div style="background:var(--bg2);padding:8px 10px;border-radius:8px;border:1px solid var(--line)"><b>«Отыграй от лица...»</b> — включит RP без метагейминга</div>
          <div style="background:var(--bg2);padding:8px 10px;border-radius:8px;border:1px solid var(--line)"><b>«Разбери входящие»</b> — разложит старые файлы из Inbox</div>
        </div>
      </div>`;
      return;
    }
    box.innerHTML = '';
    chat.msgs.forEach((m, idx) => {
      const row = document.createElement('div');
      row.className = `msg ${m.role === 'user' ? 'user' : 'ai'}`;

      let qwenHtml = '';
      if (m.role === 'ai' && m.steps && m.steps.length) {
        const isRunning = m.running;
        const headerTitle = isRunning
          ? `<span class="qwen-spin"></span> <span>${esc(m.liveStatus || 'ИИ думает и работает с базой…')}</span>`
          : `<span>🧠 Ход мыслей и действий ИИ (${m.steps.length} шагов · ${m.elapsed || '1.2'}с)</span>`;

        const stepsHtml = m.steps.map(s => {
          if (s.type === 'cmd') return `<div class="q-step ok">⚡ <b>${esc(s.text)}</b></div>`;
          if (s.type === 'think') return `<div class="q-think">💭 ${esc(s.text)}</div>`;
          if (s.type === 'tool') return `<div class="q-step ${s.done ? 'ok' : 'run'}">${s.done ? '✅' : '⏳'} <span>${esc(s.label)}</span></div>`;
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
          ${qwenHtml}
          <div class="bubble">${m.role === 'user' ? esc(m.content) : formatRichText(m.content)}</div>
          ${m.meta ? `<div class="meta">${esc(m.meta)}</div>` : ''}
          ${m.role === 'ai' && !m.running ? `<div class="acts">
            <button data-act="approve">✅ Утвердить в базу</button>
            <button data-act="copy">📋 Копировать</button>
            <button data-act="sketch">📝 В Наброски</button>
            <button data-act="regen">🔄 Перегенерировать</button>
          </div>` : ''}
        </div>
      `;
      if (m.role === 'ai' && !m.running) {
        row.querySelector('[data-act="approve"]').onclick = () => {
          $('chatInput').value = 'Утверждаем! Запиши это в нужные файлы канона и Память Архива.';
          sendMessage();
        };
        row.querySelector('[data-act="copy"]').onclick = () => { navigator.clipboard.writeText(m.content); toast('Скопировано'); };
        row.querySelector('[data-act="sketch"]').onclick = async () => {
          const p = `${GH.activeUniv}/07_Мастерская_Набросков/02_Сырые_Сцены_и_Диалоги/Сцена_${Date.now()}.md`;
          await ghApi.writeFile(p, m.content, 'Сохранение сцены из студии');
          toast('Сохранено в Мастерскую Набросков!');
        };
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
    $('chatScroll').scrollTop = $('chatScroll').scrollHeight;
  }

  function formatRichText(txt) {
    return esc(txt)
      .replace(/```([\s\(\S\)]*?)```/g, '<pre>$1</pre>')
      .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
      .replace(/^###\s+(.*)$/gm, '<h3>$1</h3>')
      .replace(/^##\s+(.*)$/gm, '<h2>$1</h2>')
      .replace(/\n/g, '<br>');
  }

  async function sendMessage() {
    if (ST.busy) return;
    const inp = $('chatInput');
    const text = inp.value.trim();
    if (!text) return;
    inp.value = '';
    localStorage.removeItem('omni.draft_input');
    $('inputCounter').textContent = '0 сл.';

    // Авто-переключение режима при команде RP
    const detected = aiRouter.detectCommand(text);
    if (detected?.forceMode) setMode(detected.forceMode);

    if (!ST.activeChatId) newChat();
    const chat = ST.chats.find(c => c.id === ST.activeChatId);
    if (!chat.msgs.length) chat.title = text.slice(0, 42);
    chat.msgs.push({ role: 'user', content: text });

    // Создаём живое сообщение ассистента с индикатором как у Qwen
    const aiMsg = {
      role: 'ai',
      content: 'Анализирую контекст и подбираю модель…',
      running: true,
      liveStatus: 'Инициализация агента…',
      steps: []
    };
    chat.msgs.push(aiMsg);
    renderChatList();
    renderMessages();

    ST.busy = true;
    $('btnSend').disabled = true;
    const t0 = performance.now();

    try {
      const ctx = await studioTools.buildSmartContext({
        mode: ST.mode,
        worldPath: $('selWorld').value,
        charFolder: $('selChar').value,
        bookFolder: $('selBook').value,
        extraFiles: Array.from(ST.extraContext)
      });

      const history = [
        { role: 'system', content: ctx.sysText },
        ...chat.msgs.slice(0, -1).slice(-16).map(m => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.content }))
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
          aiMsg.steps.push({ type: 'tool', label: formatToolLabel(step.name, step.args), done: false });
        } else if (step.type === 'tool_done') {
          const lastTool = [...aiMsg.steps].reverse().find(s => s.type === 'tool' && !s.done);
          if (lastTool) lastTool.done = true;
        }
        renderMessages();
      });

      if (res.didWrite) {
        await ghApi.syncTree();
        refreshSelectors();
      }

      const sec = ((performance.now() - t0) / 1000).toFixed(1);
      aiMsg.running = false;
      aiMsg.elapsed = sec;
      aiMsg.content = res.text || 'Готово.';
      aiMsg.meta = `Модель: ${res.usedModel} · Время: ${sec}с · Контекст: ${ctx.attached.length} файлов`;
    } catch (e) {
      aiMsg.running = false;
      aiMsg.content = `⚠️ Ошибка: ${e.message}`;
    } finally {
      ST.busy = false;
      $('btnSend').disabled = false;
      renderMessages();
    }
  }

  async function renderSketches() {
    const grid = $('sketchGrid');
    const u = GH.activeUniv;
    const files = GH.tree.filter(f => f.path.startsWith(`${u}/07_Мастерская_Набросков/`) && f.path.endsWith('.md'));
    if (!files.length) {
      grid.innerHTML = '<div class="empty-msg">В Мастерской пока пусто. Создайте первый набросок сверху!</div>';
      return;
    }
    grid.innerHTML = files.map(f => {
      const parts = f.path.replace(`${u}/07_Мастерская_Набросков/`, '').split('/');
      return `<div class="card">
        <div style="font-size:11px;color:var(--accent2)">${esc(parts[0])}</div>
        <h4 style="margin:4px 0 10px">${esc(parts.slice(1).join('/'))}</h4>
        <div style="display:flex;gap:6px">
          <button class="btn" data-open="${esc(f.path)}">✎ Открыть</button>
          <button class="btn p" data-promote="${esc(f.path)}">🚀 В чистовик</button>
        </div>
      </div>`;
    }).join('');

    grid.querySelectorAll('[data-open]').forEach(b => b.onclick = () => { setView('files'); openFileInEditor(b.dataset.open); });
    grid.querySelectorAll('[data-promote]').forEach(b => b.onclick = async () => {
      const book = $('selBook').value;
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
        $('selChar').value = c.path;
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
    const q = $('fSearch').value.trim().toLowerCase();
    const files = GH.tree.filter(f => (!GH.shieldOn || !ghApi.isSpoilerPath(f.path)) && (!q || f.path.toLowerCase().includes(q)));
    treeBox.innerHTML = files.map(f => `<div class="f-item" data-p="${esc(f.path)}">📄 ${esc(f.path)}</div>`).join('');
    treeBox.querySelectorAll('.f-item').forEach(el => {
      el.onclick = () => {
        treeBox.querySelectorAll('.f-item').forEach(x => x.classList.remove('on'));
        el.classList.add('on');
        openFileInEditor(el.dataset.p);
      };
    });
  }

  async function openFileInEditor(path) {
    const main = $('fMain');
    main.innerHTML = '<div class="empty-msg">Загрузка файла с GitHub…</div>';
    try {
      const f = await ghApi.readFile(path, true);
      main.innerHTML = `
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:12px;flex-wrap:wrap">
          <b style="flex:1;font-size:14px">${esc(path)}</b>
          <span id="edWordCount" style="font:11.5px var(--mono);color:var(--txt3)">${countWords(f.text)} слов · ${f.text.length} симв.</span>
          <button class="btn" id="btnFileHist">🕰 История Git</button>
          <button class="btn p" id="btnFileSave">💾 Сохранить (Ctrl+S)</button>
        </div>
        <textarea id="edArea" class="field" style="min-height:480px;font-family:var(--mono);line-height:1.6">${esc(f.text)}</textarea>
        <div id="histBox" style="margin-top:14px"></div>
      `;
      const area = $('edArea');
      area.oninput = () => {
        $('edWordCount').textContent = `${countWords(area.value)} слов · ${area.value.length} симв.`;
      };
      const saveFn = async () => {
        try {
          await ghApi.writeFile(path, area.value, `Правка файла ${path}`);
          toast('✅ Сохранено и закоммичено в GitHub!');
        } catch (e) { toast(`❌ ${e.message}`); }
      };
      $('btnFileSave').onclick = saveFn;
      area.onkeydown = e => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
          e.preventDefault();
          saveFn();
        }
      };
      $('btnFileHist').onclick = async () => {
        const commits = await ghApi.getFileHistory(path);
        $('histBox').innerHTML = '<h4>Последние коммиты этого файла:</h4>' + commits.map(c =>
          `<div style="font-size:12px;padding:6px 0;border-bottom:1px solid var(--line)">
            <b>${new Date(c.commit.author.date).toLocaleString('ru-RU')}</b> — ${esc(c.commit.message)}
          </div>`
        ).join('');
      };
    } catch (e) { main.innerHTML = `<div class="empty-msg">Ошибка: ${esc(e.message)}</div>`; }
  }

  function populateBookFolders() {
    const u = GH.activeUniv;
    const books = GH.tree.filter(f => (f.path.startsWith(`${u}/05_Книги_и_Рукописи/`) || f.path.startsWith(`${u}/08_Книги_и_Рукописи/`)) && f.path.endsWith('_index.md'));
    $('bookFolder').innerHTML = books.map(b => `<option value="${esc(b.path.replace('/_index.md', ''))}">${esc(b.path.replace('/_index.md', ''))}</option>`).join('');
  }

  function setMode(m) {
    ST.mode = m;
    document.querySelectorAll('#modeBox .m-btn').forEach(b => b.classList.toggle('on', b.dataset.m === m));
  }

  function init() {
    applyTheme(ST.theme);
    ghApi.loadCfg();

    try {
      AI.pool = JSON.parse(localStorage.getItem('omni.keypool_list') || '[]');
    } catch (e) { AI.pool = []; }

    $('cfgRepo').value = GH.cfg.repo || 'fdstory/creative-vault';
    $('cfgGhToken').value = GH.cfg.token || '';
    $('cfgBranch').value = GH.cfg.branch || 'main';
    renderKeysUI();

    // Восстановление несохранённого текста в поле ввода
    const savedDraft = localStorage.getItem('omni.draft_input');
    if (savedDraft) {
      $('chatInput').value = savedDraft;
      $('inputCounter').textContent = `${countWords(savedDraft)} сл.`;
    }

    $('tabs').onclick = e => { const b = e.target.closest('.tab'); if (b) setView(b.dataset.v); };
    $('modeBox').onclick = e => { const b = e.target.closest('.m-btn'); if (b) setMode(b.dataset.m); };
    $('btnNewChat').onclick = newChat;
    $('btnSend').onclick = sendMessage;
    $('chatInput').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); } };
    $('chatInput').oninput = function () {
      localStorage.setItem('omni.draft_input', this.value);
      $('inputCounter').textContent = `${countWords(this.value)} сл.`;
    };

    // Глобальная горячая клавиша Ctrl+K для быстрого поиска файлов
    window.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setView('files');
        setTimeout(() => $('fSearch')?.focus(), 50);
      }
    });

    $('modelSelect').onchange = function () { AI.selected = this.value; };
    $('selUniverse').onchange = function () { GH.activeUniv = this.value; refreshSelectors(); toast(`Вселенная: ${this.value}`); };
    $('selWorld').onchange = renderContextPills;
    $('selChar').onchange = renderContextPills;
    $('selBook').onchange = renderContextPills;

    $('shieldToggle').onclick = () => {
      GH.shieldOn = !GH.shieldOn;
      $('shieldSw').classList.toggle('on', GH.shieldOn);
      $('shieldToggle').classList.toggle('off', !GH.shieldOn);
      $('shieldTxt').textContent = GH.shieldOn ? '🙈 Щит спойлеров: ВКЛ' : '👁 Режим Демиурга (Спойлеры)';
      renderInspector();
    };

    $('btnTheme').onclick = () => {
      const order = ['dark', 'light', 'sepia'];
      applyTheme(order[(order.indexOf(ST.theme) + 1) % order.length]);
    };
    $('btnInspector').onclick = () => $('app').classList.toggle('insp-open');
    $('btnCloseInsp').onclick = () => $('app').classList.remove('insp-open');
    $('btnMenu').onclick = () => $('side').classList.toggle('open');
    if ($('btnLock')) $('btnLock').onclick = () => window.vaultLock && window.vaultLock.lockNow();

    $('btnAddKeyModal').onclick = () => {
      $('newKeyLabel').value = '';
      $('newKeyVal').value = '';
      $('keyModal').style.display = 'flex';
      $('newKeyVal').focus();
    };
    $('btnCancelKey').onclick = () => { $('keyModal').style.display = 'none'; };
    $('btnConfirmKey').onclick = () => {
      const prov = $('newKeyProv').value;
      const label = $('newKeyLabel').value.trim();
      const key = $('newKeyVal').value.trim();
      if (!key) { toast('Вставьте сам ключ!'); return; }
      AI.pool.push({ id: 'k_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), prov, label, key });
      localStorage.setItem('omni.keypool_list', JSON.stringify(AI.pool));
      $('keyModal').style.display = 'none';
      renderKeysUI();
      toast('Ключ добавлен! Нажмите «💾 Сохранить и зашифровать всё».');
    };

    $('btnSaveCfg').onclick = async () => {
      const repoClean = $('cfgRepo').value.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\/$/, '');
      const tokenClean = $('cfgGhToken').value.trim();
      const branchClean = $('cfgBranch').value.trim() || 'main';
      ghApi.saveCfg({ repo: repoClean, token: tokenClean, branch: branchClean });
      localStorage.setItem('omni.keypool_list', JSON.stringify(AI.pool));
      if (window.vaultLock) await window.vaultLock.saveEncryptedVault();
      await connectVault();
    };

    $('btnExportKeys').onclick = () => {
      const bundle = {
        gh: {
          repo: $('cfgRepo').value.trim(),
          token: $('cfgGhToken').value.trim(),
          branch: $('cfgBranch').value.trim() || 'main'
        },
        keypool_list: AI.pool
      };
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' }));
      a.download = 'omni-keys.json';
      a.click();
      toast('Файл omni-keys.json скачан!');
    };

    $('btnImportKeys').onclick = () => $('fileKeysPick').click();
    $('fileKeysPick').onchange = async e => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        const data = JSON.parse(await f.text());
        if (data.gh) {
          ghApi.saveCfg(data.gh);
          $('cfgRepo').value = data.gh.repo || '';
          $('cfgGhToken').value = data.gh.token || '';
          $('cfgBranch').value = data.gh.branch || 'main';
        }
        if (Array.isArray(data.keypool_list)) {
          AI.pool = data.keypool_list;
          localStorage.setItem('omni.keypool_list', JSON.stringify(AI.pool));
        }
        renderKeysUI();
        if (window.vaultLock) await window.vaultLock.saveEncryptedVault();
        await connectVault();
        toast('Все ключи загружены и зашифрованы!');
      } catch (err) { toast('Ошибка чтения файла ключей'); }
    };

    $('btnSync').onclick = connectVault;
    $('btnScaffold').onclick = async () => {
      toast('Создаю базовые системные файлы…');
      const n = await ghApi.scaffoldBaseFiles();
      await connectVault();
      toast(`Создано файлов: ${n}`);
    };

    $('btnNewSketch').onclick = async () => {
      const title = $('skTitle').value.trim() || `Набросок_${Date.now()}`;
      const folder = $('skType').value;
      const path = `${GH.activeUniv}/07_Мастерская_Набросков/${folder}/${title.replace(/\s+/g, '_')}.md`;
      await ghApi.writeFile(path, `---\ntitle: ${title}\ntype: набросок\nstatus: идея\n---\n\n# ${title}\n\n`, 'Новый набросок');
      $('skTitle').value = '';
      renderSketches();
      toast('Набросок создан!');
    };

    $('btnCreateChar').onclick = async () => {
      const name = prompt('Введите имя нового персонажа:');
      if (!name) return;
      const slug = name.trim().replace(/\s+/g, '_');
      const base = `${GH.activeUniv}/03_Персонажи_и_Варианты/${slug}`;
      await ghApi.writeFile(`${base}/_index.md`, `---\ntitle: ${name}\ntype: персона\nhome_world: Мир_База_Отделов\ncurrent_world: Мир_База_Отделов\nvisited_worlds: [Мир_База_Отделов]\nstatus: канон\n---\n\n# ${name}\n\n## Паспорт и Внешность\n`, `Новый персонаж: ${name}`);
      await ghApi.writeFile(`${base}/Речевой_Портрет_RP.md`, `# Речевой портрет: ${name}\n\n- Манера речи:\n`, 'Речь персонажа');
      await ghApi.writeFile(`${base}/_secret_Тайны_и_Спойлеры.md`, `# Скрытые мотивы и тайны: ${name}\n\n`, 'Секретный файл персонажа');
      await ghApi.syncTree();
      refreshSelectors();
      renderCards();
      toast(`Папка персонажа «${name}» создана!`);
    };

    $('btnAddFile').onclick = async () => {
      const p = prompt(`Путь нового файла внутри ${GH.activeUniv}/:`, '00_Ядро_и_Память/Новая_Заметка.md');
      if (!p) return;
      const full = `${GH.activeUniv}/${p}`;
      await ghApi.writeFile(full, `# Новый документ\n\n`, 'Создание файла');
      await ghApi.syncTree();
      renderFileTree();
      openFileInEditor(full);
    };

    $('fSearch').oninput = renderFileTree;
    $('btnRunDiag').onclick = async () => {
      $('diagOut').style.display = 'block';
      $('diagOut').textContent = 'Проверяю базу…';
      $('diagOut').textContent = await studioTools.runDiagnostics();
    };

    $('btnBuildFb2').onclick = () => downloadCompiledBook('fb2');
    $('btnBuildMd').onclick = () => downloadCompiledBook('md');

    $('btnSaveRawImport').onclick = async () => {
      const txt = $('importText').value.trim();
      if (!txt) return;
      const p = `00_Издательство_и_Межмирье/00_Inbox_Входящие/Чат_${Date.now()}.md`;
      await ghApi.writeFile(p, txt, 'Сохранение сырого чата в Inbox');
      toast('Чат сохранён в 00_Inbox_Входящие!');
    };

    $('btnProcessImport').onclick = async () => {
      const txt = $('importText').value.trim();
      if (!txt) return;
      const log = $('importLog');
      log.style.display = 'block';
      log.textContent = '⏳ ИИ анализирует переписку, проверяет цензор и раскладывает факты…';
      try {
        const res = await aiRouter.generateAgentic([
          { role: 'system', content: 'Ты сортировщик архива. Извлеки из диалога: 1) ключевые решения для Памяти Архива, 2) художественные сцены для Набросков. Вызови remember_fact для решений и write_file для сцен в 07_Мастерская_Набросков/02_Сырые_Сцены_и_Диалоги/.' },
          { role: 'user', content: txt.slice(0, 35000) }
        ], 'canon', studioTools.TOOLS_SPEC, 0.3);
        log.textContent = res.text;
      } catch (e) { log.textContent = `⚠️ ${e.message}`; }
    };

    newChat();
    renderContextPills();
    if (GH.cfg.repo && GH.cfg.token) connectVault();
    else setView('settings');
  }

  async function downloadCompiledBook(fmt) {
    try {
      const folder = $('bookFolder').value;
      const title = $('bookTitle').value.trim() || 'Книга_Аларти';
      const res = await studioTools.compileBook(folder, title, fmt);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([res.content], { type: res.mime }));
      a.download = res.filename;
      a.click();
      toast(`Скачивается ${res.filename}`);
    } catch (e) { toast(`❌ ${e.message}`); }
  }

  async function connectVault() {
    try {
      $('ghStat').textContent = 'Подключение…';
      await ghApi.syncTree();
      $('ghDot').className = 'dot ok';
      $('ghStat').textContent = `${GH.cfg.repo} (${GH.tree.length} файлов)`;
      refreshSelectors();
      toast('База успешно подключена!');
    } catch (e) {
      $('ghDot').className = 'dot err';
      $('ghStat').textContent = 'Ошибка подключения';
      toast(`❌ ${e.message}`);
    }
  }

  window.addEventListener('omni-unlocked', init);
})();
