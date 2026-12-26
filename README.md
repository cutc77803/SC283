# 283プロデューサー手帳 · SC283

《偶像大师 闪耀色彩》非官方 Chrome / Edge 新标签页扩展，提供出演日历、生日提醒、卡片壁纸、成员动态和搜索入口。

**[下载 SC283 v2.6.3 ZIP · Download · ダウンロード](https://github.com/cutc77803/SC283/releases/download/v2.6.3/SC283-v2.6.3.zip)**　|　[所有版本](https://github.com/cutc77803/SC283/releases)　|　[日本語・中文・English 使用说明](README.txt)

## 安装与更新

1. 将 ZIP 解压到固定目录。使用 Chrome 120+ 或对应版本的 Edge。
2. 打开 `chrome://extensions` 或 `edge://extensions`，启用开发者模式。
3. 点击“加载已解压的扩展程序”，选择内含 `manifest.json` 的 **SC283** 文件夹。打开新标签页即可使用。

更新时保留原安装，覆盖原 SC283 目录中的文件，再点击扩展管理页的重新加载按钮。卸载可能导致本地数据丢失。

## v2.6.3

- 默认启用 HTTP 批量同步。安装、更新、启动时以及浏览器运行期间约每 15 分钟请求 28 位声优和官方账号。点击头像直接读取缓存，刷新按钮可手动更新。
- 请求由使用者的浏览器直接发送，服务端可见出口 IP。公开账号列表和响应可能被网络中间方读取或修改。可在“同步与数据”关闭 HTTP，改为 HTTPS 分批更新。已手动关闭的设置会保留。

## v2.6.2

- 打开声优头像时通过 HTTPS 查找近期公开推文，后台每 15 分钟轮换检查 4 人。通过 Yahoo! 日本实时搜索中的回复寻找原帖，再用 FxTwitter 核对作者和推文 ID。没有公开回复或未被索引的推文可能缺失。
- 点击刷新可以重试。未取得新内容时保留缓存，也可以直接打开 X 主页。无需登录或填写密钥。
- 可选的 HTTP 批量同步默认关闭。开启后会向第三方明文发送公开账号列表，服务端可看到来源 IP。

## v2.6.1

- 固定英文月份栏宽度，切换月份时保持导航和 Today 按钮位置不变。
- HTTP 动态同步默认关闭，保留用户明确保存的选择。开启后服务端可以看到请求来源 IP 和公开账号列表。

## v2.6.0

- 左侧头像在已读、未读和选中时均与光圈居中。搜索栏的悬停光圈仅覆盖引擎图标。
- 设置右上角可选 English (US) 或 English (Australia)。旧版 English 保持美国日历。
- 澳洲版显示澳大利亚日、澳新军团日、耶稣受难日、复活节及次日、节礼日等，含元旦、澳大利亚日、圣诞节和节礼日的周末补休。保留情人节等纪念日。各州或领地特有的假期及补休未收录。[澳洲各州假期表](https://www.fairwork.gov.au/employment-conditions/public-holidays)

## Install

Extract the ZIP, enable Developer mode in Chrome or Edge extensions, and choose **Load unpacked**. Select the SC283 folder containing manifest.json. Choose your language in Settings. The Australian calendar includes shared dates and observances, excluding state-specific holiday rules.

## 導入方法

ZIP を展開し、Chrome または Edge の拡張機能画面でデベロッパーモードを有効にします。「パッケージ化されていない拡張機能を読み込む」で SC283 フォルダーを選択してください。

## 数据与素材

个人日程和自定义壁纸保存在本机。扩展会访问外部站点更新日程与公开动态。“同步公开帖子 (HTTP)”会明文发送公开账号列表，可在同步设置中关闭。部分节目时间为推算值，请以主办方公告为准。

本项目为非官方粉丝作品。角色、图片、名称及商标归各自权利人所有。
