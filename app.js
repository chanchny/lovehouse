// 데이터는 Firebase로 세 명이 공유(cloud.js). 푸시 알림은 없음.
const ROLES = ["배솔찬", "배솔메", "정재원"];
const PCOLOR = { 배솔찬: "#6A2BD9", 배솔메: "#FF5C8A", 정재원: "#1FB98F" };
const RCOLORS = ["#6A2BD9", "#FF5C8A", "#FF8A3D", "#FFC93C", "#1FB98F", "#3D9BF0"];
const WD = ["일", "월", "화", "수", "목", "금", "토"];
const MACHINES = [["세탁기", "washer"], ["건조기", "dryer"]];

/* ---------- 할 일 프리셋 ---------- */
const PRESETS = {
  "광박·솔": [["eye","광박 눈곱·양치"],["eye","솔 눈곱·양치"],["litter","광박 화장실"],["litter","솔 화장실"],["bowl","애기들 밥"],["water","애기들 물"],["ball","놀아주기"],["comb","빗질"],["paw","애기들 챙기기"],["med","병원·약"]],
  "청소": [["bath","화장실 청소"],["vacuum","거실 청소기"],["broom","바닥 닦기"],["wipe","윗면 닦기"],["window","창틀 닦기"],["drain","배수구 청소"],["recycle","분리수거"],["trash","쓰레기 버리기"],["food","음식물 버리기"],["wind","환기하기"],["shoe","현관 정리"],["box","복도 창고 정리"],["star","대청소"]],
  "주방": [["dish","설거지"],["rice","밥 하기"],["fridge","냉장고 정리"],["stove","가스레인지 닦기"],["cart","장보기"]],
  "빨래": [["towel","수건 빨래"],["shirt","빨래 개기"],["bed","이불 빨래"],["dryer","건조기 필터"],["washer","세탁조 청소"]],
  "생활": [["water","정수기 물관리"],["snack","간식 사두기"],["bill","공과금 내기"],["money","공용통장 입금"],["roll","휴지·세제 채우기"],["box","택배 정리"],["plant","화분 물주기"]]
};
const BASE = Object.entries(PRESETS).flatMap(([cat, list]) => list.map(([ic, name]) => ({ id: "p:" + name, ic, name, cat })));

/* ---------- 상태 ---------- */
const pad = n => String(n).padStart(2, "0");
const ymd = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const hm = () => { const t = new Date(); return `${pad(t.getHours())}:${pad(t.getMinutes())}`; };
const ALL = [0, 1, 2, 3, 4, 5, 6];

// 처음 들어 있는 루틴 (요일은 임시값, 앱에서 지우고 다시 만들 수 있음)
const seed = () => [
  ["광박 눈곱·양치","배솔찬",ALL,0],["광박 화장실","배솔찬",ALL,0],["솔 눈곱·양치","배솔메",ALL,1],["솔 화장실","배솔메",ALL,1],
  ["애기들 챙기기","정재원",ALL,4],["정수기 물관리","정재원",[1],5],
  ["화장실 청소","rotate",[0],2],["거실 청소기","rotate",ALL,2],["윗면 닦기","rotate",[6],2],["수건 빨래","rotate",[3],3]
].map(([name, who, days, c], n) => ({ id: "r" + n, task: "p:" + name, who, days, color: RCOLORS[c], start: ymd(), offset: n % 3 }));

["lovehouse", "lovehouse2", "lovehouse3", "lovehouse4"].forEach(k => localStorage.removeItem(k));   // 시험하던 데이터 비우기
const LISTS = ["custom", "once", "routines", "log", "nudges", "chat"], MAPS = ["profiles", "done", "laundry"];
const blank = () => ({ custom: [], once: [], routines: [], log: [], nudges: [], chat: [], profiles: {}, done: {}, laundry: {} });
function load() {
  return JSON.parse(localStorage.getItem("lovehouse5") || "null") || { joined: false, me: null, read: {}, ...blank() };
}
let S = load();

/* 항목 하나 = 문서 하나. 바뀐 것만 올리고, 남이 바꾼 것만 받는다 */
let ready = false, synced = {}, composing = false, pendingRender = false;
const stable = v => JSON.stringify(v, (k, x) => x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(n => [n, x[n]])) : x);
function flat() {
  const out = {};
  LISTS.forEach(k => S[k].forEach(v => out[`${k}:${v.id}`] = { k, id: v.id, v }));
  MAPS.forEach(k => Object.entries(S[k]).forEach(([id, v]) => out[`${k}:${id}`] = { k, id, v }));
  return out;
}
function writeFailed(docId) {
  toast(docId.startsWith("laundry:") ? "다른 사람이 먼저 예약했어요." : "저장하지 못했어요. 인터넷을 확인해 주세요.");
}
function push() {
  if (!ready) return;
  const now = flat();
  for (const [docId, d] of Object.entries(now)) {
    const str = stable(d.v);
    if (synced[docId] === str) continue;
    synced[docId] = str;
    Cloud.set(docId, { k: d.k, id: d.id, v: JSON.parse(str) }).catch(() => writeFailed(docId));
  }
  for (const docId of Object.keys(synced)) if (!now[docId]) { delete synced[docId]; Cloud.del(docId).catch(() => writeFailed(docId)); }
}
function save() {
  try { localStorage.setItem("lovehouse5", JSON.stringify(S)); } catch { toast("저장 공간이 부족해요."); }
  push();
}
function apply(changes) {
  if (!ready) { Object.assign(S, blank()); synced = {}; }   // 첫 수신: 서버 내용이 기준
  for (const { type, id: docId, data } of changes) {
    const { k, id, v } = data;
    if (LISTS.includes(k)) { const i = S[k].findIndex(x => x.id === id); if (i >= 0) S[k].splice(i, 1); if (type !== "removed") S[k].push(v); }
    else if (MAPS.includes(k)) { if (type === "removed") delete S[k][id]; else S[k][id] = v; }
    if (type === "removed") delete synced[docId]; else synced[docId] = stable(v);
  }
  const newest = (a, b) => b.ts - a.ts, byId = (a, b) => a.id < b.id ? -1 : 1;
  S.log.sort(newest); S.nudges.sort(newest); S.chat.sort((a, b) => a.ts - b.ts);
  S.routines.sort(byId); S.once.sort(byId); S.custom.sort(byId);
}
function refresh() {
  // 한글 입력, 끌기, 닉네임·이름 입력 중에는 미룸
  if (composing || drag?.ghost || ["nick", "cname"].includes(document.activeElement?.id)) { pendingRender = true; return; }
  pendingRender = false; render();
}
document.addEventListener("compositionstart", () => composing = true);
document.addEventListener("compositionend", () => { composing = false; if (pendingRender) setTimeout(refresh); });
document.addEventListener("focusout", () => { if (pendingRender) setTimeout(refresh, 300); });

/* ---------- 방 만들기 / 들어가기 ---------- */
let gate = "connecting", busy = false, creating = false;
async function hashPass(text) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(text), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode("lovehouse-97711"), iterations: 150000 }, key, 256);
  return [...new Uint8Array(bits)].map(b => b.toString(16).padStart(2, "0")).join("");
}
function attach() {
  gate = "loading"; render();
  Cloud.listen(changes => {
    const first = !ready;
    apply(changes);
    ready = true;
    if (first) {
      if (creating) { S.routines = seed(); creating = false; }
      const old = d => { const x = new Date(); x.setDate(x.getDate() - d); return ymd(x); };
      for (const k of ["done", "laundry"]) Object.keys(S[k]).forEach(n => { if (n.slice(0, 10) < old(60)) delete S[k][n]; });
      S.nudges = S.nudges.filter(n => n.date >= old(30));
    }
    save(); refresh();
  }, err => {
    console.error(err);
    ready = false;
    if (err.code === "permission-denied") { S.joined = false; gate = "join"; error = "다시 비밀번호를 입력해 주세요."; save(); }
    else gate = "error";
    render();
  });
}
window.startApp = async () => {
  try {
    await Cloud.signIn();
    if (S.joined) { attach(); return; }
    gate = await Cloud.roomExists() ? "join" : "create";
  } catch (e) { console.error(e); gate = "error"; }
  render();
};
async function enter(isNew) {
  if (busy) return;
  const pass = document.getElementById("pass").value, again = document.getElementById("pass2")?.value;
  if (isNew && pass.length < 8) { error = "비밀번호는 8자 이상으로 정해주세요."; return render(); }
  if (isNew && pass !== again) { error = "두 비밀번호가 달라요."; return render(); }
  if (!pass) { error = "비밀번호를 입력해 주세요."; return render(); }
  busy = true; error = ""; document.querySelector(".cta").textContent = "확인하는 중…";
  try {
    const key = await hashPass(pass);
    if (isNew) { await Cloud.createRoom(key); creating = true; } else await Cloud.joinRoom(key);
    S.joined = true; save(); attach();
  } catch (e) {
    console.error(e);
    if (isNew) { try { if (await Cloud.roomExists()) gate = "join"; } catch {} error = gate === "join" ? "이미 방이 있어요. 비밀번호로 들어와 주세요." : "방을 만들지 못했어요. 인터넷과 설정을 확인해 주세요."; }
    else error = e.code === "permission-denied" ? "비밀번호가 맞지 않아요." : "연결하지 못했어요. 인터넷을 확인해 주세요.";
    render();
  }
  busy = false;
}

let tab = "home", room = null, sel = ymd(), lday = ymd(), machine = 0, dur = 2, dawn = false;
let chatDraft = "", editing = false;
let sheet = null, error = "", draft = { role: null, photo: "", nick: "" }, just = null, lastView = "", lastSheet = "", toastTimer;

const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const tasks = () => BASE.concat(S.custom);
const task = id => tasks().find(t => t.id === id) || { id, ic: "star", name: "할 일" };
const nick = r => esc(S.profiles[r]?.nick || r.slice(-2));
const photo = (r, src) => { const u = src ?? S.profiles[r]?.photo; return u ? `<img class="photo" src="${esc(u)}" alt="">` : `<div class="photo" style="--c:${PCOLOR[r] || "#D9D6E6"}">${r ? r.slice(-2) : "＋"}</div>`; };

/* 2027년 2월은 2인, 그 외에는 3인이 돌아가며 */
const members = date => date.startsWith("2027-02") ? ROLES.slice(0, 2) : ROLES;
const weekNo = date => Math.floor((Math.round(parse(date) / 864e5) + 3) / 7);
/* 루틴: 반복(요일/매달), 돌아가는 순서, 끝낸 날짜, 하루 빼기 */
const periodNo = (date, monthly) => monthly ? parse(date).getFullYear() * 12 + parse(date).getMonth() : weekNo(date);
function rotated(r, date) {
  const base = r.order || ROLES;
  let m = base.filter(x => members(date).includes(x)); if (!m.length) m = base;
  const anchor = r.order ? r.anchor : -(r.offset || 0);
  return m[(((periodNo(date, !!r.mday) - anchor) % m.length) + m.length) % m.length];
}
const lastDay = date => new Date(parse(date).getFullYear(), parse(date).getMonth() + 1, 0).getDate();
const matches = (r, date) => r.mday ? parse(date).getDate() === Math.min(r.mday, lastDay(date)) : r.days.includes(parse(date).getDay());
const active = (r, date) => !!S.done[`${date}|${r.id}`] || (date >= r.start && (!r.end || date <= r.end) && matches(r, date) && !r.skip?.includes(date));
const yesterday = () => { const d = new Date(); d.setDate(d.getDate() - 1); return ymd(d); };
const endRoutine = r => { r.end = yesterday(); };   // 지난 기록은 남기고 오늘부터 중단
const liveTasks = () => tasks().filter(t => !t.deleted);
const nickRaw = r => S.profiles[r]?.nick || r.slice(-2);
const repeatText = r => r.mday ? `매달 ${r.mday}일` : r.days.length === 7 ? "매일" : "매주 " + r.days.map(d => WD[d]).join("·");

function itemsFor(who, date) {
  const routine = S.routines.filter(r => active(r, date) && (r.who === "rotate" ? rotated(r, date) : r.who) === who)
    .map(r => ({ id: r.id, task: r.task, routine: r }));
  const once = S.once.filter(o => o.who === who && o.date === date);
  return routine.concat(once).map(x => ({ ...x, ...task(x.task), id: x.id, taskId: x.task, done: S.done[`${date}|${x.id}`] }));
}
function routineRows(list) {
  return list.length ? list.map(x => { const t = task(x.task);
    const who = x.who === "rotate" ? (x.order || ROLES).map(nick).join(" → ") : nick(x.who);
    return `<div class="row"><div class="mini" style="background:${tone(t.ic)}">${icon(t.ic)}</div><div class="t">${esc(t.name)}<small><span class="dot" style="--rc:${x.color}"></span>${repeatText(x)} · ${who}</small></div><button class="pill" data-a="editroutine" data-id="${x.id}">수정</button><button class="pill gray" data-a="delroutine" data-id="${x.id}">삭제</button></div>`; }).join("") : '<p class="empty">루틴을 만들면 그날 자동으로 떠요</p>';
}
/* 앞으로 4번의 담당자 미리보기 */
function preview(s) {
  const monthly = s.mode === "month", r = { order: s.order, anchor: periodNo(ymd(), monthly), mday: monthly ? s.mday : null };
  return [0, 1, 2, 3].map(k => {
    const d = new Date(); let label;
    if (monthly) { d.setDate(1); d.setMonth(d.getMonth() + k); label = `${d.getMonth() + 1}월`; }
    else { d.setDate(d.getDate() - (d.getDay() + 6) % 7 + 7 * k); const e = new Date(d); e.setDate(d.getDate() + 6);
      label = `${d.getMonth() + 1}/${d.getDate()}~${e.getMonth() + 1}/${e.getDate()}`; }
    const w = rotated(r, ymd(d));
    return `<div class="turn" style="--c:${PCOLOR[w]}"><small>${label}</small><b>${nick(w)}</b></div>`;
  }).join("");
}

const progress = (who, date) => { const l = itemsFor(who, date); return { n: l.filter(x => x.done).length, all: l.length }; };
const ring = (r, date) => { const p = progress(r, date); return `<div class="ring" style="--c:${PCOLOR[r]};--deg:${p.all ? p.n / p.all * 360 : 0}deg">${photo(r)}</div>`; };
const nudged = (who, id) => S.nudges.some(n => n.to === who && n.item === id && n.date === sel && !n.read);
const dateLabel = s => { const d = parse(s); return `${d.getMonth() + 1}월 ${d.getDate()}일 ${WD[d.getDay()]}요일`; };

function taskCircle(x, who, action) {
  const cls = x.done ? "done" : "todo";
  return `<button class="task ${cls} ${just === x.id ? "just" : ""}" data-a="${action}" data-id="${x.id}" data-who="${who}">
    <div class="circle ${x.routine ? "routine" : ""}" style="background:${tone(x.ic)};${x.routine ? `--rc:${x.routine.color}` : ""}">${icon(x.ic)}${x.done ? '<span class="check">✓</span>' : ""}</div><span>${esc(x.name)}</span></button>`;
}

function header(small, title) {
  const unread = S.nudges.filter(n => n.to === S.me && !n.read).length;
  return `<header class="top"><div><small>${small}</small><h1>${title}</h1></div>
    <div class="tools"><button class="round" data-a="routinelist" aria-label="루틴">${icon("loop")}</button><button class="round" data-a="inbox" aria-label="알림">${icon("bell")}${unread ? `<span class="badge">${unread}</span>` : ""}</button></div></header>`;
}
function week() {
  const base = parse(sel), start = new Date(base); start.setDate(base.getDate() - base.getDay());
  return `<div class="weeknav"><button data-a="shift" data-k="-7">‹ 지난주</button>${sel === ymd() ? "<b>이번 주</b>" : '<button class="pill" data-a="today">오늘로</button>'}<button data-a="shift" data-k="7">다음 주 ›</button></div><div class="week">${ALL.map(i => { const d = new Date(start); d.setDate(start.getDate() + i); const s = ymd(d);
    return `<button class="${s === sel ? "on" : ""}" data-a="day" data-k="${s}">${s === ymd() ? "오늘" : WD[i]}<b>${d.getDate()}</b><i class="${ROLES.some(r => itemsFor(r, s).some(x => !x.routine)) ? "has" : ""}"></i></button>`; }).join("")}</div>`;
}
const alerts = () => S.nudges.filter(n => n.to === S.me && !n.read).slice(0, 2).map(n =>
  `<button class="alert" data-a="inbox"><div class="mini">${icon("bell")}</div><div><b>${esc(n.text)}</b><small>${nick(n.from)}님이 콕! · ${n.at}</small></div></button>`).join("");

/* 시작 화면의 세 명 + 애기들 (머리만 따로 겹쳐 살짝 움직임) */
const family = () => `<div class="family" data-a="hop"><div class="stage"><img src="${IMG.family}" alt="세 사람과 강아지, 고양이">
  <img class="head pom" src="${IMG.pom}" alt=""><img class="head cat" src="${IMG.cat}" alt="">
  <i class="spark s1">✦</i><i class="spark s2">♥</i><i class="spark s3">✦</i></div></div>`;

/* ---------- 화면 ---------- */
const views = {
  gate: () => {
    const body = gate === "create" ? `<p class="sub">우리 집 방을 만들어요. 비밀번호를 정해주세요</p>
        <input class="field center mask" id="pass" type="text" inputmode="email" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="비밀번호 (8자 이상)" style="margin-top:26px">
        <input class="field center mask" id="pass2" type="text" inputmode="email" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="한 번 더" style="margin-top:10px">
        <p class="err">${error}</p><button class="cta" data-a="create">방 만들기</button>`
      : gate === "join" ? `<p class="sub">방 비밀번호를 입력해주세요</p>
        <input class="field center mask" id="pass" type="text" inputmode="email" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="비밀번호" style="margin-top:30px">
        <p class="err">${error}</p><button class="cta" data-a="join">우리 집 들어가기</button>`
      : gate === "error" ? `<p class="sub">연결하지 못했어요.<br>인터넷을 확인하고 다시 시도해 주세요.</p><button class="cta" data-a="reload">다시 시도</button>`
      : `<p class="sub">우리 집에 연결하는 중…</p>`;
    return `<div class="onboard" style="padding-top:calc(30px + env(safe-area-inset-top))">${family()}<h1>면목동 러브하우스</h1>${body}</div>`;
  },

  profile: () => `<div class="onboard" style="padding-top:40px"><h1>프로필 등록</h1><p class="sub">내 얼굴 사진과 닉네임을 정해주세요</p>
    <label class="tap" style="display:block;cursor:pointer"><div class="avatar-pick">${photo("", draft.photo)}</div><span class="chip">갤러리에서 고르기</span><input type="file" id="file" accept="image/*" hidden></label>
    <input class="field center" id="nick" maxlength="8" placeholder="닉네임" value="${esc(draft.nick)}" style="margin-top:22px">
    <p class="label">나는 누구?</p><div class="chips" style="justify-content:center">${ROLES.map(r => `<button class="chip ${draft.role === r ? "on" : ""}" data-a="role" data-k="${r}">${r}</button>`).join("")}</div>
    <p class="err">${error}</p><button class="cta" data-a="start">${editing ? "저장하기" : "시작하기"}</button>${editing ? '<button class="cta" data-a="canceledit" style="background:#F2F4F6;color:var(--sub);box-shadow:none;margin-top:10px">취소</button>' : ""}</div>`,

  home: () => {
    const stats = ROLES.map(r => progress(r, sel)), all = stats.reduce((a, p) => a + p.all, 0), n = stats.reduce((a, p) => a + p.n, 0);
    const msg = !all ? "오늘은 여유로운 날!" : n === all ? "모두 끝냈어요!<br>최고의 팀 🎉" : n ? `${all - n}개만 더 하면<br>끝이에요` : "오늘도<br>같이 시작해요";
    return `${header("면목동 러브하우스", dateLabel(sel))}<div class="pad">${week()}${alerts()}
    <div class="hero"><p>우리 집 현황</p><h2>${msg}</h2><div class="mascot">${icon("mascot")}</div><div class="bar"><i style="width:${all ? n / all * 100 : 0}%"></i></div><div class="num"><span>${n}개 완료</span><span>전체 ${all}개</span></div></div>
    ${ROLES.map(r => { const l = itemsFor(r, sel), p = progress(r, sel);
      return `<div class="card"><button class="who" data-a="room" data-k="${r}">${ring(r, sel)}<div><b>${nick(r)}</b><small>${p.all ? `${p.n}/${p.all} 완료` : "할 일 없음"}</small></div><span class="go">›</span></button>
        <div class="grid">${l.map(x => taskCircle(x, r, "open")).join("")}<button class="task plus" data-a="add" data-who="${r}"><div class="circle">+</div><span>추가</span></button></div></div>`; }).join("")}
    <div class="title"><h3>방금 소식</h3></div><div class="card">${S.log.length ? S.log.slice(0, 6).map(l => `<div class="row"><div class="mini" style="background:${tone(l.ic)}">${icon(l.ic)}</div><div class="t">${esc(l.text)}<small>${nick(l.who)} · ${l.at}</small></div></div>`).join("") : '<p class="empty">아직 소식이 없어요</p>'}</div></div>`;
  },

  room: () => {
    const r = room || S.me, mine = r === S.me, l = itemsFor(r, sel), left = l.filter(x => !x.done), did = l.filter(x => x.done);
    const routines = S.routines.filter(x => !x.end && (x.who === r || (x.who === "rotate" && (x.order || ROLES).includes(r))));
    return `${header(dateLabel(sel), mine ? "내 방" : `${nick(r)}의 방`)}<div class="pad">${week()}${mine ? alerts() : ""}
    <div class="card"><div class="who" style="margin:0">${ring(r, sel)}<div><b>${nick(r)}</b><small>${left.length ? `남은 일 ${left.length}개` : "남은 일이 없어요"}</small></div></div></div>
    <div class="title"><h3>할 일 ${left.length}</h3><span>${mine ? "누르면 완료" : "누르면 콕 찌르기"}</span></div>
    <div class="card"><div class="grid">${left.map(x => taskCircle(x, r, mine ? "done" : "open")).join("")}<button class="task plus" data-a="add" data-who="${r}"><div class="circle">+</div><span>추가</span></button></div></div>
    <div class="title"><h3>한 일 ${did.length}</h3></div><div class="card">${did.length ? did.map(x => `<div class="row"><div class="mini" style="background:${tone(x.ic)}">${icon(x.ic)}</div><div class="t">${esc(x.name)}<small>${x.done.at} 완료</small></div>${mine ? `<button class="pill gray" data-a="undo" data-id="${x.id}">되돌리기</button>` : ""}</div>`).join("") : '<p class="empty">아직 없어요</p>'}</div>
    <div class="title"><h3>루틴</h3><button data-a="newroutine" data-who="${r}">+ 만들기</button></div>
    <div class="card">${routineRows(routines)}</div>
    ${mine ? `<button class="cta" data-a="editme" style="background:#fff;color:var(--ink);box-shadow:var(--shadow);font-size:15px">프로필 수정 (사진·닉네임)</button><button class="cta" data-a="logout" style="background:#F2F4F6;color:var(--sub);box-shadow:none;font-size:14px;margin-top:10px">로그아웃</button>` : ""}</div>`;
  },

  chat: () => {
    let last = "";
    return `${header(`${ROLES.map(nick).join(" · ")}`, "우리 집 채팅")}<div class="pad chat">${S.chat.length ? S.chat.map(m => {
      const mine = m.who === S.me, sep = m.day === last ? "" : `<p class="daysep">${dateLabel(m.day)}</p>`; last = m.day;
      return `${sep}<div class="msg ${mine ? "mine" : ""}">${mine ? "" : `<div class="face">${photo(m.who)}</div>`}<div class="body">${mine ? "" : `<small>${nick(m.who)}</small>`}<div class="line">${mine ? `<button class="bubble" data-a="delmsg" data-id="${m.id}">${esc(m.text)}</button>` : `<div class="bubble">${esc(m.text)}</div>`}<time>${m.at}</time></div></div></div>`;
    }).join("") : '<p class="empty" style="padding-top:60px">첫 인사를 남겨보세요 👋<br>내 말풍선을 누르면 지울 수 있어요</p>'}</div>`;
  },

  laundry: () => {
    const [mName, mIc] = MACHINES[machine], now = new Date(), nowSlot = now.getHours() * 2 + (now.getMinutes() >= 30 ? 1 : 0);
    const days = [0, 1, 2, 3, 4, 5, 6].map(i => { const d = new Date(); d.setDate(d.getDate() + i); return d; });
    const slots = Array.from({ length: 48 }, (_, i) => i).filter(i => dawn || i >= 12);
    return `${header("30분 단위로 예약해요", "빨래 예약")}<div class="pad">
    <div class="seg">${MACHINES.map(([m, ic], i) => `<button class="${i === machine ? "on" : ""}" data-a="machine" data-k="${i}">${icon(ic)}${m}</button>`).join("")}</div>
    <div class="week" style="margin-top:14px">${days.map((d, i) => `<button class="${ymd(d) === lday ? "on" : ""}" data-a="lday" data-k="${ymd(d)}">${i ? WD[d.getDay()] : "오늘"}<b>${d.getDate()}</b></button>`).join("")}</div>
    <div class="card"><p class="label" style="margin-top:0">얼마나 쓸까요?</p><div class="chips">${[1, 2, 3, 4].map(n => `<button class="chip ${dur === n ? "on" : ""}" data-a="dur" data-k="${n}">${["30분", "1시간", "1시간 30분", "2시간"][n - 1]}</button>`).join("")}</div>
    <p class="label">시작 시간을 누르세요 (내 예약을 누르면 취소)</p><div class="slots">${slots.map(i => {
      const b = S.laundry[`${lday}|${machine}|${i}`], past = lday === ymd() && i < nowSlot;
      return `<button class="slot ${b ? "taken" : ""} ${past && !b ? "past" : ""}" data-a="slot" data-k="${i}" ${b ? `style="--c:${PCOLOR[b.who]}"` : ""}>${pad(Math.floor(i / 2))}:${i % 2 ? "30" : "00"}<small>${b ? nick(b.who) : past ? "지남" : "비어 있음"}</small></button>`; }).join("")}</div>
    <button class="cta" data-a="dawn" style="background:#F2F4F6;color:var(--sub);box-shadow:none;font-size:14px;padding:13px">${dawn ? "새벽 시간 접기" : "새벽 시간(00~06시) 보기"}</button></div></div>`;
  }
};

/* ---------- 바텀 시트 ---------- */
const sheetHead = (title, extra = "") => `<div class="stick"><div class="grab"></div><h3>${title}<button class="close" data-a="close">닫기</button></h3>${extra}</div>`;
const sheets = {
  add: s => sheetHead(s.who ? `${nick(s.who)}에게 추가` : "할 일 추가", `<p class="sub" style="font-size:13px;margin-top:4px">${s.who ? `누르면 <b>${nick(s.who)}</b>에게 바로 들어가요. 끌어서 다른 사람에게도 놓을 수 있어요` : "아이콘을 <b>꾹 눌러 끌어서</b> 사람에게 놓거나, 눌러서 고르세요"}</p>
      <div class="targets">${ROLES.map(r => `<div class="target ${s.got === r ? "got" : ""}" data-drop="${r}">${ring(r, sel)}${nick(r)} · ${itemsFor(r, sel).length}개</div>`).join("")}</div>`)
    + `<button class="cta" data-a="custom" style="margin-top:6px;background:#F0EAFF;color:var(--main);box-shadow:none">+ 아이콘 골라 직접 만들기</button>`
    + Object.entries(S.custom.some(c => !c.deleted) ? { "내가 만든 것": S.custom.filter(c => !c.deleted).map(c => [c.ic, c.name]), ...PRESETS } : PRESETS).map(([cat, list]) => `<p class="label">${cat}</p><div class="grid">${list.map(([ic, name]) => {
      const t = liveTasks().find(x => x.name === name && x.ic === ic);
      return `<button class="task preset" data-a="pick" data-id="${esc(t.id)}"><div class="circle" style="background:${tone(ic)}">${icon(ic)}</div><span>${esc(name)}</span></button>`; }).join("")}</div>`).join("")
    + (S.custom.some(c => !c.deleted) ? '<button class="cta" data-a="manage" style="background:#F2F4F6;color:var(--sub);box-shadow:none;font-size:14px">내가 만든 것 지우기</button>' : ""),

  manage: () => sheetHead("내가 만든 할 일") + (S.custom.filter(c => !c.deleted).map(c => `<div class="row"><div class="mini" style="background:${tone(c.ic)}">${icon(c.ic)}</div><div class="t">${esc(c.name)}</div><button class="pill gray" data-a="delcustom" data-id="${c.id}">삭제</button></div>`).join("") || '<p class="empty">없어요</p>'),

  routines: () => sheetHead("우리 집 루틴") + routineRows(S.routines.filter(r => !r.end)) + `<button class="cta" data-a="newroutine">+ 새 루틴 만들기</button>`,

  pick: s => { const t = task(s.task); return sheetHead(esc(t.name)) + `<p class="label">누구에게 ${dateLabel(sel)} 할 일로 넣을까요?</p>
      <div class="targets">${ROLES.map(r => `<button class="target" data-a="assign" data-who="${r}">${ring(r, sel)}${nick(r)}</button>`).join("")}</div>
      <button class="cta" data-a="newroutine" data-id="${esc(t.id)}" data-who="${s.who || S.me}">반복하는 루틴으로 만들기</button>`; },

  custom: s => sheetHead("직접 만들기") + `<p class="label">할 일 이름</p><input class="field" id="cname" maxlength="12" placeholder="예) 신발장 정리" value="${esc(s.name)}">
      <p class="label">아이콘</p><div class="icons">${ICONS.map(k => `<button class="${s.ic === k ? "on" : ""}" data-a="cicon" data-k="${k}">${icon(k)}</button>`).join("")}</div>
      <p class="err">${error}</p><button class="cta" data-a="csave">만들기</button>`,

  routine: s => sheetHead(s.id ? "루틴 수정" : "루틴 만들기") + `<p class="label">어떤 일</p>
      <select class="field" id="rtask">${liveTasks().map(t => `<option value="${esc(t.id)}" ${t.id === s.task ? "selected" : ""}>${esc(t.name)}</option>`).join("")}</select>
      <p class="label">누가</p><div class="chips">${ROLES.map(r => `<button class="chip ${s.who === r ? "on" : ""}" data-a="rwho" data-k="${r}">${nick(r)}</button>`).join("")}<button class="chip ${s.who === "rotate" ? "on" : ""}" data-a="rwho" data-k="rotate">돌아가며</button></div>
      <p class="label">반복</p><div class="chips"><button class="chip ${s.mode === "week" ? "on" : ""}" data-a="rmode" data-k="week">요일마다</button><button class="chip ${s.mode === "month" ? "on" : ""}" data-a="rmode" data-k="month">한 달에 한 번</button></div>
      ${s.mode === "week" ? `<p class="label">무슨 요일 <button class="pill" data-a="every" style="padding:4px 9px;margin-left:6px">매일</button></p><div class="chips">${ALL.map(d => `<button class="chip ${s.days.includes(d) ? "on" : ""}" data-a="rday" data-k="${d}">${WD[d]}</button>`).join("")}</div>`
        : `<p class="label">며칠에 (없는 날짜는 그달 마지막 날)</p><select class="field" id="rmday">${Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}" ${s.mday === i + 1 ? "selected" : ""}>매달 ${i + 1}일</option>`).join("")}</select>`}
      ${s.who === "rotate" ? `<p class="label">돌아가는 순서 (1번이 ${s.mode === "month" ? "이번 달" : "이번 주"} 담당)</p>
        ${s.order.map((r, i) => `<div class="row"><b class="no">${i + 1}</b><div class="mini" style="padding:0">${photo(r)}</div><div class="t">${nick(r)}</div>
          <button class="pill gray" data-a="up" data-k="${i}" ${i ? "" : "disabled"} aria-label="위로">▲</button><button class="pill gray" data-a="down" data-k="${i}" ${i < s.order.length - 1 ? "" : "disabled"} aria-label="아래로">▼</button><button class="pill gray" data-a="out" data-k="${r}">빼기</button></div>`).join("")}
        <div class="chips">${ROLES.filter(r => !s.order.includes(r)).map(r => `<button class="chip" data-a="in" data-k="${r}">+ ${nick(r)}</button>`).join("")}</div>
        ${s.order.length > 1 ? `<p class="label">미리보기 (${s.mode === "month" ? "달" : "월~일"}마다 바뀌어요)</p><div class="turns">${preview(s)}</div><p class="sub" style="font-size:12px">2027년 2월은 정재원 합류 전이라 자동으로 건너뛰어요.</p>` : ""}` : ""}
      <p class="label">루틴 색 (원 테두리에 표시돼요)</p><div class="colors">${RCOLORS.map(c => `<button class="${s.color === c ? "on" : ""}" style="--rc:${c}" data-a="rcolor" data-k="${c}" aria-label="색"></button>`).join("")}</div>
      <p class="err">${error}</p><button class="cta" data-a="rsave">${s.id ? "수정 저장" : "루틴 저장"}</button>`,

  item: s => { const x = itemsFor(s.who, sel).find(i => i.id === s.id); if (!x) return sheetHead("할 일");
      return sheetHead(esc(x.name)) + `<div class="row"><div class="mini" style="background:${tone(x.ic)}">${icon(x.ic)}</div><div class="t">${nick(s.who)}<small>${x.done ? x.done.at + " 완료" : "아직 안 했어요"}${x.routine ? " · 루틴" : ""}</small></div></div>
      ${s.who === S.me ? (x.done ? `<button class="cta" data-a="undo" data-id="${x.id}">완료 취소</button>` : `<button class="cta" data-a="done" data-id="${x.id}" data-who="${s.who}">했어요!</button>`)
        : x.done ? "" : `<p class="label">콕 찔러서 알려주기</p><div class="chips">${["이거 빨리 해줘!", "까먹지 마~", "오늘 안에 부탁해"].map(m => `<button class="chip" data-a="nudge" data-k="${m}">${m}</button>`).join("")}</div>${nudged(s.who, x.id) ? '<p class="sub" style="font-size:13px">이미 알림을 보냈어요. 아직 확인 전이에요.</p>' : ""}`}
      ${x.routine && !x.done ? `<button class="cta" data-a="skip" data-id="${x.routine.id}" style="background:#F2F4F6;color:var(--sub);box-shadow:none">이 날만 빼기</button>` : ""}
      ${x.routine ? "" : `<button class="cta" data-a="remove" data-id="${x.id}" style="background:#F2F4F6;color:var(--sub);box-shadow:none">이 할 일 빼기</button>`}`; },

  inbox: () => { const l = S.nudges.filter(n => n.to === S.me); return sheetHead("알림") + (l.length ? l.slice(0, 20).map(n => `<div class="row"><div class="mini" style="background:#FFF3D6">${icon("bell")}</div><div class="t">${esc(n.text)}<small>${nick(n.from)} · ${n.date.slice(5)} ${n.at}${n.read ? "" : " · 새 알림"}</small></div></div>`).join("") : '<p class="empty">받은 알림이 없어요</p>'); }
};

/* ---------- 그리기 ---------- */
const app = document.getElementById("app"), layer = document.getElementById("layer");
function render() {
  const inRoom = S.joined && ready, v = !inRoom ? "gate" : !S.me || editing ? "profile" : tab, key = v + (v === "gate" ? gate : "") + (room || "");
  const top = layer.querySelector(".sheet")?.scrollTop || 0;
  // 아이폰은 입력칸을 새로 만들고 코드로 커서를 넣으면 키보드가 안 뜸: 비밀번호 화면은 안내 글만 바꿈
  const err = app.querySelector(".err");
  if (v === "gate" && key === lastView && err) {
    err.textContent = error;
    app.querySelector(".cta").textContent = busy ? "확인하는 중…" : gate === "create" ? "방 만들기" : "우리 집 들어가기";
    return;
  }
  const focused = document.activeElement;
  if (focused?.tagName === "INPUT" && focused.id !== "msg") focused.blur();   // 지워질 입력칸은 키보드를 먼저 닫음
  app.innerHTML = `<div class="${key !== lastView ? "enter" : ""}">${views[v]()}</div>`;
  if (key !== lastView) scrollTo(0, 0);
  lastView = key;
  const inApp = inRoom && S.me && !editing, mineOn = tab === "room" && (room || S.me) === S.me;
  if (inApp && tab === "chat") S.read[S.me] = Date.now();
  const unreadChat = inApp ? S.chat.filter(m => m.who !== S.me && m.ts > (S.read[S.me] || 0)).length : 0;
  const btn = (k, ic, label, on, n) => `<button data-a="tab" data-k="${k}" class="${on ? "on" : ""}">${icon(ic)}${label}${n ? `<span class="badge">${n > 99 ? "99+" : n}</span>` : ""}</button>`;
  const composer = tab === "chat" ? `<div class="composer"><div class="quick">${["나 지금 들어가!", "오늘 좀 늦어", "뭐 사갈까?", "고마워 🙏"].map(q => `<button class="chip" data-a="quick" data-k="${q}">${q}</button>`).join("")}</div>
    <div class="bar-in"><input id="msg" maxlength="300" placeholder="메시지 보내기" autocomplete="off" enterkeyhint="send" value="${esc(chatDraft)}"><button data-a="send" aria-label="보내기">↑</button></div></div>` : "";
  const navBox = document.getElementById("nav");
  if (!navBox.firstChild) navBox.innerHTML = "<div></div><div></div>";
  const [compBox, barBox] = navBox.children, msg = document.getElementById("msg");
  // 채팅 입력칸은 한 번만 만들고 그대로 둠 (새 메시지가 와도 키보드 유지)
  if (!inApp || !composer) compBox.innerHTML = "";
  else if (!msg) compBox.innerHTML = composer;
  else if (msg.value !== chatDraft) msg.value = chatDraft;
  barBox.innerHTML = inApp ? `<nav>${btn("home", "house", "우리 집", tab === "home" || (tab === "room" && !mineOn))}${btn("room", "me", "내 방", mineOn)}
    <button class="fab" data-a="add" aria-label="할 일 추가">+</button>${btn("laundry", "washer", "빨래", tab === "laundry")}${btn("chat", "chat", "채팅", tab === "chat", unreadChat)}</nav>` : "";

  layer.innerHTML = sheet ? `<div class="dim" data-a="close"></div><div class="sheet ${sheet.type !== lastSheet ? "enter-sheet" : ""}">${sheets[sheet.type](sheet)}</div>` : "";
  if (sheet && sheet.type === lastSheet) layer.querySelector(".sheet").scrollTop = top;
  lastSheet = sheet?.type || "";
  just = null;
  if (v === "chat") scrollTo(0, document.body.scrollHeight);
}
function sendMsg(text) {
  text = text.trim(); if (!text) return;
  S.chat.push({ id: "m" + uid(), who: S.me, text, day: ymd(), at: hm(), ts: Date.now() });
  if (S.chat.length > 300) S.chat.splice(0, S.chat.length - 300);
}

function toast(text, action) {
  clearTimeout(toastTimer);
  const el = document.getElementById("toast");
  el.innerHTML = `<div class="toast"><span>${esc(text)}</span>${action ? `<button data-a="${action.a}" data-id="${esc(action.id)}" data-who="${action.who}">${action.label}</button>` : ""}</div>`;
  toastTimer = setTimeout(() => el.innerHTML = "", 3200);
}
function burst(x, y) {
  for (let i = 0; i < 16; i++) {
    const p = document.createElement("i"), a = i / 16 * Math.PI * 2, d = 40 + Math.random() * 50;
    p.className = "burst";
    p.style.cssText = `left:${x}px;top:${y}px;background:${RCOLORS[i % 6]};--x:${Math.cos(a) * d}px;--y:${Math.sin(a) * d}px`;
    document.body.append(p); setTimeout(() => p.remove(), 800);
  }
}
const log = (ic, text) => { S.log.unshift({ id: uid(), ts: Date.now(), who: S.me, ic, text, at: `${new Date().getMonth() + 1}/${new Date().getDate()} ${hm()}` }); S.log.length = Math.min(S.log.length, 50); };
const newRoutine = (taskId, who) => ({ type: "routine", task: taskId || BASE[0].id, who: who || S.me, mode: "week", days: [parse(sel).getDay()], mday: parse(sel).getDate(), color: RCOLORS[0], order: [...ROLES] });

function assign(taskId, who) {
  if (itemsFor(who, sel).some(x => x.taskId === taskId)) { toast("이미 들어 있는 할 일이에요."); return false; }
  const id = "o" + uid(), t = task(taskId);
  S.once.push({ id, task: taskId, who, date: sel }); just = id;
  log(t.ic, `${t.name} → ${S.profiles[who]?.nick || who.slice(-2)}`);
  toast(`${t.name} 추가했어요`, { a: "newroutine", id: taskId, who, label: "루틴으로" });
  return true;
}

/* ---------- 누르기 ---------- */
const actions = {
  join() { enter(false); return "keep"; },
  create() { enter(true); return "keep"; },
  reload() { location.reload(); return "keep"; },
  role(d) {
    draft.role = d.k;
    const p = S.profiles[d.k]; if (p && !draft.nick) draft.nick = p.nick;
    if (p && !draft.photo) draft.photo = p.photo;   // 다른 기기에서 다시 들어올 때
  },
  start() {
    draft.nick = document.getElementById("nick").value.trim();
    if (!draft.nick || !draft.role) { error = "닉네임과 누구인지 골라주세요."; return; }
    editing = false; S.me = draft.role; S.profiles[S.me] = { nick: draft.nick, photo: draft.photo }; tab = "home";
  },
  tab(d) { tab = d.k; room = null; },
  room(d) { tab = "room"; room = d.k; },
  day(d) { sel = d.k; },
  shift(d) { const x = parse(sel); x.setDate(x.getDate() + +d.k); sel = ymd(x); },
  today() { sel = ymd(); },
  add(d) { sheet = { type: "add", who: d.who }; },
  pick(d) {
    if (sheet.who) { if (assign(d.id, sheet.who)) sheet = null; return; }
    sheet = { type: "pick", task: d.id };
  },
  assign(d) { if (assign(sheet.task, d.who)) sheet = null; },
  open(d) { sheet = { type: "item", id: d.id, who: d.who }; },
  close() { sheet = null; },
  inbox() { sheet = { type: "inbox" }; },
  routinelist() { sheet = { type: "routines" }; },
  send() { sendMsg(chatDraft); chatDraft = ""; },
  quick(d) { sendMsg(d.k); },
  delmsg(d, el) {
    if (!el.dataset.sure) { el.dataset.sure = 1; el.textContent = "삭제하려면 한 번 더"; return "keep"; }
    S.chat = S.chat.filter(m => !(m.id === d.id && m.who === S.me));
  },
  custom() { sheet = { type: "custom", name: "", ic: "star", who: sheet.who }; },
  cicon(d) { sheet.name = document.getElementById("cname").value; sheet.ic = d.k; },
  csave() {
    const name = document.getElementById("cname").value.trim();
    sheet.name = name;
    if (!name) { error = "이름을 적어주세요."; return; }
    if (liveTasks().some(t => t.name === name)) { error = "같은 이름이 이미 있어요."; return; }
    S.custom.push({ id: "c" + uid(), ic: sheet.ic, name, cat: "내가 만든 것" }); sheet = { type: "add", who: sheet.who }; toast("만들었어요. 끌어서 넣어보세요!");
  },
  done(d, el) {
    if (sel > ymd()) { toast("아직 오지 않은 날이에요."); return; }
    const x = itemsFor(S.me, sel).find(i => i.id === d.id); if (!x || x.done) return;
    const r = el.getBoundingClientRect(); burst(r.left + r.width / 2, r.top + r.height / 3);
    S.done[`${sel}|${x.id}`] = { at: hm(), by: S.me }; just = x.id; log(x.ic, `${x.name} 완료!`);
    S.nudges.forEach(n => { if (n.to === S.me && n.item === x.id && n.date === sel) n.read = true; });
    sheet = null; navigator.vibrate?.(30); toast(`${x.name} 완료! 모두에게 알렸어요`);
  },
  undo(d) {
    const x = itemsFor(S.me, sel).find(i => i.id === d.id); if (!x) return;
    delete S.done[`${sel}|${x.id}`];
    const i = S.log.findIndex(l => l.who === S.me && l.text === `${x.name} 완료!`); if (i >= 0) S.log.splice(i, 1);
    sheet = null;
  },
  remove(d) { S.once = S.once.filter(o => o.id !== d.id); sheet = null; },
  nudge(d) {
    const x = itemsFor(sheet.who, sel).find(i => i.id === sheet.id); if (!x) return;
    if (nudged(sheet.who, x.id)) { toast("이미 보냈어요."); return; }
    S.nudges.unshift({ id: uid(), ts: Date.now(), to: sheet.who, from: S.me, item: x.id, date: sel, at: hm(), text: `${x.name}, ${d.k}`, read: false });
    toast(`${S.profiles[sheet.who]?.nick || sheet.who.slice(-2)}에게 콕!`); sheet = null;
  },
  newroutine(d) { sheet = newRoutine(d.id, d.who); },
  rwho(d) { sheet.who = d.k; },
  rmode(d) { sheet.mode = d.k; },
  rday(d) { const n = +d.k; sheet.days = sheet.days.includes(n) ? sheet.days.filter(x => x !== n) : [...sheet.days, n].sort(); },
  every() { sheet.days = [...ALL]; },
  rcolor(d) { sheet.color = d.k; },
  up(d) { const i = +d.k, o = sheet.order; if (i > 0) [o[i - 1], o[i]] = [o[i], o[i - 1]]; },
  down(d) { const i = +d.k, o = sheet.order; if (i < o.length - 1) [o[i + 1], o[i]] = [o[i], o[i + 1]]; },
  out(d) { sheet.order = sheet.order.filter(r => r !== d.k); },
  in(d) { sheet.order.push(d.k); },
  editroutine(d) {
    const r = S.routines.find(x => x.id === d.id); if (!r) return;
    let order = [...(r.order || ROLES)];
    if (r.who === "rotate") { const now = order.indexOf(rotated(r, ymd())); order = order.slice(now).concat(order.slice(0, now)); }  // 이번 담당자를 1번으로
    sheet = { type: "routine", id: r.id, task: r.task, who: r.who, mode: r.mday ? "month" : "week", days: [...r.days], mday: r.mday || parse(sel).getDate(), color: r.color, order };
  },
  rsave() {
    const s = sheet, monthly = s.mode === "month";
    if (!monthly && !s.days.length) { error = "요일을 하나 이상 골라주세요."; return; }
    if (s.who === "rotate" && s.order.length < 2) { error = "돌아가려면 두 명 이상 필요해요."; return; }
    const same = S.routines.some(r => !r.end && r.id !== s.id && r.task === s.task && r.who === s.who && !!r.mday === monthly && (monthly ? r.mday === s.mday : r.days.some(d => s.days.includes(d))));
    if (same) { error = "같은 날에 겹치는 루틴이 이미 있어요."; return; }
    const data = { task: s.task, who: s.who, days: monthly ? [] : s.days, mday: monthly ? s.mday : null, color: s.color,
      order: s.who === "rotate" ? [...s.order] : null, anchor: periodNo(ymd(), monthly) };
    const old = S.routines.find(r => r.id === s.id);
    if (old && old.start >= ymd()) Object.assign(old, data);
    else {
      const next = { id: "r" + uid(), start: ymd(), ...data };
      if (old) {   // 지난 기록은 그대로 두고 오늘부터 새 설정
        endRoutine(old);
        const k = `${ymd()}|${old.id}`; if (S.done[k]) { S.done[`${ymd()}|${next.id}`] = S.done[k]; delete S.done[k]; }
        S.nudges.forEach(n => { if (n.item === old.id && n.date >= ymd()) n.item = next.id; });
      }
      S.routines.push(next);
    }
    // 같은 날 낱개로 넣어둔 같은 일은 루틴으로 대체
    S.once = S.once.filter(o => !(o.task === s.task && o.who === s.who && o.date >= ymd() && matches(data, o.date) && !S.done[`${o.date}|${o.id}`]));
    sheet = { type: "routines" }; toast(old ? "루틴을 수정했어요" : "루틴을 저장했어요");
  },
  delroutine(d, el) {
    if (!el.dataset.sure) { el.dataset.sure = 1; el.textContent = "한 번 더"; el.classList.add("pink"); return "keep"; }
    const r = S.routines.find(x => x.id === d.id); if (r) endRoutine(r);
  },
  skip(d) { const r = S.routines.find(x => x.id === d.id); if (r) (r.skip ||= []).push(sel); sheet = null; toast("이 날만 뺐어요"); },
  manage() { sheet = { type: "manage" }; },
  delcustom(d, el) {
    if (!el.dataset.sure) { el.dataset.sure = 1; el.textContent = "한 번 더"; el.classList.add("pink"); return "keep"; }
    const c = S.custom.find(x => x.id === d.id); if (!c) return;
    c.deleted = true;   // 지난 기록의 이름은 남겨둠
    S.routines.forEach(r => { if (r.task === c.id && !r.end) endRoutine(r); });
    S.once = S.once.filter(o => !(o.task === c.id && o.date >= ymd() && !S.done[`${o.date}|${o.id}`]));
  },
  editme() { const p = S.profiles[S.me] || {}; draft = { role: S.me, photo: p.photo || "", nick: p.nick || "" }; editing = true; sheet = null; clearTimeout(toastTimer); document.getElementById("toast").innerHTML = ""; },
  canceledit() { editing = false; },
  logout(d, el) {
    if (!el.dataset.sure) { el.dataset.sure = 1; el.textContent = "로그아웃하려면 한 번 더"; return "keep"; }
    ready = false;   // 먼저 끊어야 공유 데이터를 건드리지 않음
    localStorage.removeItem("lovehouse5");
    Cloud.signOut().finally(() => location.reload());
    return "keep";
  },
  machine(d) { machine = +d.k; },
  lday(d) { lday = d.k; },
  dur(d) { dur = +d.k; },
  dawn() { dawn = !dawn; },
  slot(d, el) {
    const i = +d.k, key = n => `${lday}|${machine}|${n}`, b = S.laundry[key(i)], [mName, mIc] = MACHINES[machine];
    if (b) {
      if (b.who !== S.me) { toast(`${nickRaw(b.who)}의 예약이에요.`); return; }
      if (!el.dataset.sure) { el.dataset.sure = 1; el.innerHTML = "취소?<small>한 번 더</small>"; return "keep"; }
      Object.keys(S.laundry).forEach(k => { if (S.laundry[k].group === b.group) delete S.laundry[k]; });
      log(mIc, `${mName} 예약 취소`); toast("예약을 취소했어요"); return;
    }
    const t = new Date();
    if (lday === ymd() && i < t.getHours() * 2 + (t.getMinutes() >= 30 ? 1 : 0)) { toast("지난 시간이에요."); return; }
    const want = Array.from({ length: dur }, (_, n) => i + n);
    if (want.some(n => n > 47)) { toast("자정을 넘길 수 없어요. 나눠서 예약해 주세요."); return; }
    if (want.some(n => S.laundry[key(n)])) { toast("중간에 다른 예약이 있어요."); return; }
    const group = uid(); want.forEach(n => S.laundry[key(n)] = { who: S.me, group });
    const time = `${parse(lday).getMonth() + 1}/${parse(lday).getDate()} ${pad(Math.floor(i / 2))}:${i % 2 ? "30" : "00"}`;
    log(mIc, `${mName} 예약 ${time}`); toast(`${mName} 예약 완료! ${time}부터`);
  }
};

let suppressClick = false;
document.addEventListener("click", e => {
  const fam = e.target.closest(".family");
  if (fam && !e.target.closest("#splash")) { fam.classList.remove("hop"); void fam.offsetWidth; fam.classList.add("hop"); return; }  // 다시 그리지 않고 폴짝
  if (suppressClick) { suppressClick = false; return; }
  const el = e.target.closest("[data-a]"); if (!el) return;
  error = "";
  if (actions[el.dataset.a]?.(el.dataset, el) === "keep") return;
  if (el.closest("#toast")) document.getElementById("toast").innerHTML = "";
  const wasInbox = el.dataset.a === "close" && lastSheet === "inbox";
  if (wasInbox) S.nudges.forEach(n => { if (n.to === S.me) n.read = true; });
  save(); render();
});

/* ---------- 끌어다 놓기 (터치는 꾹 누른 뒤) ---------- */
let drag = null;
function startDrag() {
  const t = task(drag.id);
  drag.ghost = document.createElement("div");
  drag.ghost.className = "ghost"; drag.ghost.style.background = tone(t.ic); drag.ghost.innerHTML = icon(t.ic);
  document.body.append(drag.ghost); drag.el.classList.add("lift"); navigator.vibrate?.(15); moveGhost();
}
function moveGhost() {
  drag.ghost.style.left = drag.x + "px"; drag.ghost.style.top = drag.y + "px";
  const over = document.elementFromPoint(drag.x, drag.y - 20)?.closest("[data-drop]");
  document.querySelectorAll("[data-drop]").forEach(n => n.classList.toggle("over", n === over));
  drag.over = over?.dataset.drop;
  const sh = layer.querySelector(".sheet");
  if (drag.y > innerHeight - 50) sh.scrollTop += 10;
}
function endDrag(drop) {
  if (!drag) return;
  clearTimeout(drag.timer);
  const d = drag; drag = null;
  if (!d.ghost) return;
  d.ghost.remove(); d.el.classList.remove("lift");
  suppressClick = true; setTimeout(() => suppressClick = false, 80);
  if (drop && d.over && assign(d.id, d.over)) { sheet.got = d.over; burst(d.x, d.y - 40); save(); render(); sheet.got = null; }
  else document.querySelectorAll("[data-drop]").forEach(n => n.classList.remove("over"));
}
document.addEventListener("pointerdown", e => {
  const el = e.target.closest(".preset"); if (!el || e.button) return;
  drag = { el, id: el.dataset.id, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, type: e.pointerType };
  if (e.pointerType !== "mouse") drag.timer = setTimeout(() => drag && startDrag(), 220);
});
function move(x, y) {
  if (!drag) return;
  drag.x = x; drag.y = y;
  const far = Math.hypot(x - drag.sx, y - drag.sy) > 8;
  if (drag.ghost) moveGhost();
  else if (far) { if (drag.type === "mouse") startDrag(); else { clearTimeout(drag.timer); drag = null; } }  // 터치로 바로 밀면 스크롤
}
document.addEventListener("pointermove", e => { if (e.pointerType === "mouse") move(e.clientX, e.clientY); });
document.addEventListener("pointerup", e => { if (e.pointerType === "mouse") endDrag(true); });
document.addEventListener("touchmove", e => { if (!drag) return; if (drag.ghost) e.preventDefault(); move(e.touches[0].clientX, e.touches[0].clientY); }, { passive: false });
document.addEventListener("touchend", e => { if (drag?.ghost) e.preventDefault(); endDrag(true); }, { passive: false });
document.addEventListener("touchcancel", () => endDrag(false));
document.addEventListener("contextmenu", e => { if (e.target.closest(".preset")) e.preventDefault(); });

// 보내기 버튼을 눌러도 입력칸의 커서와 키보드가 유지되게
document.addEventListener("mousedown", e => { if (e.target.closest('[data-a="send"]')) e.preventDefault(); });

document.addEventListener("input", e => { if (e.target.id === "nick") draft.nick = e.target.value; if (e.target.id === "msg") chatDraft = e.target.value; if (e.target.id === "cname" && sheet) sheet.name = e.target.value; });
document.addEventListener("keydown", e => {   // 한글 조합 중 Enter는 무시
  if (e.target.id !== "msg" || e.key !== "Enter" || e.isComposing) return;
  e.preventDefault(); sendMsg(chatDraft); chatDraft = ""; save(); render();
});
document.addEventListener("change", e => {
  if (e.target.id === "rtask") sheet.task = e.target.value;
  if (e.target.id === "rmday") { sheet.mday = +e.target.value; render(); }
  if (e.target.id === "file" && e.target.files[0]) {
    const url = URL.createObjectURL(e.target.files[0]), img = new Image();
    img.onload = () => {   // 가운데를 정사각형으로 잘라 320px로 줄여 저장
      const c = document.createElement("canvas"), m = Math.min(img.width, img.height);
      c.width = c.height = 320;
      c.getContext("2d").drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, 320, 320);
      draft.photo = c.toDataURL("image/jpeg", .85); URL.revokeObjectURL(url); render();
    };
    img.onerror = () => { error = "이 사진은 열 수 없어요. 다른 사진을 골라주세요."; render(); };
    img.src = url;
  }
});

save(); render();

setTimeout(() => { if (!window.Cloud) { gate = "error"; render(); } }, 12000);

let openedDay = ymd();
document.addEventListener("visibilitychange", () => {
  if (document.hidden || openedDay === ymd()) return;
  openedDay = sel = lday = ymd(); sheet = null; render();
});

/* 앱을 열 때 인사 화면 (누르면 바로 닫힘) */
if (S.joined && S.me) {
  const s = document.createElement("div");
  s.id = "splash";
  s.innerHTML = `<p>SEASON 2</p><h1>면목동<br>러브하우스</h1>${family()}<small>화면을 누르면 시작해요</small>`;
  document.body.append(s);
  const close = () => { s.classList.add("out"); setTimeout(() => s.remove(), 450); };
  const timer = setTimeout(close, 2600);
  s.addEventListener("click", e => { e.stopPropagation(); clearTimeout(timer); close(); });
}
