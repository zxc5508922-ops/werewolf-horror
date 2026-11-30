const ROLES = {
  WEREWOLF: {
    name: 'หมาป่า',
    faction: 'ฝ่ายหมาป่า',
    factionClass: 'faction-wolf',
    art: '🐺',
    desc: 'ตื่นในเวลากลางคืนเพื่อเลือกขย้ำเหยื่อ 1 คน เป้าหมายคือทำให้ฝ่ายหมาป่ามีจำนวนไม่น้อยกว่าชาวบ้าน'
  },
  SEER: {
    name: 'ผู้หยั่งรู้',
    faction: 'ฝ่ายชาวบ้าน',
    factionClass: 'faction-village',
    art: '🔮',
    desc: 'ตื่นในเวลากลางคืนเพื่อส่องดูผู้เล่น 1 คนว่าอยู่ฝ่ายหมาป่าหรือฝ่ายชาวบ้าน'
  },
  BODYGUARD: {
    name: 'บอดี้การ์ด',
    faction: 'ฝ่ายชาวบ้าน',
    factionClass: 'faction-village',
    art: '🗡️',
    desc: 'เลือกปกป้องผู้เล่น 1 คนในตอนกลางคืนให้รอดจากการถูกหมาป่าโจมตี'
  },
  CURSED: {
    name: 'ผู้ถูกสาป',
    faction: 'ฝ่ายชาวบ้าน (เปลี่ยนฝ่ายได้)',
    factionClass: 'faction-village',
    art: '🩸',
    desc: 'เริ่มต้นอยู่ฝ่ายชาวบ้าน แต่หากถูกหมาป่ากัดในเวลากลางคืนจะแปรสภาพเป็นหมาป่าแทน'
  },
  VILLAGER: {
    name: 'ชาวบ้าน',
    faction: 'ฝ่ายชาวบ้าน',
    factionClass: 'faction-village',
    art: '🕯️',
    desc: 'ใช้การวิเคราะห์และโหวตในตอนกลางวันเพื่อกำจัดหมาป่าทั้งหมด'
  }
};

const randomNames = ['ผู้เฝ้าสุสาน', 'คนตัดไม้', 'แม่มดป่าลึก', 'นายพราน', 'ผู้พเนจร', 'นักบวชเร้นกาย', 'ช่างตีเหล็ก', 'เด็กเลี้ยงแกะ'];

let selectedAvatar = '🕯️';
let players = [];
let revealIndex = 0;

const screenSetup = document.getElementById('screenSetup');
const screenReveal = document.getElementById('screenReveal');
const screenLobby = document.getElementById('screenLobby');

const avatarPicker = document.getElementById('avatarPicker');
const uploadAvatar = document.getElementById('uploadAvatar');
const nameInput = document.getElementById('nameInput');
const randomBtn = document.getElementById('randomBtn');
const addBtn = document.getElementById('addBtn');
const playerList = document.getElementById('playerList');
const startBtn = document.getElementById('startBtn');

const turnLabel = document.getElementById('turnLabel');
const revealPlayerName = document.getElementById('revealPlayerName');
const cardStage = document.getElementById('cardStage');
const cardArt = document.getElementById('cardArt');
const cardFaction = document.getElementById('cardFaction');
const cardRoleName = document.getElementById('cardRoleName');
const cardRoleDesc = document.getElementById('cardRoleDesc');
const openCardBtn = document.getElementById('openCardBtn');
const closeAndNextBtn = document.getElementById('closeAndNextBtn');

function clearSelectedAvatars() {
  const opts = document.querySelectorAll('.avatar-opt');
  opts.forEach(el => el.classList.remove('selected'));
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
  const used = new Set(players.map(p => p.name));
  const candidates = randomNames.filter(n => !used.has(n));
  const pool = candidates.length > 0 ? candidates : randomNames;
  nameInput.value = pool[Math.floor(Math.random() * pool.length)];
});

function addPlayer() {
  const name = nameInput.value.trim();
  if (!name) return;
  players.push({
    id: String(Date.now()) + '_' + Math.random().toString(36).slice(2, 7),
    name,
    avatar: selectedAvatar,
    role: null,
    alive: true
  });
  nameInput.value = '';
  renderSetupList();
}

addBtn.addEventListener('click', addPlayer);
nameInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') addPlayer();
});

window.removePlayer = function removePlayer(id) {
  players = players.filter(p => p.id !== id);
  renderSetupList();
};

function renderAvatar(avatar, alt) {
  if (typeof avatar === 'string' && avatar.startsWith('data:image')) {
    return `<img src="${avatar}" alt="${alt}" />`;
  }
  return avatar;
}

function renderSetupList() {
  playerList.innerHTML = players.map((p, i) => `
    <li class="player-item">
      <div class="player-info">
        <div class="mini-avatar">${renderAvatar(p.avatar, p.name)}</div>
        <span>${i + 1}. ${p.name}</span>
      </div>
      <button type="button" class="btn-remove" onclick="removePlayer('${p.id}')">ลบ</button>
    </li>
  `).join('');

  startBtn.disabled = players.length < 4;
  startBtn.textContent = players.length < 4
    ? `สุ่มแจกบทบาท (${players.length}/4 คนขั้นต่ำ)`
    : `สุ่มแจก 5 บทบาท (${players.length} คน)`;
}

function buildDeck(count) {
  const wolves = count >= 7 ? 2 : 1;
  const deck = [];
  for (let i = 0; i < wolves; i++) deck.push(ROLES.WEREWOLF);
  deck.push(ROLES.SEER);
  if (count >= 5) deck.push(ROLES.BODYGUARD);
  if (count >= 6) deck.push(ROLES.CURSED);
  while (deck.length < count) deck.push(ROLES.VILLAGER);

  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const temp = deck[i];
    deck[i] = deck[j];
    deck[j] = temp;
  }
  return deck;
}

function switchScreen(target) {
  [screenSetup, screenReveal, screenLobby].forEach(el => el.classList.add('hidden'));
  target.classList.remove('hidden');
}

startBtn.addEventListener('click', () => {
  const deck = buildDeck(players.length);
  players = players.map((p, idx) => ({
    ...p,
    role: deck[idx],
    alive: true
  }));
  revealIndex = 0;
  switchScreen(screenReveal);
  setupRevealTurn();
});

function setupRevealTurn() {
  const p = players[revealIndex];
  turnLabel.textContent = `คนที่ ${revealIndex + 1} / ${players.length}`;
  revealPlayerName.textContent = `ส่งเครื่องให้: ${p.name}`;

  cardStage.classList.remove('is-revealed');
  openCardBtn.classList.remove('hidden');
  closeAndNextBtn.classList.add('hidden');

  cardArt.textContent = p.role.art;
  cardFaction.textContent = p.role.faction;
  cardFaction.className = `faction-pill ${p.role.factionClass}`;
  cardRoleName.textContent = p.role.name;
  cardRoleDesc.textContent = p.role.desc;
}

openCardBtn.addEventListener('click', () => {
  cardStage.classList.add('is-revealed');
  openCardBtn.classList.add('hidden');
  closeAndNextBtn.classList.remove('hidden');
});

closeAndNextBtn.addEventListener('click', () => {
  cardStage.classList.remove('is-revealed');
  closeAndNextBtn.classList.add('hidden');

  setTimeout(() => {
    revealIndex++;
    if (revealIndex < players.length) {
      setupRevealTurn();
    } else {
      renderLobby();
      switchScreen(screenLobby);
    }
  }, 400);
});

function renderLobby() {
  const lobbyList = document.getElementById('lobbyList');
  lobbyList.innerHTML = players.map((p, i) => `
    <li class="player-item">
      <div class="player-info">
        <div class="mini-avatar">${renderAvatar(p.avatar, p.name)}</div>
        <span>${i + 1}. ${p.name}</span>
      </div>
      <span style="font-size: 0.8rem; color: #9ca3af;">🔒 ปิดผนึกบทบาท</span>
    </li>
  `).join('');
}

document.getElementById('nextPhaseBtn').addEventListener('click', () => {
  alert('เรียบร้อย! พร้อมต่อระบบกลางคืนและกลางวันในขั้นถัดไป');
});
