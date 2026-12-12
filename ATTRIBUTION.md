# 数据来源与版权声明

本网页是纯前端可视化项目。仓库只发布运行所需的 JavaScript 数据文件与第三方库，**不上传原始 C3D、OBJ、VTP、OSIM、STO 等大体积源文件**。

## 1. 跑步运动学与肌肉发力数据

- 数据集：Van Hooren B, van Rengs L, Meijer K. *Dataset of running biomechanics across different speeds, gradients and cadences*. OSF, DOI [10.17605/OSF.IO/7QBXC](https://doi.org/10.17605/OSF.IO/7QBXC)，<https://osf.io/7qbxc/>
- 相关数据论文：Van Hooren B, Meijer K. *Dataset of running kinematics, kinetics and muscle activation at different speeds, surface gradients, cadences and with forward trunk lean*. Data in Brief, 2024, 54:110312, DOI [10.1016/j.dib.2024.110312](https://doi.org/10.1016/j.dib.2024.110312)。该论文标示为 CC BY 4.0。
- 本项目使用 `Sub_01` 的 `4ms`（平地 4 m/s）条件，从原始 IK、events 与 DO 输出重算集合平均；派生结果嵌入 `data/run_data.js`（骨骼位姿、肌肉路径、激活/纤维长度/肌腱力等指标）。

> OSF 项目页未显示单独的 SPDX 许可字段；公开分发前请确认该数据集派生数值文件的公开许可。

## 2. 人体肌肉解剖外形

- BodyParts3D 4.0，© The Database Center for Life Science (DBCLS)，CC Attribution 4.0 International：<https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html>
- Mitsuhashi N, et al. *BodyParts3D: 3D structure database for anatomical concepts*. Nucleic Acids Research, 2009, doi:10.1093/nar/gkn613。
- 本项目从 34 块肌肉网格提取沿长轴横截面轮廓，做了切片、面积校正、谐波简化、平滑、朝向锁定、人体尺度缩放及局部形态修正；派生轮廓嵌入 `data/muscle_profiles.js`。原始 OBJ 文件不随仓库发布。

## 3. 上肢运动与躯干肌肉

- Hamner SR, Seth A, Delp SL. *Muscle contributions to propulsion and support during running*. Journal of Biomechanics, 2010, doi:10.1016/j.jbiomech.2010.06.025。
- SimTK 项目「Muscle-actuated Simulation of Human Running」，group_id=516：<https://simtk.org/home/RunningSim>
- 上肢/躯干来自另一位受试者的公开仿真，不是 OSF `Sub_01` 数据；界面中已明确标注。派生手臂运动学与躯干肌肉激活嵌入 `data/upper_data.js`。原始 SimTK 下载包不随仓库发布。

> SimTK 项目页说明仿真可自由获取并要求引用，但未发现标准 SPDX 许可文本；公开分发前请确认。

## 4. 骨骼显示网格

- OpenSim 官方模型库 `opensim-org/opensim-models`：<https://github.com/opensim-org/opensim-models>
- 本项目仅将其中骨骼网格的顶点/面片导出为网页可读取的派生数组，嵌入 `data/run_data.js`。原始 VTP 文件不随仓库发布。

> OpenSim 核心项目使用 Apache-2.0，但 `opensim-models` 仓库未发现独立 LICENSE 文件；公开分发前请确认。

## 5. 第三方程序库

- Three.js r149，MIT License。完整许可文本见 [`licenses/threejs-r149-LICENSE.txt`](licenses/threejs-r149-LICENSE.txt)。

## 6. 本项目代码与数据加工

本项目的前端代码、数据加工脚本与可视化组织方式由作者编写。公开仓库未附带额外开源许可证；如需允许他人复用代码，请另行指定许可证。仓库不包含密码、API Key、访问令牌或其他凭据。
