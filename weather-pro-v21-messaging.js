/* Weather Pro V21 Messaging Upgrade
 * Compatible with the existing Firebase 10.12 compat SDK and chats/{chatId} schema.
 * Media is stored as bounded Base64 chunks in Firestore; Firebase Storage is not used.
 * Direct calls use WebRTC + Firestore signaling. Camera/microphone require HTTPS or localhost.
 */
(function () {
  'use strict';

  const MAX_MEDIA_BYTES = 6 * 1024 * 1024;
  const MEDIA_CHUNK_CHARS = 380000;
  const MAX_VOICE_MS = 180000;
  const MAX_VIDEO_NOTE_MS = 60000;
  // STUN discovers peer addresses. A TURN relay can be supplied in the
  // optional V23 config for networks that block direct peer-to-peer traffic.
  const RTC_CONFIG = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun.cloudflare.com:3478' },
      ...((Array.isArray(window.WP23_TURN_SERVERS) ? window.WP23_TURN_SERVERS : [])
        .filter(server => server && server.urls && (String(server.urls).startsWith('turn:') || String(server.urls).startsWith('turns:')))
        .map(server => ({ urls: server.urls, username: String(server.username || ''), credential: String(server.credential || '') })))
    ],
    iceCandidatePoolSize: 4,
    bundlePolicy: 'max-bundle'
  };

  let mediaRecorder = null;
  let mediaStream = null;
  let voiceSessionId = 0;
  let voiceStartPending = false;
  let voiceChunks = [];
  let voiceTimer = null;
  let videoRecorder = null;
  let videoStream = null;
  let videoChunks = [];
  let videoTimer = null;
  let videoStartedAt = 0;
  let videoNoteBlob = null;
  let videoNoteUrl = '';
  const discardedVideoRecorders = new WeakSet();
  const discardedVoiceRecorders = new WeakSet();
  let videoSessionId = 0;
  let callSessionId = 0;
  let callPc = null;
  let callLocalStream = null;
  let callRemoteStream = null;
  let currentCallId = null;
  let currentCallKind = null;
  let currentCallRole = null;
  let currentCallPeerUid = null;
  let incomingUnsubscribe = null;
  let authUserUid = '';
  let callUnsubscribe = null;
  let localCandidateUnsubscribe = null;
  let remoteCandidateUnsubscribe = null;
  let pendingIncoming = null;
  let callHandled = new Set();
  let pendingCandidates = [];
  let settingRemoteDescription = false;
  let callTimeout = null;
  let callConnectedAt = 0;
  let callDurationTimer = null;
  let callSpeakerEnabled = true;
  // Voice activity detection is client-side only; audio is never recorded or uploaded by this monitor.
  let callVoiceAudioContext = null;
  let callVoiceFrame = 0;
  const callVoiceMonitors = new Map();
  const callVoiceState = { local: false, remote: false };
  let uploadBusy = false;
  let objectUrls = new Map();
  let mediaLoads = new Map();
  let activeMediaChatId = '';
  let replyTarget = null;
  let activePinnedMessageId = '';
  let reactionChatId = '';
  const reactionUnsubscribers = new Map();
  const reactionState = new Map();
  const REACTION_TYPES = {
    like: { icon: 'fa-thumbs-up', label: 'Нравится' },
    heart: { icon: 'fa-heart', label: 'Сердце' },
    laugh: { icon: 'fa-face-laugh', label: 'Смешно' },
    wow: { icon: 'fa-face-surprise', label: 'Удивлён' },
    sad: { icon: 'fa-face-sad-tear', label: 'Грустно' }
  };
  const publicProfileCache = new Map();
  const publicProfileLoads = new Map();

  const $ = id => document.getElementById(id);
  const safeText = value => String(value == null ? '' : value);
  const esc = value => safeText(value).replace(/[&<>"']/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[ch]));
  const notify = (message, error = false) => {
    if (typeof window.showNotification === 'function') window.showNotification(message, error);
    else console[error ? 'warn' : 'info']('[WeatherPro/Chat]', message);
  };
  const stamp = () => firebase.firestore.FieldValue.serverTimestamp();
  const getUid = () => (typeof fbAuth !== 'undefined' && fbAuth?.currentUser?.uid) || (typeof fbUser !== 'undefined' && fbUser?.uid) || '';
  const chatRefCollections = new Map();
  const getChatRef = chatId => fbDb.collection(chatRefCollections.get(chatId) || 'chats').doc(chatId);
  const getMediaRef = (chatId, mediaId) => getChatRef(chatId).collection('media').doc(mediaId);
  const isSafeRasterImageType = type => /^image\/(jpeg|png|webp|gif|avif|bmp|x-icon)$/i.test(String(type || ''));
  const cleanName = (name, fallback = 'Файл') => safeText(name || fallback).replace(/[\u0000-\u001f]/g, '').slice(0, 120) || fallback;
  const formatTime = seconds => {
    if (!Number.isFinite(seconds)) return '0:00';
    const n = Math.max(0, Math.floor(seconds));
    return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
  };
  const randomId = () => {
    const raw = window.crypto?.randomUUID ? window.crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
  };
  const setProgress = (percent, visible = true) => {
    const wrap = $('wp21UploadProgress');
    const bar = $('wp21UploadProgressBar');
    if (wrap) wrap.hidden = !visible;
    if (bar) bar.style.width = `${Math.max(0, Math.min(100, percent))}%`;
  };

  function releaseObjectUrls(chatId) {
    for (const [key, url] of objectUrls.entries()) {
      if (!chatId || key.startsWith(`${chatId}:`)) {
        URL.revokeObjectURL(url);
        objectUrls.delete(key);
      }
    }
  }

  function fileToBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || '');
        // MIME types from MediaRecorder may contain commas, for example
        // video/webm;codecs=vp8,opus. The first comma is therefore NOT
        // necessarily the data-URL separator; the final comma is.
        const comma = result.lastIndexOf(',');
        if (comma < 0 || !/^data:[\s\S]*;base64$/i.test(result.slice(0, comma))) {
          return reject(new Error('Не удалось прочитать файл: некорректный Base64 data URL.'));
        }
        resolve(result.slice(comma + 1));
      };
      reader.onerror = () => reject(reader.error || new Error('Ошибка чтения файла.'));
      reader.readAsDataURL(file);
    });
  }

  async function optimizeChatImage(file) {
    if (!isSafeRasterImageType(file.type) || file.type === 'image/gif' || file.size <= 3 * 1024 * 1024) return file;
    let decoded;
    let cleanup = () => {};
    try {
      if (typeof createImageBitmap === 'function') {
        decoded = await createImageBitmap(file);
        cleanup = () => decoded?.close?.();
      } else {
        const url = URL.createObjectURL(file);
        const img = new Image();
        await new Promise((resolve, reject) => {
          img.onload = resolve;
          img.onerror = () => reject(new Error('Не удалось открыть изображение.'));
          img.src = url;
        });
        decoded = img;
        cleanup = () => URL.revokeObjectURL(url);
      }
      const width0 = decoded.width || decoded.naturalWidth;
      const height0 = decoded.height || decoded.naturalHeight;
      const scale = Math.min(1, 2400 / Math.max(width0, height0));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(width0 * scale));
      canvas.height = Math.max(1, Math.round(height0 * scale));
      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) return file;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(decoded, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.84));
      if (!blob || blob.size >= file.size || blob.size > MAX_MEDIA_BYTES) return file;
      const base = cleanName(file.name, 'photo').replace(/\.[^.]+$/, '');
      return new File([blob], `${base}.jpg`, { type: 'image/jpeg', lastModified: Date.now() });
    } catch (error) {
      console.warn('[WeatherPro/V21] Image optimization skipped:', error);
      return file;
    } finally {
      try { cleanup(); } catch (_) {}
    }
  }

  async function writeMedia(chatId, file, ownerUid) {
    const mediaId = randomId();
    const base64 = await fileToBase64(file);
    if (getUid() !== ownerUid || activeChatId !== chatId) throw new Error('Отправка отменена: вы переключили аккаунт или диалог.');
    const chunks = [];
    for (let i = 0; i < base64.length; i += MEDIA_CHUNK_CHARS) chunks.push(base64.slice(i, i + MEDIA_CHUNK_CHARS));
    if (!chunks.length || chunks.length > 24) throw new Error('Файл не помещается в лимит Firestore.');

    const name = cleanName(file.name, 'attachment');
    const contentType = safeText(file.type || 'application/octet-stream').slice(0, 100);
    const ref = getMediaRef(chatId, mediaId);
    try {
      if (getUid() !== ownerUid || activeChatId !== chatId) throw new Error('Отправка отменена: вы переключили аккаунт или диалог.');
      await ref.set({
        ownerUid, name, contentType, size: Number(file.size),
        totalChunks: chunks.length, createdAt: stamp()
      });
      for (let start = 0; start < chunks.length; start += 350) {
        if (getUid() !== ownerUid || activeChatId !== chatId) throw new Error('Отправка отменена: вы переключили аккаунт или диалог.');
        const batch = fbDb.batch();
        chunks.slice(start, start + 350).forEach((part, offset) => {
          const index = start + offset;
          batch.set(ref.collection('chunks').doc(String(index).padStart(4, '0')), { index, data: part });
        });
        await batch.commit();
        setProgress(30 + Math.round(((start + Math.min(350, chunks.length - start)) / chunks.length) * 55));
      }
    } catch (error) {
      await removeMedia(chatId, mediaId).catch(() => {});
      throw error;
    }
    return { id: mediaId, name, contentType, size: Number(file.size) };
  }

  async function removeMedia(chatId, mediaId) {
    if (!chatId || !mediaId || !fbDb) return;
    const ref = getMediaRef(chatId, mediaId);
    const snap = await ref.collection('chunks').get();
    for (let start = 0; start < snap.docs.length; start += 400) {
      const batch = fbDb.batch();
      snap.docs.slice(start, start + 400).forEach(doc => batch.delete(doc.ref));
      await batch.commit();
    }
    await ref.delete().catch(() => {});
  }

  function normalizeBase64(value) {
    let encoded = safeText(value).trim();
    // Support both raw Base64 and legacy data-URL / URL-safe Base64 values.
    const legacyDataMarker = encoded.toLowerCase().lastIndexOf(';base64,');
    if (legacyDataMarker >= 0) {
      // Repairs V21 video-note chunks that were saved after splitting the
      // data URL at the codec-list comma (e.g. "opus;base64,AAA...").
      encoded = encoded.slice(legacyDataMarker + 8);
    } else if (/^data:/i.test(encoded)) {
      const comma = encoded.lastIndexOf(',');
      if (comma < 0) throw new Error('Вложение содержит некорректный data URL.');
      encoded = encoded.slice(comma + 1);
    }
    encoded = encoded.replace(/[\r\n\t ]+/g, '').replace(/-/g, '+').replace(/_/g, '/');
    encoded = encoded.replace(/=+$/, '');
    if (!encoded || !/^[A-Za-z0-9+/]+$/.test(encoded)) {
      throw new Error('Данные вложения повреждены: недопустимые символы Base64.');
    }
    if (encoded.length % 4 === 1) {
      throw new Error('Данные вложения повреждены: неверная длина Base64.');
    }
    return encoded + '='.repeat((4 - encoded.length % 4) % 4);
  }

  function decodeBase64Bytes(value) {
    const encoded = normalizeBase64(value);
    const padding = encoded.endsWith('==') ? 2 : encoded.endsWith('=') ? 1 : 0;
    const output = new Uint8Array(Math.max(0, (encoded.length / 4) * 3 - padding));
    const blockSize = 32768; // divisible by four; keeps atob allocations bounded
    let offset = 0;
    for (let start = 0; start < encoded.length; start += blockSize) {
      const binary = window.atob(encoded.slice(start, start + blockSize));
      for (let i = 0; i < binary.length; i++) output[offset++] = binary.charCodeAt(i);
    }
    if (offset !== output.length) throw new Error('Не удалось полностью декодировать вложение.');
    return output;
  }

  function safeAvatarSource(value) {
    const source = safeText(value).trim();
    if (source.length > 200000) return '';
    if (/^data:image\/(?:jpeg|jpg|png|webp|gif|avif);base64,[A-Za-z0-9+/=_-]+$/i.test(source)) return source;
    if (/^https?:\/\//i.test(source)) return source;
    return '';
  }

  function avatarInitial(profile, fallback = 'Пользователь') {
    const name = safeText(profile?.displayName || profile?.name || fallback).trim();
    return Array.from(name)[0]?.toLocaleUpperCase('ru-RU') || 'П';
  }

  function paintAvatar(node, profile, fallbackName = 'Пользователь', fallbackIcon = 'fa-user') {
    if (!node) return;
    node.classList.add('wp23-avatar');
    node.replaceChildren();
    const src = safeAvatarSource(profile?.avatar || profile?.photoURL || '');
    if (src) {
      const image = document.createElement('img');
      image.alt = '';
      image.loading = 'eager';
      image.decoding = 'async';
      image.referrerPolicy = 'no-referrer';
      image.src = src;
      image.addEventListener('error', () => {
        if (image.parentNode === node) {
          image.remove();
          const initial = document.createElement('span');
          initial.textContent = avatarInitial(profile, fallbackName);
          node.appendChild(initial);
        }
      }, { once: true });
      node.appendChild(image);
      return;
    }
    if (profile?.avatarIcon && /^i-av-[0-9]{1,2}$/.test(String(profile.avatarIcon))) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('class', 'icon');
      svg.setAttribute('aria-hidden', 'true');
      const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
      use.setAttribute('href', `#${profile.avatarIcon}`);
      svg.appendChild(use);
      node.appendChild(svg);
      return;
    }
    const initial = document.createElement('span');
    initial.textContent = avatarInitial(profile, fallbackName);
    node.appendChild(initial);
  }

  async function loadPublicProfile(uid) {
    if (!uid) return {};
    if (publicProfileCache.has(uid)) return publicProfileCache.get(uid);
    if (publicProfileLoads.has(uid)) return publicProfileLoads.get(uid);
    const loading = (async () => {
      let profile = {};
      try {
        const snapshot = await fbDb.collection('publicProfiles').doc(uid).get();
        if (snapshot.exists) profile = snapshot.data() || {};
      } catch (error) {
        console.warn('[WeatherPro/V23] Public profile could not be loaded:', error.code || error.message);
      }
      publicProfileCache.set(uid, profile);
      const isActiveGroup = activeChatId && chatRefCollections.get(activeChatId) === 'groupChats';
      const uidAppearsInActiveGroup = isActiveGroup && (activeChatMessagesCache || []).some(message => message.senderId === uid);
      if ((uid === activeChatOtherUid || uidAppearsInActiveGroup) && $('chat-page')?.classList.contains('active')) renderMessages();
      return profile;
    })();
    publicProfileLoads.set(uid, loading);
    try { return await loading; }
    finally { if (publicProfileLoads.get(uid) === loading) publicProfileLoads.delete(uid); }
  }

  async function hydratePeerAvatar(uid = activeChatOtherUid) {
    if (!uid) return;
    const profile = await loadPublicProfile(uid);
    if (uid !== activeChatOtherUid) return;
    const headerAvatar = document.querySelector('.wp21-chat-peer-avatar');
    paintAvatar(headerAvatar, profile, $('chatTitle')?.textContent || 'Друг');
  }

  async function readMediaBlob(chatId, attachment) {
    if (!attachment?.id) throw new Error('У вложения отсутствует идентификатор.');
    const key = `${chatId}:${attachment.id}`;
    if (objectUrls.has(key)) return objectUrls.get(key);
    if (mediaLoads.has(key)) return mediaLoads.get(key);

    const uidAtStart = getUid();
    if (!uidAtStart) throw new Error('Войдите в аккаунт, чтобы открыть вложение.');
    const loadPromise = (async () => {
      const ref = getMediaRef(chatId, attachment.id);
      const metaSnap = await ref.get();
      if (!metaSnap.exists) throw new Error('Медиафайл не найден. Возможно, он был удалён.');
      const meta = metaSnap.data() || {};
      if (!Number.isInteger(Number(meta.totalChunks)) || meta.totalChunks < 1 || meta.totalChunks > 24) {
        throw new Error('Некорректная структура медиафайла.');
      }
      if (!Number.isFinite(Number(meta.size)) || meta.size < 1 || meta.size > MAX_MEDIA_BYTES) {
        throw new Error('Некорректный размер вложения.');
      }
      const chunksSnap = await ref.collection('chunks').orderBy('index', 'asc').get();
      if (chunksSnap.size !== Number(meta.totalChunks)) throw new Error('Файл загружен не полностью.');
      const parts = chunksSnap.docs.map((doc, index) => {
        const part = doc.data() || {};
        const expectedId = String(index).padStart(4, '0');
        if (doc.id !== expectedId || part.index !== index || typeof part.data !== 'string' || !part.data || part.data.length > MEDIA_CHUNK_CHARS) {
          throw new Error('Повреждена структура вложения.');
        }
        return part.data;
      });
      const base64 = parts.join('');
      if (!base64 || base64.length > 8 * 1024 * 1024 + 16) throw new Error('Некорректный размер данных вложения.');
      const bytes = decodeBase64Bytes(base64);
      if (bytes.byteLength !== Number(meta.size)) throw new Error('Размер вложения не совпадает с метаданными. Файл повреждён или загружен не полностью.');
      if (chatId !== activeChatId || getUid() !== uidAtStart) throw new Error('Загрузка вложения отменена при смене чата или аккаунта.');
      const blob = new Blob([bytes], { type: meta.contentType || attachment.contentType || 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      objectUrls.set(key, url);
      return url;
    })();
    mediaLoads.set(key, loadPromise);
    try {
      return await loadPromise;
    } finally {
      if (mediaLoads.get(key) === loadPromise) mediaLoads.delete(key);
    }
  }

  function addAudioPlayer(container, url, label = 'Голосовое сообщение') {
    const player = document.createElement('div');
    player.className = 'wp21-audio-player';
    const audio = document.createElement('audio');
    audio.src = url;
    audio.preload = 'metadata';
    const play = document.createElement('button');
    play.type = 'button';
    play.className = 'wp21-audio-play';
    play.setAttribute('aria-label', 'Воспроизвести голосовое');
    play.innerHTML = '<i class="fa-solid fa-play"></i>';
    const main = document.createElement('div');
    main.className = 'wp21-audio-main';
    const wave = document.createElement('div');
    wave.className = 'wp21-audio-wave';
    wave.tabIndex = 0;
    wave.setAttribute('role', 'slider');
    wave.setAttribute('aria-label', 'Позиция аудио');
    const bars = Array.from({ length: 28 }, (_, index) => {
      const bar = document.createElement('span');
      bar.style.setProperty('--bar-height', `${20 + ((index * 19 + Math.floor(index / 3) * 11) % 70)}%`);
      wave.appendChild(bar);
      return bar;
    });
    const meta = document.createElement('div');
    meta.className = 'wp21-audio-meta';
    const elapsed = document.createElement('span');
    const duration = document.createElement('span');
    duration.textContent = label;
    meta.append(elapsed, duration);
    main.append(wave, meta);
    player.append(play, main, audio);
    container.appendChild(player);
    const paint = () => {
      const ratio = audio.duration ? audio.currentTime / audio.duration : 0;
      const filled = Math.floor(ratio * bars.length);
      bars.forEach((bar, index) => bar.classList.toggle('played', index < filled));
      elapsed.textContent = formatTime(audio.currentTime);
    };
    audio.addEventListener('loadedmetadata', () => { duration.textContent = formatTime(audio.duration); paint(); });
    audio.addEventListener('timeupdate', paint);
    audio.addEventListener('play', () => { play.innerHTML = '<i class="fa-solid fa-pause"></i>'; play.setAttribute('aria-label', 'Пауза'); });
    audio.addEventListener('pause', () => { play.innerHTML = '<i class="fa-solid fa-play"></i>'; play.setAttribute('aria-label', 'Воспроизвести голосовое'); });
    audio.addEventListener('ended', () => { audio.currentTime = 0; paint(); });
    play.addEventListener('click', async () => {
      try { if (audio.paused) await audio.play(); else audio.pause(); }
      catch (_) { notify('Браузер не смог воспроизвести аудио.', true); }
    });
    const seek = event => {
      if (!Number.isFinite(audio.duration) || !audio.duration) return;
      const rect = wave.getBoundingClientRect();
      audio.currentTime = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)) * audio.duration;
    };
    wave.addEventListener('click', seek);
    wave.addEventListener('keydown', event => {
      if (event.key === 'ArrowRight' && Number.isFinite(audio.duration)) audio.currentTime = Math.min(audio.duration, audio.currentTime + 5);
      if (event.key === 'ArrowLeft') audio.currentTime = Math.max(0, audio.currentTime - 5);
    });
  }

  async function hydrateAttachment(wrap, attachment, message, chatId) {
    try {
      const url = await readMediaBlob(chatId, attachment);
      if (!wrap.isConnected || chatId !== activeChatId) return;
      wrap.replaceChildren();
      const contentType = safeText(attachment.contentType || '').toLowerCase();
      const filename = cleanName(attachment.name);
      if (isSafeRasterImageType(contentType)) {
        const link = document.createElement('a');
        link.href = url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.className = 'wp21-image-link';
        const img = document.createElement('img');
        img.src = url;
        img.alt = filename;
        img.loading = 'lazy';
        link.appendChild(img);
        wrap.appendChild(link);
      } else if (contentType.startsWith('video/')) {
        const video = document.createElement('video');
        video.src = url;
        video.controls = true;
        video.playsInline = true;
        video.preload = 'metadata';
        video.className = message.type === 'videoNote' ? 'wp21-video-note' : 'wp21-video-attachment';
        video.setAttribute('aria-label', filename);
        wrap.appendChild(video);
      } else if (contentType.startsWith('audio/')) {
        addAudioPlayer(wrap, url);
      } else {
        const link = document.createElement('a');
        link.className = 'wp21-file-card';
        link.href = url;
        link.download = filename;
        const icon = document.createElement('i');
        icon.className = 'fa-regular fa-file-lines';
        const info = document.createElement('span');
        const strong = document.createElement('strong');
        strong.textContent = filename;
        const small = document.createElement('small');
        const size = Number(attachment.size || 0);
        small.textContent = `${size >= 1048576 ? (size / 1048576).toFixed(1) + ' МБ' : Math.max(1, Math.round(size / 1024)) + ' КБ'} · Скачать`;
        info.append(strong, small);
        link.append(icon, info);
        wrap.appendChild(link);
      }
    } catch (error) {
      console.error('[WeatherPro/V21] Attachment load failed:', error);
      if (wrap.isConnected) wrap.textContent = error.message || 'Не удалось загрузить вложение.';
    }
  }

  function messagePreview(message) {
    if (message.text) return String(message.text).slice(0, 180);
    if (message.type === 'image') return 'Фото';
    if (message.type === 'videoNote') return 'Видеосообщение';
    if (message.type === 'video') return 'Видео';
    if (message.type === 'audio') return 'Голосовое сообщение';
    if (message.attachment) return 'Файл';
    return 'Сообщение';
  }

  function clearReplyTarget() {
    replyTarget = null;
    const preview = $('wp21ReplyPreview');
    if (preview) { preview.hidden = true; preview.replaceChildren(); }
  }

  function setReplyTarget(message) {
    if (!message?.id) return;
    replyTarget = {
      id: String(message.id),
      senderName: message.senderId === getUid() ? 'Вы' : String(message.senderName || 'Друг').slice(0, 80),
      text: String(message.text || messagePreview(message)).slice(0, 180)
    };
    const preview = $('wp21ReplyPreview');
    if (preview) {
      preview.hidden = false;
      preview.replaceChildren();
      const copy = document.createElement('div');
      copy.className = 'wp21-reply-copy';
      const name = document.createElement('strong');
      name.textContent = `Ответ для: ${replyTarget.senderName}`;
      const excerpt = document.createElement('span');
      excerpt.textContent = replyTarget.text;
      copy.append(name, excerpt);
      const cancel = document.createElement('button');
      cancel.type = 'button';
      cancel.className = 'wp21-reply-cancel';
      cancel.setAttribute('aria-label', 'Отменить ответ');
      cancel.innerHTML = '<i class="fa-solid fa-xmark"></i>';
      cancel.addEventListener('click', clearReplyTarget);
      preview.append(copy, cancel);
    }
    $('chatMessageInput')?.focus({ preventScroll: true });
  }

  async function editMessage(message) {
    if (!message?.id || message.senderId !== getUid() || message.type && message.type !== 'text') return;
    const next = window.prompt('Изменить сообщение:', String(message.text || ''));
    if (next === null) return;
    const text = next.trim();
    if (!text || text.length > 2000) return notify('Текст должен содержать от 1 до 2000 символов.', true);
    try {
      await getChatRef(activeChatId).collection('messages').doc(message.id).update({ text, editedAt: stamp() });
      notify('Сообщение изменено.');
    } catch (error) {
      console.error('[WeatherPro/V23] Edit message:', error);
      notify('Не удалось изменить сообщение: ' + (error.code || error.message), true);
    }
  }

  async function togglePinMessage(message) {
    const uid = getUid();
    const chatId = activeChatId;
    if (!uid || !chatId || !message?.id) return;
    const pinning = activePinnedMessageId !== message.id;
    try {
      await getChatRef(chatId).update({
        pinnedMessageId: pinning ? message.id : null,
        pinnedBy: pinning ? uid : null,
        pinnedAt: pinning ? stamp() : null,
        updatedAt: stamp()
      });
      activePinnedMessageId = pinning ? message.id : '';
      renderPinnedBanner();
      renderMessages();
      notify(pinning ? 'Сообщение закреплено.' : 'Закрепление снято.');
    } catch (error) {
      console.error('[WeatherPro/V23] Pin message:', error);
      notify('Не удалось закрепить сообщение: ' + (error.code || error.message), true);
    }
  }

  function renderPinnedBanner() {
    const banner = $('wp21PinnedBanner');
    if (!banner) return;
    const pinned = activePinnedMessageId && (activeChatMessagesCache || []).find(message => message.id === activePinnedMessageId);
    banner.hidden = !pinned;
    banner.replaceChildren();
    if (!pinned) return;
    const icon = document.createElement('i');
    icon.className = 'fa-solid fa-thumbtack';
    const copy = document.createElement('span');
    copy.textContent = `Закреплено: ${String(pinned.text || messagePreview(pinned)).slice(0, 110)}`;
    banner.append(icon, copy);
    banner.onclick = () => {
      const node = Array.from(document.querySelectorAll('.wp21-message')).find(item => item.dataset.messageId === activePinnedMessageId);
      node?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };
  }

  async function loadPinnedMessage(chatId) {
    activePinnedMessageId = '';
    renderPinnedBanner();
    if (!chatId) return;
    try {
      const snapshot = await getChatRef(chatId).get();
      if (chatId !== activeChatId) return;
      activePinnedMessageId = String(snapshot.data()?.pinnedMessageId || '');
      renderPinnedBanner();
      renderMessages();
    } catch (error) {
      console.warn('[WeatherPro/V23] Pinned message could not be loaded:', error.code || error.message);
    }
  }

  function clearReactionListeners() {
    reactionUnsubscribers.forEach(unsubscribe => { try { unsubscribe(); } catch (_) {} });
    reactionUnsubscribers.clear();
    reactionState.clear();
    reactionChatId = '';
  }

  function ensureReactionListeners(chatId, messages) {
    if (!chatId) return;
    if (reactionChatId !== chatId) {
      clearReactionListeners();
      reactionChatId = chatId;
    }
    const wanted = new Set((messages || []).slice(-25).map(message => message.id));
    for (const [messageId, unsubscribe] of reactionUnsubscribers.entries()) {
      if (!wanted.has(messageId)) {
        try { unsubscribe(); } catch (_) {}
        reactionUnsubscribers.delete(messageId);
        reactionState.delete(messageId);
      }
    }
    wanted.forEach(messageId => {
      if (reactionUnsubscribers.has(messageId)) return;
      const unsubscribe = getChatRef(chatId).collection('messages').doc(messageId).collection('reactions').onSnapshot(snapshot => {
        const counts = Object.create(null);
        let own = '';
        snapshot.docs.forEach(doc => {
          const type = doc.data()?.type;
          if (!Object.prototype.hasOwnProperty.call(REACTION_TYPES, type)) return;
          counts[type] = (counts[type] || 0) + 1;
          if (doc.id === getUid()) own = type;
        });
        reactionState.set(messageId, { counts, own });
        if (chatId === activeChatId && $('chat-page')?.classList.contains('active')) renderMessages();
      }, error => console.warn('[WeatherPro/V23] Reaction listener:', error.code || error.message));
      reactionUnsubscribers.set(messageId, unsubscribe);
    });
  }

  async function toggleMessageReaction(messageId, type) {
    const uid = getUid();
    const chatId = activeChatId;
    if (!uid || !chatId || !Object.prototype.hasOwnProperty.call(REACTION_TYPES, type)) return;
    const ref = getChatRef(chatId).collection('messages').doc(messageId).collection('reactions').doc(uid);
    try {
      const current = await ref.get();
      if (current.exists && current.data()?.type === type) await ref.delete();
      else await ref.set({ uid, type, updatedAt: stamp() });
    } catch (error) {
      console.error('[WeatherPro/V23] Reaction update:', error);
      notify('Не удалось поставить реакцию: ' + (error.code || error.message), true);
    }
  }

  function renderReactionBar(message) {
    const bar = document.createElement('div');
    bar.className = 'wp21-reaction-bar';
    const state = reactionState.get(message.id) || { counts: {}, own: '' };
    Object.entries(REACTION_TYPES).forEach(([type, meta]) => {
      const count = state.counts[type] || 0;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'wp21-reaction' + (state.own === type ? ' active' : '') + (count ? ' has-count' : '');
      button.title = meta.label;
      button.setAttribute('aria-label', `${meta.label}: ${count}`);
      const icon = document.createElement('i');
      icon.className = `fa-solid ${meta.icon}`;
      button.appendChild(icon);
      if (count) {
        const amount = document.createElement('span');
        amount.textContent = String(count);
        button.appendChild(amount);
      }
      button.addEventListener('click', () => toggleMessageReaction(message.id, type));
      bar.appendChild(button);
    });
    return bar;
  }

  function renderMessages() {
    const box = $('chatMessages');
    if (!box || typeof fbUser === 'undefined') return;
    const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 110;
    const scrollHeight = box.scrollHeight;
    const scrollTop = box.scrollTop;
    const older = typeof window.wp16GetOlderChatMessages === 'function' ? window.wp16GetOlderChatMessages() : [];
    const all = [...(older || []), ...(activeChatMessagesCache || [])];
    const search = ($('chatSearchInput')?.value || '').trim().toLocaleLowerCase();
    const rows = all.filter(message => !search || `${message.text || ''} ${message.attachment?.name || ''}`.toLocaleLowerCase().includes(search));
    ensureReactionListeners(activeChatId, rows);
    renderPinnedBanner();
    box.replaceChildren();
    if (!rows.length) {
      const empty = document.createElement('div');
      empty.className = 'person-empty wp21-chat-empty';
      empty.textContent = search ? 'Совпадений не найдено' : 'Пока нет сообщений. Напишите первым.';
      box.appendChild(empty);
      return;
    }
    rows.forEach(message => {
      const mine = message.senderId === fbUser.uid;
      const bubble = document.createElement('article');
      bubble.className = `chat-bubble wp21-message${mine ? ' mine' : ''}`;
      bubble.dataset.messageId = message.id;
      if (message.replyTo && typeof message.replyTo === 'object') {
        const quote = document.createElement('div');
        quote.className = 'wp21-message-reply-quote';
        const quotedBy = document.createElement('strong');
        quotedBy.textContent = String(message.replyTo.senderName || 'Сообщение');
        const quotedText = document.createElement('span');
        quotedText.textContent = String(message.replyTo.text || 'Вложение').slice(0, 180);
        quote.append(quotedBy, quotedText);
        bubble.appendChild(quote);
      }
      if (message.text) {
        const text = document.createElement('div');
        text.className = 'wp21-message-text';
        text.textContent = String(message.text);
        bubble.appendChild(text);
      }
      if (message.attachment) {
        const attachment = document.createElement('div');
        attachment.className = 'wp21-message-attachment';
        attachment.textContent = 'Загружаем вложение…';
        bubble.appendChild(attachment);
        hydrateAttachment(attachment, message.attachment, message, activeChatId);
      }
      const actions = document.createElement('div');
      actions.className = 'wp21-message-actions';
      const replyButton = document.createElement('button');
      replyButton.type = 'button';
      replyButton.title = 'Ответить';
      replyButton.setAttribute('aria-label', 'Ответить');
      replyButton.innerHTML = '<i class="fa-solid fa-reply"></i>';
      replyButton.addEventListener('click', () => setReplyTarget(message));
      actions.appendChild(replyButton);
      if (mine && (!message.type || message.type === 'text')) {
        const editButton = document.createElement('button');
        editButton.type = 'button';
        editButton.title = 'Изменить';
        editButton.setAttribute('aria-label', 'Изменить сообщение');
        editButton.innerHTML = '<i class="fa-solid fa-pen"></i>';
        editButton.addEventListener('click', () => editMessage(message));
        actions.appendChild(editButton);
      }
      const pinButton = document.createElement('button');
      pinButton.type = 'button';
      pinButton.title = activePinnedMessageId === message.id ? 'Открепить' : 'Закрепить';
      pinButton.setAttribute('aria-label', pinButton.title);
      pinButton.innerHTML = activePinnedMessageId === message.id
        ? '<i class="fa-solid fa-thumbtack"></i>'
        : '<i class="fa-solid fa-thumbtack"></i>';
      if (activePinnedMessageId === message.id) pinButton.classList.add('active');
      pinButton.addEventListener('click', () => togglePinMessage(message));
      actions.appendChild(pinButton);
      bubble.appendChild(actions);
      bubble.appendChild(renderReactionBar(message));
      const foot = document.createElement('div');
      foot.className = 'wp21-message-foot';
      const author = document.createElement('span');
      author.className = 'wp21-message-author';
      const senderName = mine ? 'Вы' : (message.senderName || 'Друг');
      const senderProfile = mine
        ? { displayName: currentUser?.name || fbUser?.displayName || 'Вы', avatar: currentUser?.avatar || fbUser?.photoURL || '', avatarIcon: currentUser?.avatarIcon || '' }
        : (publicProfileCache.get(message.senderId) || { displayName: senderName });
      if (!mine && message.senderId && !publicProfileCache.has(message.senderId)) loadPublicProfile(message.senderId);
      const senderAvatar = document.createElement('span');
      senderAvatar.className = 'wp21-message-avatar';
      paintAvatar(senderAvatar, senderProfile, senderName);
      const senderEmail = mine ? (fbUser?.email || '') : (activeChatOtherEmail || '');
      const senderVerified = mine ? fbUser?.emailVerified === true : activeChatOtherEmailVerified === true;
      const founderMark = typeof window.wp17FounderBadgeMarkup === 'function'
        ? window.wp17FounderBadgeMarkup(senderEmail, senderVerified) : '';
      author.innerHTML = `${esc(senderName)}${founderMark}`;
      const time = document.createElement('span');
      const date = message.createdAt?.toDate ? message.createdAt.toDate() : null;
      time.textContent = (date ? date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : '…') + (message.editedAt ? ' · изменено' : '');
      foot.append(senderAvatar, author, time);
      if (mine) {
        const delivery = document.createElement('span');
        const messageMs = message.createdAt?.toMillis ? message.createdAt.toMillis() : 0;
        const readMs = activeChatOtherReadAt?.toMillis ? activeChatOtherReadAt.toMillis() : 0;
        const deliveredMs = activeChatOtherDeliveredAt?.toMillis ? activeChatOtherDeliveredAt.toMillis() : 0;
        const wasRead = messageMs > 0 && readMs >= messageMs;
        const wasDelivered = messageMs > 0 && deliveredMs >= messageMs;
        delivery.className = 'wp21-message-delivery';
        delivery.textContent = wasRead ? '✓✓' : '✓';
        delivery.title = wasRead ? 'Прочитано' : wasDelivered ? 'Доставлено' : 'Отправлено';
        foot.appendChild(delivery);
      }
      bubble.appendChild(foot);
      if (mine) {
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'chat-delete wp21-message-delete';
        del.textContent = 'Удалить';
        del.addEventListener('click', () => deleteMessage(message));
        bubble.appendChild(del);
      }
      box.appendChild(bubble);
    });
    if (nearBottom) box.scrollTop = box.scrollHeight;
    else if (scrollHeight !== box.scrollHeight) box.scrollTop = scrollTop;
  }

  async function deleteMessage(message) {
    const uid = getUid();
    const chatId = activeChatId;
    if (!uid || !chatId || !message?.id || message.senderId !== uid) return;
    if (!window.confirm('Удалить это сообщение?')) return;
    try {
      const ref = getChatRef(chatId).collection('messages').doc(message.id);
      await ref.delete();
      if (message.attachment?.id) {
        const mediaKey = `${chatId}:${message.attachment.id}`;
        const mediaUrl = objectUrls.get(mediaKey);
        if (mediaUrl) { URL.revokeObjectURL(mediaUrl); objectUrls.delete(mediaKey); }
        await removeMedia(chatId, message.attachment.id).catch(error => console.warn('[WeatherPro/V21] Media cleanup:', error));
      }
      const latest = await getChatRef(chatId).collection('messages').orderBy('createdAt', 'desc').limit(1).get();
      const preview = latest.empty ? '' : messagePreview(latest.docs[0].data());
      await getChatRef(chatId).update({ lastMessage: preview.slice(0, 180), updatedAt: stamp() });
      notify('Сообщение удалено.');
    } catch (error) {
      console.error('[WeatherPro/V21] Delete message:', error);
      notify('Не удалось удалить сообщение: ' + (error.code || error.message), true);
    }
  }

  async function sendTextMessage(event) {
    event?.preventDefault();
    const uid = getUid();
    const chatId = activeChatId;
    const input = $('chatMessageInput');
    const text = (input?.value || '').trim();
    if (!uid || !chatId || !text || uploadBusy) return;
    if (text.length > 2000) return notify('Сообщение слишком длинное.', true);
    input.value = '';
    input.style.height = '';
    const button = $('wp21SendButton');
    if (button) button.disabled = true;
    try {
      const chatRef = getChatRef(chatId);
      const messageRef = chatRef.collection('messages').doc();
      const batch = fbDb.batch();
      batch.set(messageRef, {
        senderId: uid,
        senderName: String((typeof currentUser !== 'undefined' && currentUser?.name) || fbUser?.displayName || 'Пользователь').slice(0, 80),
        text,
        type: 'text',
        ...(replyTarget ? { replyTo: { ...replyTarget } } : {}),
        createdAt: stamp()
      });
      batch.update(chatRef, { lastMessage: text.slice(0, 180), updatedAt: stamp() });
      await batch.commit();
      clearReplyTarget();
    } catch (error) {
      if (input && getUid() === uid && !input.value) input.value = text;
      console.error('[WeatherPro/V21] Send text:', error);
      notify('Не удалось отправить сообщение: ' + (error.code || error.message), true);
    } finally {
      if (button) button.disabled = false;
      input?.focus({ preventScroll: true });
    }
  }

  async function uploadFile(originalFile, typeOverride) {
    if (!getUid() || !activeChatId || !originalFile?.size) return;
    if (uploadBusy) return notify('Подождите завершения текущей загрузки.', true);
    const chatId = activeChatId;
    const uid = getUid();
    uploadBusy = true;
    let completed = false;
    const sendButton = $('wp21SendButton');
    if (sendButton) sendButton.disabled = true;
    setProgress(5, true);
    try {
      let file = originalFile instanceof File ? originalFile : new File([originalFile], `media-${Date.now()}`, { type: originalFile.type || 'application/octet-stream' });
      if (isSafeRasterImageType(file.type)) {
        if (file.size > 20 * 1024 * 1024) throw new Error('Слишком большое исходное фото. Выберите изображение до 20 МБ.');
        file = await optimizeChatImage(file);
      }
      if (getUid() !== uid || activeChatId !== chatId) throw new Error('Отправка отменена: вы переключили аккаунт или диалог.');
      if (file.size > MAX_MEDIA_BYTES) throw new Error('Лимит файла — 6 МБ. Большие видео лучше предварительно сжать.');
      const contentType = file.type || 'application/octet-stream';
      let type = typeOverride;
      if (!type) type = isSafeRasterImageType(contentType) ? 'image' : contentType.startsWith('video/') ? 'video' : contentType.startsWith('audio/') ? 'audio' : 'file';
      if (!['image', 'video', 'audio', 'file', 'videoNote'].includes(type)) type = 'file';
      const attachment = await writeMedia(chatId, file, uid);
      if (getUid() !== uid || activeChatId !== chatId) {
        await removeMedia(chatId, attachment.id).catch(() => {});
        throw new Error('Отправка отменена: вы переключили аккаунт или диалог.');
      }
      setProgress(90, true);
      const chatRef = getChatRef(chatId);
      const messageRef = chatRef.collection('messages').doc();
      const batch = fbDb.batch();
      batch.set(messageRef, {
        senderId: uid,
        senderName: String((typeof currentUser !== 'undefined' && currentUser?.name) || fbUser?.displayName || 'Пользователь').slice(0, 80),
        text: '',
        type,
        attachment,
        ...(replyTarget ? { replyTo: { ...replyTarget } } : {}),
        createdAt: stamp()
      });
      batch.update(chatRef, { lastMessage: messagePreview({ type, attachment }).slice(0, 180), updatedAt: stamp() });
      try {
        await batch.commit();
      } catch (error) {
        await removeMedia(chatId, attachment.id).catch(() => {});
        throw error;
      }
      setProgress(100, true);
      completed = true;
      clearReplyTarget();
      notify(type === 'audio' ? 'Голосовое отправлено.' : type === 'videoNote' ? 'Видеосообщение отправлено.' : 'Вложение отправлено.');
    } catch (error) {
      console.error('[WeatherPro/V21] Upload:', error);
      notify('Не удалось отправить файл: ' + (error.code || error.message), true);
    } finally {
      uploadBusy = false;
      setTimeout(() => setProgress(0, false), 350);
      if (sendButton) sendButton.disabled = false;
    }
    return completed;
  }

  function mediaRecorderType(types) {
    if (!window.MediaRecorder) return '';
    return types.find(type => {
      try { return MediaRecorder.isTypeSupported(type); } catch (_) { return false; }
    }) || '';
  }

  function stopVoiceRecording() {
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
      try { mediaRecorder.stop(); } catch (error) { console.warn('[WeatherPro/V21] Stop voice recorder:', error); }
    }
  }

  function cancelVoiceRecording() {
    voiceSessionId++;
    voiceStartPending = false;
    const recorder = mediaRecorder;
    if (voiceTimer) clearTimeout(voiceTimer);
    voiceTimer = null;
    if (recorder && recorder.state !== 'inactive') {
      discardedVoiceRecorders.add(recorder);
      try { recorder.stop(); } catch (_) {}
    }
    mediaStream?.getTracks().forEach(track => track.stop());
    mediaStream = null;
    mediaRecorder = null;
    voiceChunks = [];
    const button = $('wp21VoiceButton');
    if (button) { button.classList.remove('is-recording'); button.innerHTML = '<i class="fa-solid fa-microphone"></i>'; button.title = 'Записать голосовое'; }
    if ($('wp21RecordingNote')) $('wp21RecordingNote').hidden = true;
  }

  async function toggleVoiceRecording() {
    if (mediaRecorder && mediaRecorder.state !== 'inactive') return stopVoiceRecording();
    if (voiceStartPending) return notify('Запрашиваем доступ к микрофону…');
    if (!activeChatId || !getUid()) return notify('Сначала откройте диалог.', true);
    let stream;
    let thisVoiceTimer = null;
    const sessionId = ++voiceSessionId;
    const chatIdAtStart = activeChatId;
    voiceStartPending = true;
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw new Error('Запись голосовых не поддерживается этим браузером.');
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      if (sessionId !== voiceSessionId || chatIdAtStart !== activeChatId || !getUid()) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      voiceStartPending = false;
      mediaStream = stream;
      const recordedChunks = [];
      voiceChunks = recordedChunks;
      const mimeType = mediaRecorderType(['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus']);
      mediaRecorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      const recorder = mediaRecorder;
      const button = $('wp21VoiceButton');
      const note = $('wp21RecordingNote');
      if (button) { button.classList.add('is-recording'); button.innerHTML = '<i class="fa-solid fa-stop"></i>'; button.title = 'Остановить запись и отправить'; }
      if (note) { note.hidden = false; note.textContent = 'Идёт запись голосового · нажмите кнопку ещё раз для отправки'; }
      recorder.ondataavailable = event => { if (event.data?.size) recordedChunks.push(event.data); };
      recorder.onerror = event => console.warn('[WeatherPro/V21] Voice recorder:', event.error || event);
      recorder.onstop = async () => {
        if (thisVoiceTimer && voiceTimer === thisVoiceTimer) { clearTimeout(thisVoiceTimer); voiceTimer = null; }
        const chunks = recordedChunks.slice();
        if (voiceChunks === recordedChunks) voiceChunks = [];
        stream.getTracks().forEach(track => track.stop());
        const isCurrentRecorder = mediaRecorder === recorder;
        if (mediaStream === stream) mediaStream = null;
        if (isCurrentRecorder) mediaRecorder = null;
        if (discardedVoiceRecorders.has(recorder)) { discardedVoiceRecorders.delete(recorder); return; }
        if (isCurrentRecorder) {
          if (button) { button.classList.remove('is-recording'); button.innerHTML = '<i class="fa-solid fa-microphone"></i>'; button.title = 'Записать голосовое'; }
          if (note) note.hidden = true;
        }
        if (chatIdAtStart !== activeChatId || !getUid()) return;
        const actualType = recorder.mimeType || chunks[0]?.type || 'audio/webm';
        const blob = new Blob(chunks, { type: actualType });
        if (blob.size) {
          const ext = actualType.includes('mp4') ? 'm4a' : actualType.includes('ogg') ? 'ogg' : 'webm';
          await uploadFile(new File([blob], `voice-${Date.now()}.${ext}`, { type: actualType }));
        }
      };
      recorder.start(250);
      thisVoiceTimer = setTimeout(() => {
        if (mediaRecorder === recorder && recorder.state !== 'inactive') {
          notify('Голосовое достигло максимальной длительности (3 минуты).');
          stopVoiceRecording();
        }
      }, MAX_VOICE_MS);
      voiceTimer = thisVoiceTimer;
    } catch (error) {
      stream?.getTracks().forEach(track => track.stop());
      if (sessionId !== voiceSessionId) return;
      voiceStartPending = false;
      if (mediaStream === stream) mediaStream = null;
      if (mediaRecorder?.state === 'inactive') mediaRecorder = null;
      if ($('wp21RecordingNote')) $('wp21RecordingNote').hidden = true;
      const button = $('wp21VoiceButton');
      if (button) { button.classList.remove('is-recording'); button.innerHTML = '<i class="fa-solid fa-microphone"></i>'; button.title = 'Записать голосовое'; }
      notify(error.message || 'Нет доступа к микрофону.', true);
    }
  }

  function closeVideoNotePanel() {
    videoSessionId++;
    if (videoTimer) clearInterval(videoTimer);
    videoTimer = null;
    const recorder = videoRecorder;
    if (recorder && recorder.state !== 'inactive') {
      discardedVideoRecorders.add(recorder);
      try { recorder.stop(); } catch (_) {}
    }
    videoStream?.getTracks().forEach(track => track.stop());
    videoStream = null;
    videoRecorder = null;
    videoChunks = [];
    videoNoteBlob = null;
    if (videoNoteUrl) URL.revokeObjectURL(videoNoteUrl);
    videoNoteUrl = '';
    const panel = $('wp21VideoNotePanel');
    if (panel) { panel.hidden = true; panel.classList.remove('is-recording-preview'); }
    const preview = $('wp21VideoNotePreview');
    if (preview) { preview.pause(); preview.srcObject = null; preview.removeAttribute('src'); preview.load(); preview.controls = false; preview.muted = true; }
  }

  async function startVideoNote() {
    if (!activeChatId || !getUid()) return notify('Сначала откройте диалог.', true);
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return notify('Запись видеосообщений не поддерживается браузером.', true);
    if (videoRecorder && videoRecorder.state !== 'inactive') return notify('Запись уже идёт.', true);
    closeVideoNotePanel();
    const sessionId = videoSessionId;
    const chatIdAtStart = activeChatId;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: { facingMode: { ideal: 'user' }, width: { ideal: 480 }, height: { ideal: 480 }, frameRate: { ideal: 24, max: 30 } }
      });
      if (sessionId !== videoSessionId || chatIdAtStart !== activeChatId || !getUid()) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      videoStream = stream;
      const panel = $('wp21VideoNotePanel');
      const preview = $('wp21VideoNotePreview');
      if (panel) { panel.hidden = false; panel.classList.add('is-recording-preview'); }
      if (preview) { preview.srcObject = stream; preview.muted = true; preview.controls = false; await preview.play().catch(() => {}); }
      const mimeType = mediaRecorderType(['video/mp4', 'video/webm;codecs=vp8,opus', 'video/webm']);
      videoChunks = [];
      const recorderOptions = { videoBitsPerSecond: 450000, audioBitsPerSecond: 64000 };
      if (mimeType) recorderOptions.mimeType = mimeType;
      videoRecorder = new MediaRecorder(stream, recorderOptions);
      const recorder = videoRecorder;
      videoStartedAt = Date.now();
      $('wp21VideoNoteStatus').textContent = 'Запись…';
      $('wp21VideoNoteStop').hidden = false;
      $('wp21VideoNoteSend').hidden = true;
      $('wp21VideoNoteAgain').hidden = true;
      $('wp21VideoNoteCancel').hidden = false;
      $('wp21VideoNoteTimer').textContent = '00:00';
      recorder.ondataavailable = event => { if (event.data?.size) videoChunks.push(event.data); };
      recorder.onerror = event => console.warn('[WeatherPro/V21] Video recorder:', event.error || event);
      recorder.onstop = () => {
        stream.getTracks().forEach(track => track.stop());
        if (videoStream === stream) videoStream = null;
        if (videoRecorder === recorder) videoRecorder = null;
        if (discardedVideoRecorders.has(recorder)) { discardedVideoRecorders.delete(recorder); return; }
        if (sessionId !== videoSessionId || chatIdAtStart !== activeChatId) return;
        const type = recorder.mimeType || videoChunks[0]?.type || 'video/webm';
        videoNoteBlob = new Blob(videoChunks, { type });
        videoChunks = [];
        if (!videoNoteBlob.size) return closeVideoNotePanel();
        videoNoteUrl = URL.createObjectURL(videoNoteBlob);
        const previewNode = $('wp21VideoNotePreview');
        if (previewNode) {
          previewNode.srcObject = null;
          previewNode.src = videoNoteUrl;
          previewNode.controls = true;
          previewNode.muted = false;
          previewNode.load();
        }
        $('wp21VideoNotePanel')?.classList.remove('is-recording-preview');
        $('wp21VideoNoteStatus').textContent = 'Предпросмотр готов';
        $('wp21VideoNoteStop').hidden = true;
        $('wp21VideoNoteSend').hidden = false;
        $('wp21VideoNoteAgain').hidden = false;
      };
      recorder.start(250);
      videoTimer = setInterval(() => {
        const seconds = Math.floor((Date.now() - videoStartedAt) / 1000);
        const timer = $('wp21VideoNoteTimer');
        if (timer) timer.textContent = formatTime(seconds);
        if (seconds >= MAX_VIDEO_NOTE_MS / 1000 && videoRecorder === recorder && recorder.state !== 'inactive') {
          clearInterval(videoTimer);
          videoTimer = null;
          recorder.stop();
        }
      }, 250);
    } catch (error) {
      videoStream?.getTracks().forEach(track => track.stop());
      videoStream = null;
      if ($('wp21VideoNotePanel')) $('wp21VideoNotePanel').hidden = true;
      const preview = $('wp21VideoNotePreview');
      if (preview) { preview.srcObject = null; preview.removeAttribute('src'); preview.load(); }
      notify(error.message || 'Не удалось включить камеру и микрофон.', true);
    }
  }

  async function sendVideoNote() {
    if (!videoNoteBlob) return;
    const type = videoNoteBlob.type || 'video/webm';
    const ext = type.includes('mp4') ? 'mp4' : 'webm';
    const file = new File([videoNoteBlob], `video-note-${Date.now()}.${ext}`, { type });
    const panel = $('wp21VideoNotePanel');
    const send = $('wp21VideoNoteSend');
    if (send) send.disabled = true;
    try {
      const sent = await uploadFile(file, 'videoNote');
      if (sent) closeVideoNotePanel();
    } finally {
      if (send) send.disabled = false;
      if (panel && !panel.hidden) $('wp21VideoNoteStatus').textContent = 'Предпросмотр готов';
    }
  }

  function setCallMinimized(minimized) {
    const layer = $('wp21CallLayer');
    if (!layer || layer.hidden) return;
    layer.classList.toggle('is-minimized', !!minimized);
    const minimizeButton = $('wp21MinimizeCallButton');
    const restoreButton = $('wp21RestoreCallButton');
    if (minimizeButton) minimizeButton.setAttribute('aria-pressed', String(!!minimized));
    if (restoreButton) restoreButton.setAttribute('aria-label', minimized ? 'Развернуть звонок' : 'Свернуть звонок');
    layer.setAttribute('aria-modal', String(!minimized));
    layer.setAttribute('aria-label', minimized ? 'Мини-окно звонка' : 'Звонок');
  }

  function callUiVisible(visible) {
    const layer = $('wp21CallLayer');
    if (layer) {
      layer.hidden = !visible;
      if (!visible) layer.classList.remove('is-minimized');
    }
    document.body.classList.toggle('wp21-call-active', !!visible);
  }

  function updateCallDuration() {
    const seconds = callConnectedAt ? Math.floor((Date.now() - callConnectedAt) / 1000) : 0;
    const minutes = Math.floor(seconds / 60);
    const formatted = `${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
    const node = $('wp21CallDuration');
    const miniNode = $('wp21CallMiniDuration');
    if (node) node.textContent = formatted;
    if (miniNode) miniNode.textContent = formatted;
  }

  function startCallDuration() {
    if (callConnectedAt) return;
    callConnectedAt = Date.now();
    updateCallDuration();
    if (callDurationTimer) clearInterval(callDurationTimer);
    callDurationTimer = setInterval(updateCallDuration, 1000);
  }

  function setCallNetworkStatus(state) {
    const node = $('wp21CallNetwork');
    if (!node) return;
    const normalized = String(state || 'checking').toLowerCase();
    const states = {
      new: ['Ожидаем сеть', 'is-waiting'],
      checking: ['Подключаемся к собеседнику', 'is-waiting'],
      connected: ['Связь стабильна', 'is-good'],
      completed: ['Связь стабильна', 'is-good'],
      disconnected: ['Восстанавливаем соединение', 'is-warning'],
      failed: ['Проверьте интернет-соединение', 'is-bad'],
      closed: ['Звонок завершён', 'is-waiting']
    };
    const [label, className] = states[normalized] || states.checking;
    node.className = `wp21-call-network ${className}`;
    node.innerHTML = '<span class="wp21-call-network-dot"></span>' + label;
  }

  function setRemoteVideoPlaceholder(visible) {
    const placeholder = $('wp21RemoteVideoPlaceholder');
    if (placeholder) placeholder.hidden = !visible;
  }

  function setLocalVideoPlaceholder(visible) {
    const placeholder = $('wp21LocalVideoPlaceholder');
    if (placeholder) placeholder.hidden = !visible;
  }

  // Correct the mirrored front-camera preview on devices that deliver a
  // mirrored local feed. This affects only the local preview, never the
  // outgoing WebRTC track or the remote participant's video.
  function applyCallCameraOrientation() {
    const video = $('wp21LocalVideo');
    if (!video) return;
    video.style.setProperty('transform', 'scaleX(-1)', 'important');
    video.style.setProperty('-webkit-transform', 'scaleX(-1)', 'important');
    video.style.setProperty('scale', '1', 'important');
    video.style.setProperty('rotate', 'none', 'important');
  }

  function setCallStatus(message) {
    const status = $('wp21CallStatus');
    if (status) status.textContent = message;
    const miniStatus = $('wp21CallMiniStatus');
    if (miniStatus) miniStatus.textContent = message || 'Звонок';
    const connected = /на связи/i.test(String(message || ''));
    $('wp21CallLayer')?.classList.toggle('is-connected', connected);
    if (connected) startCallDuration();
  }

  function setVoiceMeter(side, value) {
    const safeValue = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
    const fill = $(side === 'local' ? 'wp21LocalVoiceFill' : 'wp21RemoteVoiceFill');
    const output = $(side === 'local' ? 'wp21LocalVoiceLevel' : 'wp21RemoteVoiceLevel');
    if (fill) { fill.style.width = `${safeValue}%`; fill.setAttribute('aria-valuenow', String(safeValue)); fill.parentElement?.setAttribute('aria-valuenow', String(safeValue)); }
    if (output) output.textContent = `${safeValue}%`;
  }

  function updateVoiceActivityUi() {
    const localSpeaking = !!callVoiceState.local;
    const remoteSpeaking = !!callVoiceState.remote;
    const layer = $('wp21CallLayer');
    layer?.classList.toggle('is-local-speaking', localSpeaking);
    layer?.classList.toggle('is-remote-speaking', remoteSpeaking);
    layer?.classList.toggle('has-voice-activity', localSpeaking || remoteSpeaking);
    const avatar = document.querySelector('#wp21CallLayer .wp21-call-avatar-wrap');
    avatar?.classList.toggle('is-speaking', remoteSpeaking);
    const remoteChip = $('wp21RemoteSpeaking');
    if (remoteChip) remoteChip.hidden = !remoteSpeaking;
    const localChip = $('wp21LocalSpeaking');
    if (localChip) localChip.hidden = !localSpeaking;

    const status = $('wp21CallVoiceStatus');
    if (status) {
      status.textContent = localSpeaking && remoteSpeaking ? 'Вы и собеседник говорите'
        : remoteSpeaking ? 'Собеседник говорит'
        : localSpeaking ? 'Вы говорите'
        : 'Тишина · голос не обнаружен';
    }
  }

  function stopCallVoiceMonitor(side) {
    const monitor = callVoiceMonitors.get(side);
    if (monitor) {
      try { monitor.source.disconnect(); } catch (_) {}
      try { monitor.analyser.disconnect(); } catch (_) {}
      callVoiceMonitors.delete(side);
    }
    callVoiceState[side] = false;
    setVoiceMeter(side, 0);
    updateVoiceActivityUi();
  }

  function stopCallVoiceMonitors() {
    if (callVoiceFrame) cancelAnimationFrame(callVoiceFrame);
    callVoiceFrame = 0;
    stopCallVoiceMonitor('local');
    stopCallVoiceMonitor('remote');
    if (callVoiceAudioContext) {
      const context = callVoiceAudioContext;
      callVoiceAudioContext = null;
      try { context.close().catch(() => {}); } catch (_) {}
    }
    const status = $('wp21CallVoiceStatus');
    if (status) status.textContent = 'Ожидаем голос';
  }

  function ensureCallVoiceLoop() {
    if (callVoiceFrame) return;
    const tick = now => {
      callVoiceFrame = 0;
      if (!callVoiceMonitors.size || !currentCallId) return;
      for (const [side, monitor] of callVoiceMonitors) {
        let rms = 0;
        try {
          monitor.analyser.getByteTimeDomainData(monitor.buffer);
          let sum = 0;
          for (let i = 0; i < monitor.buffer.length; i++) {
            const sample = (monitor.buffer[i] - 128) / 128;
            sum += sample * sample;
          }
          rms = Math.sqrt(sum / monitor.buffer.length);
        } catch (_) {}

        const trackLive = monitor.tracks.some(track => track.readyState === 'live' && !track.muted && track.enabled !== false);
        if (!trackLive) rms = 0;
        const threshold = Math.max(0.014, monitor.noiseFloor * 2.2 + 0.006);
        const aboveThreshold = trackLive && rms > threshold && rms > 0.014;
        if (aboveThreshold) {
          monitor.attack++;
          monitor.lastVoiceAt = now;
          if (monitor.attack >= 2) monitor.speaking = true;
        } else {
          monitor.attack = 0;
          if (!monitor.speaking || now - monitor.lastVoiceAt > 380) monitor.speaking = false;
          if (trackLive && !monitor.speaking) monitor.noiseFloor = Math.min(0.012, monitor.noiseFloor * 0.94 + rms * 0.06);
        }
        callVoiceState[side] = monitor.speaking;
        // Smooth percentage for the live meter; no raw samples leave this page.
        const percent = Math.min(100, Math.round(rms * 440));
        setVoiceMeter(side, trackLive ? percent : 0);
      }
      updateVoiceActivityUi();
      if (callVoiceMonitors.size && currentCallId) callVoiceFrame = requestAnimationFrame(tick);
    };
    callVoiceFrame = requestAnimationFrame(tick);
  }

  async function startCallVoiceMonitor(stream, side) {
    stopCallVoiceMonitor(side);
    const tracks = (stream?.getAudioTracks?.() || []).filter(track => track.readyState === 'live');
    if (!tracks.length) return;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    try {
      if (!callVoiceAudioContext || callVoiceAudioContext.state === 'closed') callVoiceAudioContext = new AudioContextClass();
      if (callVoiceAudioContext.state === 'suspended') await callVoiceAudioContext.resume();
      const sourceStream = new MediaStream(tracks);
      const source = callVoiceAudioContext.createMediaStreamSource(sourceStream);
      const analyser = callVoiceAudioContext.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.72;
      analyser.minDecibels = -90;
      analyser.maxDecibels = -12;
      source.connect(analyser); // Deliberately not connected to destination: no monitoring/echo path.
      callVoiceMonitors.set(side, {
        source, analyser, tracks, buffer: new Uint8Array(analyser.fftSize),
        noiseFloor: 0.004, attack: 0, lastVoiceAt: 0, speaking: false
      });
      ensureCallVoiceLoop();
    } catch (error) {
      console.warn('[WeatherPro/Call VAD] Audio analysis unavailable:', error?.name || error?.message || error);
      setVoiceMeter(side, 0);
    }
  }

  function resetCallPresentation() {
    if (callDurationTimer) clearInterval(callDurationTimer);
    callDurationTimer = null;
    callConnectedAt = 0;
    callSpeakerEnabled = true;
    updateCallDuration();
    const layer = $('wp21CallLayer');
    layer?.classList.remove('is-connected', 'is-local-speaking', 'is-remote-speaking', 'has-voice-activity');
    callVoiceState.local = false; callVoiceState.remote = false;
    setVoiceMeter('local', 0); setVoiceMeter('remote', 0);
    const voiceStatus = $('wp21CallVoiceStatus'); if (voiceStatus) voiceStatus.textContent = 'Ожидаем голос';
    $('wp21RemoteSpeaking')?.setAttribute('hidden', ''); $('wp21LocalSpeaking')?.setAttribute('hidden', '');
    const speaker = $('wp21SpeakerCallButton');
    if (speaker) {
      speaker.classList.remove('is-off');
      speaker.innerHTML = '<i class="fa-solid fa-volume-high"></i>';
      speaker.setAttribute('aria-pressed', 'true');
      speaker.setAttribute('aria-label', 'Выключить звук собеседника');
      speaker.title = 'Выключить звук собеседника';
    }
    const speakerLabel = $('wp21SpeakerCallLabel');
    if (speakerLabel) speakerLabel.textContent = 'Звук';
    const muteLabel = $('wp21MuteCallLabel');
    if (muteLabel) muteLabel.textContent = 'Микрофон';
    const cameraLabel = $('wp21CameraCallLabel');
    if (cameraLabel) cameraLabel.textContent = 'Камера';
    setCallNetworkStatus('checking');
    setRemoteVideoPlaceholder(true);
    setLocalVideoPlaceholder(true);
  }

  function showCallUi(peerName, kind, status) {
    resetCallPresentation();
    const layer = $('wp21CallLayer');
    layer?.classList.remove('is-minimized');
    layer?.classList.toggle('is-video-call', kind === 'video');
    layer?.classList.toggle('is-audio-call', kind !== 'video');
    const mute = $('wp21MuteCallButton');
    if (mute) {
      mute.classList.remove('is-off');
      mute.innerHTML = '<i class="fa-solid fa-microphone"></i>';
      mute.title = 'Выключить микрофон';
      mute.setAttribute('aria-label', 'Выключить микрофон');
      mute.setAttribute('aria-pressed', 'false');
    }
    const camera = $('wp21CameraCallButton');
    if (camera) {
      camera.classList.remove('is-off');
      camera.innerHTML = '<i class="fa-solid fa-video"></i>';
      camera.title = 'Выключить камеру';
      camera.setAttribute('aria-label', 'Выключить камеру');
      camera.setAttribute('aria-pressed', 'false');
    }
    const cameraWrap = $('wp21CameraCallWrap');
    if (cameraWrap) cameraWrap.hidden = kind !== 'video';
    if (camera) camera.hidden = kind !== 'video';
    const speakerTarget = kind === 'video' ? $('wp21RemoteVideo') : $('wp21RemoteAudio');
    if (speakerTarget) speakerTarget.muted = false;
    if ($('wp21CallPeerName')) $('wp21CallPeerName').textContent = peerName || 'Пользователь';
    const typeLabel = $('wp21CallTypeLabel');
    if (typeLabel) typeLabel.textContent = kind === 'video' ? 'Видеозвонок' : 'Голосовой звонок';
    setCallStatus(status || 'Подключение…');
    const videos = $('wp21CallVideos');
    if (videos) videos.hidden = kind !== 'video';
    const audioVisual = $('wp21CallAudioVisual');
    if (audioVisual) audioVisual.hidden = kind === 'video';
    setRemoteVideoPlaceholder(true);
    setLocalVideoPlaceholder(kind === 'video');
    paintAvatar(document.querySelector('#wp21CallLayer .wp21-call-avatar'), { displayName: peerName }, peerName || 'Пользователь');
    callUiVisible(true);
    const peerUid = currentCallPeerUid;
    if (peerUid) {
      loadPublicProfile(peerUid).then(profile => {
        if (currentCallPeerUid === peerUid) {
          paintAvatar(document.querySelector('#wp21CallLayer .wp21-call-avatar'), profile, peerName || 'Пользователь');
        }
      });
    }
  }

  function queueRemoteCandidate(candidate) {
    if (!callPc) return;
    if (!callPc.remoteDescription) { pendingCandidates.push(candidate); return; }
    callPc.addIceCandidate(new RTCIceCandidate(candidate)).catch(error => console.warn('[WeatherPro/V21] ICE candidate:', error));
  }

  async function drainCandidates() {
    if (!callPc?.remoteDescription) return;
    const queued = pendingCandidates.splice(0);
    for (const candidate of queued) {
      try { await callPc.addIceCandidate(new RTCIceCandidate(candidate)); }
      catch (error) { console.warn('[WeatherPro/V21] Queued ICE candidate:', error); }
    }
  }

  function setupPeerConnection() {
    callRemoteStream = new MediaStream();
    callPc.ontrack = event => {
      const streams = event.streams?.length ? event.streams : [new MediaStream([event.track])];
      streams[0].getTracks().forEach(track => {
        if (!callRemoteStream.getTracks().some(existing => existing.id === track.id)) callRemoteStream.addTrack(track);
      });
      if (event.track?.kind === 'audio') startCallVoiceMonitor(callRemoteStream, 'remote');
      if (currentCallKind === 'video') {
        const remoteVideo = $('wp21RemoteVideo');
        if (event.track?.kind === 'video') {
          setRemoteVideoPlaceholder(true);
          event.track.onunmute = () => setRemoteVideoPlaceholder(false);
          event.track.onmute = () => setRemoteVideoPlaceholder(true);
          event.track.onended = () => setRemoteVideoPlaceholder(true);
        }
        if (remoteVideo) {
          remoteVideo.autoplay = true;
          remoteVideo.playsInline = true;
          remoteVideo.srcObject = callRemoteStream;
          remoteVideo.onloadeddata = () => {
            const liveVideo = callRemoteStream.getVideoTracks().some(track => track.readyState === 'live' && !track.muted);
            setRemoteVideoPlaceholder(!liveVideo);
          };
          remoteVideo.play?.().then(() => {
            if (remoteVideo.readyState >= 2 && callRemoteStream.getVideoTracks().some(track => track.readyState === 'live' && !track.muted)) setRemoteVideoPlaceholder(false);
          }).catch(() => {});
        }
        if ($('wp21RemoteAudio')) $('wp21RemoteAudio').srcObject = null;
      } else {
        if ($('wp21RemoteVideo')) $('wp21RemoteVideo').srcObject = null;
        const remoteAudio = $('wp21RemoteAudio');
        if (remoteAudio) { remoteAudio.autoplay = true; remoteAudio.srcObject = callRemoteStream; remoteAudio.play?.().catch(() => {}); }
      }
      setCallStatus('На связи');
    };
    callPc.onicecandidate = event => {
      if (!event.candidate || !currentCallId || !getUid()) return;
      fbDb.collection('calls').doc(currentCallId).collection('candidates').add({
        from: getUid(), candidate: event.candidate.toJSON(), createdAt: stamp()
      }).catch(error => {
        console.error('[WeatherPro/V23] ICE candidate write failed:', error);
        if (currentCallId) notify('Firebase отклонил ICE-кандидат: ' + (error.code || error.message) + '. Проверьте раздел calls/candidates в rules.txt.', true);
      });
    };
    callPc.oniceconnectionstatechange = () => {
      const state = callPc?.iceConnectionState || 'checking';
      setCallNetworkStatus(state);
      if (['connected', 'completed'].includes(state)) setCallStatus('На связи');
      else if (['failed', 'disconnected'].includes(state)) setCallStatus('Проблема с соединением. Проверяем сеть…');
    };
    callPc.onconnectionstatechange = () => {
      setCallNetworkStatus(callPc?.connectionState || 'checking');
      if (callPc?.connectionState === 'connected') {
        setCallStatus('На связи');
        if (callTimeout) clearTimeout(callTimeout);
        callTimeout = null;
      }
      if (callPc?.connectionState === 'failed') {
        setCallStatus('Не удалось установить соединение. Возможна необходимость TURN-сервера.');
        const errorBox = $('wp21CallError');
        if (errorBox) errorBox.textContent = 'STUN не передаёт медиаданные через все типы NAT. Для некоторых мобильных сетей нужен TURN relay.';
      }
    };
    if ($('wp21LocalVideo')) {
      const localVideo = $('wp21LocalVideo');
      localVideo.muted = true; localVideo.autoplay = true; localVideo.playsInline = true;
      applyCallCameraOrientation();
      localVideo.srcObject = callLocalStream;
      localVideo.onloadeddata = () => { applyCallCameraOrientation(); setLocalVideoPlaceholder(false); };
      localVideo.onloadedmetadata = applyCallCameraOrientation;
      localVideo.play?.().then(() => { applyCallCameraOrientation(); if (localVideo.readyState >= 2) setLocalVideoPlaceholder(false); }).catch(() => {});
    }
  }

  function subscribeRemoteCandidates(callId, peerUid) {
    remoteCandidateUnsubscribe?.();
    const query = fbDb.collection('calls').doc(callId).collection('candidates').where('from', '==', peerUid);
    remoteCandidateUnsubscribe = query.onSnapshot(snapshot => {
      snapshot.docChanges().forEach(change => {
        if (change.type === 'added') queueRemoteCandidate(change.doc.data().candidate);
      });
    }, error => {
      console.error('[WeatherPro/V23] ICE listener failed:', error);
      notify('Не удалось прочитать ICE-кандидаты: ' + (error.code || error.message) + '. Проверьте правила Firestore.', true);
    });
  }

  async function listenCallDocument(callId) {
    callUnsubscribe?.();
    callUnsubscribe = fbDb.collection('calls').doc(callId).onSnapshot(async snapshot => {
      if (!snapshot.exists || currentCallId !== callId) return;
      const call = snapshot.data() || {};
      if (call.status === 'ended' || call.status === 'declined') {
        await endCall(false);
        return;
      }
      if (call.answer && currentCallRole === 'caller' && callPc && !callPc.remoteDescription && !settingRemoteDescription) {
        settingRemoteDescription = true;
        try {
          await callPc.setRemoteDescription(new RTCSessionDescription(call.answer));
          await drainCandidates();
          setCallStatus('Ответ получен. Соединяем…');
        } catch (error) {
          console.error('[WeatherPro/V21] Set remote answer:', error);
          notify('Не удалось принять ответ звонка.', true);
          await endCall(true);
        } finally { settingRemoteDescription = false; }
      }
      if (call.status === 'active') setCallStatus('Подключение…');
    }, error => {
      console.error('[WeatherPro/V21] Call listener:', error);
      notify('Потеряна связь с сигнализацией звонка: ' + (error.code || error.message), true);
    });
  }

  async function startCall(kind) {
    const uid = getUid();
    const peerUid = activeChatOtherUid;
    const chatId = activeChatId;
    if (!uid || !peerUid || !chatId || chatRefCollections.get(chatId) === 'groupChats') return notify('Звонки доступны в личном диалоге, откройте профиль участника.', true);
    if (currentCallId || callPc) return notify('Звонок уже активен.', true);
    if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) return notify('Звонки доступны в современном браузере через HTTPS или localhost.', true);
    const sessionId = ++callSessionId;
    try {
      currentCallKind = kind;
      currentCallRole = 'caller';
      currentCallPeerUid = peerUid;
      pendingCandidates = [];
      settingRemoteDescription = false;
      showCallUi(activeChatOtherUid === peerUid ? ($('chatTitle')?.textContent || 'Пользователь') : 'Пользователь', kind, 'Запрашиваем доступ к микрофону…');
      const peerConnection = new RTCPeerConnection(RTC_CONFIG);
      callPc = peerConnection;
      const localStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: kind === 'video' ? { facingMode: { ideal: 'user' }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 24, max: 30 } } : false
      });
      if (sessionId !== callSessionId) { localStream.getTracks().forEach(track => track.stop()); return; }
      callLocalStream = localStream;
      startCallVoiceMonitor(localStream, 'local');
      localStream.getTracks().forEach(track => peerConnection.addTrack(track, localStream));
      const offer = await peerConnection.createOffer();
      if (sessionId !== callSessionId) return;
      const callRef = fbDb.collection('calls').doc();
      currentCallId = callRef.id;
      ensureCallVoiceLoop();
      setupPeerConnection();
      await callRef.set({
        callerId: uid,
        callerName: String((typeof currentUser !== 'undefined' && currentUser?.name) || fbUser?.displayName || 'Пользователь').slice(0, 80),
        calleeId: peerUid,
        chatId,
        type: kind,
        offer: { type: offer.type, sdp: offer.sdp },
        status: 'ringing',
        createdAt: stamp()
      });
      if (sessionId !== callSessionId) { await callRef.update({ status: 'ended', updatedAt: stamp() }).catch(() => {}); return; }
      await peerConnection.setLocalDescription(offer);
      if (sessionId !== callSessionId) return;
      await listenCallDocument(currentCallId);
      subscribeRemoteCandidates(currentCallId, peerUid);
      setCallStatus(kind === 'video' ? 'Видеозвонок · ожидаем ответа…' : 'Голосовой звонок · ожидаем ответа…');
      callTimeout = setTimeout(() => {
        if (currentCallId) { notify('Нет ответа. Звонок завершён.'); endCall(true); }
      }, 65000);
    } catch (error) {
      if (sessionId !== callSessionId) return;
      console.error('[WeatherPro/V21] Start call:', error);
      notify('Не удалось начать звонок: ' + (error.message || error.code || 'проверьте доступ к микрофону и камере'), true);
      await endCall(true);
    }
  }

  async function answerIncomingCall() {
    const pending = pendingIncoming;
    if (!pending || currentCallId || callPc) return;
    const sessionId = ++callSessionId;
    pendingIncoming = null;
    currentCallId = pending.id;
    if ($('wp21IncomingCallLayer')) $('wp21IncomingCallLayer').hidden = true;
    try {
      if (typeof window.openChat === 'function') await window.openChat(pending.data.callerId, pending.data.callerName || 'Пользователь');
      if (sessionId !== callSessionId) return;
      if (activeChatId !== pending.data.chatId) throw new Error('Не удалось открыть диалог для этого звонка. Проверьте, остались ли вы друзьями.');
      currentCallId = pending.id;
      currentCallKind = pending.data.type;
      currentCallRole = 'callee';
      currentCallPeerUid = pending.data.callerId;
      pendingCandidates = [];
      settingRemoteDescription = false;
      showCallUi(pending.data.callerName || 'Пользователь', currentCallKind, 'Подключаемся…');
      const peerConnection = new RTCPeerConnection(RTC_CONFIG);
      callPc = peerConnection;
      const localStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: currentCallKind === 'video' ? { facingMode: { ideal: 'user' }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 24, max: 30 } } : false
      });
      if (sessionId !== callSessionId) { localStream.getTracks().forEach(track => track.stop()); return; }
      callLocalStream = localStream;
      startCallVoiceMonitor(localStream, 'local');
      localStream.getTracks().forEach(track => peerConnection.addTrack(track, localStream));
      setupPeerConnection();
      await peerConnection.setRemoteDescription(new RTCSessionDescription(pending.data.offer));
      if (sessionId !== callSessionId) return;
      await drainCandidates();
      const answer = await peerConnection.createAnswer();
      await peerConnection.setLocalDescription(answer);
      if (sessionId !== callSessionId) return;
      const acceptedCallRef = fbDb.collection('calls').doc(currentCallId);
      await acceptedCallRef.update({ answer: { type: answer.type, sdp: answer.sdp }, status: 'active', updatedAt: stamp() });
      if (sessionId !== callSessionId) { await acceptedCallRef.update({ status: 'ended', updatedAt: stamp() }).catch(() => {}); return; }
      await listenCallDocument(currentCallId);
      subscribeRemoteCandidates(currentCallId, currentCallPeerUid);
      setCallStatus('Соединяем…');
      callTimeout = setTimeout(() => { if (currentCallId) { notify('Не удалось установить соединение за отведённое время.'); endCall(true); } }, 65000);
    } catch (error) {
      if (sessionId !== callSessionId) return;
      console.error('[WeatherPro/V21] Accept call:', error);
      notify('Не удалось принять звонок: ' + (error.message || error.code || 'ошибка подключения'), true);
      await endCall(true);
    }
  }

  async function declineIncomingCall() {
    const pending = pendingIncoming;
    pendingIncoming = null;
    if ($('wp21IncomingCallLayer')) $('wp21IncomingCallLayer').hidden = true;
    if (pending?.id && fbDb) {
      await fbDb.collection('calls').doc(pending.id).update({ status: 'declined', updatedAt: stamp() }).catch(error => console.warn('[WeatherPro/V21] Decline call:', error));
    }
  }

  async function clearOwnCallCandidates(callId, uid) {
    if (!callId || !uid || !fbDb) return;
    try {
      const snap = await fbDb.collection('calls').doc(callId).collection('candidates').where('from', '==', uid).get();
      for (let start = 0; start < snap.docs.length; start += 400) {
        const batch = fbDb.batch();
        snap.docs.slice(start, start + 400).forEach(doc => batch.delete(doc.ref));
        await batch.commit();
      }
    } catch (error) {
      console.warn('[WeatherPro/V21] ICE candidate cleanup:', error.code || error.message);
    }
  }

  async function endCall(updateRemote = true) {
    const callId = currentCallId;
    const uid = getUid();
    const durationSeconds = callConnectedAt ? Math.max(0, Math.floor((Date.now() - callConnectedAt) / 1000)) : 0;
    callSessionId++;
    if (callTimeout) clearTimeout(callTimeout);
    callTimeout = null;
    callUnsubscribe?.();
    localCandidateUnsubscribe?.();
    remoteCandidateUnsubscribe?.();
    callUnsubscribe = localCandidateUnsubscribe = remoteCandidateUnsubscribe = null;
    stopCallVoiceMonitors();
    if (callPc) {
      callPc.onicecandidate = null;
      callPc.ontrack = null;
      callPc.onconnectionstatechange = null;
      callPc.oniceconnectionstatechange = null;
      callPc.close();
    }
    callLocalStream?.getTracks().forEach(track => track.stop());
    callRemoteStream?.getTracks().forEach(track => track.stop());
    if (callDurationTimer) clearInterval(callDurationTimer);
    callDurationTimer = null;
    callConnectedAt = 0;
    callPc = callLocalStream = callRemoteStream = null;
    if ($('wp21LocalVideo')) $('wp21LocalVideo').srcObject = null;
    if ($('wp21RemoteVideo')) $('wp21RemoteVideo').srcObject = null;
    if ($('wp21RemoteAudio')) $('wp21RemoteAudio').srcObject = null;
    currentCallId = null;
    currentCallKind = currentCallRole = currentCallPeerUid = null;
    pendingCandidates = [];
    settingRemoteDescription = false;
    callUiVisible(false);
    $('wp21CallLayer')?.classList.remove('is-connected', 'is-video-call', 'is-audio-call');
    updateCallDuration();
    if (updateRemote && callId && fbDb) {
      await fbDb.collection('calls').doc(callId).update({ status: 'ended', updatedAt: stamp(), endedAt: stamp(), durationSeconds }).catch(error => console.warn('[WeatherPro/V29.4] End call update:', error.code || error.message));
    }
    if (callId && uid) await clearOwnCallCandidates(callId, uid);
  }

  async function toggleCallMute() {
    const track = callLocalStream?.getAudioTracks() || [];
    if (!track.length) return;
    const enable = !track[0].enabled;
    track.forEach(item => { item.enabled = enable; });
    const button = $('wp21MuteCallButton');
    if (button) {
      button.classList.toggle('is-off', !enable);
      button.innerHTML = enable ? '<i class="fa-solid fa-microphone"></i>' : '<i class="fa-solid fa-microphone-slash"></i>';
      button.title = enable ? 'Выключить микрофон' : 'Включить микрофон';
      button.setAttribute('aria-label', button.title);
      button.setAttribute('aria-pressed', String(!enable));
    }
    const label = $('wp21MuteCallLabel');
    if (label) label.textContent = enable ? 'Микрофон' : 'Без звука';
    if (!enable) { callVoiceState.local = false; setVoiceMeter('local', 0); updateVoiceActivityUi(); }
  }

  function toggleCallSpeaker() {
    callSpeakerEnabled = !callSpeakerEnabled;
    const target = currentCallKind === 'video' ? $('wp21RemoteVideo') : $('wp21RemoteAudio');
    if (target) target.muted = !callSpeakerEnabled;
    const button = $('wp21SpeakerCallButton');
    if (button) {
      button.classList.toggle('is-off', !callSpeakerEnabled);
      button.innerHTML = callSpeakerEnabled ? '<i class="fa-solid fa-volume-high"></i>' : '<i class="fa-solid fa-volume-xmark"></i>';
      button.title = callSpeakerEnabled ? 'Выключить звук собеседника' : 'Включить звук собеседника';
      button.setAttribute('aria-label', button.title);
      button.setAttribute('aria-pressed', String(callSpeakerEnabled));
    }
    const label = $('wp21SpeakerCallLabel');
    if (label) label.textContent = callSpeakerEnabled ? 'Звук' : 'Без звука';
  }

  function toggleCallCamera() {
    const track = callLocalStream?.getVideoTracks()?.[0];
    if (!track) return;
    track.enabled = !track.enabled;
    const button = $('wp21CameraCallButton');
    if (button) {
      button.classList.toggle('is-off', !track.enabled);
      button.innerHTML = track.enabled ? '<i class="fa-solid fa-video"></i>' : '<i class="fa-solid fa-video-slash"></i>';
      button.title = track.enabled ? 'Выключить камеру' : 'Включить камеру';
      button.setAttribute('aria-label', button.title);
      button.setAttribute('aria-pressed', String(!track.enabled));
    }
    setLocalVideoPlaceholder(!track.enabled);
    const label = $('wp21CameraCallLabel');
    if (label) label.textContent = track.enabled ? 'Камера' : 'Камера выкл.';
  }

  function callDateValue(value) {
    if (value && typeof value.toDate === 'function') return value.toDate();
    if (value && Number.isFinite(value.seconds)) return new Date(value.seconds * 1000);
    if (value instanceof Date) return value;
    return null;
  }

  function formatCallDate(value) {
    const date = callDateValue(value);
    if (!date || Number.isNaN(date.getTime())) return 'Дата неизвестна';
    return new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(date);
  }

  function formatCallLength(seconds) {
    const total = Math.max(0, Math.floor(Number(seconds) || 0));
    if (!total) return '';
    const hours = Math.floor(total / 3600);
    const mins = Math.floor((total % 3600) / 60);
    const secs = total % 60;
    return hours ? `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}` : `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  function callHistoryStatus(data, outgoing) {
    const created = callDateValue(data.createdAt)?.getTime() || 0;
    const staleRinging = data.status === 'ringing' && created && Date.now() - created > 65000;
    if (data.status === 'declined') return outgoing ? 'Отклонён' : 'Вы отклонили';
    if (data.status === 'active') return 'Идёт разговор';
    if (data.status === 'ringing' && !staleRinging) return outgoing ? 'Вызов' : 'Входящий';
    if ((data.status === 'ringing' && staleRinging) || (data.status === 'ended' && !data.answer)) {
      return outgoing ? 'Нет ответа' : 'Пропущенный';
    }
    if (data.status === 'ended') return 'Завершён';
    return 'Вызов';
  }

  async function renderCallHistory() {
    const list = $('wp21CallHistoryList');
    const uid = getUid();
    if (!list) return;
    list.replaceChildren();
    if (!uid) {
      const empty = document.createElement('div');
      empty.className = 'wp21-call-history-empty';
      empty.textContent = 'Войдите в аккаунт, чтобы посмотреть историю звонков.';
      list.appendChild(empty);
      return;
    }
    const loading = document.createElement('div');
    loading.className = 'wp21-call-history-empty';
    loading.textContent = 'Загружаем историю звонков…';
    list.appendChild(loading);
    try {
      const [incoming, outgoing] = await Promise.all([
        fbDb.collection('calls').where('calleeId', '==', uid).orderBy('createdAt', 'desc').limit(40).get(),
        fbDb.collection('calls').where('callerId', '==', uid).orderBy('createdAt', 'desc').limit(40).get()
      ]);
      const unique = new Map();
      [...incoming.docs, ...outgoing.docs].forEach(doc => unique.set(doc.id, { id: doc.id, ref: doc.ref, data: doc.data() || {} }));
      const records = [...unique.values()].sort((a, b) => {
        const at = callDateValue(a.data.createdAt)?.getTime() || 0;
        const bt = callDateValue(b.data.createdAt)?.getTime() || 0;
        return bt - at;
      }).slice(0, 60);
      list.replaceChildren();
      if (!records.length) {
        const empty = document.createElement('div');
        empty.className = 'wp21-call-history-empty';
        empty.innerHTML = '<i class="fa-solid fa-phone-volume"></i><strong>Звонков пока нет</strong><span>Здесь появятся входящие и исходящие вызовы.</span>';
        list.appendChild(empty);
        return;
      }
      const profiles = new Map();
      await Promise.all(records.map(async record => {
        const data = record.data;
        const peerUid = data.callerId === uid ? data.calleeId : data.callerId;
        if (peerUid && !profiles.has(peerUid)) profiles.set(peerUid, loadPublicProfile(peerUid).catch(() => ({})));
      }));
      for (const record of records) {
        const data = record.data;
        const outgoing = data.callerId === uid;
        const peerUid = outgoing ? data.calleeId : data.callerId;
        const profile = peerUid ? await (profiles.get(peerUid) || Promise.resolve({})) : {};
        const peerName = safeText(profile?.displayName || profile?.name || (outgoing ? 'Исходящий вызов' : 'Контакт')).trim() || 'Контакт';
        const status = callHistoryStatus(data, outgoing);
        const missed = status === 'Пропущенный' || status === 'Нет ответа';
        const item = document.createElement('article');
        item.className = `wp21-call-history-item${missed ? ' is-missed' : ''}`;
        const icon = document.createElement('div');
        icon.className = 'wp21-call-history-icon';
        const iconEl = document.createElement('i');
        iconEl.className = `fa-solid ${data.type === 'video' ? 'fa-video' : 'fa-phone'}`;
        icon.appendChild(iconEl);
        const copy = document.createElement('div');
        copy.className = 'wp21-call-history-copy';
        const name = document.createElement('strong');
        name.textContent = peerName;
        const details = document.createElement('span');
        const direction = outgoing ? 'Исходящий' : 'Входящий';
        const kind = data.type === 'video' ? 'видеозвонок' : 'аудиозвонок';
        const duration = formatCallLength(data.durationSeconds);
        details.textContent = `${direction} · ${kind}${duration ? ` · ${duration}` : ''}`;
        const meta = document.createElement('small');
        meta.textContent = `${formatCallDate(data.createdAt)} · ${status}`;
        copy.append(name, details, meta);
        const repeat = document.createElement('button');
        repeat.type = 'button';
        repeat.className = 'wp21-call-history-repeat';
        repeat.title = 'Позвонить снова';
        repeat.setAttribute('aria-label', `Позвонить: ${peerName}`);
        repeat.innerHTML = '<i class="fa-solid fa-phone"></i>';
        repeat.addEventListener('click', async () => {
          $('wp21CallHistoryLayer').hidden = true;
          try {
            if (typeof window.openChat !== 'function' || !peerUid) throw new Error('Не удалось открыть личный чат этого пользователя.');
            await window.openChat(peerUid, peerName);
            startCall(data.type === 'video' ? 'video' : 'audio');
          } catch (error) {
            notify(error.message || 'Не удалось начать звонок.', true);
          }
        });
        item.append(icon, copy, repeat);
        list.appendChild(item);
      }
    } catch (error) {
      console.error('[WeatherPro/V29.4] Call history load failed:', error);
      list.replaceChildren();
      const failed = document.createElement('div');
      failed.className = 'wp21-call-history-empty is-error';
      failed.textContent = 'Не удалось загрузить историю. Опубликуйте обновлённые правила Firestore из файла rules.txt и попробуйте снова.';
      list.appendChild(failed);
    }
  }

  async function openCallHistory() {
    const layer = $('wp21CallHistoryLayer');
    if (!layer) return;
    layer.hidden = false;
    await renderCallHistory();
  }

  function startIncomingListener(user) {
    if (!user?.uid || !fbDb) return;
    if (incomingUnsubscribe) incomingUnsubscribe();
    callHandled = new Set();
    // A single-field query avoids the three-field composite-index dependency.
    // Firestore rules restrict this listener to documents addressed to this UID.
    const query = fbDb.collection('calls').where('calleeId', '==', user.uid);
    incomingUnsubscribe = query.onSnapshot(snapshot => {
      snapshot.docChanges().forEach(change => {
        const data = change.doc.data() || {};
        if (pendingIncoming?.id === change.doc.id && data.status !== 'ringing') {
          pendingIncoming = null;
          if ($('wp21IncomingCallLayer')) $('wp21IncomingCallLayer').hidden = true;
          return;
        }
        if (change.type === 'removed' && pendingIncoming?.id === change.doc.id) {
          pendingIncoming = null;
          if ($('wp21IncomingCallLayer')) $('wp21IncomingCallLayer').hidden = true;
          return;
        }
        if (!['added', 'modified'].includes(change.type) || data.status !== 'ringing') return;
        if (data.calleeId !== user.uid || data.callerId === user.uid || !data.chatId || !['audio', 'video'].includes(data.type) || !data.offer?.sdp) return;
        if (currentCallId || callPc || callHandled.has(change.doc.id)) return;
        const created = data.createdAt?.toDate ? data.createdAt.toDate().getTime() : Date.now();
        if (Number.isFinite(created) && Date.now() - created > 90000) return;
        callHandled.add(change.doc.id);
        pendingIncoming = { id: change.doc.id, data };
        const layer = $('wp21IncomingCallLayer');
        const callerName = data.callerName || 'Пользователь';
        if ($('wp21IncomingCallerName')) $('wp21IncomingCallerName').textContent = callerName;
        if ($('wp21IncomingCallType')) $('wp21IncomingCallType').textContent = data.type === 'video' ? 'Входящий видеозвонок' : 'Входящий голосовой звонок';
        paintAvatar(document.querySelector('#wp21IncomingCallLayer .wp21-call-avatar'), { displayName: callerName }, callerName);
        if (layer) layer.hidden = false;
        if (navigator.vibrate) { try { navigator.vibrate([250, 120, 250]); } catch (_) {} }
        loadPublicProfile(data.callerId).then(profile => {
          if (pendingIncoming?.id === change.doc.id) paintAvatar(document.querySelector('#wp21IncomingCallLayer .wp21-call-avatar'), profile, callerName);
        });
      });
    }, error => {
      console.error('[WeatherPro/V23] Incoming call listener failed:', error);
      notify('Не удалось получить входящие звонки из Firestore: ' + (error.code || error.message) + '. Проверьте опубликованные rules.txt.', true);
    });
  }

  function stopIncomingListener() {
    incomingUnsubscribe?.();
    incomingUnsubscribe = null;
    pendingIncoming = null;
    if ($('wp21IncomingCallLayer')) $('wp21IncomingCallLayer').hidden = true;
  }

  function bindUi() {
    $('wp21AttachButton')?.addEventListener('click', () => $('wp21FileInput')?.click());
    $('wp21PhotoButton')?.addEventListener('click', () => $('wp21MediaInput')?.click());
    $('wp21FileInput')?.addEventListener('change', async event => {
      const files = Array.from(event.target.files || []);
      event.target.value = '';
      for (const file of files) await uploadFile(file);
    });
    $('wp21MediaInput')?.addEventListener('change', async event => {
      const files = Array.from(event.target.files || []);
      event.target.value = '';
      for (const file of files) await uploadFile(file);
    });
    $('wp21VoiceButton')?.addEventListener('click', toggleVoiceRecording);
    $('wp21VideoNoteButton')?.addEventListener('click', startVideoNote);
    $('wp21VideoNoteStop')?.addEventListener('click', () => {
      if (videoRecorder && videoRecorder.state !== 'inactive') videoRecorder.stop();
      if (videoTimer) clearInterval(videoTimer);
      videoTimer = null;
    });
    $('wp21VideoNoteCancel')?.addEventListener('click', closeVideoNotePanel);
    $('wp21VideoNoteAgain')?.addEventListener('click', startVideoNote);
    $('wp21VideoNoteSend')?.addEventListener('click', sendVideoNote);
    $('wp21AudioCallButton')?.addEventListener('click', () => startCall('audio'));
    $('wp21VideoCallButton')?.addEventListener('click', () => startCall('video'));
    $('wp21CallHistoryButton')?.addEventListener('click', openCallHistory);
    $('wp21CallHistoryClose')?.addEventListener('click', () => { if ($('wp21CallHistoryLayer')) $('wp21CallHistoryLayer').hidden = true; });
    $('wp21CallHistoryBackdrop')?.addEventListener('click', () => { if ($('wp21CallHistoryLayer')) $('wp21CallHistoryLayer').hidden = true; });
    $('wp21MinimizeCallButton')?.addEventListener('click', () => setCallMinimized(true));
    $('wp21RestoreCallButton')?.addEventListener('click', () => setCallMinimized(false));
    $('wp21MiniEndCallButton')?.addEventListener('click', () => endCall(true));
    $('wp21EndCallButton')?.addEventListener('click', () => endCall(true));
    $('wp21MuteCallButton')?.addEventListener('click', toggleCallMute);
    $('wp21SpeakerCallButton')?.addEventListener('click', toggleCallSpeaker);
    $('wp21CameraCallButton')?.addEventListener('click', toggleCallCamera);
    $('wp21AcceptCallButton')?.addEventListener('click', answerIncomingCall);
    $('wp21DeclineCallButton')?.addEventListener('click', declineIncomingCall);
    $('chatMessageInput')?.addEventListener('input', event => {
      const area = event.currentTarget;
      area.style.height = 'auto';
      area.style.height = `${Math.min(area.scrollHeight, 125)}px`;
    });
    $('chatMessageInput')?.addEventListener('keydown', event => {
      if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        sendTextMessage(event);
      }
    });
  }

  function wrapNavigation() {
    const originalShowPage = window.showPage;
    if (typeof originalShowPage === 'function' && !originalShowPage.__wp21Wrapped) {
      const wrapped = function (id) {
        const previousMediaChatId = activeMediaChatId;
        if (id !== 'chat') {
          cancelVoiceRecording();
          closeVideoNotePanel();
          clearReplyTarget();
          clearReactionListeners();
          if (currentCallId) setCallMinimized(true);
          if (currentCallId && currentCallRole === 'callee' && !callPc) endCall(true);
        }
        const result = originalShowPage.apply(this, arguments);
        if (id === 'chat' && currentCallId) setCallMinimized(false);
        document.body.classList.toggle('wp21-chat-open', id === 'chat');
        if (id !== 'chat' && previousMediaChatId) {
          releaseObjectUrls(previousMediaChatId);
          if (activeMediaChatId === previousMediaChatId) activeMediaChatId = '';
        }
        if (id !== 'chat') setTimeout(() => { const panel = $('chatMessages'); if (panel) panel.scrollTop = panel.scrollHeight; }, 0);
        return result;
      };
      wrapped.__wp21Wrapped = true;
      window.showPage = wrapped;
    }
    const originalOpenChat = window.openChat;
    if (typeof originalOpenChat === 'function' && !originalOpenChat.__wp21Wrapped) {
      const wrapped = async function () {
        const previousMediaChatId = activeMediaChatId;
        const uid = getUid();
        const targetOtherUid = arguments[0];
        const targetChatId = uid && targetOtherUid ? [String(uid), String(targetOtherUid)].sort().join('__') : '';
        if (targetChatId) chatRefCollections.set(targetChatId, 'chats');
        if (previousMediaChatId && targetChatId && previousMediaChatId !== targetChatId) {
          cancelVoiceRecording();
          closeVideoNotePanel();
          clearReplyTarget();
          clearReactionListeners();
          releaseObjectUrls(previousMediaChatId);
        }
        const result = await originalOpenChat.apply(this, arguments);
        document.body.classList.add('wp21-chat-open');
        if (currentCallId) setCallMinimized(false);
        activeMediaChatId = activeChatId || '';
        if (activeChatId) chatRefCollections.set(activeChatId, 'chats');
        const callActions = document.querySelector('.wp21-chat-actions');
        if (callActions) callActions.hidden = false;
        if (previousMediaChatId && previousMediaChatId !== activeMediaChatId) releaseObjectUrls(previousMediaChatId);
        renderMessages();
        if (activeChatOtherUid) hydratePeerAvatar(activeChatOtherUid);
        if (activeChatId) loadPinnedMessage(activeChatId);
        const loadOlder = $('wp16LoadOlderChat');
        if (loadOlder && (activeChatMessagesCache || []).length < 200) loadOlder.hidden = true;
        return result;
      };
      wrapped.__wp21Wrapped = true;
      window.openChat = wrapped;
    }
  }

  function boot() {
    if (typeof fbDb === 'undefined' || !fbDb || typeof fbAuth === 'undefined' || !fbAuth) {
      console.error('[WeatherPro/V21] Firebase is not initialized; messaging upgrade cannot start.');
      return;
    }
    bindUi();
    wrapNavigation();
    window.renderChatMessages = renderMessages;
    window.sendChatMessage = sendTextMessage;
    window.filterChatMessages = renderMessages;
    window.wp21StartCall = startCall;
    window.wp21EndCall = endCall;
    window.wp21UploadFile = uploadFile;
    window.wp21CloseVideoNote = closeVideoNotePanel;
    window.wp21SetReplyTarget = setReplyTarget;
    window.wp21ToggleReaction = toggleMessageReaction;
    window.wp23LoadPinnedMessage = loadPinnedMessage;
    window.wp23SetChatCollection = (chatId, collectionName) => {
      if (!chatId) return;
      if (collectionName === 'groupChats') chatRefCollections.set(String(chatId), 'groupChats');
      else chatRefCollections.set(String(chatId), 'chats');
      if (String(chatId) === activeChatId) activeMediaChatId = String(chatId);
    };
    window.wp23ClearChatCollectionCache = () => chatRefCollections.clear();
    window.wp23LoadPublicProfile = loadPublicProfile;
    window.wp23PaintAvatar = paintAvatar;

    fbAuth.onAuthStateChanged(user => {
      if (user) {
        if (authUserUid && authUserUid !== user.uid) {
          cancelVoiceRecording();
          closeVideoNotePanel();
          if (currentCallId || callPc) endCall(true);
          releaseObjectUrls();
          activeMediaChatId = '';
        }
        authUserUid = user.uid;
        startIncomingListener(user);
      } else {
        authUserUid = '';
        stopIncomingListener();
        if (currentCallId || callPc) endCall(true);
        cancelVoiceRecording();
        closeVideoNotePanel();
        releaseObjectUrls();
        activeMediaChatId = '';
        publicProfileCache.clear();
        publicProfileLoads.clear();
        chatRefCollections.clear();
      }
    });

    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && $('wp21CallHistoryLayer') && !$('wp21CallHistoryLayer').hidden) {
        $('wp21CallHistoryLayer').hidden = true;
      }
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && $('chat-page')?.classList.contains('active')) renderMessages();
    });
    window.addEventListener('beforeunload', () => {
      try { mediaStream?.getTracks().forEach(track => track.stop()); } catch (_) {}
      try { videoStream?.getTracks().forEach(track => track.stop()); } catch (_) {}
      try { callLocalStream?.getTracks().forEach(track => track.stop()); } catch (_) {}
      try { callRemoteStream?.getTracks().forEach(track => track.stop()); } catch (_) {}
      try { callPc?.close(); } catch (_) {}
      releaseObjectUrls();
    });
    console.info('[WeatherPro/V21] Messaging upgrade initialized.');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
})();
