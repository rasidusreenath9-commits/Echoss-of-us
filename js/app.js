/**
 * app.js — Main App Orchestrator
 * Ties together all modules: auth guard, bottom nav, chat list,
 * conversation view, media input, calls, settings, and real-time events.
 */

(() => {
  /* ── Auth Guard ── */
  const currentUser = Auth.getSession();
  if (!currentUser) { window.location.href = 'index.html'; return; }

  /* ── Init all modules ── */
  Settings.init(currentUser);
  Chat.init(currentUser);
  CallManager.init(currentUser, onCallEnded);
  Notifications.init(currentUser);
  Notifications.requestPermission();

  /* ── State ── */
  let activeConv   = null;
  let activeOther  = null;
  let activeTab    = 'chats'; // chats | status | calls | settings
  let replyTo      = null;
  let typingDebounce = null;

  /* ── Element Refs ── */
  const chatListEl     = document.getElementById('chat-list');
  const convPanel      = document.getElementById('conv-panel');
  const emptyState     = document.getElementById('empty-state');
  const messagesEl     = document.getElementById('messages-container');
  const msgTextarea    = document.getElementById('msg-textarea');
  const sendBtn        = document.getElementById('send-btn');
  const voiceBtn       = document.getElementById('voice-btn');
  const emojiBtn       = document.getElementById('emoji-btn');
  const stickerBtn     = document.getElementById('sticker-btn');
  const attachBtn      = document.getElementById('attach-btn');
  const videoBtn       = document.getElementById('video-attach-btn');
  const replyBar       = document.getElementById('reply-bar');
  const replyBarText   = document.getElementById('reply-bar-text');
  const replyBarName   = document.getElementById('reply-bar-name');
  const replyBarClose  = document.getElementById('reply-bar-close');
  const convHeader     = document.getElementById('conv-header');
  const convName       = document.getElementById('conv-name');
  const convStatus     = document.getElementById('conv-status');
  const convAvWrap     = document.getElementById('conv-av-wrap');
  const searchInput    = document.getElementById('search-input');
  const sidebarView    = document.getElementById('sidebar-view');
  const navItems       = document.querySelectorAll('.nav-item');
  const callsViewEl    = document.getElementById('calls-view');
  const statusViewEl   = document.getElementById('status-view');
  const settingsViewEl = document.getElementById('settings-view-wrap');
  const chatsViewEl    = document.getElementById('chats-view');
  const backBtn        = document.getElementById('back-btn');
  const sidebarEl      = document.getElementById('sidebar');
  const convPanelEl    = document.getElementById('conv-panel-wrap');
  const searchUsersBtn = document.getElementById('btn-search-users');
  const convCallBtn    = document.getElementById('conv-call-btn');
  const convVideoBtn   = document.getElementById('conv-video-btn');

  /* ══════════════════════════════════════
     NAVIGATION (Bottom Tabs)
     ══════════════════════════════════════ */

  const showTab = (tab) => {
    activeTab = tab;
    navItems.forEach(n => n.classList.toggle('active', n.dataset.tab === tab));
    chatsViewEl?.classList.toggle('hidden', tab !== 'chats');
    statusViewEl?.classList.toggle('hidden', tab !== 'status');
    callsViewEl?.classList.toggle('hidden', tab !== 'calls');
    settingsViewEl?.classList.toggle('hidden', tab !== 'settings');

    if (tab === 'settings') Settings.renderSettingsPanel(settingsViewEl);
    if (tab === 'calls')    renderCallLog();
    if (tab === 'status')   renderStatus();
  };

  navItems.forEach(n => n.addEventListener('click', () => showTab(n.dataset.tab)));

  /* ══════════════════════════════════════
     CHAT LIST
     ══════════════════════════════════════ */

  const refreshChatList = () => {
    Chat.renderChatList(chatListEl, openConversation);
    updateNavBadge();
  };

  const updateNavBadge = () => {
    const convs = Store.getConvsForUser(currentUser.id);
    let total = 0;
    convs.forEach(c => total += (c.unreadCount?.[currentUser.id] || 0));
    const badge = document.getElementById('chats-badge');
    if (badge) { badge.textContent = total > 99 ? '99+' : total; badge.style.display = total > 0 ? 'flex' : 'none'; }
    Notifications.updateTitleBadge(total);
  };

  /* ── Search users by ID ── */
  searchInput?.addEventListener('input', (e) => {
    const q = e.target.value.replace(/\s/g, '').toLowerCase();
    const items = chatListEl?.querySelectorAll('.chat-item');
    items?.forEach(item => {
      const name = item.querySelector('.chat-name')?.textContent?.toLowerCase() || '';
      item.style.display = name.includes(q) || !q ? '' : 'none';
    });
  });

  /* ── Find new user by 8-digit ID ── */
  searchUsersBtn?.addEventListener('click', () => {
    const formEl = document.createElement('div');
    formEl.style.display = 'flex'; formEl.style.flexDirection = 'column'; formEl.style.gap = '14px';
    formEl.innerHTML = `
      <div>
        <label class="form-label">Enter 8-digit User ID</label>
        <input class="input id-input" id="find-user-id" type="text" placeholder="0000 0000" maxlength="9" />
      </div>
      <div id="find-result" style="display:none"></div>
      <div id="find-error" class="form-error hidden"></div>`;
    const { close } = UI.openModal({ title: '🔍 Find User', body: formEl,
      footer: `<button class="btn btn-ghost btn-sm" id="find-cancel">Cancel</button><button class="btn btn-primary btn-sm" id="find-search">Search</button>` });
    document.getElementById('find-cancel')?.addEventListener('click', close);

    // Format ID input
    document.getElementById('find-user-id')?.addEventListener('input', (e) => {
      let v = e.target.value.replace(/\D/g,'').slice(0,8);
      if (v.length > 4) v = v.slice(0,4) + ' ' + v.slice(4);
      e.target.value = v;
    });

    document.getElementById('find-search')?.addEventListener('click', () => {
      const rawId = document.getElementById('find-user-id')?.value || '';
      const id = rawId.replace(/\s/g,'');
      if (id.length !== 8 || !/^\d{8}$/.test(id)) {
        const err = document.getElementById('find-error');
        if (err) { err.textContent = 'Enter a valid 8-digit ID'; err.classList.remove('hidden'); } return;
      }
      if (id === currentUser.id) {
        const err = document.getElementById('find-error');
        if (err) { err.textContent = "That's your own ID!"; err.classList.remove('hidden'); } return;
      }
      const user = Store.getUser(id);
      const resultEl = document.getElementById('find-result');
      const errEl = document.getElementById('find-error');
      if (!user) {
        if (errEl) { errEl.textContent = 'No user found with this ID'; errEl.classList.remove('hidden'); }
        if (resultEl) resultEl.style.display = 'none';
        return;
      }
      errEl?.classList.add('hidden');
      if (resultEl) {
        resultEl.style.display = 'block';
        resultEl.innerHTML = `
          <div class="find-user-result">
            <div id="fu-av"></div>
            <div class="find-user-info">
              <div class="find-user-name">${user.name}</div>
              <div class="find-user-id">ID: ${user.id}</div>
            </div>
            <button class="btn btn-primary btn-sm" id="fu-chat">Message</button>
          </div>`;
        resultEl.querySelector('#fu-av')?.appendChild(UI.makeAvatar(user, 'avatar-md'));
        resultEl.querySelector('#fu-chat')?.addEventListener('click', () => {
          close();
          const conv = Store.getOrCreateConv(currentUser.id, user.id);
          openConversation(conv, user);
          showTab('chats');
        });
      }
    });
  });

  /* ══════════════════════════════════════
     CONVERSATION VIEW
     ══════════════════════════════════════ */

  const openConversation = (conv, other) => {
    activeConv  = conv;
    activeOther = other;
    Chat.setActiveConv(conv.id);

    // Mobile: show conv panel
    if (window.innerWidth <= 768) {
      sidebarEl?.classList.add('hidden-mobile');
      convPanelEl?.classList.remove('hidden-mobile');
    }

    // Update header
    if (convName)   convName.textContent  = other.name;
    const online   = Store.isOnline(other.id);
    const lastSeen = Store.getLastSeen(other.id);
    if (convStatus) {
      convStatus.textContent = online ? 'Online' : (lastSeen ? `Last seen ${UI.formatLastSeen(lastSeen)}` : 'Offline');
      convStatus.className = `conv-status ${online ? 'online' : ''}`;
    }
    if (convAvWrap) {
      convAvWrap.innerHTML = '';
      convAvWrap.appendChild(UI.makeAvatarWithStatus(other, 'avatar-md', online));
    }

    // Show conv panel, hide empty state
    emptyState?.classList.add('hidden');
    convHeader?.classList.remove('hidden');
    document.getElementById('msg-input-area')?.classList.remove('hidden');

    // Update active item in chat list
    document.querySelectorAll('.chat-item').forEach(el => {
      el.classList.toggle('active', el.dataset.convId === conv.id);
    });

    // Render messages
    Chat.renderMessages(messagesEl, conv.id, currentUser.id);
    Chat.attachVoiceHandlers(messagesEl);

    // Start polling for new messages
    Chat.startPolling((msgs) => {
      Chat.renderMessages(messagesEl, conv.id, currentUser.id);
    });

    // Clear unread
    Store.markConvRead(conv.id, currentUser.id);
    refreshChatList();
  };

  /* ── Back button (mobile) ── */
  backBtn?.addEventListener('click', () => {
    convPanelEl?.classList.add('hidden-mobile');
    sidebarEl?.classList.remove('hidden-mobile');
    Chat.stopPolling();
    activeConv = null;
  });

  /* ── Reply events ── */
  document.addEventListener('chat:reply', (e) => {
    replyTo = e.detail;
    if (replyBar) replyBar.classList.remove('hidden');
    if (replyBarName) replyBarName.textContent = replyTo.senderName;
    if (replyBarText) replyBarText.textContent = replyTo.content || '📎 Media';
    msgTextarea?.focus();
  });

  replyBarClose?.addEventListener('click', clearReply);
  function clearReply() {
    replyTo = null;
    replyBar?.classList.add('hidden');
    if (replyBarName) replyBarName.textContent = '';
    if (replyBarText) replyBarText.textContent = '';
  }

  /* ── Refresh on reaction/delete ── */
  document.addEventListener('chat:refresh', () => {
    if (activeConv) Chat.renderMessages(messagesEl, activeConv.id, currentUser.id);
    refreshChatList();
  });

  /* ══════════════════════════════════════
     SENDING MESSAGES
     ══════════════════════════════════════ */

  const sendTextMsg = () => {
    if (!activeConv) return;
    const text = msgTextarea?.value?.trim();
    if (!text) return;
    Chat.sendText(text, replyTo);
    msgTextarea.value = '';
    msgTextarea.style.height = 'auto';
    clearReply();
    Chat.renderMessages(messagesEl, activeConv.id, currentUser.id);
    refreshChatList();
  };

  sendBtn?.addEventListener('click', sendTextMsg);
  msgTextarea?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendTextMsg(); }
  });

  // Auto-resize textarea
  msgTextarea?.addEventListener('input', () => {
    msgTextarea.style.height = 'auto';
    msgTextarea.style.height = Math.min(msgTextarea.scrollHeight, 120) + 'px';
    // Typing indicator
    clearTimeout(typingDebounce);
    if (activeConv && msgTextarea.value) {
      Chat.startTyping();
      typingDebounce = setTimeout(Chat.stopTyping, 3000);
    }
  });

  /* ── Emoji picker ── */
  emojiBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    UI.openEmojiPicker(emojiBtn, (emoji) => {
      if (msgTextarea) { msgTextarea.value += emoji; msgTextarea.focus(); }
    });
  });

  /* ── Sticker panel ── */
  stickerBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    UI.openStickerPanel(stickerBtn, (sticker) => {
      if (!activeConv) return;
      Chat.sendSticker(sticker, replyTo);
      clearReply();
      Chat.renderMessages(messagesEl, activeConv.id, currentUser.id);
      refreshChatList();
    });
  });

  /* ── Image attach ── */
  attachBtn?.addEventListener('click', async () => {
    if (!activeConv) { UI.toast('Open a conversation first', 'info'); return; }
    try {
      const { base64, file } = await Media.pickImage();
      Store.sendMessage({ convId: activeConv.id, senderId: currentUser.id, type: 'image', content: '', mediaData: base64, mediaType: file.type });
      setTimeout(() => { Store.setMsgStatus('', 'delivered'); }, 800);
      Chat.renderMessages(messagesEl, activeConv.id, currentUser.id);
      refreshChatList();
    } catch (e) { if (e.message !== 'No file selected') UI.toast(e.message, 'error'); }
  });

  /* ── Video attach ── */
  videoBtn?.addEventListener('click', async () => {
    if (!activeConv) { UI.toast('Open a conversation first', 'info'); return; }
    try {
      const { base64, file } = await Media.pickVideo();
      Store.sendMessage({ convId: activeConv.id, senderId: currentUser.id, type: 'video', content: '', mediaData: base64, mediaType: file.type });
      Chat.renderMessages(messagesEl, activeConv.id, currentUser.id);
      refreshChatList();
    } catch (e) { if (e.message !== 'No file selected') UI.toast(e.message, 'error'); }
  });

  /* ── Voice recording ── */
  let voiceRecording = false;

  voiceBtn?.addEventListener('click', async () => {
    if (!activeConv) { UI.toast('Open a conversation first', 'info'); return; }
    if (!voiceRecording) {
      // Start recording
      try {
        voiceRecording = true;
        voiceBtn.classList.add('recording');
        voiceBtn.textContent = '⏹';
        voiceBtn.title = 'Stop & send voice message';

        let elapsed = 0;
        await Media.startRecording(
          (sec) => { elapsed = sec; voiceBtn.title = `Recording… ${Media.fmtDuration(sec)}`; },
          ({ base64, duration }) => {
            voiceRecording = false;
            voiceBtn.classList.remove('recording');
            voiceBtn.textContent = '🎤';
            voiceBtn.title = 'Voice message';
            Store.sendMessage({ convId: activeConv.id, senderId: currentUser.id, type: 'voice', content: '', mediaData: base64, mediaDuration: duration });
            Chat.renderMessages(messagesEl, activeConv.id, currentUser.id);
            refreshChatList();
          }
        );
      } catch (e) {
        voiceRecording = false;
        voiceBtn.classList.remove('recording');
        voiceBtn.textContent = '🎤';
        UI.toast(e.message, 'error');
      }
    } else {
      // Stop recording
      Media.stopRecording();
    }
  });

  /* ══════════════════════════════════════
     CALLING
     ══════════════════════════════════════ */

  convCallBtn?.addEventListener('click', () => {
    if (!activeOther) return;
    CallManager.startCall(activeOther.id, 'voice');
  });

  convVideoBtn?.addEventListener('click', () => {
    if (!activeOther) return;
    CallManager.startCall(activeOther.id, 'video');
  });

  function onCallEnded() { refreshChatList(); }

  /* ══════════════════════════════════════
     CALL LOG VIEW
     ══════════════════════════════════════ */

  const renderCallLog = () => {
    if (!callsViewEl) return;
    const log = Store.getCallLog();
    callsViewEl.innerHTML = `<div class="calls-header">Recent Calls</div>`;
    if (!log.length) {
      callsViewEl.innerHTML += `<div style="text-align:center;padding:40px 20px;color:var(--text-3)"><div style="font-size:48px;margin-bottom:12px">📞</div><div style="font-size:15px;font-weight:600;color:var(--text-2)">No recent calls</div></div>`;
      return;
    }
    log.forEach(entry => {
      const other = Store.getUser(entry.remoteUserId);
      const dir   = entry.direction === 'outgoing' ? '↗' : '↙';
      const color = entry.status === 'missed' ? 'var(--danger)' : (entry.direction === 'outgoing' ? 'var(--primary)' : 'var(--online)');
      const item  = document.createElement('div');
      item.className = 'call-item';
      const avEl = UI.makeAvatar(other || { id: entry.remoteUserId, name: '?' }, 'avatar-md');
      item.appendChild(avEl);
      item.innerHTML += `
        <div class="call-info">
          <div class="call-name">${other?.name || entry.remoteUserId}</div>
          <div class="call-detail" style="color:${color}">${dir} ${entry.direction} ${entry.callType} · ${entry.status} · ${UI.formatChatTime(entry.timestamp)}</div>
        </div>
        <button class="btn-icon" title="${entry.callType === 'video' ? 'Video' : 'Voice'} Call" onclick="if(activeOtherRef)CallManager.startCall('${entry.remoteUserId}','${entry.callType}')" style="color:${color}">
          ${entry.callType === 'video' ? '📹' : '📞'}
        </button>`;
      callsViewEl.appendChild(item);
    });
  };

  /* ══════════════════════════════════════
     STATUS VIEW
     ══════════════════════════════════════ */

  const renderStatus = () => {
    if (!statusViewEl) return;
    const convs = Store.getConvsForUser(currentUser.id);
    statusViewEl.innerHTML = `<div class="status-header">Status</div>`;

    // My status
    const myEl = document.createElement('div');
    myEl.className = 'status-item';
    myEl.innerHTML = `
      <div style="position:relative">
        <div id="status-my-av"></div>
        <div style="position:absolute;bottom:0;right:0;width:20px;height:20px;border-radius:50%;background:var(--primary);color:white;font-size:12px;display:flex;align-items:center;justify-content:center;border:2px solid var(--surface)">+</div>
      </div>
      <div>
        <div style="font-weight:600">My Status</div>
        <div style="font-size:12px;color:var(--text-3)">Tap to add a status update</div>
      </div>`;
    myEl.querySelector('#status-my-av').appendChild(UI.makeAvatar(Store.getUser(currentUser.id) || currentUser, 'avatar-md'));
    myEl.addEventListener('click', () => UI.toast('Status feature coming soon! 🎉', 'info'));
    statusViewEl.appendChild(myEl);

    // Recent contacts
    if (convs.length) {
      const hdr = document.createElement('div');
      hdr.style.cssText = 'font-size:11px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--text-3);padding:16px 4px 8px';
      hdr.textContent = 'Recent';
      statusViewEl.appendChild(hdr);
      convs.slice(0, 5).forEach(conv => {
        const other = Chat.getOtherUser(conv);
        if (!other) return;
        const el = document.createElement('div');
        el.className = 'status-item';
        const ringEl = document.createElement('div');
        ringEl.className = 'status-ring';
        const innerEl = document.createElement('div');
        innerEl.className = 'status-ring-inner';
        innerEl.appendChild(UI.makeAvatar(other, 'avatar-md'));
        ringEl.appendChild(innerEl);
        el.appendChild(ringEl);
        el.innerHTML += `<div><div style="font-weight:600">${other.name}</div><div style="font-size:12px;color:var(--text-3)">No recent status</div></div>`;
        el.addEventListener('click', () => UI.toast(`${other.name} hasn't added a status`, 'info'));
        statusViewEl.appendChild(el);
      });
    }
  };

  /* ══════════════════════════════════════
     REAL-TIME EVENTS (BroadcastChannel)
     ══════════════════════════════════════ */

  // New message from another tab
  Store.on('message:new', (msg) => {
    if (msg.senderId === currentUser.id) return; // own message
    const conv = Store.getConv(msg.conversationId);
    if (!conv) return;
    const sender = Store.getUser(msg.senderId);

    // Show notification if different conversation or no conv active
    if (!activeConv || activeConv.id !== msg.conversationId) {
      Notifications.notifyMessage(sender?.name || 'User', msg.content || '📎 Media');
    }
    // If this conv is open, re-render
    if (activeConv?.id === msg.conversationId) {
      Chat.renderMessages(messagesEl, msg.conversationId, currentUser.id);
      Store.markConvRead(msg.conversationId, currentUser.id);
    }
    refreshChatList();
  });

  // Typing indicator from another user
  Store.on('typing', ({ convId, userId, isTyping }) => {
    if (userId === currentUser.id) return;
    if (activeConv?.id === convId && isTyping) {
      // Show typing indicator in conv header
      if (convStatus) {
        convStatus.textContent = 'typing…';
        convStatus.style.color = 'var(--primary)';
        clearTimeout(convStatus._typingT);
        convStatus._typingT = setTimeout(() => {
          const online = Store.isOnline(activeOther?.id);
          const ls = Store.getLastSeen(activeOther?.id);
          convStatus.textContent = online ? 'Online' : (ls ? `Last seen ${UI.formatLastSeen(ls)}` : 'Offline');
          convStatus.style.color = '';
          convStatus.className = `conv-status ${online ? 'online' : ''}`;
        }, 3500);
      }
    }
    // Refresh chat list for typing indicator preview
    refreshChatList();
  });

  // Online status changed
  Store.on('online:changed', ({ userId }) => {
    if (activeOther?.id === userId) {
      const online = Store.isOnline(userId);
      const ls = Store.getLastSeen(userId);
      if (convStatus) {
        convStatus.textContent = online ? 'Online' : (ls ? `Last seen ${UI.formatLastSeen(ls)}` : 'Offline');
        convStatus.className = `conv-status ${online ? 'online' : ''}`;
      }
    }
    refreshChatList();
  });

  // Message status updated
  Store.on('message:status', () => {
    if (activeConv) Chat.renderMessages(messagesEl, activeConv.id, currentUser.id);
  });

  // Message deleted
  Store.on('message:deleted', () => {
    if (activeConv) Chat.renderMessages(messagesEl, activeConv.id, currentUser.id);
    refreshChatList();
  });

  // Message reaction
  Store.on('message:reaction', () => {
    if (activeConv) Chat.renderMessages(messagesEl, activeConv.id, currentUser.id);
  });

  // Settings profile updated
  document.addEventListener('settings:profileUpdated', () => refreshChatList());

  // New conversation created
  Store.on('conv:created', () => refreshChatList());
  Store.on('conv:updated', () => refreshChatList());

  /* ── Set own online status ── */
  Store.setOnline(currentUser.id, true);
  window.addEventListener('beforeunload', () => Store.setOnline(currentUser.id, false));

  /* ── Initial render ── */
  showTab('chats');
  refreshChatList();

  /* ── Keyboard shortcut: Escape to close context menus etc ── */
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { UI.closeCtxMenu(); }
  });

  console.log(`✅ Connect App ready — Logged in as ${currentUser.name} (${currentUser.id})`);
})();
