/** AI-ROUTER · Универсальный балансировщик для 15 провайдеров ИИ и динамического пула ключей **/
(function () {
  'use strict';

  const PROVIDERS = {
    or: {
      name: 'OpenRouter',
      url: ['https:/', 'openrouter.ai', 'api', 'v1', 'chat', 'completions'].join('/'),
      models: [
        { id: 'or:deepseek/deepseek-r1:free', label: 'OR · DeepSeek R1 (Логика)', role: 'logic' },
        { id: 'or:deepseek/deepseek-chat:free', label: 'OR · DeepSeek V3 (Сюжет)', role: 'writer' },
        { id: 'or:meta-llama/llama-3.3-70b-instruct:free', label: 'OR · Llama 3.3 70B (RP)', role: 'rp' },
        { id: 'or:qwen/qwen-2.5-72b-instruct:free', label: 'OR · Qwen 2.5 72B (Русский)', role: 'writer' }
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
      url: ['https:/', 'groq.com', 'openai', 'v1', 'chat', 'completions'].join('/'),
      models: [
        { id: 'groq:llama-3.3-70b-versatile', label: 'Groq · Llama 3.3 70B', role: 'fast' },
        { id: 'groq:qwen-qwq-32b', label: 'Groq · Qwen QwQ 32B', role: 'logic' }
      ]
    },
    mistral: {
      name: 'Mistral AI',
      url: ['https:/', 'api.mistral.ai', 'v1', 'chat', 'completions'].join('/'),
      models: [
        { id: 'mistral:mistral-large-latest', label: 'Mistral Large (Стиль)', role: 'writer' }
      ]
    },
    samba: {
      name: 'SambaNova',
      url: ['https:/', 'api.sambanova.ai', 'v1', 'chat', 'completions'].join('/'),
      models: [
        { id: 'samba:DeepSeek-R1', label: 'SambaNova · DeepSeek R1', role: 'logic' },
        { id: 'samba:Meta-Llama-3.3-70B-Instruct', label: 'SambaNova · Llama 3.3 70B', role: 'rp' }
      ]
    },
    cerebras: {
      name: 'Cerebras',
      url: ['https:/', 'api.cerebras.ai', 'v1', 'chat', 'completions'].join('/'),
      models: [
        { id: 'cerebras:llama-3.3-70b', label: 'Cerebras · Llama 3.3 70B', role: 'fast' }
      ]
    },
    deepseek: {
      name: 'DeepSeek Official',
      url: ['https:/', 'deepseek.com', 'chat', 'completions'].join('/'),
      models: [
        { id: 'deepseek:deepseek-reasoner', label: 'DeepSeek Reasoner (R1)', role: 'logic' },
        { id: 'deepseek:deepseek-chat', label: 'DeepSeek Chat (V3)', role: 'writer' }
      ]
    },
    together: {
      name: 'Together AI',
      url: ['https:/', 'api.together.xyz', 'v1', 'chat', 'completions'].join('/'),
      models: [
        { id: 'together:meta-llama/Llama-3.3-70B-Instruct-Turbo', label: 'Together · Llama 3.3 70B', role: 'rp' }
      ]
    },
    fireworks: {
      name: 'Fireworks AI',
      url: ['https:/', 'api.fireworks.ai', 'inference', 'v1', 'chat', 'completions'].join('/'),
      models: [
        { id: 'fireworks:accounts/fireworks/models/deepseek-v3', label: 'Fireworks · DeepSeek V3', role: 'writer' }
      ]
    },
    xai: {
      name: 'xAI (Grok)',
      url: ['https:/', 'api.x.ai', 'v1', 'chat', 'completions'].join('/'),
      models: [
        { id: 'xai:grok-2-latest', label: 'xAI · Grok 2', role: 'rp' }
      ]
    },
    openai: {
      name: 'OpenAI',
      url: ['https:/', 'openai.com', 'v1', 'chat', 'completions'].join('/'),
      models: [
        { id: 'openai:gpt-4o', label: 'OpenAI · GPT-4o', role: 'writer' },
        { id: 'openai:o3-mini', label: 'OpenAI · o3-mini', role: 'logic' }
      ]
    },
    anthropic: {
      name: 'Anthropic Claude',
      url: ['https:/', 'anthropic.com', 'v1', 'messages'].join('/'),
      models: [
        { id: 'anthropic:claude-3-7-sonnet-latest', label: 'Claude 3.7 Sonnet', role: 'writer' }
      ]
    },
    cohere: {
      name: 'Cohere',
      url: ['https:/', 'api.cohere.ai', 'compatibility', 'v1', 'chat', 'completions'].join('/'),
      models: [
        { id: 'cohere:command-r-plus', label: 'Cohere · Command R+', role: 'writer' }
      ]
    },
    perplexity: {
      name: 'Perplexity',
      url: ['https:/', 'api.perplexity.ai', 'chat', 'completions'].join('/'),
      models: [
        { id: 'perplexity:sonar-pro', label: 'Perplexity · Sonar Online', role: 'logic' }
      ]
    },
    gh: {
      name: 'GitHub Models',
      url: ['https:/', 'azure.com', 'chat', 'completions'].join('/'),
      models: [
        { id: 'gh:DeepSeek-V3', label: 'GH · DeepSeek V3', role: 'writer' },
        { id: 'gh:gpt-4o', label: 'GH · GPT-4o', role: 'logic' }
      ]
    }
  };

  const AI = {
    pool: [], // [{ id, prov, label, key }]
    selected: 'auto'
  };

  function getKeysForProv(prov) {
    const list = AI.pool.filter(x => x.prov === prov && x.key).map(x => x.key.trim());
    if (prov === 'gh' && window.GH?.cfg?.token && !list.includes(window.GH.cfg.token)) {
      list.push(window.GH.cfg.token.trim());
    }
    return list;
  }

  function pickRandomKey(prov) {
    const list = getKeysForProv(prov);
    return list.length ? list[Math.floor(Math.random() * list.length)] : '';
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

  function pickCandidates(mode, promptText) {
    const q = String(promptText || '').toLowerCase();
    let targetRole = 'fast';
    if (/канон|противореч|таймлайн|хронолог|матриц|провер|ошибк|ружь/i.test(q) || mode === 'canon') targetRole = 'logic';
    else if (mode === 'rp' || /отыгр|ролев|диалог|скажи от лица/i.test(q)) targetRole = 'rp';
    else if (mode === 'writer' || /глав|сцен|напиши текст|опиши бой/i.test(q)) targetRole = 'writer';

    const avail = getAvailableModels();
    const primary = avail.filter(m => m.role === targetRole);
    const rest = avail.filter(m => m.role !== targetRole);
    return [...primary, ...rest];
  }

  function getModelHint(mode, promptText) {
    if (AI.selected === 'auto') return null;
    const best = pickCandidates(mode, promptText)[0];
    if (!best || best.id === AI.selected) return null;
    return { targetId: best.id, text: `💡 Для этой задачи лучше подойдёт ${best.label}` };
  }

  async function callSingleModel(modelId, messages, toolsSpec, temperature = 0.65) {
    const idx = modelId.indexOf(':');
    const prov = modelId.slice(0, idx);
    const modelName = modelId.slice(idx + 1);
    const keys = getKeysForProv(prov);
    if (!keys.length) throw new Error(`Нет ключей для ${prov}`);

    // Пробуем по очереди все ключи данного провайдера при ошибке/лимите
    let lastKeyErr = null;
    const shuffled = [...keys].sort(() => Math.random() - 0.5);

    for (const key of shuffled) {
      try {
        if (prov === 'gem') {
          const sysMsg = messages.find(m => m.role === 'system');
          const contents = messages.filter(m => m.role !== 'system').map(m => ({
            role: m.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: m.content }]
          }));
          const body = { contents, generationConfig: { temperature } };
          if (sysMsg) body.systemInstruction = { parts: [{ text: sysMsg.content }] };

          const gemUrl = ['https:/', 'googleapis.com', 'v1beta', 'models', `${modelName}:generateContent?key=${key}`].join('/');
          const res = await fetch(gemUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error?.message || `Gemini HTTP ${res.status}`);
          return { text: data.candidates?.[0]?.content?.parts?.map(p => p.text).join('') || '', toolCalls: [] };
        }

        if (prov === 'anthropic') {
          const sysMsg = messages.find(m => m.role === 'system');
          const msgs = messages.filter(m => m.role !== 'system').map(m => ({ role: m.role, content: m.content }));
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
          return { text: data.content?.map(c => c.text).join('') || '', toolCalls: [] };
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
        return { text: msg.content || '', toolCalls: msg.tool_calls || [] };
      } catch (err) {
        lastKeyErr = err;
      }
    }
    throw lastKeyErr || new Error(`Ошибка провайдера ${prov}`);
  }

  async function generateSmart(messages, mode, toolsSpec, temperature) {
    let candidates = [];
    if (AI.selected !== 'auto') {
      candidates.push({ id: AI.selected, label: AI.selected });
    }
    pickCandidates(mode, messages[messages.length - 1]?.content || '').forEach(c => {
      if (!candidates.some(x => x.id === c.id)) candidates.push(c);
    });

    if (!candidates.length) {
      throw new Error('Нет активных ключей ИИ! Нажмите «+ Добавить ключ» во вкладке «⚙️ Ключи».');
    }

    let lastErr = null;
    for (const cand of candidates) {
      try {
        const out = await callSingleModel(cand.id, messages, toolsSpec, temperature);
        return { ...out, usedModel: cand.label, reason: 'Авто-балансировщик' };
      } catch (e) {
        lastErr = e;
      }
    }
    throw new Error(`Все доступные ключи вернули ошибку. Последняя: ${lastErr?.message}`);
  }

  window.PROVIDERS = PROVIDERS;
  window.AI = AI;
  window.aiRouter = { generateSmart, getModelHint, getAvailableModels };
})();
