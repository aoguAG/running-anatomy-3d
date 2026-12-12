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

## 注意

- 只有一位受试者的一个跑步条件；
- 上肢/躯干来自另一位受试者的仿真，界面已标注；
- 肌肉横截面来自参考解剖，路径来自 OpenSim 模型，两者来源不同；
- 移动端未做专门优化，桌面版 Chrome / Edge 为主要目标。
