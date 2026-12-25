/** APP.JS · Главный контроллер Omniverse Studio Pro **/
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
    t._tm = setTimeout(() => t.classList.remove('on'), 3200);
  }

  function applyTheme(th) {
    ST.theme = th;
    localStorage.setItem('omni.theme', th);
    if (th === 'dark') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', th);
  }

  function pickKeyFromPool(rawPoolStr) {
    const list = String(rawPoolStr || '').split(/[\n,;]+/).map(s => s.trim()).filter(Boolean);
    if (!list.length) return '';
    return list[Math.floor(Math.random() * list.length)];
  }

  function syncKeyPools() {
    const raw = JSON.parse(localStorage.getItem('omni.keypools') || '{}');
    AI.keys.or = pickKeyFromPool(raw.or);
    AI.keys.groq = pickKeyFromPool(raw.groq);
    AI.keys.mistral = pickKeyFromPool(raw.mistral);
    AI.keys.samba = pickKeyFromPool(raw.samba);
    AI.keys.gem = pickKeyFromPool(raw.gem);
  }

  function setView(v) {
    document.querySelectorAll('.view').forEach(el => el.classList.toggle('on', el.id === `v-${v}`));
    document.querySelectorAll('#tabs .tab').forEach(b => b.classList.toggle('on', b.dataset.v === v));
    if (v === 'graph') studioTools.renderUniverseGraph('graph-canvas');
    if (v === 'cards') renderCards();
    if (v === 'files') renderFileTree();
    if (v === 'sketch') renderSketches();
    if (v === 'kanban') renderKanbanAndGuns();
    if (v === 'books') populateBookFolders();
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

    const books = GH.tree.filter(f => f.path.startsWith(`${u}/08_Книги_и_Рукописи/`) && f.path.endsWith('_index.md'));
    $('selBook').innerHTML = '<option value="">— Без привязки к книге —</option>' +
      books.map(b => {
        const name = b.path.replace(`${u}/08_Книги_и_Рукописи/`, '').replace('/_index.md', '');
        return `<option value="${esc(b.path)}">📖 ${esc(name)}</option>`;
      }).join('');

    renderInspector();
  }

  function renderInspector() {
    const box = $('inspList');
    const u = GH.activeUniv;
    const mdFiles = GH.tree.filter(f => f.path.startsWith(u + '/') && f.path.endsWith('.md'));
    box.innerHTML = `<div style="font-size:11.5px;color:var(--txt2)">Отметьте файлы, которые ИИ должен принудительно держать в памяти:</div>`;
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

  function renderMessages() {
    const box = $('chatInner');
    const chat = ST.chats.find(c => c.id === ST.activeChatId);
    if (!chat || !chat.msgs.length) {
      box.innerHTML = `<div class="hero-card" style="margin-top:30px">
        <h2>✨ Студия готова к работе</h2>
        <p>Выберите режим слева (<b>Архивариус</b>, <b>Ролевая RP</b>, <b>Писатель</b> или <b>Наброски</b>), укажите Мир/Героя и напишите задачу. Авто-роутер сам подберёт лучшую модель из ваших 8 ключей.</p>
      </div>`;
      return;
    }
    box.innerHTML = '';
    chat.msgs.forEach(m => {
      const row = document.createElement('div');
      row.className = `msg ${m.role === 'user' ? 'user' : 'ai'}`;
      row.innerHTML = `
        <div class="av">${m.role === 'user' ? 'Я' : 'Ω'}</div>
        <div class="msg-body">
          <div class="bubble">${m.role === 'user' ? esc(m.content) : formatRichText(m.content)}</div>
          ${m.meta ? `<div class="meta">${esc(m.meta)}</div>` : ''}
          ${m.role === 'ai' ? `<div class="acts">
            <button data-act="copy">📋 Копировать</button>
            <button data-act="sketch">📝 В Наброски</button>
            <button data-act="mem">🧠 В Память Архива</button>
          </div>` : ''}
        </div>
      `;
      if (m.role === 'ai') {
        row.querySelector('[data-act="copy"]').onclick = () => { navigator.clipboard.writeText(m.content); toast('Скопировано'); };
        row.querySelector('[data-act="sketch"]').onclick = async () => {
          const p = `${GH.activeUniv}/07_Мастерская_Набросков/02_Сырые_Сцены_и_Диалоги/Сцена_${Date.now()}.md`;
          await ghApi.writeFile(p, m.content, 'Сохранение сцены из студии');
          toast('Сохранено в Мастерскую Набросков!');
        };
        row.querySelector('[data-act="mem"]').onclick = async () => {
          const res = await studioTools.executeTool('remember_fact', { summary: m.content.slice(0, 1200) });
          toast(res);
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
    $('hintBar').classList.remove('on');

    if (!ST.activeChatId) newChat();
    const chat = ST.chats.find(c => c.id === ST.activeChatId);
    if (!chat.msgs.length) chat.title = text.slice(0, 42);
    chat.msgs.push({ role: 'user', content: text });
    renderChatList();
    renderMessages();

    ST.busy = true;
    $('btnSend').disabled = true;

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
        ...chat.msgs.slice(-16).map(m => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.content }))
      ];

      const tools = (ST.mode === 'canon' || ST.mode === 'draft') ? studioTools.TOOLS_SPEC : [];
      let res = await aiRouter.generateSmart(history, ST.mode, tools, ST.mode === 'rp' ? 0.8 : 0.55);

      if (res.toolCalls && res.toolCalls.length) {
        const toolLogs = [];
        for (const tc of res.toolCalls) {
          const fnName = tc.function.name;
          const fnArgs = JSON.parse(tc.function.arguments || '{}');
          const out = await studioTools.executeTool(fnName, fnArgs);
          toolLogs.push(`🛠 ${fnName}: ${out}`);
        }
        res.text = (res.text ? res.text + '\n\n' : '') + toolLogs.join('\n');
        await ghApi.syncTree();
        refreshSelectors();
      }

      chat.msgs.push({
        role: 'ai',
        content: res.text || 'Готово.',
        meta: `Модель: ${res.usedModel} · Причина: ${res.reason} · Контекст: ${ctx.attached.length} файлов`
      });
    } catch (e) {
      chat.msgs.push({ role: 'ai', content: `⚠️ Ошибка: ${e.message}` });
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
      grid.innerHTML = '<div class="empty-msg">В Мастерской пока пусто. Создайте первый поэпизодник или сцену сверху!</div>';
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
      const target = `${book.replace('/_index.md', '')}/Том_1/${name}`;
      await ghApi.writeFile(target, src.text, `Перенос наброска в чистовик: ${name}`);
      toast(`Перенесено в ${target}!`);
    });
  }

  async function renderCards() {
    const grid = $('cardsGrid');
    const u = GH.activeUniv;
    const chars = GH.tree.filter(f => f.path.startsWith(`${u}/03_Персонажи_и_Варианты/`) && (f.path.endsWith('_index.md') || f.path.split('/').length === 3));
    if (!chars.length) {
      grid.innerHTML = '<div class="empty-msg">Персонажей пока нет. Нажмите «+ Новая папка персонажа» сверху.</div>';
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
          <button class="btn" id="btnFileHist">🕰 История версий Git</button>
          <button class="btn p" id="btnFileSave">💾 Сохранить в GitHub</button>
        </div>
        <textarea id="edArea" class="field" style="min-height:460px;font-family:var(--mono);line-height:1.6">${esc(f.text)}</textarea>
        <div id="histBox" style="margin-top:14px"></div>
      `;
      $('btnFileSave').onclick = async () => {
        try {
          await ghApi.writeFile(path, $('edArea').value, `Правка файла ${path}`);
          toast('✅ Сохранено и закоммичено в GitHub!');
        } catch (e) { toast(`❌ ${e.message}`); }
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

  async function renderKanbanAndGuns() {
    const u = GH.activeUniv;
    const book = $('selBook').value;
    const prefix = book ? book.replace('/_index.md', '') : `${u}/08_Книги_и_Рукописи`;
    const chapters = GH.tree.filter(f => f.path.startsWith(prefix) && f.path.endsWith('.md') && !f.path.endsWith('_index.md') && !f.path.includes('Ружья_Чехова'));

    const cols = { 'идея': [], 'план': [], 'черновик': [], 'редактура': [], 'чистовик': [] };
    for (const ch of chapters) {
      const f = await ghApi.readFile(ch.path).catch(() => ({ meta: {} }));
      const st = (f.meta.status || 'черновик').toLowerCase();
      (cols[st] || cols['черновик']).push({ path: ch.path, title: f.meta.title || ch.path.split('/').pop() });
    }

    $('kanbanGrid').innerHTML = Object.keys(cols).map(k => `
      <div class="k-col">
        <h4>${k} (${cols[k].length})</h4>
        ${cols[k].map(item => `<div class="card" style="padding:8px;margin-bottom:6px;font-size:12px;cursor:pointer" onclick="window.openEd('${esc(item.path)}')">${esc(item.title)}</div>`).join('')}
      </div>
    `).join('');

    const guns = GH.tree.filter(f => f.path.startsWith(`${prefix}/Ружья_Чехова/`) && f.path.endsWith('.md') && (!GH.shieldOn || !ghApi.isSpoilerPath(f.path)));
    $('gunsGrid').innerHTML = guns.length
      ? guns.map(g => `<div class="card" style="cursor:pointer" onclick="window.openEd('${esc(g.path)}')"><b>🔫 ${esc(g.path.split('/').pop().replace('.md', ''))}</b><div style="font-size:11px;color:var(--txt3)">${esc(g.path)}</div></div>`).join('')
      : '<div class="empty-msg">В выбранной книге пока нет файлов в папке Ружья_Чехова.</div>';
  }
  window.openEd = p => { setView('files'); openFileInEditor(p); };

  function populateBookFolders() {
    const u = GH.activeUniv;
    const books = GH.tree.filter(f => f.path.startsWith(`${u}/08_Книги_и_Рукописи/`) && f.path.endsWith('_index.md'));
    $('bookFolder').innerHTML = books.map(b => `<option value="${esc(b.path.replace('/_index.md', ''))}">${esc(b.path.replace(`${u}/08_Книги_и_Рукописи/`, '').replace('/_index.md', ''))}</option>`).join('');
  }

  function setMode(m) {
    ST.mode = m;
    document.querySelectorAll('#modeBox .m-btn').forEach(b => b.classList.toggle('on', b.dataset.m === m));
  }

  function init() {
    applyTheme(ST.theme);
    ghApi.loadCfg();
    const pools = JSON.parse(localStorage.getItem('omni.keypools') || '{}');

    $('cfgRepo').value = GH.cfg.repo || 'fdstory/creative-vault';
    $('cfgGhToken').value = GH.cfg.token || '';
    $('cfgBranch').value = GH.cfg.branch || 'main';
    if ($('cfgOrKey')) $('cfgOrKey').value = pools.or || '';
    if ($('cfgGroqKey')) $('cfgGroqKey').value = pools.groq || '';
    if ($('cfgMistralKey')) $('cfgMistralKey').value = pools.mistral || '';
    if ($('cfgSambaKey')) $('cfgSambaKey').value = pools.samba || '';
    if ($('cfgGemKey')) $('cfgGemKey').value = pools.gem || '';
    syncKeyPools();

    $('tabs').onclick = e => { const b = e.target.closest('.tab'); if (b) setView(b.dataset.v); };
    $('modeBox').onclick = e => { const b = e.target.closest('.m-btn'); if (b) setMode(b.dataset.m); };
    $('btnNewChat').onclick = newChat;
    $('btnSend').onclick = sendMessage;
    $('chatInput').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); } };
    $('chatInput').oninput = function () {
      const hint = aiRouter.getModelHint(ST.mode, this.value);
      const hb = $('hintBar');
      if (hint) {
        hb.innerHTML = `<span class="hint-pill">${esc(hint.text)} <button id="applyHint">Переключить</button></span>`;
        hb.classList.add('on');
        $('applyHint').onclick = () => { $('modelSelect').value = hint.targetId; AI.selected = hint.targetId; hb.classList.remove('on'); };
      } else hb.classList.remove('on');
    };

    $('modelSelect').onchange = function () { AI.selected = this.value; };
    $('selUniverse').onchange = function () { GH.activeUniv = this.value; refreshSelectors(); toast(`Вселенная: ${this.value}`); };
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

    $('btnSaveCfg').onclick = async () => {
      ghApi.saveCfg({ repo: $('cfgRepo').value.trim(), token: $('cfgGhToken').value.trim(), branch: $('cfgBranch').value.trim() || 'main' });
      localStorage.setItem('omni.keypools', JSON.stringify({
        or: $('cfgOrKey')?.value || '',
        groq: $('cfgGroqKey')?.value || '',
        mistral: $('cfgMistralKey')?.value || '',
        samba: $('cfgSambaKey')?.value || '',
        gem: $('cfgGemKey')?.value || ''
      }));
      syncKeyPools();
      if (window.vaultLock) await window.vaultLock.saveEncryptedVault();
      await connectVault();
    };

    if ($('btnExportKeys')) {
      $('btnExportKeys').onclick = () => {
        const bundle = {
          gh: {
            repo: $('cfgRepo').value.trim(),
            token: $('cfgGhToken').value.trim(),
            branch: $('cfgBranch').value.trim() || 'main'
          },
          pools: {
            or: $('cfgOrKey')?.value || '',
            groq: $('cfgGroqKey')?.value || '',
            mistral: $('cfgMistralKey')?.value || '',
            samba: $('cfgSambaKey')?.value || '',
            gem: $('cfgGemKey')?.value || ''
          }
        };
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' }));
        a.download = 'omni-keys.json';
        a.click();
        toast('Файл omni-keys.json скачан!');
      };
    }

    if ($('btnImportKeys')) {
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
          if (data.pools) {
            localStorage.setItem('omni.keypools', JSON.stringify(data.pools));
            if ($('cfgOrKey')) $('cfgOrKey').value = data.pools.or || '';
            if ($('cfgGroqKey')) $('cfgGroqKey').value = data.pools.groq || '';
            if ($('cfgMistralKey')) $('cfgMistralKey').value = data.pools.mistral || '';
            if ($('cfgSambaKey')) $('cfgSambaKey').value = data.pools.samba || '';
            if ($('cfgGemKey')) $('cfgGemKey').value = data.pools.gem || '';
          }
          syncKeyPools();
          if (window.vaultLock) await window.vaultLock.saveEncryptedVault();
          await connectVault();
          toast('Все 8 ключей загружены и зашифрованы!');
        } catch (err) { toast('Ошибка чтения файла ключей'); }
      };
    }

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
    $('gBuild').onclick = () => studioTools.renderUniverseGraph('graph-canvas');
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
      syncKeyPools();
      try {
        const res = await aiRouter.generateSmart([
          { role: 'system', content: 'Ты сортировщик архива. Извлеки из диалога: 1) ключевые решения для Памяти Архива, 2) художественные сцены для Набросков. Вызови remember_fact для решений и write_file для сцен в 07_Мастерская_Набросков/02_Сырые_Сцены_и_Диалоги/.' },
          { role: 'user', content: txt.slice(0, 35000) }
        ], 'canon', studioTools.TOOLS_SPEC, 0.3);
        let out = res.text;
        if (res.toolCalls) {
          for (const tc of res.toolCalls) {
            const r = await studioTools.executeTool(tc.function.name, JSON.parse(tc.function.arguments || '{}'));
            out += `\n✅ ${r}`;
          }
        }
        log.textContent = out;
      } catch (e) { log.textContent = `⚠️ ${e.message}`; }
    };

    newChat();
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
