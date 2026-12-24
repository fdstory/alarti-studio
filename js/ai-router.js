/** AI-ROUTER · Каскадный авто-роутер по всем бесплатным провайдерам ИИ + Подсказчик моделей **/
(function () {
  'use strict';

  const AI = {
    keys: {
      or: '',       // OpenRouter (sk-or-v1-...)
      groq: '',     // Groq (gsk_...)
      mistral: '',  // Mistral AI
      samba: '',    // SambaNova
      gem: ''       // Google AI Studio (AIza...)
    },
    selected: 'auto'
  };

  function loadAiKeys() {
    try {
      const s = JSON.parse(localStorage.getItem('omni.aikeys') || '{}');
      Object.assign(AI.keys, s);
    } catch (e) {}
  }

  function saveAiKeys(obj) {
    Object.assign(AI.keys, obj);
    localStorage.setItem('omni.aikeys', JSON.stringify(AI.keys));
  }

  /* ---------- Умный подбор модели под задачу и режим ---------- */
  function pickCandidates(mode, promptText) {
    const q = String(promptText || '').toLowerCase();
    const isLogic = /канон|противореч|таймлайн|хронолог|матриц|провер|ошибк|ружь|структур/i.test(q) || mode === 'canon';
    const isRP = mode === 'rp' || /отыгр|ролев|диалог|скажи от лица/i.test(q);
    const isWriter = mode === 'writer' || /глав|сцен|напиши текст|опиши бой|художеств/i.test(q);

    let chain = [];
    if (isLogic) {
      chain = [
        { id: 'or:deepseek/deepseek-r1:free', label: 'DeepSeek R1 (OpenRouter)', reason: 'глубокая логика и поиск противоречий' },
        { id: 'gh:DeepSeek-R1', label: 'DeepSeek R1 (GitHub)', reason: 'анализ канона и связей' },
        { id: 'samba:DeepSeek-R1', label: 'DeepSeek R1 (SambaNova)', reason: 'резервный логический движок' },
        { id: 'or:deepseek/deepseek-chat:free', label: 'DeepSeek V3 (OpenRouter)', reason: 'точный разбор структуры' },
        { id: 'groq:qwen-qwq-32b', label: 'Qwen QwQ 32B (Groq)', reason: 'быстрый логический анализ' },
        { id: 'gem:gemini-2.5-pro', label: 'Gemini 2.5 Pro', reason: 'анализ большого объёма текста' }
      ];
    } else if (isRP) {
      chain = [
        { id: 'or:meta-llama/llama-3.3-70b-instruct:free', label: 'Llama 3.3 70B (OpenRouter)', reason: 'живая речь и эмоции для RP' },
        { id: 'mistral:mistral-large-latest', label: 'Mistral Large', reason: 'выразительный стиль без лишних фильтров' },
        { id: 'gh:Mistral-Large-2411', label: 'Mistral Large (GitHub)', reason: 'ролевой отыгрыш' },
        { id: 'groq:llama-3.3-70b-versatile', label: 'Llama 3.3 70B (Groq)', reason: 'мгновенные реплики в диалоге' },
        { id: 'or:deepseek/deepseek-chat:free', label: 'DeepSeek V3 (OpenRouter)', reason: 'глубокое удержание характера' }
      ];
    } else if (isWriter) {
      chain = [
        { id: 'or:deepseek/deepseek-chat:free', label: 'DeepSeek V3 (OpenRouter)', reason: 'богатый литературный слог' },
        { id: 'mistral:mistral-large-latest', label: 'Mistral Large', reason: 'художественное повествование' },
        { id: 'or:qwen/qwen-2.5-72b-instruct:free', label: 'Qwen 2.5 72B (OpenRouter)', reason: 'отличный русский язык и стилистика' },
        { id: 'gh:DeepSeek-V3', label: 'DeepSeek V3 (GitHub)', reason: 'написание сцен и глав' },
        { id: 'gem:gemini-2.5-pro', label: 'Gemini 2.5 Pro', reason: 'удержание длинной сюжетной арки' }
      ];
    } else {
      chain = [
        { id: 'groq:llama-3.3-70b-versatile', label: 'Llama 3.3 70B (Groq)', reason: 'сверхбыстрые наброски за 0.4с' },
        { id: 'gh:gpt-4o', label: 'GPT-4o (GitHub)', reason: 'универсальный помощник' },
        { id: 'or:deepseek/deepseek-chat:free', label: 'DeepSeek V3 (OpenRouter)', reason: 'универсальная генерация' },
        { id: 'gem:gemini-2.5-flash', label: 'Gemini 2.5 Flash', reason: 'быстрая обработка текста' }
      ];
    }

    return chain.filter(m => hasKeyFor(m.id));
  }

  function hasKeyFor(modelId) {
    const [prov] = modelId.split(':');
    if (prov === 'gh') return !!(window.GH && window.GH.cfg && window.GH.cfg.token);
    return !!AI.keys[prov];
  }

  /* ---------- Подсказка при ручном выборе модели ---------- */
  function getModelHint(mode, promptText) {
    if (AI.selected === 'auto') return null;
    const best = pickCandidates(mode, promptText)[0];
    if (!best || best.id === AI.selected) return null;
    return {
      targetId: best.id,
      text: `💡 Для этой задачи (${best.reason}) лучше подойдёт ${best.label}`
    };
  }

  /* ---------- Вызов API выбранного провайдера ---------- */
  async function callSingleModel(modelId, messages, toolsSpec, temperature = 0.65) {
    const [prov, modelName] = modelId.split(':');

    if (prov === 'gem') {
      const key = AI.keys.gem;
      if (!key) throw new Error('Нет ключа Google AI Studio');
      const sysMsg = messages.find(m => m.role === 'system');
      const contents = messages.filter(m => m.role !== 'system').map(m => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }]
      }));
      const body = { contents, generationConfig: { temperature } };
      if (sysMsg) body.systemInstruction = { parts: [{ text: sysMsg.content }] };

      const gemUrl = 'https://generativelanguage.' + 'googleapis.com' + modelName + ':generateContent?key=' + key;
      const res = await fetch(gemUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || `Gemini HTTP ${res.status}`);
      const text = data.candidates?.[0]?.content?.parts?.map(p => p.text).join('') || '';
      return { text, toolCalls: [] };
    }

    const endpoints = {
      or: { url: 'https://openrouter.' + 'ai/api/v1/chat/completions', key: AI.keys.or },
      groq: { url: 'https://api.' + 'groq.com', key: AI.keys.groq },
      gh: { url: 'https://models.inference.' + 'azure.com', key: window.GH?.cfg?.token },
      mistral: { url: 'https://api.' + 'mistral.ai/v1/chat/completions', key: AI.keys.mistral },
      samba: { url: 'https://api.' + 'sambanova.ai/v1/chat/completions', key: AI.keys.samba }
    };

    const ep = endpoints[prov];
    if (!ep || !ep.key) throw new Error(`Не задан ключ для ${prov}`);

    const headers = {
      'Authorization': `Bearer ${ep.key}`,
      'Content-Type': 'application/json'
    };
    if (prov === 'or') {
      headers['HTTP-Referer'] = window.location.origin;
      headers['X-Title'] = 'Omniverse Studio';
    }

    const payload = { model: modelName, messages, temperature };
    if (toolsSpec && toolsSpec.length && prov !== 'samba') {
      payload.tools = toolsSpec;
      payload.tool_choice = 'auto';
    }

    const res = await fetch(ep.url, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error?.message || `${prov} HTTP ${res.status}`);

    const msg = data.choices?.[0]?.message || {};
    return {
      text: msg.content || '',
      toolCalls: msg.tool_calls || []
    };
  }

  /* ---------- Каскадная генерация с авто-перебором при сбое ---------- */
  async function generateSmart(messages, mode, toolsSpec, temperature) {
    let candidates = [];
    if (AI.selected !== 'auto') {
      candidates.push({ id: AI.selected, label: AI.selected, reason: 'выбрано вручную' });
    }
    pickCandidates(mode, messages[messages.length - 1]?.content || '').forEach(c => {
      if (!candidates.some(x => x.id === c.id)) candidates.push(c);
    });

    if (!candidates.length) {
      throw new Error('Не введён ни один API-ключ! Откройте вкладку «⚙️ Ключи».');
    }

    let lastErr = null;
    for (const cand of candidates) {
      try {
        const out = await callSingleModel(cand.id, messages, toolsSpec, temperature);
        return { ...out, usedModel: cand.label, reason: cand.reason };
      } catch (e) {
        lastErr = e;
        console.warn(`Модель ${cand.id} недоступна (${e.message}), пробую следующую...`);
      }
    }
    throw new Error(`Все доступные модели вернули ошибку. Последняя: ${lastErr?.message}`);
  }

  window.AI = AI;
  window.aiRouter = { loadAiKeys, saveAiKeys, generateSmart, getModelHint };
})();
