import { initializeApp, getApps, deleteApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getDatabase,
  ref,
  set,
  get,
  update,
  onValue,
  off
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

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
