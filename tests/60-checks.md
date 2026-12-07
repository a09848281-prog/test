# 品質チェックリスト

未実施の実機項目は合格にしない。ソース確認と実機確認を区別する。

## 静的チェック
- [ ] HTMLのDOCTYPE/lang/UTF-8/viewport
- [ ] JSが参照する全IDがHTMLに存在
- [ ] CSS/JSの相対パス
- [ ] モバイル幅で縦並び
- [ ] ルームID 12〜40文字検証
- [ ] Ably SDK未読込時の案内
- [ ] HTTPS以外を拒否
- [ ] GAS URL未設定の案内
- [ ] Ably API秘密鍵をフロントに含めない
- [ ] GASがScript Propertiesから秘密鍵を読む
- [ ] JSONP callback名を検証
- [ ] JSONP出力の山括弧をエスケープ
- [ ] Ably capabilityをcall:<room>に限定
- [ ] トークンTTL 15分
- [ ] clientId単位の簡易レート制限
- [ ] getUserMedia拒否時に終了処理
- [ ] 音声通話はvideo:false
- [ ] ビデオ通話はaudio/videoを取得
- [ ] 通話終了時にtrackをstop
- [ ] 通話終了時にPeerConnectionをclose
- [ ] ICE候補の先行到着をキュー
- [ ] ICE候補キューに上限
- [ ] Answer/Hangup/Reject送信元を検証
- [ ] 発信タイムアウト
- [ ] 着信UIの応答・拒否
- [ ] TURN URLが設定されていない
- [ ] ICE failed時にTURNなしと表示

## 実機確認（未実施）
- [ ] iPad Safariでマイク許可・音声通話
- [ ] iPad Safariでカメラ許可・映像通話
- [ ] Android Chromeで音声・映像通話
- [ ] PC Chromeで音声・映像通話
- [ ] Wi-Fi同士
- [ ] Wi-Fiとモバイル回線
- [ ] 異なるISP
- [ ] バックグラウンド・画面ロック
- [ ] ネットワーク切替後の復旧
- [ ] 3人目が参加した場合の挙動
- [ ] Ably無料枠・GASクォータ確認