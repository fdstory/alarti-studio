/** VAULT-LOCK · v3.0: Шифрование AES-GCM + Сессионная разблокировка + Сохранение ролевых привязок **/
(function () {
  'use strict';

  const STORE_KEY = 'omni.encrypted_vault_v1';
  const SESS_PASS = 'omni.session_pass_v1';
  let activePass = '';

  const enc = new TextEncoder();
  const dec = new TextDecoder();

  async function deriveKey(password, salt) {
    const baseKey = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  async function encryptObj(obj, password) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveKey(password, salt);
    const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj)));
    return JSON.stringify({
      salt: btoa(String.fromCharCode(...salt)),
      iv: btoa(String.fromCharCode(...iv)),
      data: btoa(String.fromCharCode(...new Uint8Array(cipher)))
    });
  }

  async function decryptObj(rawJson, password) {
    const parsed = JSON.parse(rawJson);
    const salt = Uint8Array.from(atob(parsed.salt), c => c.charCodeAt(0));
    const iv = Uint8Array.from(atob(parsed.iv), c => c.charCodeAt(0));
    const data = Uint8Array.from(atob(parsed.data), c => c.charCodeAt(0));
    const key = await deriveKey(password, salt);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data);
    return JSON.parse(dec.decode(plain));
  }

  async function saveEncryptedVault() {
    if (!activePass) return;
    const bundle = {
      gh_repo: localStorage.getItem('omni.gh_repo') || '',
      gh_token: localStorage.getItem('omni.gh_token') || '',
      gh_branch: localStorage.getItem('omni.gh_branch') || 'main',
      keypool_list: localStorage.getItem('omni.keypool_list') || '[]',
      role_models: localStorage.getItem('omni.role_models') || '{}'
    };
    const encStr = await encryptObj(bundle, activePass);
    localStorage.setItem(STORE_KEY, encStr);
  }

  async function tryUnlockWithPassword(pass) {
    const saved = localStorage.getItem(STORE_KEY);
    if (!saved) {
      activePass = pass;
      sessionStorage.setItem(SESS_PASS, pass);
      await saveEncryptedVault();
      return true;
    }
    const bundle = await decryptObj(saved, pass);
    if (bundle.gh_repo) localStorage.setItem('omni.gh_repo', bundle.gh_repo);
    if (bundle.gh_token) localStorage.setItem('omni.gh_token', bundle.gh_token);
    if (bundle.gh_branch) localStorage.setItem('omni.gh_branch', bundle.gh_branch);
    if (bundle.keypool_list) localStorage.setItem('omni.keypool_list', bundle.keypool_list);
    if (bundle.role_models) localStorage.setItem('omni.role_models', bundle.role_models);
    activePass = pass;
    sessionStorage.setItem(SESS_PASS, pass);
    return true;
  }

  function showLockScreen() {
    if (document.getElementById('omniLockOverlay')) return;
    const hasVault = !!localStorage.getItem(STORE_KEY);
    const ov = document.createElement('div');
    ov.id = 'omniLockOverlay';
    ov.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#0d0d0f;display:flex;align-items:center;justify-content:center;padding:16px;font-family:Inter,sans-serif;color:#ececef';
    ov.innerHTML = `
      <div style="width:100%;max-width:380px;background:#141418;border:1px solid #2a2a33;border-radius:16px;padding:24px;box-shadow:0 20px 50px rgba(0,0,0,.7)">
        <div style="width:42px;height:42px;border-radius:11px;background:linear-gradient(135deg,#7c5cfc,#a78bfa);display:grid;place-items:center;font-weight:700;font-size:20px;margin-bottom:14px">Ω</div>
        <h2 style="font-size:18px;margin-bottom:6px">${hasVault ? 'Omniverse Studio 3.0' : 'Создайте Мастер-пароль'}</h2>
        <p style="font-size:12.5px;color:#a1a1aa;margin-bottom:14px">${hasVault ? 'Введите ваш Мастер-пароль для доступа к локальному хранилищу и ключам.' : 'Пароль зашифрует ваши API-ключи и токен GitHub в браузере.'}</p>
        <input id="omniPassInp" type="password" placeholder="Введите пароль…" style="width:100%;background:#1c1c22;border:1px solid #383844;border-radius:9px;padding:10px 12px;color:#fff;font-size:14px;outline:none;margin-bottom:10px">
        <div id="omniLockErr" style="color:#ef4444;font-size:12px;margin-bottom:10px;display:none"></div>
        <button id="omniUnlockBtn" style="width:100%;padding:10px;border-radius:9px;background:#7c5cfc;color:#fff;font-weight:600;font-size:14px;cursor:pointer;border:none">${hasVault ? 'Разблокировать' : 'Сохранить пароль и войти'}</button>
      </div>
    `;
    document.body.appendChild(ov);

    const inp = document.getElementById('omniPassInp');
    const btn = document.getElementById('omniUnlockBtn');
    const err = document.getElementById('omniLockErr');
    setTimeout(() => inp.focus(), 50);

    const submit = async () => {
      const p = inp.value.trim();
      if (!p) return;
      btn.disabled = true;
      btn.textContent = 'Проверка…';
      try {
        await tryUnlockWithPassword(p);
        ov.remove();
        window.dispatchEvent(new Event('omni-unlocked'));
      } catch (e) {
        err.style.display = 'block';
        err.textContent = 'Неверный пароль! Попробуйте ещё раз.';
        btn.disabled = false;
        btn.textContent = 'Разблокировать';
      }
    };

    btn.onclick = submit;
    inp.onkeydown = e => { if (e.key === 'Enter') submit(); };
  }

  function lockNow() {
    activePass = '';
    sessionStorage.removeItem(SESS_PASS);
    showLockScreen();
  }

  window.vaultLock = { saveEncryptedVault, lockNow };

  window.addEventListener('DOMContentLoaded', async () => {
    const cachedPass = sessionStorage.getItem(SESS_PASS);
    if (cachedPass) {
      try {
        await tryUnlockWithPassword(cachedPass);
        window.dispatchEvent(new Event('omni-unlocked'));
        return;
      } catch (e) {
        sessionStorage.removeItem(SESS_PASS);
      }
    }
    showLockScreen();
  });
})();
