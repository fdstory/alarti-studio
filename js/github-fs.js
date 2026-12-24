/** GITHUB-FS · Виртуальная файловая система, индексатор YAML и Щит спойлеров **/
(function () {
  'use strict';

  const GH_API_BASE = 'https://api.' + 'github.com';

  const GH = {
    cfg: { repo: 'fdstory/creative-vault', token: '', branch: 'main' },
    tree: [],
    cache: {},
    universes: [],
    activeUniv: '',
    shieldOn: true
  };

  function loadCfg() {
    try {
      const saved = JSON.parse(localStorage.getItem('omni.cfg') || '{}');
      Object.assign(GH.cfg, saved);
    } catch (e) {}
  }

  function saveCfg(obj) {
    Object.assign(GH.cfg, obj);
    localStorage.setItem('omni.cfg', JSON.stringify(GH.cfg));
  }

  /* ---------- Запросы к GitHub API ---------- */
  async function ghReq(endpoint, opts = {}) {
    if (!GH.cfg.repo || !GH.cfg.token) throw new Error('Не указан репозиторий или токен GitHub');
    const url = GH_API_BASE + GH.cfg.repo + endpoint;
    const res = await fetch(url, {
      ...opts,
      headers: {
        'Authorization': `Bearer ${GH.cfg.token}`,
        'Accept': 'application/vnd.github+json',
        'Content-Type': 'application/json',
        ...(opts.headers || {})
      }
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `GitHub HTTP ${res.status}`);
    }
    return res.status === 204 ? null : res.json();
  }

  function b64EncodeUnicode(str) {
    return btoa(encodeURIComponent(str).replace(/%([0-9A-F]{2})/g, (_, p1) => String.fromCharCode('0x' + p1)));
  }

  function b64DecodeUnicode(str) {
    const clean = String(str || '').replace(/\s/g, '');
    return decodeURIComponent(Array.prototype.map.call(atob(clean), c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)).join(''));
  }

  /* ---------- Парсер YAML и Вики-ссылок ---------- */
  function parseMd(raw) {
    const text = String(raw || '').replace(/\r\n/g, '\n');
    const meta = {};
    let body = text;

    const m = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
    if (m) {
      body = m[2];
      m[1].split('\n').forEach(line => {
        const idx = line.indexOf(':');
        if (idx === -1) return;
        const k = line.slice(0, idx).trim();
        let v = line.slice(idx + 1).trim();
        if (v.startsWith('[') && v.endsWith(']')) {
          v = v.slice(1, -1).split(',').map(s => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
        } else {
          v = v.replace(/^['"]|['"]$/g, '');
        }
        meta[k] = v;
      });
    }

    const links = [];
    const re = /\[\[([^\]]+)\]\]/g;
    let lm;
    while ((lm = re.exec(body)) !== null) {
      const target = lm[1].split('|')[0].split('#')[0].trim();
      if (target && !links.includes(target)) links.push(target);
    }

    return { meta, body, links };
  }

  /* ---------- Щит от спойлеров ---------- */
  function isSpoilerPath(path) {
    return /(^|\/)_secret_/i.test(path) || /Спойлеры|Кладбище_Вырезанного/i.test(path);
  }

  function sanitizeTextForAI(text) {
    if (!GH.shieldOn) return text;
    return String(text || '')
      .replace(/\|\|[\s\S]*?\|\|/g, '[СКРЫТО ЩИТОМ СПОЙЛЕРОВ]')
      .split(/^##\s*(?:Тайны|Спойлеры|Скрытые\s+мотивы)/im)[0];
  }

  /* ---------- Авто-цензор канона ---------- */
  function checkCensor(path, content) {
    if (/Канон_и_Законы|Удалённые_Ошибки|_secret_/i.test(path)) return null;
    const banned = [
      { re: /\bАрм[аеуы]\b/gi, name: 'Арма' },
      { re: /\bМуре[йяю]\b/gi, name: 'Мурей' },
      { re: /\bВалтас[ау]?\b/gi, name: 'Валтас' },
      { re: /\bКамайн[ау]?\b/gi, name: 'Камайн' },
      { re: /\bНитор[ау]?\b/gi, name: 'Нитор' }
    ];
    const canonPath = `${GH.activeUniv}/00_Ядро_и_Память/Канон_и_Законы.md`;
    if (GH.cache[canonPath]) {
      const m = GH.cache[canonPath].text.match(/ЗАПРЕЩЕНО:\s*([^\n]+)/i);
      if (m) {
        m[1].split(/[,;]/).map(s => s.trim()).filter(Boolean).forEach(w => {
          const esc = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          banned.push({ re: new RegExp(`\\b${esc}\\b`, 'gi'), name: w });
        });
      }
    }
    const cleanBody = String(content || '').split(/##\s*(?:Удалённые|Исправления ошибок)/i)[0];
    for (const b of banned) {
      b.re.lastIndex = 0;
      if (b.re.test(cleanBody)) return `Запрещённое каноном имя: «${b.name}»`;
    }
    return null;
  }

  /* ---------- Загрузка дерева файлов репозитория ---------- */
  async function syncTree() {
    const data = await ghReq(`/git/trees/${GH.cfg.branch}?recursive=1`);
    GH.tree = (data.tree || []).filter(item => item.type === 'blob');

    const univSet = new Set();
    GH.tree.forEach(f => {
      const top = f.path.split('/')[0];
      if (/^\d{2}_/.test(top) && !top.startsWith('00_')) univSet.add(top);
    });
    GH.universes = Array.from(univSet).sort();
    if (!GH.activeUniv || !GH.universes.includes(GH.activeUniv)) {
      GH.activeUniv = GH.universes[0] || '01_Вселенная_Аларти';
    }
    return GH.tree;
  }

  /* ---------- Чтение файла ---------- */
  async function readFile(path, force = false) {
    if (!force && GH.cache[path]) return GH.cache[path];
    const encodedPath = path.split('/').map(encodeURIComponent).join('/');
    const data = await ghReq(`/contents/${encodedPath}?ref=${GH.cfg.branch}`);
    const text = b64DecodeUnicode(data.content);
    const parsed = parseMd(text);
    GH.cache[path] = { path, text, sha: data.sha, ...parsed };
    return GH.cache[path];
  }

  /* ---------- Запись / Обновление файла ---------- */
  async function writeFile(path, content, commitMsg = 'Обновление через Omniverse Studio') {
    const censorErr = checkCensor(path, content);
    if (censorErr) throw new Error(`Авто-цензор отклонил запись: ${censorErr}`);

    let sha = GH.cache[path] ? GH.cache[path].sha : null;
    const encodedPath = path.split('/').map(encodeURIComponent).join('/');
    if (!sha) {
      try {
        const existing = await ghReq(`/contents/${encodedPath}?ref=${GH.cfg.branch}`);
        sha = existing.sha;
      } catch (e) {}
    }

    const body = {
      message: commitMsg,
      content: b64EncodeUnicode(content),
      branch: GH.cfg.branch
    };
    if (sha) body.sha = sha;

    const res = await ghReq(`/contents/${encodedPath}`, {
      method: 'PUT',
      body: JSON.stringify(body)
    });

    const parsed = parseMd(content);
    GH.cache[path] = { path, text: content, sha: res.content.sha, ...parsed };
    if (!GH.tree.some(f => f.path === path)) {
      GH.tree.push({ path, type: 'blob', sha: res.content.sha });
    }
    return GH.cache[path];
  }

  /* ---------- История коммитов файла ---------- */
  async function getFileHistory(path) {
    const encodedPath = encodeURIComponent(path);
    return ghReq(`/commits?path=${encodedPath}&sha=${GH.cfg.branch}&per_page=15`);
  }

  /* ---------- Инициализация системных файлов и шаблонов в 1 клик ---------- */
  async function scaffoldBaseFiles() {
    const u = GH.activeUniv || '01_Вселенная_Аларти';
    const filesToCreate = [
      {
        path: `${u}/00_Ядро_и_Память/Канон_и_Законы.md`,
        text: `---\ntitle: Канон и Законы Вселенной\ntype: система\nstatus: канон\n---\n\n# Канон и Законы\n\n## Правила авто-цензора\nЗАПРЕЩЕНО: Арма, Мурей, Валтас, Камайн, Нитор\n\n## Фундаментальные правила\n- Все перемещения между секторами подчиняются правилам из _Карта_Секторов_и_Переходов.md.\n`
      },
      {
        path: `${u}/00_Ядро_и_Память/Память_Архива/2026_12.md`,
        text: `---\ntitle: Журнал памяти (Декабрь 2026)\ntype: память\n---\n\n# Хронология решений и фактов\n\n`
      },
      {
        path: `${u}/00_Ядро_и_Память/Матрица_Связей.md`,
        text: `---\ntitle: Матрица Связей\ntype: система\n---\n\n# Матрица Связей\n\n| Персонаж А | Персонаж Б | Тип связи | Примечание | Тайна |\n| :--- | :--- | :--- | :--- | :--- |\n| Наставник Сяо | Уриэль Аларти | напарник / соперник | Отдел 1 и Отдел 2 | ||Скрытые мотивы|| |\n`
      },
      {
        path: `00_Издательство_и_Межмирье/04_Библиотека_Шаблонов/Шаблон_Персонаж.md`,
        text: `---\nid: char_new\ntitle: Имя Персонажа\ntype: персона\nhome_world: Мир_База_Отделов\ncurrent_world: Мир_База_Отделов\nvisited_worlds: [Мир_База_Отделов]\nstatus: черновик\n---\n\n# Имя Персонажа\n\n## 1. Паспорт и Внешность\n- **Основной мир:** \n- **Приметы:** \n\n## 2. Характер и Границы\n- **Цель:** \n- **Страх:** \n\n## 3. Речевой портрет (RP)\n- **Манера речи:** \n`
      }
    ];

    let created = 0;
    for (const item of filesToCreate) {
      if (!GH.tree.some(f => f.path === item.path)) {
        await writeFile(item.path, item.text, `Инициализация ${item.path}`);
        created++;
      }
    }
    return created;
  }

  window.GH = GH;
  window.ghApi = {
    loadCfg, saveCfg, syncTree, readFile, writeFile, getFileHistory,
    scaffoldBaseFiles, parseMd, isSpoilerPath, sanitizeTextForAI, checkCensor
  };
})();
