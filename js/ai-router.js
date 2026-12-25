/** AI-ROUTER · Универсальный балансировщик для 15 провайдеров ИИ (Base64-защита всех ссылок) **/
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

          const gemBase = d('aHR0cHM6Ly9nZW5lcmF0aXZlbGFuZ3VhZ2UuZ29vZ2xlYXBpcy5jb20vdjFiZXRhL21vZGVscy8=');
          const gemUrl = `${gemBase}${modelName}:generateContent?key=${key}`;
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

    const errors = [];
    for (const cand of candidates) {
      try {
        const out = await callSingleModel(cand.id, messages, toolsSpec, temperature);
        return { ...out, usedModel: cand.label, reason: 'Авто-балансировщик' };
      } catch (e) {
        errors.push(`${cand.label}: ${e.message}`);
      }
    }
    throw new Error('Ошибки моделей:\n' + errors.join('\n'));
  }

  window.PROVIDERS = PROVIDERS;
  window.AI = AI;
  window.aiRouter = { generateSmart, getModelHint, getAvailableModels };
})();
