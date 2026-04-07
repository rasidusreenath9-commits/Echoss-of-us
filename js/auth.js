/**
 * auth.js — Authentication Logic
 * Handles Google sign-in (simulated), ID/password login, registration, and sessions.
 */

const Auth = (() => {

  /* ── Helpers ── */
  /** Generate a random 8-digit numeric ID */
  const genId = () => String(Math.floor(10000000 + Math.random() * 90000000));

  /** Simple hash (not cryptographic — demo only) */
  const hashPwd = async (pwd) => {
    if (window.crypto?.subtle) {
      const enc = new TextEncoder();
      const buf = await crypto.subtle.digest('SHA-256', enc.encode(pwd));
      return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2,'0')).join('');
    }
    // Fallback: plain (demo only)
    return pwd;
  };

  /** Validate 8-digit numeric ID */
  const validateId = (id) => /^\d{8}$/.test(id.replace(/\s/g, ''));

  /** Strip spaces from ID input */
  const cleanId = (id) => id.replace(/\s/g, '');

  /* ── Google Sign In (Simulated) ── */
  const signInWithGoogle = async () => {
    // Simulate OAuth: generate a Google-style account
    const googleId = genId();
    const names = ['Alex Johnson', 'Jordan Smith', 'Taylor Brown', 'Morgan Davis', 'Casey Wilson'];
    const name = names[Math.floor(Math.random() * names.length)];

    // Check if this demo Google ID exists
    let user = Store.getUser(googleId);
    if (!user) {
      const { user: newUser, error } = Store.createUser({
        id: googleId, name, password: 'google_oauth_bypass', isGoogle: true,
      });
      if (error) return { error };
      user = newUser;
    }

    Store.setCurrentUser(user);
    Store.setOnline(user.id, true);
    return { user };
  };

  /* ── ID / Password Login ── */
  const signIn = async (rawId, password) => {
    const id = cleanId(rawId);
    if (!validateId(id)) return { error: 'Enter a valid 8-digit ID' };
    if (!password) return { error: 'Password is required' };

    const user = Store.getUser(id);
    if (!user) return { error: 'No account found with this ID' };

    const hash = await hashPwd(password);
    if (user.password !== hash && user.password !== password) {
      return { error: 'Incorrect password' };
    }

    Store.setCurrentUser(user);
    Store.setOnline(user.id, true);
    return { user };
  };

  /* ── Registration ── */
  const register = async (rawId, name, password, confirmPassword) => {
    const id = cleanId(rawId);
    if (!validateId(id))         return { error: 'ID must be exactly 8 digits' };
    if (!name?.trim())           return { error: 'Display name is required' };
    if (password.length < 6)     return { error: 'Password must be at least 6 characters' };
    if (password !== confirmPassword) return { error: 'Passwords do not match' };

    const existing = Store.getUser(id);
    if (existing) return { error: 'This ID is already taken — choose another' };

    const hash = await hashPwd(password);
    const { user, error } = Store.createUser({ id, name: name.trim(), password: hash });
    if (error) return { error };

    Store.setCurrentUser(user);
    Store.setOnline(user.id, true);
    return { user };
  };

  /* ── Sign Out ── */
  const signOut = () => {
    const user = Store.getCurrentUser();
    if (user) {
      Store.setOnline(user.id, false);
      Store.clearCurrentUser();
    }
    window.location.href = 'index.html';
  };

  /* ── Session Check ── */
  const getSession = () => Store.getCurrentUser();

  /* ── Password Strength ── */
  const passwordStrength = (pwd) => {
    if (!pwd || pwd.length < 4) return 'weak';
    if (pwd.length >= 8 && /[A-Z]/.test(pwd) && /[0-9]/.test(pwd)) return 'strong';
    if (pwd.length >= 6) return 'medium';
    return 'weak';
  };

  return { signInWithGoogle, signIn, register, signOut, getSession, passwordStrength, validateId, cleanId, genId };
})();


/* ══════════════════════════════════════════════════
   AUTH PAGE CONTROLLER (index.html)
   ══════════════════════════════════════════════════ */

if (document.getElementById('auth-page')) {
  (() => {
    /* Seed demo data on first load */
    Store.seedDemo();

    /* Apply saved theme */
    const savedUser = Store.getCurrentUser();
    if (savedUser?.settings?.darkMode) document.documentElement.setAttribute('data-theme', 'dark');

    /* If already logged in, redirect */
    if (Auth.getSession()) {
      window.location.href = 'app.html';
      return;
    }

    /* ── Element refs ── */
    const loginPanel    = document.getElementById('panel-login');
    const registerPanel = document.getElementById('panel-register');
    const forgotPanel   = document.getElementById('panel-forgot');

    const showPanel = (name) => {
      [loginPanel, registerPanel, forgotPanel].forEach(p => p?.classList.remove('active'));
      document.getElementById(`panel-${name}`)?.classList.add('active');
    };

    /* ── Toast helper ── */
    const toast = (msg, type = 'error') => UI.toast(msg, type);

    /* ── Google Sign In ── */
    document.getElementById('btn-google')?.addEventListener('click', async () => {
      const btn = document.getElementById('btn-google');
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner" style="width:18px;height:18px;border-width:2px"></span> Signing in…';
      await new Promise(r => setTimeout(r, 1200)); // simulate OAuth delay
      const { user, error } = await Auth.signInWithGoogle();
      if (error) { toast(error); btn.disabled = false; btn.innerHTML = '<span class="google-logo"></span> Sign in with Google'; return; }
      toast(`Welcome, ${user.name}! 🎉`, 'success');
      setTimeout(() => window.location.href = 'app.html', 600);
    });

    /* ── Login Form ── */
    document.getElementById('btn-login')?.addEventListener('click', async () => {
      const id  = document.getElementById('login-id')?.value || '';
      const pwd = document.getElementById('login-pwd')?.value || '';
      const btn = document.getElementById('btn-login');
      btn.textContent = 'Signing in…';
      btn.disabled = true;
      const { user, error } = await Auth.signIn(id, pwd);
      btn.textContent = 'Sign in with ID & Password';
      btn.disabled = false;
      if (error) { showError('login-error', error); return; }
      clearError('login-error');
      toast(`Welcome back, ${user.name}! 👋`, 'success');
      setTimeout(() => window.location.href = 'app.html', 600);
    });

    /* ── Register Form ── */
    document.getElementById('btn-register')?.addEventListener('click', async () => {
      const id    = document.getElementById('reg-id')?.value || '';
      const name  = document.getElementById('reg-name')?.value || '';
      const pwd   = document.getElementById('reg-pwd')?.value || '';
      const cpwd  = document.getElementById('reg-cpwd')?.value || '';
      const btn   = document.getElementById('btn-register');
      btn.textContent = 'Creating account…';
      btn.disabled = true;
      const { user, error } = await Auth.register(id, name, pwd, cpwd);
      btn.textContent = 'Create Account';
      btn.disabled = false;
      if (error) { showError('reg-error', error); return; }
      clearError('reg-error');
      toast(`Account created! Welcome, ${user.name} 🎉`, 'success');
      setTimeout(() => window.location.href = 'app.html', 700);
    });

    /* Password strength meter */
    document.getElementById('reg-pwd')?.addEventListener('input', (e) => {
      const strength = Auth.passwordStrength(e.target.value);
      const fill = document.getElementById('strength-fill');
      if (fill) { fill.className = `strength-fill ${strength}`; }
    });

    /* ── Panel switches ── */
    document.getElementById('link-register')?.addEventListener('click', () => showPanel('register'));
    document.getElementById('link-login')?.addEventListener('click', () => showPanel('login'));
    document.getElementById('link-forgot')?.addEventListener('click', () => showPanel('forgot'));
    document.getElementById('forgot-back')?.addEventListener('click', () => showPanel('login'));

    /* ── Forgot password (demo: just shows credentials if ID exists) ── */
    document.getElementById('btn-forgot')?.addEventListener('click', () => {
      const id = Auth.cleanId(document.getElementById('forgot-id')?.value || '');
      const user = Store.getUser(id);
      if (!user) { showError('forgot-error', 'No account found with this ID'); return; }
      clearError('forgot-error');
      toast('Contact your account recovery option (demo mode — check seeded passwords)', 'info');
    });

    /* ── ID input formatting (0000 0000) ── */
    const formatIdInput = (input) => {
      input?.addEventListener('input', (e) => {
        let v = e.target.value.replace(/\D/g, '').slice(0, 8);
        if (v.length > 4) v = v.slice(0,4) + ' ' + v.slice(4);
        e.target.value = v;
      });
    };
    formatIdInput(document.getElementById('login-id'));
    formatIdInput(document.getElementById('reg-id'));
    formatIdInput(document.getElementById('forgot-id'));

    /* ── Password show/hide ── */
    document.querySelectorAll('.pass-toggle').forEach(btn => {
      btn.addEventListener('click', () => {
        const input = btn.previousElementSibling;
        if (!input) return;
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        btn.textContent = show ? '🙈' : '👁';
      });
    });

    /* ── Enter key submit ── */
    document.getElementById('login-pwd')?.addEventListener('keydown', e => { if (e.key === 'Enter') document.getElementById('btn-login')?.click(); });
    document.getElementById('reg-cpwd')?.addEventListener('keydown', e => { if (e.key === 'Enter') document.getElementById('btn-register')?.click(); });

    /* Helpers */
    function showError(id, msg) {
      const el = document.getElementById(id);
      if (el) { el.textContent = msg; el.classList.remove('hidden'); }
    }
    function clearError(id) {
      const el = document.getElementById(id);
      if (el) { el.textContent = ''; el.classList.add('hidden'); }
    }
  })();
}
