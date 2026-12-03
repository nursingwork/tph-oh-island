/*
 * 聖誕主題（季節主題之一）
 * ------------------------------------------------------------------
 * 這個檔案只在主題期間內才會被載入（規則寫在 index.html <head> 的 THEMES：12-01 ～ 12-31，依台北時間，每年重複）。
 * 期間外不會下載，網站就是原始風格；所以這裡的東西都是「加上去」的，不修改、不刪除原本的造景。
 * 預覽：網址加 ?theme=xmas（任何月份都能看）；?theme=off（期間內看原始風格）。
 *
 * 內容：
 *   1. 載入畫面：問候語「聖誕快樂・新年平安」（初稿，待本科醫師核對）與飄落的雪點
 *   2. 飄雪（期間內暫停原本的太陽雨與彩虹）
 *   3. 臺北醫院大門雨遮上的聖誕樹：樹頂星星、彩球、燈串、禮物盒、雪人；雨遮前緣一排燈串
 *      （醫院島的廣場已經放滿救護車、指路牌和步道，所以放在雨遮屋頂，不擋路也不擋招牌）
 *   4. 各島的樹掛上會閃爍的彩燈（跟著樹冠一起隨風搖），每座島的外牆掛一圈燈串；入夜後更亮
 *   5. 所有樹冠頂端的積雪、遠山山頂的積雪
 *   6. 兩位醫師的聖誕帽（跟著頭走；其他角色不戴）
 *
 * 和 index.html 的接點（都是全域名稱，改名時要一起改）：
 *   scene、ISLAND_MODULES、islandGroup、tileTop()、treePlacements、getVeg()、addWindSway()、mergeColored()、lin()、
 *   controls、renderer、nightLinked、nightFactor、weather、agents（agents.list / agents.meshes.sidePart）、markShadowDirty()、IS_COARSE_POINTER
 * 效能：全部約 16 次繪製、約 4 萬個三角形；暫停動畫或系統設定「減少動態效果」時，雪、閃燈與星星會跟著停。
 */
(function () {
  'use strict';
  var S = window.SEASON;
  if (!S) return;

  var GREETING = '聖誕快樂・新年平安';                                  // 【初稿・待本科醫師核對】
  var BULB_COLORS = ['#ff3b3b', '#ffc531', '#35d06a', '#3da5ff', '#fff1c9'];

  // ================================================================
  // 1. 載入畫面：問候語與雪點
  // ================================================================
  function decorateLoader() {
    var loader = document.getElementById('loader');
    if (!loader || loader.querySelector('.xmas-greet')) return;
    var css = document.createElement('style');
    css.textContent = [
      '.xmas-greet{margin-top:10px;font-size:13px;font-weight:700;letter-spacing:.14em;color:#fecaca}',
      '.xmas-greet b{color:#bbf7d0;font-weight:700}',
      '.xmas-snow{position:absolute;inset:0;overflow:hidden;pointer-events:none}',
      '.xmas-snow i{position:absolute;top:-12px;border-radius:50%;background:#fff;opacity:.75;animation:xmasFall linear infinite}',
      '@keyframes xmasFall{to{transform:translate3d(24px,105vh,0)}}'
    ].join('\n');
    document.head.appendChild(css);
    var snow = document.createElement('div');
    snow.className = 'xmas-snow';
    snow.setAttribute('aria-hidden', 'true');
    for (var k = 0; k < 22; k++) {
      var f = document.createElement('i'), size = 3 + (k * 7 % 5);
      f.style.left = ((k * 37 + 11) % 100) + '%';
      f.style.width = f.style.height = size + 'px';
      f.style.animationDuration = (5 + (k * 13 % 6)) + 's';
      f.style.animationDelay = (-(k * 0.9) % 8) + 's';
      snow.appendChild(f);
    }
    loader.insertBefore(snow, loader.firstChild);
    var box = loader.querySelector('.text-center'), bar = box && box.querySelector('.loader-bar');
    if (box && bar) {
      var g = document.createElement('div');
      g.className = 'xmas-greet';
      var parts = GREETING.split('・');
      g.appendChild(document.createTextNode(parts[0]));
      if (parts[1]) { g.appendChild(document.createTextNode('・')); var b = document.createElement('b'); b.textContent = parts[1]; g.appendChild(b); }
      box.insertBefore(g, bar);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', decorateLoader); else decorateLoader();

  // ================================================================
  // 2. 3D 場景
  // ================================================================
  var state = null;      // build() 建好後放每幀要用到的東西

  function T(x, y, z) { return new THREE.Matrix4().makeTranslation(x, y, z); }
  function M() { var m = new THREE.Matrix4(); for (var i = 0; i < arguments.length; i++) m.multiply(arguments[i]); return m; }
  function RX(a) { return new THREE.Matrix4().makeRotationX(a); }
  function RY(a) { return new THREE.Matrix4().makeRotationY(a); }
  function RZ(a) { return new THREE.Matrix4().makeRotationZ(a); }
  function SC(x, y, z) { return new THREE.Matrix4().makeScale(x, y, z); }

  // 一顆小燈泡（二十面體，20 個三角形）
  function bulbPart(x, y, z, color, r) { return [new THREE.IcosahedronGeometry(r || 0.16, 0), color, T(x, y, z)]; }

  // ---- 飄雪 ----
  function buildSnow() {
    var N = IS_COARSE_POINTER ? 450 : 900, BOX = 560, H = 230;
    var pos = new Float32Array(N * 3), vel = new Float32Array(N), ph = new Float32Array(N), rnd = seededRandom(2412);
    for (var k = 0; k < N; k++) {
      pos[k * 3] = (rnd() - 0.5) * BOX; pos[k * 3 + 1] = rnd() * H; pos[k * 3 + 2] = (rnd() - 0.5) * BOX;
      vel[k] = 14 + rnd() * 14; ph[k] = rnd() * 6.283;
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    var cvs = document.createElement('canvas'); cvs.width = cvs.height = 32;
    var ctx = cvs.getContext('2d'), gr = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, 32, 32);
    var mat = new THREE.PointsMaterial({ map: new THREE.CanvasTexture(cvs), color: 0xffffff, size: 3.4, sizeAttenuation: true, transparent: true, opacity: 0.92, depthWrite: false });
    mat.userData.linear = true;
    // 靠近鏡頭的雪點不要變成一大團：限制在螢幕上的大小
    var maxPx = (9 * renderer.getPixelRatio()).toFixed(1), minPx = (1.6 * renderer.getPixelRatio()).toFixed(1);
    mat.onBeforeCompile = function (shader) {
      shader.vertexShader = shader.vertexShader.replace('#include <logdepthbuf_vertex>', 'gl_PointSize = clamp(gl_PointSize, ' + minPx + ', ' + maxPx + ');\n#include <logdepthbuf_vertex>');
    };
    var pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false; pts.raycast = function () {}; pts.renderOrder = 4;
    return { pts: pts, pos: pos, vel: vel, ph: ph, N: N, H: H };
  }

  // ---- 樹冠表面上的點：從樹冠中心往外打一條射線，取最外面的交點 ----
  function crownPoints(geo, center, dirs) {
    var mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    mesh.updateMatrixWorld(true);
    var rc = new THREE.Raycaster(), out = [];
    dirs.forEach(function (d) {
      var dir = new THREE.Vector3(Math.cos(d[1]) * Math.cos(d[0]), Math.sin(d[1]), Math.cos(d[1]) * Math.sin(d[0])).normalize();
      rc.set(center, dir);
      var hits = rc.intersectObject(mesh);
      if (hits.length) out.push(hits[hits.length - 1].point.clone().addScaledVector(dir, 0.07));
    });
    mesh.material.dispose();
    return out;
  }

  // ---- 樹冠朝上的那些面：放大一點點當作積雪（形狀和樹冠的凹凸完全一致） ----
  function snowCapGeometry(src, center, pos, nor) {
    var P = src.attributes.position, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), e = new THREE.Vector3();
    for (var i = 0; i < P.count; i += 3) {
      a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, i + 1); c.fromBufferAttribute(P, i + 2);
      n.subVectors(b, a).cross(e.subVectors(c, a)).normalize();
      if (n.y < 0.6) continue;
      [a, b, c].forEach(function (v) {
        pos.push(center.x + (v.x - center.x) * 1.05, center.y + (v.y - center.y) * 1.05 + 0.05, center.z + (v.z - center.z) * 1.05);
        nor.push(n.x, n.y, n.z);
      });
    }
  }

  function treeMatrices(list) {
    var m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    return list.map(function (pl) { return new THREE.Matrix4().copy(m.compose(p.set(pl.x, pl.y, pl.z), q.setFromAxisAngle(up, pl.rot), sc.setScalar(pl.s))); });
  }
  function instanced(geo, mat, mats) {
    var mesh = new THREE.InstancedMesh(geo, mat, mats.length);
    mats.forEach(function (mx, i) { mesh.setMatrixAt(i, mx); });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.frustumCulled = false;                 // r128 不會依實例計算包圍球
    mesh.raycast = function () {};
    return mesh;
  }

  // ---- 聖誕帽（座標相對於人物腳底：頭的球心在 y 3.95、半徑 0.78；旁分的頭髮最高到 y 4.85） ----
  function santaHatGeometry() {
    var RED = '#d12a2a', WHITE = '#ffffff', HEAD_Y = 3.95;
    var tilt = M(T(0, HEAD_Y, 0), RX(-0.14), T(0, -HEAD_Y, 0));           // 整頂往後戴一點：前緣抬高，不壓到眼睛與眼鏡
    var baseY = 4.38, lowH = 0.82, jointY = baseY + lowH, RB = 0.96, RT = 0.6;   // 尺寸用頭髮的頂點逐一檢查過：沒有任何一點穿出帽子
    var parts = [
      [new THREE.TorusGeometry(RB, 0.19, 8, 22), WHITE, M(tilt, T(0, baseY, 0), RX(Math.PI / 2))],                                   // 白色毛邊
      [new THREE.CylinderGeometry(RT, RB, lowH, 16), RED, M(tilt, T(0, baseY + lowH / 2, 0))],                                        // 帽身下段
      [new THREE.SphereGeometry(RT, 14, 10), RED, M(tilt, T(0, jointY, 0))],                                                            // 彎折處
      [new THREE.CylinderGeometry(0.07, RT, 0.9, 14), RED, M(tilt, T(0, jointY, 0), RZ(-1.0), T(0, 0.45, 0))],                         // 帽尖往右垂
      [new THREE.SphereGeometry(0.21, 12, 8), WHITE, M(tilt, T(0, jointY, 0), RZ(-1.0), T(0, 1.0, 0))]                                    // 毛球
    ];
    return mergeColored(parts);
  }

  // ---- 禮物盒：盒子＋十字緞帶＋蝴蝶結 ----
  function giftParts(x, y, z, w, h, d, box, ribbon, ry) {
    var base = M(T(x, y, z), RY(ry || 0));
    return [
      [new THREE.BoxGeometry(w, h, d), box, M(base, T(0, h / 2, 0))],
      [new THREE.BoxGeometry(w * 1.03, h * 1.03, d * 0.16), ribbon, M(base, T(0, h / 2, 0))],
      [new THREE.BoxGeometry(w * 0.16, h * 1.03, d * 1.03), ribbon, M(base, T(0, h / 2, 0))],
      [new THREE.SphereGeometry(0.2, 8, 6), ribbon, M(base, T(-0.17, h + 0.12, 0), SC(1, 0.7, 0.6))],
      [new THREE.SphereGeometry(0.2, 8, 6), ribbon, M(base, T(0.17, h + 0.12, 0), SC(1, 0.7, 0.6))]
    ];
  }

  // ---- 大聖誕樹的外形：四層圓錐 [半徑, 高度, 底部的 y] ----
  var TIERS = [[2.7, 3.4, 1.0], [2.25, 3.1, 2.9], [1.75, 2.8, 4.7], [1.2, 2.5, 6.4]];
  var TREE_TOP = 8.9;
  function treeRadiusAt(y) {                      // 這個高度的樹有多寬（取各層中最寬的）
    var r = 0;
    TIERS.forEach(function (t) { if (y >= t[2] && y <= t[2] + t[1]) r = Math.max(r, t[0] * (1 - (y - t[2]) / t[1])); });
    return r;
  }

  function build() {
    if (state) return;
    var hospital = ISLAND_MODULES.find(function (m) { return m.id === 0; });
    var pending = [];                              // 全部建好才一次加進場景：中途出錯就什麼都不加，維持原始風格
    var twinkle = [0, 1, 2].map(function () { var m = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }); m.userData.linear = true; return m; });
    var twinkleSway = [0, 1, 2].map(function () { var m = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }); m.userData.linear = true; addWindSway(m, 0.034); return m; });

    // ---------- 飄雪 ----------
    var snow = buildSnow();
    pending.push(snow.pts);

    // ---------- 各島的樹：彩燈；所有的樹：樹冠積雪 ----------
    var V = getVeg();
    var LOW_C = new THREE.Vector3(0, 5.6, 0), HIGH_C = new THREE.Vector3(0.3, 8.4, -0.2);
    var islandTrees = treePlacements.filter(function (t) {
      return ISLAND_MODULES.some(function (m) { return Math.hypot(t.x - m.gridPos.x, t.z - m.gridPos.z) < (m._hexR || 28); });
    });
    if (islandTrees.length) {
      var D = Math.PI / 180, lite = IS_COARSE_POINTER;
      var lowDirs = (lite ? [[20, 8], [140, 12], [260, 6], [80, 42], [200, 46]] : [[20, 8], [92, 14], [164, 6], [236, 12], [308, 8], [56, 44], [176, 48], [296, 42]]).map(function (d) { return [d[0] * D, d[1] * D]; });
      var highDirs = (lite ? [[40, 18], [220, 22]] : [[40, 18], [160, 24], [280, 16]]).map(function (d) { return [d[0] * D, d[1] * D]; });
      var pts = crownPoints(V.lowGeo, LOW_C, lowDirs).concat(crownPoints(V.highGeo, HIGH_C, highDirs));
      var groups = [[], [], []];
      pts.forEach(function (p, i) { groups[i % 3].push(bulbPart(p.x, p.y, p.z, BULB_COLORS[(i * 2) % BULB_COLORS.length], 0.23)); });
      var mats = treeMatrices(islandTrees);
      groups.forEach(function (g, k) { if (g.length) pending.push(instanced(mergeColored(g), twinkleSway[k], mats)); });
    }
    var capPos = [], capNor = [];
    snowCapGeometry(V.lowGeo, LOW_C, capPos, capNor);
    snowCapGeometry(V.highGeo, HIGH_C, capPos, capNor);
    var capGeo = new THREE.BufferGeometry();
    capGeo.setAttribute('position', new THREE.Float32BufferAttribute(capPos, 3));
    capGeo.setAttribute('normal', new THREE.Float32BufferAttribute(capNor, 3));
    var snowMat = new THREE.MeshStandardMaterial({ color: lin('#f4f8ff'), roughness: 0.92, flatShading: true });
    snowMat.userData.linear = true;
    addWindSway(snowMat, 0.034);                   // 和樹冠同樣的搖曳，積雪才會貼著樹
    var caps = instanced(capGeo, snowMat, treeMatrices(treePlacements));
    caps.receiveShadow = true;
    pending.push(caps);

    // ---------- 每座島的外牆掛一圈燈串（一段一段垂下來的弧形），全島畫面也看得到 ----------
    //   島是六邊形：頂點在 0°、60°…（半徑 = _hexR），頂面往下 2.4 才是垂直的外牆；燈掛在外牆上，不碰到島上的步道與橋面
    var staticLights = [[], [], []];
    (function rimLights() {
      var bulb = new THREE.OctahedronGeometry(0.27, 0), perSwag = IS_COARSE_POINTER ? 3 : 5, idx = 0;
      ISLAND_MODULES.forEach(function (m) {
        var R = m._hexR; if (!R) return;
        var yTop = tileTop(m) - 2.75, sag = 0.75, nSwag = Math.max(3, Math.round(R / 4.5));
        for (var e = 0; e < 6; e++) {
          var a0 = e * Math.PI / 3, a1 = (e + 1) * Math.PI / 3, am = (a0 + a1) / 2;
          var x0 = Math.cos(a0) * R, z0 = Math.sin(a0) * R, x1 = Math.cos(a1) * R, z1 = Math.sin(a1) * R;
          var ox = Math.cos(am) * 0.22, oz = Math.sin(am) * 0.22;                       // 往外推一點，貼在牆面外
          for (var sw = 0; sw < nSwag; sw++) {
            for (var b = 0; b < perSwag; b++) {
              var f = (b + 0.5) / perSwag, u = (sw + f) / nSwag;
              var x = m.gridPos.x + x0 + (x1 - x0) * u + ox, z = m.gridPos.z + z0 + (z1 - z0) * u + oz, y = yTop - sag * Math.sin(Math.PI * f);
              staticLights[idx % 3].push([bulb, BULB_COLORS[idx % BULB_COLORS.length], T(x, y, z)]);
              idx++;
            }
          }
        }
      });
    })();

    // ---------- 臺北醫院大門雨遮：聖誕樹、禮物、雪人、燈串 ----------
    var decor = null;
    if (hospital) {
      var top = tileTop(hospital), cx = hospital.gridPos.x, cz = hospital.gridPos.z;
      var tile = null;
      islandGroup.children.forEach(function (g) { if (g.userData && g.userData.id === 0) tile = g; });
      // 雨遮屋頂的高度與前緣：用射線量，不寫死（建築改了也會跟著對準；量不到就不放）
      var rc = new THREE.Raycaster(), TZ = 13.9;
      var roofAt = function (x, z) {
        if (!tile) return null;
        rc.set(new THREE.Vector3(cx + x, top + 13.5, cz + z), new THREE.Vector3(0, -1, 0));
        var hit = rc.intersectObject(tile, true).filter(function (h) { return h.object.isMesh && !(h.object.material.transparent && h.object.material.opacity < 0.6); })[0];
        return hit ? hit.point.y : null;
      };
      scene.updateMatrixWorld(true);
      var roofY = roofAt(0, TZ), ok = roofY !== null && roofY > top + 6 && roofY < top + 13;
      // 屋頂要夠大、而且是平的：樹、禮物、雪人的落點都要在同一個高度上
      [[-3.6, TZ - 2.2], [3.6, TZ - 2.2], [-3.9, TZ + 2.9], [3.4, TZ + 3.0], [6.6, TZ + 0.3], [0, TZ + 3.2]].forEach(function (p) {
        var y = roofAt(p[0], p[1]); if (y === null || Math.abs(y - roofY) > 0.05) ok = false;
      });
      if (ok) {
        var frontZ = TZ; while (frontZ < TZ + 8 && roofAt(0, frontZ + 0.1) !== null && Math.abs(roofAt(0, frontZ + 0.1) - roofY) < 0.05) frontZ += 0.1;   // 雨遮前緣
        var halfW = 0; while (halfW < 14 && roofAt(halfW + 0.1, TZ) !== null && Math.abs(roofAt(halfW + 0.1, TZ) - roofY) < 0.05) halfW += 0.1;            // 雨遮半寬
        var O = T(cx, roofY, cz + TZ);                                       // 樹的底部中心
        var flat = [], smooth = [], lights = staticLights;
        // 樹幹、四層樹冠、每層頂端的積雪
        flat.push([new THREE.CylinderGeometry(0.42, 0.5, 1.3, 8), '#6b4a2f', M(O, T(0, 0.65, 0))]);
        TIERS.forEach(function (t, k) {
          flat.push([new THREE.ConeGeometry(t[0], t[1], 10), k % 2 ? '#23864b' : '#1c7340', M(O, T(0, t[2] + t[1] / 2, 0), RY(k * 0.31))]);
          var sh = t[1] * 0.36;
          flat.push([new THREE.ConeGeometry(t[0] * 0.39, sh, 10), '#f4f8ff', M(O, T(0, t[2] + t[1] - sh / 2 + 0.04, 0), RY(k * 0.31))]);
        });
        // 彩球：沿著每一層的斜面
        var ORN = ['#e11d48', '#f5b301', '#e2e8f0', '#e11d48', '#f5b301'];
        TIERS.forEach(function (t, k) {
          var n = 6 - k;
          for (var i = 0; i < n; i++) {
            var f = 0.16 + ((i * 5 + k * 3) % 7) / 7 * 0.42, a = (i / n) * Math.PI * 2 + k * 0.9;
            var r = t[0] * (1 - f) + 0.1, y = t[2] + t[1] * f;
            smooth.push([new THREE.SphereGeometry(0.22, 10, 8), ORN[(i + k) % ORN.length], M(O, T(Math.cos(a) * r, y, Math.sin(a) * r))]);
          }
        });
        // 燈串：由下往上繞五圈
        var NB = IS_COARSE_POINTER ? 30 : 46;
        for (var i2 = 0; i2 < NB; i2++) {
          var u = i2 / (NB - 1), y2 = 1.35 + u * (TREE_TOP - 1.35 - 0.55), a2 = u * Math.PI * 2 * 5, r2 = treeRadiusAt(y2) + 0.1;
          var mb = M(O, T(Math.cos(a2) * r2, y2, Math.sin(a2) * r2));
          lights[i2 % 3].push([new THREE.IcosahedronGeometry(0.18, 0), BULB_COLORS[i2 % BULB_COLORS.length], mb]);
        }
        // 禮物盒（都在樹的外圍、雨遮範圍內）
        [[-3.6, 1.2, 1.25, 1.0, 1.25, '#dc2626', '#fbbf24', 0.25], [-2.5, 2.9, 0.95, 0.8, 0.95, '#2563eb', '#f8fafc', -0.3],
         [3.2, 2.5, 1.1, 0.9, 1.1, '#16a34a', '#ef4444', 0.5], [-3.9, -1.0, 0.85, 0.7, 0.85, '#f59e0b', '#b91c1c', -0.15]].forEach(function (g) {
          giftParts(g[0], 0, g[1], g[2], g[3], g[4], g[5], g[6], g[7]).forEach(function (p) { p[2] = M(O, p[2]); (p[0].type === 'SphereGeometry' ? smooth : flat).push(p); });
        });
        // 雪人（面向正前方）：三顆雪球、紅蘿蔔鼻子、眼睛、鈕扣、紅圍巾、樹枝手、高帽
        var SM = M(O, T(6.2, 0, 0.3));
        var sm = function (geo, color, m) { smooth.push([geo, color, M(SM, m)]); };
        sm(new THREE.SphereGeometry(1.0, 16, 12), '#f8fbff', T(0, 0.88, 0));
        sm(new THREE.SphereGeometry(0.72, 16, 12), '#f8fbff', T(0, 2.22, 0));
        sm(new THREE.SphereGeometry(0.5, 14, 10), '#f8fbff', T(0, 3.2, 0));
        sm(new THREE.ConeGeometry(0.09, 0.46, 8), '#f97316', M(T(0, 3.2, 0.7), RX(Math.PI / 2)));
        [-0.18, 0.18].forEach(function (x) { sm(new THREE.SphereGeometry(0.065, 8, 6), '#111827', T(x, 3.33, 0.455)); });
        [2.45, 2.1].forEach(function (y3) { sm(new THREE.SphereGeometry(0.075, 8, 6), '#111827', T(0, y3, Math.sqrt(0.72 * 0.72 - (y3 - 2.22) * (y3 - 2.22)) + 0.02)); });
        sm(new THREE.TorusGeometry(0.47, 0.14, 8, 18), '#dc2626', M(T(0, 2.82, 0), RX(Math.PI / 2)));
        sm(new THREE.BoxGeometry(0.24, 0.62, 0.1), '#dc2626', M(T(0.3, 2.55, 0.52), RZ(-0.2)));
        [-1, 1].forEach(function (sgn) { sm(new THREE.CylinderGeometry(0.04, 0.05, 1.0, 6), '#6b4a2f', M(T(sgn * 0.66, 2.38, 0), RZ(sgn * -1.05), T(0, 0.5, 0))); });
        sm(new THREE.CylinderGeometry(0.5, 0.5, 0.07, 14), '#1f2937', T(0, 3.66, 0));
        sm(new THREE.CylinderGeometry(0.33, 0.33, 0.46, 14), '#1f2937', T(0, 3.92, 0));
        sm(new THREE.CylinderGeometry(0.335, 0.335, 0.1, 14), '#dc2626', T(0, 3.76, 0));
        // 雨遮前緣的一排燈串（掛在屋頂邊緣下方一點）
        var edgeZ = frontZ - TZ + 0.14, span = Math.max(2, halfW - 0.3), nEdge = Math.round(span * 2 / 0.85);
        for (var e2 = 0; e2 <= nEdge; e2++) {
          var x2 = -span + (span * 2) * e2 / nEdge;
          lights[e2 % 3].push([new THREE.IcosahedronGeometry(0.18, 0), BULB_COLORS[(e2 * 3) % BULB_COLORS.length], M(O, T(x2, -0.26 - 0.1 * Math.abs(Math.sin(e2 * Math.PI / 4)), edgeZ))]);
        }
        var flatMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true }); flatMat.userData.linear = true;
        var smoothMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }); smoothMat.userData.linear = true;
        var mFlat = new THREE.Mesh(mergeColored(flat), flatMat), mSmooth = new THREE.Mesh(mergeColored(smooth), smoothMat);
        [mFlat, mSmooth].forEach(function (m) { m.castShadow = true; m.receiveShadow = true; m.raycast = function () {}; pending.push(m); });
        // 樹頂的星星：自己會發亮、慢慢轉；外面一圈柔和的光暈
        var shp = new THREE.Shape();
        for (var p2 = 0; p2 < 10; p2++) { var ang = Math.PI / 2 + p2 * Math.PI / 5, rr = p2 % 2 ? 0.34 : 0.8; if (p2) shp.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr); else shp.moveTo(Math.cos(ang) * rr, Math.sin(ang) * rr); }
        var starGeo = new THREE.ExtrudeGeometry(shp, { depth: 0.18, bevelEnabled: false }); starGeo.translate(0, 0, -0.09);
        var starMat = new THREE.MeshBasicMaterial({ color: lin('#ffd84a'), toneMapped: false }); starMat.userData.linear = true;
        var star = new THREE.Mesh(starGeo, starMat);
        star.position.set(cx, roofY + TREE_TOP + 0.62, cz + TZ); star.raycast = function () {};
        pending.push(star);
        var hc = document.createElement('canvas'); hc.width = hc.height = 64;
        var hx = hc.getContext('2d'), hg = hx.createRadialGradient(32, 32, 0, 32, 32, 32);
        hg.addColorStop(0, 'rgba(255,230,140,0.9)'); hg.addColorStop(0.4, 'rgba(255,210,90,0.28)'); hg.addColorStop(1, 'rgba(255,200,60,0)');
        hx.fillStyle = hg; hx.fillRect(0, 0, 64, 64);
        var haloMat = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(hc), transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
        haloMat.userData.linear = true;
        var halo = new THREE.Sprite(haloMat);
        halo.position.copy(star.position); halo.scale.set(4.2, 4.2, 1); halo.raycast = function () {};
        pending.push(halo);
        decor = { star: star, haloMat: haloMat };
      } else {
        console.warn('[聖誕主題] 找不到臺北醫院大門雨遮的屋頂，聖誕樹沒有放上去（其餘裝飾照常）');
      }
    }

    staticLights.forEach(function (g, k) { if (g.length) { var m = new THREE.Mesh(mergeColored(g), twinkle[k]); m.raycast = function () {}; pending.push(m); } });

    // ---------- 兩位醫師的聖誕帽 ----------
    var hats = [];
    if (typeof agents !== 'undefined' && agents && agents.list && agents.meshes && agents.meshes.sidePart) {
      var hatGeo = santaHatGeometry(), hatMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
      hatMat.userData.linear = true;
      agents.list.forEach(function (a, n) {
        if (a.type !== 'doctor') return;
        var mesh = new THREE.Mesh(hatGeo, hatMat);
        mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; mesh.raycast = function () {};
        pending.push(mesh);
        hats.push({ n: n, mesh: mesh });
      });
    }

    // ---------- 全部建好：加進場景 ----------
    pending.forEach(function (o) { scene.add(o); });

    // 遠山的山頂積雪：把高處的地形顏色調白（只在主題載入時調整；期間外主題不載入，所以不需要還原）
    var terrain = null;
    scene.traverse(function (o) { if (o.isMesh && o.geometry && o.geometry.type === 'PlaneGeometry' && o.material && o.material.vertexColors && o.geometry.attributes.position.count > 10000) terrain = o; });
    if (terrain) {
      var P = terrain.geometry.attributes.position, C = terrain.geometry.attributes.color, white = lin('#f1f6fd'), col = new THREE.Color();
      for (var i3 = 0; i3 < P.count; i3++) {
        var y4 = P.getY(i3);
        if (y4 < 80) continue;
        var x4 = P.getX(i3), z4 = P.getZ(i3);
        var k4 = THREE.MathUtils.smoothstep(y4 + Math.sin(x4 * 0.05) * Math.cos(z4 * 0.043) * 9, 92, 126);
        if (k4 <= 0) continue;
        col.setRGB(C.getX(i3), C.getY(i3), C.getZ(i3)).lerp(white, k4 * 0.95);
        C.setXYZ(i3, col.r, col.g, col.b);
      }
      C.needsUpdate = true;
    }

    // 期間內不下太陽雨、不出彩虹（下的是雪）
    if (typeof weather !== 'undefined' && weather && weather.phase === 'idle') weather.nextAt = Infinity;

    state = { snow: snow, twinkle: twinkle.concat(twinkleSway), decor: decor, hats: hats, night: nightFactor, lastT: null };
    nightLinked.push({ apply: function (n) { state.night = n; } });
    setLights(0);
    updateHats();
    markShadowDirty();
  }

  // 彩燈亮度：三組輪流明暗；入夜後整體更亮（星星的光暈也是）
  function setLights(t) {
    var n = state.night, base = 0.82 + 0.5 * n;
    state.twinkle.forEach(function (m, i) {
      var k = i % 3, tw = 0.62 + 0.38 * Math.sin(t * 2.4 + k * 2.094);
      m.color.setScalar(base * tw);
    });
    if (state.decor) state.decor.haloMat.opacity = 0.22 + 0.5 * n;
  }

  // 聖誕帽跟著醫師的頭：直接用醫師頭髮那一件的位置（同一個人、同一幀），所以走路、進出門口的縮放都一致
  function updateHats() {
    if (!state.hats.length || !agents || !agents.meshes.sidePart) return;
    state.hats.forEach(function (h) {
      agents.meshes.sidePart.getMatrixAt(h.n, h.mesh.matrix);
      h.mesh.matrixWorldNeedsUpdate = true;
    });
  }

  function frame(t, dt) {
    if (!state) return;
    // 飄雪：緩緩落下、左右飄；跟著鏡頭注視的位置
    var s = state.snow, pos = s.pos, d = Math.min(dt, 0.1);
    for (var k = 0; k < s.N; k++) {
      var i = k * 3, y = pos[i + 1] - s.vel[k] * d;
      if (y < 0) y += s.H;
      pos[i + 1] = y;
      pos[i] += Math.sin(t * 0.7 + s.ph[k]) * 5 * d;
    }
    s.pts.geometry.attributes.position.needsUpdate = true;
    s.pts.position.set(controls.target.x, 0, controls.target.z);
    setLights(t);
    if (state.decor) state.decor.star.rotation.y = t * 0.6;
    updateHats();
  }

  S.theme = { id: 'xmas', name: '聖誕裝飾', build: build, frame: frame };
})();
