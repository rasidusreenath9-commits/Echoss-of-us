/**
 * store.js — Data Layer (localStorage + BroadcastChannel)
 * Simulates a real-time backend for Connect App.
 * All data is persisted in localStorage and synced across tabs via BroadcastChannel.
 */

const Store = (() => {
  /* ── Storage Keys ── */
  const K = {
    USERS: 'connect_users',
    MESSAGES: 'connect_messages',
    CONVS: 'connect_convs',
    CURRENT: 'connect_current_user',
    TYPING: 'connect_typing',
    ONLINE: 'connect_online',
    SETTINGS: 'connect_settings',
    CALLS: 'connect_call_log',
  };

  /* ── BroadcastChannel for cross-tab sync ── */
  const channel = new BroadcastChannel('connect_app');
  const listeners = {};

  channel.onmessage = (e) => {
    const { type, data } = e.data;
    if (listeners[type]) listeners[type].forEach(fn => fn(data));
  };

  const broadcast = (type, data) => {
    channel.postMessage({ type, data });
    // Also trigger local listeners
    if (listeners[type]) listeners[type].forEach(fn => fn(data));
  };

  const on  = (type, fn) => { if (!listeners[type]) listeners[type] = []; listeners[type].push(fn); };
  const off = (type, fn) => { if (listeners[type]) listeners[type] = listeners[type].filter(f => f !== fn); };

  /* ── Raw get/set helpers ── */
  const get = (key) => { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; } };
  const set = (key, val) => localStorage.setItem(key, JSON.stringify(val));

  /* ── UUID ── */
  const uid = () => crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36);

  /* ══════════════════════ USERS ══════════════════════ */

  const getUsers = () => get(K.USERS) || {};

  const getUser = (id) => getUsers()[id] || null;

  const saveUser = (user) => {
    const users = getUsers();
    users[user.id] = user;
    set(K.USERS, users);
  };

  const createUser = ({ id, name, password, avatar = null, isGoogle = false }) => {
    const users = getUsers();
    if (users[id]) return { error: 'ID already taken' };
    const user = {
      id, name, password, avatar, isGoogle,
      createdAt: Date.now(),
      settings: { darkMode: false, notifications: true, displayName: name },
    };
    users[id] = user;
    set(K.USERS, users);
    return { user };
  };

  const updateUser = (id, updates) => {
    const user = getUser(id);
    if (!user) return;
    const updated = { ...user, ...updates };
    saveUser(updated);
    broadcast('user:updated', updated);
    return updated;
  };

  /* ── Current user session ── */
  const getCurrentUser = () => get(K.CURRENT);
  const setCurrentUser = (user) => set(K.CURRENT, user);
  const clearCurrentUser = () => localStorage.removeItem(K.CURRENT);

  /* ══════════════════════ ONLINE STATUS ══════════════════════ */

  const getOnlineMap = () => get(K.ONLINE) || {};

  const setOnline = (userId, online) => {
    const map = getOnlineMap();
    map[userId] = { online, lastSeen: Date.now() };
    set(K.ONLINE, map);
    broadcast('online:changed', { userId, online, lastSeen: Date.now() });
  };

  const isOnline = (userId) => {
    const map = getOnlineMap();
    return map[userId]?.online || false;
  };

  const getLastSeen = (userId) => {
    const map = getOnlineMap();
    return map[userId]?.lastSeen || null;
  };

  /* ══════════════════════ CONVERSATIONS ══════════════════════ */

  const getConvs = () => get(K.CONVS) || {};

  const getConv = (id) => getConvs()[id] || null;

  const saveConv = (conv) => {
    const convs = getConvs();
    convs[conv.id] = conv;
    set(K.CONVS, convs);
  };

  /**
   * Get or create a conversation between two users.
   */
  const getOrCreateConv = (myId, otherId) => {
    const convs = getConvs();
    // Find existing
    const existing = Object.values(convs).find(c =>
      c.participants.includes(myId) && c.participants.includes(otherId)
    );
    if (existing) return existing;
    // Create new
    const conv = {
      id: uid(),
      participants: [myId, otherId],
      lastMessage: null,
      unreadCount: { [myId]: 0, [otherId]: 0 },
      createdAt: Date.now(),
    };
    convs[conv.id] = conv;
    set(K.CONVS, convs);
    broadcast('conv:created', conv);
    return conv;
  };

  /**
   * Get all conversations for a user, sorted by last message time.
   */
  const getConvsForUser = (userId) => {
    const convs = getConvs();
    return Object.values(convs)
      .filter(c => c.participants.includes(userId))
      .sort((a, b) => {
        const ta = a.lastMessage?.timestamp || a.createdAt;
        const tb = b.lastMessage?.timestamp || b.createdAt;
        return tb - ta;
      });
  };

  const markConvRead = (convId, userId) => {
    const conv = getConv(convId);
    if (!conv) return;
    conv.unreadCount[userId] = 0;
    saveConv(conv);
    broadcast('conv:read', { convId, userId });
  };

  /* ══════════════════════ MESSAGES ══════════════════════ */

  const getMsgs = () => get(K.MESSAGES) || {};

  /**
   * Get messages for a conversation.
   */
  const getMsgsForConv = (convId) => {
    const all = getMsgs();
    return Object.values(all)
      .filter(m => m.conversationId === convId)
      .sort((a, b) => a.timestamp - b.timestamp);
  };

  /**
   * Send a message.
   */
  const sendMessage = ({ convId, senderId, type = 'text', content = '', mediaData = null,
    mediaDuration = null, mediaType = null, replyTo = null, sticker = null }) => {
    const msg = {
      id: uid(),
      conversationId: convId,
      senderId,
      type,
      content,
      mediaData,
      mediaDuration,
      mediaType,
      replyTo,
      sticker,
      reactions: {},
      status: 'sent',
      deleted: false,
      timestamp: Date.now(),
    };
    const all = getMsgs();
    all[msg.id] = msg;
    set(K.MESSAGES, all);

    // Update conversation last message
    const conv = getConv(convId);
    if (conv) {
      const otherId = conv.participants.find(p => p !== senderId);
      conv.lastMessage = {
        id: msg.id, senderId, type, content,
        timestamp: msg.timestamp, status: 'sent',
      };
      conv.unreadCount[otherId] = (conv.unreadCount[otherId] || 0) + 1;
      saveConv(conv);
    }

    broadcast('message:new', msg);
    broadcast('conv:updated', conv);
    return msg;
  };

  /**
   * Update message status (sent → delivered → seen).
   */
  const setMsgStatus = (msgId, status) => {
    const all = getMsgs();
    if (!all[msgId]) return;
    all[msgId].status = status;
    set(K.MESSAGES, all);
    broadcast('message:status', { msgId, status });
  };

  /**
   * Delete a message (soft delete).
   */
  const deleteMessage = (msgId) => {
    const all = getMsgs();
    if (!all[msgId]) return;
    all[msgId].deleted = true;
    all[msgId].content = '';
    all[msgId].mediaData = null;
    set(K.MESSAGES, all);
    broadcast('message:deleted', { msgId });
  };

  /**
   * Add a reaction to a message.
   */
  const reactToMessage = (msgId, userId, emoji) => {
    const all = getMsgs();
    if (!all[msgId]) return;
    const msg = all[msgId];
    if (!msg.reactions) msg.reactions = {};
    if (!msg.reactions[emoji]) msg.reactions[emoji] = [];
    const idx = msg.reactions[emoji].indexOf(userId);
    if (idx > -1) msg.reactions[emoji].splice(idx, 1); // toggle off
    else msg.reactions[emoji].push(userId);
    set(K.MESSAGES, all);
    broadcast('message:reaction', { msgId, reactions: msg.reactions });
    return msg.reactions;
  };

  /* ══════════════════════ TYPING ══════════════════════ */

  const getTyping = () => get(K.TYPING) || {};

  const setTyping = (convId, userId, isTyping) => {
    const t = getTyping();
    if (!t[convId]) t[convId] = {};
    t[convId][userId] = isTyping ? Date.now() : false;
    set(K.TYPING, t);
    broadcast('typing', { convId, userId, isTyping });
  };

  const isTyping = (convId, userId) => {
    const t = getTyping();
    const ts = t[convId]?.[userId];
    if (!ts) return false;
    return Date.now() - ts < 4000; // typing expires after 4s
  };

  /* ══════════════════════ CALL LOG ══════════════════════ */

  const getCallLog = () => get(K.CALLS) || [];

  const addCallLog = (entry) => {
    const log = getCallLog();
    log.unshift({ id: uid(), ...entry, timestamp: Date.now() });
    if (log.length > 100) log.splice(100);
    set(K.CALLS, log);
  };

  /* ══════════════════════ SEED DEMO DATA ══════════════════════ */

  const seedDemo = () => {
    if (get('connect_seeded')) return;

    // Create demo accounts
    createUser({ id: '12345678', name: 'Alice Chen', password: 'demo1234', avatar: null });
    createUser({ id: '87654321', name: 'Bob Martin', password: 'demo1234', avatar: null });
    createUser({ id: '11223344', name: 'Charlie', password: 'demo1234', avatar: null });
    createUser({ id: '55667788', name: 'Diana', password: 'demo1234', avatar: null });

    // Create conversations with demo messages
    const conv1 = getOrCreateConv('12345678', '87654321');
    const conv2 = getOrCreateConv('12345678', '11223344');

    const msgs1 = [
      { convId: conv1.id, senderId: '87654321', content: 'Hey! How are you doing? 👋', timestamp: Date.now() - 86400000 },
      { convId: conv1.id, senderId: '12345678', content: "I'm great, thanks! Just checking out this new app 😄", timestamp: Date.now() - 86350000 },
      { convId: conv1.id, senderId: '87654321', content: 'It looks really cool! Love the design', timestamp: Date.now() - 86300000 },
      { convId: conv1.id, senderId: '12345678', content: 'Yeah! You can send voice messages, images, and even do video calls 🎥', timestamp: Date.now() - 3600000 },
      { convId: conv1.id, senderId: '87654321', content: 'Wow that\'s amazing! Let\'s try a call later 📞', timestamp: Date.now() - 1800000 },
    ];

    const all = getMsgs();
    msgs1.forEach(m => {
      const msg = { id: uid(), type: 'text', mediaData: null, mediaDuration: null, replyTo: null, reactions: {}, status: 'seen', deleted: false, ...m };
      all[msg.id] = msg;
    });

    const msgs2 = [
      { convId: conv2.id, senderId: '11223344', content: 'Hey! Did you try Connect yet?', timestamp: Date.now() - 7200000 },
      { convId: conv2.id, senderId: '12345678', content: 'Yes! It\'s awesome 🔥', timestamp: Date.now() - 7100000 },
    ];
    msgs2.forEach(m => {
      const msg = { id: uid(), type: 'text', mediaData: null, mediaDuration: null, replyTo: null, reactions: {}, status: 'seen', deleted: false, ...m };
      all[msg.id] = msg;
    });
    set(K.MESSAGES, all);

    // Update last messages on convs
    const convs = getConvs();
    const lastMsg1 = msgs1[msgs1.length - 1];
    convs[conv1.id].lastMessage = { ...lastMsg1, type: 'text', id: 'demo-last-1' };
    const lastMsg2 = msgs2[msgs2.length - 1];
    convs[conv2.id].lastMessage = { ...lastMsg2, type: 'text', id: 'demo-last-2' };
    set(K.CONVS, convs);

    set('connect_seeded', true);
  };

  /* ── Public API ── */
  return {
    /* Events */ on, off, broadcast,
    /* Users  */ getUsers, getUser, createUser, updateUser, getCurrentUser, setCurrentUser, clearCurrentUser,
    /* Online */ setOnline, isOnline, getLastSeen,
    /* Convs  */ getConvs, getConv, getOrCreateConv, getConvsForUser, markConvRead,
    /* Msgs   */ getMsgsForConv, sendMessage, setMsgStatus, deleteMessage, reactToMessage,
    /* Typing */ setTyping, isTyping,
    /* Calls  */ getCallLog, addCallLog,
    /* Seed   */ seedDemo,
    /* Util   */ uid,
  };
})();
