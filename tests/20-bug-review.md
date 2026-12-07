# v0.2.0 ソースレビュー：20件

以下はコードの制御フロー・仕様照合で見つけた問題。実機で再現済みという意味ではありません。

| No. | 問題 | 影響 | 対応 |
|---:|---|---|---|
| 01 | Offerより先に届くTrickle ICEを捨てる | ICE不足 | callId別の先行ICEキュー |
| 02 | 同時発信Glare未処理 | 両側のPeerConnection競合 | clientId順の競合処理 |
| 03 | 発信タイムアウトなし | 発信中のまま残る | 45秒で終了 |
| 04 | localStorageのIDを全タブ共有 | Presence ID衝突 | sessionStorageに変更 |
| 05 | JSONP errorを成功データ扱い | Ably認証失敗 | error-first callback |
| 06 | GAS error形式が不統一 | SDKが誤処理 | error形式統一 |
| 07 | GAS URL不正時の例外 | 認証処理停止 | URL解析try/catch |
| 08 | Presence複数peerでもonline扱い | 相手選択曖昧 | 1人だけonline |
| 09 | ICE送信元未検証 | 候補混入 | Ably clientId照合 |
| 10 | Answer送信元未検証 | 他人のAnswer誤適用 | remotePeerId照合 |
| 11 | Hangup送信元未検証 | 第三者終了操作 | remotePeerId照合 |
| 12 | Reject送信元未検証 | 第三者拒否操作 | remotePeerId照合 |
| 13 | ICEキュー無制限 | メモリ消費 | 64候補/4 callId上限 |
| 14 | getUserMedia未対応判定なし | TypeError | API事前確認 |
| 15 | remoteVideo.play拒否を無視 | 無音・無映像に見える | タップ再生案内 |
| 16 | 音声通話でも映像placeholderを隠す | 黒画面 | 音声中表示 |
| 17 | Ably cleanup未await | 再参加競合 | await cleanup |
| 18 | window.confirmで着信応答 | モバイルで不安定 | 画面内応答UI |
| 19 | 短いルームIDを許可 | 推測されやすい | 12文字以上、24+推奨 |
| 20 | TokenRequestにkeyName/timestamp/nonceなし | トークン発行失敗 | 仕様フィールド追加 |

## 未解決の重要課題
- 公開GASエンドポイントはルームIDを知る者ならトークン要求可能。
- clientId単位の3秒制限はclientId変更で回避可能。
- 3人以上をサーバー側で強制排除していない。
- ICE restart・実機テストは未実施。
- TURNなしのため、直接接続できないネットワークでは通話不可。

## v0.2.0再レビューで追加修正した競合

| No. | 追加で見つけた問題 | 影響 | 対応 |
|---:|---|---|---|
| 21 | Presence更新が通話中のpeer IDを上書きする設計になり得る | ICE/Hangupの送信先を失う | 通話相手IDとPresence表示用IDを分離 |
| 22 | マイク権限ダイアログ中に通話終了すると、後からgetUserMediaが完了して孤立PCが作られる | 終了後にメディアが残る可能性 | callIdを再確認してキャンセル時に後片付け |
| 23 | 着信側の応答待ちタイムアウトがない | 着信UIが残り続ける | 45秒で拒否・終了 |
| 24 | Offer送信完了後に呼出タイマーを開始すると、早いAnswerを受けた後にタイマーが再設定される | 通話中に誤終了する可能性 | Offer送信前にタイマーを開始 |

これらもソース上の競合条件として発見し、修正しました。実機での再現試験は未実施です。

## v0.2.0で残る注意点

- ブラウザを強制終了した相手の通話状態を、Presence leaveだけで確実に終了させる処理は未実装。
- ICE failed後のICE restartは未実装。TURNなしのネットワークでは再接続できません。
- 着信・発信のシグナリングpayloadは、サイズ・全フィールドの厳密なスキーマ検証がまだ不十分です。
- 3人以上のルーム参加をAbly/GAS側で強制拒否していません。
- 実際のAblyキー・GASデプロイ・異なる回線の2端末での通話確認は未実施です。
