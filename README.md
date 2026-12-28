# 超星题目导出器

> 把超星考试、作业、自测的题目导成 Word/PDF，顺带把课程文件批量下载下来

![platform](https://img.shields.io/badge/platform-Chrome-64748b) ![platform](https://img.shields.io/badge/platform-Edge-64748b) ![stack](https://img.shields.io/badge/stack-JavaScript-94a3b8) ![stack](https://img.shields.io/badge/stack-Chrome%20MV3-94a3b8)

![超星题目导出器](docs/screenshots/01.png)

## 简介

针对超星学习通考试、作业、课堂自测三类页面的 MV3 扩展：按行形态统一解析题干、选项、我的答案、正确答案、答案解析与得分（含公式 LaTeX 还原、知识点独立成行），导出成 Word(.docx)、PDF（浏览器打印）或 Markdown，题目里的音视频与图打包在一起；1.7.0 起会捕获课程章节/资料页里出现过的课程文件，勾选即可批量下载；1.8.1 起自动答题拆成独立扩展「超星自动答题」，本扩展只做读取与导出，不发请求改答案、不点提交。

**要点**

- 只读取不写入：不发请求改答案、不点提交
- 答案只从页面已显示的字段里取，答题中的页面拿不到也不会去猜
- PDF 不假装生成：给排好版的 html + 打印，比任何前端 PDF 库都稳
- 课程文件解析按 页面直链 → download?dataId → /ananas/status 的顺序兜底，解析不出就退回浏览器直接下载
- 媒体并发 3 抓取，单个失败不影响其它文件
- 自动答题已拆为独立扩展「超星自动答题」，导出器不再动页面
- 题库 JSON 与 Word 同一份数据两种出口：练和看各取所需

## 功能（共 12 项）

### 主要功能（3）

- **考试 / 作业 / 课堂自测都能导出** — 三类页面统一按行形态解析，套一层通用兜底
- **课程文件捕获与批量下载** — 课程章节 / 资料页出现过的 PDF、PPT、Word、视频自动进列表，教学文件解析顺序：页面直链 → download?dataId → /ananas/status
- **多份材料加入队列拼成一份** — 标题「第一份标题等N项」，题号全局连续；队列可 ↑ ↓ 排序、✕ 删除、清空

### 解析（2）

- **作业填空 / 简答答案从输入框读** — 只读框、富文本框都认，占位提示会被丢掉
- **公式转 LaTeX、知识点独立成行** — img.ans-latex-moudle 的 data 属性 URL 解码后还原公式，解析里的「知识点：」另起一行

### 导出（6）

- **合并 / 分开两种导出** — 合并出一份，分开每份各出一份 docx 打成一个包
- **版式照卷子走** — 题号与题干同行、题型归到分节标题、≤14 字选项自动两列
- **正确答案绿字、我的答案蓝字、错题打 ※** — 四个标注开关都按页面是否有数据自动置灰，不让人勾空
- **题图与音视频按 objectid 抓取** — 并发 3 抓取，单个失败不影响其它文件，失败原因逐条写进 抓取失败.txt
- **题库 JSON 一种格式** — 按刷题宝典的 schema 一题一条输出，可直接导入练习
- **PDF 走扩展打印页** — 新标签页排版好自动调起打印对话框，中文字体不会掉

### 边界（1）

- **纯导出，不接 AI** — 1.8.1 起自动答题已拆为独立扩展「超星自动答题」，本扩展只读取与导出页面已有内容

## 截图

<details>
<summary>展开全部 2 张</summary>

![截图 2](docs/screenshots/02.png)

</details>

## 技术栈

`JavaScript` `Chrome MV3`

## 直接下载

本仓库自带可运行成品：

```
https://github.com/XxxGBRCxxX/chaoxing-exporter/raw/main/dist/chaoxing-exporter-1.8.1.zip
```

[点此直接下载](https://github.com/XxxGBRCxxX/chaoxing-exporter/raw/main/dist/chaoxing-exporter-1.8.1.zip)（194,358 字节 / 0.2 MB）—— 也可以到仓库 dist/ 目录自己取。

```
SHA256  18dc5015a2cb6c1b2b5791a670cee6e6e71e79746bd7379c5e15fb4a4f6fbb9a
```

更新于 2026-12-28（文件在仓库里最后一次变化的时间）。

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

v1.8.1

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