# CLUB LINK — Firebase 初期設定

CLUB LINK は GitHub Pages と Firebase Authentication / Cloud Firestore を使用します。
お知らせ・練習日程・大会・フォーラムは Firestore のリアルタイム購読で同期する構成です。

## 1. Authentication

Firebase Console → Authentication → Sign-in method で次を有効にします。

- Google（学校管理者・顧問）
- 匿名（部員）

承認済みドメインに `tlexjapan.github.io` を登録します。

## 2. Firestore

Firebase Console → Firestore Database → ルール に、リポジトリの `firestore.rules` を貼り付けて公開します。

## 3. 学校登録について（重要）

Firebase の Googleログインは無料プランで利用できます。ただし、ログインできたことと学校管理者の権限を与えることは別です。

ブラウザ側だけで新規ユーザーに `schoolAdmin` 権限を自由に書かせると、誰でも他校の管理者になれてしまいます。そのため、学校管理者の新規登録は、信頼できるサーバー側の確認処理を組み込むまで停止しています。現在の画面からログインしただけで管理者権限が付くことはありません。

**Cloud Functions / Blaze プランへの切り替えは不要です。** 有料機能を前提にしない外部の無料サーバー処理を採用する場合は、その無料枠・制限・セキュリティを確認したうえで別途設定します。Cloud Functions をデプロイしないでください。

## 4. 既存の学校管理者・顧問

既に Firestore の `users/{uid}` に正しい権限情報があるアカウントは、Googleログインで管理画面に入ります。顧問は学校管理者が登録した招待メールアドレスと同じGoogleアカウントでログインします。

## 5. 部員の参加

1. 顧問が部活動管理画面で12桁の参加コードを発行します。
2. 部員は名前と参加コードで申請します。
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
