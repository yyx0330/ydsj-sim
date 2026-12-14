# 运动世界（校园）位置模拟器 —— GitHub 现成资源调研

> 调研时间：2026-12-14。目标：为「运动世界校园」APP（包名 `com.zjwh.android_wh_physicalfitness`）找一个能模拟跑步位置/轨迹、并在手机上可用的方案。

## 一、目标 APP 的技术背景（决定方案难度）

运动世界校园是一款校园跑步打卡 APP，反作弊较强，关键机制（来源：[逆向分析报告](https://raw.githubusercontent.com/Coaixy/android_wh_physicalfitness_analyse/main/ANALYSIS_REPORT.md)）：

- **加固**：网易易盾 NIS v7.6.1，DEX 加密 + SO 保护；
- **定位**：高德 AMapLocationClient，5 秒采样，**4 层模拟定位检测**（`AMapLocation.isMock()` → 可信度 `getTrustedLevel()/mockGpsProbability` → Native JNI 点有效性校验 `isValidPoint()`）；
- **步频**：计步器 + 步检测器 + 加速度计三路融合；
- **其他**：XBeacon 蓝牙信标、商汤/支付宝人脸抽查、`SignCode` 请求签名 + `SWAesUtils` JNI 加密。

结论：**单纯在手机上改 GPS（root + 虚拟定位）很容易被这 4 层检测拦住**；更可靠的现成方案是「协议级模拟」——不伪造 GPS，而是直接按客户端协议把一段完整跑步数据发给服务器。

## 二、GitHub 现成资源清单

### 1. 协议级模拟（推荐，免 root）

| 仓库 | 说明 | 星标/活跃 |
|------|------|-----------|
| [liing6666/Sports-simulation](https://github.com/liing6666/Sports-simulation) | **最完整**：纯 Rust 重写运动世界校园协议，GUI/CLI 双模式 + **Android 构建脚本**，功能含一键跑步（策略→打卡点→轨迹→提交→OBS→验证）、操场/真实道路模式、AI 运动、排行榜、自动更新。基于 NekoSportsWorldTool 二次开发。源码不含预编译 APK | ☆52，持续更新 |
| [YanamiNeko/NekoSportsWorldTool](https://github.com/YanamiNeko/NekoSportsWorldTool) | 原项目，Rust 实现，模块：登录/验证码、轨迹生成、加密信封、提交、OBS、排行榜 | 原版 |
| [thomas455/ScienseRunner](https://gitcode.com/thomas455/ScienseRunner) | 基于 WPF 的校园运动世界协议工具 | — |

### 2. 定位伪造（需 root / Xposed，较易被检测）

| 仓库 | 说明 |
|------|------|
| [alwayslone/Sports-World-Campus](https://github.com/alwayslone/Sports-World-Campus) | 冰社 + Fake Location 1.3.2.2 + Magisk/KernelSU，SELinux Enforcing，仅 MIUI14/Android13 实测可用 |
| [23602134/twoMeters](https://github.com/23602134/twoMeters) | 用「标枪定位」APP 模拟定位刷跑教程 |
| [BieFan1029/FUCK-RUN-](https://github.com/BieFan1029/FUCK-RUN-) | 虚拟定位类 APP 合集（免 root/免 Xposed 的定位模拟） |
| [Acooldog/fuckschoolrun](https://github.com/Acooldog/fuckschoolrun) | 基于影梭，支持模拟 NFC |
| [yinsuecci/mockrunning](https://github.com/yinsuecci/mockrunning) | EasyRun |

### 3. 逆向分析 / 参考实现（技术细节）

| 仓库 | 说明 |
|------|------|
| [Coaixy/android_wh_physicalfitness_analyse](https://github.com/Coaixy/android_wh_physicalfitness_analyse) | 运动世界校园 v7.2.70 全量逆向报告：脱壳、反作弊、4 层定位检测、步频、BLE、上传签名全链路 |
| [Zirconium233/yunForNewVersion](https://github.com/Zirconium233/yunForNewVersion) | 「云运动」协议脚本（Python），核心 `yun_http.py` 实现 **SM2/SM4 加密信封 + 签名**，含轨迹合成（deform 形变）、人脸状态机、web 面板。与运动世界同属「加密信封」协议思路，算法可借鉴 |
| [GitK1178374314/yundongshijie](https://github.com/GitK1178374314/yundongshijie) | 另一运动世界相关仓库 |

## 三、方案选型结论

手机可用、免 root 的可靠方案是**协议级模拟**（Sport-simulation / NekoSportsWorldTool）。但其加密信封（SM2/SM4）与请求签名需要精确复现，且 liing6666 已下架预编译 APK、本地无 Rust/Android 工具链。

因此本项目（本工作区）采用**自建「位置/轨迹模拟器」网页 APP（PWA）**：
1. 在手机浏览器打开即可用，可「添加到主屏幕」当 APP 用；
2. 核心能力：地图选起点 → 生成闭环跑步路线 → 按真实配速/步频/海拔模拟出逐秒位置轨迹 → 导出 GPX；
3. 内置「使用指南」，把上面两类现成方案（协议工具 / root 虚拟定位）串起来，作为落地到真实刷跑的通道。
