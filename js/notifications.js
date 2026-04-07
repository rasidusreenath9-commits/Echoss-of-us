/**
 * notifications.js — Push & In-App Notifications
 * Browser Notification API for background alerts, in-app badge management.
 */

const Notifications = (() => {

  let currentUser = null;
  let enabled = true;

  const init = (user) => {
    currentUser = user;
    enabled = user?.settings?.notifications !== false;
  };

  /* ── Request browser notification permission ── */
  const requestPermission = async () => {
    if (!('Notification' in window)) return false;
    if (Notification.permission === 'granted') return true;
    if (Notification.permission === 'denied') return false;
    const perm = await Notification.requestPermission();
    return perm === 'granted';
  };

  /**
   * Show a browser notification for a new message.
   * Only fires when the tab is not focused.
   */
  const notifyMessage = async (senderName, content, avatar = null) => {
    if (!enabled) return;
    if (document.hasFocus()) return; // Don't show if tab is focused

    const granted = await requestPermission();
    if (!granted) return;

    const opts = {
      body: content ? (content.length > 80 ? content.slice(0, 80) + '…' : content) : 'Sent you a message',
      icon: avatar || 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="%231D6AF0"/><text x="32" y="42" font-size="32" text-anchor="middle" fill="white">💬</text></svg>',
      badge: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="32" fill="%231D6AF0"/></svg>',
      vibrate: [200, 100, 200],
      tag: `connect-msg-${Date.now()}`,
      renotify: true,
    };

    try {
      const notif = new Notification(`${senderName} — Connect`, opts);
      notif.addEventListener('click', () => { window.focus(); notif.close(); });
      setTimeout(() => notif.close(), 5000);
    } catch (e) {
      console.warn('Notification failed:', e);
    }
  };

  /**
   * Show a notification for an incoming call.
   */
  const notifyCall = async (callerName, callType) => {
    if (document.hasFocus()) return;
    const granted = await requestPermission();
    if (!granted) return;

    try {
      const notif = new Notification(`📞 Incoming ${callType} call — ${callerName}`, {
        body: 'Tap to open Connect and answer',
        vibrate: [300, 100, 300, 100, 300],
        requireInteraction: true,
      });
      notif.addEventListener('click', () => { window.focus(); notif.close(); });
    } catch {}
  };

  /* ── Update page title badge ── */
  let titleBase = document.title;
  const updateTitleBadge = (unreadCount) => {
    if (unreadCount > 0) {
      document.title = `(${unreadCount > 99 ? '99+' : unreadCount}) ${titleBase}`;
      // Update favicon (optional visual cue)
    } else {
      document.title = titleBase;
    }
  };

  /* ── Toggle notifications setting ── */
  const setEnabled = (val) => {
    enabled = val;
    if (currentUser) {
      Store.updateUser(currentUser.id, {
        settings: { ...currentUser.settings, notifications: val }
      });
    }
    if (val) requestPermission();
  };

  const isEnabled = () => enabled;

  return {
    init,
    requestPermission,
    notifyMessage,
    notifyCall,
    updateTitleBadge,
    setEnabled,
    isEnabled,
  };
})();
