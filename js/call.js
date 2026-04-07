/**
 * call.js — WebRTC Voice & Video Calling
 * Peer-to-peer calls using RTCPeerConnection.
 * Signaling is done via BroadcastChannel (works between tabs of the same browser).
 * For cross-device calls, replace with a WebSocket / Firebase signaling server.
 */

const CallManager = (() => {

  let currentUser  = null;
  let peerConn     = null;
  let localStream  = null;
  let callTimer    = null;
  let callSeconds  = 0;
  let activeCallId = null;
  let callType     = 'voice'; // 'voice' | 'video'
  let isCaller     = false;
  let remoteUserId = null;
  let onCallEnd    = null;

  /* ── ICE Servers (STUN) ── */
  const ICE_SERVERS = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ];

  /* ── BroadcastChannel for signaling ── */
  const sigChannel = new BroadcastChannel('connect_signal');

  /* ── Init ── */
  const init = (user, onEndCallback) => {
    currentUser = user;
    onCallEnd   = onEndCallback;
    sigChannel.onmessage = handleSignal;
  };

  /* ═══════════════ OUTGOING CALL ═══════════════ */

  /**
   * Initiate a call to another user.
   * @param {string} targetUserId
   * @param {'voice'|'video'} type
   */
  const startCall = async (targetUserId, type = 'voice') => {
    if (peerConn) return; // already in a call
    callType     = type;
    isCaller     = true;
    remoteUserId = targetUserId;
    activeCallId = Store.uid();

    try {
      localStream = await navigator.mediaDevices.getUserMedia(
        type === 'video' ? { audio: true, video: true } : { audio: true, video: false }
      );
    } catch (e) {
      UI.toast('Could not access microphone/camera. Please check permissions.', 'error');
      return;
    }

    peerConn = createPeerConnection();

    localStream.getTracks().forEach(t => peerConn.addTrack(t, localStream));

    // Attach local video
    const localVid = document.getElementById('localVideo');
    if (localVid && type === 'video') { localVid.srcObject = localStream; localVid.muted = true; }

    showCallOverlay({ targetUser: Store.getUser(targetUserId), type, state: 'calling' });

    // Create and send offer
    const offer = await peerConn.createOffer();
    await peerConn.setLocalDescription(offer);

    signal(targetUserId, { type: 'offer', offer, callType: type, callId: activeCallId, callerId: currentUser.id });
  };

  /* ═══════════════ INCOMING CALL ═══════════════ */

  const handleSignal = async (event) => {
    const { to, from, type, offer, answer, candidate, callType: ct, callId, callerId } = event.data || {};
    if (to && to !== currentUser?.id) return; // not for us

    switch (type) {
      case 'offer':
        await handleOffer({ from: from || callerId, offer, callType: ct, callId });
        break;
      case 'answer':
        if (peerConn) await peerConn.setRemoteDescription(new RTCSessionDescription(answer));
        break;
      case 'ice':
        if (peerConn && candidate) {
          try { await peerConn.addIceCandidate(new RTCIceCandidate(candidate)); } catch {}
        }
        break;
      case 'reject':
        UI.toast(`${Store.getUser(from)?.name || 'User'} declined the call`, 'info');
        endCall(false);
        break;
      case 'end':
        if (activeCallId === callId || !callId) endCall(false);
        break;
    }
  };

  const handleOffer = async ({ from, offer, callType: ct, callId }) => {
    if (peerConn) {
      // Already in a call — reject
      signal(from, { type: 'reject', reason: 'busy' });
      return;
    }
    callType     = ct || 'voice';
    isCaller     = false;
    remoteUserId = from;
    activeCallId = callId;

    showIncomingCall({ callerId: from, callType: ct, offer });
  };

  const acceptCall = async (offer) => {
    try {
      localStream = await navigator.mediaDevices.getUserMedia(
        callType === 'video' ? { audio: true, video: true } : { audio: true, video: false }
      );
    } catch (e) {
      UI.toast('Could not access microphone/camera.', 'error');
      signal(remoteUserId, { type: 'reject', reason: 'no_media' });
      return;
    }

    peerConn = createPeerConnection();
    localStream.getTracks().forEach(t => peerConn.addTrack(t, localStream));

    const localVid = document.getElementById('localVideo');
    if (localVid && callType === 'video') { localVid.srcObject = localStream; localVid.muted = true; }

    await peerConn.setRemoteDescription(new RTCSessionDescription(offer));
    const answer = await peerConn.createAnswer();
    await peerConn.setLocalDescription(answer);

    signal(remoteUserId, { type: 'answer', answer, callId: activeCallId });

    // Remove incoming UI, show call overlay
    document.getElementById('incoming-call-overlay')?.remove();
    showCallOverlay({ targetUser: Store.getUser(remoteUserId), type: callType, state: 'connected' });
    startCallTimer();
  };

  const rejectCall = () => {
    signal(remoteUserId, { type: 'reject', callId: activeCallId });
    document.getElementById('incoming-call-overlay')?.remove();
    remoteUserId = null;
    activeCallId = null;
  };

  /* ═══════════════ PEER CONNECTION ═══════════════ */

  const createPeerConnection = () => {
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });

    pc.addEventListener('icecandidate', (e) => {
      if (e.candidate) signal(remoteUserId, { type: 'ice', candidate: e.candidate, callId: activeCallId });
    });

    pc.addEventListener('track', (e) => {
      const remoteVid = document.getElementById('remoteVideo');
      if (remoteVid) {
        remoteVid.srcObject = e.streams[0];
        remoteVid.play().catch(() => {});
      }
      // Connected — start timer
      if (!callTimer) { startCallTimer(); updateCallStatus('Connected'); }
    });

    pc.addEventListener('connectionstatechange', () => {
      if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') {
        endCall(false);
      }
    });

    return pc;
  };

  /* ═══════════════ CALL CONTROLS ═══════════════ */

  let muted   = false;
  let camOff  = false;
  let speaker = true;

  const toggleMute = () => {
    if (!localStream) return;
    muted = !muted;
    localStream.getAudioTracks().forEach(t => t.enabled = !muted);
    updateCtrlBtn('ctrl-mute', muted ? '🔇' : '🎤', muted ? 'Muted' : 'Mute', muted);
    return muted;
  };

  const toggleCamera = () => {
    if (!localStream) return;
    camOff = !camOff;
    localStream.getVideoTracks().forEach(t => t.enabled = !camOff);
    updateCtrlBtn('ctrl-camera', camOff ? '📷' : '📹', camOff ? 'Cam Off' : 'Camera', camOff);
    return camOff;
  };

  const toggleSpeaker = () => {
    speaker = !speaker;
    updateCtrlBtn('ctrl-speaker', speaker ? '🔊' : '🔈', speaker ? 'Speaker' : 'Earpiece', !speaker);
    return speaker;
  };

  const endCall = (notifyRemote = true) => {
    if (notifyRemote && remoteUserId && activeCallId) {
      signal(remoteUserId, { type: 'end', callId: activeCallId });
    }
    // Log call
    if (activeCallId && remoteUserId) {
      Store.addCallLog({
        type: callType, direction: isCaller ? 'outgoing' : 'incoming',
        remoteUserId, duration: callSeconds,
        status: callSeconds > 0 ? 'completed' : (isCaller ? 'cancelled' : 'missed'),
      });
    }
    // Cleanup
    clearInterval(callTimer); callTimer = null; callSeconds = 0;
    peerConn?.close(); peerConn = null;
    localStream?.getTracks().forEach(t => t.stop()); localStream = null;
    activeCallId = null; remoteUserId = null;
    muted = false; camOff = false;
    // Remove overlays
    document.getElementById('call-overlay')?.remove();
    document.getElementById('incoming-call-overlay')?.remove();
    onCallEnd?.();
  };

  /* ═══════════════ TIMER ═══════════════ */

  const startCallTimer = () => {
    clearInterval(callTimer);
    callSeconds = 0;
    callTimer = setInterval(() => {
      callSeconds++;
      const el = document.getElementById('call-timer');
      if (el) {
        const m = Math.floor(callSeconds / 60), s = callSeconds % 60;
        el.textContent = `${m.toString().padStart(2,'0')}:${s.toString().padStart(2,'0')}`;
      }
    }, 1000);
  };

  /* ═══════════════ SIGNALING HELPER ═══════════════ */

  const signal = (to, data) => sigChannel.postMessage({ to, from: currentUser.id, ...data });

  /* ═══════════════ UI: INCOMING CALL OVERLAY ═══════════════ */

  const showIncomingCall = ({ callerId, callType: ct, offer }) => {
    const caller = Store.getUser(callerId);
    const av = caller?.avatar ? `<img src="${caller.avatar}" style="width:100%;height:100%;object-fit:cover;border-radius:50%"/>` : (caller?.name || '?').charAt(0).toUpperCase();

    const overlay = document.createElement('div');
    overlay.id = 'incoming-call-overlay';
    overlay.className = 'incoming-call';
    overlay.innerHTML = `
      <div style="font-size:48px;margin-bottom:8px">📞</div>
      <div class="incoming-label">Incoming ${ct === 'video' ? 'Video' : 'Voice'} Call</div>
      <div class="call-avatar call-avatar-2xl" style="width:110px;height:110px;border-radius:50%;background:rgba(255,255,255,.12);display:flex;align-items:center;justify-content:center;font-size:44px;font-weight:700;color:white;margin:8px 0;border:3px solid rgba(255,255,255,.2)">${av}</div>
      <div class="incoming-name">${caller?.name || 'Unknown'}</div>
      <div class="incoming-type">ID: ${callerId}</div>
      <div class="incoming-actions">
        <button class="call-action-btn" id="btn-decline">
          <div class="call-action-circle decline">📵</div>
          <span class="call-action-label">Decline</span>
        </button>
        <button class="call-action-btn" id="btn-accept">
          <div class="call-action-circle accept">📞</div>
          <span class="call-action-label">Accept</span>
        </button>
      </div>`;
    document.body.appendChild(overlay);

    document.getElementById('btn-accept')?.addEventListener('click', () => acceptCall(offer));
    document.getElementById('btn-decline')?.addEventListener('click', rejectCall);

    // Play ringtone (browser beep simulation)
    playRingtone();
  };

  /* ═══════════════ UI: ACTIVE CALL OVERLAY ═══════════════ */

  const showCallOverlay = ({ targetUser, type, state }) => {
    document.getElementById('call-overlay')?.remove();
    const av = targetUser?.avatar
      ? `<img src="${targetUser.avatar}" style="width:100%;height:100%;object-fit:cover;border-radius:50%"/>`
      : (targetUser?.name || '?').charAt(0).toUpperCase();

    const overlay = document.createElement('div');
    overlay.id = 'call-overlay';
    overlay.className = 'call-overlay';
    overlay.innerHTML = `
      <div class="call-bg"></div>
      <div class="call-video-container" ${type !== 'video' ? 'style="display:none"' : ''}>
        <video id="remoteVideo" autoplay playsinline></video>
        <video id="localVideo" autoplay playsinline muted></video>
      </div>
      <div class="call-top">
        <button class="call-minimize" id="call-minimize-btn">⌄</button>
        <span class="call-signal">🔒 Encrypted</span>
      </div>
      <div class="call-center" ${type === 'video' ? 'style="margin-top:auto"' : ''}>
        <div class="call-avatar-wrap">
          <div class="call-ring-1"></div>
          <div class="call-ring-2"></div>
          <div class="call-avatar">${av}</div>
        </div>
        <div class="call-name">${targetUser?.name || 'Unknown'}</div>
        <div class="call-status" id="call-status-text">${state === 'connected' ? '🟢 Connected' : '📡 Calling…'}</div>
        <div class="call-timer hidden" id="call-timer">00:00</div>
      </div>
      <div class="call-controls">
        <button class="call-ctrl-btn" id="ctrl-mute" onclick="CallManager.toggleMute()">
          <div class="ctrl-circle" id="ctrl-mute-circle">🎤</div>
          <span class="call-ctrl-label">Mute</span>
        </button>
        ${type === 'video' ? `
        <button class="call-ctrl-btn" id="ctrl-camera" onclick="CallManager.toggleCamera()">
          <div class="ctrl-circle" id="ctrl-camera-circle">📹</div>
          <span class="call-ctrl-label">Camera</span>
        </button>` : ''}
        <button class="call-ctrl-btn end" onclick="CallManager.endCall(true)">
          <div class="ctrl-circle danger">📵</div>
          <span class="call-ctrl-label">End</span>
        </button>
        <button class="call-ctrl-btn" id="ctrl-speaker" onclick="CallManager.toggleSpeaker()">
          <div class="ctrl-circle" id="ctrl-speaker-circle">🔊</div>
          <span class="call-ctrl-label">Speaker</span>
        </button>
      </div>`;
    document.body.appendChild(overlay);

    document.getElementById('call-minimize-btn')?.addEventListener('click', () => overlay.style.transform = 'scale(0.9) translateY(-20px)');

    if (state === 'connected') {
      document.getElementById('call-timer')?.classList.remove('hidden');
    }
  };

  const updateCallStatus = (text) => {
    const el = document.getElementById('call-status-text');
    if (el) el.textContent = text;
    document.getElementById('call-timer')?.classList.remove('hidden');
  };

  const updateCtrlBtn = (id, icon, label, active) => {
    const circle = document.getElementById(`${id}-circle`);
    const btn    = document.getElementById(id);
    if (circle) { circle.textContent = icon; circle.classList.toggle('active', active); }
    if (btn) btn.querySelector('.call-ctrl-label').textContent = label;
  };

  /* ── Ringtone (Web Audio API synthetic) ── */
  const playRingtone = () => {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      let startTime = ctx.currentTime;
      for (let i = 0; i < 3; i++) {
        const osc = ctx.createOscillator(); const gain = ctx.createGain();
        osc.connect(gain); gain.connect(ctx.destination);
        osc.frequency.value = 440; gain.gain.value = 0.15;
        osc.start(startTime); osc.stop(startTime + 0.3);
        startTime += 0.5;
      }
      setTimeout(() => ctx.close(), 3000);
    } catch {}
  };

  return {
    init, startCall, endCall, rejectCall,
    toggleMute, toggleCamera, toggleSpeaker,
    isInCall: () => !!peerConn || !!activeCallId,
  };
})();
