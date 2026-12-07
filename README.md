# Call Web v0.2.0

Ablyをシグナリング、WebRTCを音声・映像のP2P通信に使う、ブラウザ向け1対1通話の試作です。

> **重要:** この版は個人間テスト用です。Ably/GASの実アカウントを使った動作確認と、iPad・Android・PCの実機通話確認はまだ行っていません。TURNを使わないため、ネットワークによっては接続できません。

## 1. システム構成

| 部分 | 役割 |
|---|---|
| GitHub Pages | HTML/CSS/JavaScriptの配信 |
| Ably | Presence、Offer/Answer、ICE候補の交換 |
| Google Apps Script (GAS) | Ablyの短時間トークンを発行 |
| WebRTC | 音声・映像を端末間で直接送受信 |
| STUN | 接続候補の発見 |
| TURN | **未使用**。直接接続できない場合は通話不可 |

音声・映像データはGASやAblyを通りません。Google Sheetsもこの版では使いません。

## 2. Ablyのセットアップ

### 2-1. Ablyアプリを作成

1. https://ably.com/ を開き、アカウントを作成またはログインします。
2. Dashboardで **Create app** を選びます。
3. アプリ名を `call-web` にして作成します。
4. 作成したアプリを開き、**API Keys** を開きます。
5. API Keyを作成します。例：`call-web-server`。
6. キーの値をコピーします。形式は次のような1行です。

```text
APP_ID.KEY_ID:SECRET
```

### 2-2. 権限

API Key側でCapabilityを設定できる場合は、対象チャンネルを `call:*` とし、必要な権限を次の3つに絞ります。

- `publish`
- `subscribe`
- `presence`

`*`（すべてのチャンネル・操作）を無制限に付けないでください。GASが発行するトークンでは、さらに `call:ルームID` のみに権限を限定します。

### 2-3. APIキーの取り扱い

- APIキー全体をGitHubへコミットしない。
- `app.js`、HTML、README、スクリーンショットに貼らない。
- 次のGAS Script Propertiesにだけ保存する。
- Ablyの秘密値を他人に送らない。漏えいした場合はAbly Dashboardでキーを失効・再発行する。

公式資料：
- Token Request仕様: https://ably.com/docs/api/token-request-spec
- REST API認証: https://ably.com/docs/api/rest-api

## 3. GASのセットアップ

### 3-1. プロジェクトを作る

1. https://script.google.com/ を開き、Googleアカウントでログインします。
2. **新しいプロジェクト**を作成します。
3. 左側の `コード.gs` を開きます。
4. 最初から入っているサンプルをすべて削除します。
5. このリポジトリの `gas/Code.gs` を開き、全文をコピーしてGASの `コード.gs` に貼り付けます。
6. 保存します（Ctrl+S、または保存アイコン）。

### 3-2. AblyキーをScript Propertiesに登録

1. GAS画面左側の歯車 **プロジェクトの設定** を開きます。
2. **スクリプト プロパティ** までスクロールします。
3. **スクリプト プロパティを追加** を押します。
4. 次のように入力します。

| 欄 | 値 |
|---|---|
| プロパティ | `ABLY_API_KEY` |
| 値 | Ablyからコピーした `APP_ID.KEY_ID:SECRET` 全体 |

5. 保存します。
6. キーをCode.gsに直書きしてはいけません。

### 3-3. ウェブアプリとしてデプロイ

1. GAS画面右上の **デプロイ** → **新しいデプロイ** を選びます。
2. 「種類の選択」の歯車／選択メニューから **ウェブアプリ** を選びます。
3. 次の設定にします。

| 設定 | 値 |
|---|---|
| 説明 | Call Web token endpoint |
| 次のユーザーとして実行 | **自分** |
| アクセスできるユーザー | **全員**（匿名ユーザーを含む公開アクセス） |

4. **デプロイ** を押します。
5. 初回はGoogleの認証画面が出ます。表示された権限を確認して許可します。
6. 表示された **ウェブアプリ URL** をコピーします。
7. URLの末尾が `/exec` であることを確認します。`/dev` はエディタ権限のあるユーザー向けテストURLなので使いません。

組織アカウントの管理ポリシーによって「全員」が選べない場合、この方式のままでは外部ユーザーが接続できません。管理者の許可が必要です。

### 3-4. GAS更新時

1. **デプロイ** → **デプロイを管理**。
2. 対象デプロイの編集アイコンを押す。
3. バージョンで **新バージョン** を選ぶ。
4. **デプロイ**。
5. 同じデプロイの更新なら、通常は既存の `/exec` URLを引き続き使います。

公式資料: https://developers.google.com/apps-script/guides/web

## 4. GAS URLをWebアプリに設定

1. GitHubで `app.js` を開き、編集します。
2. ファイル先頭の `CONFIG` を探します。
3. `gasUrl` をGASの `/exec` URLに変更します。

```js
gasUrl: "https://script.google.com/macros/s/ここにデプロイID/exec",
```

4. **Commit changes** で保存します。
5. AblyのAPIキーや秘密値は絶対に貼り付けないでください。

## 5. GitHub Pagesで公開

このリポジトリにはPages用GitHub Actionsワークフローを追加しています。

1. https://github.com/a09848281-prog/test を開きます。
2. **Settings** → **Pages** を開きます。
3. **Build and deployment** の Source を **GitHub Actions** にします。
4. **Actions** タブを開き、`Deploy GitHub Pages` ワークフローが実行されるのを待ちます。初回は **Run workflow** が表示されていれば手動実行します。
5. 成功後、Settings → Pagesに表示される公開URLを開きます。通常のURL形式は `https://a09848281-prog.github.io/test/` です。
6. HTMLを変更した後はmainへのコミットで自動再公開されます。

GitHub Pagesの初回有効化や組織ポリシーによっては、SettingsでSourceを選ぶ操作が必要です。Actionsが成功する前に公開完了とは判断しないでください。

## 6. 2台で通話する

1. 2台ともPagesの同じHTTPS URLを開きます。
2. 12〜40文字のルームIDを決めます。**24文字以上のランダム文字列**を推奨します。
3. ルームIDを相手にだけ安全に伝えます。
4. 両方の端末で同じIDを入力し **参加**。
5. 片方で **音声で発信** または **ビデオで発信**。
6. 相手側に着信画面が出たら **応答**。
7. 終了するときは **通話終了** または **退出**。

## 7. セキュリティと制約

- GASのトークン発行URLは公開されます。ルームIDを知る人はそのルーム用トークンを要求できるため、ルームIDは秘密の招待コードとして扱ってください。
- GASの3秒レート制限はclientId単位の簡易対策です。clientIdを変えれば回避できるため、強固なDoS対策・認証ではありません。
- 2人制限はUI側の制御が中心で、サーバー側で厳密に強制していません。
- 本番公開前には、Cloudflare Worker等でユーザー認証、参加承認、IP単位のレート制限、ルーム管理を追加してください。
- TURNは未設定です。CGNAT、対称NAT、UDP制限、学校・企業ネットワーク等では直接接続できず、通話に失敗する場合があります。Ablyは音声・映像を中継しません。
- iOS Safari/Android Chrome/PCの実機確認は未完了です。重要な通話・監視・緊急用途には使用しないでください。

## 8. バグレビューとテスト

- `tests/20-bug-review.md`: 前版のソースレビューで見つけた20件と対応・残課題
- `tests/60-checks.md`: 静的・実機テストのチェックリスト
- 構文チェックやID照合の結果と、実機での通話成功は別物です。実機で試していない項目を合格扱いにしないでください。
