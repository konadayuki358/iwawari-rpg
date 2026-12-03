# 岩割りRPG

何をしても強くなる。

## GitHub Pagesで公開する

1. ZIPを展開する。展開先を開くと、すぐに `index.html` が見える構成。
2. GitHubで公開用のリポジトリを用意する。個人のGitHub Freeでは Public を選ぶ。
3. リポジトリの Add file → Upload files を開く。`index.html` と同じ階層にあるファイルと `art`、`icons`、`js`、`sounds` の各フォルダを、階層ごとアップロードしてコミットする。ゲームをリポジトリ直下で公開できるよう、同梱の `.nojekyll` も置く。
4. Settings → Pages で Deploy from a branch を選ぶ。ブランチを main、フォルダを /(root) にして Save を押す。
5. 公開の準備ができたら、Settings → Pages に出る Visit site から、ゲームのHTTPSページを開く。初回はオンラインで開き、歯車のオプションに「オフライン準備完了」と出るまで待つ。

[GitHub公式のアップロード手順](https://docs.github.com/ja/repositories/working-with-files/managing-files/adding-a-file-to-a-repository)・[GitHub Pagesの設定](https://docs.github.com/ja/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## スマートフォンのホーム画面に追加する

- **Android / Chrome**。ゲームのHTTPSページを開き、右上の︙から「アプリをインストール」または「ホーム画面に追加」を選ぶ。確認画面の指示に沿って追加する。メニュー表記はChromeのバージョンによって変わる。 [Chrome公式手順](https://support.google.com/chrome/answer/9658361?hl=ja&co=GENIE.Platform%3DAndroid)
- **iPhone / Safari**。ゲームのHTTPSページを開き、「共有」→「ホーム画面に追加」を選ぶ。「ウェブアプリとして開く」が表示された場合はオンにして、「追加」を押す。 [Apple公式手順](https://support.apple.com/ja-jp/guide/iphone/iphea86e5236/27/ios/27)

追加後は、ホーム画面の岩アイコンから開く。オプションの「オフライン準備完了」を確認できたら、通信を切ってもプレイできる。

## 遊び方とセーブ

- 育成の巨岩をタップすると攻撃力が1ずつ増える。放置タブでは岩ゴーレムとの戦闘と累計値が見られる。
- 効果音は初期設定がOFF、音量は50%。右上の歯車から変更できる。
- オプションの「引き継ぎコード」で現在の記録を発行・コピーできる。別端末で遊ぶときは、コードを貼り付けて内容を確認し、復元する。復元時にはコード発行後の放置戦闘も反映される。
- 公開URLを変えると、ブラウザからは別のゲームデータとして扱われる。URLを移すときや別端末に切り替えるときは引き継ぎコードが使える。ゲームの更新は同じURLに上書きし、ゲームを開いている画面を閉じて開き直すと適用される。
