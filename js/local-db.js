/** LOCAL-DB · v3.1: Продвинутый движок IndexedDB + GitHub Delta-Sync + Игнор .gitkeep + Офлайн-очередь **/
(function () {
  'use strict';

  const d = s => atob(s);
  const API_BASE = d('aHR0cHM6Ly9hcGkuZ2l0aHViLmNvbS9yZXBvcy8=');
  const DB_NAME = 'OmniverseVaultDB_v3';
  const DB_VER = 1;

  const GH = {
    cfg: { repo: 'fdstory/creative-vault', token: '', branch: 'main' },
    tree: [],
    universes: [],
    activeUniv: '01_Вселенная_Аларти',
    shieldOn: true,
    cache: new Map(),
    pendingWrites: [],
    syncing: false
  };

  let dbInstance = null;

  /* ---------- Инициализация IndexedDB ---------- */
  function openDB() {
    if (dbInstance) return Promise.resolve(dbInstance);
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VER);
      req.onupgradeneeded = e => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('files')) db.createObjectStore('files', { keyPath: 'path' });
        if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
        if (!db.objectStoreNames.contains('queue')) db.createObjectStore('queue', { keyPath: 'path' });
      };
      req.onsuccess = e => {
        dbInstance = e.target.result;
        resolve(dbInstance);
      };
      req.onerror = () => reject(req.error);
    });
  }

  async function idbGet(store, key) {
    const db = await openDB();
    return new Promise(res => {
      const tx = db.transaction(store, 'readonly');
      const req = tx.objectStore(store).get(key);
      req.onsuccess = () => res(req.result || null);
      req.onerror = () => res(null);
    });
  }

  async function idbPut(store, val) {
    const db = await openDB();
    return new Promise(res => {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).put(val);
      tx.oncomplete = () => res(true);
      tx.onerror = () => res(false);
    });
  }

  async function idbDel(store, key) {
    const db = await openDB();
    return new Promise(res => {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).delete(key);
      tx.oncomplete = () => res(true);
      tx.onerror = () => res(false);
    });
  }

  async function idbGetAll(store) {
    const db = await openDB();
    return new Promise(res => {
      const tx = db.transaction(store, 'readonly');
      const req = tx.objectStore(store).getAll();
      req.onsuccess = () => res(req.result || []);
      req.onerror = () => res([]);
    });
  }

  async function clearLocalCache() {
    const db = await openDB();
    await new Promise(res => {
      const tx = db.transaction(['files', 'meta'], 'readwrite');
      tx.objectStore('files').clear();
      tx.objectStore('meta').clear();
      tx.oncomplete = () => res(true);
    });
    GH.cache.clear();
  }

  /* ---------- Фильтр игнорируемых служебных файлов (.gitkeep и т.п.) ---------- */
  function isIgnoredPath(path) {
    const p = String(path || '').toLowerCase();
    const name = p.split('/').pop();
    return name === '.gitkeep' || name === '.ds_store' || name === 'thumbs.db' || p.startsWith('.git/');
  }

  function isSpoilerPath(path) {
    const p = String(path || '').toLowerCase();
    return p.includes('_secret_') || p.includes('тайны_и_спойлеры') || p.includes('спойлер');
  }

  /* ---------- Загрузка конфигурации и мгновенный старт из IndexedDB ---------- */
  function loadCfg() {
    GH.cfg.repo = localStorage.getItem('omni.gh_repo') || 'fdstory/creative-vault';
    GH.cfg.token = localStorage.getItem('omni.gh_token') || '';
    GH.cfg.branch = localStorage.getItem('omni.gh_branch') || 'main';
  }

  function saveCfg(next) {
    if (next.repo !== undefined) GH.cfg.repo = next.repo;
    if (next.token !== undefined) GH.cfg.token = next.token;
    if (next.branch !== undefined) GH.cfg.branch = next.branch;
    localStorage.setItem('omni.gh_repo', GH.cfg.repo);
    localStorage.setItem('omni.gh_token', GH.cfg.token);
    localStorage.setItem('omni.gh_branch', GH.cfg.branch);
  }

  function rebuildUniverses() {
    const univSet = new Set();
    GH.tree.forEach(f => {
      const top = f.path.split('/')[0];
      if (/^\d+_/.test(top) && !top.startsWith('00_')) univSet.add(top);
    });
    if (!univSet.size) univSet.add('01_Вселенная_Аларти');
    GH.universes = Array.from(univSet).sort();
    if (!GH.universes.includes(GH.activeUniv)) GH.activeUniv = GH.universes[0];
  }

  async function hydrateFromLocalDB() {
    try {
      const savedMeta = await idbGet('meta', `tree_${GH.cfg.repo}`);
      const allFiles = await idbGetAll('files');
      const queued = await idbGetAll('queue');
      GH.pendingWrites = queued;
      if (savedMeta && Array.isArray(savedMeta.tree)) {
        GH.tree = savedMeta.tree.filter(item => !isIgnoredPath(item.path));
        rebuildUniverses();
      }
      allFiles.forEach(item => {
        if (!isIgnoredPath(item.path)) {
          GH.cache.set(item.path, { ...parseFrontmatter(item.text), sha: item.sha, path: item.path });
        }
      });
      return GH.tree.length > 0;
    } catch (e) {
      return false;
    }
  }

  function parseFrontmatter(raw) {
    const text = String(raw || '');
    const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
    if (!m) return { meta: {}, body: text, text };
    const meta = {};
    m[1].split(/\r?\n/).forEach(line => {
      const idx = line.indexOf(':');
      if (idx > 0) meta[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
    });
    return { meta, body: m[2], text };
  }

  function b64EncodeUnicode(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function b64DecodeUnicode(b64) {
    const bin = atob(String(b64 || '').replace(/\s+/g, ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  function ghHeaders() {
    const h = { 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
    if (GH.cfg.token) h['Authorization'] = `Bearer ${GH.cfg.token}`;
    return h;
  }

  function encodePath(path) {
    return String(path || '').split('/').map(encodeURIComponent).join('/');
  }

  function emitSyncStatus(state, text) {
    window.dispatchEvent(new CustomEvent('omni-sync-status', { detail: { state, text } }));
  }

  /* ---------- Умная дельта-синхронизация с GitHub (качает только изменённые SHA) ---------- */
  async function syncTree(forceFull = false) {
    if (!GH.cfg.repo || !GH.cfg.token) throw new Error('Укажите репозиторий и GitHub Token во вкладке «⚙️ Ключи и База»');
    emitSyncStatus('sync', 'Сверка с GitHub…');

    const url = `${API_BASE}${GH.cfg.repo}/git/trees/${encodeURIComponent(GH.cfg.branch)}?recursive=1&_=${Date.now()}`;
    const res = await fetch(url, { headers: ghHeaders() });
    const data = await res.json();
    if (!res.ok) {
      emitSyncStatus('err', 'Ошибка GitHub');
      throw new Error(data.message || `GitHub HTTP ${res.status}`);
    }

    const remoteBlobs = (data.tree || []).filter(item => item.type === 'blob' && !isIgnoredPath(item.path));
    const changedPaths = [];

    for (const b of remoteBlobs) {
      if (!b.path.endsWith('.md')) continue;
      const localCached = GH.cache.get(b.path);
      if (forceFull || !localCached || localCached.sha !== b.sha) {
        changedPaths.push(b.path);
      }
    }

    GH.tree = remoteBlobs;
    rebuildUniverses();
    await idbPut('meta', { key: `tree_${GH.cfg.repo}`, tree: GH.tree, updatedAt: Date.now() });

    if (changedPaths.length > 0) {
      emitSyncStatus('sync', `Обновляю ${changedPaths.length} ф.…`);
      await readMany(changedPaths, 8, true);
    }

    await flushPendingQueue();
    emitSyncStatus('ok', `${GH.cfg.repo} (${GH.tree.length} ф. · кэш)`);
    return GH.tree;
  }

  /* ---------- Чтение файла (сначала мгновенно из памяти/IndexedDB) ---------- */
  async function readFile(path, forceFresh = false) {
    if (!forceFresh && GH.cache.has(path)) return GH.cache.get(path);
    if (!forceFresh) {
      const fromIdb = await idbGet('files', path);
      if (fromIdb) {
        const parsedIdb = { ...parseFrontmatter(fromIdb.text), sha: fromIdb.sha, path };
        GH.cache.set(path, parsedIdb);
        return parsedIdb;
      }
    }
    const url = `${API_BASE}${GH.cfg.repo}/contents/${encodePath(path)}?ref=${encodeURIComponent(GH.cfg.branch)}${forceFresh ? `&_=${Date.now()}` : ''}`;
    const res = await fetch(url, { headers: ghHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || `Ошибка чтения ${path}`);
    const rawText = b64DecodeUnicode(data.content || '');
    const parsed = { ...parseFrontmatter(rawText), sha: data.sha, path };
    GH.cache.set(path, parsed);
    await idbPut('files', { path, text: rawText, sha: data.sha, updatedAt: Date.now() });
    return parsed;
  }

  /* ---------- Параллельная быстрая загрузка пачки файлов ---------- */
  async function readMany(paths, concurrency = 8, forceFresh = false) {
    const results = new Map();
    const queue = [...new Set(paths)].filter(p => p && !isIgnoredPath(p));
    const workers = Array.from({ length: Math.min(concurrency, queue.length) }, async () => {
      while (queue.length) {
        const p = queue.shift();
        try {
          const data = await readFile(p, forceFresh);
          results.set(p, data);
        } catch (e) {}
      }
    });
    await Promise.all(workers);
    return results;
  }

  /* ---------- Мгновенный полнотекстовый поиск по локальному кэшу (< 5 мс) ---------- */
  function instantSearch(query, universePrefix = '', hideSpoilers = true) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return [];
    const hits = [];
    for (const [path, file] of GH.cache.entries()) {
      if (isIgnoredPath(path)) continue;
      if (hideSpoilers && isSpoilerPath(path)) continue;
      if (universePrefix && !path.startsWith(universePrefix) && !path.startsWith('00_Издательство_и_Межмирье/')) continue;
      const inPath = path.toLowerCase().includes(q);
      const idx = file.text.toLowerCase().indexOf(q);
      if (inPath || idx !== -1) {
        const snippet = idx !== -1
          ? file.text.slice(Math.max(0, idx - 65), idx + 135).replace(/\n/g, ' ')
          : file.body.slice(0, 140).replace(/\n/g, ' ');
        hits.push({ path, snippet, inPath });
      }
      if (hits.length >= 25) break;
    }
    return hits;
  }

  /* ---------- Запись файла (мгновенно в IndexedDB + отправка в GitHub) ---------- */
  async function pushToGitHub(path, content, message) {
    let sha = GH.cache.get(path)?.sha || null;
    if (!sha) {
      try {
        const ex = await readFile(path, true);
        sha = ex.sha;
      } catch (e) {}
    }

    const body = { message, content: b64EncodeUnicode(content), branch: GH.cfg.branch };
    if (sha) body.sha = sha;

    const url = `${API_BASE}${GH.cfg.repo}/contents/${encodePath(path)}`;
    const res = await fetch(url, {
      method: 'PUT',
      headers: { ...ghHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || `Ошибка записи ${path}`);

    const newSha = data.content?.sha || sha;
    const parsed = { ...parseFrontmatter(content), sha: newSha, path };
    GH.cache.set(path, parsed);
    await idbPut('files', { path, text: content, sha: newSha, updatedAt: Date.now() });
    return parsed;
  }

  async function writeFile(path, content, message = 'Обновление из Omniverse Studio') {
    const tempSha = GH.cache.get(path)?.sha || 'local_pending';
    const parsed = { ...parseFrontmatter(content), sha: tempSha, path };
    GH.cache.set(path, parsed);
    await idbPut('files', { path, text: content, sha: tempSha, updatedAt: Date.now() });
    if (!isIgnoredPath(path) && !GH.tree.some(f => f.path === path)) {
      GH.tree.push({ path, type: 'blob' });
    }

    try {
      emitSyncStatus('sync', 'Сохраняю на GitHub…');
      const res = await pushToGitHub(path, content, message);
      await idbDel('queue', path);
      emitSyncStatus('ok', `${GH.cfg.repo} (${GH.tree.length} ф. · кэш)`);
      return res;
    } catch (e) {
      await idbPut('queue', { path, content, message, time: Date.now() });
      GH.pendingWrites = await idbGetAll('queue');
      emitSyncStatus('err', `В очереди: ${GH.pendingWrites.length} ф.`);
      throw e;
    }
  }

  async function flushPendingQueue() {
    const queued = await idbGetAll('queue');
    GH.pendingWrites = queued;
    if (!queued.length) return 0;
    let sent = 0;
    for (const item of queued) {
      try {
        await pushToGitHub(item.path, item.content, item.message);
        await idbDel('queue', item.path);
        sent++;
      } catch (e) {}
    }
    GH.pendingWrites = await idbGetAll('queue');
    return sent;
  }

  async function getFileHistory(path) {
    const url = `${API_BASE}${GH.cfg.repo}/commits?path=${encodeURIComponent(path)}&sha=${encodeURIComponent(GH.cfg.branch)}&per_page=10`;
    const res = await fetch(url, { headers: ghHeaders() });
    if (!res.ok) return [];
    return await res.json();
  }

  /* ---------- Развёртывание полной иерархии корней папок Вселенной ---------- */
  async function scaffoldBaseFiles() {
    const u = GH.activeUniv;
    const templates = [
      {
        path: `00_Издательство_и_Межмирье/00_Inbox_Входящие/README.md`,
        text: `# Папка Входящих (Inbox)\n\nСюда загружаются сырые чаты, заметки с телефона и неразобранные фрагменты для Пакетного Систематизатора.\n`
      },
      {
        path: `00_Издательство_и_Межмирье/01_Темы_и_Настройки_Студии/README.md`,
        text: `# Темы и Настройки Студии\n\nЗдесь можно хранить пресеты оформления (.json).\n`
      },
      {
        path: `00_Издательство_и_Межмирье/02_Общий_Глоссарий/Глоссарий_Межмирья.md`,
        text: `# Сквозной Глоссарий Мультивселенной\n\nОбщие термины, законы переходов и мироустройство.\n`
      },
      {
        path: `${u}/00_Ядро_и_Память/Канон_и_Законы.md`,
        text: `# Канон и Законы Вселенной (${u})\n\n## Незыблемые правила\n- Жёсткая изоляция знаний: персонаж знает только факты своего Основного мира (home_world) и посещённых миров.\n- Авто-цензор: старые имена (Арма, Мурей, Валтас, Камайн, Нитор) строго запрещены.\n`
      },
      {
        path: `${u}/00_Ядро_и_Память/Память_Архива.md`,
        text: `# Память Архива (${u})\n\nУтверждённые сюжетные факты, решения и изменения статусов героев.\n`
      },
      {
        path: `${u}/00_Ядро_и_Память/Матрица_Связей.md`,
        text: `# Матрица Связей Персонажей\n\nФормат для интерактивного Графа:\n- Уриэль Аларти — Наставник Сяо: наставник и ученик (доверие +75)\n`
      },
      {
        path: `${u}/00_Ядро_и_Память/Таймлайн.md`,
        text: `# Мульти-Таймлайн и Синхронизация Миров\n\n- **Цикл 1 · Начало**: Прибытие и расследование.\n`
      },
      {
        path: `${u}/00_Ядро_и_Память/Стиль_и_Тон_Автора.md`,
        text: `# Стиль-профиль Автора\n\n- Живые диалоги с подтекстом, сенсорные детали окружения.\n- Слова-запреты (штампы): «ледяной взгляд», «в воздухе повисло напряжение», «желваки заходили».\n`
      },
      {
        path: `${u}/00_Ядро_и_Память/00_Конфликты_Канона.md`,
        text: `# Карантин Спорных Фактов и Конфликтов Канона\n\nСюда выписываются противоречия, найденные при разборе черновиков.\n`
      },
      {
        path: `${u}/00_Ядро_и_Память/00_Дневник_Прогресса.md`,
        text: `# Летопись Прогресса Автора\n\n`
      },
      {
        path: `${u}/02_Сектора_и_Миры/Мир_База_Отделов/_index.md`,
        text: `---\ntitle: Мир База Отделов\ntype: мир\n---\n\n# Мир База Отделов\n\n## Атмосфера и Законы Сектора\n`
      },
      {
        path: `${u}/03_Персонажи_и_Варианты/README.md`,
        text: `# Персонажи и Варианты\n\nКаждый герой хранится в отдельной папке с файлами _index.md, Речевой_Портрет_RP.md и _secret_Тайны_и_Спойлеры.md.\n`
      },
      {
        path: `${u}/04_Фракции_и_Организации/_index.md`,
        text: `# Фракции, Отделы и Организации\n\nИерархия, цели и влияние фракций Вселенной.\n`
      },
      {
        path: `${u}/05_Системы_Сил_и_Артефакты/_index.md`,
        text: `# Системы Сил, Магия и Артефакты\n\nПравила работы способностей, ограничения и цена применения.\n`
      },
      {
        path: `${u}/07_Мастерская_Набросков/01_Поэпизодники/README.md`,
        text: `# Поэпизодники и Скелеты глав\n`
      },
      {
        path: `${u}/07_Мастерская_Набросков/02_Сырые_Сцены_и_Диалоги/README.md`,
        text: `# Сырые сцены и диалоги\n`
      },
      {
        path: `${u}/07_Мастерская_Набросков/03_Альтернативные_Ветки_WhatIf/README.md`,
        text: `# Альтернативные ветки What-If\n`
      },
      {
        path: `${u}/07_Мастерская_Набросков/04_Кладбище_Вырезанного/README.md`,
        text: `# Кладбище Вырезанного (архив удалённых сцен)\n`
      },
      {
        path: `${u}/08_Книги_и_Рукописи/Книга_01/_index.md`,
        text: `---\ntitle: Книга 1\ntype: книга\n---\n\n# Книга 1\n\nСинопсис и оглавление книги.\n`
      },
      {
        path: `${u}/08_Книги_и_Рукописи/Книга_01/Ружья_Чехова/01_Заряженные/README.md`,
        text: `# Заряженные Ружья Чехова (загадки, которые должны выстрелить)\n`
      },
      {
        path: `${u}/08_Книги_и_Рукописи/Книга_01/Ружья_Чехова/02_Выстрелившие/README.md`,
        text: `# Выстрелившие Ружья Чехова (разрешённые сюжетные линии)\n`
      }
    ];

    let created = 0;
    for (const t of templates) {
      const exists = GH.tree.some(f => f.path === t.path);
      if (!exists) {
        await writeFile(t.path, t.text, `Создание корня структуры: ${t.path}`);
        created++;
      }
    }
    return created;
  }

  window.GH = GH;
  window.ghApi = {
    loadCfg,
    saveCfg,
    hydrateFromLocalDB,
    clearLocalCache,
    isIgnoredPath,
    isSpoilerPath,
    parseFrontmatter,
    syncTree,
    readFile,
    readMany,
    instantSearch,
    writeFile,
    flushPendingQueue,
    getFileHistory,
    scaffoldBaseFiles
  };
})();
