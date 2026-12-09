# 超星题目导出器 · Chaoxing Question Exporter

把超星学习通的**考试 / 作业 / 课堂自测**题目导出成 Word、PDF 或 Markdown，音频视频单独打包进同一个压缩包。
**不接 AI**，纯离线解析，导出的就是你看到的那些题。

Edge / Chrome 111+ · Manifest V3 · 零第三方依赖。

![导出面板](docs/screenshots/01-导出面板.png)

---

## 它能导出什么

| 页面 | 地址特征 | 能拿到 |
|---|---|---|
| 作业 | `mooc-ans/mooc2/work/dowork` | 题干、选项、题型（未提交时没有答案） |
| 考试详情（已考完） | `exam-ans/exam/test/reVersionPaperMarkContentNew` | 题干、选项、我的答案、正确答案、得分、答案解析 |
| 章节自测（已做完） | `mycourse/studentstudy` | 题干、选项、我的答案、正确答案、答案解析 |

**「我的答案 / 正确答案 / 答案解析 / 得分」四个勾选框是按数据来的**：这一页没有任何一题带「我的答案」，
那个勾选框就是灰的、勾不上，不会导出一片空白。

---

## 装

1. Edge 地址栏进 `edge://extensions/`（Chrome 是 `chrome://extensions/`）
2. 打开「开发人员模式」
3. 「加载解压缩的扩展」→ 选这个文件夹（`manifest.json` 所在目录）
4. 打开超星的考试 / 作业 / 自测页，右下角会自动出现面板（也可以在工具栏点图标，或按 `Alt+E`）

---

## 用

面板上只有四块：

```
导出内容   [✓] 我的答案(3题)  [✓] 正确答案(3题)  [✓] 答案解析(1题)  [✓] 得分(1题)
格式       Word | PDF | Markdown
媒体       [✓] 音频(2)  [✓] 视频(0)
[ 导出压缩包 ]
```

点「导出压缩包」，得到一个 zip：

```
期中测试-题目导出-20261209-1230.zip
├─ 期中测试.docx          ← 或 .html（PDF 模式）/ .md
├─ 原文.md
├─ data.json              ← 完整解析结果，方便二次处理
└─ media/
   ├─ Q2.mp3
   ├─ passage3.mp3
   └─ 抓取失败.txt        ← 只在有失败时出现，逐条写明原因
```

**PDF 模式**不会假装生成 PDF：它给你一个排好版的 `.html` 并自动打开，按 `Ctrl+P` 选「另存为 PDF」即可 ——
浏览器自带的导出比任何前端 PDF 库都稳，中文字体也不会掉。

---

## 三种格式的取舍

| 格式 | 适合 | 说明 |
|---|---|---|
| **Word (.docx)** | 打印、改格式、交作业 | 真 OOXML，Word / WPS 直接开；标题加粗、选项缩进 |
| **PDF** | 存档、发人 | 见上，走浏览器打印 |
| **Markdown** | 丢进笔记、喂给别的工具 | 纯文本，`- A. xxx` 一行一个选项 |

三种格式**共用同一份文档模型**（`lib/model.js`），所以不会出现「Word 里有答案、Markdown 里没有」。

---

## 它是怎么解析的

超星这三类页面的 DOM class 各不相同，但 `innerText` 的形态高度一致：

```
1.(单选题)
配置"开始节点"时，用户需要提供哪些信息？
A
要翻译的内容和目标语言
B
模型选择信息
...
我的答案：A
正确答案：B
答案解析：...
```

所以**只认行形态，class 只用来定位容器**：

1. **找容器**：依次试 `.questionLi` / `.TiMu` / `.mark_item` / `.questionWrap` / `.questionItem` / `.queDiv` / `.TiKuTiMu`，
   第一个能命中 ≥1 个的胜出；嵌套的只留最外层（避免一题算两遍）
2. **逐行归类**：
   - `A. 正文` / `A  正文` 同行 → 选项
   - `A` 独占一行、正文在下一行 → 选项（超星的 `<span>A</span><div>正文</div>` 就是这么断行的）
   - `我的答案：` / `正确答案：` / `得分：` / `答案解析：` → 对应字段
   - 其余非空行 → 题干
3. **题型**：认 `（单选题）`、`(判断题)`、`【单选题】`；`(单选题, 2.0 分)` 只取「单选题」
4. **分节**：按题型分组，自动编号成「一、单选题（共 2 题）」

题干里 `(20.0分)` 这种尾部分值会被去掉，`AI讲解` / `纠错` / `收藏` 这类按钮文字会被跳过。

### 媒体

- `<iframe filename="Q2.mp3" data="<objectid>">` → 记下 objectid
- `<audio>/<video>` 的 `src` → 直接可用
- 兜底：题干文本里出现的 `xxx.mp3` 文件名

导出时后台拿 objectid 去 `/ananas/status/<objectid>` 换真链（先试当前站点，再退回 `mooc1.chaoxing.com`），
再取字节。并发 3，任一失败不影响其它文件。

---

## 实现要点

- **ZIP 自己写**：`lib/zip.js` 是 STORE（不压缩）实现 + 自算 CRC32，19 行头 + 中央目录 + EOCD，
  文件名走 UTF-8（通用标志位 bit 11），中文名不乱码。媒体本身已压缩，再 deflate 一遍只是白烧 CPU。
- **DOCX 自己拼**：`lib/docx.js` 只生成 `[Content_Types].xml` + `_rels/.rels` + `word/document.xml` 三个部件。
  够用、体积极小（一页题约 5 KB）、不依赖任何库。
- **面板用 Shadow DOM**：超星页面的全局 CSS 会把注入面板搞变形，关进 shadow root 之后样式只受自己控制；
  宿主铺满视口但 `pointer-events:none`，面板自己开 `auto`，页面照常可点。
- **媒体在后台取**：CDN 是跨域的，页面里 `fetch` 会被 CORS 拦；service worker 有 `host_permissions`。

---

## 出问题怎么办

页面按 F12，控制台里：

```js
__CXZ_DEBUG.parse()      // 看解析结果（原始 JSON）
__CXZ_DEBUG.scan()       // 重扫并刷新面板
```

| 症状 | 处理 |
|---|---|
| 面板显示「没识别到题目」 | 页面可能还在说明页/加载中；刷新后再按 `Alt+E` |
| 题目数对但题干错乱 | `__CXZ_DEBUG.parse()` 看是哪一行被吃进了题干，把该页面的 class 名反馈一下 |
| 选项全空 | 该页选项不是 `A. 正文` 也不是 `A` 独占一行，需要加一条行规则 |
| 媒体全部「取不到直链」 | objectid 解析失败；在页面控制台手动打开 `/ananas/status/<objectid>` 看返回 |
| 导出的 docx 打不开 | 极少数 WPS 版本对最小 OOXML 挑剔，换 Markdown 或 PDF |

---

## 边界（说清楚，不含糊）

- 只做**读取与导出**，不发请求改答案、不点提交
- 「我的答案」只在页面本来就显示了答案的页面（考完后 / 已做自测）才拿得到；**答题中的页面拿不到，也不会去猜**
- 媒体导出是**下载你本来就有权限看的文件**，不带任何解密/绕过
- 页面改版导致解析失效时，需要的只是改 `content/extract.js` 里那几条选择器和行规则

---

## 文件结构

```
manifest.json            MV3 清单
background.js            objectid → 直链 → 取字节（并发 3）
popup.html / popup.js    工具栏弹窗：题数、显示面板、自动显示开关
content/extract.js       三类页面通用解析（行形态驱动）
content/ui.js            导出面板（Shadow DOM）
content/main.js          编排：解析 → 组装 → 打包 → 下载
lib/zip.js               ZIP 写入器（STORE + CRC32）
lib/docx.js              最小 .docx 生成器
lib/model.js             文档模型 → Word / HTML / Markdown
docs/screenshots/        截图
```

---

## 更新记录

### v1.0.0
- 三类页面统一解析（作业 / 考试详情 / 章节自测）
- Word / PDF(打印) / Markdown 三种导出
- 媒体按 objectid 解析后单独打包，失败逐条记原因
- 四个可选项按数据可用性自动禁用，不让人勾空
- `Alt+E` 唤出面板；工具栏弹窗显示识别到的题数
