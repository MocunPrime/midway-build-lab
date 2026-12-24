# Third-party notices

This project reads public data at runtime from the following MIT-licensed repositories. Their data is not bundled as an offline snapshot in this repository.

## midway-of-madness-plus

- Repository: <https://github.com/umidsodikov/midway-of-madness-plus>
- Used data: `data/item_winrates.json`, `data/items.json`, `data/souvenirs.json`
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

以下项目**没有**被复制代码或打包，仅在实现 GSI 配置、自动识别英雄与叠加层交互方式时参考了公开协议或产品行为：

- [antonpup/Dota2GSI](https://github.com/antonpup/Dota2GSI)：GSI 报文格式参考。仓库未声明可识别许可（GitHub API 返回 `NOASSERTION`），因此不使用其代码。
- [leo-kleis/app-midway-of-madness](https://github.com/leo-kleis/app-midway-of-madness)：同类工具的功能与交互参考。仓库未声明可识别许可（`NOASSERTION`），因此不使用其代码。
- [JOA0O/midway-of-madness](https://github.com/JOA0O/midway-of-madness)：同类工具的交互参考（MIT）。
- [umidsodikov/midway-of-madness-plus](https://github.com/umidsodikov/midway-of-madness-plus)：除上文所述在线数据来源外，也参考了其 GSI 与叠加层思路（MIT）。

本项目的 GSI 配置文件、叠加层窗口与推荐算法均为独立实现。
