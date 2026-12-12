# 超星题目导出器

> 把超星考试、作业、自测的题目导成 Word/PDF，音视频单独打包

![platform](https://img.shields.io/badge/platform-Chrome-64748b) ![platform](https://img.shields.io/badge/platform-Edge-64748b) ![stack](https://img.shields.io/badge/stack-JavaScript-94a3b8) ![stack](https://img.shields.io/badge/stack-Chrome%20MV3-94a3b8)

![超星题目导出器](docs/screenshots/01.png)

## 简介

针对超星学习通考试、作业、课堂自测三类页面的 MV3 浏览器扩展：按行形态统一解析题干、选项、我的答案、正确答案、答案解析与得分，导出成 Word(.docx)、PDF（浏览器打印）或 Markdown，同时把页面里的听力音频与视频按 objectid 解析直链后单独放进 media/ 目录，连同 data.json 一起打成一个压缩包。不接 AI，纯离线解析；只读取不写入，不发请求改答案、不点提交。

**要点**

- 不接 AI：导出的就是页面上那些题，不猜、不补、不改
- 只读取不写入：不发请求改答案、不点提交
- 答案只从页面已显示的字段里取，答题中的页面拿不到也不会去猜
- PDF 不假装生成：给排好版的 html + 打印，比任何前端 PDF 库都稳
- 媒体并发 3 抓取，单个失败不影响其它文件
- 页面改版时只需要改 extract.js 里那几条行规则
- 题库 JSON 与 Word 同一份数据两种出口：练和看各取所需
- 导出设置记在 chrome.storage 里，下次打开还是上次那套

## 功能（共 11 项）

### 主要功能（8）

- **考试 / 作业 / 课堂自测都能导出** — 三类页面分别有选择器，套一层通用兜底
- **多份材料加入队列拼成一份** — 标题「第一份标题等N项」，题号全局连续
- **队列可编辑** — ↑ ↓ 调顺序、✕ 删除、一键清空，顺序就是拼进文档的顺序
- **合并 / 分开两种导出** — 合并出一份，分开每份各出一份 docx 打成一个包
- **版式照卷子走** — 题号与题干同一行、题型归到分节标题、≤14 字选项自动两列
- **正确答案绿字、我的答案蓝字、错题在题号前打 ※** — 三个开关都能关掉
- **对勾（完全正确）直接拿「我的答案」当正确答案** — 半对与错不推定
- **题图抓成字节嵌进 docx** — 原图另存 zip 的 media/fig-N，拿不到也不影响导出

### 解析（1）

- **填空题的答案从输入框里读** — 已批阅页面的填空 / 简答答案常常是只读 input 或 contenteditable，innerText 读不到；现在直接取 value，占位提示会被丢掉。

### 导出（2）

- **导出设置搬进队列页** — 我的答案 / 正确答案 / 解析 / 得分 / 错题标记 / LaTeX 六个开关与格式选择，和队列在同一页调完。
- **题库 JSON 一种新格式** — 按刷题宝典的 schema 一题一条输出，可直接导入练习；设置记在 chrome.storage，下次打开还是上次那套。

## 截图

<details>
<summary>展开全部 2 张</summary>

![截图 2](docs/screenshots/02.png)

</details>

## 批量导入与索引页（v1.12.0）

**批量导入**：在「课程目录」页点弹窗里的「抓本页链接」，一次抓出整章/整门课的作业、测验、章节自测链接；
也可以直接把链接粘进框里（每行一个）。后台逐个开标签 → 抓快照 → 入队 → 关标签，**一次只开一个**（同时开多个既抢带宽也更容易触发风控）。
失败会写清原因（多半是「页面没就绪：要登录」），不会静默跳过。

**索引页**：导出压缩包里自动多一个 `index.html` —— 按「材料 → 分节 → 题号」排好，点任意一行展开原题、选项与答案。
弹窗里也有「索引页」按钮，可单独导出。索引与正文同源（都用 `buildBlocks` 的同一份 model），不会出现「索引有、正文没有」。

| 项 | 说明 |
|---|---|
| 抓链接识别的路径 | `/work/doHomeWorkNew`、`/work/selectWorkQuestionYiPiYue`、`/exam/test/`、`/mooc-ans/work/` |
| 抓不到时 | 明确提示「这一页没找到…请到课程目录页再抓」，不猜、不拼凑 |
| 题型 | 只认单选题/多选题/判断题/填空题/简答题/名词解释/论述题/计算题/匹配题/听力题/完形填空，认不出显示「题目」 |
| 离线自测 | `node tools/test-indexpage.mjs`（15 条） |

## 技术栈

`JavaScript` `Chrome MV3`

## 直接下载

本仓库自带可运行成品：

```
https://github.com/XxxGBRCxxX/chaoxing-exporter/raw/main/dist/chaoxing-exporter-1.6.0.zip
```

[点此直接下载](https://github.com/XxxGBRCxxX/chaoxing-exporter/raw/main/dist/chaoxing-exporter-1.6.0.zip)（49,850 字节 / 0.0 MB）—— 也可以到仓库 dist/ 目录自己取。

```
SHA256  dfd6f673fcc076babad7e2bdc464f3bb263ec05b00aac04959f5e6f363073d7f
```

更新于 2026-12-11（文件在仓库里最后一次变化的时间）。

打不开 GitHub 时把下载地址套一层镜像：`https://gh-proxy.com/` + 原地址（服务器直出）。

解压得到扩展目录，Chrome / Edge 打开 chrome://extensions 开「开发者模式」→「加载已解压的扩展程序」选这个目录。

## 快速开始

## 引用的资源与接口

- Edge 扩展开发文档：https://learn.microsoft.com/microsoft-edge/extensions-chromium/
- Chrome MV3 迁移：https://developer.chrome.com/docs/extensions/develop/migrate
- OOXML 最小 docx 结构：Content_Types.xml + _rels/.rels + word/document.xml
- ZIP 格式：PKZIP Appnote（本地头 0x04034b50 / 中央目录 0x02014b50 / EOCD 0x06054b50）
- 超星媒体直链：/ananas/status/<objectid> 返回的 http 字段

## 关于 Vibe Coding

和听力插件同一套做法：先把真实页面结构摸清楚再动笔，解析规则按「行」写而不是按 class 写，所以作业、考试、自测三种页面共用一份代码；打包与文档格式全部自己实现，仓库里没有一行第三方依赖。

> 本项目的开发方式属于 Vibe Coding：由人确定方向、结构与验收标准，AI 承担大量具体编码与排查，人负责逐项核对、跑通、改口径。代码按"能跑通、说得清"的标准交付，不假装是流水线工程。

## 现状与已知不足

v1.5.0

## 交流

QQ 群：**1131347924**

<img src="assets/qq-group.png" width="240" alt="QQ 群二维码">

## 声明

- 本项目为个人学习与自用工具，代码仅供交流参考，请自行评估在你所在环境中的合规性。
- 仓库内不含任何真实账号、密钥、题库或他人隐私数据；示例配置中的凭据均为占位符。
- 与项目无关的第三方平台、商标、接口归各自所有者。


<!-- kit:limits:begin -->

## 已知限制

- 只在 Chromium 内核（Chrome / Edge，MV3）验证过，Firefox 未适配。
- 导出的是页面已渲染出来的题，加密题库或懒加载未触发的题拿不到。
- 超星改版后选择器会失效，届时需要更新 content 脚本。

<!-- kit:limits:end -->

<!-- kit:footer -->

---

## 许可证

本仓库以 **MIT** 许可发布，见 [LICENSE](LICENSE)。转载、二次开发请保留版权声明。

## 反馈

- 问题与建议：本仓库 Issues
- 交流群：QQ 群 **1131347924**（[一键加群](https://qm.qq.com/q/6AIIn87Luo)）