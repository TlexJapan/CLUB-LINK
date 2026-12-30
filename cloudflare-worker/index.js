const PROJECT_ID = "club-1d05e";
const ALLOWED_ORIGIN = "https://tlexjapan.github.io";
const FIREBASE_ISSUER = "https://securetoken.google.com/" + PROJECT_ID;
const CERT_URL = "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const FIRESTORE_URL = "https://firestore.googleapis.com/v1/projects/" + PROJECT_ID + "/databases/(default)/documents:commit";

function json(data, status = 200, origin = ALLOWED_ORIGIN) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "access-control-allow-origin": origin,
      "access-control-allow-methods": "POST, OPTIONS",
      "access-control-allow-headers": "authorization, content-type",
      "vary": "Origin"
    }
  });
}
function decodeBase64Url(value) {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((value.length + 3) % 4);
  return Uint8Array.from(atob(padded), c => c.charCodeAt(0));
}
function decodeJsonPart(value) {
  return JSON.parse(new TextDecoder().decode(decodeBase64Url(value)));
}
async function verifyFirebaseToken(token) {
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("ログイン情報が正しくありません。");
  const header = decodeJsonPart(parts[0]);
  const payload = decodeJsonPart(parts[1]);
  if (header.alg !== "RS256" || !header.kid) throw new Error("ログイン情報が正しくありません。");
  const now = Math.floor(Date.now() / 1000);
  if (payload.aud !== PROJECT_ID || payload.iss !== FIREBASE_ISSUER ||
      typeof payload.sub !== "string" || !payload.sub ||
      !payload.exp || payload.exp <= now || !payload.iat || payload.iat > now + 300 ||
      !payload.auth_time || payload.auth_time > now + 300 ||
      payload.firebase?.sign_in_provider !== "google.com" ||
      payload.email_verified !== true || typeof payload.email !== "string") {
    throw new Error("確認済みのGoogleアカウントでログインしてください。");
  }
  const certResponse = await fetch(CERT_URL);
  if (!certResponse.ok) throw new Error("認証情報を確認できませんでした。");
  const certs = await certResponse.json();
  const pem = certs[header.kid];
  if (!pem) throw new Error("ログイン情報の有効期限を確認できません。");
  const b64 = pem.replace(/-----BEGIN CERTIFICATE-----|-----END CERTIFICATE-----|\\s/g, "");
  const der = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  const cert = await crypto.subtle.importKey("spki", der, {name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"}, false, ["verify"]).catch(async()=>{
    // X.509 certificates are parsed below to extract their SubjectPublicKeyInfo.
    return await importCertificatePublicKey(der);
  });
  const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", cert, decodeBase64Url(parts[2]), new TextEncoder().encode(parts[0]+"."+parts[1]));
  if (!valid) throw new Error("Googleログインの署名を確認できませんでした。");
  return payload;
}
async function importCertificatePublicKey(der) {
  const b64 = btoa(String.fromCharCode(...der));
  const pem = "-----BEGIN CERTIFICATE-----\\n" + b64.match(/.{1,64}/g).join("\\n") + "\\n-----END CERTIFICATE-----";
  const certBytes = Uint8Array.from(atob(pem.replace(/-----[^-]+-----|\\s/g,"")), c=>c.charCodeAt(0));
  // Cloudflare's WebCrypto accepts SPKI, not X.509; use the certificate's public-key section.
  const spki = extractSpki(certBytes);
  return crypto.subtle.importKey("spki", spki, {name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"}, false, ["verify"]);
}
function extractSpki(cert) {
  // Minimal DER parser: locate TBSCertificate, skip version/serial/signature/issuer/validity/subject,
  // then return the SubjectPublicKeyInfo sequence intact.
  let p=0;
  const readLen=()=>{let n=cert[p++];if(n<128)return n;const c=n&127;n=0;for(let i=0;i<c;i++)n=n*256+cert[p++];return n;};
  const readTlv=()=>{const start=p;const tag=cert[p++];const len=readLen();const value=p;p+=len;return {start,tag,len,value,end:p};};
  const outer=readTlv(); if(outer.tag!==0x30)throw new Error("証明書形式が不正です。");
  const tbs=readTlv(); if(tbs.tag!==0x30)throw new Error("証明書形式が不正です。");
  p=tbs.value;
  if(cert[p]===0xa0){readTlv();}
  readTlv();readTlv();readTlv();readTlv();readTlv();
  const spki=readTlv(); if(spki.tag!==0x30)throw new Error("公開鍵を読み取れません。");
  return cert.slice(spki.start,spki.end);
}
function pemToBytes(pem) {
  const b64=pem.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\\s/g,"");
  return Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
}
async function googleAccessToken(env) {
  if(!env.SERVICE_ACCOUNT_EMAIL || !env.SERVICE_ACCOUNT_PRIVATE_KEY) throw new Error("サーバー設定が未完了です。");
  const now=Math.floor(Date.now()/1000);
  const enc=new TextEncoder();
  const b64url=(bytes)=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/=/g,"").replace(/\\+/g,"-").replace(/\\//g,"_");
  const head=b64url(enc.encode(JSON.stringify({alg:"RS256",typ:"JWT"})));
  const claim=b64url(enc.encode(JSON.stringify({iss:env.SERVICE_ACCOUNT_EMAIL,scope:"https://www.googleapis.com/auth/datastore",aud:TOKEN_URL,iat:now,exp:now+3600})));
  const unsigned=head+"."+claim;
  const key=await crypto.subtle.importKey("pkcs8",pemToBytes(env.SERVICE_ACCOUNT_PRIVATE_KEY),{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["sign"]);
  const sig=await crypto.subtle.sign("RSASSA-PKCS1-v1_5",key,enc.encode(unsigned));
  const assertion=unsigned+"."+b64url(sig);
  const response=await fetch(TOKEN_URL,{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion})});
  const data=await response.json();
  if(!response.ok || !data.access_token) throw new Error("Firestoreへの接続認証に失敗しました。");
  return data.access_token;
}
export default {
  async fetch(request, env) {
    const origin=request.headers.get("Origin") || "";
    if(request.method==="OPTIONS") return new Response(null,{status:204,headers:{"access-control-allow-origin":ALLOWED_ORIGIN,"access-control-allow-methods":"POST, OPTIONS","access-control-allow-headers":"authorization, content-type","vary":"Origin"}});
    if(origin!==ALLOWED_ORIGIN) return json({error:"許可されていない接続元です。"},403);
    if(request.method!=="POST" || new URL(request.url).pathname!=="/register-school") return json({error:"Not found"},404);
    try {
      const auth=request.headers.get("Authorization") || "";
      if(!auth.startsWith("Bearer ")) return json({error:"Googleログインが必要です。"},401);
      const identity=await verifyFirebaseToken(auth.slice(7));
      const body=await request.json();
      const schoolName=String(body.schoolName||"").trim();
      const area=String(body.area||"").trim();
      const teacherName=String(body.teacherName||"").trim();
      if(!schoolName || schoolName.length>60 || !teacherName || teacherName.length>24 || area.length>50) return json({error:"学校名・管理者名・所在地を確認してください。"},400);
      const schoolId=crypto.randomUUID();
      const uid=identity.sub;
      const accessToken=await googleAccessToken(env);
      const fsString=(value)=>({stringValue:value});
      const writes=[
        {update:{name:"projects/"+PROJECT_ID+"/databases/(default)/documents/schools/"+schoolId,fields:{schoolId:fsString(schoolId),name:fsString(schoolName),area:fsString(area),teacher:fsString(teacherName),email:fsString(identity.email)}},updateTransforms:[{fieldPath:"createdAt",setToServerValue:"REQUEST_TIME"},{fieldPath:"updatedAt",setToServerValue:"REQUEST_TIME"}],currentDocument:{exists:false}},
        {update:{name:"projects/"+PROJECT_ID+"/databases/(default)/documents/users/"+uid,fields:{role:fsString("schoolAdmin"),schoolId:fsString(schoolId),name:fsString(teacherName),schoolName:fsString(schoolName),email:fsString(identity.email)}},updateTransforms:[{fieldPath:"createdAt",setToServerValue:"REQUEST_TIME"}],currentDocument:{exists:false}}
      ];
      const result=await fetch(FIRESTORE_URL,{method:"POST",headers:{authorization:"Bearer "+accessToken,"content-type":"application/json"},body:JSON.stringify({writes})});
      const resultBody=await result.json().catch(()=>({}));
      if(!result.ok) {
        if(result.status===409 || result.status===400) return json({error:"このGoogleアカウントは既に登録済みか、登録内容を確認できません。"},409);
        return json({error:"学校を登録できませんでした。Firebase側の権限設定を確認してください。"},500);
      }
      return json({schoolId,schoolName,teacherName},200);
    } catch(error) {
      return json({error:error.message || "登録に失敗しました。"},400);
    }
  }
};
