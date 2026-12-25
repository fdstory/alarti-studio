/** VAULT-LOCK · Криптографическая защита ключей и экран блокировки по Мастер-паролю (AES-GCM) **/
(function () {
  'use strict';

  const STORAGE_KEY = 'omni.encrypted_vault';
  const CHECK_TEXT = 'OMNIVERSE_UNLOCKED_OK';
  let masterPass = '';

  async function deriveKey(password, salt) {
    const enc = new TextEncoder();
    const keyMaterial = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
      keyMaterial,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  async function encryptData(obj, password) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveKey(password, salt);
    const payload = JSON.stringify({ check: CHECK_TEXT, data: obj });
    const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(payload));

    const toB64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
    return JSON.stringify({ s: toB64(salt), iv: toB64(iv), c: toB64(cipher) });
  }

  async function decryptData(packedStr, password) {
    const { s, iv, c } = JSON.parse(packedStr);
    const fromB64 = str => Uint8Array.from(atob(str), ch => ch.charCodeAt(0));
    const key = await deriveKey(password, fromB64(s));
    const plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(iv) }, key, fromB64(c));
    const parsed = JSON.parse(new TextDecoder().decode(plainBuf));
    if (parsed.check !== CHECK_TEXT) throw new Error('Неверный пароль');
    return parsed.data;
  }

  async function saveEncryptedVault() {
    if (!masterPass) return;
    const rawVault = {
      cfg: JSON.parse(localStorage.getItem('omni.cfg') || '{}'),
      pools: JSON.parse(localStorage.getItem('omni.keypools') || '{}')
    };
    const packed = await encryptData(rawVault, masterPass);
    localStorage.setItem(STORAGE_KEY, packed);
    localStorage.removeItem('omni.cfg');
    localStorage.removeItem('omni.keypools');
  }

  function showLockScreen() {
    const existing = localStorage.getItem(STORAGE_KEY);
    const isFirstTime = !existing;

    const overlay = document.createElement('div');
    overlay.id = 'omniLockScreen';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#09090b;display:flex;align-items:center;justify-content:center;padding:20px;font-family:Inter,sans-serif;color:#ececef;';

    overlay.innerHTML = `
      <div style="width:100%;max-width:380px;background:#141418;border:1px solid #2a2a33;border-radius:16px;padding:28px;text-align:center;box-shadow:0 20px 50px rgba(0,0,0,.7)">
        <div style="width:48px;height:48px;margin:0 auto 14px;border-radius:12px;background:linear-gradient(135deg,#7c5cfc,#a78bfa);display:grid;place-items:center;font-size:22px;font-weight:700;color:#fff">🔐</div>
        <h2 style="font-size:19px;margin-bottom:6px">${isFirstTime ? 'Создайте Мастер-пароль' : 'Omniverse Studio заблокирована'}</h2>
        <p style="font-size:12.5px;color:#a1a1aa;margin-bottom:18px;line-height:1.5">
          ${isFirstTime
            ? 'Придумайте пароль для шифрования ваших 8 ключей и токена GitHub (AES-256).'
            : 'Введите ваш Мастер-пароль, чтобы расшифровать ключи и открыть базу.'}
        </p>
        <input id="lockPassInput" type="password" placeholder="Введите пароль…" style="width:100%;background:#0d0d0f;border:1px solid #383844;border-radius:10px;padding:11px 14px;color:#fff;font-size:14px;margin-bottom:10px;outline:none">
        <div id="lockErr" style="color:#ef4444;font-size:12px;min-height:18px;margin-bottom:8px"></div>
        <button id="lockSubmitBtn" style="width:100%;padding:11px;border-radius:10px;background:#7c5cfc;color:#fff;font-weight:600;font-size:14px;cursor:pointer;border:none">
          ${isFirstTime ? 'Установить пароль и войти' : 'Разблокировать студию'}
        </button>
        ${!isFirstTime ? `<button id="lockResetBtn" style="margin-top:14px;background:none;border:none;color:#71717a;font-size:11.5px;cursor:pointer;text-decoration:underline">Забыли пароль? Сбросить локальный сейф</button>` : ''}
      </div>
    `;

    document.body.appendChild(overlay);
    const inp = document.getElementById('lockPassInput');
    const errBox = document.getElementById('lockErr');
    inp.focus();

    async function handleUnlock() {
      const pwd = inp.value.trim();
      if (pwd.length < 4) {
        errBox.textContent = 'Пароль должен быть не короче 4 символов';
        return;
      }
      try {
        if (isFirstTime) {
          masterPass = pwd;
          await saveEncryptedVault();
          overlay.remove();
          window.dispatchEvent(new Event('omni-unlocked'));
        } else {
          const decrypted = await decryptData(existing, pwd);
          masterPass = pwd;
          if (decrypted.cfg) localStorage.setItem('omni.cfg', JSON.stringify(decrypted.cfg));
          if (decrypted.pools) localStorage.setItem('omni.keypools', JSON.stringify(decrypted.pools));
          overlay.remove();
          window.dispatchEvent(new Event('omni-unlocked'));
          setTimeout(() => {
            localStorage.removeItem('omni.cfg');
            localStorage.removeItem('omni.keypools');
          }, 2000);
        }
      } catch (e) {
        errBox.textContent = '❌ Неверный пароль. Попробуйте ещё раз.';
        inp.value = '';
        inp.focus();
      }
    }

    document.getElementById('lockSubmitBtn').onclick = handleUnlock;
    inp.onkeydown = e => { if (e.key === 'Enter') handleUnlock(); };

    const resetBtn = document.getElementById('lockResetBtn');
    if (resetBtn) {
      resetBtn.onclick = () => {
        if (confirm('Удалить зашифрованные ключи из этого браузера? Вам нужно будет ввести их заново или загрузить из omni-keys.json.')) {
          localStorage.removeItem(STORAGE_KEY);
          localStorage.removeItem('omni.cfg');
          localStorage.removeItem('omni.keypools');
          location.reload();
        }
      };
    }
  }

  window.vaultLock = {
    saveEncryptedVault,
    lockNow: () => {
      localStorage.removeItem('omni.cfg');
      localStorage.removeItem('omni.keypools');
      location.reload();
    }
  };

  window.addEventListener('DOMContentLoaded', showLockScreen);
})();
