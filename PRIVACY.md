# SC283 2.8.3 个人信息与网络访问说明

本扩展替换桌面浏览器的新标签页。日历、设置与个人修改保存在当前浏览器中。扩展不提供日程云同步，不包含使用统计或广告跟踪。使用联网功能时，外部服务可能获得 IP 地址、请求时间和请求内容等网络信息。

## 本地存储与迁移

主担当、关注账号、头像和红点选择、界面偏好、书签、日程、参加标记、重复规则、续排、暂停和结束日期、单次调整、提醒、日程撤销与重做记录、动态缓存、已读状态与最后检查时间保存在浏览器的扩展存储中。壁纸、离线卡面和文件夹句柄使用本地数据库或缓存。文件夹授权仅限 Chromium。

本版不含公开日程库或外部订阅。升级时清除旧服务地址和公共缓存，并尝试撤销旧订阅的额外主机权限。用户主动配置过的外部日历若有对应的最后一次副本，会作为静态资料留在本机。已有自建活动、修改和隐藏记录保留。没有向项目服务器上传日程或订阅地址的功能。

重复日期、时间重叠和导入差异在本机计算，无需联网。撤销记录含日程修改前后的内容，通常最多保留 30 步，记录较大时会减少。导出的 JSON 和 ICS 不含撤销或重做记录。节目表复查得到的最终回标记保存在本机。本地新标签页提醒默认关闭。提醒和关闭记录无需系统通知权限。旧版日历的自定义分类信息可保留在原始本地记录及 JSON 备份内，不在日历界面或 ICS 中显示。JSON 备份和 ICS 文件可能包含活动日期、人员、私人链接、地址和备注。整份偏好备份还包括书签名称和网址、关注选择等内容。导出文件由用户保管。移除扩展前请导出所需数据，移除后下载文件仍会保留。

完整备份新增主页两种模式开关、组件显隐、节日与变更提醒范围、时区显示方式、日历筛选视图、推算与待核实日程开关。导入时可以保留目标浏览器的这些设置。自动联网开关、搜索引擎、壁纸、已读状态和权限不随备份迁移。日程内的提醒仍随日程迁移。遇到 HTTP 429 限流时，后台在本次浏览器会话中暂存来源主机名和下次允许重试的时间，避免后台休眠后立即再次请求。

## 访问外部服务的时机

- 日历默认手动维护。选择“联网复查全员”或开启“自动查找公开活动”时，扩展可向 Yahoo 日本实时搜索发送固定的公开官方账号、28 位声优姓名和“同時視聴”“生配信”等搜索词，并在本地匹配公开动态、转帖及引用。日历按需核对偶像大师官网、Niconico 的 Voice Garage 与 Onetone 频道公告（ch.nicovideo.jp）、公主连结活动官网（fes.priconne-redive.jp）及其公开节目和出演数据（fes2027.g.kuroco.app）。仅查询支持的站点和公告路径。请求不包含用户勾选的头像、关注列表或红点偏好。
- 动态查询会向 Yahoo 日本实时搜索发送公开账号标识、提及查询或帖子链接。查看互动时按所选帖子请求回复或引用。查询时间线、转帖者、上文和引用时，向 FxTwitter 发送公开账号名或公开账号编号、翻页参数和帖子 ID。不会把本地笔记、书签列表或帖子正文提交给 FxTwitter。发布者无法保证第三方索引的覆盖、保留期限和准确性。
- 动态更新不打开或控制 X 标签页，不访问登录会话、密码或 Cookie。会检查成员、相关公开账号及经常被引用的账号。扩展请求公开转帖名单，提取与官方和 28 位声优匹配的账号。候选原帖、首页位置及已核实的关系保存在本地。手动加载的历史正文只在当前面板中使用。为查看互动，浏览器会话中每个账号临时保留最多 300 个历史原帖编号和作者名。其他转帖者的资料不写入动态缓存。
- 图片与视频来自 X 的媒体域名和 Yahoo 的图片代理。展示图片或播放视频会向资源地址发出请求。扩展的后台公开数据请求省略登录凭据，外部帖子链接禁止发送来源页信息。
- 上述日程查询还可请求偶像大师官网、Lantis、Eventernote、radiko 和 imas-db 等公开资料。卡面索引和图片可能访问 shinycolors.moe、wiki.xygg.de、wikiwiki.jp、ShinyColors Wiki、GameDB 和 GameΩ。
- 搜索在提交后交给选定的引擎。Firefox 使用其内置搜索接口，不更改默认引擎。扩展内的书签不读取浏览器书签库。Chromium 使用浏览器本地图标接口，Firefox 使用内置图标、首字母或自选图标。新标签页不再为未知书签主动访问站点的 favicon.ico。

## 控制选项

“同步与数据”中可分别设置动态自动更新和日历的“自动查找公开活动”。日历自动查找默认关闭。关闭动态自动更新也会暂停自动从近期动态查找活动。手动复查日历仍会查询固定名单以及相关公开资料。关闭日历查找不影响动态与卡面索引的更新。已经发出的请求可能继续完成。

## English summary for reviewers

SC283 2.8.3 stores the calendar and its recurrence rules, exceptions, edits, reminders and undo information in the browser. The shared service and remote calendar subscriptions have been removed. The upgrade discards the former public cache and old subscription settings. It retains a matching snapshot of a previously selected custom calendar locally if available. SC283 does not upload schedules or settings. Reminders run on the new tab page. Exported files may contain personal information. A portable backup includes display preferences and leaves automatic update options on the destination unchanged. If a host rate-limits requests, its name and retry time are cached for the browser session.

Public schedule lookup is off by default. A manual refresh or explicit opt-in queries public sources for the official account, 28 performers, appearances and announcements. Search terms include public names, handles and streaming keywords. Post and artwork updates are independent of this setting. Post lookup uses account identifiers, public links, status IDs and cursors with Yahoo Japan and FxTwitter. Public repost lists are matched locally. Image and video requests go to the respective media hosts. No X tab, credentials, cookie access or scripting permission is required for post updates.

Preferences, bookmarks, post caches, read markers and images stay in the browser. There is no analytics endpoint. The selected search provider receives submitted searches, and external services may receive ordinary network metadata. Automatic post and schedule lookups can be controlled separately in settings.
