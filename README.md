# Chat Indexer

ChatGPT・Claude・Gemini の会話を質問ごとにまとめ、回答の見出しから本文に移動できる Chrome 拡張です。日本語を含む8言語に対応しています。

## ローカルで試す

1. Chrome の `chrome://extensions/` でデベロッパー モードを有効にします。
2. 「パッケージ化されていない拡張機能を読み込む」で、この README と manifest.json があるフォルダを選びます。
3. 対応サイトの会話ページを再読み込みし、右端の Index を開きます。質問を開くと回答の抜粋と、取得できた見出しが表示されます。
4. 虫眼鏡から会話を検索します。ピンで目次を固定できます。Notion 保存は任意です。

## ドキュメント

- [データの扱い](PRIVACY.md) · [変更履歴](CHANGELOG.md)
- [対応サイトと権限](manifest.json) · [会話の取得・表示](contentScript.js) · [Notion 通信](background.js) · [第三者素材](THIRD_PARTY_NOTICES.txt)

ソースを変更したら、拡張機能と対象タブの両方を再読み込みしてください。サイトの画面構造によって取得結果が変わることがあります。

## ライセンス

プロジェクト独自のコードは [MIT License](LICENSE) で提供します。同梱の Material Symbols は Apache License 2.0 です（[第三者素材](THIRD_PARTY_NOTICES.txt)）。
