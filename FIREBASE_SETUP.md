# CLUB LINK — Firebase 初期設定

このリポジトリの `index.html` は Firebase Authentication と Cloud Firestore を使用します。
投稿・申請・承認はFirestoreに保存され、`onSnapshot()` で各端末へリアルタイム反映されます。

## 1. Authentication

Firebase Console → Authentication → Sign-in method で次を有効にします。

- Google
- 匿名

承認済みドメインに `tlexjapan.github.io` を登録します。

## 2. 学校管理者の新規登録（各学校が自分で行う）

学校管理者はトップページの「学校管理者・学校登録」からGoogleログインし、学校名・所在地・管理者名を登録します。
登録処理は Cloud Functions の `registerSchool` が行い、学校IDと `schoolAdmin` 権限をサーバー側で作成します。利用者がFirestoreを直接編集する必要はありません。

## 3. Cloud Functions のデプロイ（プロジェクト管理者が初回のみ実施）

Cloud Functionsを利用するため、FirebaseプロジェクトをBlaze（従量課金）プランに切り替え、課金アカウントをリンクする必要があります。無料枠を超えた利用には料金が発生する場合があります。

Firebase CLIを使えるPCで、リポジトリを取得して次を実行します。

```bash
npm install -g firebase-tools
firebase login
firebase use club-1d05e
cd functions
npm install
cd ..
firebase deploy --only functions:registerSchool
```

このデプロイはサービス側で一度行えばよく、他校が登録するたびに管理者が作業する必要はありません。

## 4. Firestoreルールを公開

リポジトリ内の `firestore.rules` の内容をすべてコピーし、
Firebase Console → Firestore Database → ルール に貼り付けて公開します。

このルールでは、管理者・顧問・承認済み部員の権限を分離しています。
クライアントから自分の管理者権限や所属部活動を作ることはできません。

## 5. 学校の登録

1. [CLUB LINK](https://tlexjapan.github.io/CLUB-LINK/) を開きます。
2. 「学校管理者・学校登録」から、手順2で登録したGoogleアカウントでログインします。
3. 学校情報を登録します。
4. 「部活動管理」から部活動を追加します。

## 6. 顧問の招待

学校管理画面 →「先生・顧問」から、顧問のGoogleアカウントのメールアドレスと担当部活動を指定して招待します。
顧問本人が同じGoogleアカウントでログインすると、担当部活動だけを管理できるようになります。

## 7. 部員の参加

1. 顧問が部活動管理 → 部員管理で参加コードを発行します。
2. 部員は名前と12桁の参加コードで申請します。
3. 顧問が承認すると、部員画面が自動で有効になります。

参加コードはFirestore上で直接一覧取得できず、12桁のコードを指定した単一ドキュメント取得だけが許可されています。再発行すると前のコードは無効になります。

## Firestoreデータ構造

- `users/{uid}` — 学校管理者・顧問の権限
- `schools/{schoolId}` — 学校情報
- `clubs/{clubId}` — 部活動
- `clubs/{clubId}/notices/{postId}` — お知らせ
- `clubs/{clubId}/schedules/{postId}` — 練習日程
- `clubs/{clubId}/events/{postId}` — 大会・イベント
- `clubs/{clubId}/forumPosts/{postId}` — フォーラム投稿
- `clubs/{clubId}/members/{uid}` — 承認済み部員
- `joinCodes/{12桁コード}` — 非公開の参加コード
- `applications/{uid}` — 部員の参加申請
- `memberAccounts/{uid}` — 承認後の部員アカウント
- `staffInvites/{email}` — 顧問招待

## 注意

Firebase Consoleで最初の管理者UIDを登録する工程は省略できません。これは安全性のための初期プロビジョニングです。
