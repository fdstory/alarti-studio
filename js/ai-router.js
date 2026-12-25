/** AI-ROUTER · Умный балансировщик (15 провайдеров), Агентный цикл (как у Qwen) и Детектор команд **/
(function () {
  'use strict';

  const d = s => atob(s);

  const PROVIDERS = {
    or: {
      name: 'OpenRouter',
      url: d('aHR0cHM6Ly9vcGVucm91dGVyLmFpL2FwaS92MS9jaGF0L2NvbXBsZXRpb25z'),
      models: [
        { id: 'or:deepseek/deepseek-r1:free', label: 'OR · DeepSeek R1 (Логика)', role: 'logic' },
        { id: 'or:deepseek/deepseek-chat:free', label: 'OR · DeepSeek V3 (Сюжет)', role: 'writer' },
        { id: 'or:meta-llama/llama-3.3-70b-instruct:free', label: 'OR · Llama 3.3 70B (RP)', role: 'rp' },
        { id: 'or:openrouter/free', label: 'OR · Авто-выбор бесплатной', role: 'fast' }
      ]
    },
    gem: {
      name: 'Google AI Studio',
      models: [
        { id: 'gem:gemini-2.5-pro', label: 'Gemini 2.5 Pro (Целые тома)', role: 'logic' },
        { id: 'gem:gemini-2.5-flash', label: 'Gemini 2.5 Flash (Быстрый)', role: 'fast' }
      ]
    },
    groq: {
      name: 'Groq',
      url: d('aHR0cHM6Ly9hcGkuZ3JvcS5jb20vb3BlbmFpL3YxL2NoYXQvY29tcGxldGlvbnM='),
      models: [
        { id: 'groq:llama-3.3-70b-versatile', label: 'Groq · Llama 3.3 70B', role: 'fast' },
        { id: 'groq:qwen-qwq-32b', label: 'Groq · Qwen QwQ 32B', role: 'logic' }
      ]
    },
    mistral: {
      name: 'Mistral AI',
      url: d('aHR0cHM6Ly9hcGkubWlzdHJhbC5haS92MS9jaGF0L2NvbXBsZXRpb25z'),
      models: [
        { id: 'mistral:mistral-large-latest', label: 'Mistral Large (Стиль)', role: 'writer' }
      ]
    },
    samba: {
      name: 'SambaNova',
      url: d('aHR0cHM6Ly9hcGkuc2FtYmFub3ZhLmFpL3YxL2NoYXQvY29tcGxldGlvbnM='),
      models: [
        { id: 'samba:DeepSeek-R1', label: 'SambaNova · DeepSeek R1', role: 'logic' },
        { id: 'samba:Meta-Llama-3.3-70B-Instruct', label: 'SambaNova · Llama 3.3 70B', role: 'rp' }
      ]
    },
    cerebras: {
      name: 'Cerebras',
      url: d('aHR0cHM6Ly9hcGkuY2VyZWJyYXMuYWkvdjEvY2hhdC9jb21wbGV0aW9ucw=='),
      models: [
        { id: 'cerebras:llama-3.3-70b', label: 'Cerebras · Llama 3.3 70B', role: 'fast' }
      ]
    },
    deepseek: {
      name: 'DeepSeek Official',
      url: d('aHR0cHM6Ly9hcGkuZGVlcHNlZWsuY29tL2NoYXQvY29tcGxldGlvbnM='),
      models: [
        { id: 'deepseek:deepseek-reasoner', label: 'DeepSeek Reasoner (R1)', role: 'logic' },
        { id: 'deepseek:deepseek-chat', label: 'DeepSeek Chat (V3)', role: 'writer' }
      ]
    },
    together: {
      name: 'Together AI',
      url: d('aHR0cHM6Ly9hcGkudG9nZXRoZXIueHl6L3YxL2NoYXQvY29tcGxldGlvbnM='),
      models: [
        { id: 'together:meta-llama/Llama-3.3-70B-Instruct-Turbo', label: 'Together · Llama 3.3 70B', role: 'rp' }
      ]
    },
    fireworks: {
      name: 'Fireworks AI',
      url: d('aHR0cHM6Ly9hcGkuZmlyZXdvcmtzLmFpL2luZmVyZW5jZS92MS9jaGF0L2NvbXBsZXRpb25z'),
      models: [
        { id: 'fireworks:accounts/fireworks/models/deepseek-v3', label: 'Fireworks · DeepSeek V3', role: 'writer' }
      ]
    },
    xai: {
      name: 'xAI (Grok)',
      url: d('aHR0cHM6Ly9hcGkueC5haS92MS9jaGF0L2NvbXBsZXRpb25z'),
      models: [
        { id: 'xai:grok-2-latest', label: 'xAI · Grok 2', role: 'rp' }
      ]
    },
    openai: {
      name: 'OpenAI',
      url: d('aHR0cHM6Ly9hcGkub3BlbmFpLmNvbS92MS9jaGF0L2NvbXBsZXRpb25z'),
      models: [
        { id: 'openai:gpt-4o', label: 'OpenAI · GPT-4o', role: 'writer' },
        { id: 'openai:o3-mini', label: 'OpenAI · o3-mini', role: 'logic' }
      ]
    },
    anthropic: {
      name: 'Anthropic Claude',
      url: d('aHR0cHM6Ly9hcGkuYW50aHJvcGljLmNvbS92MS9tZXNzYWdlcw=='),
      models: [
        { id: 'anthropic:claude-3-7-sonnet-latest', label: 'Claude 3.7 Sonnet', role: 'writer' }
      ]
    },
    cohere: {
      name: 'Cohere',
      url: d('aHR0cHM6Ly9hcGkuY29oZXJlLmFpL2NvbXBhdGliaWxpdHkvdjEvY2hhdC9jb21wbGV0aW9ucw=='),
      models: [
        { id: 'cohere:command-r-plus', label: 'Cohere · Command R+', role: 'writer' }
      ]
    },
    perplexity: {
      name: 'Perplexity',
      url: d('aHR0cHM6Ly9hcGkucGVycGxleGl0eS5haS9jaGF0L2NvbXBsZXRpb25z'),
      models: [
        { id: 'perplexity:sonar-pro', label: 'Perplexity · Sonar Online', role: 'logic' }
      ]
    },
    gh: {
      name: 'GitHub Models',
      url: d('aHR0cHM6Ly9tb2RlbHMuaW5mZXJlbmNlLmFpLmF6dXJlLmNvbS9jaGF0L2NvbXBsZXRpb25z'),
      models: [
        { id: 'gh:DeepSeek-V3', label: 'GH · DeepSeek V3', role: 'writer' },
        { id: 'gh:gpt-4o', label: 'GH · GPT-4o', role: 'logic' }
      ]
    }
  };

  /* ---------- Умный детектор авторских команд ---------- */
  const SMART_COMMANDS = [
    {
      id: 'approve',
      badge: '✅ Команда: УТВЕРЖДАЕМ В КАНОН',
      re: /утвержда|в\s*канон|записыва|фиксиру|одобря|сохраняй\s*в\s*баз|принято\s*в\s*работу/i,
      forceTools: true,
      role: 'logic',
      directive: 'КОМАНДА АВТОРА «УТВЕРЖДАЕМ»: Немедленно, без лишних вопросов и переспросов, зафиксируй все утверждённые в диалоге решения, правки лора, анкеты или сцены в соответствующие файлы репозитория на GitHub с помощью инструментов write_file / replace_in_file и запиши краткий итог в Память Архива через remember_fact.'
    },
    {
      id: 'inbox',
      badge: '📥 Команда: РАЗБОР ВХОДЯЩИХ',
      re: /разбери\s*(входящ|inbox|архив|базу)|разгрузи\s*(inbox|чат|папк)|сортируй\s*базу/i,
      forceTools: true,
      role: 'logic',
      directive: 'КОМАНДА «РАЗБОР ВХОДЯЩИХ»: Найди через search_vault все файлы в 00_Издательство_и_Межмирье/00_Inbox_Входящие/, прочитай их через read_file и разложи по структуре активной Вселенной: персонажей — в 03_Персонажи_и_Варианты/ (с home_world), законы — в 00_Ядро_и_Память/Канон_и_Законы.md, сырые сцены — в 07_Мастерская_Набросков/, а выжимку решений — в remember_fact.'
    },
    {
      id: 'sketch',
      badge: '📝 Команда: В НАБРОСКИ',
      re: /в\s*наброск|в\s*черновик|накидай\s*сцен|поэпизодник|what[\s-]*if|альтернативн\w*\s*ветк/i,
      forceTools: true,
      role: 'writer',
      directive: 'КОМАНДА «В НАБРОСКИ»: Создай или сохрани этот набросок/поэпизодник/сцену в папку 07_Мастерская_Набросков/ (выбери нужную подпапку 01..03) с помощью инструмента write_file.'
    },
    {
      id: 'promote',
      badge: '🚀 Команда: В ЧИСТОВИК КНИГИ',
      re: /в\s*чистовик|перенеси\s*в\s*книг|оформи\s*глав|повышай\s*до\s*глав/i,
      forceTools: true,
      role: 'writer',
      directive: 'КОМАНДА «В ЧИСТОВИК»: Оформи текст как полноценную главу книги (с YAML-шапкой status: чистовик) и запиши её в папку активной книги в 08_Книги_и_Рукописи/ через write_file.'
    },
    {
      id: 'new_char',
      badge: '👤 Команда: СОЗДАНИЕ ДОСЬЕ ГЕРОЯ',
      re: /нов\w*\s*геро|создай\s*(персонаж|досье|анкет)|заведи\s*карточк/i,
      forceTools: true,
      role: 'logic',
      directive: 'КОМАНДА «НОВЫЙ ГЕРОЙ»: Создай полную папку персонажа в 03_Персонажи_и_Варианты/Имя_Героя/ с тремя файлами через write_file: _index.md (с указанием home_world), Речевой_Портрет_RP.md и _secret_Тайны_и_Спойлеры.md.'
    },
    {
      id: 'gun',
      badge: '🔫 Команда: РУЖЬЁ ЧЕХОВА',
      re: /заряди\s*ружь|добавь\s*ружь|ружь\w*\s*выстрелил|загадк\w*\s*книг/i,
      forceTools: true,
      role: 'logic',
      directive: 'КОМАНДА «РУЖЬЁ ЧЕХОВА»: Создай или обнови карточку загадки в папке Ружья_Чехова/01_Заряженные/ (или перенеси в 02_Выстрелившие/, если тайна раскрыта) активной книги через write_file.'
    },
    {
      id: 'audit',
      badge: '🩺 Команда: АУДИТ КАНОНА',
      re: /проверь\s*(канон|противореч|цензор|ошибк|связ)|аудит|найди\s*нестыковк/i,
      forceTools: true,
      role: 'logic',
      directive: 'КОМАНДА «АУДИТ КАНОНА»: Внимательно проверь тексты на соответствие Канон_и_Законы.md, хронологии и отсутствию запрещённых имён. Прочитай нужные файлы через read_file и выдай чёткий отчёт.'
    },
    {
      id: 'rp_start',
      badge: '🎭 Команда: РОЛЕВОЙ ОТЫГРЫШ',
      re: /отыгра|войди\s*в\s*роль|от\s*лица\s+|ответь\s*как\s+|ролев\w*\s*сцен/i,
      forceMode: 'rp',
      role: 'rp',
      directive: 'КОМАНДА «РОЛЕВОЙ ОТЫГРЫШ»: Переключись в живой художественный отыгрыш персонажа от первого или третьего лица, строго соблюдая его Речевой портрет и изоляцию знаний его Основного мира.'
    }
  ];

  function detectCommand(text) {
    const q = String(text || '');
    for (const cmd of SMART_COMMANDS) {
      if (cmd.re.test(q)) return cmd;
    }
    return null;
  }

  const AI = {
    pool: [],
    selected: 'auto'
  };

  function getKeysForProv(prov) {
    const list = AI.pool.filter(x => x.prov === prov && x.key).map(x => x.key.trim());
    if (prov === 'gh' && window.GH && window.GH.cfg && window.GH.cfg.token) {
      const t = window.GH.cfg.token.trim();
      if (t && !list.includes(t)) list.push(t);
    }
    return list;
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

  function pickCandidates(mode, promptText, forcedRole) {
    const q = String(promptText || '').toLowerCase();
    let targetRole = forcedRole || 'fast';
    if (!forcedRole) {
      if (/канон|противореч|таймлайн|хронолог|матриц|провер|ошибк|ружь/i.test(q) || mode === 'canon') targetRole = 'logic';
      else if (mode === 'rp' || /отыгр|ролев|диалог|скажи от лица/i.test(q)) targetRole = 'rp';
      else if (mode === 'writer' || /глав|сцен|напиши текст|опиши бой/i.test(q)) targetRole = 'writer';
    }

    const avail = getAvailableModels();
    const primary = avail.filter(m => m.role === targetRole);
    const rest = avail.filter(m => m.role !== targetRole);
    return [...primary, ...rest];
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

  async function callSingleModel(modelId, messages, toolsSpec, temperature = 0.65) {
    const idx = modelId.indexOf(':');
    const prov = modelId.slice(0, idx);
    const modelName = modelId.slice(idx + 1);
    const keys = getKeysForProv(prov);
    if (!keys.length) throw new Error(`Нет ключей для ${prov}`);

    let lastKeyErr = null;
    const shuffled = [...keys].sort(() => Math.random() - 0.5);

    for (const key of shuffled) {
      try {
        if (prov === 'gem') {
          const sysMsg = messages.find(m => m.role === 'system');
          const contents = messages.filter(m => m.role !== 'system').map(m => ({
            role: m.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: typeof m.content === 'string' ? m.content : JSON.stringify(m.content) }]
          }));
          const body = { contents, generationConfig: { temperature } };
          if (sysMsg) body.systemInstruction = { parts: [{ text: sysMsg.content }] };

          const gemBase = d('aHR0cHM6Ly9nZW5lcmF0aXZlbGFuZ3VhZ2UuZ29vZ2xlYXBpcy5jb20vdjFiZXRhL21vZGVscy8=');
          const gemUrl = `${gemBase}${modelName}:generateContent?key=${key}`;
          const res = await fetch(gemUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error?.message || `Gemini HTTP ${res.status}`);
          const rawOut = data.candidates?.[0]?.content?.parts?.map(p => p.text).join('') || '';
          const parsed = parseThinking(rawOut);
          return { text: parsed.text, thought: parsed.thought, toolCalls: [], rawMsg: { role: 'assistant', content: parsed.text } };
        }

        if (prov === 'anthropic') {
          const sysMsg = messages.find(m => m.role === 'system');
          const msgs = messages.filter(m => m.role !== 'system').map(m => ({ role: m.role, content: String(m.content || '') }));
          const res = await fetch(PROVIDERS.anthropic.url, {
            method: 'POST',
            headers: {
              'x-api-key': key,
              'anthropic-version': '2023-06-01',
              'content-type': 'application/json',
              'anthropic-dangerous-direct-browser-access': 'true'
            },
            body: JSON.stringify({ model: modelName, max_tokens: 4096, system: sysMsg?.content || '', messages: msgs, temperature })
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error?.message || `Anthropic HTTP ${res.status}`);
          const rawOut = data.content?.map(c => c.text).join('') || '';
          const parsed = parseThinking(rawOut);
          return { text: parsed.text, thought: parsed.thought, toolCalls: [], rawMsg: { role: 'assistant', content: parsed.text } };
        }

        const epUrl = PROVIDERS[prov]?.url;
        if (!epUrl) throw new Error(`Неизвестный провайдер ${prov}`);

        const headers = { 'Authorization': `Bearer ${key}`, 'Content-Type': 'application/json' };
        if (prov === 'or') {
          headers['HTTP-Referer'] = window.location.origin;
          headers['X-Title'] = 'Omniverse Studio';
        }

        const payload = { model: modelName, messages, temperature };
        if (toolsSpec && toolsSpec.length && !['samba', 'perplexity', 'cohere'].includes(prov)) {
          payload.tools = toolsSpec;
          payload.tool_choice = 'auto';
        }

        const res = await fetch(epUrl, { method: 'POST', headers, body: JSON.stringify(payload) });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error?.message || `${prov} HTTP ${res.status}`);

        const msg = data.choices?.[0]?.message || {};
        const parsed = parseThinking(msg.content || '');
        const reasoning = msg.reasoning_content || parsed.thought;
        return {
          text: parsed.text,
          thought: reasoning,
          toolCalls: msg.tool_calls || [],
          rawMsg: msg
        };
      } catch (err) {
        lastKeyErr = err;
      }
    }
    throw lastKeyErr || new Error(`Ошибка провайдера ${prov}`);
  }

  /* ---------- Многошаговый агентный цикл с визуализацией шагов как у Qwen ---------- */
  async function generateAgentic(messages, mode, toolsSpec, temperature, onStep) {
    const lastUserText = messages[messages.length - 1]?.content || '';
    const cmd = detectCommand(lastUserText);
    const activeTools = (cmd?.forceTools || mode === 'canon' || mode === 'draft') ? toolsSpec : [];

    if (cmd) {
      if (onStep) onStep({ type: 'cmd', text: cmd.badge });
      messages[0].content += `\n\n=== АКТИВНАЯ ДИРЕКТИВА ===\n${cmd.directive}`;
    }

    let candidates = [];
    if (AI.selected !== 'auto') {
      candidates.push({ id: AI.selected, label: AI.selected });
    }
    pickCandidates(cmd?.forceMode || mode, lastUserText, cmd?.role).forEach(c => {
      if (!candidates.some(x => x.id === c.id)) candidates.push(c);
    });

    if (!candidates.length) {
      throw new Error('Нет активных ключей ИИ! Нажмите «+ Добавить ключ» во вкладке «⚙️ Ключи».');
    }

    let chosenCand = null;
    let firstOut = null;
    const errors = [];

    for (const cand of candidates) {
      try {
        if (onStep) onStep({ type: 'status', text: `Подключаю модель ${cand.label}…` });
        firstOut = await callSingleModel(cand.id, messages, activeTools, temperature);
        chosenCand = cand;
        break;
      } catch (e) {
        errors.push(`${cand.label}: ${e.message}`);
      }
    }

    if (!firstOut || !chosenCand) {
      throw new Error('Ошибки моделей:\n' + errors.join('\n'));
    }

    let currentOut = firstOut;
    const loopMsgs = [...messages];
    let stepCount = 0;

    while (currentOut.toolCalls && currentOut.toolCalls.length && stepCount < 6) {
      stepCount++;
      if (currentOut.thought && onStep) {
        onStep({ type: 'think', text: currentOut.thought });
      }
      loopMsgs.push(currentOut.rawMsg);

      for (const tc of currentOut.toolCalls) {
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

      if (onStep) onStep({ type: 'status', text: `Анализирую результаты шага ${stepCount}…` });
      currentOut = await callSingleModel(chosenCand.id, loopMsgs, activeTools, temperature);
    }

    if (currentOut.thought && onStep) {
      onStep({ type: 'think', text: currentOut.thought });
    }

    return {
      text: currentOut.text || 'Готово.',
      usedModel: chosenCand.label,
      cmdBadge: cmd?.badge || null,
      didWrite: stepCount > 0
    };
  }

  window.PROVIDERS = PROVIDERS;
  window.AI = AI;
  window.aiRouter = { generateAgentic, detectCommand, getAvailableModels };
})();
