const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");

initializeApp();
const db = getFirestore();

exports.registerSchool = onCall({ region: "us-central1" }, async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Googleアカウントでログインしてください。");
  }

  const provider = request.auth.token.firebase?.sign_in_provider;
  if (provider !== "google.com" || request.auth.token.email_verified !== true) {
    throw new HttpsError("permission-denied", "確認済みのGoogleアカウントが必要です。");
  }

  const uid = request.auth.uid;
  const email = request.auth.token.email;
  const name = String(request.data?.teacherName || request.auth.token.name || "").trim();
  const schoolName = String(request.data?.schoolName || "").trim();
  const area = String(request.data?.area || "").trim();

  if (!schoolName || schoolName.length > 60 || !name || name.length > 24 || area.length > 50) {
    throw new HttpsError("invalid-argument", "学校名・管理者名・所在地を確認してください。");
  }

  const userRef = db.collection("users").doc(uid);
  const schoolRef = db.collection("schools").doc();

  await db.runTransaction(async (tx) => {
    const existing = await tx.get(userRef);
    if (existing.exists) {
      throw new HttpsError("already-exists", "このGoogleアカウントはすでに登録されています。");
    }

    tx.create(schoolRef, {
      schoolId: schoolRef.id,
      name: schoolName,
      area,
      teacher: name,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    });

    tx.create(userRef, {
      role: "schoolAdmin",
      schoolId: schoolRef.id,
      name,
      schoolName,
      email,
      createdAt: FieldValue.serverTimestamp()
    });
  });

  return { schoolId: schoolRef.id, schoolName, teacherName: name };
});
