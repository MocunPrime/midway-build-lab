# 迷乱奇境 · 流派实验室

面向《Dota 2》“迷乱奇境”模式的在线速查工具：

- **选英雄时**：展示英雄胜率、稳健排序后的高胜率流派、核心装备和常见补件。
- **购买装备时**：按 **65% 胜率稳健分 + 35% 出场率** 加权推荐装备，并展示逐装备条件胜率、相对英雄基准的差值、出场率与样本量。
- **局内叠加层（桌面端）**：通过 Dota 2 GSI 自动识别你当前选中的英雄，在迷乱奇境局内以透明、置顶、鼠标穿透的叠加层实时推荐流派与加权装备。
- **数据在线生成**：每次打开应用都会在线校验上游版本并重建内存快照；仓库不包含任何离线统计快照。

> 本项目是非官方社区工具，与 Valve、Dota 2 或上游数据仓库没有隶属关系。

## 在线快照策略

应用不会读取或生成落盘的 JSON 数据快照，所有统计只存在于 Node.js 进程内存中。

1. 浏览器每次加载页面都会以 `cache: no-store` 请求 `GET /api/snapshot`。
2. 服务端并行调用 GitHub Commit API，检查两个上游仓库的最新提交。
3. 上游未变化时，直接复用进程内存中的快照，并标记 `freshness: "revalidated"`，不会重新下载整套数据。
4. 上游有变化时，只请求需要更新的 Raw 文件；Guidebook 会先通过 Compare API 判断哪些英雄 profile 发生变化，并用 ETag 条件请求减少重复下载。
5. 服务重启后的第一次请求会从上游在线拉取并重新构建内存快照，标记 `freshness: "fresh"`。
6. 点击页面右上角“刷新快照”会调用 `/api/snapshot?refresh=1`，立即重新检查上游版本。
7. 如果 GitHub API 临时限流但进程内已有快照，则返回上一份内存快照并提示 `freshness: "degraded"`，不会退回本地离线文件。

GitHub 未认证 API 的额度通常为共享 IP 每小时 60 次，每次打开页面约消耗 2 次版本检查；部署到公开环境时建议配置 `GITHUB_TOKEN`（认证额度通常为每小时 5000 次）。

## 本地运行

要求 Node.js `>= 20.19`。

```bash
npm install
npm run dev
```

打开 <http://localhost:4173>。

生产模式：

```bash
npm run build
npm start
```

运行测试、类型检查和生产构建：

```bash
npm run check
```

## 桌面端：GSI 自动识别与局内叠加层

```bash
npm run desktop          # 构建并启动 Electron 桌面端
npm run desktop:smoke    # 无界面冒烟测试：控制窗口、透明叠加层和本机服务
```

桌面端启动后会同时打开控制窗口（`http://127.0.0.1:17421`）和右侧的透明置顶叠加层窗口。默认端口 `17421` 被占用时会自动向后递增，GSI 与叠加层始终使用同一个端口。

要让应用**自动识别英雄**并显示叠加层，GSI 配置是必需项：

1. 启动桌面端，在页面顶部“自动识别英雄与透明叠加层”卡片点击 **一键安装 GSI 配置**（会写入 Dota 2 的 `game/dota/cfg/gamestate_integration/gamestate_integration_midway_build_lab.cfg`）。
2. 在 Steam 中右键 Dota 2 → 属性 → 启动选项，加入 `-gamestateintegration`，然后重启 Dota 2。
3. 将 Dota 2 显示模式设为**无边框窗口**（独占全屏通常会遮住叠加层）。
4. 进入对局后，叠加层会自动识别你选中的英雄；在选完英雄后的购买阶段显示加权推荐的流派与装备。

快捷键：

| 快捷键 | 作用 |
| --- | --- |
| `Ctrl+Shift+O` | 切换叠加层的鼠标穿透 / 可交互模式 |
| `Ctrl+Shift+H` | 显示或隐藏叠加层 |

如果不想安装 GSI，仍然可以只使用网页版手动选择英雄查看流派与装备推荐，但自动识别和局内叠加层不可用。

### 下载 Windows 安装包

在 [GitHub Releases](https://github.com/MocunPrime/midway-build-lab/releases) 下载：

- **安装版**：`MidwayBuildLab-Setup-<版本>-win-x64.exe`（可选安装目录，创建桌面与开始菜单快捷方式）。
- **便携版**：`MidwayBuildLab-Portable-<版本>-win-x64.exe`（单文件，双击即用，无需安装）。

安装包未做代码签名，首次运行如遇 Windows SmartScreen 提示，请选择“更多信息 → 仍要运行”。应用每次启动都会在线校验上游版本并在内存中生成最新快照，不携带离线统计数据。

自行打包 Windows 桌面端（生成安装版与便携版到 `release/` 目录）：

```bash
npm run dist:win
```

### 自动更新

从 **v1.1.0** 起，打包后的 Windows exe 会从 [GitHub Releases](https://github.com/MocunPrime/midway-build-lab/releases) 检查更新：

- **安装版**：启动后自动检查，此后每 4 小时检查一次。发现新版后通过 `electron-updater` 读取发布资产中的 `latest.yml`，在后台下载安装包；控制窗口会显示下载进度，下载完成后弹出提示，可立即“重启并安装”，也可稍后从控制窗口继续。
- **便携版**：由于单文件 exe 无法安全地原地替换自身，应用会通过 GitHub Releases API 检查版本；发现新版后显示“前往下载”，打开对应的便携版资产链接，由你手动替换。
- **手动检查**：控制窗口的“桌面端自动更新”卡片会显示当前版本、检查状态、版本说明和上次检查时间，也可手动检查、重试或打开 GitHub Releases。
- **开发模式与冒烟测试**：不会自动访问 GitHub。自动更新只访问 GitHub Releases，不会创建或保存离线统计快照，在线快照策略保持不变。

> 从 v1.0.0 升级时需要先手动安装一次 v1.1.0；旧版本身尚未包含自动更新模块，此后安装版即可自动接收新版本。

维护者发布新版时，GitHub Release 必须同时上传安装版 exe、对应的 `.blockmap` 文件和 `latest.yml`；便携版 exe 也需一并上传，供便携版下载链接使用。`latest.yml` 中的 `path` 必须指向实际上传的安装版文件名。

## 环境变量

复制 `.env.example` 为 `.env` 后按需修改：

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `PORT` | `4173` | 网页服务监听端口 |
| `HOST` | `0.0.0.0` | 网页服务监听地址 |
| `GITHUB_TOKEN` | 空 | 可选。用于提高 GitHub API 的版本检查额度，不需要任何仓库写权限 |
| `DESKTOP_PORT` | `17421` | 桌面端本机服务与 GSI 接收端口，被占用时自动递增 |
| `STEAM_PATH` | 空 | 可选。自动探测不到 Dota 2 时，手动指定 Steam 根目录 |

系统环境变量优先于 `.env` 中同名项。

## 接口

| 接口 | 说明 |
| --- | --- |
| `GET /api/health` | 服务健康检查 |
| `GET /api/sources` | 上游数据仓库列表 |
| `GET /api/snapshot` | 在线校验上游并返回进程内存快照 |
| `GET /api/snapshot?refresh=1` | 强制重新校验上游并刷新内存快照 |
| `POST /api/gsi` | 接收 Dota 2 GSI 报文（仅本机回环地址） |
| `GET /api/live` | 以 SSE 推送当前 GSI 识别状态（仅本机回环地址） |
| `GET /api/live/state` | 读取当前 GSI 识别状态（仅本机回环地址） |
| `GET /api/gsi/status` | 检查 GSI 配置与运行状态 |
| `POST /api/gsi/install` | 一键写入 Dota 2 GSI 配置文件 |
| `POST /api/gsi/uninstall` | 移除本项目的 GSI 配置文件 |

响应中的 `meta.freshness` 有 `fresh`、`revalidated`、`degraded` 三种状态；`meta.sources` 包含上游提交 SHA、提交时间和链接。

## 数据来源

- [umidsodikov/midway-of-madness-plus](https://github.com/umidsodikov/midway-of-madness-plus)：英雄与装备统计、装备及纪念品元数据。
- [FinalWeaponX/MidwayGuidebook](https://github.com/FinalWeaponX/MidwayGuidebook)：英雄流派路线与可选补件配置。

两个上游项目均采用 MIT License，具体归因见 [THIRD_PARTY.md](./THIRD_PARTY.md)。运行时按需从 GitHub Raw 读取数据；英雄与物品图片直接从 Steam CDN 加载。

## 统计口径

- 流派与装备的“稳健分”使用 **95% Wilson 置信下界**，降低小样本高胜率造成的虚高排序。
- 装备“推荐分”（0–100）同时结合胜率与出场率：
  `推荐分 = (0.65 × 稳健分 / 英雄内最高稳健分 + 0.35 × 出场率 / 英雄内最高出场率) × 100`。
  两项都在**该英雄当次候选装备**内归一化（优先取样本 ≥30 场的装备，若没有则用全部装备），单项比值上限为 100%；同分时依次按样本量、稳健分、胜率排序。
- 装备推荐分与流派推荐均按英雄分别计算，因此不同英雄的推荐分只在本英雄内部可比。
- 流派样本量达到 200 场标记为高置信，达到 50 场标记为中置信，其余标记为低置信。
- 装备的 `heroDelta = 该英雄装备胜率 - 该英雄样本胜率`。
- 装备的 `deltaVsGlobal = 该英雄装备胜率 - 同装备全局胜率`。
- 装备胜率是**条件胜率**，会受到流派、购买时机、对局难度、阵容和玩家水平影响，不代表购买该装备的因果收益。
- 上游 ID 变更时，项目会做必要的兼容映射；无法匹配到目录的物品不会进入装备列表。

## 部署说明

本项目包含动态服务端接口 `/api/snapshot`，因此不能只把 `dist/` 当作纯静态站点部署到 GitHub Pages。可部署到支持 Node.js 的长期运行环境；如果上游访问量较大，请配置 `GITHUB_TOKEN`。桌面的 GSI 接收与叠加层功能依赖 Electron，仅在本机运行。

## License

代码以 [MIT License](./LICENSE) 发布。
