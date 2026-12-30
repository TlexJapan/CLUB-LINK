# CLUB LINK — Firebase / 無料サーバー設定

CLUB LINK は GitHub Pages と Firebase Authentication / Cloud Firestore を使用します。学校管理者の新規登録だけは、権限を安全に付与するため Cloudflare Worker を経由します。

## 1. Firebase Authentication

Firebase Console → Authentication → Sign-in method で次を有効にします。

- Google（学校管理者・顧問）
- 匿名（部員）

承認済みドメインに `tlexjapan.github.io` を登録します。

## 2. Firestore

Firebase Console → Firestore Database → ルール に、リポジトリの `firestore.rules` を貼り付けて公開します。

## 3. 学校登録サーバー（Cloudflare Workers Free）

FirebaseのGoogleログインは無料プランで利用できます。ただし、ブラウザだけで新規ユーザーに管理者権限を書かせると、誰でも管理者になれてしまいます。学校登録だけをCloudflare Workerで処理します。Workersには無料枠と利用上限があります。

### Workerを作成

1. Cloudflareにログインし、「Workers & Pages」→「Create」→「Create Worker」を選択します。
2. Worker名を `club-link-school-register` などにして作成・デプロイします。
3. 作成したWorkerの「Edit code」を開き、GitHubリポジトリの `cloudflare-worker/index.js` の内容をすべて貼り付けて保存・デプロイします。
4. Workerの「Settings」→「Variables and Secrets」で、次の2つをSecretとして登録します。
   - `SERVICE_ACCOUNT_EMAIL`：FirebaseサービスアカウントJSONの `client_email`
   - `SERVICE_ACCOUNT_PRIVATE_KEY`：同じJSONの `private_key`

### Firebaseサービスアカウント

1. Firebase Console → プロジェクトの設定 → サービスアカウントでサービスアカウント情報を確認します。
2. サービスアカウントにFirestoreへの書き込み権限を付与します（Cloud Datastore User等、必要最小限の権限に限定）。
3. 秘密鍵JSONはGitHubやチャットに貼らないでください。CloudflareのSecret欄だけに登録し、第三者と共有しないでください。鍵の発行・権限設定は、必要なら保護者など信頼できる大人と一緒に行ってください。

### GitHub PagesとWorkerを接続

Workerの公開URL（例：`https://club-link-school-register.<アカウント名>.workers.dev`）を確認します。`index.html` の `SCHOOL_REGISTRATION_API` にそのURLを設定してGitHubへ反映します。URLの末尾に `/register-school` は付けません。

## 4. 学校登録

1. [CLUB LINK](https://tlexjapan.github.io/CLUB-LINK/) を開きます。
2. 「学校管理者・学校登録」からGoogleログインします。
3. 学校名・所在地・管理者名を入力して登録します。
4. 「部活動管理」から部活動を追加します。

同じGoogleアカウントで複数の学校を新規登録することはできません。既存の学校管理者アカウントは通常のGoogleログインで管理画面に入ります。

## 5. 顧問の招待

学校管理画面 →「先生・顧問」から、顧問のGoogleアカウントのメールアドレスと担当部活動を指定して招待します。顧問本人が同じGoogleアカウントでログインすると、担当部活動だけを管理できます。

## 6. 部員の参加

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

Cloud Functions / Blazeプランは使用しません。Cloudflare Workerの無料枠を超えると一時的に登録できなくなる可能性があります。