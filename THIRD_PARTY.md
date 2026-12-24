# Third-party notices

本项目的网页端在运行时从以下 MIT 许可的公开仓库读取数据，仓库本身不包含离线统计快照。

桌面端发行包额外包含一份**未经修改**的上游可执行文件（`midway-of-madness-plus v2.13.1`），用于“完整局内助手”窗口。每次启动都会删除 7 个统计缓存文件并联网刷新；只有联网刷新失败时才回退到该程序自带的内置基线数据，并在界面上明确标记为“应急回退”。

## midway-of-madness-plus

- Repository: <https://github.com/umidsodikov/midway-of-madness-plus>
- 网页端在线读取的数据：`data/item_winrates.json`、`data/items.json`、`data/souvenirs.json`
- 桌面端内嵌的程序：`desktop/vendor/mom-plus.exe`（v2.13.1，未修改）
  - 大小：18,439,680 字节
  - SHA-256：`E3ECCAF1F7FF889048DA38A66796193BB043C41664CABFFDDC20E9CE9DBA98EC`
  - 许可证：`desktop/vendor/LICENSE-midway-of-madness-plus.txt`；安装后位于 `resources/mom-plus/LICENSE-midway-of-madness-plus.txt`
  - 启动方式：由桌面端以 `--no-window` 参数在本地回环端口运行，使用 `MOM_ROOT` 指向独立的运行时目录，并接收主程序转发的 Dota 2 GSI 报文
- License: MIT
- Copyright: Copyright (c) 2026 Umid Sodikov

## MidwayGuidebook

- Repository: <https://github.com/FinalWeaponX/MidwayGuidebook>
- Used data: `app/src/main/assets/profiles/*.json`
- License: MIT
- Copyright: Copyright (c) 2026 FinalWeaponX

Both upstream projects are distributed under the MIT License:

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## Electron

- Repository: <https://github.com/electron/electron>
- Used as: 桌面端运行时（控制窗口、透明置顶叠加层、全局快捷键），通过 `devDependencies` 安装。
- License: MIT
- Copyright: Copyright (c) Electron contributors; Copyright (c) 2013-2020 GitHub Inc.

Electron is distributed under the MIT License:

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## electron-updater

- Repository: <https://github.com/electron-userland/electron-builder>
- Used as: Windows 安装版自动更新客户端（读取 GitHub Release 的 `latest.yml`、下载并启动安装程序）。
- License: MIT
- Copyright: Copyright (c) 2015 Loopline Systems

electron-updater is distributed under the MIT License:

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## 仅作协议或实现思路参考的项目

以下项目**没有**被复制代码；本项目的 GSI 配置文件、叠加层窗口与网页端推荐算法均为独立实现：

- [antonpup/Dota2GSI](https://github.com/antonpup/Dota2GSI)：GSI 报文格式参考。仓库未声明可识别许可（GitHub API 返回 `NOASSERTION`），因此不使用其代码。
- [leo-kleis/app-midway-of-madness](https://github.com/leo-kleis/app-midway-of-madness)：同类工具的功能与交互参考。仓库未声明可识别许可（`NOASSERTION`），因此不使用其代码。
- [JOA0O/midway-of-madness](https://github.com/JOA0O/midway-of-madness)：同类工具的交互参考（MIT）。
- [umidsodikov/midway-of-madness-plus](https://github.com/umidsodikov/midway-of-madness-plus)：除上文所述的在线数据来源外，桌面端“完整局内助手”窗口还直接运行其未修改的 MIT 许可二进制；网页端的 GSI 与叠加层实现仍为独立编写。
