/**
 * settings.js — Settings & Profile Management
 * Handles display name, profile photo, dark mode, notifications, logout.
 */

const Settings = (() => {

  let currentUser = null;

  const init = (user) => {
    currentUser = user;
    applyTheme(user?.settings?.darkMode || false);
  };

  /* ── Apply dark/light theme ── */
  const applyTheme = (dark) => {
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  };

  /* ── Toggle dark mode ── */
  const toggleDarkMode = (enabled) => {
    applyTheme(enabled);
    if (currentUser) {
      const updated = Store.updateUser(currentUser.id, {
        settings: { ...currentUser.settings, darkMode: enabled },
      });
      currentUser = updated;
      Store.setCurrentUser(updated);
    }
  };

  /* ── Update display name ── */
  const updateDisplayName = (name) => {
    if (!name?.trim() || !currentUser) return { error: 'Name cannot be empty' };
    const updated = Store.updateUser(currentUser.id, { name: name.trim(), settings: { ...currentUser.settings, displayName: name.trim() } });
    currentUser = updated;
    Store.setCurrentUser(updated);
    return { user: updated };
  };

  /* ── Update profile photo ── */
  const updateAvatar = async () => {
    try {
      const base64 = await Media.pickProfilePhoto();
      const updated = Store.updateUser(currentUser.id, { avatar: base64 });
      currentUser = updated;
      Store.setCurrentUser(updated);
      return { user: updated };
    } catch (e) {
      return { error: e.message };
    }
  };

  /* ── Update password ── */
  const updatePassword = async (oldPwd, newPwd, confirmPwd) => {
    if (!currentUser) return { error: 'Not logged in' };
    if (newPwd.length < 6) return { error: 'Password must be at least 6 characters' };
    if (newPwd !== confirmPwd) return { error: 'Passwords do not match' };
    // Verify old password
    const hashOld = await hashPwd(oldPwd);
    if (currentUser.password !== hashOld && currentUser.password !== oldPwd) return { error: 'Current password is incorrect' };
    const hashNew = await hashPwd(newPwd);
    const updated = Store.updateUser(currentUser.id, { password: hashNew });
    currentUser = updated;
    Store.setCurrentUser(updated);
    return { success: true };
  };

  const hashPwd = async (pwd) => {
    if (window.crypto?.subtle) {
      const enc = new TextEncoder();
      const buf = await crypto.subtle.digest('SHA-256', enc.encode(pwd));
      return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2,'0')).join('');
    }
    return pwd;
  };

  /* ── Toggle notifications ── */
  const toggleNotifications = (enabled) => {
    Notifications.setEnabled(enabled);
    if (currentUser) {
      const updated = Store.updateUser(currentUser.id, {
        settings: { ...currentUser.settings, notifications: enabled },
      });
      currentUser = updated;
      Store.setCurrentUser(updated);
    }
  };

  /* ── Render settings panel ── */
  const renderSettingsPanel = (container) => {
    if (!container || !currentUser) return;
    const user = Store.getUser(currentUser.id) || currentUser;
    const darkMode = user.settings?.darkMode || false;
    const notifOn  = user.settings?.notifications !== false;

    container.innerHTML = `
      <div class="settings-view">
        <!-- Header -->
        <div class="settings-header">
          <div style="display:flex;align-items:center;gap:10px">
            <div id="settings-hdr-av"></div>
            <h2 class="settings-title">Settings</h2>
          </div>
          <button class="settings-edit-btn" id="btn-edit-profile" title="Edit Profile">✏️</button>
        </div>

        <!-- Profile Section -->
        <div class="settings-profile">
          <div class="profile-avatar-wrap" id="settings-avatar-wrap">
            <div id="settings-main-av"></div>
            <div class="avatar-edit-badge">📷</div>
          </div>
          <div class="profile-name">${escHtml(user.name)}</div>
          <div class="profile-id">8-digit ID: ${user.id}</div>
          <button class="btn btn-primary btn-edit-profile btn-sm" id="btn-edit-profile-2">Edit Profile</button>
        </div>

        <!-- Account -->
        <div class="settings-group">
          <div class="settings-group-label">Account</div>
          <div class="settings-card">
            <button class="settings-item" id="btn-change-id">
              <div class="settings-item-icon icon-blue">🪪</div>
              <div class="settings-item-text">
                <div class="settings-item-label">Your ID</div>
                <div class="settings-item-sub">${user.id}</div>
              </div>
              <span class="settings-item-arrow">›</span>
            </button>
            <button class="settings-item" id="btn-change-pwd">
              <div class="settings-item-icon icon-blue">🔒</div>
              <div class="settings-item-text">
                <div class="settings-item-label">Update Password</div>
              </div>
              <span class="settings-item-arrow">›</span>
            </button>
          </div>
        </div>

        <!-- Appearance -->
        <div class="settings-group">
          <div class="settings-group-label">Appearance</div>
          <div class="settings-card">
            <div class="settings-item" style="cursor:default">
              <div class="settings-item-icon icon-purple">🌙</div>
              <div class="settings-item-text">
                <div class="settings-item-label">Dark Mode</div>
              </div>
              <label class="toggle">
                <input type="checkbox" id="toggle-dark" ${darkMode ? 'checked' : ''}>
                <span class="toggle-slider"></span>
              </label>
            </div>
          </div>
        </div>

        <!-- Notifications -->
        <div class="settings-group">
          <div class="settings-group-label">Notifications</div>
          <div class="settings-card">
            <div class="settings-item" style="cursor:default">
              <div class="settings-item-icon icon-orange">🔔</div>
              <div class="settings-item-text">
                <div class="settings-item-label">New Messages</div>
              </div>
              <label class="toggle">
                <input type="checkbox" id="toggle-notif" ${notifOn ? 'checked' : ''}>
                <span class="toggle-slider"></span>
              </label>
            </div>
          </div>
        </div>

        <!-- About -->
        <div class="settings-group">
          <div class="settings-group-label">About</div>
          <div class="settings-card">
            <div class="settings-item" style="cursor:default">
              <div class="settings-item-icon icon-gray">ℹ️</div>
              <div class="settings-item-text"><div class="settings-item-label">Version</div></div>
              <span class="settings-item-value">2.4.0</span>
            </div>
            <button class="settings-item" id="btn-privacy">
              <div class="settings-item-icon icon-teal">🔐</div>
              <div class="settings-item-text"><div class="settings-item-label">Privacy Policy</div></div>
              <span class="settings-item-arrow">↗</span>
            </button>
            <button class="settings-item" id="btn-about">
              <div class="settings-item-icon icon-green">💬</div>
              <div class="settings-item-text">
                <div class="settings-item-label">About Connect</div>
                <div class="settings-item-sub">Pure communication, elegantly distilled</div>
              </div>
              <span class="settings-item-arrow">›</span>
            </button>
          </div>
        </div>

        <!-- Logout -->
        <div class="settings-logout-wrap">
          <button class="btn-logout" id="btn-logout">
            <span>↪️</span> Logout
          </button>
        </div>

        <div class="version-badge">
          <span class="version-num">Connect v2.4.0</span>
          <span class="version-made">Made with ❤️</span>
        </div>
      </div>`;

    // Render avatars
    const hdrAv = container.querySelector('#settings-hdr-av');
    const mainAv = container.querySelector('#settings-main-av');
    if (hdrAv) hdrAv.appendChild(UI.makeAvatar(user, 'avatar-sm'));
    if (mainAv) mainAv.appendChild(UI.makeAvatar(user, 'avatar-2xl'));

    // Avatar click → change photo
    container.querySelector('#settings-avatar-wrap')?.addEventListener('click', async () => {
      const { user: updated, error } = await updateAvatar();
      if (error) { UI.toast(error, 'error'); return; }
      UI.toast('Profile photo updated! 📷', 'success');
      renderSettingsPanel(container); // re-render
    });

    // Dark mode toggle
    container.querySelector('#toggle-dark')?.addEventListener('change', (e) => {
      toggleDarkMode(e.target.checked);
      UI.toast(e.target.checked ? '🌙 Dark mode on' : '☀️ Light mode on', 'info');
    });

    // Notifications toggle
    container.querySelector('#toggle-notif')?.addEventListener('change', (e) => {
      toggleNotifications(e.target.checked);
      UI.toast(e.target.checked ? '🔔 Notifications on' : '🔕 Notifications off', 'info');
    });

    // Edit profile
    const openEditProfile = () => {
      const formEl = document.createElement('div');
      formEl.className = 'edit-profile-form';
      formEl.innerHTML = `
        <div style="text-align:center;margin-bottom:8px" id="ep-av-wrap"></div>
        <div>
          <label class="form-label">Display Name</label>
          <input class="input" id="ep-name" type="text" value="${escHtml(user.name)}" placeholder="Your name" />
        </div>
        <div style="font-size:13px;color:var(--text-3);text-align:center">Click avatar above to change photo</div>`;
      formEl.querySelector('#ep-av-wrap').appendChild(UI.makeAvatar(user, 'avatar-xl'));
      const { close } = UI.openModal({
        title: '✏️ Edit Profile',
        body: formEl,
        footer: `<button class="btn btn-ghost btn-sm" id="ep-cancel">Cancel</button>
                 <button class="btn btn-primary btn-sm" id="ep-save">Save</button>`,
      });
      document.getElementById('ep-cancel')?.addEventListener('click', close);
      document.getElementById('ep-save')?.addEventListener('click', () => {
        const name = document.getElementById('ep-name')?.value || '';
        const { error } = updateDisplayName(name);
        if (error) { UI.toast(error, 'error'); return; }
        close();
        UI.toast('Profile updated! ✅', 'success');
        renderSettingsPanel(container);
        document.dispatchEvent(new CustomEvent('settings:profileUpdated'));
      });
    };
    container.querySelector('#btn-edit-profile')?.addEventListener('click', openEditProfile);
    container.querySelector('#btn-edit-profile-2')?.addEventListener('click', openEditProfile);

    // Change password
    container.querySelector('#btn-change-pwd')?.addEventListener('click', () => {
      const formEl = document.createElement('div');
      formEl.style.display = 'flex'; formEl.style.flexDirection = 'column'; formEl.style.gap = '14px';
      formEl.innerHTML = `
        <div><label class="form-label">Current Password</label><input class="input" id="pwd-old" type="password" placeholder="••••••••"/></div>
        <div><label class="form-label">New Password</label><input class="input" id="pwd-new" type="password" placeholder="••••••••"/></div>
        <div><label class="form-label">Confirm New Password</label><input class="input" id="pwd-cfm" type="password" placeholder="••••••••"/></div>
        <div id="pwd-error" class="form-error hidden"></div>`;
      const { close } = UI.openModal({ title: '🔒 Update Password', body: formEl,
        footer: `<button class="btn btn-ghost btn-sm" id="pwd-cancel">Cancel</button><button class="btn btn-primary btn-sm" id="pwd-save">Update</button>` });
      document.getElementById('pwd-cancel')?.addEventListener('click', close);
      document.getElementById('pwd-save')?.addEventListener('click', async () => {
        const old = document.getElementById('pwd-old')?.value || '';
        const nw  = document.getElementById('pwd-new')?.value || '';
        const cfm = document.getElementById('pwd-cfm')?.value || '';
        const { error } = await updatePassword(old, nw, cfm);
        if (error) {
          const errEl = document.getElementById('pwd-error');
          if (errEl) { errEl.textContent = error; errEl.classList.remove('hidden'); }
          return;
        }
        close(); UI.toast('Password updated! 🔒', 'success');
      });
    });

    // Your ID info
    container.querySelector('#btn-change-id')?.addEventListener('click', () => {
      UI.openModal({ title: '🪪 Your 8-digit ID', body: `<div style="text-align:center;padding:12px 0">
        <div style="font-size:32px;font-weight:800;letter-spacing:4px;color:var(--primary)">${user.id.slice(0,4)} ${user.id.slice(4)}</div>
        <div style="font-size:13px;color:var(--text-3);margin-top:10px">Share this ID with friends so they can find and message you</div>
        <button class="btn btn-primary btn-sm" style="margin-top:16px" onclick="navigator.clipboard?.writeText('${user.id}');UI.toast('ID copied!','success')">Copy ID</button>
      </div>` });
    });

    // Logout
    container.querySelector('#btn-logout')?.addEventListener('click', () => {
      UI.confirm('Are you sure you want to log out?', () => Auth.signOut(), true);
    });

    // About
    container.querySelector('#btn-about')?.addEventListener('click', () => {
      UI.openModal({ title: '💬 About Connect', body: `
        <div style="text-align:center;padding:8px 0">
          <div style="font-size:48px;margin-bottom:12px">💬</div>
          <div style="font-size:22px;font-weight:800;margin-bottom:4px">Connect</div>
          <div style="font-size:14px;color:var(--text-2);margin-bottom:16px">Pure communication, elegantly distilled.</div>
          <div style="font-size:13px;color:var(--text-3);line-height:1.7">Real-time messaging · Voice messages<br>Video & voice calls · Media sharing<br>Emoji reactions · Dark mode<br><br>Built with HTML, CSS & JavaScript</div>
          <div style="margin-top:16px;font-size:12px;color:var(--text-3)">Version 2.4.0</div>
        </div>` });
    });

    container.querySelector('#btn-privacy')?.addEventListener('click', () => {
      UI.toast('Privacy policy would open in a real app', 'info');
    });
  };

  const escHtml = (s) => (s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

  return { init, applyTheme, toggleDarkMode, toggleNotifications, updateDisplayName, updateAvatar, renderSettingsPanel };
})();
