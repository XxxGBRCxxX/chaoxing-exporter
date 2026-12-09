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

## 功能

### 1. undefined



### 2. undefined



### 3. undefined



### 4. undefined



### 5. undefined



### 6. undefined



### 7. undefined



### 8. undefined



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
https://github.com/XxxGBRCxxX/chaoxing-exporter/raw/main/dist/chaoxing-exporter-1.2.0.zip
```

[点此直接下载](https://github.com/XxxGBRCxxX/chaoxing-exporter/raw/main/dist/chaoxing-exporter-1.2.0.zip)（195,936 字节 / 0.2 MB）—— 也可以到仓库 dist/ 目录自己取。

```
SHA256  8f43b3751d00d6b6a9eeed7d0ff098c0634b5d255fa2c58ed74c883d441d5a3c
```

更新于 2026-12-09（文件在仓库里最后一次变化的时间）。

打不开 GitHub 时把下载地址套一层镜像：`https://gh-proxy.com/` + 原地址（服务器直出）。

解压后 manifest.json 就在最外层：edge://extensions → 开发人员模式 → 加载解压缩的扩展 → 选这个文件夹。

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

v1.2.0 队列内可排序/删除，合并或分开导出；对勾题直接算正确答案；题图抓成字节嵌进 docx（200px→1905000 EMU，超宽压到 6 英寸），原图另存 media/fig-N。单测 38 条（t1 23 + t2 15）全过；仍未在登录态页面上跑过完整导出。

## 交流

QQ 群：**1131347924**

<img src="assets/qq-group.png" width="240" alt="QQ 群二维码">

## 声明

- 本项目为个人学习与自用工具，代码仅供交流参考，请自行评估在你所在环境中的合规性。
- 仓库内不含任何真实账号、密钥、题库或他人隐私数据；示例配置中的凭据均为占位符。
- 与项目无关的第三方平台、商标、接口归各自所有者。
