/* =====================================================================
 * model.js – Mô hình cơ thể: kích thước đoạn, chuyển động mẫu, động học thuận
 *
 * Hệ tọa độ "local": gốc tại tâm khớp háng, trục f = hướng mặt (phía trước),
 * trục u = hướng lên. Đơn vị: mét, góc tính bằng độ.
 * Quy ước góc khớp (dương):
 *   hip / shoulder: gập (đùi / cánh tay ra trước)
 *   knee: gập (cẳng chân ra sau)      elbow: gập (cẳng tay ra trước)
 *   ankle: gập mu (mũi chân lên)       trunk: nghiêng thân ra trước
 * ===================================================================== */
(function () {
  const Sim = (window.Sim = window.Sim || {});
  Sim.G = 9.81;
  Sim.RAD = Math.PI / 180;

  // ---- Hồ sơ cơ thể (model): trẻ em, người lớn, người già ----
  // prop: tỉ lệ đoạn theo chiều cao (Winter cho người lớn; trẻ em đầu to, chân ngắn hơn)
  // strength: hệ số mô-men cực đại so với người lớn; tempo: hệ số chu kỳ (lớn hơn = chậm hơn)
  // amp/offset: biên độ và độ lệch góc khớp so với dáng tham chiếu; trunkAdd: khom lưng thêm (độ)
  const PROP_ADULT = { thigh: 0.245, shank: 0.246, footL: 0.152, ankleH: 0.039, upper: 0.186, fore: 0.146, hand: 0.108, trunk: 0.288, neck: 0.05, head: 0.13 };
  Sim.PROFILES = {
    child: {
      name: 'Trẻ em', desc: 'trẻ 8 tuổi', H: 1.28, M: 26, strength: 0.3, tempo: 0.8, headScale: 1.18,
      prop: { ...PROP_ADULT, thigh: 0.232, shank: 0.236, trunk: 0.292, head: 0.155, footL: 0.15 },
      amp: { hip: 1, knee: 1.05, ankle: 1, shoulder: 1.15, elbow: 1, flight: 1.1 }, offset: {}, trunkAdd: -1,
    },
    adult: {
      name: 'Người lớn', desc: 'người lớn 30 tuổi', H: 1.75, M: 70, strength: 1, tempo: 1, headScale: 1,
      prop: PROP_ADULT, amp: {}, offset: {}, trunkAdd: 0,
    },
    elderly: {
      name: 'Người già', desc: 'người 75 tuổi', H: 1.66, M: 64, strength: 0.6, tempo: 1.3, headScale: 1,
      prop: { ...PROP_ADULT, trunk: 0.282 },
      // bước ngắn, gối hơi khuỵu, đánh tay ít, lưng khom
      amp: { hip: 0.72, knee: 0.78, ankle: 0.65, shoulder: 0.45, elbow: 0.8, flight: 0.4 },
      offset: { hip: 5, knee: 7, ankle: 2, elbow: 10 }, trunkAdd: 11,
    },
  };

  Sim.setProfile = function (id) {
    const pf = Sim.PROFILES[id] || Sim.PROFILES.adult;
    Sim.PROFILE = pf;
    Sim.profileId = id;
    const H = (Sim.H = pf.H);
    Sim.M = pf.M;
    Sim.S = H / 1.75; // hệ số kích thước so với người lớn chuẩn (dùng cho điểm bám cơ, độ dày khi vẽ)
    const p = pf.prop;
    Sim.L = {
      thigh: p.thigh * H, shank: p.shank * H, footL: p.footL * H, ankleH: p.ankleH * H, heelBack: 0.05 * Sim.S,
      upper: p.upper * H, fore: p.fore * H, hand: p.hand * H,
      trunk: p.trunk * H, // tâm khớp háng -> tâm khớp vai
      neck: p.neck * H, head: p.head * H,
    };
    for (const k in Sim.MOTIONS) delete Sim.MOTIONS[k]._ref;
  };

  Sim.SIDES = ['R', 'L'];
  Sim.JOINTS = ['hip', 'knee', 'ankle', 'shoulder', 'elbow'];
  Sim.JOINT_NAMES = { hip: 'Háng', knee: 'Gối', ankle: 'Cổ chân', shoulder: 'Vai', elbow: 'Khuỷu', lumbar: 'Thắt lưng' };

  // ---- Nội suy tuần hoàn Catmull-Rom cho bảng giá trị chia đều chu kỳ ----
  function periodic(vals, p) {
    const n = vals.length;
    const x = (((p % 1) + 1) % 1) * n;
    const i = Math.floor(x), t = x - i;
    const p0 = vals[(i - 1 + n) % n], p1 = vals[i % n], p2 = vals[(i + 1) % n], p3 = vals[(i + 2) % n];
    return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
  }
  Sim.periodic = periodic;

  // Đường cong dáng đi bình thường, mỗi 10% chu kỳ (0% = gót phải chạm đất)
  const WALK = {
    hip:   [30, 26, 19, 10, 2, -6, -8, 8, 24, 32],
    knee:  [4, 17, 15, 8, 5, 10, 38, 60, 42, 12],
    ankle: [0, -6, 4, 9, 11, 3, -16, -6, 2, 2],
  };
  // Chạy: 0–38% tiếp đất, sau đó pha bay
  const RUN = {
    hip:   [32, 24, 10, -4, -14, -6, 18, 40, 50, 42],
    knee:  [18, 38, 32, 22, 26, 68, 100, 108, 75, 32],
    ankle: [6, 16, 20, 6, -18, -16, -2, 6, 6, 2],
  };

  function legFrom(table, p) {
    return { hip: periodic(table.hip, p), knee: periodic(table.knee, p), ankle: periodic(table.ankle, p) };
  }

  Sim.MOTIONS = {
    walk: {
      name: 'Đi bộ', period: 1.1, locomotion: true,
      stance: { on: 0, full: 0.1, off: 0.5, end: 0.62 }, // pha chạm gót -> đỡ hoàn toàn -> bắt đầu nhả -> nhấc mũi
      angles(p) {
        const R = legFrom(WALK, p), L = legFrom(WALK, p + 0.5);
        // tay đánh ngược pha với chân cùng bên
        R.shoulder = -0.55 * (R.hip - 12); L.shoulder = -0.55 * (L.hip - 12);
        R.elbow = 16 + 0.7 * Math.max(0, R.shoulder); L.elbow = 16 + 0.7 * Math.max(0, L.shoulder);
        return { trunk: 4 + 1.2 * Math.sin(4 * Math.PI * p), R, L, flight: 0 };
      },
    },
    run: {
      name: 'Chạy', period: 0.72, locomotion: true,
      stance: { on: 0, full: 0.04, off: 0.3, end: 0.38 },
      // phản lực đứng dạng nửa sin (× trọng lượng): xung mỗi bước = trọng lượng × thời gian bước
      grfBW(q) {
        q = ((q % 1) + 1) % 1;
        const T = 0.38;
        return q < T ? (0.5 / T) * (Math.PI / 2) * Math.sin((Math.PI * q) / T) : 0;
      },
      angles(p) {
        const R = legFrom(RUN, p), L = legFrom(RUN, p + 0.5);
        R.shoulder = -0.9 * (R.hip - 16); L.shoulder = -0.9 * (L.hip - 16);
        R.elbow = 80 + 0.4 * R.shoulder; L.elbow = 80 + 0.4 * L.shoulder;
        // pha bay (cả hai chân rời đất) quanh 38–50% và 88–100%
        const q = ((p % 0.5) + 0.5) % 0.5;
        const flight = q > 0.38 ? 0.045 * Math.sin((Math.PI * (q - 0.38)) / 0.12) : 0;
        return { trunk: 11 + 2 * Math.sin(4 * Math.PI * p), R, L, flight };
      },
    },
    squat: {
      name: 'Squat', period: 3.2, locomotion: false,
      angles(p) {
        const s = (1 - Math.cos(2 * Math.PI * p)) / 2;
        const leg = () => ({ hip: 4 + 116 * s, knee: 4 + 118 * s, ankle: 2 + 33 * s, shoulder: 8 + 100 * s, elbow: 12 + 6 * s });
        return { trunk: 3 + 38 * s, R: leg(), L: leg(), flight: 0 };
      },
    },
    manual: {
      name: 'Điều khiển tay', period: 1, locomotion: false, manualInput: true,
      values: {
        trunk: 4,
        R: { hip: 0, knee: 0, ankle: 0, shoulder: 0, elbow: 15 },
        L: { hip: 0, knee: 0, ankle: 0, shoulder: 0, elbow: 15 },
      },
      angles() {
        const v = this.values;
        return { trunk: v.trunk, R: { ...v.R }, L: { ...v.L }, flight: 0 };
      },
    },
  };

  // Chuỗi Fourier của chiều cao chậu -> gia tốc đứng mượt (dùng cho tổng phản lực đất)
  Sim.prepareMotion = function (mo, N = 256, NH = 4) {
    const ys = [];
    for (let i = 0; i < N; i++) ys.push(Sim.evaluate(mo, i / N).py);
    const a = [], b = [];
    for (let n = 1; n <= NH; n++) {
      let sa = 0, sb = 0;
      for (let i = 0; i < N; i++) { const th = (2 * Math.PI * n * i) / N; sa += ys[i] * Math.cos(th); sb += ys[i] * Math.sin(th); }
      a.push((2 * sa) / N); b.push((2 * sb) / N);
    }
    mo.pyAcc = (p, rate) => {
      let acc = 0;
      for (let n = 1; n <= NH; n++) {
        const w = 2 * Math.PI * n, th = w * p;
        acc -= w * w * rate * rate * (a[n - 1] * Math.cos(th) + b[n - 1] * Math.sin(th));
      }
      return acc;
    };
  };

  // Tỉ lệ đỡ tải của một chân theo lịch tiếp đất (0..1)
  Sim.stanceWeight = function (st, p) {
    const q = ((p % 1) + 1) % 1;
    const sm = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
    if (q >= st.end) return 0;
    if (q < st.full) return sm((q - st.on) / (st.full - st.on));
    if (q < st.off) return 1;
    return 1 - sm((q - st.off) / (st.end - st.off));
  };

  Sim.LIMITS = {
    trunk: [-20, 80], hip: [-30, 125], knee: [0, 140], ankle: [-40, 30], shoulder: [-50, 170], elbow: [0, 145],
  };

  // ---- Động học thuận ----
  const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
  const mul = (a, k) => [a[0] * k, a[1] * k];
  const down = (a) => [Math.sin(a), -Math.cos(a)]; // góc tuyệt đối so với phương thẳng đứng hướng xuống
  Sim.v2 = { add, mul, sub: (a, b) => [a[0] - b[0], a[1] - b[1]], len: (a) => Math.hypot(a[0], a[1]) };

  Sim.forwardKinematics = function (A) {
    const L = Sim.L, r = Sim.RAD;
    const tr = A.trunk * r;
    const K = { hip: [0, 0] };
    K.shoulder = [Math.sin(tr) * L.trunk, Math.cos(tr) * L.trunk];
    K.neck = add(K.shoulder, [Math.sin(tr) * L.neck, Math.cos(tr) * L.neck]);
    K.headAngle = tr * 0.35; // đầu gần như giữ thẳng
    K.head = add(K.neck, [Math.sin(K.headAngle) * L.head * 0.55, Math.cos(K.headAngle) * L.head * 0.55]);
    K.abs = {};
    for (const s of Sim.SIDES) {
      const a = A[s], P = {};
      const thighA = (a.hip - A.trunk) * r;
      P.knee = add(K.hip, mul(down(thighA), L.thigh));
      const shankA = thighA - a.knee * r;
      P.ankle = add(P.knee, mul(down(shankA), L.shank));
      const pitch = a.ankle * r + shankA; // độ ngẩng bàn chân (mũi lên dương)
      const c = Math.cos(pitch), sn = Math.sin(pitch);
      const rot = (v) => [c * v[0] - sn * v[1], sn * v[0] + c * v[1]];
      P.heel = add(P.ankle, rot([-L.heelBack, -L.ankleH]));
      P.ball = add(P.ankle, rot([L.footL * 0.72 - L.heelBack, -L.ankleH]));
      P.toe = add(P.ankle, rot([L.footL - L.heelBack, -L.ankleH + 0.012]));
      const armA = (a.shoulder - A.trunk) * r;
      P.elbow = add(K.shoulder, mul(down(armA), L.upper));
      const foreA = armA + a.elbow * r;
      P.wrist = add(P.elbow, mul(down(foreA), L.fore));
      P.hand = add(P.wrist, mul(down(foreA + 8 * r), L.hand));
      K[s] = P;
      K.abs[s] = { thigh: thighA, shank: shankA, foot: pitch, upper: armA, fore: foreA };
    }
    return K;
  };

  // Điểm thấp nhất của bàn chân (local) -> chiều cao khung chậu để chân chạm sàn
  Sim.pelvisHeight = function (K, A) {
    let m = Infinity;
    for (const s of Sim.SIDES) m = Math.min(m, K[s].heel[1], K[s].ball[1]);
    return -m + (A.flight || 0);
  };

  // Góc khớp tham chiếu để co giãn biên độ: trung bình chu kỳ (di chuyển) hoặc tư thế đầu (squat)
  function motionRef(motion) {
    if (motion._ref) return motion._ref;
    const ref = { trunk: 0, R: {}, L: {}, flight: 0 };
    const N = motion.locomotion ? 40 : 1;
    for (const j of Sim.JOINTS) ref.R[j] = 0;
    for (let i = 0; i < N; i++) {
      const A = motion.angles(i / N);
      ref.trunk += A.trunk / N;
      for (const j of Sim.JOINTS) ref.R[j] += (A.R[j] + A.L[j]) / (2 * N);
    }
    ref.L = ref.R;
    return (motion._ref = ref);
  }
  Sim.motionAngles = function (motion, phase) {
    const A = motion.angles(phase);
    const pf = Sim.PROFILE;
    if (!pf || motion.manualInput) return A;
    const ref = motionRef(motion);
    for (const s of Sim.SIDES) for (const j of Sim.JOINTS) {
      const a = pf.amp[j] ?? 1, o = pf.offset[j] ?? 0;
      const v = ref[s][j] + (A[s][j] - ref[s][j]) * a + o;
      const [lo, hi] = Sim.LIMITS[j];
      A[s][j] = Math.max(lo, Math.min(hi, v));
    }
    A.trunk += pf.trunkAdd;
    A.flight = (A.flight || 0) * (pf.amp.flight ?? 1) * Sim.S;
    return A;
  };
  Sim.period = (motion) => motion.period * (motion.manualInput ? 1 : Sim.PROFILE.tempo);

  Sim.evaluate = function (motion, phase) {
    const A = Sim.motionAngles(motion, phase);
    const K = Sim.forwardKinematics(A);
    return { A, K, py: Sim.pelvisHeight(K, A) };
  };

  // ---- Đoạn thân & điểm bám cơ ----
  // Mỗi đoạn có điểm đầu A, điểm cuối B. Điểm trên đoạn = A + t(B-A) + off·n,
  // n là pháp tuyến hướng ra trước (với bàn chân: hướng lên mu bàn chân).
  Sim.segEnds = function (K, seg, side) {
    const P = K[side];
    switch (seg) {
      case 'trunk': return [K.shoulder, K.hip];
      case 'thigh': return [K.hip, P.knee];
      case 'shank': return [P.knee, P.ankle];
      case 'foot': return [P.heel, P.toe];
      case 'upper': return [K.shoulder, P.elbow];
      case 'fore': return [P.elbow, P.wrist];
      case 'hand': return [P.wrist, P.hand];
    }
  };
  Sim.segPoint = function (K, seg, side, t, off) {
    const [a, b] = Sim.segEnds(K, seg, side);
    const d = [b[0] - a[0], b[1] - a[1]];
    const l = Math.hypot(d[0], d[1]) || 1;
    const n = [-d[1] / l, d[0] / l];
    off *= Sim.S; // điểm bám định nghĩa cho người lớn 1,75 m
    return [a[0] + d[0] * t + n[0] * off, a[1] + d[1] * t + n[1] * off];
  };

  // roles: đóng góp mô-men (+ gập, − duỗi) cho từng khớp
  Sim.MUSCLES = [
    { id: 'iliopsoas', name: 'Thắt lưng chậu', a: ['trunk', 0.8, 0.035], b: ['thigh', 0.14, 0.02], roles: { hip: 1 }, w: 0.035 },
    { id: 'glute', name: 'Mông lớn', a: ['trunk', 0.9, -0.085], b: ['thigh', 0.24, -0.04], roles: { hip: -1 }, w: 0.06 },
    { id: 'rectfem', name: 'Thẳng đùi', a: ['trunk', 0.96, 0.06], b: ['shank', 0.06, 0.05], roles: { hip: 0.6, knee: -1 }, w: 0.035 },
    { id: 'vastus', name: 'Cơ rộng (tứ đầu)', a: ['thigh', 0.28, 0.045], b: ['shank', 0.06, 0.05], roles: { knee: -1 }, w: 0.055 },
    { id: 'hamstr', name: 'Đùi sau', a: ['trunk', 1.07, -0.055], b: ['shank', 0.1, -0.035], roles: { hip: -0.8, knee: 1 }, w: 0.045 },
    { id: 'gastroc', name: 'Bụng chân', a: ['thigh', 0.9, -0.035], b: ['foot', 0.0, 0.03], roles: { knee: 0.4, ankle: -1 }, w: 0.04 },
    { id: 'soleus', name: 'Cơ dép', a: ['shank', 0.3, -0.03], b: ['foot', 0.0, 0.03], roles: { ankle: -1 }, w: 0.035 },
    { id: 'tibant', name: 'Chày trước', a: ['shank', 0.18, 0.032], b: ['foot', 0.45, 0.04], roles: { ankle: 1 }, w: 0.022 },
    { id: 'deltA', name: 'Delta trước', a: ['trunk', -0.02, 0.045], b: ['upper', 0.4, 0.022], roles: { shoulder: 1 }, w: 0.03 },
    { id: 'deltP', name: 'Delta sau', a: ['trunk', 0.0, -0.05], b: ['upper', 0.4, -0.022], roles: { shoulder: -1 }, w: 0.03 },
    { id: 'biceps', name: 'Nhị đầu', a: ['trunk', 0.04, 0.03], b: ['fore', 0.13, 0.02], roles: { shoulder: 0.3, elbow: 1 }, w: 0.03 },
    { id: 'triceps', name: 'Tam đầu', a: ['trunk', 0.07, -0.04], b: ['fore', -0.04, -0.018], roles: { shoulder: -0.2, elbow: -1 }, w: 0.032 },
    { id: 'erector', name: 'Dựng sống', central: true, a: ['trunk', 0.95, -0.075], b: ['trunk', 0.12, -0.07], roles: { lumbar: -1 }, w: 0.04 },
    { id: 'abdom', name: 'Thẳng bụng', central: true, a: ['trunk', 0.97, 0.085], b: ['trunk', 0.35, 0.11], roles: { lumbar: 1 }, w: 0.03 },
  ];

  Sim.muscleEnds = function (K, m, side) {
    return [Sim.segPoint(K, m.a[0], side, m.a[1], m.a[2]), Sim.segPoint(K, m.b[0], side, m.b[1], m.b[2])];
  };

  Sim.setProfile('adult');
})();
