# BalanceLab · Mac 桌面版

适用于 Apple Silicon（M 系列芯片）。解压 `BalanceLab-Mac-arm64.zip`，将 BalanceLab 拖到“应用程序”，双击启动。Python、Optuna、Node 运行环境和中文字体都已打包。关闭主窗口会退出计算服务，请等任务结束再退出。

这是本地自签名构建，未做 Apple 开发者签名及公证。从网络下载到其他 Mac 时，系统可能阻止启动。若需对外分发，应先完成开发者签名和公证。

## 启动动画

启动时，增长曲线和三块几何图形会组成工坊标识。曲线是动效示意，不代表实测数据。点击或按 Esc 可跳过动画，计算服务仍需完成初始化。系统开启“减少动态效果”时，启动期间只显示静态标识。浏览器刷新页面时会跳过动画。

![BalanceLab 启动动画](../docs/BalanceLab.gif)

## 使用和数据

- 桌面版使用本机 18765 端口。浏览器版仍使用 8765。两个版本的项目库分开保存，可在「文件 / 更多」导出项目 JSON，在另一端导入。
- 桌面版的任务结果保存在用户资源库的 `Application Support/BalanceLab/local`，启动日志位于同级的 `engine.log`。不要在任务运行时移动应用。
- 首页「内置示例与调参实验」可打开《子午线》40 关案例。选择「导出报告 → 可视化报告 PDF」，指定文件保存位置。批量仿真结果页也能单独导出。
- 可在「自动检测目录」选择 [示例目录](../docs/engine-example)，校验两份引擎文本数据。它们是读取格式示例，供工坊测试使用。持续目录访问取决于系统和浏览器授予的权限。

## 从源码构建

需 Apple Silicon Mac、Xcode 命令行工具、Python 3.9–3.12 和 npm。在仓库根目录执行下列命令。首次构建会下载并校验 Electron，后续复用已下载的压缩包。

```sh
python3 -m venv .venv-lab
.venv-lab/bin/python -m pip install -r requirements.txt pyinstaller==6.22.3
npm ci
.venv-lab/bin/python desktop/build_mac.py
```

产物位于 `outputs/desktop`。Electron 45.8.2 提供窗口和 Node 子进程。PyInstaller 将仿真后端封装成独立可执行文件。只打包内置实验、规则、静态文件和依赖，不复制个人的 local 目录。

中文字体为 Noto Sans SC（[OFL](../web/fonts/OFL.txt)），Unity 文本解析使用 js-yaml 4.1.1（[MIT](../source/vendor/js-yaml.LICENSE)）。

## Windows x64 便携版

解压 `BalanceLab-Windows-x64.zip` 到任意文件夹，双击 `BalanceLab.exe`。请保留完整目录结构，计算引擎与依赖均随包提供。复用相同的启动动画、数值规则和功能。项目与任务结果保存在当前用户的 AppData 目录内，不随应用目录删除。当前为未签名构建，首次启动时系统可能显示安全提示。

在 Windows x64、64 位 Python 3.11 和 Node.js 22 环境中执行：

```powershell
python -m pip install -r requirements.txt pyinstaller==6.22.3
npm ci
python desktop/build_windows.py
node desktop/test_windows.cjs outputs/desktop-windows/BalanceLab
```

安装包位于 `outputs/desktop-windows/BalanceLab-Windows-x64.zip`。
