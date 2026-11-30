import { initializeApp, getApps, deleteApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getDatabase,
  ref,
  set,
  get,
  update,
  push,
  onValue,
  off,
  remove
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

const DAY_DURATION_SEC = 120;   // กลางวัน 2 นาที
const NIGHT_DURATION_SEC = 90;   // กลางคืน 1.5 นาที

const ROLES = {
  WEREWOLF: {
    key: 'WEREWOLF',
    name: 'หมาป่า',
    faction: 'ฝ่ายหมาป่า',
    factionClass: 'faction-wolf',
    art: '🐺',
    desc: 'ตื่นในเวลากลางคืนเพื่อเลือกขย้ำเหยื่อ 1 คน เป้าหมายคือทำให้ฝ่ายหมาป่ามีจำนวนไม่น้อยกว่าชาวบ้าน'
  },
  SEER: {
    key: 'SEER',
    name: 'ผู้หยั่งรู้',
    faction: 'ฝ่ายชาวบ้าน',
    factionClass: 'faction-village',
    art: '🔮',
    desc: 'ตื่นในเวลากลางคืนเพื่อส่องดูผู้เล่น 1 คนว่าอยู่ฝ่ายหมาป่าหรือฝ่ายชาวบ้าน'
  },
  BODYGUARD: {
    key: 'BODYGUARD',
    name: 'บอดี้การ์ด',
    faction: 'ฝ่ายชาวบ้าน',
    factionClass: 'faction-village',
    art: '🗡️',
    desc: 'เลือกปกป้องผู้เล่น 1 คนในตอนกลางคืนให้รอดจากการถูกหมาป่าโจมตี'
  },
  CURSED: {
    key: 'CURSED',
    name: 'ผู้ถูกสาป',
    faction: 'ฝ่ายชาวบ้าน (เปลี่ยนฝ่ายได้)',
    factionClass: 'faction-village',
    art: '🩸',
    desc: 'เริ่มต้นอยู่ฝ่ายชาวบ้าน แต่หากถูกหมาป่ากัดในเวลากลางคืนจะแปรสภาพเป็นหมาป่าแทน'
  },
  VILLAGER: {
    key: 'VILLAGER',
    name: 'ชาวบ้าน',
    faction: 'ฝ่ายชาวบ้าน',
    factionClass: 'faction-village',
    art: '🕯️',
    desc: 'ใช้การวิเคราะห์และโหวตในตอนกลางวันเพื่อกำจัดหมาป่าทั้งหมด'
  }
};

const randomNames = ['ผู้เฝ้าสุสาน', 'คนตัดไม้', 'แม่มดป่าลึก', 'นายพราน', 'ผู้พเนจร', 'นักบวชเร้นกาย', 'ช่างตีเหล็ก', 'เด็กเลี้ยงแกะ'];
const CONFIG_STORAGE_KEY = 'werewolf_fb_config_v1';
const DEVICE_ID_KEY = 'werewolf_device_id_v1';

const DEFAULT_FIREBASE_CONFIG = {
  apiKey: "AIzaSyAGveCRSgSFTMSRfkx9LxNmD4bpfZ6HlqU",
  databaseURL: "https://werewolf-horror-default-rtdb.firebaseio.com",
  projectId: "werewolf-horror"
};

const ICE_SERVERS = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' }
  ]
};

const deviceId = localStorage.getItem(DEVICE_ID_KEY) || ('dev_' + Math.random().toString(36).slice(2, 10));
localStorage.setItem(DEVICE_ID_KEY, deviceId);

let mode = 'online';
let selectedAvatar = '🕯️';
let localPlayers = [];
let currentRoomCode = null;
let currentRoomRef = null;
let roomState = null;
let localRevealIndex = 0;
let timerIntervalId = null;
let lastPhasePlayed = null;
let lastMessageCount = 0;
let lastWolfMessageCount = 0;
let soundEnabled = true;
let audioCtx = null;
let bgmIntervalId = null;
let bgmStepIndex = 0;

// WebRTC Voice Chat state
let localMicStream = null;
let isMicOpen = false;
let peerConnections = {};
let remoteAudioElements = {};
let voiceSignalRef = null;
let processedSignalIds = new Set();

function ensureAudioContext() {
  if (!soundEnabled) return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  return audioCtx;
}

function playTone(freq, duration, type = 'sine', delay = 0, gainPeak = 0.12) {
  const ctx = ensureAudioContext();
  if (!ctx) return;
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.03);
}

function playSoundEffect(kind) {
  if (!soundEnabled) return;
  if (kind === 'night') {
    playTone(190, 0.7, 'sawtooth', 0, 0.08);
    playTone(145, 0.9, 'triangle', 0.25, 0.11);
  } else if (kind === 'day') {
    playTone(523.25, 0.22, 'sine', 0, 0.1);
    playTone(659.25, 0.25, 'sine', 0.14, 0.1);
    playTone(783.99, 0.4, 'sine', 0.28, 0.11);
  } else if (kind === 'chat') {
    playTone(680, 0.09, 'sine', 0, 0.06);
  } else if (kind === 'type') {
    const jitter = 520 + Math.random() * 140;
    playTone(jitter, 0.032, 'triangle', 0, 0.028);
  } else if (kind === 'death') {
    playTone(130, 0.45, 'sawtooth', 0, 0.13);
    playTone(95, 0.55, 'square', 0.12, 0.08);
  } else if (kind === 'end') {
    playTone(440, 0.2, 'triangle', 0, 0.1);
    playTone(554.37, 0.2, 'triangle', 0.15, 0.1);
    playTone(659.25, 0.45, 'triangle', 0.3, 0.12);
  }
}

function stopBgmLoop() {
  if (bgmIntervalId) {
    clearInterval(bgmIntervalId);
    bgmIntervalId = null;
  }
}

function startBgmLoop() {
  stopBgmLoop();
  if (!soundEnabled || document.hidden) return;

  const nightPattern = [110, 116.54, 130.81, 116.54, 98, 110, 130.81, 103.83];
  const dayPattern = [261.63, 329.63, 392.0, 329.63, 293.66, 349.23, 440.0, 349.23];

  bgmIntervalId = setInterval(() => {
    if (!soundEnabled || document.hidden || !audioCtx || audioCtx.state !== 'running') return;
    if (isMicOpen) return; // ลดเสียง BGM อัตโนมัติขณะเปิดไมค์พูด
    const isNight = roomState && roomState.phase === 'NIGHT';
    const notes = isNight ? nightPattern : dayPattern;
    const freq = notes[bgmStepIndex % notes.length];
    bgmStepIndex++;
    playTone(freq, isNight ? 1.15 : 0.9, isNight ? 'sine' : 'triangle', 0, isNight ? 0.024 : 0.018);
  }, 1250);
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    stopBgmLoop();
  } else if (soundEnabled) {
    ensureAudioContext();
    startBgmLoop();
  }
});

const soundToggleBtn = document.createElement('button');
soundToggleBtn.type = 'button';
soundToggleBtn.className = 'btn-mini';
soundToggleBtn.textContent = '🔊 เปิดเสียงอยู่';
soundToggleBtn.style.position = 'fixed';
soundToggleBtn.style.top = '14px';
soundToggleBtn.style.left = '14px';
soundToggleBtn.style.zIndex = '20';
soundToggleBtn.addEventListener('click', () => {
  soundEnabled = !soundEnabled;
  soundToggleBtn.textContent = soundEnabled ? '🔊 เปิดเสียงอยู่' : '🔇 ปิดเสียงแล้ว';
  if (soundEnabled) {
    ensureAudioContext();
    playSoundEffect('chat');
    startBgmLoop();
  } else {
    stopBgmLoop();
  }
});
document.body.appendChild(soundToggleBtn);

const voiceControlBar = document.getElementById('voiceControlBar');
const voiceChannelBadge = document.getElementById('voiceChannelBadge');
const voicePeerCount = document.getElementById('voicePeerCount');
const toggleMicBtn = document.getElementById('toggleMicBtn');
const remoteAudiosContainer = document.getElementById('remoteAudiosContainer');

const screenRoom = document.getElementById('screenRoom');
const screenLobby = document.getElementById('screenLobby');
const screenReveal = document.getElementById('screenReveal');
const screenNight = document.getElementById('screenNight');
const screenDay = document.getElementById('screenDay');
const screenEnd = document.getElementById('screenEnd');

const tabOnline = document.getElementById('tabOnline');
const tabLocal = document.getElementById('tabLocal');
const firebaseConfigBox = document.getElementById('firebaseConfigBox');
const configFields = document.getElementById('configFields');
const toggleConfigBtn = document.getElementById('toggleConfigBtn');
const fbApiKey = document.getElementById('fbApiKey');
const fbDatabaseUrl = document.getElementById('fbDatabaseUrl');
const fbProjectId = document.getElementById('fbProjectId');
const saveConfigBtn = document.getElementById('saveConfigBtn');
const configStatus = document.getElementById('configStatus');

const avatarPicker = document.getElementById('avatarPicker');
const uploadAvatar = document.getElementById('uploadAvatar');
const nameInput = document.getElementById('nameInput');
const randomBtn = document.getElementById('randomBtn');
const onlineRoomControls = document.getElementById('onlineRoomControls');
const localRoomControls = document.getElementById('localRoomControls');
const createRoomBtn = document.getElementById('createRoomBtn');
const joinCodeInput = document.getElementById('joinCodeInput');
const joinRoomBtn = document.getElementById('joinRoomBtn');
const addLocalPlayerBtn = document.getElementById('addLocalPlayerBtn');
const localPlayerList = document.getElementById('localPlayerList');
const startLocalGameBtn = document.getElementById('startLocalGameBtn');

const lobbyRoomCode = document.getElementById('lobbyRoomCode');
const lobbyList = document.getElementById('lobbyList');
const lobbySubtitle = document.getElementById('lobbySubtitle');
const hostDistributeBtn = document.getElementById('hostDistributeBtn');
const leaveRoomBtn = document.getElementById('leaveRoomBtn');

const revealPlayerName = document.getElementById('revealPlayerName');
const turnLabel = document.getElementById('turnLabel');
const cardArt = document.getElementById('cardArt');
const cardFaction = document.getElementById('cardFaction');
const cardRoleName = document.getElementById('cardRoleName');
const cardRoleDesc = document.getElementById('cardRoleDesc');
const confirmRoleSeenBtn = document.getElementById('confirmRoleSeenBtn');
const seenProgressText = document.getElementById('seenProgressText');

const nightBadge = document.getElementById('nightBadge');
const nightTimerText = document.getElementById('nightTimerText');
const nightStepTitle = document.getElementById('nightStepTitle');
const nightStepDesc = document.getElementById('nightStepDesc');
const nightWaitingBox = document.getElementById('nightWaitingBox');
const nightWaitingText = document.getElementById('nightWaitingText');
const nightActionBox = document.getElementById('nightActionBox');
const nightTargetList = document.getElementById('nightTargetList');
const seerResultBox = document.getElementById('seerResultBox');
const nightConfirmBtn = document.getElementById('nightConfirmBtn');
const skipNightBtn = document.getElementById('skipNightBtn');

const dayBadge = document.getElementById('dayBadge');
const dayTimerText = document.getElementById('dayTimerText');
const deathAnnouncementBox = document.getElementById('deathAnnouncementBox');
const morningSummaryText = document.getElementById('morningSummaryText');
const skipToNightBtn = document.getElementById('skipToNightBtn');
const voteTargetList = document.getElementById('voteTargetList');
const voteCountText = document.getElementById('voteCountText');

const wolfChatBox = document.getElementById('wolfChatBox');
const wolfChatMessages = document.getElementById('wolfChatMessages');
const wolfChatInput = document.getElementById('wolfChatInput');
const sendWolfChatBtn = document.getElementById('sendWolfChatBtn');

const roomChatBox = document.getElementById('roomChatBox');
const chatMessages = document.getElementById('chatMessages');
const chatInput = document.getElementById('chatInput');
const sendChatBtn = document.getElementById('sendChatBtn');

[chatInput, wolfChatInput, nameInput, joinCodeInput].forEach((input) => {
  if (!input) return;
  input.addEventListener('keydown', (e) => {
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      ensureAudioContext();
      startBgmLoop();
      playSoundEffect('type');
    }
  });
});

let dbInstance = null;

// --- WebRTC Voice Functions ---
function canSpeakInCurrentPhase() {
  if (!roomState || mode !== 'online') return false;
  const me = getMyPlayer();
  if (!me) return false;
  if (roomState.phase === 'LOBBY' || roomState.phase === 'END') return true;
  if (roomState.phase === 'DAY') return Boolean(me.alive);
  if (roomState.phase === 'NIGHT') return Boolean(me.alive && me.roleKey === 'WEREWOLF');
  return false;
}

function canHearPeer(peerId) {
  if (!roomState || !roomState.players) return false;
  const me = getMyPlayer();
  const peer = roomState.players[peerId];
  if (!me || !peer) return false;

  if (roomState.phase === 'NIGHT') {
    return me.alive && me.roleKey === 'WEREWOLF' && peer.alive && peer.roleKey === 'WEREWOLF';
  }
  return true;
}

function updateVoicePermissionsAndUI() {
  const showBar = mode === 'online' && Boolean(roomState) && Boolean(currentRoomCode);
  voiceControlBar.classList.toggle('hidden', !showBar);
  if (!showBar) return;

  const allowedToSpeak = canSpeakInCurrentPhase();
  voiceChannelBadge.className = 'voice-pill';

  if (roomState.phase === 'NIGHT') {
    if (allowedToSpeak) {
      voiceChannelBadge.textContent = '🐺 ช่องเสียงลับฝูงหมาป่า';
      voiceChannelBadge.classList.add('wolf-voice');
    } else {
      voiceChannelBadge.textContent = '🌙 กลางคืน (ปิดไมค์หมู่บ้าน)';
      voiceChannelBadge.classList.add('muted-phase');
    }
  } else if (roomState.phase === 'DAY') {
    voiceChannelBadge.textContent = allowedToSpeak ? '☀️ ช่องเสียง: หมู่บ้าน' : '👻 วิญญาณ (ฟังได้อย่างเดียว)';
  } else {
    voiceChannelBadge.textContent = '🎙️ ช่องเสียง: ห้องรวม';
  }

  toggleMicBtn.disabled = !allowedToSpeak;

  if (!allowedToSpeak && isMicOpen) {
    setMicMutedState(false);
  }

  if (localMicStream) {
    localMicStream.getAudioTracks().forEach(track => {
      track.enabled = isMicOpen && allowedToSpeak;
    });
  }

  Object.entries(remoteAudioElements).forEach(([peerId, audioEl]) => {
    audioEl.muted = !canHearPeer(peerId);
  });

  const connectedCount = Object.values(peerConnections)
    .filter(pc => pc.connectionState === 'connected' || pc.iceConnectionState === 'connected').length;
  voicePeerCount.textContent = `เชื่อมต่อเสียง ${connectedCount} คน`;

  toggleMicBtn.classList.toggle('active', isMicOpen && allowedToSpeak);
  toggleMicBtn.textContent = (isMicOpen && allowedToSpeak) ? '🎙️ เปิดไมค์อยู่' : '🔇 เปิดไมค์';
}

function setMicMutedState(nextOpen) {
  isMicOpen = nextOpen;
  if (localMicStream) {
    localMicStream.getAudioTracks().forEach(t => { t.enabled = isMicOpen; });
  }
  updateVoicePermissionsAndUI();
}

async function ensureLocalMicStream() {
  if (localMicStream) return localMicStream;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw new Error('เบราว์เซอร์นี้ไม่รองรับไมโครโฟน หรือต้องเปิดผ่าน HTTPS');
  }
  localMicStream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    video: false
  });
  localMicStream.getAudioTracks().forEach(t => { t.enabled = isMicOpen; });

  Object.values(peerConnections).forEach(pc => {
    const senders = pc.getSenders();
    localMicStream.getTracks().forEach(track => {
      if (!senders.some(s => s.track === track)) {
        pc.addTrack(track, localMicStream);
      }
    });
  });

  return localMicStream;
}

toggleMicBtn.addEventListener('click', async () => {
  ensureAudioContext();
  if (!canSpeakInCurrentPhase()) return;
  try {
    if (!isMicOpen) {
      await ensureLocalMicStream();
      setMicMutedState(true);
      await syncVoiceMeshPeers();
    } else {
      setMicMutedState(false);
    }
  } catch (err) {
    alert('ไม่สามารถเปิดไมโครโฟนได้: ' + err.message);
  }
});

async function sendVoiceSignal(toId, payload) {
  if (!dbInstance || !currentRoomCode) return;
  await push(ref(dbInstance, `rooms/${currentRoomCode}/voiceSignals/${toId}`), {
    from: deviceId,
    createdAt: Date.now(),
    ...payload
  });
}

function createPeerConnection(peerId) {
  if (peerConnections[peerId]) return peerConnections[peerId];

  const pc = new RTCPeerConnection(ICE_SERVERS);
  peerConnections[peerId] = pc;

  if (localMicStream) {
    localMicStream.getTracks().forEach(track => pc.addTrack(track, localMicStream));
  } else {
    pc.addTransceiver('audio', { direction: 'sendrecv' });
  }

  pc.onicecandidate = (event) => {
    if (event.candidate) {
      sendVoiceSignal(peerId, {
        type: 'candidate',
        candidate: event.candidate.toJSON()
      });
    }
  };

  pc.ontrack = (event) => {
    let audioEl = remoteAudioElements[peerId];
    if (!audioEl) {
      audioEl = document.createElement('audio');
      audioEl.autoplay = true;
      audioEl.playsInline = true;
      remoteAudiosContainer.appendChild(audioEl);
      remoteAudioElements[peerId] = audioEl;
    }
    audioEl.srcObject = event.streams[0];
    audioEl.muted = !canHearPeer(peerId);
    audioEl.play().catch(() => {});
    updateVoicePermissionsAndUI();
  };

  pc.onconnectionstatechange = () => {
    updateVoicePermissionsAndUI();
    if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
      cleanupPeer(peerId);
    }
  };

  return pc;
}

function cleanupPeer(peerId) {
  if (peerConnections[peerId]) {
    try { peerConnections[peerId].close(); } catch {}
    delete peerConnections[peerId];
  }
  if (remoteAudioElements[peerId]) {
    remoteAudioElements[peerId].remove();
    delete remoteAudioElements[peerId];
  }
  updateVoicePermissionsAndUI();
}

function cleanupAllVoice() {
  Object.keys(peerConnections).forEach(cleanupPeer);
  if (voiceSignalRef) {
    off(voiceSignalRef);
    voiceSignalRef = null;
  }
  processedSignalIds.clear();
  if (localMicStream) {
    localMicStream.getTracks().forEach(t => t.stop());
    localMicStream = null;
  }
  isMicOpen = false;
  voiceControlBar.classList.add('hidden');
}

async function syncVoiceMeshPeers() {
  if (mode !== 'online' || !roomState || !roomState.players || !currentRoomCode) return;
  const players = Object.values(roomState.players);
  const activeIds = new Set(players.map(p => p.id));

  Object.keys(peerConnections).forEach(pid => {
    if (!activeIds.has(pid)) cleanupPeer(pid);
  });

  for (const p of players) {
    if (p.id === deviceId) continue;
    if (!peerConnections[p.id] && deviceId < p.id) {
      const pc = createPeerConnection(p.id);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await sendVoiceSignal(p.id, {
        type: 'offer',
        sdp: offer.sdp
      });
    }
  }
  updateVoicePermissionsAndUI();
}

function subscribeVoiceSignals(code) {
  if (voiceSignalRef) off(voiceSignalRef);
  processedSignalIds.clear();
  voiceSignalRef = ref(dbInstance, `rooms/${code}/voiceSignals/${deviceId}`);

  onValue(voiceSignalRef, async (snapshot) => {
    if (!snapshot.exists()) return;
    const signals = snapshot.val();
    for (const [sigId, data] of Object.entries(signals)) {
      if (processedSignalIds.has(sigId)) continue;
      processedSignalIds.add(sigId);

      const fromId = data.from;
      if (!fromId || fromId === deviceId) continue;

      try {
        const pc = createPeerConnection(fromId);
        if (data.type === 'offer') {
          await pc.setRemoteDescription(new RTCSessionDescription({ type: 'offer', sdp: data.sdp }));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await sendVoiceSignal(fromId, { type: 'answer', sdp: answer.sdp });
        } else if (data.type === 'answer') {
          if (pc.signalingState === 'have-local-offer') {
            await pc.setRemoteDescription(new RTCSessionDescription({ type: 'answer', sdp: data.sdp }));
          }
        } else if (data.type === 'candidate' && data.candidate) {
          await pc.addIceCandidate(new RTCIceCandidate(data.candidate));
        }
      } catch (err) {
        console.warn('Voice signaling step skipped:', err);
      }

      remove(ref(dbInstance, `rooms/${code}/voiceSignals/${deviceId}/${sigId}`)).catch(() => {});
    }
  });
}

// --- Firebase & Config ---
function normalizeConfig(cfg) {
  const apiKey = (cfg.apiKey || '').trim();
  let databaseURL = (cfg.databaseURL || '').trim();
  const projectId = (cfg.projectId || '').trim();

  if (databaseURL && !databaseURL.startsWith('http://') && !databaseURL.startsWith('https://')) {
    databaseURL = 'https://' + databaseURL;
  }
  databaseURL = databaseURL.replace(/\/+$/, '');

  return { apiKey, databaseURL, projectId };
}

function loadSavedConfig() {
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed.databaseURL || parsed.databaseURL.includes('[') || parsed.databaseURL.includes(']')) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

async function initFirebaseFromConfig(rawCfg) {
  const cfg = normalizeConfig(rawCfg || {});
  if (!cfg.apiKey || !cfg.databaseURL || !cfg.projectId) {
    dbInstance = null;
    configStatus.textContent = 'ยังไม่ได้ตั้งค่า Firebase Config';
    configStatus.classList.remove('ok');
    return false;
  }
  try {
    const existingApps = getApps();
    for (const oldApp of existingApps) {
      await deleteApp(oldApp);
    }
    const appName = 'werewolf_mp_' + Date.now();
    const app = initializeApp(cfg, appName);
    dbInstance = getDatabase(app, cfg.databaseURL);
    configStatus.textContent = 'พร้อมเชื่อมต่อ Firebase แล้ว (' + cfg.projectId + ')';
    configStatus.classList.add('ok');
    return true;
  } catch (err) {
    configStatus.textContent = 'ตั้งค่า Config ไม่ถูกต้อง: ' + err.message;
    configStatus.classList.remove('ok');
    return false;
  }
}

const activeCfg = loadSavedConfig() || DEFAULT_FIREBASE_CONFIG;
localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(activeCfg));
fbApiKey.value = activeCfg.apiKey || '';
fbDatabaseUrl.value = activeCfg.databaseURL || '';
fbProjectId.value = activeCfg.projectId || '';
initFirebaseFromConfig(activeCfg).then((ok) => {
  if (ok) configFields.classList.add('hidden');
});

toggleConfigBtn.addEventListener('click', () => configFields.classList.toggle('hidden'));

saveConfigBtn.addEventListener('click', async () => {
  ensureAudioContext();
  startBgmLoop();
  const cfg = normalizeConfig({
    apiKey: fbApiKey.value,
    databaseURL: fbDatabaseUrl.value,
    projectId: fbProjectId.value
  });
  localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(cfg));
  const ok = await initFirebaseFromConfig(cfg);
  if (ok) configFields.classList.add('hidden');
});

function setMode(nextMode) {
  mode = nextMode;
  tabOnline.classList.toggle('active', mode === 'online');
  tabLocal.classList.toggle('active', mode === 'local');
  firebaseConfigBox.classList.toggle('hidden', mode !== 'online');
  onlineRoomControls.classList.toggle('hidden', mode !== 'online');
  localRoomControls.classList.toggle('hidden', mode !== 'local');
}

tabOnline.addEventListener('click', () => setMode('online'));
tabLocal.addEventListener('click', () => setMode('local'));

function clearSelectedAvatars() {
  document.querySelectorAll('.avatar-opt').forEach(el => el.classList.remove('selected'));
}

avatarPicker.addEventListener('click', (e) => {
  const btn = e.target.closest('.avatar-opt');
  if (!btn || !btn.dataset.avatar) return;
  clearSelectedAvatars();
  btn.classList.add('selected');
  selectedAvatar = btn.dataset.avatar;
});

uploadAvatar.addEventListener('change', (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    selectedAvatar = String(reader.result);
    clearSelectedAvatars();
    uploadAvatar.parentElement.classList.add('selected');
  };
  reader.readAsDataURL(file);
});

randomBtn.addEventListener('click', () => {
  ensureAudioContext();
  startBgmLoop();
  nameInput.value = randomNames[Math.floor(Math.random() * randomNames.length)];
});

function renderAvatar(avatar, alt) {
  if (typeof avatar === 'string' && avatar.startsWith('data:image')) {
    return `<img src="${avatar}" alt="${alt}" />`;
  }
  return avatar || '🕯️';
}

function switchScreen(target, isDay = false) {
  [screenRoom, screenLobby, screenReveal, screenNight, screenDay, screenEnd]
    .forEach(el => el.classList.add('hidden'));
  target.classList.remove('hidden');
  document.body.classList.toggle('daytime', isDay);
}

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

function buildDeck(count) {
  const wolves = count >= 7 ? 2 : 1;
  const deck = [];
  for (let i = 0; i < wolves; i++) deck.push(ROLES.WEREWOLF.key);
  deck.push(ROLES.SEER.key);
  if (count >= 5) deck.push(ROLES.BODYGUARD.key);
  if (count >= 6) deck.push(ROLES.CURSED.key);
  while (deck.length < count) deck.push(ROLES.VILLAGER.key);

  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function formatSeconds(sec) {
  const safe = Math.max(0, Math.floor(sec));
  const m = String(Math.floor(safe / 60)).padStart(2, '0');
  const s = String(safe % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function getRemainingSeconds() {
  if (!roomState || !roomState.phaseEndAt) return 0;
  return Math.max(0, Math.ceil((roomState.phaseEndAt - Date.now()) / 1000));
}

function startPhaseTimerLoop() {
  if (timerIntervalId) clearInterval(timerIntervalId);
  timerIntervalId = setInterval(async () => {
    if (!roomState || (roomState.phase !== 'NIGHT' && roomState.phase !== 'DAY')) return;
    const rem = getRemainingSeconds();
    if (roomState.phase === 'NIGHT') {
      nightTimerText.textContent = `⏱️ ${formatSeconds(rem)}`;
      if (rem <= 0 && (isHost() || mode === 'local')) {
        await advanceNightStepOrDay();
      }
    } else if (roomState.phase === 'DAY') {
      dayTimerText.textContent = `⏱️ ${formatSeconds(rem)}`;
      if (rem <= 0 && (isHost() || mode === 'local')) {
        await transitionDayToNextNight(getPlayersArray());
      }
    }
  }, 500);
}

startPhaseTimerLoop();

addLocalPlayerBtn.addEventListener('click', () => {
  ensureAudioContext();
  startBgmLoop();
  const name = nameInput.value.trim();
  if (!name) return alert('กรุณาพิมพ์ชื่อผู้เล่นก่อน');
  localPlayers.push({
    id: 'p_' + Math.random().toString(36).slice(2, 8),
    name,
    avatar: selectedAvatar,
    roleKey: null,
    alive: true,
    seenRole: false
  });
  nameInput.value = '';
  renderLocalPlayers();
});

window.removeLocalPlayer = function removeLocalPlayer(id) {
  localPlayers = localPlayers.filter(p => p.id !== id);
  renderLocalPlayers();
};

function renderLocalPlayers() {
  localPlayerList.innerHTML = localPlayers.map((p, i) => `
    <li class="player-item">
      <div class="player-info">
        <div class="mini-avatar">${renderAvatar(p.avatar, p.name)}</div>
        <span>${i + 1}. ${p.name}</span>
      </div>
      <button type="button" class="btn-remove" onclick="removeLocalPlayer('${p.id}')">ลบ</button>
    </li>
  `).join('');

  startLocalGameBtn.disabled = localPlayers.length < 4;
  startLocalGameBtn.textContent = localPlayers.length < 4
    ? `สุ่มแจกบทบาท (${localPlayers.length}/4 คนขั้นต่ำ)`
    : `สุ่มแจก 5 บทบาท (${localPlayers.length} คน)`;
}

startLocalGameBtn.addEventListener('click', () => {
  ensureAudioContext();
  startBgmLoop();
  const deck = buildDeck(localPlayers.length);
  const playersMap = {};
  localPlayers.forEach((p, idx) => {
    playersMap[p.id] = { ...p, roleKey: deck[idx], alive: true, seenRole: false };
  });
  localRevealIndex = 0;
  roomState = {
    hostId: localPlayers[0].id,
    phase: 'REVEAL',
    nightCount: 1,
    nightSteps: [],
    nightStepIndex: 0,
    phaseEndAt: null,
    protectedPlayerId: null,
    lastProtectedPlayerId: null,
    wolfTargetId: null,
    cursedTurnedWolfId: null,
    morningSummary: '',
    hadDeath: false,
    votes: {},
    messages: {},
    wolfMessages: {},
    winnerTitle: '',
    winnerSubtext: '',
    players: playersMap
  };
  renderState();
});

createRoomBtn.addEventListener('click', async () => {
  ensureAudioContext();
  startBgmLoop();
  if (!dbInstance) {
    configFields.classList.remove('hidden');
    return alert('กรุณากรอกและบันทึก Firebase Config ก่อนสร้างห้องออนไลน์');
  }
  const name = nameInput.value.trim();
  if (!name) return alert('กรุณาพิมพ์ชื่อผู้เล่นของคุณก่อน');

  const code = generateRoomCode();
  const initialState = {
    hostId: deviceId,
    phase: 'LOBBY',
    nightCount: 1,
    nightSteps: [],
    nightStepIndex: 0,
    phaseEndAt: null,
    protectedPlayerId: null,
    lastProtectedPlayerId: null,
    wolfTargetId: null,
    cursedTurnedWolfId: null,
    morningSummary: '',
    hadDeath: false,
    votes: {},
    messages: {},
    wolfMessages: {},
    winnerTitle: '',
    winnerSubtext: '',
    players: {
      [deviceId]: {
        id: deviceId,
        name,
        avatar: selectedAvatar,
        roleKey: null,
        alive: true,
        seenRole: false
      }
    }
  };

  await set(ref(dbInstance, 'rooms/' + code), initialState);
  subscribeRoom(code);
});

joinRoomBtn.addEventListener('click', async () => {
  ensureAudioContext();
  startBgmLoop();
  if (!dbInstance) {
    configFields.classList.remove('hidden');
    return alert('กรุณากรอกและบันทึก Firebase Config ก่อนเข้าห้อง');
  }
  const name = nameInput.value.trim();
  const code = joinCodeInput.value.trim().toUpperCase();
  if (!name) return alert('กรุณาพิมพ์ชื่อผู้เล่นของคุณก่อน');
  if (!code) return alert('กรุณากรอกรหัสห้อง');

  const snap = await get(ref(dbInstance, 'rooms/' + code));
  if (!snap.exists()) return alert('ไม่พบรหัสห้องนี้');

  await set(ref(dbInstance, `rooms/${code}/players/${deviceId}`), {
    id: deviceId,
    name,
    avatar: selectedAvatar,
    roleKey: null,
    alive: true,
    seenRole: false
  });
  subscribeRoom(code);
});

function subscribeRoom(code) {
  if (currentRoomRef) off(currentRoomRef);
  currentRoomCode = code;
  currentRoomRef = ref(dbInstance, 'rooms/' + code);
  subscribeVoiceSignals(code);

  onValue(currentRoomRef, (snapshot) => {
    if (!snapshot.exists()) return;
    roomState = snapshot.val();
    renderState();
    syncVoiceMeshPeers();
  });
}

async function pushRoomUpdate(patch) {
  if (mode === 'online' && currentRoomRef) {
    await update(currentRoomRef, patch);
  } else if (mode === 'local' && roomState) {
    roomState = { ...roomState, ...patch };
    renderState();
  }
}

function getPlayersArray() {
  if (!roomState || !roomState.players) return [];
  return Object.values(roomState.players);
}

function getMyPlayer() {
  if (!roomState || !roomState.players) return null;
  if (mode === 'online') return roomState.players[deviceId] || null;
  const list = getPlayersArray();
  return list[localRevealIndex] || list[0] || null;
}

function isHost() {
  if (!roomState) return false;
  if (mode === 'online') return roomState.hostId === deviceId;
  return true;
}

function renderChatList(targetEl, rawMessages, emptyText) {
  if (!rawMessages) {
    targetEl.innerHTML = `<li class="hint-text" style="text-align:center;">${emptyText}</li>`;
    return;
  }
  const list = Object.values(rawMessages)
    .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
    .slice(-40);
  targetEl.innerHTML = list.map(msg => `
    <li class="chat-item">
      <span class="chat-sender">${msg.sender || 'ผู้เล่น'}:</span>
      <span>${msg.text || ''}</span>
      <span class="chat-time">${msg.time || ''}</span>
    </li>
  `).join('');
  targetEl.scrollTop = targetEl.scrollHeight;
}

async function sendMessageToNode(inputEl, nodePath) {
  ensureAudioContext();
  startBgmLoop();
  const text = inputEl.value.trim();
  if (!text) return;
  const me = getMyPlayer();
  const senderName = (me && me.name) || nameInput.value.trim() || 'ผู้เล่น';
  const timeStr = new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
  const payload = { sender: senderName, text, time: timeStr, createdAt: Date.now() };

  if (mode === 'online' && currentRoomRef) {
    await push(ref(dbInstance, `rooms/${currentRoomCode}/${nodePath}`), payload);
  } else if (roomState) {
    const id = 'm_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5);
    roomState[nodePath] = { ...(roomState[nodePath] || {}), [id]: payload };
    renderChatPanels();
  }
  inputEl.value = '';
}

sendChatBtn.addEventListener('click', () => sendMessageToNode(chatInput, 'messages'));
chatInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') sendMessageToNode(chatInput, 'messages');
});

sendWolfChatBtn.addEventListener('click', () => sendMessageToNode(wolfChatInput, 'wolfMessages'));
wolfChatInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') sendMessageToNode(wolfChatInput, 'wolfMessages');
});

function renderChatPanels() {
  if (!roomState) {
    roomChatBox.classList.add('hidden');
    wolfChatBox.classList.add('hidden');
    lastMessageCount = 0;
    lastWolfMessageCount = 0;
    return;
  }

  const msgCount = roomState.messages ? Object.keys(roomState.messages).length : 0;
  if (msgCount > lastMessageCount) playSoundEffect('chat');
  lastMessageCount = msgCount;

  const wolfCount = roomState.wolfMessages ? Object.keys(roomState.wolfMessages).length : 0;
  if (wolfCount > lastWolfMessageCount) playSoundEffect('chat');
  lastWolfMessageCount = wolfCount;

  const showVillageChat = roomState.phase === 'LOBBY' || roomState.phase === 'DAY';
  roomChatBox.classList.toggle('hidden', !showVillageChat);
  if (showVillageChat) {
    renderChatList(chatMessages, roomState.messages, 'ยังไม่มีข้อความในห้องนี้');
  }

  const me = getMyPlayer();
  const isWolfPlayer = mode === 'local' || (me && me.roleKey === 'WEREWOLF' && me.alive);
  const showWolfChat = roomState.phase === 'NIGHT' && Boolean(isWolfPlayer);
  wolfChatBox.classList.toggle('hidden', !showWolfChat);
  if (showWolfChat) {
    renderChatList(wolfChatMessages, roomState.wolfMessages, 'ยังไม่มีข้อความลับในฝูงหมาป่า');
  }
}

function renderState() {
  if (!roomState) {
    roomChatBox.classList.add('hidden');
    wolfChatBox.classList.add('hidden');
    voiceControlBar.classList.add('hidden');
    lastPhasePlayed = null;
    switchScreen(screenRoom, false);
    return;
  }

  const phaseKey = `${roomState.phase}_${roomState.nightCount || 1}`;
  if (phaseKey !== lastPhasePlayed) {
    lastPhasePlayed = phaseKey;
    if (roomState.phase === 'NIGHT') playSoundEffect('night');
    else if (roomState.phase === 'DAY') playSoundEffect(roomState.hadDeath ? 'death' : 'day');
    else if (roomState.phase === 'END') playSoundEffect('end');
  }

  renderChatPanels();
  updateVoicePermissionsAndUI();

  if (roomState.phase === 'LOBBY') {
    renderLobbyScreen();
    switchScreen(screenLobby, false);
  } else if (roomState.phase === 'REVEAL') {
    renderRevealScreen();
    switchScreen(screenReveal, false);
  } else if (roomState.phase === 'NIGHT') {
    renderNightScreen();
    switchScreen(screenNight, false);
  } else if (roomState.phase === 'DAY') {
    renderDayScreen();
    switchScreen(screenDay, true);
  } else if (roomState.phase === 'END') {
    renderEndScreen();
    switchScreen(screenEnd, false);
  }
}

function renderLobbyScreen() {
  const list = getPlayersArray();
  lobbyRoomCode.textContent = mode === 'online' ? `ห้อง: ${currentRoomCode}` : 'โหมดเครื่องเดียว';
  lobbySubtitle.textContent = list.length < 4
    ? `รอผู้เล่นครบอย่างน้อย 4 คน (ตอนนี้ ${list.length}/4 คน)`
    : `มีผู้เล่นครบ ${list.length} คนแล้ว พร้อมเริ่มเกม`;

  lobbyList.innerHTML = list.map((p, idx) => `
    <li class="player-item">
      <div class="player-info">
        <div class="mini-avatar">${renderAvatar(p.avatar, p.name)}</div>
        <span>${idx + 1}. ${p.name} ${p.id === roomState.hostId ? '👑' : ''}</span>
      </div>
      <span style="font-size: 0.8rem; color: #9ca3af;">พร้อม</span>
    </li>
  `).join('');

  hostDistributeBtn.classList.toggle('hidden', !isHost());
  hostDistributeBtn.disabled = list.length < 4;
}

hostDistributeBtn.addEventListener('click', async () => {
  ensureAudioContext();
  startBgmLoop();
  const list = getPlayersArray();
  if (list.length < 4) return;
  const deck = buildDeck(list.length);
  const updatedPlayers = {};
  list.forEach((p, idx) => {
    updatedPlayers[p.id] = { ...p, roleKey: deck[idx], alive: true, seenRole: false };
  });
  await pushRoomUpdate({
    phase: 'REVEAL',
    nightCount: 1,
    votes: {},
    messages: {},
    wolfMessages: {},
    players: updatedPlayers
  });
});

leaveRoomBtn.addEventListener('click', () => {
  if (currentRoomRef) off(currentRoomRef);
  cleanupAllVoice();
  currentRoomCode = null;
  currentRoomRef = null;
  roomState = null;
  roomChatBox.classList.add('hidden');
  wolfChatBox.classList.add('hidden');
  switchScreen(screenRoom, false);
});

function renderRevealScreen() {
  const me = getMyPlayer();
  const list = getPlayersArray();
  const seenCount = list.filter(p => p.seenRole).length;

  turnLabel.textContent = mode === 'local'
    ? `คนที่ ${localRevealIndex + 1} / ${list.length} (ส่งเครื่องให้ดูบทบาทลับ)`
    : 'บทบาทลับส่วนตัวบนหน้าจอของคุณ';

  revealPlayerName.textContent = me ? `ผู้เล่น: ${me.name}` : 'ผู้เล่น';
  const role = me && me.roleKey ? ROLES[me.roleKey] : ROLES.VILLAGER;
  cardArt.textContent = role.art;
  cardFaction.textContent = role.faction;
  cardFaction.className = `faction-pill ${role.factionClass}`;
  cardRoleName.textContent = role.name;
  cardRoleDesc.textContent = role.desc;

  confirmRoleSeenBtn.disabled = Boolean(me && me.seenRole && mode === 'online');
  confirmRoleSeenBtn.textContent = (me && me.seenRole && mode === 'online')
    ? 'ยืนยันบทบาทแล้ว — รอผู้เล่นคนอื่น...'
    : 'รับทราบและเข้าสู่คืนที่ 1';

  seenProgressText.textContent = `ยืนยันดูบทบาทแล้ว ${seenCount} / ${list.length} คน`;
}

confirmRoleSeenBtn.addEventListener('click', async () => {
  ensureAudioContext();
  startBgmLoop();
  const me = getMyPlayer();
  if (!me || !roomState) return;

  if (mode === 'local') {
    roomState.players[me.id].seenRole = true;
    localRevealIndex++;
    if (localRevealIndex < getPlayersArray().length) {
      renderRevealScreen();
      return;
    }
    await startNightFromHost();
    return;
  }

  await pushRoomUpdate({ [`players/${me.id}/seenRole`]: true });
  const refreshedList = getPlayersArray().map(p => p.id === me.id ? { ...p, seenRole: true } : p);
  if (isHost() && refreshedList.every(p => p.seenRole)) {
    await startNightFromHost(refreshedList);
  }
});

async function startNightFromHost(overrideList = null) {
  const list = overrideList || getPlayersArray();
  const alive = list.filter(p => p.alive);
  const steps = [];
  if (alive.some(p => p.roleKey === 'BODYGUARD')) steps.push('BODYGUARD');
  if (alive.some(p => p.roleKey === 'WEREWOLF')) steps.push('WEREWOLF');
  if (alive.some(p => p.roleKey === 'SEER')) steps.push('SEER');

  const count = roomState.nightCount || 1;
  if (steps.length === 0) {
    await resolveNightToDay(count, null, null, null, list);
    return;
  }

  await pushRoomUpdate({
    phase: 'NIGHT',
    nightCount: count,
    nightSteps: steps,
    nightStepIndex: 0,
    phaseEndAt: Date.now() + NIGHT_DURATION_SEC * 1000,
    protectedPlayerId: null,
    wolfTargetId: null,
    cursedTurnedWolfId: null,
    wolfMessages: {},
    votes: {}
  });
}

async function advanceNightStepOrDay() {
  if (!roomState || roomState.phase !== 'NIGHT') return;
  const steps = roomState.nightSteps || [];
  const nextIndex = (roomState.nightStepIndex || 0) + 1;
  if (nextIndex >= steps.length) {
    await resolveNightToDay(
      roomState.nightCount || 1,
      roomState.protectedPlayerId || null,
      roomState.wolfTargetId || null,
      roomState.cursedTurnedWolfId || null,
      getPlayersArray()
    );
  } else {
    await pushRoomUpdate({
      nightStepIndex: nextIndex,
      phaseEndAt: Date.now() + NIGHT_DURATION_SEC * 1000
    });
  }
}

skipNightBtn.addEventListener('click', async () => {
  ensureAudioContext();
  startBgmLoop();
  await advanceNightStepOrDay();
});

function renderNightScreen() {
  const count = roomState.nightCount || 1;
  const steps = roomState.nightSteps || [];
  const stepIdx = roomState.nightStepIndex || 0;
  const step = steps[stepIdx];
  const me = getMyPlayer();

  nightBadge.textContent = `🌙 คืนที่ ${count}`;
  nightTimerText.textContent = `⏱️ ${formatSeconds(getRemainingSeconds())}`;
  seerResultBox.classList.add('hidden');
  seerResultBox.textContent = '';
  nightConfirmBtn.classList.add('hidden');

  if (!step) {
    nightStepTitle.textContent = '🌙 ยามค่ำคืนกำลังผ่านไป';
    nightStepDesc.textContent = 'กำลังเตรียมเข้าสู่ยามเช้า...';
    nightWaitingBox.classList.remove('hidden');
    nightActionBox.classList.add('hidden');
    return;
  }

  const stepMeta = {
    BODYGUARD: { title: '🗡️ บอดี้การ์ดตื่นขึ้น', desc: 'เลือกผู้เล่น 1 คนเพื่อปกป้องในคืนนี้' },
    WEREWOLF: { title: '🐺 ฝูงหมาป่าตื่นขึ้น', desc: 'เลือกเหยื่อ 1 คนเพื่อขย้ำในคืนนี้' },
    SEER: { title: '🔮 ผู้หยั่งรู้ตื่นขึ้น', desc: 'เลือกผู้เล่น 1 คนเพื่อส่องดูฝ่ายของเป้าหมาย' }
  }[step];

  nightStepTitle.textContent = stepMeta.title;
  nightStepDesc.textContent = stepMeta.desc;

  const canAct = mode === 'local' || (me && me.alive && me.roleKey === step);
  if (!canAct) {
    nightWaitingBox.classList.remove('hidden');
    nightActionBox.classList.add('hidden');
    nightWaitingText.textContent = 'กำลังรอผู้รับผิดชอบบทบาทนี้ทำหน้าที่ในความมืด...';
    return;
  }

  nightWaitingBox.classList.add('hidden');
  nightActionBox.classList.remove('hidden');
  renderNightTargets(step);
}

function renderNightTargets(step) {
  const alive = getPlayersArray().filter(p => p.alive);
  nightTargetList.innerHTML = '';

  alive.forEach(target => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'target-btn';

    let disabled = false;
    let note = '';

    if (step === 'BODYGUARD' && target.id === roomState.lastProtectedPlayerId) {
      disabled = true;
      note = ' (ห้ามซ้ำสองคืนติด)';
    }
    if (step === 'WEREWOLF' && target.roleKey === 'WEREWOLF') {
      disabled = true;
      note = ' (พวกเดียวกัน)';
    }
    if (step === 'SEER' && target.id === deviceId && mode === 'online') {
      disabled = true;
      note = ' (ตัวเอง)';
    }

    btn.disabled = disabled;
    btn.innerHTML = `
      <span class="player-info">
        <span class="mini-avatar">${renderAvatar(target.avatar, target.name)}</span>
        <span>${target.name}${note}</span>
      </span>
      <span>เลือก</span>
    `;
    btn.addEventListener('click', () => handleNightChoice(step, target));
    nightTargetList.appendChild(btn);
  });
}

async function handleNightChoice(step, target) {
  ensureAudioContext();
  startBgmLoop();
  const steps = roomState.nightSteps || [];
  const nextIndex = (roomState.nightStepIndex || 0) + 1;

  if (step === 'BODYGUARD') {
    const patch = {
      protectedPlayerId: target.id,
      lastProtectedPlayerId: target.id,
      nightStepIndex: nextIndex,
      phaseEndAt: Date.now() + NIGHT_DURATION_SEC * 1000
    };
    if (nextIndex >= steps.length) {
      await resolveNightToDay(roomState.nightCount, target.id, roomState.wolfTargetId, null, getPlayersArray());
    } else {
      await pushRoomUpdate(patch);
    }
  } else if (step === 'WEREWOLF') {
    if (nextIndex >= steps.length) {
      await resolveNightToDay(roomState.nightCount, roomState.protectedPlayerId, target.id, null, getPlayersArray());
    } else {
      await pushRoomUpdate({
        wolfTargetId: target.id,
        nightStepIndex: nextIndex,
        phaseEndAt: Date.now() + NIGHT_DURATION_SEC * 1000
      });
    }
  } else if (step === 'SEER') {
    const isWolf = target.roleKey === 'WEREWOLF';
    seerResultBox.classList.remove('hidden');
    seerResultBox.innerHTML = isWolf
      ? `🔮 ผลนิมิต: <b>${target.name}</b> อยู่ <span style="color:#fca5a5;">ฝ่ายหมาป่า</span>`
      : `🔮 ผลนิมิต: <b>${target.name}</b> อยู่ <span style="color:#7dd3fc;">ฝ่ายชาวบ้าน</span>`;
    nightTargetList.querySelectorAll('button').forEach(b => (b.disabled = true));
    nightConfirmBtn.classList.remove('hidden');
    nightConfirmBtn.onclick = async () => {
      if (nextIndex >= steps.length) {
        await resolveNightToDay(roomState.nightCount, roomState.protectedPlayerId, roomState.wolfTargetId, null, getPlayersArray());
      } else {
        await pushRoomUpdate({
          nightStepIndex: nextIndex,
          phaseEndAt: Date.now() + NIGHT_DURATION_SEC * 1000
        });
      }
    };
  }
}

async function resolveNightToDay(nightCount, protectedId, wolfTargetId, existingCursedId, sourceList) {
  const playersCopy = {};
  sourceList.forEach(p => { playersCopy[p.id] = { ...p }; });

  let summary = 'คืนอันเงียบสงบผ่านพ้นไป ไม่มีผู้ใดถูกหมาป่าทำร้ายเมื่อคืนนี้';
  let hadDeath = false;
  let cursedTurnedId = existingCursedId || null;

  if (wolfTargetId && playersCopy[wolfTargetId] && playersCopy[wolfTargetId].alive) {
    const victim = playersCopy[wolfTargetId];
    if (victim.id === protectedId) {
      summary = `เมื่อคืนหมาป่าเข้าจู่โจม <b>${victim.name}</b> แต่บอดี้การ์ดปกป้องไว้ได้ทันท่วงที! ไม่มีผู้เสียชีวิตในคืนนี้`;
    } else if (victim.roleKey === 'CURSED') {
      victim.roleKey = 'WEREWOLF';
      cursedTurnedId = victim.id;
      summary = 'คืนนี้มีเสียงโหยหวนดังก้องป่าลึก... แต่ไม่มีร่างไร้วิญญาณในหมู่บ้าน (คำสาปบางอย่างอาจถูกปลุกขึ้นแล้ว)';
    } else {
      victim.alive = false;
      hadDeath = true;
      summary = `เมื่อคืน <b>${victim.name}</b> ถูกหมาป่าขย้ำเสียชีวิตอย่างสยดสยอง!`;
    }
  }

  const win = checkWinFromMap(playersCopy);
  if (win) {
    await pushRoomUpdate({
      phase: 'END',
      phaseEndAt: null,
      players: playersCopy,
      cursedTurnedWolfId: cursedTurnedId,
      winnerTitle: win.title,
      winnerSubtext: win.subtext
    });
    return;
  }

  await pushRoomUpdate({
    phase: 'DAY',
    nightCount,
    phaseEndAt: Date.now() + DAY_DURATION_SEC * 1000,
    morningSummary: summary,
    hadDeath,
    cursedTurnedWolfId: cursedTurnedId,
    votes: {},
    players: playersCopy
  });
}

async function transitionDayToNextNight(sourceList) {
  if (!roomState) return;
  const playersCopy = {};
  sourceList.forEach(p => { playersCopy[p.id] = { ...p }; });
  const win = checkWinFromMap(playersCopy);
  if (win) {
    await pushRoomUpdate({
      phase: 'END',
      phaseEndAt: null,
      players: playersCopy,
      winnerTitle: win.title,
      winnerSubtext: win.subtext
    });
    return;
  }
  const nextNightCount = (roomState.nightCount || 1) + 1;
  roomState.nightCount = nextNightCount;
  roomState.players = playersCopy;
  await startNightFromHost(Object.values(playersCopy));
}

skipToNightBtn.addEventListener('click', async () => {
  ensureAudioContext();
  startBgmLoop();
  await transitionDayToNextNight(getPlayersArray());
});

function renderDayScreen() {
  const count = roomState.nightCount || 1;
  dayBadge.textContent = `☀️ เช้าวันที่ ${count}`;
  dayTimerText.textContent = `⏱️ ${formatSeconds(getRemainingSeconds())}`;
  morningSummaryText.innerHTML = roomState.morningSummary || 'เช้าวันใหม่มาถึงแล้ว';

  deathAnnouncementBox.classList.remove('has-death');
  if (roomState.hadDeath) {
    void deathAnnouncementBox.offsetWidth;
    deathAnnouncementBox.classList.add('has-death');
  }

  const alive = getPlayersArray().filter(p => p.alive);
  const votes = roomState.votes || {};
  const myVote = votes[deviceId] || null;
  const totalVotes = Object.keys(votes).length;

  voteTargetList.innerHTML = '';

  alive.forEach(candidate => {
    const countForCandidate = Object.values(votes).filter(v => v === candidate.id).length;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'target-btn';
    btn.disabled = Boolean(myVote && mode === 'online');
    btn.innerHTML = `
      <span class="player-info">
        <span class="mini-avatar">${renderAvatar(candidate.avatar, candidate.name)}</span>
        <span>${candidate.name}</span>
      </span>
      <span>โหวตออก (${countForCandidate})</span>
    `;
    btn.addEventListener('click', () => handleVoteSubmit(candidate.id));
    voteTargetList.appendChild(btn);
  });

  const skipBtn = document.createElement('button');
  skipBtn.type = 'button';
  skipBtn.className = 'btn-secondary';
  skipBtn.disabled = Boolean(myVote && mode === 'online');
  skipBtn.textContent = 'งดโหวตในวันนี้';
  skipBtn.addEventListener('click', () => handleVoteSubmit('SKIP'));
  voteTargetList.appendChild(skipBtn);

  voteCountText.textContent = `โหวตแล้ว ${totalVotes} / ${alive.length} คนที่ยังมีชีวิต`;
}

async function handleVoteSubmit(choiceId) {
  ensureAudioContext();
  startBgmLoop();
  playSoundEffect('chat');
  const alive = getPlayersArray().filter(p => p.alive);
  const votes = { ...(roomState.votes || {}) };

  if (mode === 'local') {
    const executed = alive.find(p => p.id === choiceId);
    const playersCopy = {};
    getPlayersArray().forEach(p => { playersCopy[p.id] = { ...p }; });
    if (executed && playersCopy[executed.id]) playersCopy[executed.id].alive = false;
    await transitionDayToNextNight(Object.values(playersCopy));
    return;
  }

  votes[deviceId] = choiceId;
  await pushRoomUpdate({ votes });

  if (isHost() && Object.keys(votes).length >= alive.length) {
    const tally = {};
    Object.values(votes).forEach(targetId => {
      if (targetId !== 'SKIP') tally[targetId] = (tally[targetId] || 0) + 1;
    });

    let topId = null;
    let topVotes = 0;
    let tie = false;
    Object.entries(tally).forEach(([id, v]) => {
      if (v > topVotes) {
        topVotes = v;
        topId = id;
        tie = false;
      } else if (v === topVotes) {
        tie = true;
      }
    });

    const playersCopy = {};
    getPlayersArray().forEach(p => { playersCopy[p.id] = { ...p }; });
    if (!tie && topId && playersCopy[topId]) playersCopy[topId].alive = false;

    await transitionDayToNextNight(Object.values(playersCopy));
  }
}

function checkWinFromMap(playersMap) {
  const alive = Object.values(playersMap).filter(p => p.alive);
  const wolvesAlive = alive.filter(p => p.roleKey === 'WEREWOLF').length;
  const villagersAlive = alive.length - wolvesAlive;

  if (wolvesAlive === 0) {
    return { title: '🎉 ฝ่ายชาวบ้านชนะ!', subtext: 'หมาป่าทั้งหมดถูกกำจัดออกจากหมู่บ้านเรียบร้อยแล้ว' };
  }
  if (wolvesAlive >= villagersAlive) {
    return { title: '🐺 ฝ่ายหมาป่าชนะ!', subtext: 'ฝูงหมาป่าครองความมืดเหนือหมู่บ้านได้สำเร็จ' };
  }
  return null;
}

function renderEndScreen() {
  document.getElementById('winnerHeading').textContent = roomState.winnerTitle || 'จบเกม';
  document.getElementById('winnerSubtext').textContent = roomState.winnerSubtext || '';

  const list = getPlayersArray();
  document.getElementById('finalRevealList').innerHTML = list.map((p, i) => {
    const role = ROLES[p.roleKey] || ROLES.VILLAGER;
    const statusText = p.alive ? 'ยังมีชีวิต' : 'เสียชีวิต';
    const cursedNote = p.id === roomState.cursedTurnedWolfId ? ' • เคยเป็นผู้ถูกสาป' : '';
    return `
      <li class="player-item ${p.alive ? '' : 'dead'}">
        <div class="player-info">
          <div class="mini-avatar">${renderAvatar(p.avatar, p.name)}</div>
          <div>
            <div>${i + 1}. ${p.name}</div>
            <div style="font-size: 0.8rem; color: #9ca3af;">${role.art} ${role.name} (${role.faction}) • ${statusText}${cursedNote}</div>
          </div>
        </div>
      </li>
    `;
  }).join('');
}

document.getElementById('restartGameBtn').addEventListener('click', async () => {
  ensureAudioContext();
  startBgmLoop();
  if (!isHost()) return alert('เฉพาะผู้สร้างห้องเท่านั้นที่เริ่มรอบใหม่ได้');
  const playersCopy = {};
  getPlayersArray().forEach(p => {
    playersCopy[p.id] = { ...p, roleKey: null, alive: true, seenRole: false };
  });
  await pushRoomUpdate({
    phase: 'LOBBY',
    nightCount: 1,
    nightSteps: [],
    nightStepIndex: 0,
    phaseEndAt: null,
    protectedPlayerId: null,
    lastProtectedPlayerId: null,
    wolfTargetId: null,
    cursedTurnedWolfId: null,
    morningSummary: '',
    hadDeath: false,
    votes: {},
    messages: {},
    wolfMessages: {},
    winnerTitle: '',
    winnerSubtext: '',
    players: playersCopy
  });
});
