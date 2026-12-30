# 霹雳一闪 · 我妻善逸动态壁纸

给 Windows 桌面的《鬼灭之刃》同人动态壁纸。金色电弧沿袖口和发梢游走，蓝白雷纹从刀镡向岩壁传开。装上可选的图标助手，桌面图标也会随雷电一起亮起。

**[下载壁纸 ZIP](https://github.com/bingyou1999/zenitsu-lively-wallpaper/releases/latest/download/Zenitsu-Lively.zip)**　·　[图标助手 ZIP](https://github.com/bingyou1999/zenitsu-lively-wallpaper/releases/latest/download/Zenitsu-Icons.zip)　·　[安装与卸载说明](docs/INSTALL.md)　·　[参考原图](#参考原图)　·　[全部下载](https://github.com/bingyou1999/zenitsu-lively-wallpaper/releases/latest)

![金色雷电从肩膀跃向岩壁，左侧三个示例图标随蓝白雷纹亮起，文件图标在原地消散](docs/preview.webp)

*上图使用模拟图标，包含短促闪光。默认一轮约 9 秒，第 3～5 秒雷电增强，第 6.5 秒演示图标消散。*

## 快速安装

1. 在 Windows 10/11 x64 上安装并启动 [Lively Wallpaper](https://www.rocksdanister.com/lively/)。
2. 下载 **[Zenitsu-Lively.zip](https://github.com/bingyou1999/zenitsu-lively-wallpaper/releases/latest/download/Zenitsu-Lively.zip)**，**不用解压**，直接拖进 Lively 主窗口。在壁纸库中将「霹雳一闪 · 原画版」应用到主显示器。
3. **可选**　下载 **[Zenitsu-Icons.zip](https://github.com/bingyou1999/zenitsu-lively-wallpaper/releases/latest/download/Zenitsu-Icons.zip)**，**先解压**到固定文件夹，再运行 `ZenitsuIcons.exe`。双击托盘闪电，即可预览图标消散，无需删除文件。

GitHub 的 `Code → Download ZIP` 下载的是源码。安装请用上面的专用壁纸包。图标助手需要 Lively 的 WebView2 网页播放器，切走壁纸时自动待机。

**想先试试？** 下载 [Zenitsu-Preview.html](https://github.com/bingyou1999/zenitsu-lively-wallpaper/releases/latest/download/Zenitsu-Preview.html)，用 Edge 或 Chrome 打开。按 `B` 预览爆发，按 `V` 切换构图，按空格或点击模拟图标预览消散。网页预览不会读取桌面。

## 参考原图

| 竖版参考原图 | 横屏扩图 |
| :---: | :---: |
| [<img src="web/source.jpg" width="160" alt="我妻善逸俯身握刀，蓝白雷电贯穿竖幅画面">](https://raw.githubusercontent.com/bingyou1999/zenitsu-lively-wallpaper/main/web/source.jpg) | [<img src="web/zenitsu.png" width="520" alt="为电脑桌面向两侧扩展的横屏构图">](https://raw.githubusercontent.com/bingyou1999/zenitsu-lively-wallpaper/main/web/zenitsu.png) |
| [JPG · 1280 × 2773](https://raw.githubusercontent.com/bingyou1999/zenitsu-lively-wallpaper/main/web/source.jpg) | [PNG · 1536 × 1024](https://raw.githubusercontent.com/bingyou1999/zenitsu-lively-wallpaper/main/web/zenitsu.png) |

点击图片可查看并保存原尺寸文件。在 Lively 的「自定义壁纸」中选择「原图近景」，就能看到基于竖版原图的动态效果。

## 日常使用

- **调整效果**　在 Lively 里右键选择「自定义壁纸」。可切换横屏扩图与原图近景，调节电流速度、雷电强度、爆发强度、气浪和图标亮度。帧率可选 24、30 或 60。
- **登录后自动联动**　启用 Lively 随 Windows 启动。再按 `Win + R`，输入 `shell:startup`，放入 `ZenitsuIcons.exe` 的快捷方式。助手不会自行添加启动项。
- **暂停与卸载**　右键托盘闪电可暂停或退出。[详细指南](docs/INSTALL.md) 包括重装、黑屏、图标不亮和卸载步骤。

## 图标助手如何工作

Windows 先移除图标，助手根据图标消失前的位置播放电弧。移出桌面也可能触发动画。助手通过 Windows 辅助功能和桌面目录通知在本地匹配图标，不打开桌面文件内容，也不会执行删除。壁纸收到的是坐标、尺寸、时间、短期事件和可选的文件类型轮廓。

壁纸可单独使用。助手为未签名的 Windows x64 程序，支持本机固定磁盘上的普通可写目录与主显示器。商店版路径仅做过模拟验证。下载文件的 SHA-256 可在 [发布页](https://github.com/bingyou1999/zenitsu-lively-wallpaper/releases/latest) 核对。

## 从源码构建

`web/` 包含原始素材、WebGL 2 渲染和雷纹路径，`native/` 是 C# 托盘助手，`tests/` 包含壁纸绑定与浏览器测试。

在 Windows x64、Windows PowerShell 5.1 或 PowerShell 7 中，从仓库根目录运行以下命令。完整构建使用 .NET Framework 4.8 的 64 位 C# 编译器，无需安装 Node.js。

```powershell
.\build.ps1
```

完整构建会先在隔离目录测试助手绑定，再生成 `dist/Zenitsu-Lively.zip`、`dist/Zenitsu-Icons.zip`、`dist/Zenitsu-Preview.html` 和 `dist/SHA256SUMS.txt`。只构建网页时可运行 `.\build.ps1 -WebOnly`。全屏演示视频单独随发行版提供。

可选的浏览器测试需要 Node.js 和 Playwright。以下命令在完成构建后运行，浏览器测试只使用模拟图标。

```powershell
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node tests/smoke.cjs
node tests/check-icon-surge.cjs build/Lively
```

## 素材说明

个人同人项目，与《鬼灭之刃》官方无关联。角色和原插画的权利归各自权利人所有。原图作者尚未确认，欢迎通过 [Issues](https://github.com/bingyou1999/zenitsu-lively-wallpaper/issues) 补充署名或联系处理素材问题。
