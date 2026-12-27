# SC283 2.8.3

[English](#english) · [简体中文](#简体中文) · [日本語](#日本語)

## English

**Privacy** · SC283 stores your settings, bookmarks, calendar, reminders, wallpapers, cached posts and read status in your browser. It has no cloud sync, analytics or ad tracking.

- **Posts and events** · Yahoo! Japan and FxTwitter receive public account names, IDs, post links or search terms. Schedule checks use a fixed list of 28 performers and the official account. SC283 does not send your calendar, notes, bookmarks or follow list. It does not read your X login or cookies.
- **Controls** · In **Sync & data**, manage post updates and public event lookup separately. Event lookup is off by default. Manual refresh still connects to public sources.
- **Search and media** · Your search engine receives searches you submit. Artwork, images and videos load from external sites. These services can see your IP address, request time and requested content.
- **Backups** · Keep JSON and ICS files private. They may contain event details, addresses, notes and private links. Full JSON backups also include bookmarks and followed accounts. Export before uninstalling and save wallpapers separately.

<details>
<summary>Local data and network details</summary>

- SC283 keeps profile choices, follow settings, edits, recurring events, exceptions and up to 30 undo steps locally. Repeats and conflicts are calculated offline. Upgrading removes old subscription addresses and public caches, tries to revoke extra site permissions and keeps the last matching personal calendar copy if available.
- Backups omit undo history, wallpaper files, read status, search engines, permissions and automatic network settings. Calendar reminders transfer with events. Display settings are optional on import. Downloaded files remain after uninstalling.
- Post checks use public links, IDs, pagination and repost lists. Replies and quotes load on request. Older posts stay in the open panel. Up to 300 older post IDs and authors per account and retry times for rate-limited hosts are kept for the session. Background requests omit login credentials. Turning off automatic post updates pauses event checks based on recent posts. Requests already sent may finish.
- SC283 uses its own bookmarks. Only Chromium can store a folder you grant access to. Firefox uses the default search engine and downloads folder.

</details>

## 简体中文

**隐私说明** · 设置、书签、日历、提醒、壁纸、动态缓存和已读状态都保存在当前浏览器。SC283 不提供云同步，不做使用统计或广告跟踪。

- **动态与日程** · Yahoo! 日本和 FxTwitter 会收到公开账号名、编号、帖子链接或搜索词。日程查询使用固定的官方账号和 28 位声优名单。扩展不上传你的日历、笔记、书签或关注列表，也不读取 X 登录信息或 Cookie。
- **联网开关** · 在「同步与数据」中分别设置动态更新和公开活动查询。活动自动查询默认关闭，手动复查仍会联网。
- **搜索与媒体** · 搜索词会发送给所选搜索引擎。卡面、图片和视频从外部网站加载。相关服务可看到 IP 地址、请求时间和请求内容。
- **备份** · JSON 和 ICS 可能含日程、地址、备注和私人链接。完整 JSON 备份还包含书签和关注账号。请妥善保管，卸载前先导出备份并另存壁纸。

<details>
<summary>本地数据与网络请求详情</summary>

- 担当、关注偏好、修改记录、重复日程、单次调整和最多 30 步撤销记录保存在本机。重复日期和冲突在本机计算。升级时清理旧订阅地址和公共缓存，尝试撤销额外站点权限。若有匹配的个人订阅日历副本，会保留最后一份静态数据。
- 备份不含撤销历史、壁纸文件、已读状态、搜索引擎、权限和自动联网设置。提醒随日程迁移，显示偏好可选。卸载后，已下载的文件仍会保留。
- 查询动态会用到公开链接、编号、翻页参数和转帖列表。回复与引用按需加载。历史正文只在当前面板使用。本次浏览器会话会暂存每个账号最多 300 条历史帖子的编号和作者，以及被限流的主机名和重试时间。后台请求不带登录凭据。关闭动态自动更新也会暂停从近期动态查找活动，已发送的请求可能继续完成。
- 扩展使用独立书签，不读取浏览器书签库。仅 Chromium 版能保存用户授权的文件夹句柄。Firefox 使用默认搜索引擎和下载目录。

</details>

## 日本語

**プライバシー** · 設定、ブックマーク、予定、リマインダー、壁紙、投稿のキャッシュ、既読情報はブラウザー内に保存します。クラウド同期、利用状況の分析、広告追跡は行いません。

- **投稿と予定** · Yahoo! JAPAN と FxTwitter に公開アカウント名、ID、投稿リンク、検索語などを送信します。出演情報の検索には公式アカウントと声優 28 名の固定リストを使います。個人の予定、メモ、ブックマーク、フォロー一覧は送信しません。X のログイン情報や Cookie も読み取りません。
- **通信の設定** · 「同期とデータ」で投稿の更新と公開イベントの検索を個別に設定できます。イベントの自動検索は初期設定でオフです。手動で確認するときは通信します。
- **検索と画像** · 入力して送信した検索語は選択した検索エンジンに届きます。カード画像や動画は外部サイトから読み込みます。各サービスには IP アドレス、リクエスト時刻、要求した内容が伝わります。
- **バックアップ** · JSON や ICS には予定、住所、メモ、非公開リンクが含まれる場合があります。全体の JSON バックアップにはブックマークやフォロー一覧も含まれます。削除前にバックアップと壁紙を別々に保存し、ファイルは安全に保管してください。

<details>
<summary>保存するデータと通信の詳細</summary>

- 担当、フォロー設定、編集内容、繰り返し予定、例外、最大 30 件の取り消し履歴を端末内に保存します。日付や重複の判定はオフラインで行います。更新時に古い購読先と公開キャッシュを消去し、追加のサイト権限の解除を試みます。一致する個人カレンダーのコピーがあれば、最終版を端末に残します。
- 取り消し履歴、壁紙、既読情報、検索エンジン、権限、自動通信設定はバックアップに含みません。リマインダーは予定と一緒に移行します。表示設定の復元は任意です。ダウンロード済みのファイルは削除後も残ります。
- 投稿の確認には公開リンク、ID、ページ送りの情報、リポスト一覧を使います。返信や引用は必要に応じて取得します。過去の投稿本文は開いているパネル内でのみ使います。アカウントごとに最大 300 件の過去の投稿 ID と投稿者、アクセス制限のあるホスト名と再試行時刻をセッション中に保持します。バックグラウンド通信では認証情報を送りません。投稿の自動更新を止めると、直近の投稿からのイベント検索も止まります。送信済みの処理は完了することがあります。
- ブラウザーのブックマークは読み取りません。許可したフォルダーへのアクセス情報を保存するのは Chromium 版のみです。Firefox では既定の検索エンジンとダウンロード先を使います。

</details>

## Services · 访问的服务 · 接続先

| Feature · 功能 · 機能 | Services · 服务 · サービス |
| --- | --- |
| Posts and media · 动态与媒体 · 投稿とメディア | Yahoo! JAPAN リアルタイム検索, FxTwitter, pbs.twimg.com, video.twimg.com, rts-pctr.c.yimg.jp |
| Events · 活动 · イベント | Yahoo! JAPAN, idolmaster-official.jp, Lantis, Eventernote, radiko, imas-db, ch.nicovideo.jp, fes.priconne-redive.jp, fes2027.g.kuroco.app |
| Artwork · 卡面 · カード画像 | shinycolors.moe, wiki.xygg.de, wikiwiki.jp, ShinyColors Wiki, GameDB, GameΩ |
