# running-anatomy-3d

交互式 3D 跑步运动解剖网页：基于真实跑步实验数据与 OpenSim 仿真结果，展示一个平地跑步周期中的骨骼位姿、肌肉路径和肌肉发力状态。

- GitHub 仓库：<https://github.com/aoguAG/running-anatomy-3d>
- 在线访问：<https://aoguag.github.io/running-anatomy-3d/>
- 项目类型：纯前端静态网页，无构建步骤、无后端、无数据库、无登录
- 当前数据：OSF `7qbxc` 的 `Sub_01`、`4ms`（平地，4 m/s）单个跑步周期

## 功能

- 侧视 / 正视 / 后视 / 俯视，鼠标旋转、缩放、平移
- 播放 / 暂停 / 逐帧 / 0.05×–1× 变速 / 时间轴拖动
- 肌肉激活、肌腱力、纤维长度、纤维速度、MTU 长度等指标独立着色
- 肌肉搜索、显示/隐藏、点击查看周期曲线与参数
- 0–100% 步态周期，标注触地/离地事件
- 上肢与躯干由 Hamner 2010 公开仿真补充，并在界面中标注来源

## 目录结构

```
.
├── index.html                 # 网页入口
├── style.css                  # 界面样式
├── app.js                     # Three.js 场景、交互与逐帧几何扫掠
├── lib/three.min.js           # Three.js r149（本地）
├── data/run_data.js           # 骨骼位姿、肌肉路径、指标曲线（派生数值）
├── data/muscle_profiles.js    # BodyParts3D 派生肌肉横截面轮廓
├── data/upper_data.js         # Hamner 2010 派生上肢/躯干数据
├── licenses/                  # 第三方库许可
├── ATTRIBUTION.md             # 数据来源、版权与引用声明
├── .nojekyll                  # 禁用 Jekyll，确保带下划线/点文件可按原样发布
└── .gitignore
```

所有引用均为相对路径，无 `localhost`、无本机绝对路径、无运行时网络请求。因此可直接部署在 GitHub Pages 项目子路径 `/<repository-name>/` 下。

## 本地运行

任选一种：

1. 直接双击 `index.html`（已验证可在 `file://` 下运行）；
2. 推荐用本地 HTTP 服务预览：

```bash
python -m http.server 8000
# 打开 http://127.0.0.1:8000/
```

若部署到 Pages 项目子路径，可用下面的方式验证：

```bash
python -m http.server 8000 --directory ..
# 打开 http://127.0.0.1:8000/running-anatomy-3d/
```

## GitHub Pages 发布方式

- 仓库名：`running-anatomy-3d`
- 发布分支：`main`
- 发布目录：`/ (root)`
- 构建：无（静态文件直接发布）
- `.nojekyll` 已包含在根目录

首次发布：

1. 在 GitHub 创建空仓库 `running-anatomy-3d`（建议先设为 Private，确认公开许可后再改 Public）；
2. 在本目录执行：

```bash
git init
git add .
git commit -m "Initial static site for running anatomy 3D"
git branch -M main
git remote add origin https://github.com/aoguAG/running-anatomy-3d.git
git push -u origin main
```

3. GitHub 仓库页面 → Settings → Pages → Build and deployment：Source 选 `Deploy from a branch`，Branch 选 `main`，目录选 `/ (root)`，保存；
4. 等待部署完成，访问 <https://aoguag.github.io/running-anatomy-3d/>。

## 持续更新流程

原始开发项目保留在 `D:/WorkBuddy/杂活/running_viz/`，本目录只放发布副本。

每次修改模型 / 动画 / 交互后：

1. 在本地开发项目测试通过；
2. 复制变更文件到本目录，例如：

```bash
cp ../running_viz/web/index.html .
cp ../running_viz/web/style.css .
cp ../running_viz/web/app.js .
cp ../running_viz/web/data/*.js data/
```

3. 若修改了 JS/CSS，提高 `index.html` 中对应 `?v=` 版本号，避免浏览器缓存旧文件；
4. 本地访问 `http://127.0.0.1:8000/running-anatomy-3d/` 验证；
5. 提交并推送：

```bash
git add .
git commit -m "Update muscle geometry / animation / interaction"
git push
```

推送后 GitHub Pages 会自动重新部署，网址保持不变。若更新后出现问题，可用 `git log --oneline` 找到上一个正常提交并回滚。

## 发布前确认

仓库只含网页运行所需的派生 JavaScript 文件和第三方库，不含原始 C3D / OBJ / VTP / OSIM / STO 文件。第三方来源、许可与引用要求见 [`ATTRIBUTION.md`](ATTRIBUTION.md)。公开仓库前请确认：

- OSF 跑步数据集派生数值文件的公开分发许可；
- SimTK Hamner 2010 仿真派生数据的公开分发许可；
- OpenSim 官方骨骼网格派生顶点数组的公开分发许可；
- 是否为本项目的原创代码指定开源许可证。

仓库不应包含任何密码、API Key、访问令牌或本地环境配置。

## 已知限制

- 只有一位受试者的一个跑步条件；
- 上肢/躯干来自另一位受试者的仿真，界面已标注；
- 肌肉横截面来自参考解剖，路径来自 OpenSim 模型，两者来源不同；
- 移动端未做专门优化，桌面版 Chrome / Edge 为主要目标。
