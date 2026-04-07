/**
 * media.js — Multimedia Handling
 * Voice message recording (MediaRecorder), image/video upload (FileReader → base64).
 */

const Media = (() => {

  /* ═══════════════ VOICE RECORDING ═══════════════ */
  let mediaRecorder = null;
  let audioChunks   = [];
  let recordStart   = 0;
  let recordTimer   = null;

  /**
   * Start recording a voice message.
   * @param {Function} onTick - called every second with elapsed seconds
   * @param {Function} onStop - called with { blob, duration, base64 } when recording ends
   */
  const startRecording = async (onTick, onStop) => {
    if (mediaRecorder && mediaRecorder.state === 'recording') return;

    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (e) {
      throw new Error('Microphone access denied. Please allow microphone access to send voice messages.');
    }

    audioChunks = [];
    mediaRecorder = new MediaRecorder(stream, { mimeType: getSupportedMimeType() });
    recordStart = Date.now();

    mediaRecorder.addEventListener('dataavailable', (e) => {
      if (e.data.size > 0) audioChunks.push(e.data);
    });

    mediaRecorder.addEventListener('stop', async () => {
      stream.getTracks().forEach(t => t.stop());
      clearInterval(recordTimer);
      const duration = (Date.now() - recordStart) / 1000;
      const blob = new Blob(audioChunks, { type: getSupportedMimeType() });
      const base64 = await blobToBase64(blob);
      onStop({ blob, duration, base64 });
    });

    mediaRecorder.start(200); // collect in 200ms chunks

    // Tick every second
    let elapsed = 0;
    recordTimer = setInterval(() => { elapsed++; onTick?.(elapsed); }, 1000);
  };

  const stopRecording = () => {
    if (mediaRecorder && mediaRecorder.state === 'recording') {
      mediaRecorder.stop();
    }
    clearInterval(recordTimer);
  };

  const cancelRecording = () => {
    if (mediaRecorder) {
      mediaRecorder.removeEventListener('stop', () => {});
      try { mediaRecorder.stop(); } catch {}
      mediaRecorder = null;
    }
    clearInterval(recordTimer);
    audioChunks = [];
  };

  const isRecording = () => mediaRecorder?.state === 'recording';

  const getSupportedMimeType = () => {
    const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
    for (const t of types) { if (MediaRecorder.isTypeSupported(t)) return t; }
    return '';
  };

  /* ═══════════════ IMAGE / VIDEO UPLOAD ═══════════════ */

  /**
   * Open file picker for images.
   * @returns {Promise<{base64, file}>}
   */
  const pickImage = () => pickFile('image/*');

  /**
   * Open file picker for videos.
   * @returns {Promise<{base64, file}>}
   */
  const pickVideo = () => pickFile('video/*');

  /**
   * Open file picker for any file.
   */
  const pickFile = (accept = '*/*') => {
    return new Promise((resolve, reject) => {
      const input = document.createElement('input');
      input.type = 'file'; input.accept = accept; input.style.display = 'none';
      input.addEventListener('change', async () => {
        const file = input.files[0];
        if (!file) { reject(new Error('No file selected')); return; }

        // Size check: max 10MB
        if (file.size > 10 * 1024 * 1024) {
          reject(new Error('File too large (max 10MB)')); return;
        }

        const base64 = await fileToBase64(file);
        resolve({ base64, file, name: file.name, size: file.size, type: file.type });
        input.remove();
      });
      document.body.appendChild(input);
      input.click();
    });
  };

  /* ═══════════════ HELPERS ═══════════════ */

  const blobToBase64 = (blob) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload  = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });

  const fileToBase64 = (file) => blobToBase64(file);

  /**
   * Format seconds → "1:23"
   */
  const fmtDuration = (sec) => {
    const s = Math.floor(sec), m = Math.floor(s / 60);
    return `${m}:${(s % 60).toString().padStart(2,'0')}`;
  };

  /**
   * Send an image message.
   */
  const sendImage = async (convId, senderId, captionText = '') => {
    const { base64, file } = await pickImage();
    return Store.sendMessage({
      convId, senderId, type: 'image',
      content: captionText, mediaData: base64, mediaType: file.type,
    });
  };

  /**
   * Send a video message.
   */
  const sendVideo = async (convId, senderId) => {
    const { base64, file } = await pickVideo();
    return Store.sendMessage({
      convId, senderId, type: 'video',
      content: '', mediaData: base64, mediaType: file.type,
    });
  };

  /**
   * Send a voice message.
   */
  const sendVoice = (convId, senderId, base64, duration) => {
    return Store.sendMessage({
      convId, senderId, type: 'voice',
      content: '', mediaData: base64, mediaDuration: duration,
    });
  };

  /**
   * Pick and set a profile photo. Returns base64.
   */
  const pickProfilePhoto = async () => {
    const { base64 } = await pickFile('image/*');
    return base64;
  };

  return {
    startRecording, stopRecording, cancelRecording, isRecording,
    pickImage, pickVideo, pickFile,
    sendImage, sendVideo, sendVoice,
    pickProfilePhoto,
    blobToBase64, fileToBase64, fmtDuration,
  };
})();
