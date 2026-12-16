/* =====================================================================
 * render-3d.js – Màn hình trái "Model" dựng 3D bằng Three.js (WebGL)
 *
 * Mô phỏng vẫn tính trong mặt phẳng dọc (f, u); khi vẽ, mỗi điểm được đặt
 * vào không gian 3D theo hướng nhìn của model (st.s = cos góc quay) cộng độ
 * lệch ngang hai bên (P / T): khớp háng, vai, chân chó, bánh xe…
 * Trục thế giới: X ngang hộp (= x mô phỏng), Y lên, Z ngang (hướng về người xem).
 * Chỉ vẽ, không đổi trạng thái mô phỏng (camera / mesh là trạng thái hiển thị).
 * ===================================================================== */
(function () {
  const Sim = window.Sim;
  const T = window.THREE;
  if (!T) { Sim.createScene3D = () => null; return; } // không nạp được Three.js
  const V3 = () => new T.Vector3();
  const FOV = 35;

  // độ lệch ngang (m, người lớn 1,75 m; co giãn theo Sim.S) – gần đúng theo nhân trắc học
  const HIP_W = 0.09, SHOULDER_W = 0.19;
  const COL = { skin: '#e2ad8c', shirt: '#3b7bd8', pants: '#2b3d58', shoe: '#1f2329', sole: '#d9d9d9', hair: '#2a1d16' };
  const BABY = { skin: '#f1c3a3', onesie: '#8fcbef', diaper: '#f4f1ea', hair: '#7a5538' };
  const DOG_COL = { fur: '#c98f4e', dark: '#8a5a2b', nose: '#1d1612', collar: '#d33b3b', tongue: '#e8737c' };

  const mat = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0, ...o });
  const UNIT_SPHERE = new T.SphereGeometry(1, 20, 14);
  const UNIT_BOX = new T.BoxGeometry(1, 1, 1);
  const cylGeo = {}; // hình trụ đơn vị (cao 1, gốc ở giữa), đầu trên = tỉ lệ bán kính
  const cyl = (ratio) => (cylGeo[ratio] ||= new T.CylinderGeometry(ratio, 1, 1, 16));

  // rgba(...) / #hex -> { color, alpha }
  function parseCol(s) {
    const m = /rgba?\(([^)]+)\)/.exec(s);
    if (!m) return { color: new T.Color(s), alpha: 1 };
    const v = m[1].split(',').map(Number);
    return { color: new T.Color(v[0] / 255, v[1] / 255, v[2] / 255), alpha: v[3] ?? 1 };
  }
  function label(text) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 40;
    const g = c.getContext('2d');
    g.font = '24px system-ui'; g.fillStyle = 'rgba(190,215,240,0.8)'; g.fillText(text, 4, 28);
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace;
    const sp = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    sp.scale.set(0.42, 0.13, 1);
    return sp;
  }

  // ---- mesh đặt bằng ma trận (không dùng position / rotation) ----
  const _x = V3(), _y = V3(), _z = V3(), _m = V3();
  function place(mesh, on) { mesh.visible = on; return on; }
  // hình trụ từ a đến b, bán kính ra (đầu a), độ dẹt ngang sz (1 = tròn); lat: vector ngang (vuông góc đoạn)
  function segment(mesh, a, b, ra, lat, sx = 1, sz = 1) {
    _y.subVectors(b, a);
    const len = _y.length();
    if (len < 1e-6) return place(mesh, false);
    _y.divideScalar(len);
    _z.copy(lat);
    _x.crossVectors(_y, _z).normalize();
    _z.crossVectors(_x, _y);
    _m.addVectors(a, b).multiplyScalar(0.5);
    mesh.matrix.makeBasis(_x.multiplyScalar(ra * sx), _y.multiplyScalar(len), _z.multiplyScalar(ra * sz)).setPosition(_m);
    mesh.matrixWorldNeedsUpdate = true;
    return place(mesh, true);
  }
  // khối (cầu / hộp) tại p với các trục ax, ay, az (đơn vị) và bán trục rx, ry, rz
  function ellipsoid(mesh, p, ax, ay, az, rx, ry, rz) {
    mesh.matrix.makeBasis(_x.copy(ax).multiplyScalar(rx), _y.copy(ay).multiplyScalar(ry), _z.copy(az).multiplyScalar(rz)).setPosition(p);
    mesh.matrixWorldNeedsUpdate = true;
    return place(mesh, true);
  }
  function mk(group, geo, material, shadow = true) {
    const m = new T.Mesh(geo, material);
    m.matrixAutoUpdate = false;
    m.castShadow = shadow;
    group.add(m);
    return m;
  }

  // ---- khung nhìn của model trong mặt phẳng dọc -> thế giới ----
  // F = hướng mặt, R = bên phải; s = cos(góc quay) (st.s, o.s), quay qua phía sau khi đổi hướng
  function Frame() {
    const f = { px: 0, y0: 0, c: 1, sn: 0, F: V3(), R: V3(), U: new T.Vector3(0, 1, 0) };
    f.set = (px, s, y0 = 0) => {
      f.px = px; f.y0 = y0;
      f.c = Math.max(-1, Math.min(1, s)); f.sn = Math.sqrt(1 - f.c * f.c);
      f.F.set(f.c, 0, -f.sn); f.R.set(f.sn, 0, f.c);
      return f;
    };
    // điểm local [f, u] + độ lệch ngang lat (dương = bên phải) -> out
    f.p = (p, lat, out) => out.set(f.px + p[0] * f.c + lat * f.sn, p[1] + f.y0, -p[0] * f.sn + lat * f.c);
    // hướng local (df, du) -> out (đơn vị)
    f.d = (df, du, out) => out.set(df * f.c, du, -df * f.sn).normalize();
    return f;
  }

  // =====================================================================
  // NGƯỜI
  // =====================================================================
  function buildHuman(scene) {
    const g = new T.Group(); scene.add(g);
    const M = {
      skin: mat(COL.skin), shirt: mat(COL.shirt), pants: mat(COL.pants), shoe: mat(COL.shoe, { roughness: 0.5 }),
      sole: mat(COL.sole), hair: mat(COL.hair, { roughness: 0.9 }), face: mat(COL.skin), dark: mat('#221814'),
      lip: mat('#8a3b33'), mouth: mat('#6b2424'), tear: mat('#9fd6ff', { transparent: true, opacity: 0.85 }),
      wet: mat('#f0c328', { transparent: true }), poop: mat('#8c5f28', { transparent: true }),
      mat: mat('#f0a0be', { transparent: true }),
      nipple: mat('#e8b27a'), ring: mat('#ff8fb1'), milk: mat('#fffaf0'),
      glass: mat('#d7ebff', { transparent: true, opacity: 0.28, roughness: 0.1, depthWrite: false }),
      foot: new T.MeshBasicMaterial({ color: '#96c8ff', transparent: true, depthWrite: false }),
      toy: ['#ff6b6b', '#ffd93d', '#6bcb77', '#4d96ff'].map((c) => mat(c)),
    };
    const H = { g, M };
    const limb = () => ({}); // các mesh của một bên
    for (const s of Sim.SIDES) {
      const L = (H[s] = limb());
      L.thigh = mk(g, cyl(0.72), M.pants); L.knee = mk(g, UNIT_SPHERE, M.pants);
      L.shank = mk(g, cyl(0.69), M.pants); L.ankle = mk(g, UNIT_SPHERE, M.skin);
      L.foot = mk(g, UNIT_SPHERE, M.shoe); L.sole = mk(g, UNIT_SPHERE, M.sole);
      L.diaper = mk(g, cyl(0.85), M.pants);
      L.upper = mk(g, cyl(0.77), M.shirt); L.shoulder = mk(g, UNIT_SPHERE, M.shirt); L.elbow = mk(g, UNIT_SPHERE, M.skin);
      L.sleeve = mk(g, cyl(0.9), M.shirt);
      L.fore = mk(g, cyl(0.76), M.skin); L.wrist = mk(g, UNIT_SPHERE, M.skin);
      L.hand = mk(g, cyl(0.77), M.skin); L.fist = mk(g, UNIT_SPHERE, M.skin);
      L.eye = mk(g, UNIT_SPHERE, M.dark, false); L.ear = mk(g, UNIT_SPHERE, M.face);
      L.tear = mk(g, UNIT_SPHERE, M.tear, false);
    }
    H.pelvis = mk(g, UNIT_SPHERE, M.pants);
    H.belly = mk(g, cyl(1.05), M.pants);
    H.chest = mk(g, cyl(1.05), M.shirt);
    H.shoulders = mk(g, UNIT_SPHERE, M.shirt);
    H.neck = mk(g, cyl(0.95), M.skin);
    H.head = mk(g, UNIT_SPHERE, M.face);
    H.hair = mk(g, new T.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), M.hair);
    H.nose = mk(g, UNIT_SPHERE, M.face, false);
    H.mouth = mk(g, UNIT_SPHERE, M.lip, false);
    H.wet = mk(g, UNIT_SPHERE, M.wet, false);
    H.poop = mk(g, UNIT_SPHERE, M.poop);
    // bình sữa
    H.nipple = mk(g, cyl(1.8), M.nipple); H.ring = mk(g, cyl(1), M.ring);
    H.milk = mk(g, cyl(1), M.milk); H.bottle = mk(g, cyl(1), M.glass, false);
    // đồ chơi treo: 4 múi màu + dây
    H.toy = new T.Group(); g.add(H.toy);
    M.toy.forEach((m, i) => { const q = new T.Mesh(new T.SphereGeometry(1, 12, 10, (i * Math.PI) / 2, Math.PI / 2), m); q.castShadow = true; H.toy.add(q); });
    H.string = new T.Line(new T.BufferGeometry().setFromPoints([V3(), new T.Vector3(0, 0.8, 0)]), new T.LineBasicMaterial({ color: '#dce6f0', transparent: true, opacity: 0.6 }));
    H.toy.add(H.string);
    // thảm khi nằm, dấu chân
    H.mat = mk(g, UNIT_BOX, M.mat, false); H.mat.receiveShadow = true;
    H.prints = [];
    for (let i = 0; i < 24; i++) {
      const m = new T.Mesh(new T.CircleGeometry(1, 16), M.foot.clone());
      m.rotation.x = -Math.PI / 2; m.visible = false; g.add(m); H.prints.push(m);
    }
    H.frame = Frame();
    H.lastBaby = null;
    return H;
  }

  const _a = V3(), _b = V3(), _c = V3(), _d = V3(), _e = V3(), _ax = V3(), _ay = V3(), _az = V3(), _hx = V3(), _hy = V3();
  function updateHuman(H, st, sink) {
    const Kw = st.D.Kw, A = st.A || {}, S = Sim.S, pf = Sim.PROFILE;
    const baby = pf.age < 1, fat = baby ? 1.25 : 1, kh = S * (pf.headScale || 1);
    const M = H.M, f = H.frame.set(st.px, st.s, -sink);
    H.g.visible = true;
    if (H.lastBaby !== baby) { // đổi trang phục người lớn / em bé
      H.lastBaby = baby;
      M.skin.color.set(baby ? BABY.skin : COL.skin);
      M.shirt.color.set(baby ? BABY.onesie : COL.shirt);
      M.pants.color.set(baby ? BABY.diaper : COL.pants);
      M.hair.color.set(baby ? BABY.hair : COL.hair);
      for (const s of Sim.SIDES) {
        H[s].thigh.material = H[s].shank.material = H[s].knee.material = baby ? M.skin : M.pants;
        H[s].foot.material = baby ? M.skin : M.shoe;
        H[s].upper.material = H[s].shoulder.material = baby ? M.skin : M.shirt;
      }
    }
    const F = A.face || {};
    M.face.color.set(baby ? BABY.skin : COL.skin).lerp(new T.Color('#ff4a3c'), 0.28 * (F.red || 0));
    const P = (p, lat, out) => f.p(p, lat, out);
    const R = f.R;
    // thân: chậu -> ngực -> vai (mặt cắt elip: sâu theo f, rộng theo ngang)
    const tAt = (t, out) => P([Kw.hip[0] + (Kw.shoulder[0] - Kw.hip[0]) * t, Kw.hip[1] + (Kw.shoulder[1] - Kw.hip[1]) * t], 0, out);
    const br = 1 + 0.07 * (A.breath || 0);
    tAt(0, _a); tAt(0.28, _b); tAt(0.86, _c);
    segment(H.belly, _a, _b, 0.1 * S * fat, R, 1, 1.5);
    segment(H.chest, _b, _c, 0.105 * S * fat * br, R, 1, 1.55);
    _ay.subVectors(_c, _a).normalize(); _ax.crossVectors(_ay, R).normalize();
    ellipsoid(H.shoulders, _c, _ax, _ay, R, 0.118 * S * fat * br, 0.085 * S, 0.182 * S * fat);
    ellipsoid(H.pelvis, _a, _ax, _ay, R, 0.105 * S * fat * (baby ? 1.25 : 1), 0.085 * S * fat, 0.15 * S * fat * (baby ? 1.1 : 1));
    // cổ, đầu
    P(Kw.shoulder, 0, _a); P(Kw.neck, 0, _b);
    segment(H.neck, _a, _b, 0.042 * S * fat, R);
    const ha = Kw.headAngle, hc = Math.cos(ha), hs = Math.sin(ha);
    f.d(hc, -hs, _hx); f.d(hs, hc, _hy); // trục mặt / trục đỉnh đầu
    const HP = (hf, hu, lat, out) => P(Sim.headPoint(Kw, hf, hu), lat * kh, out);
    HP(0, 0, 0, _a);
    ellipsoid(H.head, _a, _hx, _hy, R, (baby ? 0.1 : 0.095) * kh, (baby ? 0.105 : 0.115) * kh, (baby ? 0.095 : 0.083) * kh);
    _d.copy(_hy).addScaledVector(_hx, -0.55).normalize(); _e.crossVectors(_d, R).normalize(); // chỏm tóc lệch ra sau
    HP(-0.006, 0.012, 0, _b);
    ellipsoid(H.hair, _b, _e, _d, R, (baby ? 0.096 : 0.104) * kh, (baby ? 0.1 : 0.11) * kh, (baby ? 0.093 : 0.088) * kh);
    HP(0.097, -0.01, 0, _b); ellipsoid(H.nose, _b, _hx, _hy, R, 0.018 * kh, 0.02 * kh, 0.015 * kh);
    // miệng: mở khi khóc / bú, mím khi rặn
    const open = F.grimace > 0.3 ? 0 : Math.max(F.mouth || 0, F.suck > 0 ? 0.15 + 0.1 * F.suck : 0);
    H.mouth.material = open > 0.2 ? M.mouth : M.lip;
    HP(0.088, -0.058, 0, _b);
    ellipsoid(H.mouth, _b, _hx, _hy, R, 0.012 * kh, (0.005 + 0.022 * open) * kh, (0.02 + 0.01 * open) * kh);
    const eyesClosed = Math.min(1, F.eyes || 0);
    for (const s of Sim.SIDES) {
      const L = H[s], sg = s === 'R' ? 1 : -1, K = Kw[s];
      HP(0.082, 0.012, 0.034 * sg, _b);
      ellipsoid(L.eye, _b, _hx, _hy, R, 0.01 * kh, Math.max(0.0015, 0.013 * (1 - 0.88 * eyesClosed)) * kh, 0.011 * kh);
      HP(-0.008, -0.005, 0.085 * sg * (baby ? 1.1 : 1), _b);
      ellipsoid(L.ear, _b, _hx, _hy, R, 0.02 * kh, 0.03 * kh, 0.012 * kh);
      // nước mắt rơi theo phương thẳng đứng
      if (F.tears > 0.01) {
        const t = ((F.ph || 0) + (sg > 0 ? 0 : 0.5)) % 1;
        HP(0.08, 0.0, 0.04 * sg, _b); _b.y -= (0.01 + 0.07 * t) * kh;
        ellipsoid(L.tear, _b, _hx, _hy, R, 0.007 * kh, 0.01 * kh, 0.007 * kh);
      } else place(L.tear, false);
      // chân
      const hw = HIP_W * S * fat * sg;
      P(Kw.hip, hw, _a); P(K.knee, hw, _b); P(K.ankle, hw, _c);
      segment(L.thigh, _a, _b, 0.075 * S * fat, R);
      ellipsoid(L.knee, _b, f.F, f.U, R, 0.054 * S * fat, 0.054 * S * fat, 0.054 * S * fat);
      segment(L.shank, _b, _c, 0.052 * S * fat, R);
      ellipsoid(L.ankle, _c, f.F, f.U, R, 0.036 * S * fat, 0.036 * S * fat, 0.036 * S * fat);
      if (place(L.diaper, baby)) {
        _d.lerpVectors(_a, _b, 0.32);
        segment(L.diaper, _a, _d, 0.1 * S * fat, R);
      }
      // bàn chân: hộp từ gót tới mũi, mặt trên theo pháp tuyến mu bàn chân
      P(K.heel, hw, _a); P(K.toe, hw, _b);
      const dx = K.toe[0] - K.heel[0], dy = K.toe[1] - K.heel[1], l = Math.sqrt(dx * dx + dy * dy) || 1;
      f.d(dx, dy, _ax); f.d(-dy / l, dx / l, _ay);
      const fh = 0.075 * S, fw = (baby ? 0.1 : 0.095) * S * fat;
      _m.addVectors(_a, _b).multiplyScalar(0.5).addScaledVector(_ay, fh * 0.5 + 0.004);
      ellipsoid(L.foot, _m, _ax, _ay, R, l * 0.56, fh * 0.62, fw * 0.55);
      if (place(L.sole, !baby)) { _m.addScaledVector(_ay, -fh * 0.42); ellipsoid(L.sole, _m, _ax, _ay, R, l * 0.57, 0.014 * S, fw * 0.56); }
      // tay
      const sw = SHOULDER_W * S * fat * sg;
      P(Kw.shoulder, sw, _a); P(K.elbow, sw, _b); P(K.wrist, sw, _c); P(K.hand, sw, _d);
      _a.addScaledVector(_e.subVectors(_b, _a).normalize(), 0.02 * S); // khớp vai hơi thấp hơn đỉnh vai
      ellipsoid(L.shoulder, _a, f.F, f.U, R, 0.05 * S * fat, 0.05 * S * fat, 0.05 * S * fat);
      segment(L.upper, _a, _b, 0.048 * S * fat, R);
      if (place(L.sleeve, baby)) { _e.lerpVectors(_a, _b, 0.45); segment(L.sleeve, _a, _e, 0.056 * S * fat, R); }
      ellipsoid(L.elbow, _b, f.F, f.U, R, 0.037 * S * fat, 0.037 * S * fat, 0.037 * S * fat);
      segment(L.fore, _b, _c, 0.034 * S * fat, R);
      ellipsoid(L.wrist, _c, f.F, f.U, R, 0.026 * S * fat, 0.026 * S * fat, 0.026 * S * fat);
      segment(L.hand, _c, _d, 0.026 * S * fat, R, 0.8, 1);
      ellipsoid(L.fist, _d, f.F, f.U, R, 0.022 * S * fat, 0.022 * S * fat, 0.022 * S * fat);
    }
    // vết ướt / bẩn trên tã
    if (baby && A.wet > 0.01) {
      M.wet.opacity = 0.75 * A.wet;
      P(Sim.segPoint(Kw, 'trunk', 'R', 1.0, 0.1), 0, _a);
      ellipsoid(H.wet, _a, f.F, f.U, R, 0.02 * S, (0.03 + 0.05 * A.wet) * S, (0.04 + 0.06 * A.wet) * S);
    } else place(H.wet, false);
    if (baby && A.poop > 0.01) {
      M.poop.opacity = Math.min(1, 0.85 * A.poop + 0.15);
      P(Sim.segPoint(Kw, 'trunk', 'R', 1.02, -0.1 - 0.03 * A.poop), 0, _a);
      const r = (0.02 + 0.045 * A.poop) * S;
      ellipsoid(H.poop, _a, f.F, f.U, R, r, r * 0.8, r * 1.2);
    } else place(H.poop, false);
    updateProps(H, Kw, A, f, S);
    // thảm khi nằm (trên mặt đất)
    const E = Sim.ENV, xc = st.px + st.s * st.D.com[0];
    if (place(H.mat, st.lieBlend > 0.01 && E.ground)) {
      M.mat.opacity = 0.55 * st.lieBlend;
      _a.set(xc, 0.006, 0);
      ellipsoid(H.mat, _a, _ax.set(1, 0, 0), _ay.set(0, 1, 0), _az.set(0, 0, 1), 1.5 * Sim.H, 0.012, 0.9 * Sim.H);
    }
    // dấu chân trên sàn
    for (let i = 0; i < H.prints.length; i++) {
      const fp = st.footprints[st.footprints.length - 1 - i], m = H.prints[i];
      if (!fp || !E.ground) { m.visible = false; continue; }
      m.visible = true;
      m.material.opacity = 0.22 * Math.max(0, 1 - fp.age / 6);
      m.position.set(fp.x, 0.004, (fp.side === 'R' ? 1 : -1) * HIP_W * S * Math.sign(st.s || 1));
      m.scale.set(0.12 * S, 0.045 * S, 1);
    }
  }

  // bình sữa (núm ở miệng, thân hướng về hai bàn tay) và đồ chơi treo
  function updateProps(H, Kw, A, f, S) {
    const R = f.R;
    const on = A.bottle != null;
    for (const k of ['nipple', 'ring', 'milk', 'bottle']) place(H[k], on);
    if (on) {
      const mouth = Sim.headPoint(Kw, 0.1, -0.062);
      const hand = [0.5 * (Kw.R.wrist[0] * 0.6 + Kw.R.hand[0] * 0.4 + Kw.L.wrist[0] * 0.6 + Kw.L.hand[0] * 0.4), 0.5 * (Kw.R.wrist[1] * 0.6 + Kw.R.hand[1] * 0.4 + Kw.L.wrist[1] * 0.6 + Kw.L.hand[1] * 0.4)];
      let dx = hand[0] - mouth[0], dy = hand[1] - mouth[1];
      const l = Math.sqrt(dx * dx + dy * dy) || 1; dx /= l; dy /= l;
      const at = (d, out) => f.p([mouth[0] + dx * d, mouth[1] + dy * d], 0, out);
      const nip = 0.025, len = 0.13, rad = 0.028; // kích thước bình sữa thật (m)
      at(0, _a); at(nip, _b); segment(H.nipple, _a, _b, 0.006, R);
      at(nip + 0.018, _c); segment(H.ring, _b, _c, rad * 1.05, R);
      at(nip + 0.018 + len * Math.max(0.02, A.bottle), _d); segment(H.milk, _c, _d, rad * 0.88, R);
      at(nip + 0.018 + len, _d); segment(H.bottle, _c, _d, rad, R);
    }
    H.toy.visible = !!Kw.toy;
    if (Kw.toy) {
      f.p(Kw.toy, 0, H.toy.position);
      const r = 0.035;
      for (let i = 0; i < 4; i++) H.toy.children[i].scale.setScalar(r);
      H.toy.rotation.y = Kw.toy[0] * 20;
    }
  }

  // =====================================================================
  // CON CHÓ
  // =====================================================================
  function buildDog(scene) {
    const g = new T.Group(); scene.add(g);
    const M = { fur: mat(DOG_COL.fur, { roughness: 0.9 }), dark: mat(DOG_COL.dark, { roughness: 0.9 }), nose: mat(DOG_COL.nose, { roughness: 0.4 }),
      collar: mat(DOG_COL.collar), tongue: mat(DOG_COL.tongue) };
    const D = { g, legs: {}, frame: Frame() };
    for (const l of Sim.DOG_LEGS) {
      D.legs[l] = { up: mk(g, cyl(0.6), M.fur), j1: mk(g, UNIT_SPHERE, M.fur), mid: mk(g, cyl(0.7), M.fur), j2: mk(g, UNIT_SPHERE, M.fur),
        low: mk(g, cyl(1.1), M.fur), paw: mk(g, UNIT_SPHERE, M.dark), muscle: mk(g, UNIT_SPHERE, M.fur) };
    }
    D.chest = mk(g, UNIT_SPHERE, M.fur); D.rump = mk(g, UNIT_SPHERE, M.fur); D.belly = mk(g, UNIT_SPHERE, M.fur);
    D.neck = mk(g, cyl(0.68), M.fur); D.collar = mk(g, cyl(1), M.collar);
    D.head = mk(g, UNIT_SPHERE, M.fur); D.snout = mk(g, cyl(0.68), M.fur); D.jaw = mk(g, cyl(0.77), M.fur);
    D.tongue = mk(g, cyl(0.9), M.tongue); D.nose = mk(g, UNIT_SPHERE, M.nose);
    D.eyes = [mk(g, UNIT_SPHERE, M.nose, false), mk(g, UNIT_SPHERE, M.nose, false)];
    D.ears = [mk(g, cyl(1.2), M.dark), mk(g, cyl(1.2), M.dark)];
    D.tail = [0, 1, 2, 3].map(() => mk(g, cyl(0.85), M.fur));
    return D;
  }
  function updateDog(D, o) {
    const P = o.P;
    D.g.visible = !!P;
    if (!P) return;
    const f = D.frame.set(o.px, o.s), R = f.R;
    const W = (p, lat, out) => f.p(p, lat, out);
    for (const l of Sim.DOG_LEGS) {
      const L = P.legs[l], m = D.legs[l], hind = l[1] === 'H', lat = (l[0] === 'R' ? 1 : -1) * (hind ? 0.09 : 0.085);
      W(L.base, lat, _a); W(L.mid, lat, _b); W(L.low, lat, _c); W(L.paw, lat, _d);
      segment(m.up, _a, _b, hind ? 0.065 : 0.048, R);
      ellipsoid(m.j1, _b, f.F, f.U, R, 0.033, 0.033, 0.033);
      segment(m.mid, _b, _c, hind ? 0.03 : 0.028, R);
      ellipsoid(m.j2, _c, f.F, f.U, R, 0.02, 0.02, 0.02);
      segment(m.low, _c, _d, 0.019, R);
      _d.y += 0.012; ellipsoid(m.paw, _d, f.F, f.U, R, 0.038, 0.02, 0.03);
      W(L.base, lat * 0.7, _e); ellipsoid(m.muscle, _e, f.F, f.U, R, hind ? 0.085 : 0.07, hind ? 0.1 : 0.085, 0.06);
    }
    // thân: ngực + mông (elip theo trục thân P.th)
    f.d(Math.cos(P.th), Math.sin(P.th), _ax); f.d(-Math.sin(P.th), Math.cos(P.th), _ay);
    W(Sim.dogBodyPt(P, 0.15, -0.02), 0, _a); ellipsoid(D.chest, _a, _ax, _ay, R, 0.23, 0.15, 0.125);
    W(Sim.dogBodyPt(P, -0.18, 0.02), 0, _a); ellipsoid(D.rump, _a, _ax, _ay, R, 0.2, 0.12, 0.115);
    W(Sim.dogBodyPt(P, -0.02, 0.0), 0, _a); ellipsoid(D.belly, _a, _ax, _ay, R, 0.26, 0.115, 0.11);
    // cổ + vòng cổ
    W(P.neck0, 0, _a); W(P.atlas, 0, _b);
    segment(D.neck, _a, _b, 0.075, R);
    _c.lerpVectors(_a, _b, 0.52); _d.lerpVectors(_a, _b, 0.68);
    segment(D.collar, _c, _d, 0.066, R);
    // đầu (khung đầu: f về mõm, u lên)
    const c = Math.cos(P.headAng), s = Math.sin(P.headAng);
    const hp = (hf, hu, lat, out) => W([P.head[0] + c * hf - s * hu, P.head[1] + s * hf + c * hu], lat, out);
    f.d(c, s, _ax); f.d(-s, c, _ay);
    hp(0, 0, 0, _a); ellipsoid(D.head, _a, _ax, _ay, R, 0.085, 0.07, 0.068);
    hp(0.04, -0.01, 0, _a); hp(0.155, -0.03, 0, _b); segment(D.snout, _a, _b, 0.04, R);
    const mo = P.mouth;
    hp(0.03, -0.04, 0, _a); hp(0.13, -0.05 - 0.04 * mo, 0, _b); segment(D.jaw, _a, _b, 0.022, R, 1, 1.3);
    if (place(D.tongue, mo > 0.3)) { hp(0.08, -0.045, 0, _a); hp(0.12, -0.07 - 0.05 * mo, 0, _b); segment(D.tongue, _a, _b, 0.013, R, 0.6, 1.4); }
    hp(0.168, -0.022, 0, _a); ellipsoid(D.nose, _a, _ax, _ay, R, 0.018, 0.017, 0.02);
    for (let i = 0; i < 2; i++) {
      const sg = i ? -1 : 1;
      hp(0.05, 0.022, 0.042 * sg, _a); ellipsoid(D.eyes[i], _a, _ax, _ay, R, 0.011, 0.011, 0.011);
      hp(-0.025, 0.035, 0.058 * sg, _a); hp(-0.04, -0.05, 0.068 * sg, _b); segment(D.ears[i], _a, _b, 0.028, R, 1, 0.35);
    }
    for (let i = 0; i < 4; i++) { W(P.tail[i], 0, _a); W(P.tail[i + 1], 0, _b); segment(D.tail[i], _a, _b, 0.026 - i * 0.004, R); }
  }

  // =====================================================================
  // XE Ô TÔ (thân đùn từ biên dạng hông xe; bánh theo toạ độ mô phỏng)
  // =====================================================================
  const CAR_W = 1.66, TRACK = 0.74;
  function buildCar(scene) {
    const C = Sim.CAR_SHAPE;
    const g = new T.Group(); scene.add(g);
    const body = new T.Group(); g.add(body);
    const shape = new T.Shape(C.PROF.map(([x, y]) => new T.Vector2(x, y - C.Y0)));
    const geo = new T.ExtrudeGeometry(shape, { depth: CAR_W - 0.08, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 3 });
    geo.translate(0, 0, -(CAR_W - 0.08) / 2);
    const paint = mat('#c63b35', { roughness: 0.35, metalness: 0.35 });
    const glass = mat('#9ccbe8', { roughness: 0.1, metalness: 0.2, side: T.DoubleSide });
    const dark = mat('#2a2d33');
    const shell = new T.Mesh(geo, paint); shell.castShadow = true; body.add(shell);
    for (const sg of [1, -1]) for (const w of C.WIN) { // cửa sổ hai bên
      const m = new T.Mesh(new T.ShapeGeometry(new T.Shape(w.map(([x, y]) => new T.Vector2(x, y - C.Y0)))), glass);
      m.position.z = sg * (CAR_W / 2 + 0.002); body.add(m);
    }
    const slab = (p, q, w, thick, material, inset = 0.06) => { // tấm phẳng nối hai điểm biên dạng (kính trước / sau)
      const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.sqrt(dx * dx + dy * dy);
      const m = new T.Mesh(UNIT_BOX, material);
      m.scale.set(l * 0.94, thick, w);
      m.rotation.z = Math.atan2(dy, dx);
      m.position.set((p[0] + q[0]) / 2 - (dy / l) * inset, (p[1] + q[1]) / 2 - C.Y0 + (dx / l) * inset, 0);
      body.add(m); return m;
    };
    slab([-0.05, 1.46], [0.68, 1.02], CAR_W * 0.86, 0.02, glass);
    slab([-1.98, 0.98], [-1.62, 1.42], CAR_W * 0.86, 0.02, glass);
    const box = (x0, x1, y0, y1, z, w, material) => {
      const m = new T.Mesh(UNIT_BOX, material);
      m.scale.set(x1 - x0, y1 - y0, w); m.position.set((x0 + x1) / 2, (y0 + y1) / 2 - C.Y0, z); body.add(m); return m;
    };
    box(1.5, 1.8, 0.34, 0.52, 0, CAR_W + 0.04, dark); box(-2.1, -1.8, 0.32, 0.52, 0, CAR_W + 0.04, dark); // cản
    const lightMat = (c) => new T.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.6 });
    const head = lightMat('#fff6c8'), tail = lightMat('#8a1d1d'), rev = lightMat('#ffffff');
    const car = { g, body, tail, rev, wheels: [] };
    for (const sg of [1, -1]) {
      box(1.56, 1.74, 0.67, 0.79, sg * 0.58, 0.32, head);
      box(-2.1, -1.98, 0.8, 0.96, sg * 0.6, 0.3, tail);
      box(-2.1, -2.0, 0.62, 0.72, sg * 0.35, 0.16, rev);
    }
    // bánh: lốp + mâm + 5 nan (để thấy bánh quay)
    const R = Sim.CAR.r;
    const tyreG = new T.CylinderGeometry(R, R, 0.2, 28); tyreG.rotateX(Math.PI / 2);
    const rimG = new T.CylinderGeometry(R * 0.58, R * 0.58, 0.205, 24); rimG.rotateX(Math.PI / 2);
    const tyre = mat('#16181c', { roughness: 0.9 }), rim = mat('#aeb6bf', { metalness: 0.6, roughness: 0.3 }), spoke = mat('#5d646d');
    for (let i = 0; i < 4; i++) {
      const w = new T.Group(); g.add(w);
      const t = new T.Mesh(tyreG, tyre); t.castShadow = true; w.add(t);
      w.add(new T.Mesh(rimG, rim));
      for (let k = 0; k < 5; k++) {
        const s = new T.Mesh(UNIT_BOX, spoke), a = (k * Math.PI * 2) / 5;
        s.scale.set(R * 0.45, R * 0.09, 0.21); s.position.set(Math.cos(a) * R * 0.33, Math.sin(a) * R * 0.33, 0); s.rotation.z = a;
        w.add(s);
      }
      w.position.z = (i % 2 ? -1 : 1) * TRACK;
      car.wheels.push(w);
    }
    return car;
  }
  function updateCar(car, o) {
    car.g.visible = true;
    car.body.position.set(o.x, o.y, 0);
    car.body.rotation.z = o.th;
    const braking = o.brake > 0 && Math.abs(o.vx) > 0.05;
    car.tail.emissive.set(braking ? '#ff2a2a' : '#8a1d1d'); car.tail.emissiveIntensity = braking ? 2.2 : 0.5;
    car.rev.emissiveIntensity = o.u < 0 ? 2 : 0.05;
    [o.wf, o.wf, o.wr, o.wr].forEach((W, i) => {
      car.wheels[i].position.x = W.c[0]; car.wheels[i].position.y = W.c[1];
      car.wheels[i].rotation.z = -W.phi; // phi đo theo màn hình 2D (trục y hướng xuống)
    });
  }

  // =====================================================================
  // QUẢ BÓNG – 12 mảng đen ở đỉnh khối hai mươi mặt (như bóng đá)
  // =====================================================================
  function buildBall(scene) {
    const r = Sim.BALL.r;
    const g = new T.Group(); scene.add(g);
    const s = new T.Mesh(new T.SphereGeometry(r, 32, 20), mat('#f2f4f6', { roughness: 0.45 })); s.castShadow = true; g.add(s);
    const patch = new T.SphereGeometry(r * 1.004, 12, 3, 0, Math.PI * 2, 0, 0.36);
    const black = mat('#20252c', { roughness: 0.5 });
    const ph = (1 + Math.sqrt(5)) / 2;
    const vs = [[-1, ph, 0], [1, ph, 0], [-1, -ph, 0], [1, -ph, 0], [0, -1, ph], [0, 1, ph], [0, -1, -ph], [0, 1, -ph], [ph, 0, -1], [ph, 0, 1], [-ph, 0, -1], [-ph, 0, 1]];
    for (const v of vs) {
      const m = new T.Mesh(patch, black);
      m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(...v).normalize());
      g.add(m);
    }
    return { g };
  }

  // =====================================================================
  // HỘP (phòng thí nghiệm): sàn theo bề mặt, vách kính, thước đo, mũi tên g
  // =====================================================================
  function buildBox(scene, old) {
    if (old) { // hình học / vật liệu của hộp là riêng, giải phóng hết
      scene.remove(old.g);
      old.g.traverse((o) => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } });
    }
    const B = Sim.BOX, E = Sim.ENV, SF = Sim.SURF;
    const hw = B.halfW, ht = B.height, hd = hw > 5 ? 1.7 : 1.2;
    const g = new T.Group(); scene.add(g);
    // vách: sau, hai bên, trần (khí quyển: ánh xanh nhạt)
    const airA = Sim.RHO > 0 ? Math.min(1, 0.4 + Sim.RHO / 3) : 0;
    const wall = (w, h, pos, rotY, rotX, color, op) => {
      const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color, transparent: true, opacity: op, side: T.DoubleSide, depthWrite: false }));
      m.position.set(...pos); m.rotation.y = rotY; m.rotation.x = rotX; g.add(m);
    };
    wall(2 * hw, ht, [0, ht / 2, -hd], 0, 0, new T.Color((60 + 20 * airA) / 255, (80 + 40 * airA) / 255, (105 + 60 * airA) / 255), 0.35);
    wall(2 * hd, ht, [-hw, ht / 2, 0], Math.PI / 2, 0, '#46607d', 0.16);
    wall(2 * hd, ht, [hw, ht / 2, 0], Math.PI / 2, 0, '#46607d', 0.16);
    wall(2 * hw, 2 * hd, [0, ht, 0], 0, Math.PI / 2, '#3c5069', 0.1);
    wall(2 * hw, ht, [0, ht / 2, hd], 0, 0, '#78b4f0', 0.03);
    const edges = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(2 * hw, ht, 2 * hd)), new T.LineBasicMaterial({ color: '#8cc8ff', transparent: true, opacity: 0.45 }));
    edges.position.y = ht / 2; g.add(edges);
    // sàn
    if (E.ground) {
      const c0 = new T.Color(SF.color[0]), c1 = new T.Color(SF.color[1]);
      const floor = new T.Mesh(new T.PlaneGeometry(2 * hw, 2 * hd), mat(c0.lerp(c1, 0.6), { roughness: SF.mu < 0.2 ? 0.15 : 0.85, metalness: SF.mu < 0.2 ? 0.1 : 0 }));
      floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; g.add(floor);
      const ln = parseCol(SF.line), pts = [], gx = hw > 5 ? 1 : 0.5;
      for (let x = -Math.floor(hw / gx) * gx; x <= hw + 1e-6; x += gx) pts.push(x, 0.002, -hd, x, 0.002, hd);
      for (let z = -Math.floor(hd / 0.4) * 0.4; z <= hd + 1e-6; z += 0.4) pts.push(-hw, 0.002, z, hw, 0.002, z);
      const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
      g.add(new T.LineSegments(lg, new T.LineBasicMaterial({ color: ln.color, transparent: true, opacity: Math.min(1, ln.alpha * 2) })));
    } else { // không có mặt đất: chỉ còn viền nét đứt
      const lg = new T.BufferGeometry().setFromPoints([new T.Vector3(-hw, 0, -hd), new T.Vector3(hw, 0, -hd), new T.Vector3(hw, 0, hd), new T.Vector3(-hw, 0, hd), new T.Vector3(-hw, 0, -hd)]);
      const l = new T.Line(lg, new T.LineDashedMaterial({ color: '#8cc8ff', dashSize: 0.15, gapSize: 0.12, transparent: true, opacity: 0.6 }));
      l.computeLineDistances(); g.add(l);
    }
    // thước đo trên vách sau
    const tick = [];
    for (let y = 0.5; y <= ht - 0.3; y += 0.5) {
      tick.push(-hw, y, -hd + 0.01, -hw + 0.15 * (hw / 3.2), y, -hd + 0.01);
      const sp = label(y.toFixed(1) + ' m'); sp.position.set(-hw + 0.15 * (hw / 3.2) + 0.25, y, -hd + 0.02); g.add(sp);
    }
    const tg = new T.BufferGeometry(); tg.setAttribute('position', new T.Float32BufferAttribute(tick, 3));
    g.add(new T.LineSegments(tg, new T.LineBasicMaterial({ color: '#b4d2f0', transparent: true, opacity: 0.5 })));
    // mũi tên trọng lực (độ dài theo g)
    if (Sim.G > 0) {
      const L = Math.min(1.6, 0.2 + 0.08 * Sim.G);
      g.add(new T.ArrowHelper(new T.Vector3(0, -1, 0), new T.Vector3(hw - 0.35 * (hw / 3.2), ht - 0.15, -hd + 0.02), L, 0xff78dc, 0.12, 0.07));
    }
    return { g, hw, hd, ht };
  }

  // =====================================================================
  // Cảnh: Sim.createScene3D(canvas) -> { render(view), setOrbit(v) } hoặc null nếu không có WebGL
  // =====================================================================
  Sim.createScene3D = function (canvas) {
    let renderer;
    try { renderer = new T.WebGLRenderer({ canvas, antialias: true }); } catch (e) { return null; }
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    const scene = new T.Scene();
    scene.background = new T.Color('#070a12');
    const camera = new T.PerspectiveCamera(FOV, 1, 0.05, 400);
    // sao nền – hộp là phòng thí nghiệm lơ lửng ngoài không gian
    {
      const pts = [];
      for (let i = 0, seed = 7; i < 700; i++) {
        seed = (seed * 16807) % 2147483647; const u = seed / 2147483647;
        seed = (seed * 16807) % 2147483647; const v = seed / 2147483647;
        const th = 2 * Math.PI * u, ph = Math.acos(2 * v - 1);
        pts.push(120 * Math.sin(ph) * Math.cos(th), 120 * Math.cos(ph), 120 * Math.sin(ph) * Math.sin(th));
      }
      const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
      scene.add(new T.Points(sg, new T.PointsMaterial({ color: '#c8dcff', size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.7 })));
    }
    scene.add(new T.HemisphereLight('#c4d8ff', '#202630', 1.1));
    const sun = new T.DirectionalLight('#ffffff', 2.2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.bias = -0.0004;
    scene.add(sun, sun.target);

    const models = { human: buildHuman(scene), dog: buildDog(scene), car: buildCar(scene), ball: buildBall(scene) };
    let box = null, boxKey = '';
    const orbit = { yaw: 24, pitch: 14, zoom: 1 };
    const cam = { x: 0, y: 1, ext: 4.2, init: false };
    let last = performance.now(), W = 0, H = 0, dpr = 0;

    function render(st, cw, ch) {
      const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
      const r = Math.min(window.devicePixelRatio || 1, 2);
      if (cw !== W || ch !== H || r !== dpr) {
        W = cw; H = ch; dpr = r;
        renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
        camera.aspect = W / Math.max(1, H); camera.updateProjectionMatrix();
      }
      // hộp dựng lại khi đổi kích thước / môi trường
      const E = Sim.ENV, key = [Sim.BOX.halfW, Sim.BOX.height, E.ground, E.surface, Sim.RHO > 0, Sim.G.toFixed(2)].join('|');
      if (key !== boxKey) {
        boxKey = key; box = buildBox(scene, box);
        const sc = sun.shadow.camera, ex = box.hw + 0.5;
        sc.left = -ex; sc.right = ex; sc.top = ex; sc.bottom = -ex; sc.near = 0.5; sc.far = 40; sc.updateProjectionMatrix();
        sun.position.set(box.hw * 0.3, 12, 6); sun.target.position.set(0, 0, 0);
      }
      // model
      const human = st.model === 'human';
      for (const k in models) models[k].g.visible = false;
      let com;
      if (human) {
        const sink = E.ground && st.air.supported ? Sim.SURF.sink : 0; // lún trên cát / đệm
        updateHuman(models.human, st, sink);
        com = [st.px + st.s * st.D.com[0], st.D.com[1]];
      } else {
        const o = st.obj;
        if (st.model === 'ball') { const b = models.ball; b.g.visible = true; b.g.position.set(o.x, o.y, 0); b.g.rotation.z = o.ang; }
        else if (st.model === 'car') updateCar(models.car, o);
        else updateDog(models.dog, o);
        com = Sim.OBJ[st.model].com(o);
      }
      // camera: bám theo vật theo chiều ngang (và chiều đứng khi bay lên), phóng to khi người nằm
      const lieB = human ? st.lieBlend : 0;
      const zoomLie = 1 + (Math.min(5, 3.4 / Sim.H) - 1) * lieB;
      const ext = (human ? 4.2 : { ball: 4.2, dog: 3.0, car: 6.6 }[st.model]) / zoomLie;
      const pan = Math.max(0, box.hw - ext * 0.45);
      const tx = Math.max(-pan, Math.min(pan, com[0]));
      const ty = Math.max(ext * 0.31, Math.min(com[1], box.ht));
      const k = cam.init ? 1 - Math.exp(-dt * 5) : 1;
      cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k; cam.ext += (ext - cam.ext) * k; cam.init = true;
      let d = cam.ext / 2 / Math.tan((FOV * Math.PI) / 360);
      if (camera.aspect < 1) d /= camera.aspect;
      d /= orbit.zoom;
      const yaw = (orbit.yaw * Math.PI) / 180, pit = (orbit.pitch * Math.PI) / 180;
      camera.position.set(cam.x - d * Math.sin(yaw) * Math.cos(pit), cam.y + d * Math.sin(pit), d * Math.cos(yaw) * Math.cos(pit));
      camera.lookAt(cam.x, cam.y, 0);
      renderer.render(scene, camera);
    }
    // góc nhìn từ thao tác chuột (cube.js): v.x = góc ngẩng (âm = nhìn từ trên), v.y = góc quay ngang
    function setOrbit(v) {
      orbit.yaw = v.y; orbit.pitch = Math.max(-85, Math.min(85, -v.x)); orbit.zoom = v.zoom;
    }
    return { render, setOrbit };
  };
})();
