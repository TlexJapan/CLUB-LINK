
const firebaseConfig = {
  apiKey: "AIzaSyCiL3P7WkH5ApIrw0A_HUZ_Oa4VJWSLemM",
  authDomain: "club-1d05e.firebaseapp.com",
  projectId: "club-1d05e",
  storageBucket: "club-1d05e.firebasestorage.app",
  messagingSenderId: "533594080256",
  appId: "1:533594080256:web:f3c65a3833fe1d61c244e5",
  measurementId: "G-MSDBX7RQ5F"
};
if (!firebase.apps.length) firebase.initializeApp(firebaseConfig);
const auth = firebase.auth(), db = firebase.firestore();
const googleProvider = new firebase.auth.GoogleAuthProvider();
const authPersistenceReady = auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL);
const $ = s => document.querySelector(s);
function setText(selector,value){const el=$(selector);if(el)el.textContent=value;}
function setValue(selector,value){const el=$(selector);if(el)el.value=value;}
let user={name:"",club:""}, school=null, clubManager=null, profile=null, schoolId=null, activeClubId=null;
let schoolClubs=[], clubRecords=[], forumPosts=[], clubJoinRequests=[], clubMembers=[], clubAccessCodes={};
let activeUnsubs=[], dataUnsubs=[], currentRole=null, currentPage="home", memberApprovalUnsub=null;
let schoolRegistrationRequested=false;
let clubLinkStage="初期化";

function showView(id){
 const basePath=location.pathname.replace(/(?:student|advisor|admin)\/?$/,"").replace(/index\.html$/,"");
 const routes={loginView:basePath,clubLoginView:basePath,setupView:basePath,appView:basePath+"student/",clubManagerView:basePath+"advisor/",teacherView:basePath+"admin/"};
 const target=document.getElementById(id);
 if(!target){const route=routes[id]||basePath;if(location.pathname!==route&&!(route===basePath&&location.pathname===basePath+"index.html"))location.href=route;return;}
 document.querySelectorAll("main[id]").forEach(el=>el.classList.toggle("hidden",el.id!==id));
}
function clearListeners(){activeUnsubs.concat(dataUnsubs).forEach(fn=>{try{fn();}catch(e){}});activeUnsubs=[];dataUnsubs=[];}
function syncProfile(){const initial=user.name?user.name.trim().charAt(0):"?";const set=(s,v)=>{const e=$(s);if(e)e.textContent=v;};set("#avatarButton",initial);set("#profileAvatar",initial);set("#profileName",user.name||"ゲスト");set("#profileClub",user.club||"未ログイン");set("#headerLabel",user.name?user.club+" · "+user.name:"部活動ポータル");}
function applyTheme(theme){document.body.classList.toggle("dark-theme",theme==="dark");const b=$("#themeToggle");if(b){b.textContent=theme==="dark"?"☀ ライト":"🌙 ダーク";b.setAttribute("aria-label",theme==="dark"?"ライトテーマに切り替える":"ダークテーマに切り替える");}localStorage.setItem("clubLinkTheme",theme);}
applyTheme(localStorage.getItem("clubLinkTheme")==="dark"?"dark":"light");
$("#themeToggle")?.addEventListener("click",()=>applyTheme(document.body.classList.contains("dark-theme")?"light":"dark"));
function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function iconFor(club){return ({"吹奏楽部":"🎺","野球部":"⚾","サッカー部":"⚽","バスケットボール部":"🏀","陸上部":"🏃","美術部":"🎨"}[club]||"🏫");}
function roleError(e){console.error("CLUB LINK stage:",clubLinkStage,e);alert("失敗した処理："+clubLinkStage+"\n"+"処理に失敗しました。権限または入力内容を確認してください。\n"+(e.message||e));}
function col(clubId,name){return db.collection("clubs").doc(clubId).collection(name);}
function stopData(){dataUnsubs.forEach(fn=>fn());dataUnsubs=[];}
function listenClub(clubId){
  stopData();
  ["notices","schedules","events","forumPosts"].forEach(type=>{
    const unsub=col(clubId,type).orderBy("createdAt","desc").limit(100).onSnapshot(snap=>{
      const rows=snap.docs.map(d=>({id:d.id,...d.data()}));
      if(type==="notices")window.clubNotices=rows;
      if(type==="schedules")window.clubSchedules=rows;
      if(type==="events")window.clubEvents=rows;
      if(type==="forumPosts"){forumPosts=rows;}
      if(currentRole==="member"&&currentPage)render(currentPage);
      if(currentRole==="advisor")renderClubAdmin(window.clubAdminPage||"overview");
      if(currentRole==="schoolAdmin")renderAdmin(window.schoolAdminPage||"overview");
    },roleError);
    dataUnsubs.push(unsub);
  });
}
function listenClubManagement(clubId){
  const appSub=db.collection("applications").where("clubId","==",clubId).onSnapshot(snap=>{clubJoinRequests=snap.docs.map(d=>({id:d.id,...d.data()}));if(currentRole==="advisor")renderClubAdmin("members");},roleError);
  dataUnsubs.push(appSub);
  const memSub=col(clubId,"members").orderBy("createdAt","desc").onSnapshot(snap=>{clubMembers=snap.docs.map(d=>({id:d.id,...d.data()}));if(currentRole==="advisor")renderClubAdmin("members");},roleError);
  dataUnsubs.push(memSub);
}
async function loadSchool(){
  clubLinkStage="学校情報の読み込み";
  const snap=await db.collection("schools").doc(schoolId).get();
  if(!snap.exists){
    // setupView is intentionally kept on the root login page, not the admin page.
    const basePath=location.pathname.replace(/(?:student|advisor|admin)\/?$/,"").replace(/index\.html$/,"");
    location.href=basePath+"?setup=1";
    return false;
  }
  school={id:snap.id,...snap.data()};
  const schoolTitle=$("#dashSchool"),schoolWelcome=$("#dashWelcome");
  if(schoolTitle)schoolTitle.textContent=school.name+" 管理ダッシュボード";
  if(schoolWelcome)schoolWelcome.textContent=(profile.name||user.name)+" さん｜学校全体の管理"+(school.area?" · "+school.area:"");
  clubLinkStage="学校の部活動一覧の読み込み";
  const clubs=await db.collection("clubs").where("schoolId","==",schoolId).get();
  clubRecords=clubs.docs.map(d=>({id:d.id,...d.data()}));schoolClubs=clubRecords.map(c=>c.name);
  return true;
}
async function loadRole(){
  clubLinkStage="Googleアカウント情報の読み込み";
  const u=auth.currentUser;
  if(!u)return;
  clubLinkStage="ユーザー権限の読み込み";
  const snap=await db.collection("users").doc(u.uid).get();
  if(!snap.exists){await checkStaffInvite(u);return;}
  profile=snap.data();currentRole=profile.role;
  user={name:profile.name||u.displayName||"ユーザー",club:profile.role==="schoolAdmin"?(profile.schoolName||"学校管理"):(profile.clubName||"部活動管理")};
  syncProfile();
  if(profile.role==="schoolAdmin"){
    schoolId=profile.schoolId;
    if(!schoolId)throw new Error("管理者アカウントにschoolIdが設定されていません。");
    if(await loadSchool()){showView("teacherView");subscribeSchoolClubs();}
  }else if(profile.role==="advisor"){
    schoolId=profile.schoolId;activeClubId=profile.clubId;
    const c=await db.collection("clubs").doc(activeClubId).get();
    if(!c.exists)throw new Error("担当部活動が見つかりません。");
    clubManager={name:user.name,club:c.data().name};user.club=clubManager.club+" 管理";syncProfile();
    setText("#clubManagerTitle",clubManager.club+" 管理");setText("#clubManagerWelcome",user.name+" さん｜担当部活動");
    showView("clubManagerView");listenClub(activeClubId);listenClubManagement(activeClubId);renderClubAdmin("overview");
  }else throw new Error("アカウントの権限が正しくありません。");
}
async function checkStaffInvite(u){
  if(u.isAnonymous){await loadMemberSession(u);return;}
  if(!u.email){alert("Googleアカウントでログインしてください。");await auth.signOut();return;}
  const inv=await db.collection("staffInvites").doc(u.email).get();
  if(!inv.exists||!inv.data().active){alert("招待が見つかりません。学校管理者に登録を依頼してください。");await auth.signOut();return;}
  const d=inv.data();
  await db.collection("users").doc(u.uid).set({role:"advisor",schoolId:d.schoolId,clubId:d.clubId,email:u.email,name:u.displayName||d.name||"顧問",clubName:d.clubName||"",createdAt:firebase.firestore.FieldValue.serverTimestamp()});
  await db.collection("staffInvites").doc(u.email).update({active:false,claimedUid:u.uid,claimedAt:firebase.firestore.FieldValue.serverTimestamp()});
  await loadRole();
}
async function googleLogin(){
  try{await authPersistenceReady;sessionStorage.removeItem("clubLinkSchoolRegistration");await auth.signInWithPopup(googleProvider);}
  catch(e){roleError(e);}
}
async function schoolAdminLogin(){
  try{await authPersistenceReady;schoolRegistrationRequested=true;sessionStorage.setItem("clubLinkSchoolRegistration","1");await auth.signInWithPopup(googleProvider);const u=auth.currentUser;if(!u)throw new Error("Googleログイン状態を確認できません。");const existing=await db.collection("users").doc(u.uid).get();if(!existing.exists){profile=null;const sn=$("#schoolName"),tn=$("#teacherName");if(sn)sn.disabled=false;if(tn)tn.disabled=false;setValue("#teacherName",u.displayName||"");setValue("#schoolName","");setText("#googleAuthStatus","Googleアカウントで本人確認しました。学校情報を入力してください。");showView("setupView");}else{schoolRegistrationRequested=false;sessionStorage.removeItem("clubLinkSchoolRegistration");await loadRole();}}
  catch(e){schoolRegistrationRequested=false;sessionStorage.removeItem("clubLinkSchoolRegistration");roleError(e);}
}
$("#teacherEntry")?.addEventListener("click",schoolAdminLogin);
$("#clubManagerEntry")?.addEventListener("click",googleLogin);
$("#clubManagerBack")?.addEventListener("click",()=>showView("loginView"));
$("#backToLogin")?.addEventListener("click",()=>showView("loginView"));
$("#setupForm")?.addEventListener("submit",async e=>{
  e.preventDefault();
  try{
    if(!auth.currentUser||auth.currentUser.isAnonymous)throw new Error("Googleアカウントでログインしてください。");
        const schoolName=$("#schoolName").value.trim(),area=$("#schoolArea").value.trim(),teacherName=$("#teacherName").value.trim();
    if(!schoolName||!teacherName)throw new Error("学校名と管理者名を入力してください。");
    const uid=auth.currentUser.uid;
    let targetSchoolId="", schoolData, userData;
    // 既存の学校管理者プロフィールがある場合は、欠けている学校ドキュメントだけを復旧する。
    // users/{uid} は更新せず、登録済みの schoolId / schoolName をそのまま使う。
    if(profile&&profile.role==="schoolAdmin"&&profile.schoolId){
      targetSchoolId=profile.schoolId;
      const schoolRef=db.collection("schools").doc(targetSchoolId);
      const existingSchool=await schoolRef.get();
      if(existingSchool.exists){
        clubLinkStage="登録済み学校情報の確認";
        await loadRole();
        return;
      }
      const registeredName=profile.schoolName;
      if(!registeredName||!profile.email||profile.email!==auth.currentUser.email){
        throw new Error("既存の管理者情報とGoogleアカウント情報が一致しないため、学校情報を復旧できません。");
      }
      schoolData={schoolId:targetSchoolId,name:registeredName,area,teacher:profile.name||teacherName,email:auth.currentUser.email,createdBy:uid,adminUid:uid,createdAt:firebase.firestore.FieldValue.serverTimestamp(),updatedAt:firebase.firestore.FieldValue.serverTimestamp()};
      clubLinkStage="既存学校情報の復旧";
      await schoolRef.set(schoolData);
      userData=profile;
    }else{
      const newSchoolRef=db.collection("schools").doc();
      targetSchoolId=newSchoolRef.id;
      schoolData={schoolId:targetSchoolId,name:schoolName,area,teacher:teacherName,email:auth.currentUser.email||"",createdBy:uid,adminUid:uid,createdAt:firebase.firestore.FieldValue.serverTimestamp(),updatedAt:firebase.firestore.FieldValue.serverTimestamp()};
      userData={role:"schoolAdmin",schoolId:targetSchoolId,name:teacherName,schoolName,email:auth.currentUser.email||"",createdAt:firebase.firestore.FieldValue.serverTimestamp()};
      clubLinkStage="学校・管理者アカウントの作成";
      const batch=db.batch();
      batch.set(newSchoolRef,schoolData);
      batch.set(db.collection("users").doc(uid),userData);
      clubLinkStage="学校・管理者アカウントの保存";
      await batch.commit();
    }
    clubLinkStage="登録後の学校情報読み込み";
    sessionStorage.removeItem("clubLinkSchoolRegistration");
    schoolRegistrationRequested=false;
    profile=userData;
    schoolId=targetSchoolId;currentRole="schoolAdmin";user={name:profile.name||teacherName,club:(profile.schoolName||schoolData.name)+" 管理"};syncProfile();
    await loadSchool();subscribeSchoolClubs();showView("teacherView");renderAdmin("overview");
  }catch(e){roleError(e);}
});
$("#loginForm")?.addEventListener("submit",async e=>{
  e.preventDefault();
  const name=$("#userName").value.trim(),code=$("#clubJoinCode").value.trim();
  if(!name||!/^\d{12}$/.test(code)){alert("名前と12桁の参加コードを入力してください。");return;}
  try{
    if(!auth.currentUser||!auth.currentUser.isAnonymous){if(auth.currentUser)await auth.signOut();await auth.signInAnonymously();}
    const u=auth.currentUser;
    const memberSnap=await db.collection("memberAccounts").doc(u.uid).get();
    if(memberSnap.exists){
      const m=memberSnap.data(),clubSnap=await db.collection("clubs").doc(m.clubId).get();
      if(!clubSnap.exists)throw new Error("所属部活動が見つかりません。");
      activeClubId=m.clubId;user={name:m.name||name,club:clubSnap.data().name};currentRole="member";syncProfile();showView("appView");listenClub(activeClubId);render("home");return;
    }
    const appRef=db.collection("applications").doc(u.uid),appSnap=await appRef.get();
    if(appSnap.exists&&appSnap.data().status==="pending"){watchMemberApproval(u);alert("参加申請は送信済みです。顧問の承認をお待ちください。");return;}
    await submitApplication(name,code);watchMemberApproval(u);
  }catch(err){
    if(err.code==="permission-denied"){alert("参加コードを確認できません。コードまたはFirebaseルールを確認してください。");return;}
    roleError(err);
  }
});
async function submitApplication(name,code){
  const codeSnap=await db.collection("joinCodes").doc(code).get();
  if(!codeSnap.exists||!codeSnap.data().active)throw new Error("参加コードが無効です。");
  const codeData=codeSnap.data();
  await db.collection("applications").doc(auth.currentUser.uid).set({uid:auth.currentUser.uid,name,joinCode:code,clubId:codeData.clubId,schoolId:codeData.schoolId,status:"pending",createdAt:firebase.firestore.FieldValue.serverTimestamp()});
  alert("参加申請を送信しました。顧問の承認をお待ちください。");
}
function watchMemberApproval(u){
  if(memberApprovalUnsub){memberApprovalUnsub();memberApprovalUnsub=null;}
  memberApprovalUnsub=db.collection("memberAccounts").doc(u.uid).onSnapshot(s=>{if(s.exists){memberApprovalUnsub?.();memberApprovalUnsub=null;loadMemberSession(u).catch(roleError);}},roleError);
  activeUnsubs.push(memberApprovalUnsub);
}
async function loadMemberSession(u){
  const member=await db.collection("memberAccounts").doc(u.uid).get();
  if(!member.exists){showView("loginView");watchMemberApproval(u);return;}
  const m=member.data(),club=await db.collection("clubs").doc(m.clubId).get();
  if(!club.exists){showView("loginView");return;}
  activeClubId=m.clubId;currentRole="member";user={name:m.name,club:club.data().name};syncProfile();showView("appView");listenClub(activeClubId);render("home");
}
$("#avatarButton")?.addEventListener("click",()=>$("#profilePanel").classList.add("open"));
$("#closeProfile")?.addEventListener("click",()=>$("#profilePanel").classList.remove("open"));
$("#profilePanel")?.addEventListener("click",e=>{if(e.target===$("#profilePanel"))$("#profilePanel").classList.remove("open");});
$("#editProfile")?.addEventListener("click",()=>alert("表示名の変更は学校管理者または顧問に依頼してください。"));
$("#myActivity")?.addEventListener("click",()=>alert("現在の所属部活動："+user.club));
$("#logout")?.addEventListener("click",async()=>{clearListeners();profile=null;currentRole=null;user={name:"",club:""};school=null;clubManager=null;schoolId=null;activeClubId=null;$("#profilePanel").classList.remove("open");await auth.signOut();showView("loginView");syncProfile();});
$("#nav")?.addEventListener("click",e=>{const b=e.target.closest("button[data-page]");if(b)render(b.dataset.page);});
function render(page){
 currentPage=page;document.querySelectorAll("#nav button").forEach(b=>b.classList.toggle("active",b.dataset.page===page));
 const c=$("#pageContent"),title={home:"ホーム",notices:"お知らせ",schedule:"練習日程",events:"大会・イベント",forum:"フォーラム"}[page]||"ホーム";
 let h='<div class="pagehead"><div><div class="eyebrow">CLUB LINK / '+title.toUpperCase()+'</div><h1>'+title+'</h1><p>部活動に関する情報をまとめてチェック。</p></div></div>';
 const notices=window.clubNotices||[],schedules=window.clubSchedules||[],events=window.clubEvents||[];
 const cardList=(arr,type)=>arr.length?arr.map(x=>'<article class="forum-post"><div class="forum-meta"><span>'+esc(x.authorName||"顧問")+'</span><time>'+fmtDate(x.createdAt)+'</time></div><h3>'+esc(x.title)+'</h3><p>'+esc(x.body||x.details||"")+'</p></article>').join(""):'<div class="card empty">まだ登録されていません。</div>';
 if(page==="home")h+='<div class="welcome"><div><div class="date">MY CLUB · YOUR COMMUNITY</div><h2>'+esc(user.name)+'さん、おかえりなさい。</h2><p>'+esc(user.club)+'の最新情報を確認しましょう。</p></div><div class="welcome-mark">'+iconFor(user.club)+'</div></div><div class="section-title"><h2>最新のお知らせ</h2><button class="text-btn" data-jump="notices">すべて見る →</button></div>'+cardList(notices.slice(0,3))+'<div class="section-title"><h2>これからの予定</h2><button class="text-btn" data-jump="schedule">日程を見る →</button></div>'+cardList(schedules.slice(0,3));
 if(page==="notices")h+=cardList(notices);
 if(page==="schedule")h+=cardList(schedules);
 if(page==="events")h+=cardList(events);
 if(page==="forum")h+='<form class="forum-form" id="memberForumForm"><input id="memberForumTitle" maxlength="100" placeholder="投稿タイトル" required><textarea id="memberForumBody" maxlength="5000" placeholder="部活動のメンバーに共有する内容" required></textarea><button class="small-primary">投稿する</button></form>'+renderForum(user.club,false);
 c.innerHTML=h;
 const memberForum=$("#memberForumForm");if(memberForum)memberForum.addEventListener("submit",async e=>{e.preventDefault();try{await createPost(activeClubId,"forumPosts",$("#memberForumTitle").value.trim(),$("#memberForumBody").value.trim());memberForum.reset();}catch(err){roleError(err);}});
 c.querySelectorAll("[data-jump]").forEach(b=>b.addEventListener("click",()=>render(b.dataset.jump)));
}
function fmtDate(v){if(!v)return "日時未設定";const d=v.toDate?v.toDate():new Date(v);return d.toLocaleString("ja-JP");}
function renderForum(club,all){const posts=forumPosts;if(!posts.length)return '<div class="card empty">まだ投稿はありません。</div>';return posts.map(p=>'<article class="forum-post"><div class="forum-meta"><span class="forum-tag">'+esc(club||"部活動")+'</span><span>'+esc(p.authorName||"メンバー")+'</span><time>'+fmtDate(p.createdAt)+'</time></div><h3>'+esc(p.title)+'</h3><p>'+esc(p.body)+'</p></article>').join("");}
$("#dashNav")?.addEventListener("click",e=>{const b=e.target.closest("button[data-admin]");if(b)renderAdmin(b.dataset.admin);});
async function createPost(clubId,type,title,body,extra={}){
 await col(clubId,type).add({title,body,...extra,authorUid:auth.currentUser.uid,authorName:user.name,createdAt:firebase.firestore.FieldValue.serverTimestamp()});
}
function clubOptions(){return clubRecords.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.name)+'</option>').join("");}
function renderAdmin(page){
 window.schoolAdminPage=page;document.querySelectorAll("#dashNav button").forEach(b=>b.classList.toggle("active",b.dataset.admin===page));
 const c=$("#dashboardContent");let h="";
 if(page==="overview")h='<div class="stat-grid"><div class="stat"><b>'+clubRecords.length+'</b><span>登録部活動</span></div><div class="stat"><b>リアルタイム</b><span>データ同期</span></div><div class="stat"><b>'+esc(school.name)+'</b><span>登録学校</span></div></div><div class="section-title"><h2>管理メニュー</h2></div><div class="grid"><div class="card"><h3>学校情報</h3><p class="sub">'+esc(school.name)+'<br>'+esc(school.area||"所在地未設定")+'</p></div><div class="card"><h3>管理者</h3><p class="sub">'+esc(user.name)+'</p></div></div>';
 if(page==="clubs")h='<div class="admin-row"><h2>部活動管理</h2></div><form class="admin-form" id="addClubForm"><input id="newClubName" maxlength="60" placeholder="新しい部活動名" required><button class="small-primary">＋ 部活動を追加</button></form><div class="admin-list">'+clubRecords.map(x=>'<div class="admin-item"><div><strong>'+esc(x.name)+'</strong><small>'+esc(x.id)+'</small></div><span class="role-tag">登録済み</span></div>').join("")+'</div>';
 if(["notices","schedule","events"].includes(page)){const labels={notices:["お知らせ","タイトル","本文"],schedule:["練習日程","予定名","内容・集合場所"],events:["大会・イベント","大会名","会場・詳細"]},n=labels[page];h='<h2>'+n[0]+'を登録</h2><form class="admin-form" id="schoolPostForm"><select id="targetClub"><option value="all">学校全体（全ての部活動）</option>'+clubOptions()+'</select><input id="postTitle" placeholder="'+n[1]+'" maxlength="100" required><textarea id="postBody" placeholder="'+n[2]+'" maxlength="5000" required></textarea>'+(page==="schedule"||page==="events"?'<input id="postDate" type="date">':"")+'<button class="small-primary">公開する</button></form>';}
 if(page==="forum")h='<h2>学校フォーラム</h2><p class="sub">部活動ごとのフォーラムは各顧問画面から投稿します。</p>';
 if(page==="staff")h='<div class="admin-row"><h2>先生・顧問の招待</h2></div><form class="admin-form" id="inviteForm"><input id="inviteEmail" type="email" placeholder="顧問のGoogleアカウントのメールアドレス" required><select id="inviteClub" required>'+clubOptions()+'</select><button class="small-primary">顧問を招待する</button></form><p class="fine">招待したメールアドレスのGoogleアカウントだけが、選択した部活動の顧問として登録できます。</p>';
 c.innerHTML=h;
 const add=$("#addClubForm");if(add)add.addEventListener("submit",async e=>{e.preventDefault();try{const name=$("#newClubName").value.trim();if(!name)return;await db.collection("clubs").add({schoolId,name,createdAt:firebase.firestore.FieldValue.serverTimestamp()});await loadSchool();renderAdmin("clubs");}catch(err){roleError(err);}});
 const pf=$("#schoolPostForm");if(pf)pf.addEventListener("submit",async e=>{e.preventDefault();try{const target=$("#targetClub").value,ids=target==="all"?clubRecords.map(x=>x.id):[target];if(!ids.length)throw new Error("先に部活動を登録してください。");const title=$("#postTitle").value.trim(),body=$("#postBody").value.trim(),date=$("#postDate")?.value||"";await Promise.all(ids.map(id=>createPost(id,page,title,body,{date})));alert("公開しました。各部活動の画面にリアルタイムで反映されます。");pf.reset();}catch(err){roleError(err);}});
 const inv=$("#inviteForm");if(inv)inv.addEventListener("submit",async e=>{e.preventDefault();try{const email=$("#inviteEmail").value.trim(),clubId=$("#inviteClub").value,club=clubRecords.find(x=>x.id===clubId);if(!club)throw new Error("部活動を選択してください。");await db.collection("staffInvites").doc(email).set({email,schoolId,clubId,clubName:club.name,active:true,createdAt:firebase.firestore.FieldValue.serverTimestamp()});alert("顧問を招待しました。本人がGoogleログインすると権限が有効になります。");inv.reset();}catch(err){roleError(err);}});
}
$("#clubDashNav")?.addEventListener("click",e=>{const b=e.target.closest("button[data-club-admin]");if(b)renderClubAdmin(b.dataset.clubAdmin);});
function renderClubAdmin(page){
 window.clubAdminPage=page;document.querySelectorAll("#clubDashNav button").forEach(b=>b.classList.toggle("active",b.dataset.clubAdmin===page));
 const c=$("#clubDashboardContent");let h="";
 if(page==="overview")h='<div class="section-title"><h2>'+esc(clubManager.club)+' の管理</h2></div><div class="grid"><div class="card"><h3>'+esc(clubManager.club)+'</h3><p class="sub">担当部活動の情報を管理します。</p></div><div class="card"><h3>リアルタイム同期</h3><p class="sub">投稿は部員の画面に即時反映されます。</p></div></div><div class="section-title"><h2>最近の投稿</h2></div>'+renderForum(clubManager.club,false);
 if(page==="forum")h='<h2>'+esc(clubManager.club)+' のフォーラム</h2><form class="forum-form" id="clubForumForm"><input id="clubForumTitle" maxlength="100" placeholder="投稿タイトル" required><textarea id="clubForumBody" maxlength="5000" placeholder="本文" required></textarea><button class="small-primary">投稿する</button></form><div id="clubForumFeed">'+renderForum(clubManager.club,false)+'</div>';
 if(["notices","schedule","events"].includes(page)){const labels={notices:["お知らせ","タイトル","本文"],schedule:["練習日程","予定名","内容・集合場所"],events:["大会・イベント","大会名","会場・詳細"]},n=labels[page];h='<h2>'+n[0]+'を登録</h2><form class="admin-form" id="clubPostForm"><input id="clubPostTitle" maxlength="100" placeholder="'+n[1]+'" required><textarea id="clubPostBody" maxlength="5000" placeholder="'+n[2]+'" required></textarea>'+(page==="schedule"||page==="events"?'<input id="clubPostDate" type="date">':"")+'<button class="small-primary">公開する</button></form>';}
 if(page==="members")h='<div class="admin-row"><h2>参加コード</h2><button class="small-primary" id="issueCode">コードを発行</button></div><div class="card" id="codeBox">コードはまだ発行されていません。</div><div class="section-title"><h2>参加申請</h2></div><div class="admin-list">'+(clubJoinRequests.filter(x=>x.status==="pending").map(x=>'<div class="admin-item"><div><strong>'+esc(x.name)+'</strong><small>参加申請中</small></div><div><button class="small-primary" data-approve="'+x.id+'">承認</button> <button class="outline-btn" data-reject="'+x.id+'">却下</button></div></div>').join("")||'<div class="card empty">申請はありません。</div>')+'</div><div class="section-title"><h2>部員</h2></div><div class="admin-list">'+(clubMembers.map(x=>'<div class="admin-item"><strong>'+esc(x.name)+'</strong><button class="outline-btn" data-remove="'+x.id+'">部員から外す</button></div>').join("")||'<div class="card empty">部員はいません。</div>')+'</div>';
 c.innerHTML=h;
 if(page==="members"){db.collection("clubSettings").doc(activeClubId).get().then(s=>{const code=s.data()?.activeJoinCode;if(code)setText("#codeBox","現在の参加コード："+code);}).catch(roleError);}
 const ff=$("#clubForumForm");if(ff)ff.addEventListener("submit",async e=>{e.preventDefault();try{await createPost(activeClubId,"forumPosts",$("#clubForumTitle").value.trim(),$("#clubForumBody").value.trim());ff.reset();}catch(err){roleError(err);}});
 const pf=$("#clubPostForm");if(pf)pf.addEventListener("submit",async e=>{e.preventDefault();try{await createPost(activeClubId,page,$("#clubPostTitle").value.trim(),$("#clubPostBody").value.trim(),{date:$("#clubPostDate")?.value||""});pf.reset();alert("公開しました。");}catch(err){roleError(err);}});
 const issue=$("#issueCode");if(issue)issue.addEventListener("click",async()=>{try{const code=String(Math.floor(100000000000+Math.random()*900000000000));const settingsRef=db.collection("clubSettings").doc(activeClubId),settingsSnap=await settingsRef.get(),old=settingsSnap.data()?.activeJoinCode;if(old)await db.collection("joinCodes").doc(old).update({active:false});await db.collection("joinCodes").doc(code).set({code,clubId:activeClubId,schoolId,active:true,createdAt:firebase.firestore.FieldValue.serverTimestamp()});await settingsRef.set({clubId:activeClubId,schoolId,activeJoinCode:code,updatedAt:firebase.firestore.FieldValue.serverTimestamp()},{merge:true});setText("#codeBox","参加コード："+code+"（部員に共有してください）");}catch(err){roleError(err);}});
 c.querySelectorAll("[data-approve]").forEach(b=>b.addEventListener("click",async()=>{try{const id=b.dataset.approve,appRef=db.collection("applications").doc(id),app=await appRef.get();if(!app.exists)return;const d=app.data();await db.runTransaction(async tx=>{tx.update(appRef,{status:"approved",reviewedAt:firebase.firestore.FieldValue.serverTimestamp(),reviewedBy:auth.currentUser.uid});tx.set(col(activeClubId,"members").doc(id),{uid:id,name:d.name,status:"active",createdAt:firebase.firestore.FieldValue.serverTimestamp()});tx.set(db.collection("memberAccounts").doc(id),{uid:id,name:d.name,clubId:activeClubId,schoolId,status:"active",createdAt:firebase.firestore.FieldValue.serverTimestamp()});});}catch(err){roleError(err);}}));
 c.querySelectorAll("[data-reject]").forEach(b=>b.addEventListener("click",async()=>{try{await db.collection("applications").doc(b.dataset.reject).update({status:"rejected",reviewedAt:firebase.firestore.FieldValue.serverTimestamp(),reviewedBy:auth.currentUser.uid});}catch(err){roleError(err);}}));
 c.querySelectorAll("[data-remove]").forEach(b=>b.addEventListener("click",async()=>{try{await db.runTransaction(async tx=>{tx.delete(col(activeClubId,"members").doc(b.dataset.remove));tx.delete(db.collection("memberAccounts").doc(b.dataset.remove));});}catch(err){roleError(err);}}));
}
function subscribeSchoolClubs(){
  const unsub=db.collection("clubs").where("schoolId","==",schoolId).onSnapshot(snap=>{clubRecords=snap.docs.map(d=>({id:d.id,...d.data()}));schoolClubs=clubRecords.map(x=>x.name);if(currentRole==="schoolAdmin")renderAdmin(window.schoolAdminPage||"overview");},roleError);
  activeUnsubs.push(unsub);
}
auth.onAuthStateChanged(async ()=>{
  try{
    await authPersistenceReady;
    const u=auth.currentUser;
    if(!u){showView("loginView");syncProfile();return;}
    if(u.isAnonymous){await loadMemberSession(u);return;}
    if(new URLSearchParams(location.search).get("setup")==="1"){
      const setupUser=await db.collection("users").doc(u.uid).get();
      profile=setupUser.exists?setupUser.data():null;
      const recovering=!!(profile&&profile.role==="schoolAdmin"&&profile.schoolId);
      const schoolNameInput=$("#schoolName"),teacherNameInput=$("#teacherName");
      if(schoolNameInput)schoolNameInput.disabled=recovering;
      if(teacherNameInput)teacherNameInput.disabled=recovering;
      setValue("#teacherName",(profile&&profile.name)||u.displayName||"");
      setValue("#schoolName",(profile&&profile.schoolName)||"");
      setText("#googleAuthStatus",recovering
        ?"既存の学校管理者情報を確認しました。登録済みの学校名・管理者名で学校情報を復旧します。所在地のみ変更できます。"
        :"Googleアカウントを確認しました。学校情報を登録してください。");
      showView("setupView");
      return;
    }
    if(schoolRegistrationRequested||sessionStorage.getItem("clubLinkSchoolRegistration")==="1"){
      const existing=await db.collection("users").doc(u.uid).get();
      if(!existing.exists){profile=null;const sn=$("#schoolName"),tn=$("#teacherName");if(sn)sn.disabled=false;if(tn)tn.disabled=false;setValue("#teacherName",u.displayName||"");setValue("#schoolName","");setText("#googleAuthStatus","Googleアカウントで本人確認しました。学校情報を入力してください。");showView("setupView");return;}
      sessionStorage.removeItem("clubLinkSchoolRegistration");
    }
    await loadRole();
  }catch(e){roleError(e);}
});

