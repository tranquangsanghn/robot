/* =====================================================================
 * dynamics.js – Động lực học ngược gần đúng
 *  - khối tâm (COM) từng đoạn
 *  - phản lực đất (GRF): chia theo tiếp xúc, hướng từ tâm áp lực về COM
 *  - mô-men khớp cần thiết = −(mô-men ngoại lực) + I·α
 *  - kích hoạt cơ từ mô-men khớp theo vai trò gập/duỗi của từng cơ
 * ===================================================================== */
(function () {
  const Sim = window.Sim;
  const { add, mul } = Sim.v2;

  // Tỉ lệ khối lượng đoạn và vị trí khối tâm (từ đầu gần)
  const MASS = { hand: 0.006, fore: 0.016, upper: 0.028, foot: 0.0145, shank: 0.0465, thigh: 0.1, head: 0.081, trunk: 0.497 };
  Sim.SEG_MASS = MASS; // tỉ lệ khối lượng đoạn (Winter), dùng cho thẻ bộ phận
  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

  // dấu chuyển từ mô-men trục z (ngược chiều kim đồng hồ, khung local) sang chiều "gập"
  const FLEX_SIGN = { hip: 1, knee: -1, ankle: 1, shoulder: 1, elbow: 1, lumbar: -1, neck: -1 };
  // quán tính hiệu dụng (kg·m²) cho phần xa khớp
  const INERTIA = { hip: 1.1, knee: 0.25, ankle: 0.03, shoulder: 0.2, elbow: 0.06, lumbar: 4, neck: 0.03 };
  // mô-men cực đại dùng để chuẩn hóa kích hoạt (N·m)
  const MMAX0 = { hip: 130, knee: 130, ankle: 120, shoulder: 45, elbow: 35, lumbar: 140, neck: 30 };
  Sim.MMAX = { ...MMAX0 };
  // co giãn theo hồ sơ: sức cơ theo strength, quán tính ~ M·H²
  let inertiaScale = 1;
  Sim.applyProfileDynamics = function () {
    const pf = Sim.PROFILE;
    for (const j in MMAX0) Sim.MMAX[j] = MMAX0[j] * pf.strength;
    inertiaScale = (pf.M / 70) * Sim.S * Sim.S;
  };

  function segmentCOMs(K) {
    const M = Sim.M, parts = {};
    parts.trunk = { m: MASS.trunk * M, p: lerp(K.hip, K.shoulder, 0.5) };
    parts.head = { m: MASS.head * M, p: K.head };
    for (const s of Sim.SIDES) {
      const P = K[s];
      parts[s] = {
        thigh: { m: MASS.thigh * M, p: lerp(K.hip, P.knee, 0.433) },
        shank: { m: MASS.shank * M, p: lerp(P.knee, P.ankle, 0.433) },
        foot: { m: MASS.foot * M, p: [(P.heel[0] + P.toe[0] + P.ankle[0]) / 3, (P.heel[1] + P.toe[1] + P.ankle[1]) / 3] },
        upper: { m: MASS.upper * M, p: lerp(K.shoulder, P.elbow, 0.436) },
        fore: { m: MASS.fore * M, p: lerp(P.elbow, P.wrist, 0.43) },
        hand: { m: MASS.hand * M, p: lerp(P.wrist, P.hand, 0.5) },
      };
    }
    return parts;
  }

  // Mô-men ngoại lực (trục z) quanh khớp J từ trọng lực các đoạn xa + GRF
  // gNow: trọng trường hiệu dụng (0 khi lơ lửng / rơi tự do: mọi phần cơ thể cùng rơi nên không có tải trọng lực)
  let gNow = Sim.G;
  function extTorque(J, list, grf) {
    const g = gNow;
    let t = 0;
    for (const q of list) t += (q.p[0] - J[0]) * (-q.m * g);
    if (grf) t += (grf.cop[0] - J[0]) * grf.F[1] - (grf.cop[1] - J[1]) * grf.F[0];
    return t;
  }

  /**
   * E0, Em, Ep: trạng thái tại pha hiện tại, trước, sau (cách nhau dt giây)
   * Trả về mô-men khớp (chiều gập dương), GRF, COM, chiều cao chân.
   */
  Sim.dynamics = function (E0, Em, Ep, dt, yddIn, shareIn, FtotIn, free) {
    gNow = free ? 0 : Sim.G;
    const M = Sim.M, g = gNow, r = Sim.RAD;
    const py = E0.py;
    const K = E0.K;
    // tất cả tính trong khung có gốc tại sàn (y = 0): dịch theo py
    const Kw = shiftPose(K, py);
    const parts = segmentCOMs(Kw);

    // COM toàn thân
    let mt = 0, cx = 0, cy = 0;
    const acc = (q) => { mt += q.m; cx += q.m * q.p[0]; cy += q.m * q.p[1]; };
    acc(parts.trunk); acc(parts.head);
    for (const s of Sim.SIDES) for (const k in parts[s]) acc(parts[s][k]);
    const com = [cx / mt, cy / mt];

    const lying = (E0.A.lie || 0) >= 45;
    // gia tốc góc khớp (rad/s²) để thêm thành phần quán tính
    const alpha = (get) => (dt > 0 ? ((get(Ep.A) - 2 * get(E0.A) + get(Em.A)) * r) / (dt * dt) : 0);
    const vel = (get) => (dt > 0 ? ((get(Ep.A) - get(Em.A)) * r) / (2 * dt) : 0);
    if (free) return freeDynamics(E0, Kw, parts, com, alpha, vel);
    if (lying) return lyingDynamics(E0, Kw, parts, com, alpha, vel);

    // gia tốc đứng của khung chậu -> tổng lực đứng
    let ydd = yddIn != null ? yddIn : dt > 0 ? (Ep.py - 2 * E0.py + Em.py) / (dt * dt) : 0;
    ydd = Math.max(-g, Math.min(3 * g, ydd));

    // tiếp xúc từng chân
    const contact = {}; let wsum = 0;
    for (const s of Sim.SIDES) {
      const P = Kw[s];
      const h = Math.max(0, Math.min(P.heel[1], P.ball[1]));
      const w = shareIn ? shareIn[s] : Math.exp(-Math.pow(h / 0.012, 2));
      // tâm áp lực: chuyển dần từ gót sang mũi theo độ chênh cao
      const k = 1 / (1 + Math.exp((P.ball[1] - P.heel[1]) / 0.006));
      const cop = [P.heel[0] + (P.ball[0] - P.heel[0]) * k, 0];
      contact[s] = { h, w, cop };
      wsum += w;
    }
    const Ftot = FtotIn != null ? FtotIn : M * (g + ydd) * Math.min(1, wsum);
    const grf = {};
    for (const s of Sim.SIDES) {
      const c = contact[s];
      const Fy = wsum > 1e-4 ? (Ftot * c.w) / wsum : 0;
      const dx = com[0] - c.cop[0], dy = Math.max(0.2, com[1] - c.cop[1]);
      grf[s] = { cop: c.cop, F: [(Fy * dx) / dy, Fy], h: c.h, load: Fy / (M * Sim.G0) };
    }
    grf.back = { cop: [com[0], 0], F: [0, 0], h: 0, load: 0 }; // đứng: lưng không chạm sàn

    const Mflex = { lumbar: 0 }, omega = {};
    for (const s of Sim.SIDES) {
      const P = Kw[s], q = parts[s], G = grf[s].F[1] > 0.5 ? grf[s] : null;
      const tau = {
        hip: extTorque(Kw.hip, [q.thigh, q.shank, q.foot], G),
        knee: extTorque(P.knee, [q.shank, q.foot], G),
        ankle: extTorque(P.ankle, [q.foot], G),
        shoulder: extTorque(Kw.shoulder, [q.upper, q.fore, q.hand], null),
        elbow: extTorque(P.elbow, [q.fore, q.hand], null),
      };
      Mflex[s] = {}; omega[s] = {};
      for (const j of Sim.JOINTS) {
        const al = alpha((A) => A[s][j]);
        Mflex[s][j] = FLEX_SIGN[j] * -tau[j] + INERTIA[j] * inertiaScale * al;
        omega[s][j] = vel((A) => A[s][j]);
      }
    }
    // thắt lưng: phần thân trên (thân, đầu, hai tay) quanh tâm háng
    const upperList = [parts.trunk, parts.head];
    for (const s of Sim.SIDES) upperList.push(parts[s].upper, parts[s].fore, parts[s].hand);
    Mflex.lumbar = FLEX_SIGN.lumbar * -extTorque(Kw.hip, upperList, null) + INERTIA.lumbar * inertiaScale * alpha((A) => A.trunk);
    Mflex.neck = FLEX_SIGN.neck * -extTorque(Kw.neck, [parts.head], null) + INERTIA.neck * inertiaScale * alpha((A) => A.neck || 0);

    return { M: Mflex, omega, grf, com, Kw, drive: E0.A.drive };
  };

  // Nằm (gần đúng): sàn đỡ lưng + đầu; chân / tay chạm sàn thì sàn đỡ đúng phần mô-men trọng lực của chi đó
  // (chi nằm yên trên sàn không cần cơ giữ). Thân được sàn đỡ nên mô-men thắt lưng chỉ còn phần quán tính.
  function lyingDynamics(E0, Kw, parts, com, alpha, vel) {
    const M = Sim.M, g = Sim.G;
    const lowest = (pts) => pts.reduce((a, b) => (b[1] < a[1] ? b : a));
    // phản lực sàn lên một chi (điểm thấp nhất) để mô-men quanh khớp gốc J của chi ≈ 0
    const support = (J, list, pts) => {
      const low = lowest(pts);
      const h = Math.max(0, low[1]);
      const w = Math.exp(-Math.pow(h / 0.012, 2));
      const lever = low[0] - J[0];
      let wt = 0;
      for (const q of list) wt += q.m * g;
      const tg = extTorque(J, list, null);
      const Fy = Math.abs(lever) > 0.01 ? w * Math.max(0, Math.min(1.5 * wt, -tg / lever)) : 0;
      return { cop: [low[0], 0], F: [0, Fy], h, load: Fy / (M * Sim.G0) };
    };
    const grf = {}, hand = {};
    let Fsum = 0;
    for (const s of Sim.SIDES) {
      const P = Kw[s], q = parts[s];
      grf[s] = support(Kw.hip, [q.thigh, q.shank, q.foot], [P.heel, P.ball, P.toe]);
      hand[s] = support(Kw.shoulder, [q.upper, q.fore, q.hand], [P.elbow, P.wrist, P.hand]);
      Fsum += grf[s].F[1] + hand[s].F[1];
    }
    const Fb = Math.max(0, M * g - Fsum);
    grf.back = { cop: [com[0], 0], F: [0, Fb], h: 0, load: Fb / (M * Sim.G0) };

    const Mflex = {}, omega = {};
    for (const s of Sim.SIDES) {
      const P = Kw[s], q = parts[s];
      const G = grf[s].F[1] > 1e-3 ? grf[s] : null, Hd = hand[s].F[1] > 1e-3 ? hand[s] : null;
      const tau = {
        hip: extTorque(Kw.hip, [q.thigh, q.shank, q.foot], G),
        knee: extTorque(P.knee, [q.shank, q.foot], G),
        ankle: extTorque(P.ankle, [q.foot], G),
        shoulder: extTorque(Kw.shoulder, [q.upper, q.fore, q.hand], Hd),
        elbow: extTorque(P.elbow, [q.fore, q.hand], Hd),
      };
      Mflex[s] = {}; omega[s] = {};
      for (const j of Sim.JOINTS) {
        Mflex[s][j] = FLEX_SIGN[j] * -tau[j] + INERTIA[j] * inertiaScale * alpha((A) => A[s][j]);
        omega[s][j] = vel((A) => A[s][j]);
      }
    }
    Mflex.lumbar = INERTIA.lumbar * inertiaScale * alpha((A) => A.trunk);
    Mflex.neck = INERTIA.neck * inertiaScale * alpha((A) => A.neck || 0); // đầu tựa sàn
    return { M: Mflex, omega, grf, com, Kw, drive: E0.A.drive };
  }

  // Lơ lửng (không trọng lực) hoặc rơi tự do: không phản lực, không tải trọng lực, chỉ còn mô-men quán tính
  function freeDynamics(E0, Kw, parts, com, alpha, vel) {
    const zero = (x) => ({ cop: [x, 0], F: [0, 0], h: 1, load: 0 });
    const grf = { R: zero(com[0]), L: zero(com[0]), back: zero(com[0]) };
    const Mflex = {}, omega = {};
    for (const s of Sim.SIDES) {
      Mflex[s] = {}; omega[s] = {};
      for (const j of Sim.JOINTS) {
        Mflex[s][j] = INERTIA[j] * inertiaScale * alpha((A) => A[s][j]);
        omega[s][j] = vel((A) => A[s][j]);
      }
    }
    Mflex.lumbar = INERTIA.lumbar * inertiaScale * alpha((A) => A.trunk);
    Mflex.neck = INERTIA.neck * inertiaScale * alpha((A) => A.neck || 0);
    return { M: Mflex, omega, grf, com, Kw, drive: E0.A.drive, free: true };
  }

  function shiftPose(K, py) {
    const sh = (p) => [p[0], p[1] + py];
    const out = { hip: sh(K.hip), shoulder: sh(K.shoulder), neck: sh(K.neck), head: sh(K.head), headAngle: K.headAngle, lie: K.lie };
    if (K.toy) out.toy = sh(K.toy);
    for (const s of Sim.SIDES) {
      out[s] = {};
      for (const k in K[s]) out[s][k] = sh(K[s][k]);
    }
    return out;
  }
  Sim.shiftPose = shiftPose;

  // Xoay tư thế quanh điểm c một góc rot (rad, ngược chiều kim đồng hồ) rồi nâng thêm dy (khi lơ lửng)
  Sim.transformPose = function (K, c, rot, dy) {
    const cs = Math.cos(rot), sn = Math.sin(rot);
    const tf = (p) => { const x = p[0] - c[0], y = p[1] - c[1]; return [c[0] + cs * x - sn * y, c[1] + sn * x + cs * y + dy]; };
    const out = { hip: tf(K.hip), shoulder: tf(K.shoulder), neck: tf(K.neck), head: tf(K.head), headAngle: K.headAngle - rot, lie: K.lie };
    if (K.toy) out.toy = K.toy;
    for (const s of Sim.SIDES) {
      out[s] = {};
      for (const k in K[s]) out[s][k] = tf(K[s][k]);
    }
    return out;
  };
  // Khung bao đứng của tư thế (toạ độ thế giới)
  Sim.poseBoundsY = function (K) {
    let lo = Math.min(K.head[1], K.hip[1]), hi = Math.max(K.head[1], K.hip[1]);
    for (const s of Sim.SIDES) for (const k in K[s]) { const y = K[s][k][1]; if (y < lo) lo = y; if (y > hi) hi = y; }
    const r = 0.11 * Sim.S * (Sim.PROFILE.headScale || 1); // bán kính đầu
    return [Math.min(lo, K.head[1] - r), Math.max(hi, K.head[1] + r)];
  };

  // Kích hoạt mục tiêu (0..1) của một cơ ở một bên
  // drive: kích hoạt chủ động không sinh mô-men khớp (vd. cơ bụng khi rặn / khóc)
  Sim.muscleTarget = function (m, D, side) {
    let a = (D.drive && D.drive[m.id]) || 0;
    for (const j in m.roles) {
      const role = m.roles[j];
      const Mj = j === 'lumbar' ? D.M.lumbar : D.M[side][j];
      a += Math.abs(role) * Math.max(0, Math.sign(role) * Mj) / Sim.MMAX[j];
    }
    return Math.min(1, 0.04 + a);
  };
})();
