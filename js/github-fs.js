/** GITHUB-FS · Прямая работа с репозиторием GitHub, кэш файлов, защита спойлеров и системные шаблоны **/
(function () {
  'use strict';

  const d = s => atob(s);
  const API_BASE = d('aHR0cHM6Ly9hcGkuZ2l0aHViLmNvbS9yZXBvcy8=');

  const GH = {
    cfg: { repo: 'fdstory/creative-vault', token: '', branch: 'main' },
    tree: [],
    universes: [],
    activeUniv: '01_Вселенная_Аларти',
    shieldOn: true,
    cache: new Map()
  };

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

  function isSpoilerPath(path) {
    const p = String(path || '').toLowerCase();
    return p.includes('_secret_') || p.includes('тайны_и_спойлеры') || p.includes('спойлер');
  }

  function parseFrontmatter(raw) {
    const text = String(raw || '');
    const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
    if (!m) return { meta: {}, body: text, text };
    const meta = {};
    m[1].split(/\r?\n/).forEach(line => {
      const idx = line.indexOf(':');
      if (idx > 0) {
        const k = line.slice(0, idx).trim();
        const v = line.slice(idx + 1).trim();
        meta[k] = v;
      }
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
    const h = {
      'Accept': 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28'
    };
    if (GH.cfg.token) h['Authorization'] = `Bearer ${GH.cfg.token}`;
    return h;
  }

  function encodePath(path) {
    return String(path || '').split('/').map(encodeURIComponent).join('/');
  }

  async function syncTree() {
    if (!GH.cfg.repo || !GH.cfg.token) throw new Error('Укажите репозиторий и GitHub Token во вкладке «⚙️ Ключи и Роли»');
    const url = `${API_BASE}${GH.cfg.repo}/git/trees/${encodeURIComponent(GH.cfg.branch)}?recursive=1&_=${Date.now()}`;
    const res = await fetch(url, { headers: ghHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || `GitHub HTTP ${res.status}`);

    GH.tree = (data.tree || []).filter(item => item.type === 'blob');
    const univSet = new Set();
    GH.tree.forEach(f => {
      const top = f.path.split('/')[0];
      if (/^\d+_/.test(top) && !top.startsWith('00_')) univSet.add(top);
    });
    if (!univSet.size) univSet.add('01_Вселенная_Аларти');
    GH.universes = Array.from(univSet).sort();
    if (!GH.universes.includes(GH.activeUniv)) GH.activeUniv = GH.universes[0];
    return GH.tree;
  }

  async function readFile(path, forceFresh = false) {
    if (!forceFresh && GH.cache.has(path)) return GH.cache.get(path);
    const url = `${API_BASE}${GH.cfg.repo}/contents/${encodePath(path)}?ref=${encodeURIComponent(GH.cfg.branch)}${forceFresh ? `&_=${Date.now()}` : ''}`;
    const res = await fetch(url, { headers: ghHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || `Ошибка чтения ${path}`);
    const rawText = b64DecodeUnicode(data.content || '');
    const parsed = { ...parseFrontmatter(rawText), sha: data.sha, path };
    GH.cache.set(path, parsed);
    return parsed;
  }

  async function writeFile(path, content, message = 'Обновление из Omniverse Studio') {
    let sha = null;
    try {
      const existing = await readFile(path, true);
      sha = existing.sha;
    } catch (e) {}

    const body = {
      message,
      content: b64EncodeUnicode(content),
      branch: GH.cfg.branch
    };
    if (sha) body.sha = sha;

    const url = `${API_BASE}${GH.cfg.repo}/contents/${encodePath(path)}`;
    const res = await fetch(url, {
      method: 'PUT',
      headers: { ...ghHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || `Ошибка записи ${path}`);

    const parsed = { ...parseFrontmatter(content), sha: data.content?.sha, path };
    GH.cache.set(path, parsed);
    return parsed;
  }

  async function getFileHistory(path) {
    const url = `${API_BASE}${GH.cfg.repo}/commits?path=${encodeURIComponent(path)}&sha=${encodeURIComponent(GH.cfg.branch)}&per_page=10`;
    const res = await fetch(url, { headers: ghHeaders() });
    if (!res.ok) return [];
    return await res.json();
  }

  async function scaffoldBaseFiles() {
    const u = GH.activeUniv;
    const templates = [
      {
        path: `${u}/00_Ядро_и_Память/Канон_и_Законы.md`,
        text: `# Канон и Законы Вселенной (${u})\n\n## Незыблемые правила\n- Жёсткая изоляция знаний: персонаж знает только факты своего Основного мира (home_world) и посещённых миров.\n- Авто-цензор: старые имена (Арма, Мурей, Валтас, Камайн, Нитор) строго запрещены.\n`
      },
      {
        path: `${u}/00_Ядро_и_Память/Память_Архива.md`,
        text: `# Память Архива (${u})\n\nСюда ИИ-Архивариус и Библиотекарь записывают утверждённые сюжетные факты и изменения статусов.\n`
      },
      {
        path: `${u}/00_Ядро_и_Память/Матрица_Связей.md`,
        text: `# Матрица Связей Персонажей\n\nФормат для автоматического графа:\n- Уриэль Аларти — Наставник Сяо: ученик и наставник (доверие +75)\n`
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
        text: `# Карантин Спорных Фактов и Конфликтов Канона\n\nСюда Библиотекарь выписывает противоречия, найденные при разборе Inbox.\n`
      },
      {
        path: `${u}/00_Ядро_и_Память/00_Дневник_Прогресса.md`,
        text: `# Летопись Прогресса Автора\n\n`
      },
      {
        path: `00_Издательство_и_Межмирье/00_Inbox_Входящие/README.md`,
        text: `# Папка Входящих (Inbox)\n\nСюда загружаются сырые чаты, заметки и переписки для разбора ИИ-Библиотекарем.\n`
      }
    ];

    let created = 0;
    for (const t of templates) {
      const exists = GH.tree.some(f => f.path === t.path);
      if (!exists) {
        await writeFile(t.path, t.text, `Инициализация системного файла ${t.path}`);
        created++;
      }
    }
    return created;
  }

  window.GH = GH;
  window.ghApi = {
    loadCfg,
    saveCfg,
    isSpoilerPath,
    parseFrontmatter,
    syncTree,
    readFile,
    writeFile,
    getFileHistory,
    scaffoldBaseFiles
  };
})();
