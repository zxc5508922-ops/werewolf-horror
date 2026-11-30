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

let selectedAvatar = '🕯️';
let players = [];
let revealIndex = 0;

let nightCount = 1;
let nightSteps = [];
let nightStepIndex = 0;
let protectedPlayerId = null;
let lastProtectedPlayerId = null;
let wolfTargetId = null;
let cursedTurnedWolfId = null;

const screenSetup = document.getElementById('screenSetup');
const screenReveal = document.getElementById('screenReveal');
const screenLobby = document.getElementById('screenLobby');
const screenNight = document.getElementById('screenNight');
const screenDay = document.getElementById('screenDay');
const screenEnd = document.getElementById('screenEnd');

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

const nightBadge = document.getElementById('nightBadge');
const nightStepTitle = document.getElementById('nightStepTitle');
const nightStepDesc = document.getElementById('nightStepDesc');
const nightHandoffBox = document.getElementById('nightHandoffBox');
const nightHandoffText = document.getElementById('nightHandoffText');
const nightReadyBtn = document.getElementById('nightReadyBtn');
const nightActionBox = document.getElementById('nightActionBox');
const nightTargetList = document.getElementById('nightTargetList');
const seerResultBox = document.getElementById('seerResultBox');
const nightConfirmBtn = document.getElementById('nightConfirmBtn');

const dayBadge = document.getElementById('dayBadge');
const deathAnnouncementBox = document.getElementById('deathAnnouncementBox');
const morningSummaryText = document.getElementById('morningSummaryText');
const voteTargetList = document.getElementById('voteTargetList');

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

function switchScreen(target, isDay = false) {
  [screenSetup, screenReveal, screenLobby, screenNight, screenDay, screenEnd]
    .forEach(el => el.classList.add('hidden'));
  target.classList.remove('hidden');
  document.body.classList.toggle('daytime', isDay);
}

startBtn.addEventListener('click', () => {
  const deck = buildDeck(players.length);
  players = players.map((p, idx) => ({
    ...p,
    role: { ...deck[idx] },
    alive: true
  }));
  revealIndex = 0;
  switchScreen(screenReveal, false);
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
      switchScreen(screenLobby, false);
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

document.getElementById('beginNightBtn').addEventListener('click', () => {
  nightCount = 1;
  startNightPhase();
});

function startNightPhase() {
  protectedPlayerId = null;
  wolfTargetId = null;
  cursedTurnedWolfId = null;
  nightStepIndex = 0;
  nightSteps = [];

  const alive = players.filter(p => p.alive);
  const hasBodyguard = alive.some(p => p.role.key === 'BODYGUARD');
  const hasWolf = alive.some(p => p.role.key === 'WEREWOLF');
  const hasSeer = alive.some(p => p.role.key === 'SEER');

  if (hasBodyguard) nightSteps.push('BODYGUARD');
  if (hasWolf) nightSteps.push('WEREWOLF');
  if (hasSeer) nightSteps.push('SEER');

  switchScreen(screenNight, false);
  nightBadge.textContent = `🌙 คืนที่ ${nightCount}`;

  if (nightSteps.length === 0) {
    resolveNightToDay();
    return;
  }
  prepareNightStep();
}

function prepareNightStep() {
  const step = nightSteps[nightStepIndex];
  seerResultBox.classList.add('hidden');
  seerResultBox.textContent = '';
  nightConfirmBtn.classList.add('hidden');
  nightActionBox.classList.add('hidden');
  nightHandoffBox.classList.remove('hidden');

  if (step === 'BODYGUARD') {
    const bgPlayers = players.filter(p => p.alive && p.role.key === 'BODYGUARD');
    nightStepTitle.textContent = '🗡️ บอดี้การ์ดตื่นขึ้น';
    nightStepDesc.textContent = 'เลือกผู้เล่นที่ยังมีชีวิต 1 คนเพื่อปกป้องในคืนนี้';
    nightHandoffText.textContent = `ส่งเครื่องให้บอดี้การ์ด (${bgPlayers.map(p => p.name).join(', ')})`;
  } else if (step === 'WEREWOLF') {
    const wolves = players.filter(p => p.alive && p.role.key === 'WEREWOLF');
    nightStepTitle.textContent = '🐺 ฝูงหมาป่าตื่นขึ้น';
    nightStepDesc.textContent = 'เลือกเหยื่อ 1 คนเพื่อขย้ำในคืนนี้';
    nightHandoffText.textContent = `ส่งเครื่องให้หมาป่า (${wolves.map(p => p.name).join(', ')})`;
  } else if (step === 'SEER') {
    const seers = players.filter(p => p.alive && p.role.key === 'SEER');
    nightStepTitle.textContent = '🔮 ผู้หยั่งรู้ตื่นขึ้น';
    nightStepDesc.textContent = 'เลือกผู้เล่น 1 คนเพื่อส่องดูฝ่ายของเป้าหมาย';
    nightHandoffText.textContent = `ส่งเครื่องให้ผู้หยั่งรู้ (${seers.map(p => p.name).join(', ')})`;
  }
}

nightReadyBtn.addEventListener('click', () => {
  nightHandoffBox.classList.add('hidden');
  nightActionBox.classList.remove('hidden');
  renderNightTargets(nightSteps[nightStepIndex]);
});

function renderNightTargets(step) {
  const alive = players.filter(p => p.alive);
  nightTargetList.innerHTML = '';

  alive.forEach(target => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'target-btn';

    let disabled = false;
    let note = '';

    if (step === 'BODYGUARD' && target.id === lastProtectedPlayerId) {
      disabled = true;
      note = ' (ห้ามปกป้องซ้ำสองคืนติด)';
    }
    if (step === 'WEREWOLF' && target.role.key === 'WEREWOLF') {
      disabled = true;
      note = ' (พวกเดียวกัน)';
    }
    if (step === 'SEER' && target.role.key === 'SEER') {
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

function handleNightChoice(step, target) {
  if (step === 'BODYGUARD') {
    protectedPlayerId = target.id;
    lastProtectedPlayerId = target.id;
    advanceNightStep();
  } else if (step === 'WEREWOLF') {
    wolfTargetId = target.id;
    advanceNightStep();
  } else if (step === 'SEER') {
    const isWolf = target.role.key === 'WEREWOLF';
    seerResultBox.classList.remove('hidden');
    seerResultBox.innerHTML = isWolf
      ? `🔮 ผลนิมิต: <b>${target.name}</b> อยู่ <span style="color:#fca5a5;">ฝ่ายหมาป่า</span>`
      : `🔮 ผลนิมิต: <b>${target.name}</b> อยู่ <span style="color:#7dd3fc;">ฝ่ายชาวบ้าน</span>`;
    nightTargetList.querySelectorAll('button').forEach(b => (b.disabled = true));
    nightConfirmBtn.classList.remove('hidden');
  }
}

nightConfirmBtn.addEventListener('click', () => {
  advanceNightStep();
});

function advanceNightStep() {
  nightStepIndex++;
  if (nightStepIndex < nightSteps.length) {
    prepareNightStep();
  } else {
    resolveNightToDay();
  }
}

function resolveNightToDay() {
  let summary = '';
  let hadDeath = false;

  if (wolfTargetId) {
    const victim = players.find(p => p.id === wolfTargetId);
    if (victim && victim.alive) {
      if (victim.id === protectedPlayerId) {
        summary = `เมื่อคืนหมาป่าเข้าจู่โจม <b>${victim.name}</b> แต่บอดี้การ์ดปกป้องไว้ได้ทันท่วงที! ไม่มีผู้เสียชีวิตในคืนนี้`;
      } else if (victim.role.key === 'CURSED') {
        victim.role = { ...ROLES.WEREWOLF };
        cursedTurnedWolfId = victim.id;
        summary = `คืนนี้มีเสียงโหยหวนดังก้องป่าลึก... แต่ไม่มีร่างไร้วิญญาณในหมู่บ้าน (คำสาปบางอย่างอาจถูกปลุกขึ้นแล้ว)`;
      } else {
        victim.alive = false;
        hadDeath = true;
        summary = `เมื่อคืน <b>${victim.name}</b> ถูกหมาป่าขย้ำเสียชีวิตอย่างสยดสยอง!`;
      }
    }
  } else {
    summary = 'คืนอันเงียบสงบผ่านพ้นไป ไม่มีผู้ใดถูกหมาป่าทำร้ายเมื่อคืนนี้';
  }

  if (checkWinCondition()) return;
  openDayPhase(summary, hadDeath);
}

function openDayPhase(summary, hadDeath) {
  switchScreen(screenDay, true);
  dayBadge.textContent = `☀️ เช้าวันที่ ${nightCount}`;
  morningSummaryText.innerHTML = summary;

  deathAnnouncementBox.classList.remove('has-death');
  if (hadDeath) {
    void deathAnnouncementBox.offsetWidth;
    deathAnnouncementBox.classList.add('has-death');
  }

  renderVoteTargets();
}

function renderVoteTargets() {
  const alive = players.filter(p => p.alive);
  voteTargetList.innerHTML = '';

  alive.forEach(candidate => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'target-btn';
    btn.innerHTML = `
      <span class="player-info">
        <span class="mini-avatar">${renderAvatar(candidate.avatar, candidate.name)}</span>
        <span>${candidate.name}</span>
      </span>
      <span>โหวตออก</span>
    `;
    btn.addEventListener('click', () => handleDayVote(candidate));
    voteTargetList.appendChild(btn);
  });

  const skipBtn = document.createElement('button');
  skipBtn.type = 'button';
  skipBtn.className = 'btn-secondary';
  skipBtn.textContent = 'งดโหวตในวันนี้ (เข้าสู่คืนถัดไป)';
  skipBtn.addEventListener('click', () => {
    if (checkWinCondition()) return;
    nightCount++;
    startNightPhase();
  });
  voteTargetList.appendChild(skipBtn);
}

function handleDayVote(candidate) {
  candidate.alive = false;
  if (checkWinCondition()) return;
  nightCount++;
  startNightPhase();
}

function checkWinCondition() {
  const alive = players.filter(p => p.alive);
  const wolvesAlive = alive.filter(p => p.role.key === 'WEREWOLF').length;
  const villagersAlive = alive.length - wolvesAlive;

  if (wolvesAlive === 0) {
    showEndScreen('🎉 ฝ่ายชาวบ้านชนะ!', 'หมาป่าทั้งหมดถูกกำจัดออกจากหมู่บ้านเรียบร้อยแล้ว');
    return true;
  }
  if (wolvesAlive >= villagersAlive) {
    showEndScreen('🐺 ฝ่ายหมาป่าชนะ!', 'ฝูงหมาป่าครองความมืดเหนือหมู่บ้านได้สำเร็จ');
    return true;
  }
  return false;
}

function showEndScreen(title, subtext) {
  switchScreen(screenEnd, false);
  document.getElementById('winnerHeading').textContent = title;
  document.getElementById('winnerSubtext').textContent = subtext;

  const finalList = document.getElementById('finalRevealList');
  finalList.innerHTML = players.map((p, i) => {
    const statusText = p.alive ? 'ยังมีชีวิต' : 'เสียชีวิต';
    const extraTag = p.id === cursedTurnedWolfId ? ' • เคยเป็นผู้ถูกสาป' : '';
    return `
      <li class="player-item ${p.alive ? '' : 'dead'}">
        <div class="player-info">
          <div class="mini-avatar">${renderAvatar(p.avatar, p.name)}</div>
          <div>
            <div>${i + 1}. ${p.name}</div>
            <div style="font-size: 0.8rem; color: #9ca3af;">${p.role.art} ${p.role.name} (${p.role.faction}) • ${statusText}${extraTag}</div>
          </div>
        </div>
      </li>
    `;
  }).join('');
}

document.getElementById('restartGameBtn').addEventListener('click', () => {
  players = [];
  revealIndex = 0;
  nightCount = 1;
  lastProtectedPlayerId = null;
  renderSetupList();
  switchScreen(screenSetup, false);
});
