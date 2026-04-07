/**
 * ui.js — UI Utilities & Components
 * Toast notifications, emoji picker, sticker panel, reaction bar, modals, avatar helpers.
 */

const UI = (() => {

  /* ══════════════════════ TOAST ══════════════════════ */
  const toastContainer = () => {
    let el = document.getElementById('toast-container');
    if (!el) { el = document.createElement('div'); el.id = 'toast-container'; document.body.appendChild(el); }
    return el;
  };

  const toast = (msg, type = 'info', duration = 3200) => {
    const icons = { success: '✅', error: '❌', info: 'ℹ️' };
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.innerHTML = `<span class="toast-icon">${icons[type] || 'ℹ️'}</span><span class="toast-text">${msg}</span>`;
    toastContainer().appendChild(el);
    setTimeout(() => { el.style.animation = 'toastIn 0.3s ease reverse'; setTimeout(() => el.remove(), 300); }, duration);
    return el;
  };

  /* ══════════════════════ MODAL ══════════════════════ */
  const openModal = ({ title, body, footer, onClose } = {}) => {
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true">
        <div class="modal-header">
          <h3 class="modal-title">${title || ''}</h3>
          <button class="btn-icon modal-close-btn" aria-label="Close">✕</button>
        </div>
        <div class="modal-body">${typeof body === 'string' ? body : ''}</div>
        ${footer ? `<div class="modal-footer">${footer}</div>` : ''}
      </div>`;
    if (typeof body === 'object' && body instanceof HTMLElement) {
      backdrop.querySelector('.modal-body').innerHTML = '';
      backdrop.querySelector('.modal-body').appendChild(body);
    }
    document.body.appendChild(backdrop);
    const close = () => { backdrop.style.animation = 'none'; backdrop.style.opacity = '0'; setTimeout(() => backdrop.remove(), 150); onClose?.(); };
    backdrop.querySelector('.modal-close-btn').addEventListener('click', close);
    backdrop.addEventListener('click', e => { if (e.target === backdrop) close(); });
    document.addEventListener('keydown', function esc(e) { if (e.key === 'Escape') { close(); document.removeEventListener('keydown', esc); } });
    return { backdrop, close };
  };

  const confirm = (msg, onConfirm, danger = false) => {
    const bodyEl = document.createElement('p');
    bodyEl.style.cssText = 'font-size:15px;color:var(--text-2);line-height:1.5';
    bodyEl.textContent = msg;
    const { close } = openModal({
      title: 'Confirm',
      body: bodyEl,
      footer: `<button class="btn btn-ghost btn-sm" id="modal-cancel">Cancel</button>
               <button class="btn ${danger ? 'btn-danger' : 'btn-primary'} btn-sm" id="modal-confirm">Confirm</button>`,
    });
    document.getElementById('modal-cancel')?.addEventListener('click', close);
    document.getElementById('modal-confirm')?.addEventListener('click', () => { close(); onConfirm?.(); });
  };

  /* ══════════════════════ AVATAR ══════════════════════ */
  /**
   * Create an avatar element. Shows uploaded photo or initials fallback.
   */
  const makeAvatar = (user, sizeClass = 'avatar-md') => {
    const el = document.createElement('div');
    el.className = `avatar ${sizeClass}`;
    if (user?.avatar) {
      el.innerHTML = `<img src="${user.avatar}" alt="${user.name}" />`;
    } else {
      el.textContent = (user?.name || '?').charAt(0).toUpperCase();
      // Color from ID hash
      const colors = ['#1D6AF0','#7C3AED','#DB2777','#D97706','#059669','#DC2626','#0891B2'];
      const idx = parseInt(user?.id?.charAt(0) || '0') % colors.length;
      el.style.background = colors[idx] + '22';
      el.style.color = colors[idx];
    }
    return el;
  };

  /**
   * Create avatar wrapper with online dot.
   */
  const makeAvatarWithStatus = (user, sizeClass = 'avatar-md', online = false) => {
    const wrap = document.createElement('div');
    wrap.className = 'aw';
    wrap.appendChild(makeAvatar(user, sizeClass));
    const dot = document.createElement('div');
    dot.className = `status-dot ${online ? 'online' : 'offline'}`;
    wrap.appendChild(dot);
    return wrap;
  };

  /* ══════════════════════ TIME FORMATTING ══════════════════════ */
  const formatTime = (ts) => {
    if (!ts) return '';
    const d = new Date(ts);
    const h = d.getHours(), m = d.getMinutes();
    const ampm = h >= 12 ? 'PM' : 'AM';
    const hh = h % 12 || 12;
    return `${hh}:${m.toString().padStart(2,'0')} ${ampm}`;
  };

  const formatDate = (ts) => {
    if (!ts) return '';
    const d = new Date(ts);
    const today = new Date();
    const yesterday = new Date(today); yesterday.setDate(today.getDate() - 1);
    if (d.toDateString() === today.toDateString()) return 'Today';
    if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  const formatLastSeen = (ts) => {
    if (!ts) return 'a while ago';
    const diff = Date.now() - ts;
    if (diff < 60000) return 'just now';
    if (diff < 3600000) return `${Math.floor(diff/60000)} min ago`;
    if (diff < 86400000) return `${Math.floor(diff/3600000)}h ago`;
    return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  const formatChatTime = (ts) => {
    const d = new Date(ts), today = new Date();
    const isToday = d.toDateString() === today.toDateString();
    if (isToday) return formatTime(ts);
    const diff = (today - d) / 86400000;
    if (diff < 7) return d.toLocaleDateString('en-US', { weekday: 'short' });
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  /* ══════════════════════ EMOJI PICKER ══════════════════════ */
  const EMOJI_SETS = {
    '😀': ['😀','😂','🤣','😅','😊','😍','🥰','😎','🤩','😏','😒','😢','😭','😤','😡','🤬','🥳','🤔','🤗','🤫','🙄','😬','🥴','😴','🤯','🥺','😳','😱','😨','🤮','🤒','🤑'],
    '👍': ['👍','👎','👋','🤚','✋','🖐','🖖','👌','🤌','🤙','💪','🫶','❤️','🧡','💛','💚','💙','💜','🖤','🤍','💔','❣️','💕','💞','💓','💗','💖','💘','💝','🔥','⭐','✨'],
    '🎉': ['🎉','🎊','🎈','🎁','🎀','🏆','🥇','🎯','🎮','🎲','🎭','🎨','🎬','🎤','🎵','🎶','🎸','🎹','🎺','🥁','🎻','🎷','🎼','🎧','📱','💻','🖥️','⌨️','🖱️','📷','📸','🎥'],
    '🐶': ['🐶','🐱','🐭','🐹','🐰','🦊','🐻','🐼','🐨','🐯','🦁','🐮','🐷','🐸','🐵','🐔','🐧','🐦','🦆','🦅','🦉','🦇','🐺','🐗','🐴','🦄','🐝','🦋','🐛','🐌','🐞','🐜'],
    '🍕': ['🍕','🍔','🌮','🌯','🥗','🍜','🍝','🍛','🍣','🍱','🍩','🍪','🎂','🍰','🧁','🍫','🍬','🍭','🍿','🧃','☕','🍵','🧋','🍺','🍻','🥂','🍷','🥃','🍸','🍹','🧊','🍦'],
    '✈️': ['✈️','🚀','🛸','🚁','🛺','🚗','🚕','🚙','🏎️','🚓','🚑','🚒','🛻','🚐','🚌','🏍️','🛵','🚲','🛴','🛹','🚤','⛵','🛥️','🚢','🧳','⛽','🏔️','🏝️','🌋','🗺️','🌅','🌃'],
  };

  let activeEmojiPicker = null;

  const openEmojiPicker = (anchorEl, onSelect) => {
    closeEmojiPicker();
    const picker = document.createElement('div');
    picker.className = 'emoji-picker';
    picker.id = 'emoji-picker';

    const tabs = Object.keys(EMOJI_SETS);
    let activeTab = tabs[0];

    const renderGrid = (key) => {
      grid.innerHTML = '';
      EMOJI_SETS[key].forEach(e => {
        const btn = document.createElement('button');
        btn.className = 'emoji-item';
        btn.textContent = e;
        btn.addEventListener('click', () => { onSelect(e); closeEmojiPicker(); });
        grid.appendChild(btn);
      });
    };

    const tabBar = document.createElement('div'); tabBar.className = 'emoji-tabs';
    tabs.forEach(key => {
      const t = document.createElement('button'); t.className = 'emoji-tab'; t.textContent = key;
      t.addEventListener('click', () => {
        activeTab = key;
        document.querySelectorAll('.emoji-tab').forEach(b => b.classList.remove('active'));
        t.classList.add('active');
        renderGrid(key);
      });
      if (key === activeTab) t.classList.add('active');
      tabBar.appendChild(t);
    });

    const grid = document.createElement('div'); grid.className = 'emoji-grid';
    picker.appendChild(tabBar); picker.appendChild(grid);
    renderGrid(activeTab);

    // Position picker
    const rect = anchorEl.getBoundingClientRect();
    picker.style.position = 'fixed';
    picker.style.zIndex = '1000';
    picker.style.bottom = (window.innerHeight - rect.top + 8) + 'px';
    picker.style.left = Math.min(rect.left, window.innerWidth - 330) + 'px';

    document.body.appendChild(picker);
    activeEmojiPicker = picker;

    setTimeout(() => document.addEventListener('click', outsideClickClose), 100);
    return picker;
  };

  const outsideClickClose = (e) => {
    if (activeEmojiPicker && !activeEmojiPicker.contains(e.target)) { closeEmojiPicker(); }
  };

  const closeEmojiPicker = () => {
    activeEmojiPicker?.remove();
    activeEmojiPicker = null;
    document.removeEventListener('click', outsideClickClose);
  };

  /* ══════════════════════ STICKER PANEL ══════════════════════ */
  const STICKERS = ['🐶🎉','🔥💯','😍🌹','🦁👑','🦋🌸','🌈⭐','🎮🔮','🚀🌙','💎✨','🎯🏆','🌊🐋','🦊🍂'];
  let activeStickerPanel = null;

  const openStickerPanel = (anchorEl, onSelect) => {
    activeStickerPanel?.remove();
    const panel = document.createElement('div');
    panel.className = 'sticker-panel';
    panel.id = 'sticker-panel';
    const grid = document.createElement('div'); grid.className = 'sticker-grid';
    STICKERS.forEach(s => {
      const btn = document.createElement('button'); btn.className = 'sticker-item'; btn.textContent = s;
      btn.addEventListener('click', () => { onSelect(s); activeStickerPanel?.remove(); activeStickerPanel = null; });
      grid.appendChild(btn);
    });
    panel.appendChild(grid);
    const rect = anchorEl.getBoundingClientRect();
    panel.style.position = 'fixed';
    panel.style.zIndex = '1000';
    panel.style.bottom = (window.innerHeight - rect.top + 8) + 'px';
    panel.style.left = Math.min(rect.left, window.innerWidth - 270) + 'px';
    document.body.appendChild(panel);
    activeStickerPanel = panel;
    setTimeout(() => document.addEventListener('click', (e) => {
      if (activeStickerPanel && !activeStickerPanel.contains(e.target)) { activeStickerPanel?.remove(); activeStickerPanel = null; }
    }, { once: true }), 100);
  };

  /* ══════════════════════ REACTION BAR ══════════════════════ */
  const QUICK_REACTIONS = ['❤️','😂','😮','😢','😡','👍'];
  let activeReactionBar = null;

  const showReactionBar = (msgEl, onReact) => {
    activeReactionBar?.remove();
    const bar = document.createElement('div'); bar.className = 'reaction-bar';
    QUICK_REACTIONS.forEach(e => {
      const btn = document.createElement('button'); btn.className = 'rxn-btn'; btn.textContent = e;
      btn.addEventListener('click', () => { onReact(e); bar.remove(); activeReactionBar = null; });
      bar.appendChild(btn);
    });
    const rect = msgEl.getBoundingClientRect();
    bar.style.position = 'fixed';
    bar.style.zIndex = '500';
    bar.style.top = (rect.top - 52) + 'px';
    bar.style.left = Math.min(rect.left, window.innerWidth - 260) + 'px';
    document.body.appendChild(bar);
    activeReactionBar = bar;
    setTimeout(() => document.addEventListener('click', (e) => {
      if (activeReactionBar && !activeReactionBar.contains(e.target)) { activeReactionBar?.remove(); activeReactionBar = null; }
    }, { once: true }), 100);
  };

  /* ══════════════════════ CONTEXT MENU ══════════════════════ */
  let activeCtxMenu = null;
  const closeCtxMenu = () => { activeCtxMenu?.remove(); activeCtxMenu = null; };

  const showContextMenu = (x, y, items) => {
    closeCtxMenu();
    const menu = document.createElement('div'); menu.className = 'context-menu';
    items.forEach(item => {
      const btn = document.createElement('button');
      btn.className = `context-item${item.danger ? ' danger' : ''}`;
      btn.innerHTML = `<span>${item.icon || ''}</span><span>${item.label}</span>`;
      btn.addEventListener('click', () => { closeCtxMenu(); item.action?.(); });
      menu.appendChild(btn);
    });
    menu.style.position = 'fixed';
    menu.style.left = Math.min(x, window.innerWidth - 200) + 'px';
    menu.style.top  = Math.min(y, window.innerHeight - 200) + 'px';
    document.body.appendChild(menu);
    activeCtxMenu = menu;
    setTimeout(() => document.addEventListener('click', closeCtxMenu, { once: true }), 80);
  };

  /* ══════════════════════ MEDIA LIGHTBOX ══════════════════════ */
  const openLightbox = (type, src) => {
    const lb = document.createElement('div'); lb.className = 'lightbox';
    const closeBtn = document.createElement('button'); closeBtn.className = 'lightbox-close'; closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', () => lb.remove());
    lb.addEventListener('click', e => { if (e.target === lb) lb.remove(); });
    if (type === 'image') {
      const img = document.createElement('img'); img.src = src; lb.appendChild(img);
    } else if (type === 'video') {
      const vid = document.createElement('video'); vid.src = src; vid.controls = true; vid.autoplay = true; lb.appendChild(vid);
    }
    lb.appendChild(closeBtn);
    document.body.appendChild(lb);
  };

  /* ══════════════════════ SMOOTH SCROLL ══════════════════════ */
  const scrollToBottom = (el, smooth = true) => {
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'instant' });
  };

  return {
    toast, openModal, confirm,
    makeAvatar, makeAvatarWithStatus,
    formatTime, formatDate, formatLastSeen, formatChatTime,
    openEmojiPicker, closeEmojiPicker,
    openStickerPanel,
    showReactionBar,
    showContextMenu, closeCtxMenu,
    openLightbox,
    scrollToBottom,
  };
})();
