/* 跑步肌肉骨骼生物力学可视化 —— 前端逻辑
 * 数据全部来自 window.RUN_DATA（由 scripts/build_viewer_data.py 从 OpenSim 模型与仿真结果导出）
 */
(function () {
  'use strict';

  var D = window.RUN_DATA;
  if (!D) { document.body.innerHTML = '<p style="padding:20px">数据文件 data/run_data.js 未加载。</p>'; return; }

  var N = D.cycle.n_samples;          // 101 帧 = 0..100%
  var CYC = D.cycle;
  var pct2f = function (p) { return p / 100 * (N - 1); };

  /* ------------------------------------------------------------------ 阶段划分
   * 支撑期以事件文件实测的触地/离地相位划分；支撑期内部以竖直地面反作用力峰值
   * （作者处理后的集合平均曲线）分为"承重"与"蹬伸"两段。 */
  var lIC = CYC.left_ic_pct;
  var PHASES = [
    { name: '右足触地 · 承重', from: 0, to: D.grf.R.peakPct, side: 'R' },
    { name: '右足支撑 · 蹬伸', from: D.grf.R.peakPct, to: CYC.right_to_pct, side: 'R' },
    { name: '腾空 · 右腿摆动', from: CYC.right_to_pct, to: lIC, side: 'R' },
    { name: '左足触地 · 承重', from: lIC, to: lIC + D.grf.L.peakPct, side: 'L' },
    { name: '左足支撑 · 蹬伸', from: lIC + D.grf.L.peakPct, to: CYC.left_to_pct, side: 'L' },
    { name: '腾空 · 左腿摆动', from: CYC.left_to_pct, to: 100, side: 'L' }
  ];
  function phaseAt(p) {
    for (var i = 0; i < PHASES.length; i++) if (p >= PHASES[i].from && p < PHASES[i].to) return i;
    return PHASES.length - 1;
  }

  /* ------------------------------------------------------------------ 指标定义 */
  function series(key, m) { return D.metrics[key][m.name]; }
  function sdSeries(key, m) { return (D.metricsSd[key] || {})[m.name]; }

  var globalMax = {};
  ['tendon_force', 'norm_fiber_velocity'].forEach(function (k) {
    var mx = 0;
    D.muscles.forEach(function (m) {
      var s = D.metrics[k][m.name] || [];
      s.forEach(function (v) { mx = Math.max(mx, Math.abs(v)); });
    });
    globalMax[k] = mx;
  });

  var METRICS = {
    activation: {
      label: '肌肉激活 a（0–1）', unit: '', cmap: 'heat', range: [0, 1],
      get: function (m) { return series('activation', m); },
      sd: function (m) { return sdSeries('activation', m); },
      fmt: function (v) { return v.toFixed(3); }
    },
    norm_tendon_force: {
      label: '归一化肌腱力 F/Fmax', unit: '', cmap: 'heat', range: [0, 1],
      get: function (m) { return series('norm_tendon_force', m); },
      sd: function (m) { return sdSeries('norm_tendon_force', m); },
      fmt: function (v) { return v.toFixed(3); }
    },
    tendon_force: {
      label: '肌肉力（= 肌腱力）', unit: 'N', cmap: 'heat', range: [0, globalMax.tendon_force],
      get: function (m) { return series('tendon_force', m); },
      sd: function (m) { return sdSeries('tendon_force', m); },
      fmt: function (v) { return v.toFixed(0); }
    },
    norm_fiber_length: {
      label: '归一化肌纤维长度 l/l0', unit: '', cmap: 'div', center: 1.0, half: 0.4,
      get: function (m) { return series('norm_fiber_length', m); },
      sd: function (m) { return sdSeries('norm_fiber_length', m); },
      fmt: function (v) { return v.toFixed(3); }
    },
    fiber_length: {
      label: '肌纤维长度（各自相对均值）', unit: 'm', cmap: 'div', perMuscle: true,
      get: function (m) { return series('fiber_length', m); },
      sd: function (m) { return sdSeries('fiber_length', m); },
      fmt: function (v) { return (v * 100).toFixed(1) + ' cm'; }
    },
    norm_fiber_velocity: {
      label: '归一化肌纤维速度（负=缩短）', unit: '1/s', cmap: 'div', center: 0, half: globalMax.norm_fiber_velocity,
      get: function (m) { return series('norm_fiber_velocity', m); },
      sd: function (m) { return sdSeries('norm_fiber_velocity', m); },
      fmt: function (v) { return v.toFixed(2); }
    },
    fiber_velocity: {
      label: '肌纤维速度（= 归一化 × l0，负=缩短）', unit: 'm/s', cmap: 'div', center: 0,
      half: function () { return globalMax.norm_fiber_velocity * 0.06; },
      get: function (m) { return series('norm_fiber_velocity', m).map(function (v) { return v * m.l0; }); },
      sd: function (m) { var s = sdSeries('norm_fiber_velocity', m); return s ? s.map(function (v) { return v * m.l0; }) : null; },
      fmt: function (v) { return v.toFixed(3); },
      derived: true
    },
    mtu: {
      label: '肌–腱单元长度 MTU（各自相对均值）', unit: 'm', cmap: 'div', perMuscle: true,
      get: function (m) { return m.mtu; },
      sd: function () { return null; },
      fmt: function (v) { return (v * 100).toFixed(1) + ' cm'; }
    },
    none: {
      label: '解剖配色（暗红肌腹 + 象牙白肌腱）', unit: '', cmap: 'flat',
      get: function () { return null; }, sd: function () { return null; }, fmt: function () { return ''; }
    }
  };
  var METRIC_ORDER = ['activation', 'norm_tendon_force', 'tendon_force', 'norm_fiber_length',
    'fiber_length', 'norm_fiber_velocity', 'fiber_velocity', 'mtu', 'none'];

  /* ------------------------------------------------------------------ 配色 */
  function lerp(a, b, t) { return a + (b - a) * t; }
  function hex2rgb(h) { return [parseInt(h.substr(1, 2), 16), parseInt(h.substr(3, 2), 16), parseInt(h.substr(5, 2), 16)]; }
  var HEAT = ['#dde4ec', '#8fb3d9', '#f3d86b', '#ea8a3a', '#b0151c'].map(hex2rgb);
  var DIV = ['#2166ac', '#92c5de', '#f4f4f4', '#f4a582', '#b2182b'].map(hex2rgb);
  var FLAT = hex2rgb('#c0564b');
  function ramp(stops, t) {
    t = Math.max(0, Math.min(1, t));
    var x = t * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(x)), f = x - i;
    return [lerp(stops[i][0], stops[i + 1][0], f), lerp(stops[i][1], stops[i + 1][1], f), lerp(stops[i][2], stops[i + 1][2], f)];
  }
  function metricNorm(metric, m, v) {
    var def = METRICS[metric];
    if (!def || metric === 'none' || v === undefined || v === null) return null;
    if (def.perMuscle) {
      var s = def.get(m), mean = 0, mx = 0, i;
      for (i = 0; i < s.length; i++) mean += s[i];
      mean /= s.length;
      for (i = 0; i < s.length; i++) mx = Math.max(mx, Math.abs(s[i] - mean));
      return mx > 0 ? 0.5 + (v - mean) / (2 * mx) : 0.5;
    }
    if (def.center !== undefined) {
      var half = typeof def.half === 'function' ? def.half() : def.half;
      return 0.5 + (v - def.center) / (2 * half);
    }
    return (v - def.range[0]) / (def.range[1] - def.range[0]);
  }
  function colorOf(metric, m, v) {
    var t = metricNorm(metric, m, v);
    if (t === null) return BELLY_RGB;      // 解剖配色：肌腹暗红褐，肌腱象牙白
    return ramp(metric === 'none' ? [FLAT, FLAT] : (METRICS[metric].cmap === 'heat' ? HEAT : DIV), t);
  }

  /* ------------------------------------------------------------------ 肌肉路径重采样（固定环数，便于插值） */
  var K = 34;            // 路径重采样点数 = 运行时环数（与解剖轮廓扫掠一致）
  function resample(pts) {
    var out = new Float32Array(K * 3);
    if (!pts || pts.length === 0) return out;
    if (pts.length === 1) { for (var k = 0; k < K; k++) { out[k * 3] = pts[0][0]; out[k * 3 + 1] = pts[0][1]; out[k * 3 + 2] = pts[0][2]; } return out; }
    var cum = [0], i;
    for (i = 1; i < pts.length; i++) {
      var dx = pts[i][0] - pts[i - 1][0], dy = pts[i][1] - pts[i - 1][1], dz = pts[i][2] - pts[i - 1][2];
      cum.push(cum[i - 1] + Math.sqrt(dx * dx + dy * dy + dz * dz));
    }
    var total = cum[cum.length - 1];
    if (total < 1e-9) { for (var k2 = 0; k2 < K; k2++) { out[k2 * 3] = pts[0][0]; out[k2 * 3 + 1] = pts[0][1]; out[k2 * 3 + 2] = pts[0][2]; } return out; }
    var seg = 1;
    for (var j = 0; j < K; j++) {
      var target = total * j / (K - 1);
      while (seg < pts.length - 1 && cum[seg] < target) seg++;
      var t = (target - cum[seg - 1]) / Math.max(1e-9, cum[seg] - cum[seg - 1]);
      t = Math.max(0, Math.min(1, t));
      out[j * 3] = lerp(pts[seg - 1][0], pts[seg][0], t);
      out[j * 3 + 1] = lerp(pts[seg - 1][1], pts[seg][1], t);
      out[j * 3 + 2] = lerp(pts[seg - 1][2], pts[seg][2], t);
    }
    return out;
  }
  /* ------------------------------------------------------------------ 躯干肌肉（Hamner 2010 公开仿真）
   * 竖脊肌与腹外斜肌：路径点在本模型同名刚体（pelvis / torso）的局部坐标系中给出，
   * 这里按主数据每一帧的刚体位姿换算成世界坐标；激活来自该仿真的 CMC 结果。
   * 腹内斜肌在 BodyParts3D 里没有对应网格，暂不绘制。 */
  if (window.UPPER_DATA && window.UPPER_DATA.torsoMuscles) {
    var TM = window.UPPER_DATA.torsoMuscles;
    var _q = new THREE.Quaternion(), _v = new THREE.Vector3();
    Object.keys(TM).forEach(function (mn) {
      if (mn.indexOf('intobl') === 0) return;
      var tm = TM[mn], paths = [], mtu = [];
      for (var f = 0; f < N; f++) {
        var pts = [];
        for (var k = 0; k < tm.pts.length; k++) {
          var bi = D.bodyNames.indexOf(tm.bodies[k]);
          if (bi < 0) continue;
          var p = D.frames.pos[f][bi], q = D.frames.quat[f][bi];
          _q.set(q[0], q[1], q[2], q[3]);
          _v.set(tm.pts[k][0], tm.pts[k][1], tm.pts[k][2]).applyQuaternion(_q);
          pts.push([_v.x + p[0], _v.y + p[1], _v.z + p[2]]);
        }
        paths.push(pts);
        var L = 0;
        for (var k2 = 1; k2 < pts.length; k2++) {
          L += Math.sqrt(Math.pow(pts[k2][0] - pts[k2 - 1][0], 2) + Math.pow(pts[k2][1] - pts[k2 - 1][1], 2) +
                         Math.pow(pts[k2][2] - pts[k2 - 1][2], 2));
        }
        mtu.push(L);
      }
      D.muscles.push({
        name: mn, cn: tm.cn, group: tm.group, side: mn.slice(-2) === '_r' ? 'R' : 'L',
        l0: null, fmax: null, penn: null, tslack: null,
        path: paths, mtu: mtu, fromOther: true
      });
      D.metrics.activation[mn] = tm.activation;
    });
  }

  /* ------------------------------------------------------------------ 肌肉解剖轮廓
   * 每块肌肉的横截面轮廓来自 BodyParts3D 的真实解剖网格（scripts/extract_anatomy.py 提取）：
   * 沿肌肉自身纤维方向（由起点骨/止点骨附着区域确定）切 28 个站位，每个站位取横截面凸包，
   * 再从质心按 16 个等角方向求半径 r(θ)，θ=0 指向"薄轴"（肌肉扁平面法向）。
   * 运行时把这些轮廓沿 OpenSim 肌肉路径（含包裹面）扫掠成曲面，因此肌肉既保持真实横截面形态，
   * 又随关节运动正确改变曲率和空间路径。
   * 轮廓的绝对尺寸按人体尺度缩放（模型股骨/胫骨长度 ÷ BodyParts3D 同名骨骼长度）。 */
  var PROF = window.MUSCLE_PROFILES || null;
  var PK = PROF ? PROF.K : 0, PRAD = PROF ? PROF.RAD : 0;
  var KR = 34;                       // 运行时沿路径的环数
  var RAD = PRAD || 16;              // 每环角向采样数（与解剖轮廓一致）
  var NV = RAD + 1;                  // 每环顶点数（末列与首列重合，仅用于闭合纹理）
  var BELLY_RGB = [146, 42, 36];     // 肌腹：暗红褐
  var TENDON_RGB = [238, 231, 214];  // 肌腱 / 腱膜：象牙白
  var PCSA_MAX = 0;
  D.muscles.forEach(function (m) {
    m.res = m.path.map(resample);
    var cosA = Math.cos(m.penn);
    var pcsa = m.fmax / (m.l0 * cosA);
    m.pcsa = pcsa;
    if (isFinite(pcsa) && pcsa > 0) PCSA_MAX = Math.max(PCSA_MAX, pcsa);
    m.tendonFrac = m.tslack / (m.tslack + m.l0 * cosA);
    var base = m.name.replace(/_(r|l)$/, '');
    var p = PROF && PROF.muscles[base];
    var arr = null, rmax = 0, k, j;
    if (p) {
      arr = new Float32Array(PK * RAD);
      for (k = 0; k < PK; k++) {
        for (j = 0; j < RAD; j++) {
          // 左侧肢体用右侧解剖网格镜像：角度顺序反转
          var jj = m.side === 'L' ? (RAD - j) % RAD : j;
          var v = p.r[k][jj] * PROF.scale;
          arr[k * RAD + j] = v;
          if (v > rmax) rmax = v;
        }
      }
    }
    // 轮廓退化（提取失败：全 0 或长度异常）时不能直接用，否则肌肉整块消失或顶点变成 NaN
    if (p && rmax > 1e-6 && p.len > 0.02) {
      m.prof = arr; m.profMax = rmax; m.profLen = p.len * PROF.scale;
      m.profSrc = p.src; m.profAxis = p.axisSrc || null;
      m.profSheet = !!p.sheet;
      m.segScale = p.segScale || 1;
      m.outwardModel = p.outwardModel || null;
      m.centerBias = p.centerBias || null;
      m.ratioMin = p.ratioMin || 0.80; m.ratioMax = p.ratioMax || 1.15;
    } else {
      // 没有解剖网格（或提取失败）时的兜底：按 PCSA 做一个纺锤形近似（会在文档与详情面板中标注）
      var rB = (isFinite(pcsa) && pcsa > 0)
        ? Math.max(0.0035, Math.min(0.036, 9.5e-5 * Math.sqrt(pcsa))) : 0.012;
      var arr2 = new Float32Array(PK * RAD);
      for (var k2 = 0; k2 < PK; k2++) {
        var w = Math.pow(Math.sin(Math.PI * k2 / (PK - 1)), 0.55);
        for (var j2 = 0; j2 < RAD; j2++) arr2[k2 * RAD + j2] = rB * (0.3 + 0.7 * w);
      }
      m.prof = arr2; m.profMax = rB; m.profLen = 0; m.profSrc = null;
      m.ratioMin = 0.80; m.ratioMax = 1.15;
    }
  });
  var tmpV = new THREE.Vector3(), tmpQ = new THREE.Quaternion();

  /* 每个刚体的局部"骨长轴"与质心（骨骼网格 PCA）。
   * 肌肉的解剖"向外"方向取"路径中点到骨长轴的径向"，而不是"从刚体原点指向路径中点" ——
   * 刚体原点位于关节处，从它出发的方向几乎沿着骨头，作为截面朝向的参考很不稳定。 */
  var bodyAxis = {};
  (function () {
    var acc = {};
    D.bones.forEach(function (b) {
      if (!acc[b.body]) acc[b.body] = [];
      for (var i = 0; i < b.verts.length; i++) acc[b.body].push(b.verts[i]);
    });
    Object.keys(acc).forEach(function (bn) {
      var vs = acc[bn], n = vs.length;
      var c = [0, 0, 0];
      for (var i = 0; i < n; i++) { c[0] += vs[i][0]; c[1] += vs[i][1]; c[2] += vs[i][2]; }
      c = [c[0] / n, c[1] / n, c[2] / n];
      var xx = 0, xy = 0, xz = 0, yy = 0, yz = 0, zz = 0;
      for (var j = 0; j < n; j++) {
        var dx = vs[j][0] - c[0], dy = vs[j][1] - c[1], dz = vs[j][2] - c[2];
        xx += dx * dx; xy += dx * dy; xz += dx * dz; yy += dy * dy; yz += dy * dz; zz += dz * dz;
      }
      var ax = [1, 0, 0];
      for (var it = 0; it < 80; it++) {          // 幂迭代求最大特征向量
        var nx2 = xx * ax[0] + xy * ax[1] + xz * ax[2];
        var ny2 = xy * ax[0] + yy * ax[1] + yz * ax[2];
        var nz2 = xz * ax[0] + yz * ax[1] + zz * ax[2];
        var l = Math.sqrt(nx2 * nx2 + ny2 * ny2 + nz2 * nz2) || 1;
        ax = [nx2 / l, ny2 / l, nz2 / l];
      }
      // 轴线段的起止范围（顶点沿轴的最小 / 最大投影）
      var tmin = 1e9, tmax = -1e9;
      for (var k2 = 0; k2 < n; k2++) {
        var tt = (vs[k2][0] - c[0]) * ax[0] + (vs[k2][1] - c[1]) * ax[1] + (vs[k2][2] - c[2]) * ax[2];
        if (tt < tmin) tmin = tt;
        if (tt > tmax) tmax = tt;
      }
      bodyAxis[bn] = { c: c, ax: ax, t0: tmin, t1: tmax };
    });
  })();

  function p_dAnat(m, key) {
    var base = m.name.replace(/_(r|l)$/, '');
    var pr = PROF && PROF.muscles[base];
    return (pr && pr.dAnat && pr.dAnat[key] !== undefined) ? pr.dAnat[key] : null;
  }

  /* 参考刚体与截面朝向
   * 截面朝向若每帧都按"背离刚体原点"重新取，会随肢体摆动而绕长轴旋转，肌肉看起来像麻花。
   * 这里在参考姿态（第 0 帧）选出一个"参考方向"并存到参考刚体的局部坐标系里，运行时随该刚体一起转动。
   * 参考方向在**每一环**上都重新投影到垂直于切线的平面（而不是从起点做平行输运），
   * 因此截面朝向只取决于"局部切线 + 骨骼锚定的参考方向"，不会沿路径累积任何扭转。 */
  D.muscles.forEach(function (m) {
    var p = m.res[0], mid = Math.floor(K / 2) * 3;
    /* 参考刚体 = 路径离哪根骨的长轴最近（按路径各点到长轴的平均距离），
     * 而不是"路径中点离哪个刚体原点最近" —— 原点位于关节处，股直肌会被错分到髌骨，
     * 径向参考方向绕着髌骨长轴转一整圈。 */
    var best = null, bi = -1, bd = 1e9;
    D.bodyNames.forEach(function (bn, ii) {
      var ba = bodyAxis[bn];
      if (!ba) return;
      var bp = D.frames.pos[0][ii], qq = D.frames.quat[0][ii];
      var qi0 = new THREE.Quaternion(qq[0], qq[1], qq[2], qq[3]).invert();
      var sum = 0, cnt = 0;
      for (var kk = 0; kk < K; kk += 3) {
        tmpV.set(p[kk * 3] - bp[0], p[kk * 3 + 1] - bp[1], p[kk * 3 + 2] - bp[2]).applyQuaternion(qi0);
        var lx0 = tmpV.x - ba.c[0], ly0 = tmpV.y - ba.c[1], lz0 = tmpV.z - ba.c[2];
        var al0 = lx0 * ba.ax[0] + ly0 * ba.ax[1] + lz0 * ba.ax[2];
        var cl0 = Math.max(ba.t0, Math.min(ba.t1, al0));      // 限制在轴线段内
        var rx0 = lx0 - cl0 * ba.ax[0], ry0 = ly0 - cl0 * ba.ax[1], rz0 = lz0 - cl0 * ba.ax[2];
        sum += Math.sqrt(rx0 * rx0 + ry0 * ry0 + rz0 * rz0);
        cnt++;
      }
      var dmean = sum / Math.max(1, cnt);
      if (dmean < bd) { bd = dmean; best = bn; bi = ii; }
    });
    if (!best) {                       // 没有任何骨骼网格时退化为"离原点最近"
      D.bodyNames.forEach(function (bn, ii) {
        var bp = D.frames.pos[0][ii];
        var d = Math.pow(p[mid] - bp[0], 2) + Math.pow(p[mid + 1] - bp[1], 2) + Math.pow(p[mid + 2] - bp[2], 2);
        if (d < bd) { bd = d; best = bn; bi = ii; }
      });
    }
    m.refBody = best; m.refIndex = bi;
    var bp0 = D.frames.pos[0][bi], q0 = D.frames.quat[0][bi];

    /* 横截面中心的径向校正：把中心从"模型路径"移到"解剖质心相对骨轴的位置"。
     * 模型里肌肉路径离骨轴普遍比解剖质心远（腓肠肌内侧头 7.2 cm vs 解剖 3.3 cm），
     * 直接把解剖尺寸的横截面挂在路径上会把肢体撑宽。偏移在肌肉两端渐隐为 0。 */
    var BONE_KEY = { femur_r: 'femur', femur_l: 'femur', tibia_r: 'tibia', tibia_l: 'tibia',
                     fibula_r: 'fibula', fibula_l: 'fibula', pelvis: 'pelvis' };
    var bk = BONE_KEY[best];
    var dAnat = (bk && p_dAnat(m, bk) !== null) ? p_dAnat(m, bk) * PROF.scale : null;
    m.radialOffset = 0;
    if (dAnat !== null && bodyAxis[best]) {
      var ba2 = bodyAxis[best];
      var q2 = new THREE.Quaternion(q0[0], q0[1], q0[2], q0[3]).invert();
      var pm = new THREE.Vector3(p[mid] - bp0[0], p[mid + 1] - bp0[1], p[mid + 2] - bp0[2]).applyQuaternion(q2);
      var rx2 = pm.x - ba2.c[0], ry2 = pm.y - ba2.c[1], rz2 = pm.z - ba2.c[2];
      var al2 = rx2 * ba2.ax[0] + ry2 * ba2.ax[1] + rz2 * ba2.ax[2];
      var cl2 = Math.max(ba2.t0, Math.min(ba2.t1, al2));
      var dModel = Math.sqrt(Math.pow(rx2 - cl2 * ba2.ax[0], 2) + Math.pow(ry2 - cl2 * ba2.ax[1], 2) +
                             Math.pow(rz2 - cl2 * ba2.ax[2], 2));
      m.radialOffset = Math.max(-0.02, Math.min(0.05, dModel - dAnat));
    }

    // 参考姿态下每一环的切线
    var T0 = new Float32Array(K * 3);
    for (var k = 0; k < K; k++) {
      var a = Math.max(0, k - 1), b = Math.min(K - 1, k + 1);
      var tx = p[b * 3] - p[a * 3], ty = p[b * 3 + 1] - p[a * 3 + 1], tz = p[b * 3 + 2] - p[a * 3 + 2];
      var tl = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1;
      T0[k * 3] = tx / tl; T0[k * 3 + 1] = ty / tl; T0[k * 3 + 2] = tz / tl;
    }
    /* 参考方向的两种来源：
     *  - 躯干肌肉：解剖"向外"方向由轮廓数据显式给出（模型系 x 前 / y 上 / z 右），存进刚体局部系，
     *    运行时随刚体转动（躯干肌的路径是直线，不需要逐环取径向）；
     *  - 其余肌肉：用骨骼网格 PCA 得到的骨长轴，运行时**逐环**取"该环到骨长轴的径向"
     *    （径向随肌肉包绕骨骼而转动，扁面始终贴着骨面）。 */
    var qi = new THREE.Quaternion(q0[0], q0[1], q0[2], q0[3]).invert();
    if (m.outwardModel) {
      var om = [m.outwardModel[0], m.outwardModel[1], m.side === 'L' ? -m.outwardModel[2] : m.outwardModel[2]];
      m.seedLocal = new THREE.Vector3(om[0], om[1], om[2]).applyQuaternion(qi);
      m.boneAx = null;
    } else {
      m.boneAx = bodyAxis[best] || null;
      if (!m.boneAx) {
        // 没有骨长轴时退化为"路径中点背离刚体原点"的固定方向
        var v0 = new THREE.Vector3(p[mid] - bp0[0], p[mid + 1] - bp0[1], p[mid + 2] - bp0[2]).applyQuaternion(qi);
        m.seedLocal = v0.length() > 1e-6 ? v0.normalize() : new THREE.Vector3(1, 0, 0).applyQuaternion(qi);
      } else {
        m.seedLocal = null;
      }
    }

    /* 长宽厚比例校正：解剖网格长度与模型路径长度不一致时（臀小肌、髂肌、腰大肌等差 1.5–2.5 倍），
     * 若横截面保持解剖尺寸，肌肉沿路径被压缩后就会显得臃肿。这里按长度比同步缩放横截面，
     * 使长宽比贴近参考解剖，缩放范围默认限制在 0.80–1.15 以免过度偏离解剖尺寸。
     * 躯干肌肉（竖脊肌、腹外斜肌）的路径只是执行器作用线、远短于解剖全长，
     * 比例校正不成立，轮廓数据里把它们的上限/下限都设成 1.0，即保持解剖横截面尺寸。 */
    var meanMtu = 0;
    for (var i = 0; i < m.mtu.length; i++) meanMtu += m.mtu[i];
    meanMtu /= m.mtu.length;
    m.ratio = m.profLen > 0 ? meanMtu / m.profLen : 1;
    m.propScale = Math.max(m.ratioMin, Math.min(m.ratioMax, m.ratio));
  });

  /* 肌纤维纹理：沿肌肉长轴方向的细密条纹；羽状肌按羽状角把纹理斜切 */
  var fiberTex = (function () {
    var n = 256, cv = document.createElement('canvas');
    cv.width = n; cv.height = n;
    var g = cv.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, n, n);
    var seed = 12345;
    function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
    // 只用很淡的细条纹表达肌束方向，避免绳索感 / 编织感
    for (var i = 0; i < 70; i++) {
      var y = rnd() * n, h = 0.6 + rnd() * 1.2, a = 0.02 + rnd() * 0.05;
      g.fillStyle = 'rgba(60,20,15,' + a.toFixed(3) + ')';
      g.fillRect(0, y, n, h);
    }
    for (i = 0; i < 12; i++) {          // 极轻的横向明暗变化
      var x = rnd() * n, w = 40 + rnd() * 80, a2 = 0.015 + rnd() * 0.02;
      g.fillStyle = 'rgba(0,0,0,' + a2.toFixed(3) + ')';
      g.fillRect(x, 0, w, n);
    }
    var t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1, 2);
    return t;
  })();

  /* ------------------------------------------------------------------ three.js 场景 */
  var wrap = document.getElementById('canvasWrap');
  var renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  wrap.appendChild(renderer.domElement);
  var scene = new THREE.Scene();
  scene.background = new THREE.Color(0xeef0f3);
  var camera = new THREE.PerspectiveCamera(32, 1, 0.05, 60);

  scene.add(new THREE.HemisphereLight(0xffffff, 0xb8c0cc, 0.95));
  var dl = new THREE.DirectionalLight(0xffffff, 0.75); dl.position.set(2.5, 4, 3); scene.add(dl);
  var dl2 = new THREE.DirectionalLight(0xffffff, 0.35); dl2.position.set(-3, 2, -2.5); scene.add(dl2);

  // 跑台地面（纹理随时间向后滚动）
  var groundY = D.groundY;
  var gtex = (function () {
    var c = document.createElement('canvas'); c.width = 256; c.height = 256;
    var g = c.getContext('2d');
    g.fillStyle = '#dfe3e8'; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = '#c3cad3'; g.lineWidth = 2;
    for (var i = 0; i <= 4; i++) {
      g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, 256); g.stroke();
      g.beginPath(); g.moveTo(0, i * 64); g.lineTo(256, i * 64); g.stroke();
    }
    g.strokeStyle = '#aab3bf'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(0, 128); g.lineTo(256, 128); g.stroke();
    var t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 3);
    return t;
  })();
  var ground = new THREE.Mesh(new THREE.PlaneGeometry(6, 3),
    new THREE.MeshStandardMaterial({ map: gtex, roughness: 0.95, metalness: 0 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = groundY; scene.add(ground);

  /* 骨骼 */
  var boneMat = new THREE.MeshStandardMaterial({ color: 0xece6da, roughness: 0.62, metalness: 0.02, transparent: true, opacity: 1 });
  var bodyGroups = {};
  D.bodyNames.forEach(function (bn) { var g = new THREE.Group(); g.name = bn; scene.add(g); bodyGroups[bn] = g; });
  D.bones.forEach(function (b) {
    var geo = new THREE.BufferGeometry();
    var v = new Float32Array(b.verts.length * 3);
    for (var i = 0; i < b.verts.length; i++) { v[i * 3] = b.verts[i][0]; v[i * 3 + 1] = b.verts[i][1]; v[i * 3 + 2] = b.verts[i][2]; }
    geo.setAttribute('position', new THREE.BufferAttribute(v, 3));
    var idx = new Uint32Array(b.faces.length * 3);
    for (var j = 0; j < b.faces.length; j++) { idx[j * 3] = b.faces[j][0]; idx[j * 3 + 1] = b.faces[j][1]; idx[j * 3 + 2] = b.faces[j][2]; }
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeVertexNormals();
    var mesh = new THREE.Mesh(geo, boneMat);
    bodyGroups[b.body].add(mesh);
  });

  /* ------------------------------------------------------------------ 上肢与躯干
   * 手臂骨骼与躯干肌肉来自 Hamner 等 2010 的公开跑步仿真（另一位受试者，3.96 m/s），
   * 与主数据（OSF 7qbxc 的 Sub_01）不是同一个人。手臂各刚体的位姿是"相对躯干"的，
   * 这里叠加到本模型自己的躯干上，因此会跟着主数据的躯干一起运动。 */
  var UP = window.UPPER_DATA || null;
  var armGroups = {};
  if (UP && UP.arm) {
    Object.keys(UP.arm).forEach(function (bn) {
      var g = new THREE.Group(); g.name = bn; scene.add(g); armGroups[bn] = g;
      (UP.arm[bn].meshes || []).forEach(function (m) {
        var geo = new THREE.BufferGeometry();
        var v = new Float32Array(m.verts.length * 3);
        for (var i = 0; i < m.verts.length; i++) { v[i * 3] = m.verts[i][0]; v[i * 3 + 1] = m.verts[i][1]; v[i * 3 + 2] = m.verts[i][2]; }
        geo.setAttribute('position', new THREE.BufferAttribute(v, 3));
        var idx = new Uint32Array(m.faces.length * 3);
        for (var j = 0; j < m.faces.length; j++) { idx[j * 3] = m.faces[j][0]; idx[j * 3 + 1] = m.faces[j][1]; idx[j * 3 + 2] = m.faces[j][2]; }
        geo.setIndex(new THREE.BufferAttribute(idx, 1));
        geo.computeVertexNormals();
        g.add(new THREE.Mesh(geo, boneMat));
      });
    });
  }
  var qa2 = new THREE.Quaternion(), qb2 = new THREE.Quaternion(), qc2 = new THREE.Quaternion();
  var vtmp = new THREE.Vector3();
  function updateArms(f) {
    if (!UP || !UP.arm) return;
    var tg = bodyGroups.torso;
    if (!tg) return;
    var i0 = Math.floor(f), i1 = Math.min(N - 1, i0 + 1), t = f - i0;
    Object.keys(armGroups).forEach(function (bn) {
      var d = UP.arm[bn], g = armGroups[bn];
      var p0 = d.pos[i0], p1 = d.pos[i1], q0 = d.quat[i0], q1 = d.quat[i1];
      vtmp.set(lerp(p0[0], p1[0], t), lerp(p0[1], p1[1], t), lerp(p0[2], p1[2], t));
      qa2.set(q0[0], q0[1], q0[2], q0[3]); qb2.set(q1[0], q1[1], q1[2], q1[3]);
      qa2.slerp(qb2, t);
      // 世界位姿 = 躯干位姿 × 相对位姿
      vtmp.applyQuaternion(tg.quaternion).add(tg.position);
      qc2.copy(tg.quaternion).multiply(qa2);
      g.position.copy(vtmp); g.quaternion.copy(qc2);
    });
  }

  /* 关节中心小球 */
  var jointGroup = new THREE.Group(); jointGroup.visible = false; scene.add(jointGroup);
  var jointMat = new THREE.MeshStandardMaterial({ color: 0x2b3442, roughness: 0.4 });
  var jointBodies = ['femur_r', 'tibia_r', 'talus_r', 'femur_l', 'tibia_l', 'talus_l'];
  var jointDots = {};
  jointBodies.forEach(function (bn) {
    var s = new THREE.Mesh(new THREE.SphereGeometry(0.016, 16, 12), jointMat);
    jointGroup.add(s); jointDots[bn] = s;
  });

  /* 肌肉管状网格 */
  /* 肌肉网格：KR 环 × NV 列。末列与首列几何重合、UV 不同，用来闭合纤维纹理。 */
  function makeTube() {
    var geo = new THREE.BufferGeometry();
    var n = KR * NV;
    var pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    var idx = [];
    for (var k = 0; k < KR - 1; k++) {
      for (var r = 0; r < RAD; r++) {
        var a = k * NV + r, b = k * NV + r + 1, c = (k + 1) * NV + r, d = (k + 1) * NV + r + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    geo.setIndex(idx);
    return geo;
  }
  var tmpP = new Float32Array(KR * 3);
  var tmpR = new Float32Array(RAD);
  var tmpSeed = new THREE.Vector3();
  var tmpV = new THREE.Vector3();
  var tmpQ = new THREE.Quaternion();
  function smooth01(x) { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }

  /* 沿 OpenSim 肌肉路径扫掠解剖横截面轮廓。
   *  - 轮廓：第 i 环按 u=i/(KR-1) 在解剖站位间线性插值；
   *  - 体积守恒：肌腹横截面按 1/sqrt(归一化纤维长度) 缩放（缩短→横向膨隆），肌腱不缩放；
   *  - 标架：平行输运，初始法向取"背离参考刚体原点"，即解剖轮廓的薄轴方向；
   *  - 配色：轮廓半径明显小于最大半径处判为肌腱/腱膜（象牙白），其余为肌腹色。 */
  function updateTube(geo, pts, m, rgb, scale, refPos, nfl, anat, seed, boneRef) {
    var pos = geo.attributes.position.array, nor = geo.attributes.normal.array,
        col = geo.attributes.color.array, uv = geo.attributes.uv.array;
    var k, r, i;
    // 切线
    var T = new Float32Array(KR * 3);
    for (k = 0; k < KR; k++) {
      var a = Math.max(0, k - 1), b = Math.min(KR - 1, k + 1);
      var tx = pts[b * 3] - pts[a * 3], ty = pts[b * 3 + 1] - pts[a * 3 + 1], tz = pts[b * 3 + 2] - pts[a * 3 + 2];
      var tl = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1;
      T[k * 3] = tx / tl; T[k * 3 + 1] = ty / tl; T[k * 3 + 2] = tz / tl;
    }
    /* 截面标架：每一环的参考方向 = 该环到骨长轴段的径向（躯干肌用固定的解剖向外方向），
     * 再投影到垂直于该环切线的平面。
     *  - 不用平行输运、也不用单一固定参考方向：带状肌包绕骨骼时，扁面必须跟着骨面转，
     *    否则看起来就像被拧过（缝匠肌、股薄肌实测累计扭转 100–140°）；
     *  - 径向按"到骨轴的距离"加权做 ±4 环平滑：路径贴近骨轴处（趾长伸肌离胫骨轴只有 5–19 mm）
     *    径向方向几乎没有定义，直接用会剧烈摆动；距离越远越可靠，权重越大；
     *  - 退化保护：参考方向与切线接近平行（投影很短）时，向上一环的法向靠拢；
     *  - 转动限速：每环最多转 8°，避免突然翻转；
     *  - 沿路径平滑：法向场再做两遍 3 点平滑并重新正交化，去掉路径折点处的突然旋转。 */
    var refV = new Float32Array(KR * 3), refW = new Float32Array(KR);
    for (k = 0; k < KR; k++) {
      if (boneRef) {
        tmpV.set(pts[k * 3] - boneRef.grp.position.x, pts[k * 3 + 1] - boneRef.grp.position.y,
                 pts[k * 3 + 2] - boneRef.grp.position.z);
        tmpQ.copy(boneRef.grp.quaternion).invert();
        tmpV.applyQuaternion(tmpQ);                       // 环位置 → 参考刚体局部系
        var lx = tmpV.x - boneRef.c[0], ly = tmpV.y - boneRef.c[1], lz = tmpV.z - boneRef.c[2];
        var al = lx * boneRef.ax[0] + ly * boneRef.ax[1] + lz * boneRef.ax[2];
        var cl = Math.max(boneRef.t0, Math.min(boneRef.t1, al));      // 限制在轴线段内
        tmpV.set(lx - cl * boneRef.ax[0], ly - cl * boneRef.ax[1], lz - cl * boneRef.ax[2]);
        var dist = tmpV.length();
        if (dist > 1e-6) {
          tmpV.multiplyScalar(1 / dist).applyQuaternion(boneRef.grp.quaternion);
          refV[k * 3] = tmpV.x; refV[k * 3 + 1] = tmpV.y; refV[k * 3 + 2] = tmpV.z;
          refW[k] = dist * dist;                          // 权重 ∝ 距离平方
        } else { refW[k] = 0; }
      } else if (seed) {
        refV[k * 3] = seed.x; refV[k * 3 + 1] = seed.y; refV[k * 3 + 2] = seed.z; refW[k] = 1;
      } else {
        var ex = pts[k * 3] - refPos.x, ey = pts[k * 3 + 1] - refPos.y, ez = pts[k * 3 + 2] - refPos.z;
        var el = Math.sqrt(ex * ex + ey * ey + ez * ez) || 1;
        refV[k * 3] = ex / el; refV[k * 3 + 1] = ey / el; refV[k * 3 + 2] = ez / el; refW[k] = 1;
      }
    }
    var Nf = new Float32Array(KR * 3);
    var px = 0, py = 0, pz = 0, prx = 0, pry = 0, prz = 0;
    for (k = 0; k < KR; k++) {
      var t0 = T[k * 3], t1 = T[k * 3 + 1], t2 = T[k * 3 + 2];
      // 按距离加权平滑径向（±4 环）
      var sx = 0, sy = 0, sz = 0;
      for (var j2 = Math.max(0, k - 4); j2 <= Math.min(KR - 1, k + 4); j2++) {
        var wj = refW[j2];
        sx += refV[j2 * 3] * wj; sy += refV[j2 * 3 + 1] * wj; sz += refV[j2 * 3 + 2] * wj;
      }
      var rx = sx, ry = sy, rz = sz;
      var rl = Math.sqrt(rx * rx + ry * ry + rz * rz);
      if (rl < 1e-6) { rx = prx; ry = pry; rz = prz; rl = Math.sqrt(rx * rx + ry * ry + rz * rz) || 1; }
      rx /= rl; ry /= rl; rz /= rl;
      if (k > 0 && boneRef) {                            // 转动限速：每环最多 8°
        var cosr = rx * prx + ry * pry + rz * prz;
        var angR = Math.acos(Math.max(-1, Math.min(1, cosr)));
        if (angR > 0.14) {
          var wr = 0.14 / angR;
          rx = prx * (1 - wr) + rx * wr; ry = pry * (1 - wr) + ry * wr; rz = prz * (1 - wr) + rz * wr;
          var rl2 = Math.sqrt(rx * rx + ry * ry + rz * rz) || 1;
          rx /= rl2; ry /= rl2; rz /= rl2;
        }
      }
      prx = rx; pry = ry; prz = rz;
      var dd = rx * t0 + ry * t1 + rz * t2;
      var qx = rx - dd * t0, qy = ry - dd * t1, qz = rz - dd * t2;
      var ql = Math.sqrt(qx * qx + qy * qy + qz * qz);
      if (k === 0) {
        if (ql < 1e-4) { qx = 0; qy = 0; qz = 0; if (Math.abs(t0) < 0.9) qx = 1; else qy = 1;
          dd = qx * t0 + qy * t1 + qz * t2; qx -= dd * t0; qy -= dd * t1; qz -= dd * t2;
          ql = Math.sqrt(qx * qx + qy * qy + qz * qz) || 1; }
        px = qx / ql; py = qy / ql; pz = qz / ql;
      } else {
        var wgt = ql < 0.30 ? ql / 0.30 : 1;            // 投影很短 → 朝上一环靠拢
        qx = qx / (ql || 1) * wgt + px * (1 - wgt);
        qy = qy / (ql || 1) * wgt + py * (1 - wgt);
        qz = qz / (ql || 1) * wgt + pz * (1 - wgt);
        // 法向限速：与上一环法向的夹角超过 12° 时按比例靠拢，杜绝突然翻转
        var qn = Math.sqrt(qx * qx + qy * qy + qz * qz) || 1;
        var cosn = (qx * px + qy * py + qz * pz) / qn;
        var angN = Math.acos(Math.max(-1, Math.min(1, cosn)));
        if (angN > 0.21) {
          var wn = 0.21 / angN;
          qx = px * (1 - wn) + qx / qn * wn;
          qy = py * (1 - wn) + qy / qn * wn;
          qz = pz * (1 - wn) + qz / qn * wn;
        }
        dd = qx * t0 + qy * t1 + qz * t2;
        qx -= dd * t0; qy -= dd * t1; qz -= dd * t2;
        var l2 = Math.sqrt(qx * qx + qy * qy + qz * qz) || 1;
        px = qx / l2; py = qy / l2; pz = qz / l2;
      }
      Nf[k * 3] = px; Nf[k * 3 + 1] = py; Nf[k * 3 + 2] = pz;
    }
    // 沿路径平滑法向场（两遍 3 点），再重新正交化
    for (var pass = 0; pass < 2; pass++) {
      var tmpN = new Float32Array(KR * 3);
      for (k = 0; k < KR; k++) {
        var ka = Math.max(0, k - 1), kb = Math.min(KR - 1, k + 1);
        for (i = 0; i < 3; i++) tmpN[k * 3 + i] = 0.25 * Nf[ka * 3 + i] + 0.5 * Nf[k * 3 + i] + 0.25 * Nf[kb * 3 + i];
      }
      for (k = 0; k < KR; k++) {
        var ta = T[k * 3], tb = T[k * 3 + 1], tc = T[k * 3 + 2];
        var d3 = tmpN[k * 3] * ta + tmpN[k * 3 + 1] * tb + tmpN[k * 3 + 2] * tc;
        var ax = tmpN[k * 3] - d3 * ta, ay = tmpN[k * 3 + 1] - d3 * tb, az = tmpN[k * 3 + 2] - d3 * tc;
        var al = Math.sqrt(ax * ax + ay * ay + az * az) || 1;
        Nf[k * 3] = ax / al; Nf[k * 3 + 1] = ay / al; Nf[k * 3 + 2] = az / al;
      }
    }
    var nx = Nf[0], ny = Nf[1], nz = Nf[2];
    if (window.__dbgCapture) { m._frameN = Nf; m._frameT = T; }   // 调试：供脚本量化截面旋转

    var prof = m.prof, rmax = m.profMax, prop = m.propScale || 1;
    var volS = (nfl && isFinite(nfl) && nfl > 0.2) ? Math.max(0.86, Math.min(1.18, 1 / Math.sqrt(nfl))) : 1;
    var tr = TENDON_RGB[0] / 255, tg = TENDON_RGB[1] / 255, tb = TENDON_RGB[2] / 255;
    var br = rgb[0] / 255, bg = rgb[1] / 255, bb = rgb[2] / 255;
    var shear = Math.tan(m.penn || 0) * 1.0;        // 羽状角 → 纤维纹理斜切（只动纹理，不动几何）
    for (k = 0; k < KR; k++) {
      var t0 = T[k * 3], t1 = T[k * 3 + 1], t2 = T[k * 3 + 2];
      nx = Nf[k * 3]; ny = Nf[k * 3 + 1]; nz = Nf[k * 3 + 2];
      var bx = t1 * nz - t2 * ny, by = t2 * nx - t0 * nz, bz = t0 * ny - t1 * nx;
      var u = k / (KR - 1);
      // 解剖站位插值
      var s = u * (PK - 1), k0 = Math.min(PK - 1, Math.floor(s)), f = s - k0, k1 = Math.min(PK - 1, k0 + 1);
      var mean = 0;
      for (r = 0; r < RAD; r++) {
        var v0 = prof[k0 * RAD + r], v1 = prof[k1 * RAD + r];
        tmpR[r] = v0 + (v1 - v0) * f;
        mean += tmpR[r];
      }
      mean /= RAD;
      // 解剖配色时：轮廓半径明显小于最大半径处判为肌腱/腱膜；指标着色时整块肌肉按指标上色
      // 片状肌（腹外斜肌）整片都是肌腹，只在两端做渐缩过渡
      var belly = anat
        ? (m.profSheet ? smooth01(Math.min(u, 1 - u) / 0.14)
                       : smooth01((mean / (rmax > 1e-9 ? rmax : 1e-9) - 0.36) / 0.26))
        : 1;
      var sc = scale * prop * (m.segScale || 1) * (1 + (volS - 1) * belly);
      /* 环心偏移：
       *  - 径向校正：把横截面中心移到解剖质心相对骨轴的位置（两端渐隐为 0，肌腱仍附着在路径上）；
       *  - 肌腹外隆：有径向校正时只保留很小的外隆（0.10），否则保持 0.25，避免肌肉埋进骨里。 */
      var roff = (m.radialOffset || 0) * smooth01(Math.min(u, 1 - u) / 0.25);
      var off = mean * sc * (m.radialOffset ? 0.10 : 0.25) * belly - roff;
      var cx = pts[k * 3] + nx * off, cy = pts[k * 3 + 1] + ny * off, cz = pts[k * 3 + 2] + nz * off;
      /* 局部解剖中心修正：少数肌肉的 OpenSim 路径相对股骨明显外移（股外侧肌、
       * 阔筋膜张肌），仅缩小横截面仍会留下外侧鼓包。这里按轮廓数据给出的
       * n/b 偏移量把肌腹中心拉回解剖位置，两端渐隐，肌腱仍落在原路径上。 */
      if (m.centerBias) {
        var cbN = m.centerBias.n || 0;
        var cbB = (m.centerBias.b || 0) * (m.side === 'L' ? -1 : 1);
        if (cbN || cbB) {
          var cbEnv = smooth01(Math.min(u, 1 - u) / 0.22);
          cx += (nx * cbN + bx * cbB) * cbEnv;
          cy += (ny * cbN + by * cbB) * cbEnv;
          cz += (nz * cbN + bz * cbB) * cbEnv;
        }
      }
      for (r = 0; r <= RAD; r++) {
        var rr = tmpR[r % RAD] * sc;
        var ang = (r / RAD) * Math.PI * 2, ca = Math.cos(ang), sa = Math.sin(ang);
        var o = (k * NV + r) * 3;
        pos[o] = cx + (ca * nx + sa * bx) * rr;
        pos[o + 1] = cy + (ca * ny + sa * by) * rr;
        pos[o + 2] = cz + (ca * nz + sa * bz) * rr;
        col[o] = tr + (br - tr) * belly; col[o + 1] = tg + (bg - tg) * belly; col[o + 2] = tb + (bb - tb) * belly;
        uv[(k * NV + r) * 2] = u;
        uv[(k * NV + r) * 2 + 1] = r / RAD + u * shear;
      }
    }
    // 法线：按相邻顶点做有限差分（环向取模，避免接缝）
    for (k = 0; k < KR; k++) {
      var ka = Math.max(0, k - 1), kb = Math.min(KR - 1, k + 1);
      for (r = 0; r <= RAD; r++) {
        var r0 = (r - 1 + RAD) % RAD, r1 = (r + 1) % RAD;
        var pa = (ka * NV + r) * 3, pb = (kb * NV + r) * 3;
        var qa = (k * NV + r0) * 3, qb = (k * NV + r1) * 3;
        var ux = pos[pb] - pos[pa], uy = pos[pb + 1] - pos[pa + 1], uz = pos[pb + 2] - pos[pa + 2];
        var vx = pos[qb] - pos[qa], vy = pos[qb + 1] - pos[qa + 1], vz = pos[qb + 2] - pos[qa + 2];
        var cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
        var cl = Math.sqrt(cx * cx + cy * cy + cz * cz) || 1;
        var o2 = (k * NV + r) * 3;
        nor[o2] = cx / cl; nor[o2 + 1] = cy / cl; nor[o2 + 2] = cz / cl;
      }
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.normal.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
    geo.attributes.uv.needsUpdate = true;
    geo.computeBoundingSphere();
  }

  var muscleMeshes = [];
  D.muscles.forEach(function (m) {
    var mat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, map: fiberTex, roughness: 0.62, metalness: 0.0, side: THREE.DoubleSide });
    var mesh = new THREE.Mesh(makeTube(), mat);
    mesh.userData.muscle = m;
    scene.add(mesh);
    muscleMeshes.push(mesh);
  });

  /* ------------------------------------------------------------------ 状态 */
  var state = {
    frame: 0, playing: true, speed: 0.5, metric: 'none',
    selected: null, hidden: {}, phaseOnly: false, cycleAccum: 0
  };

  // 任何一处出现 NaN / Infinity 都会让整条渲染链失效并永久卡死，
  // 所以所有写入 state 的数值都要先过这一关。
  function num(v, fallback) {
    v = Number(v);
    return (isFinite(v) ? v : fallback);
  }
  function sanitizeState() {
    state.speed = Math.max(0.02, Math.min(4, num(state.speed, 1)));
    state.frame = Math.max(0, Math.min(N - 1, num(state.frame, 0)));
    state.cycleAccum = num(state.cycleAccum, 0);
  }

  var qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
  function applyFrame(f) {
    // f 可能是 NaN（例如速度被写成非法值后累加得到），必须先清洗再索引数组
    f = num(f, 0);
    f = Math.max(0, Math.min(N - 1, f));
    var i0 = Math.floor(f), i1 = Math.min(N - 1, i0 + 1), t = f - i0;
    for (var b = 0; b < D.bodyNames.length; b++) {
      var g = bodyGroups[D.bodyNames[b]];
      var p0 = D.frames.pos[i0][b], p1 = D.frames.pos[i1][b];
      g.position.set(lerp(p0[0], p1[0], t), lerp(p0[1], p1[1], t), lerp(p0[2], p1[2], t));
      var q0 = D.frames.quat[i0][b], q1 = D.frames.quat[i1][b];
      qa.set(q0[0], q0[1], q0[2], q0[3]); qb.set(q1[0], q1[1], q1[2], q1[3]);
      g.quaternion.copy(qa).slerp(qb, t);
    }
    jointBodies.forEach(function (bn) {
      var p = bodyGroups[bn].position; jointDots[bn].position.copy(p);
    });
    updateArms(f);
    var def = METRICS[state.metric];
    for (var mi = 0; mi < D.muscles.length; mi++) {
      var m = D.muscles[mi], mesh = muscleMeshes[mi];
      if (state.hidden[m.name]) { mesh.visible = false; continue; }
      mesh.visible = true;
      var a = m.res[i0], bb = m.res[i1];
      for (var q = 0; q < K * 3; q++) tmpP[q] = a[q] + (bb[q] - a[q]) * t;
      var sel = state.selected === m;
      var v = null;
      if (def.get) {
        var s = def.get(m);
        if (s) { var fa = Math.floor(f); v = s[fa] + (s[Math.min(N - 1, fa + 1)] - s[fa]) * (f - fa); }
      }
      var c = colorOf(state.metric, m, v);
      var refBody = m.refBody ? bodyGroups[m.refBody] : null;
      var nflS = series('norm_fiber_length', m);
      var nfl = nflS ? nflS[i0] + (nflS[i1] - nflS[i0]) * t : 1;
      var seed = null;
      if (m.seedLocal && refBody) seed = tmpSeed.copy(m.seedLocal).applyQuaternion(refBody.quaternion);
      var boneRef = (m.boneAx && refBody)
        ? { grp: refBody, c: m.boneAx.c, ax: m.boneAx.ax, t0: m.boneAx.t0, t1: m.boneAx.t1 } : null;
      updateTube(mesh.geometry, tmpP, m, c, sel ? 1.25 : 1, refBody ? refBody.position : null, nfl,
                 state.metric === 'none', seed, boneRef);
      var dim = state.phaseOnly && !phaseTopSet[m.name];
      mesh.material.transparent = dim;
      mesh.material.opacity = dim ? 0.12 : 1;
      mesh.material.emissive.setRGB(sel ? 0.25 : 0, sel ? 0.2 : 0, sel ? 0.05 : 0);
    }
    var pct = f / (N - 1) * 100;
    document.getElementById('pctBadge').textContent = pct.toFixed(0) + '%';
    document.getElementById('tlPct').textContent = pct.toFixed(1);
    document.getElementById('tlTime').textContent = (pct / 100 * CYC.duration_mean_s).toFixed(3) + ' s';
    var pi = phaseAt(pct);
    if (pi !== lastPhase) { lastPhase = pi; renderPhaseList(pi); }
    document.getElementById('phaseBadge').textContent = PHASES[pi].name;
    document.getElementById('hmPhase').textContent = PHASES[pi].name;
    if (state.selected) drawCharts();
    drawTimeline();
  }

  /* ------------------------------------------------------------------ 阶段主要发力肌肉 */
  var phaseTopSet = {};
  function phaseMean(m, key, ph) {
    var def = METRICS[key], s = def.get(m);
    var f0 = Math.round(pct2f(ph.from)), f1 = Math.round(pct2f(ph.to)), sum = 0, n = 0;
    for (var i = f0; i <= f1; i++) { sum += s[i]; n++; }
    return sum / Math.max(1, n);
  }
  function phaseRank(pi, metricKey) {
    var def = METRICS[metricKey] || METRICS.norm_tendon_force;
    var ph = PHASES[pi], f0 = Math.round(pct2f(ph.from)), f1 = Math.round(pct2f(ph.to));
    var rows = D.muscles.filter(function (m) { return m.side === ph.side && def.get(m); }).map(function (m) {
      var s = def.get(m), sum = 0, n = 0;
      for (var i = f0; i <= f1; i++) { sum += s[i]; n++; }
      return { m: m, v: sum / Math.max(1, n) };
    });
    rows.sort(function (a, b) { return b.v - a.v; });
    return rows;
  }
  function renderPhaseList(pi) {
    var rows = phaseRank(pi, 'norm_tendon_force');
    var top = rows.slice(0, 8);
    phaseTopSet = {};
    top.forEach(function (r) { phaseTopSet[r.m.name] = true; });
    var mx = top.length ? top[0].v : 1;
    var html = '';
    top.forEach(function (r) {
      var fN = phaseMean(r.m, 'tendon_force', PHASES[pi]);
      html += '<div class="pl-item" data-name="' + r.m.name + '" title="平均 F/Fmax ' + r.v.toFixed(3) +
        '；平均肌腱力 ' + fN.toFixed(0) + ' N">' +
        '<div class="pl-name">' + r.m.cn + ' <small>' + r.m.name + '</small></div>' +
        '<div class="pl-bar"><i style="width:' + (r.v / mx * 100).toFixed(0) + '%"></i></div>' +
        '<div class="pl-val">' + r.v.toFixed(2) + '</div></div>';
    });
    var el = document.getElementById('phaseList');
    el.innerHTML = html;
    document.getElementById('phaseName').textContent = '（按该阶段平均 F/Fmax 排序，前 8）';
    el.querySelectorAll('.pl-item').forEach(function (n) {
      n.onclick = function () { select(n.getAttribute('data-name')); };
    });
  }
  var lastPhase = -1;

  /* ------------------------------------------------------------------ 肌肉列表 */
  function renderMuscleList() {
    var q = (document.getElementById('muscleSearch').value || '').trim().toLowerCase();
    var groups = {};
    D.muscles.forEach(function (m) {
      if (q && m.name.toLowerCase().indexOf(q) < 0 && m.cn.indexOf(q) < 0 && m.group.indexOf(q) < 0) return;
      (groups[m.group] = groups[m.group] || []).push(m);
    });
    var html = '';
    Object.keys(groups).forEach(function (g) {
      html += '<div class="m-group">' + g + '</div>';
      groups[g].forEach(function (m) {
        html += '<div class="m-item' + (state.selected === m ? ' sel' : '') + '" data-name="' + m.name + '">' +
          '<input type="checkbox" ' + (state.hidden[m.name] ? '' : 'checked') + ' data-chk="' + m.name + '">' +
          '<span class="nm">' + m.cn + '<em>' + m.name + '</em></span>' +
          '<span class="side ' + m.side + '">' + (m.side === 'R' ? '右' : '左') + '</span></div>';
      });
    });
    var el = document.getElementById('muscleList');
    el.innerHTML = html;
    el.querySelectorAll('.m-item').forEach(function (n) {
      n.onclick = function (ev) {
        if (ev.target.tagName === 'INPUT') return;
        select(n.getAttribute('data-name'));
      };
    });
    el.querySelectorAll('input[data-chk]').forEach(function (c) {
      c.onchange = function () {
        var nm = c.getAttribute('data-chk');
        if (c.checked) delete state.hidden[nm]; else state.hidden[nm] = true;
        applyFrame(state.frame);
      };
    });
  }

  function select(name) {
    var m = D.muscles.filter(function (x) { return x.name === name; })[0];
    if (!m) return;
    state.selected = m;
    delete state.hidden[name];
    document.getElementById('detailEmpty').classList.add('hidden');
    document.getElementById('detail').classList.remove('hidden');
    document.getElementById('dName').innerHTML = m.cn + ' <span class="hint">' + m.name + '</span>';
    document.getElementById('dMeta').innerHTML =
      '<div>解剖分组</div><b>' + m.group + '</b>' +
      '<div>侧别</div><b>' + (m.side === 'R' ? '右' : '左') + '</b>' +
      '<div>最优纤维长度 l0</div><b>' + (m.l0 ? (m.l0 * 100).toFixed(1) + ' cm' : '不可用') + '</b>' +
      '<div>最大等长收缩力</div><b>' + (m.fmax ? m.fmax.toFixed(0) + ' N' : '不可用') + '</b>' +
      '<div>羽状角（最优长度时）</div><b>' + (m.penn ? (m.penn * 180 / Math.PI).toFixed(1) + '°' : '不可用') + '</b>' +
      '<div>肌腱松弛长度</div><b>' + (m.tslack ? (m.tslack * 100).toFixed(1) + ' cm' : '不可用') + '</b>' +
      '<div>肌腱占 MTU 比例</div><b>' + (m.tendonFrac ? (m.tendonFrac * 100).toFixed(0) + '%' : '不可用') + '</b>' +
      '<div>生理横截面积（相对）</div><b>' + (m.pcsa ? (m.pcsa / PCSA_MAX * 100).toFixed(1) + '%' : '不可用') + '</b>' +
      '<div>解剖外形来源</div><b>' + (m.profSrc ? m.profSrc + '（BodyParts3D）' : '程序化近似') + '</b>' +
      '<div>轮廓轴向</div><b>' + (m.profAxis || '—') + '</b>' +
      '<div>解剖全长 / 路径长</div><b>' + (m.profLen > 0 ? (m.profLen * 100).toFixed(0) + ' / ' + (m.ratio * m.profLen * 100).toFixed(0) + ' cm' : '—') + '</b>' +
      (m.fromOther ? '<div>数据来源</div><b>Hamner 2010 仿真（另一位受试者）</b>' : '');
    renderMuscleList();
    buildCharts();
    applyFrame(state.frame);
  }

  /* ------------------------------------------------------------------ 曲线 */
  var CHARTS = [
    { key: 'activation', title: '肌肉激活 a', color: '#b0151c' },
    { key: 'tendon_force', title: '肌肉力（= 肌腱力，N）', color: '#c0571b' },
    { key: 'norm_fiber_length', title: '归一化肌纤维长度 l/l0', color: '#1f6feb' },
    { key: 'norm_fiber_velocity', title: '归一化肌纤维速度（1/s，负=缩短）', color: '#7a3ea1' },
    { key: 'mtu', title: '肌–腱单元长度 MTU（cm）', color: '#2f7d4f' }
  ];
  function buildCharts() {
    var box = document.getElementById('charts');
    box.innerHTML = '';
    CHARTS.forEach(function (c) {
      var d = document.createElement('div');
      d.className = 'chart';
      d.innerHTML = '<div class="ct"><b>' + c.title + '</b><span id="cv_' + c.key + '"></span></div>' +
        '<canvas id="ch_' + c.key + '" width="340" height="104"></canvas>';
      box.appendChild(d);
    });
  }
  function drawCharts() {
    var m = state.selected;
    if (!m) return;
    CHARTS.forEach(function (c) {
      var cv = document.getElementById('ch_' + c.key);
      if (!cv) return;
      var def = METRICS[c.key];
      var s = def.get(m), sd = def.sd ? def.sd(m) : null;
      var g = cv.getContext('2d'), W = cv.width, H = cv.height;
      if (!s) {                       // 该肌肉没有这项指标（例如躯干肌只有激活）
        g.clearRect(0, 0, W, H);
        g.fillStyle = '#8a94a3'; g.font = '11px sans-serif';
        g.fillText('该指标不可用（数据源未提供）', 8, H / 2 + 4);
        return;
      }
      var padL = 34, padR = 8, padT = 8, padB = 16;
      g.clearRect(0, 0, W, H);
      var lo = Infinity, hi = -Infinity, i;
      for (i = 0; i < s.length; i++) {
        lo = Math.min(lo, s[i] - (sd ? sd[i] : 0)); hi = Math.max(hi, s[i] + (sd ? sd[i] : 0));
      }
      if (c.key === 'activation') { lo = 0; hi = Math.max(hi, 0.2); }
      if (c.key === 'tendon_force') { lo = 0; }
      if (c.key === 'norm_fiber_velocity') { lo = Math.min(lo, -0.1); hi = Math.max(hi, 0.1); }
      if (hi - lo < 1e-9) { hi = lo + 1; }
      var x = function (p) { return padL + (W - padL - padR) * p / 100; };
      var y = function (v) { return H - padB - (H - padT - padB) * (v - lo) / (hi - lo); };
      // 阶段底色
      PHASES.forEach(function (ph, k) {
        g.fillStyle = (ph.side === 'R' ? 'rgba(224,122,95,' : 'rgba(91,141,239,') + (k % 2 ? 0.05 : 0.10) + ')';
        g.fillRect(x(ph.from), padT, x(ph.to) - x(ph.from), H - padT - padB);
      });
      // 事件线
      [[0, 'R触地'], [CYC.right_to_pct, 'R离地'], [CYC.left_ic_pct, 'L触地'], [CYC.left_to_pct, 'L离地']].forEach(function (e) {
        g.strokeStyle = 'rgba(40,50,65,.45)'; g.lineWidth = 1; g.setLineDash([3, 3]);
        g.beginPath(); g.moveTo(x(e[0]), padT); g.lineTo(x(e[0]), H - padB); g.stroke(); g.setLineDash([]);
        g.fillStyle = '#5a6473'; g.font = '10px sans-serif';
        g.fillText(e[1], Math.min(W - 30, x(e[0]) + 2), H - 4);
      });
      g.strokeStyle = '#c9d0d8'; g.lineWidth = 1;
      g.strokeRect(padL, padT, W - padL - padR, H - padT - padB);
      g.fillStyle = '#6b7686'; g.font = '10px sans-serif';
      g.fillText(hi.toFixed(hi > 100 ? 0 : 2), 2, padT + 8);
      g.fillText(lo.toFixed(lo > 100 ? 0 : 2), 2, H - padB);
      if (sd) {
        g.fillStyle = c.color + '33';
        g.beginPath();
        for (i = 0; i < s.length; i++) g.lineTo(x(i), y(Math.min(hi, s[i] + sd[i])));
        for (i = s.length - 1; i >= 0; i--) g.lineTo(x(i), y(Math.max(lo, s[i] - sd[i])));
        g.closePath(); g.fill();
      }
      if (c.key === 'norm_fiber_velocity' || c.key === 'norm_fiber_length') {
        var z = c.key === 'norm_fiber_velocity' ? 0 : 1;
        if (z > lo && z < hi) {
          g.strokeStyle = 'rgba(0,0,0,.35)'; g.setLineDash([2, 2]);
          g.beginPath(); g.moveTo(padL, y(z)); g.lineTo(W - padR, y(z)); g.stroke(); g.setLineDash([]);
        }
      }
      g.strokeStyle = c.color; g.lineWidth = 1.8;
      g.beginPath();
      for (i = 0; i < s.length; i++) { if (i === 0) g.moveTo(x(i), y(s[i])); else g.lineTo(x(i), y(s[i])); }
      g.stroke();
      var f = state.frame, fi = Math.floor(f);
      g.strokeStyle = '#1d2430'; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(x(f), padT); g.lineTo(x(f), H - padB); g.stroke();
      var cur = s[fi];
      document.getElementById('cv_' + c.key).textContent = def.fmt(cur) + (def.unit ? ' ' + def.unit : '');
    });
  }

  /* ------------------------------------------------------------------ 时间轴 */
  function drawTimeline() {
    var cv = document.getElementById('tlCanvas');
    var g = cv.getContext('2d'), W = cv.width, H = cv.height;
    g.clearRect(0, 0, W, H);
    var x = function (p) { return 10 + (W - 20) * p / 100; };
    PHASES.forEach(function (ph, k) {
      g.fillStyle = (ph.side === 'R' ? 'rgba(224,122,95,' : 'rgba(91,141,239,') + (k % 2 ? 0.16 : 0.28) + ')';
      g.fillRect(x(ph.from), 16, x(ph.to) - x(ph.from), 18);
      g.fillStyle = '#3a4554'; g.font = '11px sans-serif';
      var label = ph.name;
      if (x(ph.to) - x(ph.from) > g.measureText(label).width + 6) {
        g.fillText(label, x(ph.from) + 4, 29);
      }
    });
    // 竖直 GRF 背景
    var vmax = Math.max.apply(null, D.grf.R.vy.concat(D.grf.L.vy));
    [[D.grf.R.vy, 0, '#b3261e'], [D.grf.L.vy, lIC, '#1f6feb']].forEach(function (cfg) {
      g.strokeStyle = cfg[2]; g.lineWidth = 1.6; g.beginPath();
      for (var i = 0; i < cfg[0].length; i++) {
        var p = cfg[1] + i;
        if (p > 100) break;
        var yy = 34 - (cfg[0][i] / vmax) * 18;
        if (i === 0) g.moveTo(x(p), yy); else g.lineTo(x(p), yy);
      }
      g.stroke();
    });
    g.strokeStyle = '#c9d0d8'; g.strokeRect(10, 16, W - 20, 18);
    g.fillStyle = '#6b7686'; g.font = '10px sans-serif';
    for (var p = 0; p <= 100; p += 10) {
      g.fillRect(x(p), 34, 1, 4);
      g.fillText(p + '%', x(p) - 8, 45);
    }
    [[0, '右足触地'], [CYC.right_to_pct, '右足离地'], [CYC.left_ic_pct, '左足触地'], [CYC.left_to_pct, '左足离地']].forEach(function (e) {
      g.strokeStyle = '#1d2430'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(x(e[0]), 12); g.lineTo(x(e[0]), 36); g.stroke();
    });
    var f = state.frame;
    g.strokeStyle = '#b3261e'; g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(x(f), 8); g.lineTo(x(f), 38); g.stroke();
    g.fillStyle = '#b3261e';
    g.beginPath(); g.moveTo(x(f) - 5, 8); g.lineTo(x(f) + 5, 8); g.lineTo(x(f), 14); g.closePath(); g.fill();
  }

  /* ------------------------------------------------------------------ 图例 */
  function drawLegend() {
    var cv = document.getElementById('legendCanvas'), g = cv.getContext('2d');
    var def = METRICS[state.metric];
    g.clearRect(0, 0, cv.width, cv.height);
    if (state.metric === 'none') {
      g.fillStyle = '#eee7d6'; g.fillRect(0, 0, cv.width * 0.28, cv.height);
      g.fillStyle = '#922a24'; g.fillRect(cv.width * 0.28, 0, cv.width * 0.72, cv.height);
      document.getElementById('legMin').textContent = '肌腱 / 腱膜';
      document.getElementById('legMid').textContent = '';
      document.getElementById('legMax').textContent = '肌腹';
      return;
    }
    var stops = def.cmap === 'heat' ? HEAT : DIV;
    for (var i = 0; i < cv.width; i++) {
      var c = ramp(stops, i / (cv.width - 1));
      g.fillStyle = 'rgb(' + c.map(Math.round).join(',') + ')';
      g.fillRect(i, 0, 1, cv.height);
    }
    var lo, hi;
    if (def.perMuscle) { lo = '缩短'; hi = '拉长'; document.getElementById('legMid').textContent = '各自均值'; }
    else if (def.center !== undefined) {
      var half = typeof def.half === 'function' ? def.half() : def.half;
      lo = (def.center - half).toFixed(2); hi = (def.center + half).toFixed(2);
      document.getElementById('legMid').textContent = def.center.toFixed(2);
    } else { lo = def.range[0].toFixed(def.range[1] > 100 ? 0 : 2); hi = def.range[1].toFixed(def.range[1] > 100 ? 0 : 2); document.getElementById('legMid').textContent = ''; }
    document.getElementById('legMin').textContent = lo + (def.unit ? ' ' + def.unit : '');
    document.getElementById('legMax').textContent = hi + (def.unit ? ' ' + def.unit : '');
  }

  /* ------------------------------------------------------------------ 相机控制 */
  var cam = { theta: 0, phi: Math.PI / 2, r: 3.35, target: new THREE.Vector3(0.0, 0.90, 0.0) };
  function applyCam() {
    var sp = Math.sin(cam.phi);
    camera.position.set(
      cam.target.x + cam.r * sp * Math.sin(cam.theta),
      cam.target.y + cam.r * Math.cos(cam.phi),
      cam.target.z + cam.r * sp * Math.cos(cam.theta));
    camera.lookAt(cam.target);
  }
  var VIEWS = {
    side: { theta: 0, phi: Math.PI / 2 },
    sideL: { theta: Math.PI, phi: Math.PI / 2 },
    front: { theta: Math.PI / 2, phi: Math.PI / 2 },
    back: { theta: -Math.PI / 2, phi: Math.PI / 2 },
    top: { theta: 0, phi: 0.08 }
  };
  function setView(v) {
    var t = VIEWS[v]; if (!t) return;
    cam.theta = t.theta; cam.phi = t.phi; cam.r = 3.35;
    cam.target.set(0, 0.90, 0);
    document.querySelectorAll('#viewBtns button').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-view') === v);
    });
    applyCam();
  }
  (function () {
    var el = renderer.domElement, drag = null;
    el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    el.addEventListener('pointerdown', function (e) {
      drag = { x: e.clientX, y: e.clientY, btn: e.button, moved: 0 };
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove', function (e) {
      if (!drag) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.moved += Math.abs(dx) + Math.abs(dy);
      drag.x = e.clientX; drag.y = e.clientY;
      if (drag.btn === 0) {
        cam.theta -= dx * 0.008; cam.phi = Math.max(0.05, Math.min(Math.PI - 0.05, cam.phi - dy * 0.008));
        document.querySelectorAll('#viewBtns button').forEach(function (b) { b.classList.remove('active'); });
      } else {
        var right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
        var up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
        cam.target.addScaledVector(right, -dx * 0.0015 * cam.r / 3.6).addScaledVector(up, dy * 0.0015 * cam.r / 3.6);
      }
      applyCam();
    });
    el.addEventListener('pointerup', function (e) {
      if (drag && drag.moved < 4 && drag.btn === 0) pick(e);
      drag = null;
    });
    el.addEventListener('wheel', function (e) {
      e.preventDefault();
      cam.r = Math.max(0.8, Math.min(12, cam.r * (1 + e.deltaY * 0.001)));
      applyCam();
    }, { passive: false });
  })();

  /* ------------------------------------------------------------------ 拾取 */
  var ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
  function pick(e) {
    var rect = renderer.domElement.getBoundingClientRect();
    mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    ray.setFromCamera(mouse, camera);
    var hits = ray.intersectObjects(muscleMeshes.filter(function (m) { return m.visible; }), false);
    if (hits.length) select(hits[0].object.userData.muscle.name);
  }

  /* ------------------------------------------------------------------ UI 绑定 */
  var sel = document.getElementById('metricSel');
  METRIC_ORDER.forEach(function (k) {
    var o = document.createElement('option'); o.value = k; o.textContent = METRICS[k].label; sel.appendChild(o);
  });
  sel.value = state.metric;
  sel.onchange = function () { state.metric = sel.value; drawLegend(); applyFrame(state.frame); };

  document.querySelectorAll('#viewBtns button').forEach(function (b) {
    b.onclick = function () { setView(b.getAttribute('data-view')); };
  });
  document.getElementById('chkHideInactive').onchange = function (e) {
    state.phaseOnly = e.target.checked; applyFrame(state.frame);
  };
  var chkUp = document.getElementById('chkUpper');
  if (chkUp) chkUp.onchange = function () {
    Object.keys(armGroups).forEach(function (bn) { armGroups[bn].visible = chkUp.checked; });
    D.muscles.forEach(function (m) {
      if (!m.fromOther) return;
      var idx = D.muscles.indexOf(m);
      if (muscleMeshes[idx]) muscleMeshes[idx].visible = chkUp.checked && !state.hidden[m.name];
      if (!chkUp.checked) state.hidden[m.name] = true; else delete state.hidden[m.name];
    });
    renderMuscleList(); applyFrame(state.frame);
  };
  document.getElementById('chkShowJoints').onchange = function (e) { jointGroup.visible = e.target.checked; };
  document.getElementById('boneOpacity').oninput = function (e) {
    var v = parseFloat(e.value);
    boneMat.opacity = v; boneMat.transparent = v < 0.999; boneMat.depthWrite = v > 0.5;
    boneMat.needsUpdate = true;
  };
  document.getElementById('btnShowAll').onclick = function () { state.hidden = {}; renderMuscleList(); applyFrame(state.frame); };
  document.getElementById('btnHideAll').onclick = function () {
    D.muscles.forEach(function (m) { state.hidden[m.name] = true; }); renderMuscleList(); applyFrame(state.frame);
  };
  document.getElementById('btnShowRight').onclick = function () {
    D.muscles.forEach(function (m) { if (m.side === 'L') state.hidden[m.name] = true; else delete state.hidden[m.name]; });
    renderMuscleList(); applyFrame(state.frame);
  };
  document.getElementById('btnShowLeft').onclick = function () {
    D.muscles.forEach(function (m) { if (m.side === 'R') state.hidden[m.name] = true; else delete state.hidden[m.name]; });
    renderMuscleList(); applyFrame(state.frame);
  };
  document.getElementById('muscleSearch').oninput = renderMuscleList;

  var btnPlay = document.getElementById('btnPlay');
  btnPlay.onclick = function () {
    state.playing = !state.playing;
    btnPlay.textContent = state.playing ? '⏸ 暂停' : '▶ 播放';
  };
  document.getElementById('btnStepBack').onclick = function () { state.playing = false; btnPlay.textContent = '▶ 播放'; state.frame = Math.max(0, state.frame - 1); applyFrame(state.frame); };
  document.getElementById('btnStepFwd').onclick = function () { state.playing = false; btnPlay.textContent = '▶ 播放'; state.frame = Math.min(N - 1, state.frame + 1); applyFrame(state.frame); };
  document.getElementById('speedSel').onchange = function () {
    // 注意：这里的 this 才是 <select>，事件对象 e 上没有 value，
    // 早先写成 parseFloat(e.value) 会得到 NaN，速度变 NaN 后整个动画永久卡死。
    var v = parseFloat(this.value);
    if (!isFinite(v) || v <= 0) { v = 1; this.value = '1'; }
    state.speed = v;
    sanitizeState();
  };

  var tl = document.getElementById('tlTrack'), tlDrag = false;
  function tlSet(e) {
    var r = tl.getBoundingClientRect();
    var pad = 10 * r.width / 1200;          // 与 drawTimeline 中的左右留白一致
    var p = Math.max(0, Math.min(1, (e.clientX - r.left - pad) / (r.width - 2 * pad)));
    state.frame = p * (N - 1);
    applyFrame(state.frame);
  }
  tl.addEventListener('pointerdown', function (e) { tlDrag = true; state.playing = false; btnPlay.textContent = '▶ 播放'; tlSet(e); });
  window.addEventListener('pointermove', function (e) { if (tlDrag) tlSet(e); });
  window.addEventListener('pointerup', function () { tlDrag = false; });

  document.getElementById('btnPanels').onclick = function () {
    var a = document.getElementById('app'), on = a.classList.toggle('nopanels');
    this.textContent = on ? '显示面板' : '隐藏面板';
    setTimeout(resize, 30);
  };

  var HINT_DEFAULT = '左键拖动旋转 · 滚轮缩放 · 右键拖动平移 · 点击肌肉查看曲线';
  var errShown = false;
  function showErr(msg) {
    var el = document.getElementById('viewHint');
    if (el) { el.style.color = '#b3261e'; el.textContent = '脚本错误：' + msg; errShown = true; }
  }
  function clearErr() {
    if (!errShown) return;
    var el = document.getElementById('viewHint');
    if (el) { el.style.color = ''; el.textContent = HINT_DEFAULT; }
    errShown = false;
  }
  window.addEventListener('error', function (e) { showErr(e.message); });

  function resize() {
    var w = wrap.clientWidth, h = wrap.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    applyCam();
  }
  window.addEventListener('resize', resize);
  if (window.ResizeObserver) new ResizeObserver(resize).observe(wrap);

  /* ------------------------------------------------------------------ 启动 */
  document.getElementById('datasetInfo').textContent =
    D.meta.subject + ' · ' + D.meta.condition + ' · 模型：' + D.meta.model;
  document.getElementById('hmCycle').textContent = CYC.duration_mean_s.toFixed(3) + ' s';
  document.getElementById('hmN').textContent = '右 ' + CYC.n_cycles_right + ' / 左 ' + CYC.n_cycles_left;
  btnPlay.textContent = '⏸ 暂停';
  renderMuscleList();
  renderPhaseList(0);
  drawLegend();
  setView('side');
  resize();
  applyFrame(0);

  // 支持通过 URL 参数指定初始帧与暂停状态，便于复现某一时刻：?frame=10&paused=1
  (function () {
    var q = {};
    (location.search || '').replace(/^\?/, '').split('&').forEach(function (kv) {
      if (!kv) return; var a = kv.split('='); q[a[0]] = a[1];
    });
    if (q.frame !== undefined) { state.frame = Math.max(0, Math.min(N - 1, parseFloat(q.frame))); }
    if (q.paused === '1') { state.playing = false; btnPlay.textContent = '▶ 播放'; }
    if (q.metric && METRICS[q.metric]) { state.metric = q.metric; sel.value = q.metric; drawLegend(); }
    if (q.view) setView(q.view);
    if (q.select) select(q.select);
  })();
  applyFrame(state.frame);

  var last = performance.now();
  var loopErrors = 0;
  function loop(now) {
    // 无论这一帧里发生什么，都必须继续排下一帧，否则一次异常就会让画面永久静止
    requestAnimationFrame(loop);
    try {
      var dt = Math.max(0, Math.min(0.1, (now - last) / 1000)); last = now;
      sanitizeState();
      if (state.playing) {
        var framesPerSec = (N - 1) / CYC.duration_mean_s * state.speed;
        state.frame += framesPerSec * dt;
        state.cycleAccum += dt * state.speed;
        if (state.frame >= N - 1) state.frame -= (N - 1);
        sanitizeState();
        // 跑台皮带：以标称速度 4 m/s 向后滚动
        gtex.offset.x = (state.cycleAccum * 4.0 / (6 / 6)) % 1;
        applyFrame(state.frame);
      }
      renderer.render(scene, camera);
      clearErr();   // 这一帧正常 → 清掉之前显示过的错误提示
    } catch (err) {
      // 自愈：把状态复位到合法值，保证后续操作（改速度、拖时间轴、点肌肉）仍然可用
      loopErrors++;
      state.speed = 1;
      var selEl = document.getElementById('speedSel');
      if (selEl) selEl.value = '1';
      state.frame = 0;
      state.cycleAccum = 0;
      sanitizeState();
      showErr((err && err.message ? err.message : String(err)) +
        '（已自动复位，速度恢复为 1×）');
      if (loopErrors > 20) { state.playing = false; btnPlay.textContent = '▶ 播放'; }
    }
  }
  requestAnimationFrame(loop);

  /* 调试出口：供脚本量化"截面沿路径的旋转（扭转）"，不影响正常使用 */
  window.__dbg = {
    D: D, state: state, muscleMeshes: muscleMeshes, bodyGroups: bodyGroups, bodyAxis: bodyAxis,
    applyFrame: applyFrame, updateTube: updateTube, KR: KR, NV: NV, RAD: RAD
  };
})();
