# CLUB LINK — Firebase 初期設定

このリポジトリの `index.html` は Firebase Authentication と Cloud Firestore を使用します。
投稿・申請・承認はFirestoreに保存され、`onSnapshot()` で各端末へリアルタイム反映されます。

## 1. Authentication

Firebase Console → Authentication → Sign-in method で次を有効にします。

- Google
- 匿名

承認済みドメインに `tlexjapan.github.io` を登録します。

## 2. 最初の学校管理者を登録する（初回のみ）

管理者を誰でも自己登録できるようにすると、第三者が他校の管理者になれてしまいます。
そのため、最初の学校管理者だけはFirebase Consoleから手動で権限を付与します。

1. Authentication → Users で、学校管理者として使うGoogleアカウントで一度ログインします。
2. そのユーザーの **UID** をコピーします。
3. Firestore Database → データ でコレクション `users` を作成します。
4. ドキュメントIDをコピーしたUIDにして、次のフィールドを登録します。

| フィールド | 型 | 値の例 |
|---|---|---|
| role | string | schoolAdmin |
| schoolId | string | school-001 |
| name | string | 山田先生 |
| schoolName | string | 〇〇中学校 |

`schoolId` は学校ごとに一意の文字列にします。あとで変更しないでください。

## 3. Firestoreルールを公開

リポジトリ内の `firestore.rules` の内容をすべてコピーし、
Firebase Console → Firestore Database → ルール に貼り付けて公開します。

このルールでは、管理者・顧問・承認済み部員の権限を分離しています。
クライアントから自分の管理者権限や所属部活動を作ることはできません。

## 4. 学校の登録

1. [CLUB LINK](https://tlexjapan.github.io/CLUB-LINK/) を開きます。
2. 「学校管理者・学校登録」から、手順2で登録したGoogleアカウントでログインします。
3. 学校情報を登録します。
4. 「部活動管理」から部活動を追加します。

## 5. 顧問の招待

学校管理画面 →「先生・顧問」から、顧問のGoogleアカウントのメールアドレスと担当部活動を指定して招待します。
顧問本人が同じGoogleアカウントでログインすると、担当部活動だけを管理できるようになります。

## 6. 部員の参加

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
- `clubs/{clubId}/applications/{uid}` — 部活動内の参加申請ではなく、旧形式用。現在の申請は下記のトップレベルを使用
- `clubs/{clubId}/members/{uid}` — 承認済み部員
- `joinCodes/{12桁コード}` — 非公開の参加コード
- `applications/{uid}` — 部員の参加申請
- `memberAccounts/{uid}` — 承認後の部員アカウント
- `staffInvites/{email}` — 顧問招待

## 注意

Firebase Consoleで最初の管理者UIDを登録する工程は省略できません。これは安全性のための初期プロビジョニングです。
