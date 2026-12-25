/** AI-ROUTER · v3.0: Сверхбыстрый Streaming, Ротатор ключей (Cooldown), @Специалисты, Консилиум и Tools **/
(function () {
  'use strict';

  const d = s => atob(s);

  const PROVIDERS = {
    gem: {
      name: 'Google AI Studio',
      models: [
        { id: 'gem:gemini-3.8-flash', label: 'Gemini 3.8 Flash (Агент + 1M)', role: 'logic', tools: true },
        { id: 'gem:gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite (Экономный)', role: 'fast', tools: true }
      ]
    },
    groq: {
      name: 'Groq',
      url: d('aHR0cHM6Ly9hcGkuZ3JvcS5jb20vb3BlbmFpL3YxL2NoYXQvY29tcGxldGlvbnM='),
      models: [
        { id: 'groq:qwen/qwen3.8-27b', label: 'Groq · Qwen 3.8 27B (Мышление)', role: 'logic', tools: true },
        { id: 'groq:openai/gpt-oss-120b', label: 'Groq · GPT-OSS 120B (Сюжет/RP)', role: 'writer', tools: true },
        { id: 'groq:openai/gpt-oss-20b', label: 'Groq · GPT-OSS 20B (Сверхбыстрый)', role: 'fast', tools: true }
      ]
    },
    cerebras: {
      name: 'Cerebras',
      url: d('aHR0cHM6Ly9hcGkuY2VyZWJyYXMuYWkvdjEvY2hhdC9jb21wbGV0aW9ucw=='),
      models: [
        { id: 'cerebras:llama-3.3-70b', label: 'Cerebras · Llama 3.3 70B (Молния)', role: 'fast', tools: false }
      ]
    },
    mistral: {
      name: 'Mistral AI',
      url: d('aHR0cHM6Ly9hcGkubWlzdHJhbC5haS92MS9jaGF0L2NvbXBsZXRpb25z'),
      models: [
        { id: 'mistral:mistral-large-latest', label: 'Mistral Large (Литературный)', role: 'writer', tools: true },
        { id: 'mistral:mistral-small-latest', label: 'Mistral Small (Быстрый)', role: 'fast', tools: true }
      ]
    },
    nvidia: {
      name: 'NVIDIA NIM',
      url: d('aHR0cHM6Ly9pbnRlZ3JhdGUuYXBpLm52aWRpYS5jb20vdjEvY2hhdC9jb21wbGV0aW9ucw=='),
      models: [
        { id: 'nvidia:qwen/qwen3-235b-a22b', label: 'NVIDIA · Qwen 3 235B (Флагман)', role: 'writer', tools: true },
        { id: 'nvidia:deepseek-ai/deepseek-r1', label: 'NVIDIA · DeepSeek R1 (Логика)', role: 'logic', tools: false }
      ]
    },
    samba: {
      name: 'SambaNova',
      url: d('aHR0cHM6Ly9hcGkuc2FtYmFub3ZhLmFpL3YxL2NoYXQvY29tcGxldGlvbnM='),
      models: [
        { id: 'samba:Meta-Llama-3.3-70B-Instruct', label: 'SambaNova · Llama 3.3 70B', role: 'rp', tools: false }
      ]
    },
    or: {
      name: 'OpenRouter',
      url: d('aHR0cHM6Ly9vcGVucm91dGVyLmFpL2FwaS92MS9jaGF0L2NvbXBsZXRpb25z'),
      models: [
        { id: 'or:openrouter/free', label: 'OR · Авто-выбор бесплатной', role: 'rp', tools: false }
      ]
    },
    gh: {
      name: 'GitHub Models',
      url: d('aHR0cHM6Ly9tb2RlbHMuaW5mZXJlbmNlLmFpLmF6dXJlLmNvbS9jaGF0L2NvbXBsZXRpb25z'),
      models: [
        { id: 'gh:gpt-4o', label: 'GH · GPT-4o', role: 'logic', tools: true }
      ]
    },
    deepseek: {
      name: 'DeepSeek Official',
      url: d('aHR0cHM6Ly9hcGkuZGVlcHNlZWsuY29tL2NoYXQvY29tcGxldGlvbnM='),
      models: [
        { id: 'deepseek:deepseek-reasoner', label: 'DeepSeek Reasoner', role: 'logic', tools: false },
        { id: 'deepseek:deepseek-chat', label: 'DeepSeek Chat', role: 'writer', tools: true }
      ]
    },
    together: {
      name: 'Together AI',
      url: d('aHR0cHM6Ly9hcGkudG9nZXRoZXIueHl6L3YxL2NoYXQvY29tcGxldGlvbnM='),
      models: [
        { id: 'together:meta-llama/Llama-3.3-70B-Instruct-Turbo', label: 'Together · Llama 3.3 70B', role: 'rp', tools: false }
      ]
    },
    fireworks: {
      name: 'Fireworks AI',
      url: d('aHR0cHM6Ly9hcGkuZmlyZXdvcmtzLmFpL2luZmVyZW5jZS92MS9jaGF0L2NvbXBsZXRpb25z'),
      models: [
        { id: 'fireworks:accounts/fireworks/models/deepseek-v3', label: 'Fireworks · DeepSeek V3', role: 'writer', tools: true }
      ]
    },
    xai: {
      name: 'xAI (Grok)',
      url: d('aHR0cHM6Ly9hcGkueC5haS92MS9jaGF0L2NvbXBsZXRpb25z'),
      models: [
        { id: 'xai:grok-2-latest', label: 'xAI · Grok 2', role: 'rp', tools: true }
      ]
    },
    openai: {
      name: 'OpenAI',
      url: d('aHR0cHM6Ly9hcGkub3BlbmFpLmNvbS92MS9jaGF0L2NvbXBsZXRpb25z'),
      models: [
        { id: 'openai:gpt-4o', label: 'OpenAI · GPT-4o', role: 'writer', tools: true }
      ]
    },
    anthropic: {
      name: 'Anthropic Claude',
      url: d('aHR0cHM6Ly9hcGkuYW50aHJvcGljLmNvbS92MS9tZXNzYWdlcw=='),
      models: [
        { id: 'anthropic:claude-3-7-sonnet-latest', label: 'Claude 3.7 Sonnet', role: 'writer', tools: false }
      ]
    },
    cohere: {
      name: 'Cohere',
      url: d('aHR0cHM6Ly9hcGkuY29oZXJlLmFpL2NvbXBhdGliaWxpdHkvdjEvY2hhdC9jb21wbGV0aW9ucw=='),
      models: [
        { id: 'cohere:command-r-plus', label: 'Cohere · Command R+', role: 'writer', tools: false }
      ]
    },
    perplexity: {
      name: 'Perplexity',
      url: d('aHR0cHM6Ly9hcGkucGVycGxleGl0eS5haS9jaGF0L2NvbXBsZXRpb25z'),
      models: [
        { id: 'perplexity:sonar-pro', label: 'Perplexity · Sonar Online', role: 'logic', tools: false }
      ]
    }
  };

  const SMART_COMMANDS = [
    { id: 'council', badge: '🏛 Совет 3-х Моделей (Консилиум)', re: /^@консилиум\b/i, isCouncil: true, role: 'logic', directive: '' },
    {
      id: 'devil', badge: '😈 Адвокат Дьявола (Поиск уязвимостей)', re: /^@дьявол\b/i, role: 'logic',
      directive: 'РЕЖИМ «АДВОКАТ ДЬЯВОЛА»: Найди 5 слабых мест, логических дыр или способов сломать предложенный сюжетный ход в будущих главах и предложи, как заранее закрыть каждую дыру.'
    },
    {
      id: 'art', badge: '🎨 Генератор Промпта для Иллюстрации', re: /^@арт\b/i, role: 'writer',
      directive: 'РЕЖИМ «АРТ-ДИРЕКТОР»: Вытащи из досье героев внешность, одежду, артефакты и атмосферу Сектора. Составь 2 детальных промпта на английском языке для генерации иллюстраций.'
    },
    {
      id: 'librarian_mention', badge: '🤖 Вызов: @Библиотекарь', re: /^@библиотекар\w*\b/i, forceTools: true, roleKey: 'librarian', role: 'fast',
      directive: 'ОБЯЗАТЕЛЬНЫЙ ВЫЗОВ ИНСТРУМЕНТОВ: Ты выделенный Библиотекарь-Сверщик. Вызови search_vault / read_file / write_file / remember_fact и разложи данные по папкам.'
    },
    {
      id: 'writer_mention', badge: '✍️ Вызов: @Писатель', re: /^@писател\w*\b/i, forceMode: 'writer', roleKey: 'writer', role: 'writer',
      directive: 'РЕЖИМ «ПИСАТЕЛЬ»: Напиши живую, атмосферную художественную сцену в стиле автора без нейросетевых штампов.'
    },
    {
      id: 'critic_mention', badge: '🧐 Вызов: @Критик (Рентген текста)', re: /^@критик\b/i, roleKey: 'canon', role: 'logic',
      directive: 'РЕЖИМ «ЛИТЕРАТУРНЫЙ КРИТИК»: Сделай рентген текста: баланс действия и диалогов, голоса героев и вычистка штампов.'
    },
    {
      id: 'approve', badge: '✅ Команда: УТВЕРЖДАЕМ В КАНОН', re: /утвержда|в\s*канон|записыва|фиксиру|одобря|сохраняй\s*в\s*баз|принято\s*в\s*работу/i, forceTools: true, roleKey: 'canon', role: 'logic',
      directive: 'ОБЯЗАТЕЛЬНЫЙ ВЫЗОВ ИНСТРУМЕНТОВ: Вызови реальные функции write_file / replace_in_file и remember_fact для сохранения решений в базу!'
    },
    {
      id: 'sketch', badge: '📝 Команда: В НАБРОСКИ', re: /в\s*наброск|в\s*черновик|накидай\s*сцен|поэпизодник|what[\s-]*if/i, forceTools: true, roleKey: 'draft', role: 'writer',
      directive: 'ОБЯЗАТЕЛЬНЫЙ ВЫЗОВ ИНСТРУМЕНТОВ: Вызови write_file для сохранения текста в 07_Мастерская_Набросков/.'
    },
    {
      id: 'promote', badge: '🚀 Команда: В ЧИСТОВИК КНИГИ', re: /в\s*чистовик|перенеси\s*в\s*книг|оформи\s*глав/i, forceTools: true, roleKey: 'writer', role: 'writer',
      directive: 'ОБЯЗАТЕЛЬНЫЙ ВЫЗОВ ИНСТРУМЕНТОВ: Вызови write_file для записи главы в активную книгу.'
    },
    {
      id: 'audit', badge: '🩺 Команда: АУДИТ КАНОНА', re: /проверь\s*(канон|противореч|цензор|ошибк|связ)|аудит|найди\s*нестыковк/i, forceTools: true, roleKey: 'canon', role: 'logic',
      directive: 'Проверь тексты на соответствие Канон_и_Законы.md, хронологии и отсутствию запрещённых имён.'
    },
    {
      id: 'rp_start', badge: '🎭 Команда: РОЛЕВОЙ ОТЫГРЫШ', re: /отыгра|войди\s*в\s*роль|от\s*лица\s+|ответь\s*как\s+|ролев\w*\s*сцен/i, forceMode: 'rp', roleKey: 'rp', role: 'rp',
      directive: 'Веди живой художественный отыгрыш от лица персонажа, соблюдая Речевой портрет и изоляцию знаний home_world.'
    }
  ];

  function detectCommand(text) {
    const q = String(text || '').trim();
    for (const cmd of SMART_COMMANDS) {
      if (cmd.re.test(q)) return cmd;
    }
    return null;
  }

  const KEY_COOLDOWNS = new Map();
  function markKeyCooldown(key, sec = 60) { KEY_COOLDOWNS.set(key, Date.now() + sec * 1000); }
  function isKeyCooling(key) {
    const until = KEY_COOLDOWNS.get(key);
    if (!until) return false;
    if (Date.now() > until) { KEY_COOLDOWNS.delete(key); return false; }
    return true;
  }

  const AI = {
    pool: [],
    selected: 'auto',
    roleModels: JSON.parse(localStorage.getItem('omni.role_models') || '{}')
  };

  function getKeysForProv(prov) {
    const list = AI.pool.filter(x => x.prov === prov && x.key).map(x => x.key.trim());
    if (prov === 'gh' && window.GH && window.GH.cfg && window.GH.cfg.token) {
      const t = window.GH.cfg.token.trim();
      if (t && !list.includes(t)) list.push(t);
    }
    const fresh = list.filter(k => !isKeyCooling(k));
    return fresh.length ? fresh : list;
  }

  function getAvailableModels() {
    const out = [];
    Object.keys(PROVIDERS).forEach(prov => {
      if (getKeysForProv(prov).length > 0) {
        PROVIDERS[prov].models.forEach(m => out.push({ ...m, prov }));
      }
    });
    return out;
  }

  function findModelLabel(id) {
    const m = getAvailableModels().find(x => x.id === id);
    return m ? m.label : id;
  }

  function pickCandidates(mode, promptText, forcedRole, needTools, explicitRoleKey) {
    const q = String(promptText || '').toLowerCase();
    let targetRole = forcedRole || 'logic';
    if (!forcedRole) {
      if (/канон|противореч|таймлайн|хронолог|матриц|провер|ошибк|ружь/i.test(q) || mode === 'canon') targetRole = 'logic';
      else if (mode === 'rp' || /отыгр|ролев|диалог|скажи от лица/i.test(q)) targetRole = 'rp';
      else if (mode === 'writer' || /глав|сцен|напиши текст|опиши бой/i.test(q)) targetRole = 'writer';
    }

    let avail = getAvailableModels();
    if (needTools) avail = [...avail.filter(m => m.tools), ...avail.filter(m => !m.tools)];
    const ordered = [...avail.filter(m => m.role === targetRole), ...avail.filter(m => m.role !== targetRole)];

    const rKey = explicitRoleKey || mode;
    const pinnedId = AI.roleModels?.[rKey];
    if (pinnedId && pinnedId !== 'auto') {
      const rest = ordered.filter(c => c.id !== pinnedId);
      return [{ id: pinnedId, label: `${findModelLabel(pinnedId)} [Роль]` }, ...rest];
    }
    return ordered;
  }

  function parseThinking(rawText) {
    let text = String(rawText || '');
    let thought = '';
    const m = text.match(/<think>([\s\S]*?)<\/think>/i);
    if (m) {
      thought = m[1].trim();
      text = text.replace(m[0], '').trim();
    }
    return { text, thought };
  }

  async function fetchWithTimeout(url, opts, externalSignal) {
    if (externalSignal?.aborted) throw new Error('Остановлено пользователем');
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort('timeout'), 30000);
    const onAbort = () => ctrl.abort('user');
    if (externalSignal) externalSignal.addEventListener('abort', onAbort, { once: true });
    try {
      return await fetch(url, { ...opts, signal: ctrl.signal });
    } catch (e) {
      if (externalSignal?.aborted || ctrl.signal.reason === 'user') throw new Error('Остановлено пользователем');
      if (e.name === 'AbortError' || ctrl.signal.reason === 'timeout') throw new Error('Таймаут (30с) — переключаю модель');
      throw e;
    } finally {
      clearTimeout(timer);
      if (externalSignal) externalSignal.removeEventListener('abort', onAbort);
    }
  }

  /* ---------- Сверхбыстрый потоковый вызов (Streaming SSE) для мгновенного отклика ---------- */
  async function callOpenAIStream(url, headers, payload, onChunk, signal) {
    const res = await fetchWithTimeout(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({ ...payload, stream: true })
    }, signal);

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      const err = new Error(errData.error?.message || `HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let fullText = '';
    let fullReason = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const jsonStr = trimmed.slice(5).trim();
        if (jsonStr === '[DONE]') continue;
        try {
          const parsed = JSON.parse(jsonStr);
          const delta = parsed.choices?.[0]?.delta || {};
          if (delta.reasoning_content) fullReason += delta.reasoning_content;
          if (delta.content) {
            fullText += delta.content;
            if (onChunk) onChunk(parseThinking(fullText).text);
          }
        } catch (e) {}
      }
    }

    const clean = parseThinking(fullText);
    return {
      text: clean.text,
      thought: [fullReason, clean.thought].filter(Boolean).join('\n'),
      toolCalls: [],
      rawMsg: { role: 'assistant', content: clean.text }
    };
  }

  async function callGeminiWithTools(modelName, key, messages, toolsSpec, temperature, signal, forceAnyTool = false) {
    const sysMsg = messages.find(m => m.role === 'system');
    const contents = [];

    for (const m of messages) {
      if (m.role === 'system') continue;
      if (m.role === 'user') {
        contents.push({ role: 'user', parts: [{ text: String(m.content || '') }] });
      } else if (m.role === 'assistant') {
        if (m._gemParts) contents.push({ role: 'model', parts: m._gemParts });
        else contents.push({ role: 'model', parts: [{ text: String(m.content || '') }] });
      } else if (m.role === 'tool') {
        contents.push({
          role: 'user',
          parts: [{ functionResponse: { name: m.name, response: { result: String(m.content || '') } } }]
        });
      }
    }

    const body = { contents, generationConfig: { temperature } };
    if (sysMsg) body.systemInstruction = { parts: [{ text: sysMsg.content }] };
    if (toolsSpec && toolsSpec.length) {
      body.tools = [{
        functionDeclarations: toolsSpec.map(t => ({
          name: t.function.name,
          description: t.function.description,
          parameters: t.function.parameters
        }))
      }];
      if (forceAnyTool) body.toolConfig = { functionCallingConfig: { mode: 'ANY' } };
    }

    const gemBase = d('aHR0cHM6Ly9nZW5lcmF0aXZlbGFuZ3VhZ2UuZ29vZ2xlYXBpcy5jb20vdjFiZXRhL21vZGVscy8=');
    const gemUrl = `${gemBase}${modelName}:generateContent?key=${key}`;
    const res = await fetchWithTimeout(gemUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }, signal);

    const data = await res.json();
    if (!res.ok) {
      if (res.status === 429) markKeyCooldown(key, 60);
      throw new Error(data.error?.message || `Gemini HTTP ${res.status}`);
    }

    const parts = data.candidates?.[0]?.content?.parts || [];
    const textParts = [];
    const thoughtParts = [];
    const toolCalls = [];

    parts.forEach((p, idx) => {
      if (p.thought) thoughtParts.push(p.text || '');
      else if (p.text) textParts.push(p.text);
      if (p.functionCall) {
        toolCalls.push({
          id: `gem_call_${Date.now()}_${idx}`,
          function: {
            name: p.functionCall.name,
            arguments: JSON.stringify(p.functionCall.args || {})
          }
        });
      }
    });

    const parsed = parseThinking(textParts.join(''));
    const allThoughts = [thoughtParts.join('\n'), parsed.thought].filter(Boolean).join('\n');

    return {
      text: parsed.text,
      thought: allThoughts,
      toolCalls,
      rawMsg: { role: 'assistant', content: parsed.text, _gemParts: parts }
    };
  }

  async function callSingleModel(modelId, messages, toolsSpec, temperature = 0.65, signal, forceAnyTool = false, onChunk = null) {
    const idx = modelId.indexOf(':');
    const prov = modelId.slice(0, idx);
    const modelName = modelId.slice(idx + 1);
    const keys = getKeysForProv(prov);
    if (!keys.length) throw new Error(`Нет ключей для ${prov}`);

    let lastKeyErr = null;
    const shuffled = [...keys].sort(() => Math.random() - 0.5);

    for (const key of shuffled) {
      if (signal?.aborted) throw new Error('Остановлено пользователем');
      try {
        if (prov === 'gem') {
          const out = await callGeminiWithTools(modelName, key, messages, toolsSpec, temperature, signal, forceAnyTool);
          if (out.text && onChunk) onChunk(out.text);
          return out;
        }

        if (prov === 'anthropic') {
          const sysMsg = messages.find(m => m.role === 'system');
          const msgs = messages.filter(m => m.role !== 'system').map(m => ({ role: m.role, content: String(m.content || '') }));
          const res = await fetchWithTimeout(PROVIDERS.anthropic.url, {
            method: 'POST',
            headers: {
              'x-api-key': key,
              'anthropic-version': '2023-06-01',
              'content-type': 'application/json',
              'anthropic-dangerous-direct-browser-access': 'true'
            },
            body: JSON.stringify({ model: modelName, max_tokens: 4096, system: sysMsg?.content || '', messages: msgs, temperature })
          }, signal);
          const data = await res.json();
          if (!res.ok) {
            if (res.status === 429) markKeyCooldown(key, 60);
            throw new Error(data.error?.message || `Anthropic HTTP ${res.status}`);
          }
          const rawOut = data.content?.map(c => c.text).join('') || '';
          const parsed = parseThinking(rawOut);
          if (parsed.text && onChunk) onChunk(parsed.text);
          return { text: parsed.text, thought: parsed.thought, toolCalls: [], rawMsg: { role: 'assistant', content: parsed.text } };
        }

        const epUrl = PROVIDERS[prov]?.url;
        if (!epUrl) throw new Error(`Неизвестный провайдер ${prov}`);

        const headers = { 'Authorization': `Bearer ${key}`, 'Content-Type': 'application/json' };
        if (prov === 'or') {
          headers['HTTP-Referer'] = window.location.origin;
          headers['X-Title'] = 'Omniverse Studio';
        }

        const useTools = toolsSpec && toolsSpec.length && !['samba', 'perplexity', 'cohere', 'or', 'cerebras'].includes(prov);
        const payload = { model: modelName, messages, temperature };

        if (!useTools && onChunk) {
          try {
            return await callOpenAIStream(epUrl, headers, payload, onChunk, signal);
          } catch (streamErr) {
            if (streamErr.status === 429) markKeyCooldown(key, 60);
            throw streamErr;
          }
        }

        if (useTools) {
          payload.tools = toolsSpec;
          payload.tool_choice = forceAnyTool ? 'required' : 'auto';
        }

        const res = await fetchWithTimeout(epUrl, { method: 'POST', headers, body: JSON.stringify(payload) }, signal);
        const data = await res.json();
        if (!res.ok) {
          if (res.status === 429) markKeyCooldown(key, 60);
          throw new Error(data.error?.message || `${prov} HTTP ${res.status}`);
        }

        const msg = data.choices?.[0]?.message || {};
        const parsed = parseThinking(msg.content || '');
        const reasoning = msg.reasoning_content || parsed.thought;
        if (parsed.text && onChunk) onChunk(parsed.text);
        return {
          text: parsed.text,
          thought: reasoning,
          toolCalls: msg.tool_calls || [],
          rawMsg: msg
        };
      } catch (err) {
        if (signal?.aborted) throw new Error('Остановлено пользователем');
        lastKeyErr = err;
      }
    }
    throw lastKeyErr || new Error(`Ошибка провайдера ${prov}`);
  }

  async function runCouncil(messages, onStep, signal) {
    const avail = getAvailableModels();
    if (!avail.length) throw new Error('Добавьте хотя бы один ключ ИИ!');
    const trio = [
      avail.find(m => m.role === 'logic') || avail[0],
      avail.find(m => m.role === 'writer') || avail[1 % avail.length],
      avail.find(m => m.role === 'fast') || avail[2 % avail.length]
    ];
    const rolesDesc = [
      { title: '🧠 ЛОГИК И ХРАНИТЕЛЬ КАНОНА', prompt: 'Предложи самый логичный, законный по правилам Вселенной и хитрый ход решения этой задачи (кратко, 4–5 предложений).' },
      { title: '🎭 ДРАМАТУРГ И ПСИХОЛОГ', prompt: 'Предложи самый эмоциональный, сильный драматургический поворот для характеров героев (кратко, 4–5 предложений).' },
      { title: '🧐 СКЕПТИК-РЕДАКТОР', prompt: 'Критически оцени задачу и укажи главную сюжетную ловушку или клише, которого нужно избежать (кратко, 4–5 предложений).' }
    ];

    const blocks = [];
    for (let i = 0; i < 3; i++) {
      if (signal?.aborted) throw new Error('Остановлено пользователем');
      const m = trio[i];
      const r = rolesDesc[i];
      if (onStep) onStep({ type: 'status', text: `Консилиум (${i + 1}/3): опрашиваю ${m.label}…` });
      const subMsgs = [
        { role: 'system', content: `${messages[0].content}\n\nТВОЯ РОЛЬ В КОНСИЛИУМЕ: ${r.prompt}` },
        messages[messages.length - 1]
      ];
      try {
        const out = await callSingleModel(m.id, subMsgs, [], 0.7, signal, false, null);
        blocks.push(`### ${r.title} (${m.label})\n${out.text}`);
        if (onStep) onStep({ type: 'chunk', text: blocks.join('\n\n---\n\n') });
      } catch (e) {
        blocks.push(`### ${r.title}\n*(Модель временно недоступна: ${e.message})*`);
      }
    }

    return {
      text: blocks.join('\n\n---\n\n'),
      usedModel: `Консилиум (${trio.map(x => x.label.split(' ')[0]).join(' + ')})`,
      cmdBadge: '🏛 Совет 3-х Моделей',
      didWrite: false
    };
  }

  async function generateAgentic(messages, mode, toolsSpec, temperature, onStep, signal, explicitRoleKey = null) {
    const lastUserText = messages[messages.length - 1]?.content || '';
    const cmd = detectCommand(lastUserText);

    if (cmd?.isCouncil) {
      if (onStep) onStep({ type: 'cmd', text: cmd.badge });
      return await runCouncil(messages, onStep, signal);
    }

    const needTools = !!(cmd?.forceTools || mode === 'canon');
    const activeTools = needTools ? toolsSpec : [];

    if (cmd) {
      if (onStep) onStep({ type: 'cmd', text: cmd.badge });
      if (cmd.directive) messages[0].content += `\n\n=== АКТИВНАЯ ДИРЕКТИВА ===\n${cmd.directive}`;
    }

    let candidates = [];
    const rKey = explicitRoleKey || cmd?.roleKey || mode;
    const rolePinned = AI.roleModels?.[rKey];

    if (explicitRoleKey && rolePinned && rolePinned !== 'auto') {
      candidates.push({ id: rolePinned, label: `${findModelLabel(rolePinned)} [Роль]` });
    } else if (AI.selected !== 'auto') {
      candidates.push({ id: AI.selected, label: findModelLabel(AI.selected) });
    }

    pickCandidates(cmd?.forceMode || mode, lastUserText, cmd?.role, needTools, rKey).forEach(c => {
      if (!candidates.some(x => x.id === c.id)) candidates.push(c);
    });

    if (!candidates.length) {
      throw new Error('Нет активных ключей ИИ! Нажмите «+ Добавить ключ» во вкладке «⚙️ Ключи и База».');
    }

    let chosenCand = null;
    let firstOut = null;
    const errors = [];

    for (const cand of candidates) {
      if (signal?.aborted) throw new Error('Остановлено пользователем');
      try {
        if (onStep) onStep({ type: 'status', text: `Подключаю модель ${cand.label}…` });
        firstOut = await callSingleModel(
          cand.id, messages, activeTools, temperature, signal, !!cmd?.forceTools,
          txt => { if (onStep) onStep({ type: 'chunk', text: txt, speaker: cand.label }); }
        );
        chosenCand = cand;
        break;
      } catch (e) {
        if (signal?.aborted) throw new Error('Остановлено пользователем');
        errors.push(`${cand.label}: ${e.message}`);
      }
    }

    if (!firstOut || !chosenCand) {
      throw new Error('Ошибки моделей:\n' + errors.join('\n'));
    }

    let currentOut = firstOut;
    const loopMsgs = [...messages];
    let stepCount = 0;

    while (currentOut.toolCalls && currentOut.toolCalls.length && stepCount < 10) {
      if (signal?.aborted) throw new Error('Остановлено пользователем');
      stepCount++;
      if (currentOut.thought && onStep) onStep({ type: 'think', text: currentOut.thought });
      loopMsgs.push(currentOut.rawMsg);

      for (const tc of currentOut.toolCalls) {
        if (signal?.aborted) throw new Error('Остановлено пользователем');
        const fnName = tc.function.name;
        const fnArgs = JSON.parse(tc.function.arguments || '{}');
        if (onStep) onStep({ type: 'tool_start', name: fnName, args: fnArgs });

        let toolResult = '';
        try {
          toolResult = await studioTools.executeTool(fnName, fnArgs);
        } catch (err) {
          toolResult = `Ошибка выполнения: ${err.message}`;
        }

        if (onStep) onStep({ type: 'tool_done', name: fnName, result: toolResult });
        loopMsgs.push({
          role: 'tool',
          tool_call_id: tc.id,
          name: fnName,
          content: String(toolResult)
        });
      }

      if (signal?.aborted) throw new Error('Остановлено пользователем');
      if (onStep) onStep({ type: 'status', text: `Завершаю шаг ${stepCount}…` });
      currentOut = await callSingleModel(
        chosenCand.id, loopMsgs, activeTools, temperature, signal, false,
        txt => { if (onStep) onStep({ type: 'chunk', text: txt, speaker: chosenCand.label }); }
      );
    }

    if (currentOut.thought && onStep) onStep({ type: 'think', text: currentOut.thought });

    return {
      text: currentOut.text || 'Готово.',
      usedModel: chosenCand.label,
      cmdBadge: cmd?.badge || null,
      didWrite: stepCount > 0
    };
  }

  window.PROVIDERS = PROVIDERS;
  window.AI = AI;
  window.aiRouter = { generateAgentic, detectCommand, getAvailableModels, findModelLabel, callSingleModel };
})();
