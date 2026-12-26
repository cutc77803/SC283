const requested=typeof localStorage==='undefined'?'ja':localStorage.getItem('sc283Language')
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
 "参考图":["参考画像","Artwork"],
 "说明性名称，无独立卡牌记录":["説明用の名称・単独のカード情報なし","Descriptive label · no separate card record"],
 "实装日待核实":["実装日確認中","Release date unconfirmed"],
 "收录日期":["掲載日","Indexed"],
 "打开目录":["フォルダーを開く","Open folder"],
 "更改目录":["保存先を変更","Change folder"],
 "首次请选中插件的 Wallpapers 文件夹":["初回は拡張機能の Wallpapers フォルダーを選択してください","First select the extension’s Wallpapers folder"],
 "此浏览器不支持文件夹授权":["フォルダーへのアクセスに対応していません","This browser cannot grant folder access"],
 "请检查文件夹权限或重新选择目录":["フォルダーの権限を確認するか、保存先を選び直してください","Check folder access or choose a folder again"],
 "已保存原图":["原画像を保存しました","Original saved"],
 "保存原图":["原画像を保存","Save original"],
 "打开所在文件夹":["保存先を開く","Show in folder"],
 "下载文件夹":["ダウンロード","Downloads"],
 "未能保存原图":["原画像を保存できませんでした","Could not save the original image"],
 "批量同步声优动态":["声優の投稿を一括取得","Bulk cast feed sync"],
 "每 15 分钟明文发送公开账号列表，服务端可见你的出口 IP。关闭后改用 HTTPS 分批更新。":["15 分ごとに公開アカウント一覧を暗号化せずに送信します。接続元 IP はサーバーに伝わります。オフの場合は HTTPS で順次更新します。","Every 15 minutes the public account list is sent unencrypted. The server sees your public IP. Turn off to rotate accounts over HTTPS."],
 "关闭提醒":["通知を閉じる","Dismiss updates"],
 "嘉宾调整":["ゲスト変更","Guest changes"],
 "公告":["お知らせ","Announcement"],
 "凌晨 0–4 时归前一天 24–28 时，留空为待定": [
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
 "共享日历 · 可选": [
  "共有カレンダー（任意）",
  "Shared calendar · Optional"
 ],
 "发行版日历": [
  "配布元の予定",
  "Publisher calendar"
 ],
 "填入共同维护的 HTTPS JSON 地址可每日订阅其他日程。个人编辑仅在本机保存。": [
  "共有 JSON の HTTPS URL を入力すると毎日更新します。個人の編集は端末内に保存されます。",
  "Subscribe to a shared HTTPS JSON feed for daily updates. Personal edits stay on this device."
 ],
 "订阅": [
  "購読",
  "Subscribe"
 ],
 "停用": [
  "解除",
  "Unsubscribe"
 ],
 "上次更新": [
  "最終更新",
  "Last updated"
 ],
 "导出共享日历": [
  "共有カレンダーを書き出す",
  "Export calendar"
 ],
 "导出自建活动 JSON": [
  "自分の予定を JSON で保存",
  "Export personal events as JSON"
 ],
 "仅导出本机新增的活动": [
  "この端末で追加した予定のみ",
  "Only events added here"
 ],
 "主页设置": [
  "ホーム設定",
  "Home settings"
 ],
 "此文件夹内没有可用图片": [
  "画像が見つかりません",
  "No supported images in this folder"
 ],
 "已停用订阅": [
  "購読を解除しました",
  "Unsubscribed"
 ],
 "需要有效的 HTTPS 链接": [
  "有効な HTTPS URL が必要です",
  "Enter a valid HTTPS URL"
 ],
 "未获得该站点的读取权限": [
  "サイトの読み取り権限がありません",
  "Read permission was not granted"
 ],
 "已订阅": [
  "購読中",
  "Subscribed to"
 ],
 "条活动": [
  "件",
  "events"
 ],
 "订阅失败 ·": [
  "購読失敗 ·",
  "Subscription failed ·"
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
 "可多选，留空为个人日程": [
  "複数選択可・未選択は個人予定",
  "Leave blank for a personal event"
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
 "共享日历": [
  "共有予定",
  "Shared calendar"
 ],
 "动态线索": [
  "ポストの候補",
  "Suggested"
 ],
 "请提供包含 events 数组的文件": [
  "events 配列が必要です",
  "An events array is required"
 ],
 "共享日历第": [
  "共有予定",
  "Shared event"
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
 "自动识别活动时间": [
  "予定を自動検出",
  "Detect event times"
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
 "预设卡面": [
  "初期カード",
  "Default card"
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
 ]
}