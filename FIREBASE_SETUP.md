# CLUB LINK — Firebase 設定

CLUB LINK は GitHub Pages と Firebase Authentication / Cloud Firestore だけで動作します。Cloud Functions、Cloudflare Worker、Blazeプランは使用しません。

## 1. Firebase Authentication

Firebase Console → Authentication → Sign-in method で次を有効にします。

- Google（学校管理者・顧問）
- 匿名（部員）

承認済みドメインに `tlexjapan.github.io` を登録します。

## 2. Firestore

Firebase Console → Firestore Database → ルール に、リポジトリの `firestore.rules` の内容を貼り付けて「公開」します。

学校登録時は、ブラウザから学校情報と最初の管理者情報を1回のFirestoreバッチで作成します。ルール側でGoogleログイン、作成者UID、学校と管理者アカウントの対応を同時に検証します。新しい学校は誰でも作成でき、作成したGoogleアカウントがその学校の最初の管理者になります。既存の学校を別の人が自分の学校として登録することはできません。

## 3. 学校登録

1. [CLUB LINK](https://tlexjapan.github.io/CLUB-LINK/) を開きます。
2. 「学校管理者・学校登録」からGoogleログインします。
3. 学校名・所在地・管理者名を入力して登録します。
4. 「部活動管理」から部活動を追加します。

## 4. 顧問の招待

学校管理画面 →「先生・顧問」から、顧問のGoogleアカウントのメールアドレスと担当部活動を指定して招待します。顧問本人が同じGoogleアカウントでログインすると、担当部活動だけを管理できます。

## 5. 部員の参加

1. 顧問が部活動管理 → 部員管理で12桁の参加コードを発行します。
2. 部員は名前と12桁のコードで申請します。
3. 顧問が承認すると、部員画面が有効になります。

## Firestore データ構造

- `users/{uid}` — 学校管理者・顧問の権限
- `schools/{schoolId}` — 学校情報
- `clubs/{clubId}` — 部活動
- `clubs/{clubId}/notices/{postId}` — お知らせ
- `clubs/{clubId}/schedules/{postId}` — 練習日程
- `clubs/{clubId}/events/{postId}` — 大会・イベント
- `clubs/{clubId}/forumPosts/{postId}` — フォーラム投稿
- `clubs/{clubId}/members/{uid}` — 承認済み部員
- `joinCodes/{12桁コード}` — 参加コード
- `applications/{uid}` — 部員の参加申請
- `memberAccounts/{uid}` — 承認後の部員アカウント
- `staffInvites/{email}` — 顧問招待

## 注意

学校登録に外部サーバーやサービスアカウント鍵は不要です。Firebase Authentication と Cloud Firestore の無料枠内で利用できます（利用量が各サービスの無料枠を超えた場合は別です）。
