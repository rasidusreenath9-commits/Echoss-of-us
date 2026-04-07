/**
 * chat.js — Messaging Engine
 * Real-time messaging, typing indicators, message status, reply, delete, reactions.
 */

const Chat = (() => {

  let currentUser = null;
  let activeConvId = null;
  let typingTimer   = null;
  let pollInterval  = null;
  let lastMsgCount  = 0;

  /* ── Set current user ── */
  const init = (user) => { currentUser = user; };

  /* ── Set active conversation ── */
  const setActiveConv = (convId) => {
    activeConvId = convId;
    lastMsgCount = Store.getMsgsForConv(convId).length;
    // Mark as read
    if (convId) Store.markConvRead(convId, currentUser.id);
  };

  /* ── Send a text message ── */
  const sendText = (content, replyTo = null) => {
    if (!activeConvId || !content.trim()) return null;
    const msg = Store.sendMessage({
      convId: activeConvId, senderId: currentUser.id,
      type: 'text', content: content.trim(), replyTo,
    });
    stopTyping();
    // Simulate delivery after 800ms
    setTimeout(() => {
      Store.setMsgStatus(msg.id, 'delivered');
      // Simulate seen after 2s if other user is "online" (tab active)
      setTimeout(() => Store.setMsgStatus(msg.id, 'seen'), 2000);
    }, 800);
    return msg;
  };

  /* ── Send sticker ── */
  const sendSticker = (sticker, replyTo = null) => {
    if (!activeConvId) return null;
    return Store.sendMessage({
      convId: activeConvId, senderId: currentUser.id,
      type: 'sticker', content: sticker, sticker, replyTo,
    });
  };

  /* ── Typing indicators ── */
  const startTyping = () => {
    if (!activeConvId) return;
    Store.setTyping(activeConvId, currentUser.id, true);
    clearTimeout(typingTimer);
    typingTimer = setTimeout(stopTyping, 3500);
  };

  const stopTyping = () => {
    if (!activeConvId) return;
    clearTimeout(typingTimer);
    Store.setTyping(activeConvId, currentUser.id, false);
  };

  /* ── Delete a message ── */
  const deleteMsg = (msgId) => Store.deleteMessage(msgId);

  /* ── React to message ── */
  const react = (msgId, emoji) => Store.reactToMessage(msgId, currentUser.id, emoji);

  /* ── Get other participant in a conv ── */
  const getOtherUser = (conv) => {
    const otherId = conv.participants.find(p => p !== currentUser.id);
    return Store.getUser(otherId);
  };

  /* ═══════════════════════════════════════════════════════
     RENDER FUNCTIONS
     ═══════════════════════════════════════════════════════ */

  /**
   * Render the full chat list sidebar.
   */
  const renderChatList = (container, onSelectConv) => {
    if (!container) return;
    const convs = Store.getConvsForUser(currentUser.id);
    container.innerHTML = '';

    if (!convs.length) {
      container.innerHTML = `
        <div style="padding:40px 20px;text-align:center;color:var(--text-3);">
          <div style="font-size:48px;margin-bottom:12px">💬</div>
          <div style="font-weight:600;font-size:15px;color:var(--text-2);margin-bottom:6px">No conversations yet</div>
          <div style="font-size:13px">Search for users by their 8-digit ID to start chatting</div>
        </div>`;
      return;
    }

    convs.forEach(conv => {
      const other = getOtherUser(conv);
      if (!other) return;

      const online  = Store.isOnline(other.id);
      const unread  = conv.unreadCount?.[currentUser.id] || 0;
      const isTyp   = Store.isTyping(conv.id, other.id);
      const lastMsg = conv.lastMessage;

      const item = document.createElement('div');
      item.className = `chat-item${conv.id === activeConvId ? ' active' : ''}`;
      item.dataset.convId = conv.id;

      // Avatar with status
      const avWrap = UI.makeAvatarWithStatus(other, 'avatar-md', online);

      // Last message preview
      let previewText = 'Start a conversation';
      if (isTyp) {
        previewText = '<span class="chat-typing">typing…</span>';
      } else if (lastMsg) {
        if (lastMsg.type === 'image')  previewText = '📷 Photo';
        else if (lastMsg.type === 'video') previewText = '🎥 Video';
        else if (lastMsg.type === 'voice') previewText = '🎤 Voice message';
        else if (lastMsg.type === 'sticker') previewText = lastMsg.content || '🎉 Sticker';
        else previewText = lastMsg.content || '';
        if (lastMsg.senderId === currentUser.id) previewText = 'You: ' + previewText;
      }

      item.innerHTML = `
        <div class="chat-item-info">
          <div class="chat-name">${other.name}</div>
          <div class="chat-last-msg ${unread ? 'unread' : ''} truncate">${previewText}</div>
        </div>
        <div class="chat-meta">
          <span class="chat-time ${unread ? 'unread' : ''}">${lastMsg ? UI.formatChatTime(lastMsg.timestamp) : ''}</span>
          ${unread ? `<span class="unread-badge">${unread > 99 ? '99+' : unread}</span>` : ''}
        </div>`;

      item.insertBefore(avWrap, item.firstChild);
      item.addEventListener('click', () => onSelectConv(conv, other));
      container.appendChild(item);
    });
  };

  /**
   * Render all messages in the conversation panel.
   */
  const renderMessages = (container, convId, myId) => {
    if (!container) return;
    const msgs = Store.getMsgsForConv(convId);
    container.innerHTML = '';

    let lastDate = null;
    let lastSender = null;

    msgs.forEach((msg, i) => {
      // Date separator
      const msgDate = UI.formatDate(msg.timestamp);
      if (msgDate !== lastDate) {
        const sep = document.createElement('div'); sep.className = 'date-sep';
        sep.innerHTML = `<span class="date-sep-text">${msgDate}</span>`;
        container.appendChild(sep);
        lastDate = msgDate;
      }

      const isSent = msg.senderId === myId;
      const sameAsPrev = lastSender === msg.senderId;
      lastSender = msg.senderId;

      const row = buildMsgRow(msg, isSent, sameAsPrev, myId, convId);
      container.appendChild(row);
    });

    UI.scrollToBottom(container, false);
  };

  /**
   * Append a single new message row.
   */
  const appendMessage = (container, msg, myId, convId) => {
    if (!container) return;
    // Check last sender
    const rows = container.querySelectorAll('.msg-row');
    const lastRow = rows[rows.length - 1];
    const lastSenderId = lastRow?.dataset.senderId;
    const sameAsPrev = lastSenderId === msg.senderId;

    const isSent = msg.senderId === myId;
    const row = buildMsgRow(msg, isSent, sameAsPrev, myId, convId);
    container.appendChild(row);
    UI.scrollToBottom(container, true);
  };

  /**
   * Build a single message row element.
   */
  const buildMsgRow = (msg, isSent, sameAsPrev, myId, convId) => {
    const other = (() => {
      const conv = Store.getConv(convId);
      if (!conv) return null;
      const otherId = conv.participants.find(p => p !== myId);
      return Store.getUser(otherId);
    })();

    const row = document.createElement('div');
    row.className = `msg-row ${isSent ? 'sent' : 'recv'} ${sameAsPrev ? 'hide-avatar' : ''}`;
    row.dataset.msgId = msg.id;
    row.dataset.senderId = msg.senderId;

    // Avatar (only for received messages)
    if (!isSent) {
      const sender = Store.getUser(msg.senderId) || other;
      const av = UI.makeAvatar(sender, 'avatar-sm');
      av.className += ' msg-avatar';
      av.style.marginBottom = '4px';
      row.appendChild(av);
    }

    // Bubble
    const bubble = document.createElement('div');
    bubble.className = 'msg-bubble';
    if (msg.type === 'sticker') bubble.classList.add('msg-sticker');
    bubble.innerHTML = buildBubbleHTML(msg, isSent);
    row.appendChild(bubble);

    // Long-press / right-click for reactions + context menu
    let holdTimer;
    bubble.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      showMsgMenu(e.clientX, e.clientY, msg, isSent, bubble);
    });
    bubble.addEventListener('touchstart', (e) => {
      holdTimer = setTimeout(() => showMsgMenu(e.touches[0].clientX, e.touches[0].clientY, msg, isSent, bubble), 500);
    }, { passive: true });
    bubble.addEventListener('touchend', () => clearTimeout(holdTimer));
    bubble.addEventListener('touchmove', () => clearTimeout(holdTimer));

    // Image click → lightbox
    bubble.querySelector('.msg-image')?.addEventListener('click', (e) => {
      UI.openLightbox('image', e.target.src);
    });
    bubble.querySelector('.msg-video')?.addEventListener('click', (e) => {
      const vid = e.currentTarget;
      UI.openLightbox('video', vid.src || vid.querySelector('source')?.src);
    });

    return row;
  };

  /**
   * Build the inner HTML of a message bubble.
   */
  const buildBubbleHTML = (msg, isSent) => {
    if (msg.deleted) {
      return `<span class="msg-deleted">🚫 Message deleted</span>`;
    }

    let html = '';

    // Reply quote
    if (msg.replyTo) {
      html += `<div class="msg-reply-quote">
        <div class="reply-sender">${msg.replyTo.senderName}</div>
        <div class="truncate">${msg.replyTo.content || '📎 Media'}</div>
      </div>`;
    }

    // Content by type
    switch (msg.type) {
      case 'text':
        html += `<div class="msg-text">${escapeHtml(msg.content)}</div>`;
        break;
      case 'sticker':
        html += `<div style="font-size:52px;line-height:1">${msg.sticker || msg.content}</div>`;
        break;
      case 'image':
        html += `<img class="msg-image" src="${msg.mediaData}" alt="Image" loading="lazy" />`;
        if (msg.content) html += `<div class="msg-text" style="margin-top:6px">${escapeHtml(msg.content)}</div>`;
        break;
      case 'video':
        html += `<video class="msg-video" src="${msg.mediaData}" controls preload="metadata"></video>`;
        break;
      case 'voice':
        html += buildVoiceHTML(msg, isSent);
        break;
      default:
        html += `<div class="msg-text">${escapeHtml(msg.content)}</div>`;
    }

    // Time + status row
    const statusIcon = isSent ? getMsgStatusIcon(msg.status) : '';
    html += `<div class="msg-time-row">
      <span class="msg-time">${UI.formatTime(msg.timestamp)}</span>
      ${isSent ? `<span class="msg-status ${msg.status}">${statusIcon}</span>` : ''}
    </div>`;

    // Reactions
    if (msg.reactions && Object.keys(msg.reactions).length) {
      html += '<div class="msg-reactions">';
      Object.entries(msg.reactions).forEach(([emoji, users]) => {
        if (users.length > 0) {
          const mine = users.includes(currentUser?.id) ? 'border-color:var(--primary)' : '';
          html += `<span class="rxn-chip" data-emoji="${emoji}" style="${mine}">${emoji} ${users.length}</span>`;
        }
      });
      html += '</div>';
    }

    return html;
  };

  const buildVoiceHTML = (msg) => {
    const bars = Array.from({ length: 20 }, (_, i) => {
      const h = 30 + Math.sin(i * 0.7 + (msg.id?.charCodeAt(0) || 0)) * 20;
      return `<div class="waveform-bar" style="height:${Math.max(6, h)}%"></div>`;
    }).join('');
    const dur = msg.mediaDuration ? formatDuration(msg.mediaDuration) : '0:00';
    return `<div class="voice-msg">
      <button class="voice-play-btn" data-audio="${msg.mediaData}" data-dur="${msg.mediaDuration || 0}">▶</button>
      <div class="voice-waveform">${bars}</div>
      <span class="voice-duration">${dur}</span>
    </div>`;
  };

  const getMsgStatusIcon = (status) => {
    if (status === 'seen')      return '<span style="color:#60A5FA">✓✓</span>';
    if (status === 'delivered') return '✓✓';
    return '✓';
  };

  const formatDuration = (sec) => {
    const s = Math.floor(sec), m = Math.floor(s / 60);
    return `${m}:${(s % 60).toString().padStart(2,'0')}`;
  };

  const escapeHtml = (str) => (str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

  /* ── Message context menu ── */
  const showMsgMenu = (x, y, msg, isSent, bubbleEl) => {
    const items = [];
    items.push({
      icon: '↩️', label: 'Reply', action: () => {
        const conv = Store.getConv(msg.conversationId);
        const sender = Store.getUser(msg.senderId);
        window._replyTo = { messageId: msg.id, content: msg.content || '', senderName: sender?.name || 'User' };
        document.dispatchEvent(new CustomEvent('chat:reply', { detail: window._replyTo }));
      }
    });
    items.push({
      icon: '😊', label: 'React', action: () => {
        UI.showReactionBar(bubbleEl, (emoji) => {
          Store.reactToMessage(msg.id, currentUser.id, emoji);
          document.dispatchEvent(new CustomEvent('chat:refresh'));
        });
      }
    });
    if (!msg.deleted) {
      items.push({ icon: '📋', label: 'Copy', action: () => { navigator.clipboard?.writeText(msg.content || ''); UI.toast('Copied!', 'success'); } });
    }
    if (isSent && !msg.deleted) {
      items.push({ icon: '🗑️', label: 'Delete', danger: true, action: () => {
        UI.confirm('Delete this message?', () => {
          Store.deleteMessage(msg.id);
          document.dispatchEvent(new CustomEvent('chat:refresh'));
        }, true);
      }});
    }
    UI.showContextMenu(x, y, items);
  };

  /* ── Voice message playback ── */
  let activeAudio = null;
  const handleVoicePlay = (btn) => {
    const audioSrc = btn.dataset.audio;
    if (!audioSrc) return;
    if (activeAudio) { activeAudio.pause(); activeAudio = null; }
    const audio = new Audio(audioSrc);
    activeAudio = audio;
    btn.textContent = '⏸';
    audio.play();
    audio.addEventListener('ended', () => { btn.textContent = '▶'; activeAudio = null; });
    audio.addEventListener('pause', () => { btn.textContent = '▶'; });
  };

  /* ── Attach voice play handlers to container ── */
  const attachVoiceHandlers = (container) => {
    container.addEventListener('click', (e) => {
      const btn = e.target.closest('.voice-play-btn');
      if (btn && btn.dataset.audio) handleVoicePlay(btn);
    });
  };

  /* ── Poll for new messages (simulates real-time within same session) ── */
  const startPolling = (onNewMsg) => {
    stopPolling();
    pollInterval = setInterval(() => {
      if (!activeConvId) return;
      const msgs = Store.getMsgsForConv(activeConvId);
      if (msgs.length !== lastMsgCount) {
        lastMsgCount = msgs.length;
        onNewMsg(msgs);
      }
    }, 600);
  };
  const stopPolling = () => { clearInterval(pollInterval); pollInterval = null; };

  return {
    init, setActiveConv, getOtherUser,
    sendText, sendSticker, startTyping, stopTyping, deleteMsg, react,
    renderChatList, renderMessages, appendMessage, buildMsgRow,
    attachVoiceHandlers, startPolling, stopPolling,
  };
})();
