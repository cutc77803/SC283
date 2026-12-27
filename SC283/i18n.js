const autoLanguage=()=> {
  const tag=(globalThis.chrome?.i18n?.getUILanguage?.()||globalThis.navigator?.language||'ja').toLowerCase()
  return tag.startsWith('zh')?'zh':tag==='en-au'?'en-AU':tag.startsWith('en')?'en':'ja'
}
const requested=(typeof localStorage!=='undefined'&&localStorage.getItem('sc283Language'))||autoLanguage()
export const region=['zh','ja','en','en-AU'].includes(requested)?requested:'ja'
export const lang=region==='en-AU'?'en':region
export const locale={zh:'zh-CN',ja:'ja-JP',en:'en-US','en-AU':'en-AU'}[region]
export function tr(key){
  return lang==='zh'?key:strings[key]?.[lang==='ja'?0:1]??key
}
export function eventCount(n){
  return lang==='en'?n+(n===1?' event':' events'):n+' '+tr('场')
}
const strings={
 "当前排期": ["この期間","Current schedule"],
 "同时移除其他 {n} 段排期": ["ほかの {n} 件の放送枠も削除します","Also remove {n} other time slots"],
 "立即重试全部账号": [
  "全員を再確認",
  "Retry all accounts now"
 ],
 "已查询": [
  "検索済み",
  "Queried"
 ],
 "已停止": [
  "停止",
  "Stopped"
 ],
 "按链接补帖": [
  "URL で取得",
  "Get post by URL"
 ],
 "无法取得该帖，请检查链接和作者": [
  "取得できません。URL と投稿者を確認してください",
  "Could not fetch post. Check the URL and author."
 ],
 "该帖不在最近 35 条内": [
  "最新35件の範囲外です",
  "Outside the latest 35 posts"
 ],
 "请重新授权": [
  "再許可してください",
  "Grant access again"
 ],
 "未读到页面，请检查登录状态": [
  "取得できません。ログインを確認してください",
  "No posts read. Check sign-in."
 ],
 "仅主页": [
  "ホームのみ",
  "Posts tab only"
 ],
 "已读取": [
  "取得済み",
  "Loaded"
 ],
 "读取失败": [
  "取得失敗",
  "Read failed"
 ],
 "补回": [
  "補完",
  "Recovered"
 ],
 "已取得新动态": [
  "新着を取得しました",
  "New posts received"
 ],
 "部分来源未响应，暂未发现新动态": [
  "一部の取得に失敗しました。新着は未確認です",
  "Some sources unavailable. No new posts found."
 ],
 "公开来源暂无更新": [
  "公開情報に新着はありません",
  "No newer public posts found"
 ],
 "仅主担当": [
  "メインのみ",
  "Main only"
 ],
 "我的担当": [
  "担当設定",
  "My idols"
 ],
 "主担当": [
  "メイン担当",
  "Main idol"
 ],
 "暂不指定": [
  "指定なし",
  "None"
 ],
 "我的关注": [
  "フォロー中",
  "Following"
 ],
 "关注": [
  "フォロー",
  "Following"
 ],
 "变更提醒": [
  "変更通知",
  "Schedule changes"
 ],
 "全部成员": [
  "全員",
  "Everyone"
 ],
 "同时切换到主担当壁纸": [
  "メイン担当の壁紙に変更する",
  "Switch to my main idol’s wallpaper"
 ],
 "关注成员会置顶，并显示在合并动态和近期出演中。": [
  "フォロー中のメンバーを先頭に表示し、まとめ読みと直近の出演に反映します。",
  "Followed members appear first, in the combined feed and in upcoming events."
 ],
 "重新引导": [
  "初期設定をやり直す",
  "Run setup again"
 ],
 "保存": [
  "保存",
  "Save"
 ],
 "欢迎使用制作人手帐": [
  "283プロデューサー手帳へようこそ",
  "Welcome to your producer planner"
 ],
 "选择主页模式": [
  "ホームの表示を選択",
  "Choose a home layout"
 ],
 "在新标签页查看喜欢的偶像、声优动态和出演日程。": [
  "新しいタブで担当アイドルや声優の投稿、出演予定をチェック。",
  "See your favorite idols, cast updates and events in every new tab."
 ],
 "跳过": [
  "スキップ",
  "Skip"
 ],
 "上一步": [
  "戻る",
  "Back"
 ],
 "下一步": [
  "次へ",
  "Next"
 ],
 "极简模式": [
  "シンプル",
  "Minimal"
 ],
 "退出极简模式": [
  "シンプル表示を終了",
  "Exit minimal mode"
 ],
 "日常模式": [
  "デイリー",
  "Daily"
 ],
 "制作人模式": [
  "プロデューサー",
  "Producer"
 ],
 "时间和搜索": [
  "時計と検索",
  "Clock and search"
 ],
 "增加书签和近期出演": [
  "ブックマークと直近の出演も表示",
  "Adds bookmarks and upcoming events"
 ],
 "全部组件与成员动态": [
  "全ウィジェットとメンバーの投稿",
  "All widgets and the cast feed"
 ],
 "保存失败，请重试": [
  "保存できませんでした。再試行してください",
  "Could not save. Please try again."
 ],
 "每 3 分钟": [
  "3分ごと",
  "Every 3 min"
 ],
 "引用原帖": [
  "引用元",
  "Quoted post"
 ],
 "回复原帖": [
  "返信先",
  "In reply to"
 ],
 "在 X 查看视频": [
  "X で動画を見る",
  "Watch video on X"
 ],
 "在 X 查看": [
  "X で見る",
  "View on X"
 ],
 "未读": [
  "未読",
  "Unread"
 ],
 "各成员上次成功获取时间": [
  "メンバー別の最終取得日時",
  "Last successful check by member"
 ],
 "关注动态": [
  "フォローの投稿",
  "Following"
 ],
 "按发布时间排序 · 各成员分批更新": [
  "新着順 · メンバーごとに順次更新",
  "Newest first · Members refresh in batches"
 ],
 "尚未关注成员": [
  "フォロー中のメンバーはいません",
  "No members followed yet"
 ],
 "加载更多": [
  "さらに表示",
  "Load more"
 ],
 "进行中": [
  "開催中",
  "In progress"
 ],
 "刚刚开始": [
  "開始直後",
  "Just started"
 ],
 "还有 {time}": [
  "あと{time}",
  "In {time}"
 ],
 "全局": [
  "全体",
  "Global"
 ],
 "仅此卡面": [
  "この画像のみ",
  "This artwork"
 ],
 "壁纸特效": [
  "壁紙エフェクト",
  "Wallpaper effects"
 ],
 "应用范围": [
  "適用範囲",
  "Apply to"
 ],
 "更改只应用于当前壁纸": [
  "この壁紙だけに適用されます",
  "Changes apply only to this wallpaper"
 ],
 "未单独设置的壁纸共用此配置": [
  "個別設定のない壁紙に適用されます",
  "Applies to wallpapers without individual settings"
 ],
 "卡面索引": [
  "カード一覧",
  "Card gallery"
 ],
 "选择偶像查看卡面": [
  "アイドルを選んでカードを見る",
  "Choose an idol to browse cards"
 ],
 "花火": [
  "花火",
  "Fireworks"
 ],
 "钻石星尘": [
  "ダイヤモンドダスト",
  "Diamond dust"
 ],
 "心形光点": [
  "ハートの光",
  "Glow hearts"
 ],
 "纸吹雪": [
  "紙吹雪",
  "Confetti"
 ],
 "流星雨": [
  "流星群",
  "Shooting stars"
 ],
 "柔光光斑": [
  "玉ボケ",
  "Bokeh"
 ],
 "白羽": [
  "白い羽",
  "White feathers"
 ],
 "强度": [
  "強さ",
  "Intensity"
 ],
 "请保持索引打开": [
  "一覧を開いたままにしてください",
  "Keep this gallery open"
 ],
 "更换图标": [
  "アイコンを変更",
  "Change icon"
 ],
 "自动识别": [
  "自動取得に戻す",
  "Use site icon"
 ],
 "无法读取图标": [
  "画像を読み込めません",
  "Cannot read this image"
 ],
 "书签保存失败": [
  "ブックマークを保存できません",
  "Could not save bookmark"
 ],
 "全选当前结果": [
  "検索結果をすべて選択",
  "Select all results"
 ],
 "清空选择": [
  "選択解除",
  "Clear selection"
 ],
 "选择原图": [
  "原画像を選択",
  "Select original"
 ],
 "下载已选原图": [
  "選択した原画像を保存",
  "Download originals"
 ],
 "正在保存": [
  "保存中",
  "Saving"
 ],
 "失败项已保留勾选": [
  "失敗した画像は選択中です",
  "Failed items remain selected"
 ],
 "参考图": [
  "参考画像",
  "Artwork"
 ],
 "说明性名称，无独立卡牌记录": [
  "説明用の名称・単独のカード情報なし",
  "Descriptive label · no separate card record"
 ],
 "实装日待核实": [
  "実装日確認中",
  "Release date unconfirmed"
 ],
 "收录日期": [
  "掲載日",
  "Indexed"
 ],
 "打开目录": [
  "フォルダーを開く",
  "Open folder"
 ],
 "更改目录": [
  "保存先を変更",
  "Change folder"
 ],
 "首次请选中插件的 Wallpapers 文件夹": [
  "初回は拡張機能の Wallpapers フォルダーを選択してください",
  "First select the extension’s Wallpapers folder"
 ],
 "此浏览器不支持文件夹授权": [
  "フォルダーへのアクセスに対応していません",
  "This browser cannot grant folder access"
 ],
 "请检查文件夹权限或重新选择目录": [
  "フォルダーの権限を確認するか、保存先を選び直してください",
  "Check folder access or choose a folder again"
 ],
 "已保存原图": [
  "原画像を保存しました",
  "Original saved"
 ],
 "保存原图": [
  "原画像を保存",
  "Save original"
 ],
 "打开所在文件夹": [
  "保存先を開く",
  "Show in folder"
 ],
 "下载文件夹": [
  "ダウンロード",
  "Downloads"
 ],
 "未能保存原图": [
  "原画像を保存できませんでした",
  "Could not save the original image"
 ],
 "关闭提醒": [
  "通知を閉じる",
  "Dismiss updates"
 ],
 "嘉宾调整": [
  "ゲスト変更",
  "Guest changes"
 ],
 "公告": [
  "お知らせ",
  "Announcement"
 ],
 "凌晨可填 24–28 时，留空待定": [
  "午前0〜4時は前日の24〜28時。空欄は未定",
  "00–04h shows as 24–28h the day before. Blank = TBD."
 ],
 "底色": [
  "背景色",
  "Background"
 ],
 "应援色": [
  "イメージカラー",
  "Idol colors"
 ],
 "日历更新": [
  "予定の変更",
  "Calendar updates"
 ],
 "新增": [
  "追加",
  "Added"
 ],
 "场次取消": [
  "中止",
  "Cancelled"
 ],
 "已撤下": [
  "掲載終了",
  "Removed"
 ],
 "时间调整": [
  "日時変更",
  "Time changed"
 ],
 "地点调整": [
  "会場変更",
  "Venue changed"
 ],
 "出演者调整": [
  "出演者変更",
  "Cast changed"
 ],
 "内容更新": [
  "内容変更",
  "Updated"
 ],
 "尚未公布": [
  "未発表",
  "TBA"
 ],
 "清除这些提醒": [
  "この通知を消す",
  "Dismiss these updates"
 ],
 "每两小时": [
  "2時間ごと",
  "Every 2 hours"
 ],
 "收起": [
  "折りたたむ",
  "Collapse"
 ],
 "展开": [
  "展開する",
  "Expand"
 ],
 "新标签页": [
  "新しいタブ",
  "New Tab"
 ],
 "搜索": [
  "検索",
  "Search"
 ],
 "切换搜索引擎": [
  "検索エンジンの切り替え",
  "Switch search engine"
 ],
 "使用 %s 搜索": [
  "%s で検索",
  "Search with %s"
 ],
 "百度": [
  "Baidu",
  "Baidu"
 ],
 "必应": [
  "Bing",
  "Bing"
 ],
 "哔哩哔哩": [
  "bilibili",
  "bilibili"
 ],
 "企划标志": [
  "ロゴ",
  "Logo"
 ],
 "时钟日期": [
  "時計と日付",
  "Clock and date"
 ],
 "搜索框": [
  "検索バー",
  "Search bar"
 ],
 "书签": [
  "ブックマーク",
  "Bookmarks"
 ],
 "近期出演": [
  "次の出演",
  "Up next"
 ],
 "壁纸切换": [
  "壁紙切り替え",
  "Wallpaper switcher"
 ],
 "出演日历": [
  "出演カレンダー",
  "Calendar"
 ],
 "调整布局": [
  "配置を編集",
  "Edit layout"
 ],
 "设置": [
  "設定",
  "Settings"
 ],
 "上一张壁纸": [
  "前の壁紙",
  "Previous wallpaper"
 ],
 "下一张壁纸": [
  "次の壁紙",
  "Next wallpaper"
 ],
 "打开壁纸库": [
  "壁紙を選択",
  "Choose wallpaper"
 ],
 "我的壁纸": [
  "マイ壁紙",
  "My wallpapers"
 ],
 "拖动组件移动 · 右下角缩放": [
  "ドラッグで移動・右下でサイズ変更",
  "Drag to move · Resize from the bottom right"
 ],
 "恢复默认布局": [
  "初期配置に戻す",
  "Restore default layout"
 ],
 "重置": [
  "リセット",
  "Reset"
 ],
 "取消": [
  "キャンセル",
  "Cancel"
 ],
 "完成编辑": [
  "編集を完了",
  "Save layout"
 ],
 "完成": [
  "完了",
  "Done"
 ],
 "已保存布局": [
  "配置を保存しました",
  "Layout saved"
 ],
 "右键编辑": [
  "右クリックで編集",
  "Right-click to edit"
 ],
 "新增书签": [
  "ブックマークを追加",
  "Add bookmark"
 ],
 "添加": [
  "追加",
  "Add"
 ],
 "编辑书签": [
  "ブックマークを編集",
  "Edit bookmark"
 ],
 "名称": [
  "名前",
  "Name"
 ],
 "留空时使用域名": [
  "空欄の場合はドメイン名を使用",
  "Leave blank to use the domain"
 ],
 "网址": [
  "URL",
  "URL"
 ],
 "排列位置": [
  "表示順",
  "Position"
 ],
 "删除": [
  "削除",
  "Delete"
 ],
 "保存书签": [
  "保存",
  "Save bookmark"
 ],
 "请输入有效的 HTTP 或 HTTPS 网址": [
  "有効な HTTP または HTTPS の URL を入力してください",
  "Enter a valid HTTP or HTTPS URL"
 ],
 "上一组书签": [
  "前のブックマーク",
  "Previous bookmarks"
 ],
 "下一组书签": [
  "次のブックマーク",
  "Next bookmarks"
 ],
 "也可滚轮翻动": [
  "ホイールでも移動できます",
  "Or scroll with the wheel"
 ],
 "回到顶部": [
  "先頭に戻る",
  "Back to top"
 ],
 "直达底部": [
  "一番下へ",
  "Jump to bottom"
 ],
 "上次获取": [
  "最終取得",
  "Last fetched"
 ],
 "未取得数据": [
  "未取得",
  "No data yet"
 ],
 "在新标签页打开 X 主页": [
  "新しいタブで X プロフィールを開く",
  "Open X profile in a new tab"
 ],
 "刷新动态": [
  "ポストを更新",
  "Refresh posts"
 ],
 "关闭": [
  "閉じる",
  "Close"
 ],
 "正在获取…": [
  "取得中…",
  "Fetching…"
 ],
 "本次未取得 ·": [
  "取得できませんでした ·",
  "Refresh failed ·"
 ],
 "推文配图": [
  "ポストの画像",
  "Post image"
 ],
 "加入日历": [
  "予定に追加",
  "Add to calendar"
 ],
 "查看原帖": [
  "元のポスト",
  "View post"
 ],
 "暂时没有可用动态": [
  "表示できるポストはありません",
  "No posts available"
 ],
 "正在获取公开动态…": [
  "公開ポストを取得中…",
  "Fetching public posts…"
 ],
 "已取得": [
  "取得済み",
  "Fetched"
 ],
 "个账号的动态": [
  "アカウント",
  "accounts"
 ],
 "暂时无法连接，已保留本地内容": [
  "接続できないため保存済みの内容を表示します",
  "Connection failed. Showing cached posts."
 ],
 "闪耀色彩官方": [
  "シャニマス公式",
  "Shiny Colors Official"
 ],
 "尚未更新": [
  "未更新",
  "Not yet updated"
 ],
 "成员动态": [
  "キャストのポスト",
  "Cast posts"
 ],
 "本机未找到自定义壁纸，请重新选择": [
  "壁紙が見つかりません。もう一度選択してください",
  "Saved wallpaper missing. Select it again."
 ],
 "无法读取自定义壁纸": [
  "マイ壁紙を読み込めません",
  "Cannot load saved wallpapers"
 ],
 "请选用 PNG、JPG、GIF、AVIF 或 WebP 图片": [
  "PNG、JPG、GIF、AVIF、WebP を選択してください",
  "Choose a PNG, JPG, GIF, AVIF or WebP image"
 ],
 "已设为本机壁纸": [
  "壁紙を保存しました",
  "Wallpaper saved"
 ],
 "图片无法读取或本机存储不足": [
  "画像を読み込めないか、空き容量が不足しています",
  "Cannot read the image or storage is full"
 ],
 "樱花": [
  "桜",
  "Sakura"
 ],
 "飘雪": [
  "雪",
  "Snow"
 ],
 "亮片": [
  "きらめき",
  "Glitter"
 ],
 "升泡泡": [
  "泡",
  "Bubbles"
 ],
 "萤火虫": [
  "蛍",
  "Fireflies"
 ],
 "使用这张壁纸": [
  "この壁紙を使う",
  "Use wallpaper"
 ],
 "删除壁纸": [
  "壁紙を削除",
  "Remove wallpaper"
 ],
 "从本机壁纸库中删除这张图片？": [
  "この画像をマイ壁紙から削除しますか？",
  "Remove this image from saved wallpapers?"
 ],
 "壁纸": [
  "壁紙",
  "Wallpaper"
 ],
 "主页组件": [
  "ウィジェット",
  "Widgets"
 ],
 "同步与数据": [
  "同期とデータ",
  "Sync & data"
 ],
 "从文件选择": [
  "ファイルから選択",
  "Choose from files"
 ],
 "选择图片": [
  "画像を選択",
  "Choose image"
 ],
 "本地图库": [
  "フォルダー",
  "Folder"
 ],
 "壁纸填充": [
  "壁紙の表示方法",
  "Wallpaper fit"
 ],
 "铺满屏幕": [
  "画面を埋める",
  "Fill screen"
 ],
 "适应屏幕": [
  "画面に合わせる",
  "Fit to screen"
 ],
 "背景暗度": [
  "暗さ",
  "Darkness"
 ],
 "缩放": [
  "拡大・縮小",
  "Zoom"
 ],
 "左右取景": [
  "左右の位置",
  "Horizontal"
 ],
 "拖动可移动组件，右下角调整大小。": [
  "ドラッグで移動、右下でサイズ変更。",
  "Drag to move. Resize from the bottom right."
 ],
 "点击搜索框左侧图标或按 Tab 切换引擎。右键点击书签即可编辑、排序或删除。": [
  "検索バーのアイコンまたは Tab キーで検索エンジンを変更。ブックマークは右クリックで編集・並べ替え・削除できます。",
  "Click the search icon or press Tab to change engines. Right-click bookmarks to edit, reorder or delete."
 ],
 "每天按日本日期检查，浏览器关闭时下次启动补查。上次获取成功": [
  "日本時間で毎日確認し、ブラウザーを閉じていた場合は次回起動時に更新。最終取得",
  "Checked daily in Japan time or on next startup. Last successful check"
 ],
 "和": [
  "と",
  "and"
 ],
 "Lantis 发售活动": [
  "Lantis リリースイベント",
  "Lantis release events"
 ],
 "本次成功": [
  "取得済み",
  "Updated"
 ],
 "组官方来源、": [
  "公式情報、",
  "official feeds,"
 ],
 "家广播、": [
  "放送局、",
  "stations,"
 ],
 "位声优。": [
  "名。",
  "cast members."
 ],
 "未更新": [
  "未更新",
  "Failed"
 ],
 "尚未完成在线同步，使用随包日程。": [
  "同期が完了するまで同梱データを表示します。",
  "Using the bundled schedule until sync completes."
 ],
 "从推文提取含明确日期和时间的线索": [
  "日時の明記されたポストから予定候補を抽出",
  "Suggest events from posts with dates and times"
 ],
 "线索可能误读，单独标记。请核对原帖。": [
  "抽出した候補には誤りがあり得ます。元のポストをご確認ください。",
  "Suggestions may be inaccurate. Check the original post."
 ],
 "每 15 分钟检查公开账号。上次检查": [
  "15分ごとに公開ポストを確認。最終確認",
  "Public posts are checked every 15 minutes. Last check"
 ],
 "上次更新": [
  "最終更新",
  "Last updated"
 ],
 "主页设置": [
  "ホーム設定",
  "Home settings"
 ],
 "此文件夹内没有可用图片": [
  "画像が見つかりません",
  "No supported images in this folder"
 ],
 "需要有效的 HTTPS 链接": [
  "有効な HTTPS URL が必要です",
  "Enter a valid HTTPS URL"
 ],
 "未获得该站点的读取权限": [
  "サイトの読み取り権限がありません",
  "Read permission was not granted"
 ],
 "条活动": [
  "件",
  "events"
 ],
 "本地时间": [
  "現地時間",
  "Local time"
 ],
 "日本时间": [
  "日本時間",
  "Japan time"
 ],
 "本地": [
  "現地",
  "Local"
 ],
 "入场": [
  "開場",
  "Doors"
 ],
 "radiko 节目表": [
  "radiko 番組表",
  "radiko schedule"
 ],
 "按推文自动提取，请对照原文确认。": [
  "ポストからの自動抽出です。原文をご確認ください。",
  "Extracted from a post. Please verify the original."
 ],
 "查看日历": [
  "カレンダーを開く",
  "View calendar"
 ],
 "个人日程": [
  "個人予定",
  "Personal"
 ],
 "查看出演日历": [
  "出演予定を見る",
  "View calendar"
 ],
 "%s 人": [
  "%s名",
  "%s cast members"
 ],
 "位 ·": [
  "名 ·",
  "cast ·"
 ],
 "官方 ·": [
  "公式 ·",
  "official ·"
 ],
 "广播，含缓存": [
  "放送局・一部キャッシュ",
  "stations · partly cached"
 ],
 "已同步": [
  "同期済み",
  "Synced"
 ],
 "离线数据 ·": [
  "同梱データ ·",
  "Offline data ·"
 ],
 "场": [
  "件",
  "events"
 ],
 "暂无符合筛选的活动": [
  "条件に合う予定はありません",
  "No matching events"
 ],
 "点选上方头像，显示声优的出演": [
  "上のアイコンから声優を選択してください",
  "Choose cast members above"
 ],
 "下个有活动的日期 ·": [
  "次の予定 ·",
  "Next date ·"
 ],
 "上个月": [
  "前月",
  "Previous month"
 ],
 "下个月": [
  "翌月",
  "Next month"
 ],
 "选择月份": [
  "年月を選択",
  "Select month"
 ],
 "今天": [
  "今日",
  "Today"
 ],
 "列表": [
  "リスト",
  "List"
 ],
 "月历": [
  "月表示",
  "Month"
 ],
 "立即同步": [
  "今すぐ同期",
  "Sync now"
 ],
 "添加活动": [
  "予定を追加",
  "Add event"
 ],
 "关闭日历": [
  "カレンダーを閉じる",
  "Close calendar"
 ],
 "全选": [
  "すべて",
  "All"
 ],
 "清空": [
  "解除",
  "None"
 ],
 "（右键只看此人）": [
  "（右クリックで単独表示）",
  " (right-click to show only this person)"
 ],
 "只看": [
  "単独表示",
  "Only"
 ],
 "已选": [
  "選択中",
  "Selected"
 ],
 "点击切换 · 右键只看一人": [
  "クリックで切替・右クリックで単独表示",
  "Click to toggle · Right-click to isolate"
 ],
 "每天自动检查更新": [
  "毎日自動で更新",
  "Checks daily"
 ],
 "正在更新出演信息…": [
  "出演情報を更新中…",
  "Updating schedule…"
 ],
 "本地修改": [
  "端末での編集",
  "Local edits"
 ],
 "导出日历": [
  "書き出す",
  "Export calendar"
 ],
 "更新完成 ·": [
  "更新完了 ·",
  "Updated ·"
 ],
 "广播 ·": [
  "放送局 ·",
  "stations ·"
 ],
 "位声优": [
  "名",
  "cast members"
 ],
 "同步失败 ·": [
  "同期失敗 ·",
  "Sync failed ·"
 ],
 "活动详情": [
  "予定の詳細",
  "Event details"
 ],
 "查看来源 ·": [
  "情報源 ·",
  "Source ·"
 ],
 "删除活动": [
  "予定を削除",
  "Delete event"
 ],
 "编辑": [
  "編集",
  "Edit"
 ],
 "编辑活动": [
  "予定を編集",
  "Edit event"
 ],
 "删除这条活动？只影响本机，之后可从「本地修改」恢复同步活动。": [
  "この端末から削除しますか？同期した予定は「端末での編集」で復元できます。",
  "Delete this event on this device? Synced events can be restored under Local edits."
 ],
 "已从本机日历删除": [
  "端末から削除しました",
  "Removed from this device"
 ],
 "恢复后将重新采用同步来源的版本。自己新增的活动请在活动详情中管理。": [
  "復元すると同期元の内容に戻ります。自分で追加した予定は詳細から管理できます。",
  "Restore to use the synced version. Manage personal events from their details."
 ],
 "已编辑": [
  "編集済み",
  "Edited"
 ],
 "已隐藏": [
  "非表示",
  "Hidden"
 ],
 "恢复": [
  "復元",
  "Restore"
 ],
 "还没有修改过同步活动。": [
  "同期した予定の変更はありません。",
  "No changes to synced events."
 ],
 "活动名称": [
  "予定名",
  "Event name"
 ],
 "例如　生配信、朗读会、演唱会": [
  "生配信、朗読会、ライブなど",
  "Stream, reading, concert…"
 ],
 "日期 · 日本时间": [
  "日付・日本時間",
  "Date · JST"
 ],
 "开始时间": [
  "開始時刻",
  "Start"
 ],
 "结束时间": [
  "終了時刻",
  "End"
 ],
 "全天": [
  "終日",
  "All day"
 ],
 "时间留空为待定，结束早于开始按次日处理": [
  "空欄は未定。終了が開始より早い場合は翌日。",
  "Blank for TBD. Earlier end times are next day."
 ],
 "地点或平台": [
  "会場・配信先",
  "Venue or platform"
 ],
 "活动链接": [
  "関連リンク",
  "Event link"
 ],
 "备注": [
  "メモ",
  "Notes"
 ],
 "仅保存到本机": [
  "端末内のみ保存",
  "Saved on this device"
 ],
 "保存活动": [
  "保存",
  "Save event"
 ],
 "请检查活动名、起止时间和网址": [
  "予定名、時刻、URL をご確認ください",
  "Check the event name, times and URL"
 ],
 "已保存活动": [
  "予定を保存しました",
  "Event saved"
 ],
 "没有可导出的活动": [
  "書き出す予定がありません",
  "No events to export"
 ],
 "时间待定": [
  "時間未定",
  "Time TBD"
 ],
 "上一年": [
  "前年",
  "Previous year"
 ],
 "下一年": [
  "翌年",
  "Next year"
 ],
 "次日": [
  "翌日",
  "Next day"
 ],
 "官方公告": [
  "公式発表",
  "Official"
 ],
 "广播节目表": [
  "ラジオ番組表",
  "Radio"
 ],
 "动态线索": [
  "ポストの候補",
  "Suggested"
 ],
 "请提供包含 events 数组的文件": [
  "events 配列が必要です",
  "An events array is required"
 ],
 "条格式有误": [
  "の形式が不正です",
  "has an invalid format"
 ],
 "上下取景": [
  "上下の位置",
  "Vertical"
 ],
 "全屏取景": [
  "全画面で調整",
  "Full preview"
 ],
 "拖动平移 · 滚轮缩放": [
  "ドラッグで移動・ホイールで拡大縮小",
  "Drag to move · Scroll to zoom"
 ],
 "时间待核实": [
  "日時を要確認",
  "Check time"
 ],
 "部分未更新": [
  "一部未更新",
  "Partially synced"
 ],
 "保存图片": [
  "画像を保存",
  "Save image"
 ],
 "无法生成图片": [
  "画像を作成できません",
  "Could not create image"
 ],
 "同步设置": [
  "同期設定",
  "Sync"
 ],
 "每日": [
  "毎日",
  "Daily"
 ],
 "显示待核实的日程": [
  "未確認の予定を表示",
  "Show unconfirmed events"
 ],
 "每 15 分钟": [
  "15分ごと",
  "Every 15 min"
 ],
 "同步公开动态": [
  "公開投稿を同期",
  "Sync public posts"
 ],
 "手机壁纸": [
  "スマホ壁紙",
  "Phone wallpaper"
 ],
 "完整长图": [
  "詳細リスト",
  "Full list"
 ],
 "保存 PNG": [
  "PNG を保存",
  "Save PNG"
 ],
 "内容较多，部分标题会缩短": [
  "長い項目は省略されます",
  "Some text is shortened"
 ],
 "日程较多，已加长图片": [
  "予定数に合わせて縦長に調整",
  "Extra height for busy months"
 ],
 "居中": [
  "中央",
  "Center"
 ],
 "活动": [
  "予定",
  "Events"
 ],
 "按常规排期推算": [
  "通常の放送枠から推定",
  "Estimated schedule"
 ],
 "月历表格": [
  "月間カレンダー",
  "Month grid"
 ],
 "图片简称": [
  "画像用の略称",
  "Short title"
 ],
 "可选": [
  "任意",
  "Optional"
 ],
 "X 标签": [
  "Xのハッシュタグ",
  "X hashtags"
 ],
 "卡面": [
  "カードイラスト",
  "Card art"
 ],
 "返回": [
  "戻る",
  "Back"
 ],
 "全部": [
  "すべて",
  "All"
 ],
 "卡名或编号": [
  "カード名・番号",
  "Name or ID"
 ],
 "更新索引": [
  "一覧を更新",
  "Refresh"
 ],
 "预览不可用": [
  "プレビューなし",
  "No preview"
 ],
 "正在加载…": [
  "読み込み中…",
  "Loading…"
 ],
 "卡面暂时无法加载，请重试": [
  "画像を取得できません。再度お試しください",
  "Image unavailable. Try again."
 ],
 "已更新": [
  "更新しました",
  "Updated"
 ],
 "已保留本地索引": [
  "保存済みの一覧を表示中",
  "Showing saved index"
 ],
 "暂时无法加载壁纸，请检查网络": [
  "壁紙を読み込めません。接続を確認してください",
  "Unable to load wallpaper. Check your connection."
 ],
 "工具按钮": [
  "ツールボタン",
  "Controls"
 ],
 "文字与底色": [
  "文字と背景",
  "Text & background"
 ],
 "浅色壁纸": [
  "明るい壁紙向け",
  "Light wallpaper"
 ],
 "深色壁纸": [
  "暗い壁紙向け",
  "Dark wallpaper"
 ],
 "字体": [
  "フォント",
  "Font"
 ],
 "系统字体": [
  "標準",
  "System"
 ],
 "衬线体": [
  "明朝体",
  "Serif"
 ],
 "圆体": [
  "丸ゴシック",
  "Rounded"
 ],
 "等宽体": [
  "等幅",
  "Monospace"
 ],
 "文字颜色": [
  "文字色",
  "Text color"
 ],
 "字号": [
  "文字サイズ",
  "Text size"
 ],
 "底色浓度": [
  "背景の濃さ",
  "Background opacity"
 ],
 "节日提醒": [
  "祝日・行事を表示",
  "Show holidays"
 ],
 "取景": [
  "位置調整",
  "Reframe"
 ],
 "节假日": [
  "祝日",
  "Holidays"
 ],
 "出演嘉宾": [
  "出演ゲスト",
  "Guests"
 ],
 "其他嘉宾": [
  "その他のゲスト",
  "Other guests"
 ],
 "用顿号或逗号分隔": [
  "「、」またはカンマで区切る",
  "Separate names with commas"
 ],
 "变更历史": [
  "変更履歴",
  "Change history"
 ],
 "暂无变更记录": [
  "変更履歴はありません",
  "No changes yet"
 ],
 "所有组件": [
  "すべてのパーツ",
  "All widgets"
 ],
 "侧边头像栏": [
  "サイドバー",
  "Avatar sidebar"
 ],
 "生日": [
  "誕生日",
  "Birthday"
 ],
 "角色生日": [
  "キャラクターの誕生日",
  "Character birthday"
 ],
 "声优生日": [
  "声優の誕生日",
  "Voice actor birthday"
 ],
 "当时的记录": [
  "変更時の記録",
  "Saved record"
 ],
 "已关闭": [
  "確認済み",
  "Dismissed"
 ],
 "投稿": [
  "投稿",
  "Posts"
 ],
 "转帖": [
  "リポスト",
  "Reposts"
 ],
 "引用": [
  "引用",
  "Quotes"
 ],
 "回复": [
  "返信",
  "Replies"
 ],
 "媒体": [
  "メディア",
  "Media"
 ],
 "搜索已缓存动态": [
  "保存済みの投稿を検索",
  "Search cached posts"
 ],
 "没有符合条件的动态": [
  "一致する投稿がありません",
  "No matching posts"
 ],
 "重置筛选": [
  "絞り込みを解除",
  "Clear filters"
 ],
 "全部标为已读": [
  "全件を既読にする",
  "Mark all as read"
 ],
 "全部已读": [
  "全件既読",
  "Read all"
 ],
 "首次看到": [
  "初回取得",
  "First seen"
 ],
 "转帖时间": [
  "リポスト日時",
  "Reposted"
 ],
 "展开全文": [
  "全文を表示",
  "Read full post"
 ],
 "按时间排序": [
  "新着順",
  "Newest first"
 ],
 "未返回帖子": [
  "投稿なし",
  "No posts returned"
 ],
 "请求过多，稍后重试": [
  "アクセス制限中",
  "Rate limited"
 ],
 "页面格式变化": [
  "ページ形式が変更されました",
  "Page format changed"
 ],
 "图片未加载": [
  "画像を開く",
  "Open image"
 ],
 "上一张": [
  "前へ",
  "Previous"
 ],
 "下一张": [
  "次へ",
  "Next"
 ],
 "搜索失败": [
  "検索できませんでした",
  "Search failed"
 ],
 "自动更新动态": [
  "投稿の自動更新",
  "Update posts automatically"
 ],
 "关闭后只在手动刷新或按链接补帖时查询动态，已开始的请求可能继续完成。": [
  "オフの場合、手動更新とリンクによる取得のみ行います。処理中の取得は完了する場合があります。",
  "When off, only manual refresh and pasted links fetch posts. Requests already in progress may finish."
 ],
 "已暂停": [
  "一時停止中",
  "Paused"
 ],
 "红点代表未读。动态在可见区域停留约一秒后标为已读。": [
  "赤い点は未読です。約1秒間表示された投稿を既読にします。",
  "Red dots indicate unread posts. A post is marked read after about a second in view."
 ],
 "自动更新已暂停": [
  "自動更新を停止中",
  "Auto updates paused"
 ],
 "公开来源": [
  "公開情報",
  "Public sources"
 ],
 "新动态": [
  "新着",
  "New posts"
 ],
 "立即刷新": [
  "今すぐ更新",
  "Refresh now"
 ],
 "重新加载": [
  "再読み込み",
  "Reload"
 ],
 "尚未检查": [
  "未確認",
  "Not checked"
 ],
 "上次成功": [
  "前回の取得",
  "Last success"
 ],
 "手动刷新": [
  "手動更新",
  "Refresh manually"
 ],
 "详情暂不可用": [
  "詳細を取得できません",
  "Details unavailable"
 ],
 "本地备份与迁移": [
  "バックアップと移行",
  "Local backup and transfer"
 ],
 "包含主担当、关注列表、书签网址与名称、自建活动。文件包含私人信息，请妥善保管。": [
  "メイン担当、フォロー、ブックマーク名と URL、個人予定が含まれます。個人情報のため安全に保管してください。",
  "Includes main idol, follows, bookmark names and URLs, and personal events. Keep this private file safe."
 ],
 "导出备份": [
  "バックアップを保存",
  "Export backup"
 ],
 "导入备份": [
  "バックアップを読み込む",
  "Import backup"
 ],
 "备份无效或文件超过 10 MB": [
  "無効なバックアップ、または 10 MB を超えています",
  "Invalid backup or file over 10 MB"
 ],
 "将替换主担当和关注列表，合并书签与活动，保留本机同网址书签和同编号活动。继续导入？": [
  "担当とフォローを置き換え、ブックマークと予定を統合します。同じ URL や予定 ID は既存のものを残します。続けますか？",
  "Replace your main idol and follows, then merge bookmarks and events? Existing URLs and event IDs will be retained."
 ],
 "备份已导入": [
  "読み込みました",
  "Backup imported"
 ],
 "互动": [
  "反応",
  "Thread"
 ],
 "未找到公开互动": [
  "公開の反応は見つかりません",
  "No public responses found"
 ],
 "本地缓存": [
  "キャッシュ",
  "Cached"
 ],
 "关闭后仅手动刷新、补帖和查看互动会查询动态，已开始的请求可能继续完成。": [
  "停止後は手動更新、リンク、反応の表示時だけ取得します。実行中のリクエストは完了する場合があります。",
  "When off, only manual refresh, pasted links and thread views fetch posts. In-flight requests may finish."
 ],
 "极简模式保留": [
  "ミニマル表示の項目",
  "Show in minimal mode"
 ],
 "仅壁纸": [
  "壁紙のみ",
  "Wallpaper only"
 ],
 "仅时钟": [
  "時計のみ",
  "Clock only"
 ],
 "自选组件": [
  "表示項目を選択",
  "Choose widgets"
 ],
 "粘贴本人帖子或转帖的原文链接": [
  "本人の投稿またはリポスト元のリンクを貼り付け",
  "Paste the post or reposted original’s URL"
 ],
 "未能确认该帖子，请检查链接": [
  "投稿を確認できません。リンクを確認してください。",
  "Unable to verify the post. Check the link."
 ],
 "暂无新动态": [
  "新しい投稿はありません",
  "No new posts"
 ],
 "备份含私人信息，请妥善保管。": [
  "個人情報を含むので、バックアップは安全に保管してください。",
  "Keep your backup private. It contains personal information."
 ],
 "需持当日配信票 · 仅声音出演": [
  "当日の配信チケットが必要 · 声のみの出演",
  "Day pass required · Audio commentary"
 ],
 "回放截止": [
  "アーカイブ終了",
  "Replay until"
 ],
 "同看会": [
  "同時視聴",
  "Watch"
 ],
 "观看回放": [
  "アーカイブ視聴",
  "Watch replay"
 ],
 "演出结束后": [
  "公演終了後",
  "After the show"
 ],
 "侧栏": [
  "サイドバー",
  "Sidebar"
 ],
 "显示头像": [
  "アイコン表示",
  "Avatars"
 ],
 "未读红点": [
  "未読マーク",
  "Unread dots"
 ],
 "批量选择": [
  "一括設定",
  "Select"
 ],
 "仅关注": [
  "フォローのみ",
  "Following"
 ],
 "恢复备份中的担当、关注、侧栏及极简设置，合并书签与活动？": [
  "バックアップの担当、フォロー、サイドバー、ミニマル設定を復元し、ブックマークと予定を統合しますか？",
  "Restore your saved idol, follows, sidebar and minimal mode settings and merge bookmarks and events?"
 ],
 "本页没有匹配的动态": [
  "このページに該当する投稿はありません",
  "No matches on this page"
 ],
 "没有更早的动态": [
  "これ以上の投稿はありません",
  "No older posts"
 ],
 "恢复排期": [
  "日程再決定",
  "Rescheduled"
 ],
 "延期待定": [
  "延期・日程未定",
  "Postponed"
 ],
 "全员复查": [
  "全員を再確認",
  "Check all accounts"
 ],
 "活动页": [
  "イベント一覧",
  "Event pages"
 ],
 "账号": [
  "アカウント",
  "Accounts"
 ],
 "姓名搜索": [
  "名前検索",
  "Name searches"
 ],
 "待重试": [
  "再試行待ち",
  "Retry pending"
 ],
 "直播链接": [
  "配信先",
  "Watch live"
 ],
 "最近一次全员复查": [
  "前回の全員確認",
  "Last full check"
 ],
 "下期": [
  "次回",
  "Next"
 ],
 "仅在本机隐藏此活动？": [
  "この予定をこの端末で非表示にしますか？",
  "Hide this event on this device?"
 ],
 "全部日程": [
  "すべて",
  "All"
 ],
 "删除整个系列，包含往期和单独调整？": [
  "過去分と個別の変更も含めてすべて削除しますか？",
  "Delete the series, including past episodes and exceptions?"
 ],
 "删除此活动？": [
  "この予定を削除しますか？",
  "Delete this event?"
 ],
 "单次活动": [
  "単発",
  "One-time"
 ],
 "复制为新活动": [
  "複製",
  "Duplicate"
 ],
 "导出 12 个月": [
  "12か月分を書き出す",
  "Export 12 months"
 ],
 "已恢复原日程": [
  "元の予定に戻しました",
  "Original schedule restored"
 ],
 "已结束": [
  "終了",
  "Ended"
 ],
 "已调整": [
  "変更済み",
  "Changed"
 ],
 "已跳过": [
  "スキップ",
  "Skipped"
 ],
 "恢复原排期": [
  "元に戻す",
  "Reset episode"
 ],
 "我的日程": [
  "マイ予定",
  "My events"
 ],
 "手动维护": [
  "手動管理",
  "Manual"
 ],
 "新规则将移除 {n} 条单次调整，继续保存？": [
  "新しい日程で個別変更が {n} 件外れます。保存しますか？",
  "The new schedule removes {n} exceptions. Continue?"
 ],
 "搜索全部日期": [
  "全期間を検索",
  "Search all dates"
 ],
 "搜索本月": [
  "今月を検索",
  "Search this month"
 ],
 "撤销上次修改": [
  "直前の操作を取り消す",
  "Undo last change"
 ],
 "整个系列": [
  "全期間",
  "Entire series"
 ],
 "日历设置": [
  "カレンダー設定",
  "Calendar settings"
 ],
 "日程已在其他页面更改，请重新打开": [
  "別のタブで変更されました。開き直してください",
  "Changed in another tab. Reopen to refresh."
 ],
 "联网复查全员": [
  "全員の公開情報を確認",
  "Check all public sources"
 ],
 "自建": [
  "自分の予定",
  "Personal"
 ],
 "请选择有效的重复日期和结束方式": [
  "繰り返しの日付と終了条件を確認してください",
  "Check the schedule and end condition"
 ],
 "调整整个系列的排期": [
  "番組全体の日程を変更",
  "Reschedule every episode"
 ],
 "不设结束": [
  "終了なし",
  "No end"
 ],
 "个月": [
  "か月",
  "months"
 ],
 "周": [
  "週",
  "weeks"
 ],
 "天": [
  "日",
  "days"
 ],
 "年": [
  "年",
  "years"
 ],
 "截止日期": [
  "終了日",
  "End date"
 ],
 "指定期数": [
  "回数指定",
  "After episodes"
 ],
 "播出日": [
  "放送日",
  "Airing days"
 ],
 "时间重叠": [
  "時間が重複",
  "Time conflict"
 ],
 "期数": [
  "回数",
  "Episodes"
 ],
 "结束方式": [
  "終了条件",
  "Ends"
 ],
 "重复": [
  "繰り返し",
  "Repeat"
 ],
 "间隔": [
  "間隔",
  "Every"
 ],
 "不重复": [
  "繰り返さない",
  "Does not repeat"
 ],
 "每天": [
  "毎日",
  "Daily"
 ],
 "每周": [
  "毎週",
  "Weekly"
 ],
 "每月": [
  "毎月",
  "Monthly"
 ],
 "每月同日": [
  "毎月同じ日",
  "Monthly by date"
 ],
 "每月第几个星期几": [
  "毎月第○曜日",
  "Monthly by weekday"
 ],
 "每月最后一个星期几": [
  "毎月最終曜日",
  "Last weekday"
 ],
 "每年": [
  "毎年",
  "Yearly"
 ],
 "共 {n} 期": [
  "全{n}回",
  "{n} episodes"
 ],
 "截至": [
  "終了",
  "Until"
 ],
 "导入 {n} 条日程和修改？保留本机已有记录。": [
  "予定と変更を {n} 件追加しますか？既存の内容は保持されます。",
  "Add {n} events and changes? Existing entries will be kept."
 ],
 "导入本地日历": [
  "予定を読み込む",
  "Import calendar"
 ],
 "导出本地日历": [
  "予定を書き出す",
  "Export calendar"
 ],
 "没有可新增的日程": [
  "追加できる予定がありません",
  "No new events"
 ],
 "自动查找公开活动": [
  "公開予定を自動で確認",
  "Automatically check public events"
 ],
 "显示推算日程": [
  "推定の予定を表示",
  "Show estimated events"
 ],
 "新标签页提醒": [
  "新しいタブで通知",
  "New tab reminder"
 ],
 "提前一天": [
  "1日前",
  "1 day before"
 ],
 "提前 {n} 分钟": [
  "{n}分前",
  "{n} min before"
 ],
 "不提醒": [
  "通知しない",
  "Off"
 ],
 "{n} 分钟后开始": [
  "あと{n}分で開始",
  "Starts in {n} min"
 ],
 "正在开始": [
  "開始しました",
  "Starting now"
 ],
 "请先设置开始时间": [
  "開始時刻を設定してください",
  "Choose a start time first"
 ],
 "暂无记录": [
  "記録はありません",
  "No entries yet"
 ],
 "无匹配结果": [
  "一致する予定はありません",
  "No matches"
 ],
 "添加活动时选择「每周」等重复方式": [
  "予定を追加する際に「毎週」などの繰り返しを選んでください",
  "Choose a repeat schedule when adding an event"
 ],
 "已撤销": [
  "取り消しました",
  "Change undone"
 ],
 "本地文件": [
  "ローカルファイル",
  "Local file"
 ],
 "日历文件第": [
  "カレンダーファイルの",
  "Calendar file entry"
 ],
 "本地日程": [
  "ローカル予定",
  "Local events"
 ],
 "本机日历": [
  "ローカルカレンダー",
  "Local calendar"
 ],
 "已保存日程": [
  "保存しました",
  "Event saved"
 ],
 "计划从所选月份导出 12 个月": [
  "表示月から12か月分を書き出す",
  "Export 12 months from the displayed month"
 ],
 "确定放弃未保存的修改？": [
  "保存していない変更を破棄しますか？",
  "Discard unsaved changes?"
 ],
 "隐藏此活动": [
  "この予定を非表示",
  "Hide event"
 ],
 "不再显示": [
  "非表示",
  "Hide"
 ],
 "保留本机日程": [
  "この端末の予定を保持",
  "Keep local entries"
 ],
 "自动续排至": [
  "自動延長",
  "Auto-scheduled through"
 ],
 "每月自动续排": [
  "翌月末まで自動延長",
  "Extend through next month"
 ],
 "仅已公布": [
  "発表分のみ",
  "Confirmed dates only"
 ],
 "按已公布排期": [
  "発表分を表示",
  "Published dates"
 ],
 "保留当天，移除后续": [
  "当日分を残し、翌日以降を削除",
  "Keep this date and remove later shows"
 ],
 "当天和后续一起移除": [
  "当日分も含めて削除",
  "Remove this date and all later shows"
 ],
 "只看已公布": [
  "発表分のみ表示",
  "Show confirmed only"
 ],
 "恢复自动续排": [
  "自動延長を再開",
  "Resume automatic scheduling"
 ],
 "排期已更新": [
  "放送予定を更新しました",
  "Schedule updated"
 ],
 "续排一个月": [
  "1か月延長",
  "Extend by one month"
 ],
 "续排": [
  "延長",
  "Extend"
 ],
 "当前排至": [
  "現在の終了日",
  "Scheduled through"
 ],
 "暂无排期": [
  "予定なし",
  "Not scheduled"
 ],
 "推算": [
  "推定",
  "Estimated"
 ],
 "请选择重复方式": [
  "繰り返しを選択してください",
  "Choose a repeat pattern"
 ],
 "日历": [
  "カレンダー",
  "Calendar"
 ],
 "日程详情": [
  "予定の詳細",
  "Event details"
 ],
 "日程名称": [
  "タイトル",
  "Title"
 ],
 "日程链接": [
  "リンク",
  "Event link"
 ],
 "删除日程": [
  "予定を削除",
  "Delete event"
 ],
 "编辑日程": [
  "予定を編集",
  "Edit event"
 ],
 "添加日程": [
  "予定を追加",
  "Add event"
 ],
 "管理日程": [
  "予定の管理",
  "Manage"
 ],
 "配信": [
  "配信",
  "Stream"
 ],
 "其他": [
  "その他",
  "Other"
 ],
 "计划参加": [
  "参加予定",
  "Going"
 ],
 "已加入计划": [
  "参加予定に追加済み",
  "Going"
 ],
 "已移出计划": [
  "参加予定から外しました",
  "Removed from Going"
 ],
 "出演人": [
  "出演者",
  "Cast"
 ],
 "复制": [
  "複製",
  "Duplicate"
 ],
 "单次日程": [
  "単発の予定",
  "One-time"
 ],
 "重复日程": [
  "繰り返し",
  "Recurring"
 ],
 "单次调整": [
  "個別の変更",
  "Exceptions"
 ],
 "修改与恢复": [
  "変更と復元",
  "Changes"
 ],
 "恢复原日程": [
  "元の予定に戻す",
  "Restore original"
 ],
 "已更新日程": [
  "予定を更新しました",
  "Event updated"
 ],
 "日程已移除": [
  "削除しました",
  "Event removed"
 ],
 "删除此日程？": [
  "この予定を削除しますか？",
  "Delete this event?"
 ],
 "编辑重复日程": [
  "繰り返し予定を編集",
  "Edit recurring event"
 ],
 "删除重复日程": [
  "繰り返し予定を削除",
  "Delete recurring event"
 ],
 "仅此次": [
  "この予定のみ",
  "This event only"
 ],
 "其他日期不变": [
  "ほかの日程は変更しません",
  "Keep all other dates"
 ],
 "删除此日期之后": [
  "この日より後を削除",
  "Delete after this date"
 ],
 "保留当天及以前的日程": [
  "当日とそれ以前の予定を残します",
  "Keep this date and all earlier dates"
 ],
 "此次及以后": [
  "この予定と以降の予定",
  "This and future events"
 ],
 "包含当天，保留之前的日程": [
  "当日を含め、それ以前の予定は残します",
  "Include this date and keep earlier events"
 ],
 "暂停一段时间": [
  "期間を指定して休止",
  "Pause for a date range"
 ],
 "选择起止日期": [
  "開始日と終了日を選択",
  "Choose start and end dates"
 ],
 "包括过去的日程": [
  "過去の予定も含みます",
  "Including past events"
 ],
 "之前的日程不变": [
  "以前の予定は変更しません",
  "Keep earlier dates"
 ],
 "更改整个系列": [
  "すべての回に適用",
  "Apply to the whole series"
 ],
 "当前时段": [
  "この期間",
  "Current segment"
 ],
 "调整这一段的日程": [
  "この期間の予定を変更",
  "Edit this part of the schedule"
 ],
 "同时移除其他 {n} 段日程": [
  "ほかの {n} 件の期間も削除します",
  "Also remove {n} other segments"
 ],
 "删除整个系列，包括以往日程？": [
  "過去の予定を含めてすべて削除しますか？",
  "Delete the whole series, including past events?"
 ],
 "保留当天，删除此日期之后的日程？": [
  "当日を残し、その後の予定を削除しますか？",
  "Keep this date and remove later events?"
 ],
 "删除此次及以后的日程？": [
  "この予定と以降の予定を削除しますか？",
  "Remove this and all future events?"
 ],
 "日程已暂停": [
  "予定を休止しました",
  "Events paused"
 ],
 "开始日期": [
  "開始日",
  "Start date"
 ],
 "结束日期（含当天）": [
  "終了日（当日を含む）",
  "End date (inclusive)"
 ],
 "日期范围重叠": [
  "期間が重なっています",
  "Dates overlap"
 ],
 "暂停": [
  "休止",
  "Paused"
 ],
 "共 {n} 次": [
  "全 {n} 回",
  "{n} occurrences"
 ],
 "沿用原日期": [
  "元の開催日を使用",
  "Keep listed dates"
 ],
 "请选择新的重复方式": [
  "繰り返し方を選んでください",
  "Choose a new repeat pattern"
 ],
 "用新的重复规则替换所选范围的原日程？": [
  "選択範囲の予定を新しい繰り返しに変更しますか？",
  "Replace the selected dates with the new schedule?"
 ],
 "下次": [
  "次回",
  "Next"
 ],
 "暂无日程": [
  "予定なし",
  "No upcoming dates"
 ],
 "恢复日期": [
  "再開日",
  "Resume on"
 ],
 "已删除整个系列": [
  "すべて削除済み",
  "Series removed"
 ],
 "保留至": [
  "最終日",
  "Kept through"
 ],
 "移除自": [
  "削除開始日",
  "Removed from"
 ],
 "指定次数": [
  "回数指定",
  "After a number of times"
 ],
 "次数": [
  "回数",
  "Occurrences"
 ],
 "重复日": [
  "曜日",
  "Repeat on"
 ],
 "可多选": [
  "複数選択可",
  "Select any"
 ],
 "本地系列": [
  "ローカルの繰り返し",
  "Local series"
 ],
 "调整本地系列的所有日期": [
  "ローカルの全日程を変更",
  "Edit all dates in the local series"
 ],
 "新规则将替换另外 {n} 段日程，继续保存？": [
  "他の {n} 件の繰り返し区間を新しいルールで置き換えますか？",
  "Replace {n} other schedule segments with this rule?"
 ],
 "标记参加": [
  "参加予定に追加",
  "Mark as going"
 ],
 "恢复原日程会移除以下本地替代日程，继续吗？": [
  "元の予定を復元し、次の代替予定を削除しますか？",
  "Restore the original and remove these local replacements?"
 ],
 "保留原规则": [
  "元のルールを維持",
  "Keep existing rule"
 ],
 "续排至下次": [
  "次回まで延長",
  "Extend to next date"
 ],
 "已达到可排日期上限": [
  "これ以上延長できません",
  "No later date available"
 ],
 "开始日期与前一段重叠，请调整日期": [
  "前の期間と重なります。開始日を変更してください",
  "Change the start date to avoid the preceding segment"
 ],
 "与下一段重叠，请缩短日期范围或选择「此次及以后」": [
  "次の期間と重なります。終了日を早めるか「今回以降」を選んでください",
  "Choose an earlier end date or edit this and future dates"
 ],
 "撤销": [
  "元に戻す",
  "Undo"
 ],
 "重做": [
  "やり直す",
  "Redo"
 ],
 "已重做": [
  "やり直しました",
  "Redone"
 ],
 "导入日程": [
  "予定を取り込む",
  "Import events"
 ],
 "核对日程": [
  "予定を確認",
  "Review events"
 ],
 "保留本机": [
  "端末の予定を優先",
  "Keep local"
 ],
 "使用备份": [
  "バックアップを優先",
  "Use backup"
 ],
 "另存副本": [
  "コピーを作成",
  "Keep both"
 ],
 "补入缺少的日期": [
  "不足する日付を補う",
  "Fill gaps"
 ],
 "本机": [
  "端末",
  "Local"
 ],
 "备份": [
  "バックアップ",
  "Backup"
 ],
 "日程冲突": [
  "予定の競合",
  "Conflicts"
 ],
 "相同": [
  "一致",
  "Identical"
 ],
 "全部保留本机": [
  "すべて端末を優先",
  "Keep all local"
 ],
 "全部使用备份": [
  "すべてバックアップを優先",
  "Use all backups"
 ],
 "导入": [
  "取り込む",
  "Import"
 ],
 "只可撤销日程改动": [
  "予定の変更のみ元に戻せます",
  "Only calendar changes can be undone"
 ],
 "备份导入": [
  "バックアップの取り込み",
  "Backup import"
 ],
 "导入期间日程已更改，请重新选择文件": [
  "予定が変更されました。ファイルを選び直してください",
  "Calendar changed. Select the file again."
 ],
 "将用备份替换 {n} 项本机记录，继续吗？": [
  "端末の {n} 件をバックアップで置き換えますか？",
  "Replace {n} local records with the backup?"
 ],
 "请选择要导入的日程": [
  "取り込む予定を選択してください",
  "Choose events to import"
 ],
 "包含单次调整": [
  "個別変更あり",
  "Includes exceptions"
 ],
 "查看更多": [
  "もっと見る",
  "Show more"
 ],
 "查看时间冲突": [
  "重複を確認",
  "Review overlaps"
 ],
 "首次重叠": [
  "最初の重複",
  "First overlap"
 ],
 "重叠日程": [
  "重複する予定",
  "Overlapping events"
 ],
 "更多": [
  "その他",
  "More"
 ],
 "上一页": [
  "前のページ",
  "Previous page"
 ],
 "下一页": [
  "次のページ",
  "Next page"
 ],
 "书签已在其他标签页更改，请重新打开": [
  "別のタブでブックマークが変更されました。もう一度開いてください",
  "Bookmarks changed in another tab. Reopen the editor to try again."
 ],
 "可在 Chrome 和 Firefox 之间迁移担当、关注、侧栏、书签和日程。": [
  "担当、フォロー、サイドバー、ブックマーク、予定を Chrome と Firefox の間で移行できます。",
  "Transfer your idol, follows, sidebar, bookmarks and calendar between Chrome and Firefox."
 ],
 "导入时一并恢复主页模式、组件显隐、提醒和日历显示偏好": [
  "ホームの表示モード、ウィジェットの表示、通知とカレンダー表示の設定も復元する",
  "Also restore home mode, widget visibility, alerts and calendar display preferences"
 ],
 "将同时恢复备份中的主页模式、组件显隐、提醒和日历显示偏好。": [
  "ホームの表示モード、ウィジェットの表示、通知とカレンダー表示の設定も復元します。",
  "The backup will also restore home mode, widget visibility, alerts and calendar display preferences."
 ],
 "不含壁纸、动态、已读状态和联网开关。备份含私人信息，请妥善保管。": [
  "壁紙、投稿、既読状態、自動更新の設定は含まれません。個人情報を含むため、安全に保管してください。",
  "Wallpapers, posts, read status and automatic update settings are excluded. Keep this file private."
 ],
 "仅迁移日历": [
  "カレンダーのみ移行",
  "Calendar only"
 ],
 "导入期间设置已更改，请重新选择文件": [
  "確認中に設定が変更されました。ファイルを選び直してください",
  "Settings changed during import. Select the file again."
 ]
}
