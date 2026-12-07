# Call Web v0.3.0

Ably Pub/Sub JavaScript device SDK v3（MAU料金アカウント対応）を使い、Ablyをシグナリング、WebRTCを音声・映像のP2P通信に使うブラウザ向け1対1通話の試作です。

> **重要:** SDK v3へのソース移行版です。Ably/GASの実アカウントを使った接続と、iPad・Android・PCの実機通話はまだ未確認です。TURNを使わないため、ネットワークによっては通話できません。

## 構成
- GitHub Pages: HTML/CSS/JavaScript配信
- Ably Pub/Sub v3 device SDK: PresenceとOffer/Answer/ICE/Hangup/Rejectの交換
- GAS: Ablyトークン発行（APIキーはScript Properties）
- WebRTC: 音声・映像の端末間通信
- STUN: 接続候補の発見
- TURN: 未使用。直接接続できない場合は通話不可

音声・映像データはAbly/GASを通りません。Google Sheetsも使いません。

## Ablyセットアップ
1. https://ably.com/ でアプリを作成。
2. API Keysでキーを作成。
3. Capabilityを設定できる場合は `call:*` に `publish` / `subscribe` / `presence` のみ許可。
4. APIキー全体（`APP_ID.KEY_ID:SECRET`）をGASのScript Properties `ABLY_API_KEY` に保存。
5. APIキーやSECRETをGitHubやブラウザ側へ絶対に置かない。

このWebアプリはAblyのMAUアカウント要件に合わせ、ブラウザ側で `@ably/pubsub-device` v3を使用し、各ブラウザセッションにclientIdを設定します。公式移行ガイド: https://ably.com/docs/platform/pricing/resource-based/migrate

## GASセットアップ
1. https://script.google.com/ で新規プロジェクトを作成。
2. `gas/Code.gs` の全文を貼り付けて保存。
3. プロジェクト設定 → スクリプト プロパティに `ABLY_API_KEY` を追加し、Ably APIキー全体を値に設定。
4. デプロイ → 新しいデプロイ → ウェブアプリ。
5. 実行ユーザーは自分、アクセスできるユーザーは全員（匿名アクセスを許可）。
6. 表示された `/exec` URLを控える。
7. GAS更新時はデプロイを管理 → 編集 → 新バージョン → デプロイ。

## WebアプリURL
このブランチの `app.js` には、セットアップ時に登録されたGAS /exec URLが設定されています。自分のGAS URLに変わった場合は `CONFIG.gasUrl` を更新してください。URLはHTTPSの `script.google.com/macros/s/.../exec` 形式が必要です。

## 公開
GitHub PagesのSourceをGitHub Actionsに設定します。PRをmainへマージする前にQuality checksとPagesの実行結果を確認してください。

公開URL（mainにマージ後）: https://a09848281-prog.github.io/test/

## 2台でテスト
1. 2台とも同じHTTPSページを開く。
2. 24文字以上のランダムな招待コードを両方に入力。
3. 両方で参加。
4. 一方から音声またはビデオ発信。
5. もう一方で応答。
6. 通話終了で切断。

## セキュリティ・制約
- GASトークンURLは公開エンドポイント。ルームIDを知る人はトークンを要求できるため、招待コードは秘密として扱う。
- GASのclientId単位の簡易レート制限は強固なDoS対策ではない。
- 2人制限はサーバー側で厳密には強制されていない。
- Ablyは音声・映像を中継しない。TURN未設定のため異なるネットワーク間で接続失敗することがある。
- Safari/Android/PCのバックグラウンド動作は保証できない。
- 重要・緊急用途には使わない。

## レビュー
- `tests/30-bug-review-v0.3.0.md`: 30項目のソースレビュー（実機再現ではない）
- `tests/quality-check.mjs`: 構文・DOM ID・SDK・GAS設定の静的チェック
- `tests/60-checks.md`: 実機テストチェックリスト
