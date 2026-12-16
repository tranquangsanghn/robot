/* =====================================================================
 * objects.js – Các model khác trong hộp: Quả bóng, Con chó, Xe ô tô
 *
 * Mỗi model: name, box (nửa bề rộng hộp, m), actions, parts (bộ phận quan sát),
 * create(), reset(o, action), step(o, dt, action), focus(o, part) -> [x, y] thế giới,
 * com(o) -> [x, y], rows(o, part) -> dòng số liệu cho thẻ bộ phận, csvHead(), csvRow(o).
 * Toạ độ thế giới: x ngang (giữa hộp = 0), y lên (mặt sàn = 0). Đơn vị SI, góc lưu bằng độ khi xuất.
 * Chỉ tính toán, không đụng canvas / DOM. Đây là mô hình gần đúng cho mục đích minh hoạ.
 * ===================================================================== */
(function () {
  const Sim = window.Sim;
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const lerp = (a, b, t) => a + (b - a) * t;
  const f1 = (x) => x.toFixed(1), f2 = (x) => x.toFixed(2), f0 = (x) => x.toFixed(0);
  const TAU = 2 * Math.PI;
  Sim.OBJ = {};

  // ===================================================================
  // QUẢ BÓNG – bóng đá cỡ 5 (FIFA: 0,41–0,45 kg, chu vi 68–70 cm)
  // ===================================================================
  const BALL = { m: 0.43, r: 0.11, e: 0.88, Cd: 0.25 }; // e: hệ số phục hồi của bóng (bơm chuẩn), Cd: hệ số cản (gần đúng)
  BALL.I = (2 / 3) * BALL.m * BALL.r * BALL.r; // vỏ cầu mỏng
  BALL.A = Math.PI * BALL.r * BALL.r;

  Sim.OBJ.ball = {
    name: 'Quả bóng', box: 3.2,
    actions: { drop: { name: 'Thả rơi' }, kick: { name: 'Đá lăn' }, throw: { name: 'Ném xiên' } },
    parts: {
      whole: { name: 'Toàn bộ' },
      motion: { name: 'Chuyển động & năng lượng', zoom: 1.6 },
      contact: { name: 'Điểm tiếp xúc (va chạm, ma sát)', zoom: 4 },
    },
    create() { return { x: 0, y: 1, vx: 0, vy: 0, w: 0, ang: 0, t: 0, rest: 0, bounces: 0, peak: 0, lastPeak: 0, trail: [], F: { N: 0, fr: 0, drag: [0, 0], slip: 0 }, contact: false }; },
    reset(o, action) {
      const B = Sim.BOX;
      Object.assign(o, { t: 0, rest: 0, bounces: 0, ang: 0, contact: false, trail: [] });
      if (action === 'drop') Object.assign(o, { x: 0, y: 2.0, vx: 0, vy: 0, w: 0 });
      else if (action === 'kick') Object.assign(o, { x: -B.halfW + 0.5, y: BALL.r, vx: 7, vy: 1.2, w: -20 });
      else Object.assign(o, { x: -B.halfW + 0.6, y: 1.6, vx: 4.6, vy: 4.6, w: 0 });
      o.peak = o.lastPeak = o.y - BALL.r;
    },
    step(o, dt, action) {
      const B = Sim.BOX, g = Sim.G, S = Sim.SURF, r = BALL.r, m = BALL.m;
      const n = Math.max(1, Math.ceil(dt / 0.002)), h = dt / n;
      let Jn = 0, Jt = 0;
      o.contact = false;
      for (let i = 0; i < n; i++) {
        const v = Math.sqrt(o.vx * o.vx + o.vy * o.vy);
        const kd = (0.5 * Sim.RHO * BALL.Cd * BALL.A * v) / m; // cản không khí ~ v²
        o.F.drag[0] = -kd * o.vx * m; o.F.drag[1] = -kd * o.vy * m;
        o.vx -= kd * o.vx * h;
        o.vy -= (g + kd * o.vy) * h;
        o.w *= 1 - 0.02 * h * (Sim.RHO > 0 ? 1 : 0); // ma sát không khí làm chậm quay
        o.x += o.vx * h; o.y += o.vy * h;
        // sàn
        if (Sim.ENV.ground && o.y < r) {
          o.y = r;
          o.contact = true;
          if (o.vy < -0.25) { // va chạm: nảy lên
            const e = BALL.e * S.e;
            const jn = -(1 + e) * o.vy * m;
            o.vy = -e * o.vy;
            Jn += jn;
            o.bounces++; o.lastPeak = o.peak; o.peak = 0;
            // xung ma sát làm bóng lăn (giới hạn bởi μ·xung pháp tuyến)
            const vt = o.vx + o.w * r;
            let jt = -vt / (1 / m + (r * r) / BALL.I);
            jt = clamp(jt, -S.mu * jn, S.mu * jn);
            o.vx += jt / m; o.w += (r * jt) / BALL.I; Jt += jt;
          } else { // tiếp xúc liên tục: lăn / trượt
            o.vy = Math.max(0, o.vy);
            const N = m * g;
            Jn += N * h;
            const vt = o.vx + o.w * r;
            let jt = -vt / (1 / m + (r * r) / BALL.I);
            jt = clamp(jt, -S.mu * N * h, S.mu * N * h);
            o.vx += jt / m; o.w += (r * jt) / BALL.I; Jt += jt;
            // cản lăn (biến dạng bóng + mặt)
            const dv = S.crr * g * h * 2.5;
            if (Math.abs(o.vx) <= dv) { o.vx = 0; o.w = 0; } else { o.vx -= Math.sign(o.vx) * dv; o.w = -o.vx / r; }
          }
        }
        // tường, trần (hộp kín)
        if (o.x > B.halfW - r && o.vx > 0) { o.x = B.halfW - r; o.vx *= -0.8; }
        if (o.x < -B.halfW + r && o.vx < 0) { o.x = -B.halfW + r; o.vx *= -0.8; }
        if (o.y > B.height - r && o.vy > 0) { o.y = B.height - r; o.vy *= -0.8; }
        o.ang += o.w * h;
        o.peak = Math.max(o.peak, o.y - r);
      }
      o.F.N = Jn / dt; o.F.fr = Jt / dt;
      o.F.slip = o.contact ? o.vx + o.w * r : 0;
      o.t += dt;
      const v = Math.sqrt(o.vx * o.vx + o.vy * o.vy);
      o.rest = v < 0.03 && (o.contact || g === 0) ? o.rest + dt : 0;
      o.trail.push(o.x, o.y);
      if (o.trail.length > 240) o.trail.splice(0, 2);
      // làm lại thí nghiệm: bóng nằm yên, rơi khỏi hộp (không có sàn) hoặc quá lâu
      if (o.rest > 1.5 || o.y < -1 || o.t > 14) this.reset(o, action);
    },
    com: (o) => [o.x, o.y],
    focus(o, part) { return [o.x, part === 'contact' ? Math.max(0, o.y - BALL.r * 0.6) : o.y]; },
    energy(o) {
      const v2 = o.vx * o.vx + o.vy * o.vy;
      const KE = 0.5 * BALL.m * v2 + 0.5 * BALL.I * o.w * o.w, PE = BALL.m * Sim.G * Math.max(0, o.y - BALL.r);
      return { KE, PE, E: KE + PE };
    },
    rows(o, part) {
      const v = Math.sqrt(o.vx * o.vx + o.vy * o.vy), E = this.energy(o), S = Sim.SURF;
      if (part === 'contact') return [
        ['Đang chạm sàn', o.contact ? 'có' : 'không'],
        ['Phản lực sàn N (N)', f1(o.F.N)],
        ['Lực ma sát (N)', f2(o.F.fr)],
        ['Trượt tại điểm chạm (m/s)', f2(o.F.slip)],
        ['μ mặt ' + S.name.toLowerCase(), f2(S.mu)],
        ['Hệ số nảy e (bóng × mặt)', f2(BALL.e * S.e)],
        ['Hệ số cản lăn', f2(S.crr)],
        ['Số lần nảy', o.bounces],
      ];
      const rows = [
        ['Khối lượng · bán kính', `${BALL.m} kg · ${BALL.r * 100} cm`],
        ['Độ cao (m)', f2(o.y - BALL.r)],
        ['Vận tốc (m/s)', f2(v)],
        ['vx · vy (m/s)', `${f2(o.vx)} · ${f2(o.vy)}`],
        ['Quay (vòng/s)', f1(-o.w / TAU)],
        ['Trọng lượng (N)', f2(BALL.m * Sim.G)],
        ['Lực cản không khí (N)', f2(Math.sqrt(o.F.drag[0] ** 2 + o.F.drag[1] ** 2))],
      ];
      if (part === 'motion') rows.push(['Động năng (J)', f2(E.KE)], ['Thế năng (J)', f2(E.PE)], ['Cơ năng (J)', f2(E.E)],
        ['Độ cao nảy gần nhất (m)', f2(o.lastPeak)], ['Số lần nảy', o.bounces]);
      return rows;
    },
    csvHead: () => ['t', 'action', 'x_m', 'y_m', 'vx_mps', 'vy_mps', 'spin_radps', 'N_N', 'friction_N', 'KE_J', 'PE_J', 'gravity_mps2', 'surface'],
    csvRow(o, t, action) {
      const E = this.energy(o);
      return [t.toFixed(4), action, o.x.toFixed(4), o.y.toFixed(4), o.vx.toFixed(3), o.vy.toFixed(3), o.w.toFixed(2), o.F.N.toFixed(2), o.F.fr.toFixed(2), E.KE.toFixed(3), E.PE.toFixed(3), Sim.G.toFixed(2), Sim.ENV.ground ? Sim.ENV.surface : 'none'];
    },
    chart: [
      { name: 'Độ cao (m)', color: '#4fc3f7', get: (o) => o.y - BALL.r },
      { name: 'Vận tốc (m/s)', color: '#ffd54f', get: (o) => Math.sqrt(o.vx * o.vx + o.vy * o.vy) / 4 },
    ],
    chartRange: [0, 2.5], chartNote: 'vận tốc vẽ ÷ 4',
  };
  Sim.BALL = BALL;

  // ===================================================================
  // XE Ô TÔ – xe con hạng nhỏ dẫn động cầu trước, mô hình nửa xe (lên xuống + chúi)
  // ===================================================================
  const CAR = {
    m: 1150, I: 1650, // khối lượng (kg), mô-men quán tính quanh trục ngang (kg·m²)
    a: 1.0, b: 1.45, // trọng tâm -> cầu trước / cầu sau (m)
    front: 1.75, rear: 2.05, // trọng tâm -> mũi / đuôi xe (m)
    dz: 0.07, // điểm gắn hệ treo thấp hơn trọng tâm (m)
    r: 0.3, // bán kính bánh (m)
    k: 55000, c: 4200, // độ cứng / giảm chấn mỗi cầu (2 bánh) (N/m, N·s/m)
    sRest: 0.28, sMin: 0.07, // chiều dài tự do / tối thiểu của hệ treo (m)
    CdA: 0.66, // hệ số cản × diện tích chính diện (m²)
    Fdrive: 4800, Fbrake: 11000, // lực kéo tối đa (N), lực phanh tối đa (N)
  };
  const carAttach = (o, front) => {
    const lx = front ? CAR.a : -CAR.b, ly = -CAR.dz, c = Math.cos(o.th), s = Math.sin(o.th);
    return [o.x + c * lx - s * ly, o.y + s * lx + c * ly];
  };
  Sim.carPoint = (o, lx, ly) => { const c = Math.cos(o.th), s = Math.sin(o.th); return [o.x + c * lx - s * ly, o.y + s * lx + c * ly]; };

  Sim.OBJ.car = {
    name: 'Xe ô tô', box: 8,
    actions: { drive: { name: 'Chạy – phanh – lùi' }, park: { name: 'Đỗ (phanh tay)' }, drop: { name: 'Thả rơi' } },
    parts: {
      whole: { name: 'Toàn bộ' },
      body: { name: 'Thân xe (khối treo)', zoom: 1.3 },
      engine: { name: 'Động cơ – truyền lực', zoom: 2.4 },
      suspF: { name: 'Hệ treo trước', zoom: 2.6 },
      suspR: { name: 'Hệ treo sau', zoom: 2.6 },
      wheelF: { name: 'Bánh trước (chủ động)', zoom: 3 },
      wheelR: { name: 'Bánh sau', zoom: 3 },
    },
    create() {
      const wheel = () => ({ c: [0, CAR.r], N: 0, Fx: 0, s: CAR.sRest, ds: 0, omega: 0, phi: 0, slip: false, contact: false });
      return { x: 0, y: 0.6, vx: 0, vy: 0, th: 0, om: 0, ax: 0, t: 0, mode: 'fwd', wait: 0, u: 0, brake: 0, crashes: 0, F: { drive: 0, drag: 0, roll: 0, demand: 0 }, wf: wheel(), wr: wheel() };
    },
    reset(o, action) {
      const B = Sim.BOX;
      Object.assign(o, { vx: 0, vy: 0, th: 0, om: 0, t: 0, mode: 'fwd', wait: 0, u: 0, brake: 0 });
      o.x = action === 'drive' ? -B.halfW + CAR.rear + 0.8 : 0;
      o.y = action === 'drop' ? 1.7 : 0.53;
    },
    step(o, dt, action) {
      const B = Sim.BOX, g = Sim.G, S = Sim.SURF, m = CAR.m;
      o.t += dt;
      // ---- bộ điều khiển (tài xế tự động) ----
      let u = 0, brake = 0;
      if (action === 'drive') {
        const aB = Math.max(0.3, Math.min(CAR.Fbrake / m, 0.85 * S.mu * Math.max(g, 0.1))); // giảm tốc dự kiến
        const stopF = B.halfW - CAR.front - 0.6, stopR = -B.halfW + CAR.rear + 0.6;
        const dStop = (o.vx * o.vx) / (2 * aB) + Math.abs(o.vx) * 0.15 + 0.1;
        if (o.mode === 'fwd') {
          if (stopF - o.x <= dStop) { brake = 1; if (Math.abs(o.vx) < 0.05) { o.mode = 'waitR'; o.wait = 0; } }
          else u = clamp((9 - o.vx) * 0.8, 0, 1);
        } else if (o.mode === 'rev') {
          if (o.x - stopR <= dStop) { brake = 1; if (Math.abs(o.vx) < 0.05) { o.mode = 'waitF'; o.wait = 0; } }
          else u = -clamp((2.5 + o.vx) * 0.8, 0, 0.6);
        } else {
          brake = 1; o.wait += dt;
          if (o.wait > 1.2) o.mode = o.mode === 'waitR' ? 'rev' : 'fwd';
        }
      } else {
        brake = 1;
        if (action === 'drop' && o.t > 6) this.reset(o, action);
      }
      o.u = u; o.brake = brake;
      // ---- động lực học (bước nhỏ vì lò xo cứng) ----
      const n = Math.max(1, Math.ceil(dt / 0.002)), h = dt / n;
      let axAcc = 0;
      for (let i = 0; i < n; i++) {
        let Fy = -m * g, Fx = 0, tau = 0;
        const susp = [[o.wf, true], [o.wr, false]];
        for (const [W, front] of susp) {
          const P = carAttach(o, front);
          const vPy = o.vy + o.om * (P[0] - o.x); // vận tốc đứng của điểm gắn
          const sFree = P[1] - CAR.r; // chiều dài hệ treo nếu bánh chạm sàn
          W.contact = Sim.ENV.ground && sFree < CAR.sRest;
          let F = 0;
          if (W.contact) {
            W.ds = vPy; W.s = sFree;
            F = CAR.k * (CAR.sRest - sFree) - CAR.c * vPy;
            if (sFree < CAR.sMin) F += 4e5 * (CAR.sMin - sFree) - 8000 * vPy; // ụ cao su chặn hành trình
            F = Math.max(0, F);
            W.c = [P[0], CAR.r];
          } else { W.s = CAR.sRest; W.ds = 0; W.c = [P[0], P[1] - CAR.sRest]; }
          W.N = F;
          Fy += F;
          tau += F * (P[0] - o.x);
        }
        // lực dọc tại mặt đường
        const Nf = o.wf.N, Nr = o.wr.N, sgn = Math.sign(o.vx);
        const demand = u * CAR.Fdrive;
        const driveMax = S.mu * Nf;
        o.wf.slip = Math.abs(demand) > driveMax && Math.abs(demand) > 1;
        const drive = clamp(demand, -driveMax, driveMax);
        // phanh có ABS: lực phanh chia theo tải từng cầu, tổng không vượt quá μ·(Nf + Nr); thiếu bám thì báo trượt
        let bF = 0, bR = 0;
        o.wr.slip = false;
        if (brake > 0 && Math.abs(o.vx) > 0.02 && Nf + Nr > 1) {
          const want = CAR.Fbrake * brake, grip = S.mu * (Nf + Nr), Bt = Math.min(want, grip);
          bF = (Bt * Nf) / (Nf + Nr); bR = (Bt * Nr) / (Nf + Nr);
          if (want > grip + 1) { o.wf.slip = true; o.wr.slip = true; }
        }
        const roll = S.crr * (Nf + Nr) * (Math.abs(o.vx) > 0.02 ? 1 : 0);
        const drag = 0.5 * Sim.RHO * CAR.CdA * o.vx * Math.abs(o.vx);
        o.wf.Fx = drive - sgn * (bF + roll * 0.55); o.wr.Fx = -sgn * (bR + roll * 0.45);
        const Fground = o.wf.Fx + o.wr.Fx;
        Fx = Fground - drag;
        tau += o.y * Fground; // lực tại mặt đường (thấp hơn trọng tâm) làm xe chúi: tăng tốc ngóc đầu, phanh chúi mũi
        o.F.drive = drive; o.F.drag = drag; o.F.roll = roll; o.F.demand = demand;
        const vxOld = o.vx;
        o.vx += (Fx / m) * h;
        if (sgn !== 0 && Math.sign(o.vx) !== sgn && u === 0) o.vx = 0; // phanh / cản lăn không đổi chiều chuyển động
        if (brake > 0 && u === 0 && Math.abs(o.vx) < 0.02 && (Nf + Nr) > 0) o.vx = 0; // giữ phanh khi đứng yên
        axAcc += (o.vx - vxOld) / dt;
        o.vy += (Fy / m) * h;
        o.om += (tau / CAR.I) * h;
        o.x += o.vx * h; o.y += o.vy * h; o.th += o.om * h;
        // bánh quay
        for (const W of [o.wf, o.wr]) {
          const driven = W === o.wf;
          if (W.contact && W.N > 1 && !W.slip) W.omega = o.vx / CAR.r;
          else if (driven && Math.abs(u) > 0) W.omega = clamp(W.omega + Math.sign(u) * 60 * h, -90, 90); // quay trơn / quay khan
          else if (brake > 0) W.omega = 0; // bó phanh
          else W.omega *= 1 - 0.5 * h;
          W.phi += W.omega * h;
        }
        // va chạm tường (cản trước / sau), trần
        if (o.x + CAR.front > B.halfW && o.vx > 0) { o.x = B.halfW - CAR.front; if (o.vx > 1) o.crashes++; o.vx *= -0.25; }
        if (o.x - CAR.rear < -B.halfW && o.vx < 0) { o.x = -B.halfW + CAR.rear; if (o.vx < -1) o.crashes++; o.vx *= -0.25; }
        if (o.y + 0.95 > B.height && o.vy > 0) { o.y = B.height - 0.95; o.vy *= -0.4; }
        if (g === 0) o.om *= 1 - 0.3 * h;
      }
      o.ax = axAcc;
      if (!Sim.ENV.ground && o.y < -1.6) { o.y = B.height - 1.0; o.vy = 0; o.th = 0; o.om = 0; } // rơi khỏi hộp: đặt lại sát trần
      o.th = clamp(o.th, -1.2, 1.2);
    },
    com: (o) => [o.x, o.y],
    focus(o, part) {
      switch (part) {
        case 'engine': return Sim.carPoint(o, 1.15, 0.05);
        case 'suspF': return carAttach(o, true).map((v, i) => (i ? v - CAR.sRest * 0.4 : v));
        case 'suspR': return carAttach(o, false).map((v, i) => (i ? v - CAR.sRest * 0.4 : v));
        case 'wheelF': return o.wf.c;
        case 'wheelR': return o.wr.c;
        default: return [o.x, o.y + 0.15];
      }
    },
    rows(o, part) {
      const W = Sim.G * CAR.m, mu = Sim.SURF.mu, kmh = (v) => f1(v * 3.6);
      const state = o.brake > 0 && Math.abs(o.vx) > 0.05 ? 'Phanh' : Math.abs(o.u) > 0 ? (o.u > 0 ? 'Tăng tốc' : 'Lùi') : 'Đứng yên';
      const wheelRows = (Wh, name) => [
        ['Chạm đất', Wh.contact ? 'có' : 'không'],
        ['Tải bánh N (N)', f0(Wh.N)],
        ['Tải / trọng lượng xe', W > 0 ? (Wh.N / W * 100).toFixed(0) + '%' : '—'],
        ['Lực dọc mặt đường (N)', f0(Wh.Fx)],
        ['μ cần / μ có', `${Wh.N > 1 ? f2(Math.abs(Wh.Fx) / Wh.N) : '—'} / ${f2(mu)}`],
        ['Trượt / quay khan (thiếu bám)', Wh.slip ? 'CÓ' : 'không'],
        ['Tốc độ quay (vòng/phút)', f0((Wh.omega * 60) / TAU)],
        [name, `${CAR.r * 2} m`],
      ];
      const suspRows = (Wh, front) => [
        ['Độ nén (cm)', f1((CAR.sRest - Wh.s) * 100)],
        ['Vận tốc nén (m/s)', f2(-Wh.ds)],
        ['Lực lò xo + giảm chấn (N)', f0(Wh.N)],
        ['Độ cứng · giảm chấn', `${CAR.k / 1000} kN/m · ${CAR.c / 1000} kN·s/m`],
        ['Tần số dao động riêng (Hz)', f2(Math.sqrt(CAR.k / (CAR.m * (front ? CAR.b : CAR.a) / (CAR.a + CAR.b))) / TAU)],
      ];
      switch (part) {
        case 'body': return [
          ['Khối lượng (kg)', CAR.m], ['Mô-men quán tính chúi (kg·m²)', CAR.I], ['Độ cao trọng tâm (m)', f2(o.y)],
          ['Góc chúi (°, + ngóc đầu)', f1(o.th / Sim.RAD)], ['Vận tốc góc chúi (°/s)', f1(o.om / Sim.RAD)], ['Vận tốc đứng (m/s)', f2(o.vy)],
        ];
        case 'engine': return [
          ['Ga · phanh', `${f0(Math.abs(o.u) * 100)}% · ${f0(o.brake * 100)}%`],
          ['Lực kéo yêu cầu (N)', f0(o.F.demand)], ['Lực kéo thực (N)', f0(o.F.drive)],
          ['Giới hạn bám μ·N trước (N)', f0(mu * o.wf.N)],
          ['Công suất ra bánh (kW)', f1((o.F.drive * o.vx) / 1000)],
          ['Quay khan bánh chủ động', o.wf.slip ? 'CÓ' : 'không'],
        ];
        case 'suspF': return suspRows(o.wf, true);
        case 'suspR': return suspRows(o.wr, false);
        case 'wheelF': return wheelRows(o.wf, 'Đường kính bánh');
        case 'wheelR': return wheelRows(o.wr, 'Đường kính bánh');
        default: return [
          ['Trạng thái', state], ['Vận tốc (km/h)', kmh(o.vx)], ['Gia tốc (m/s²)', f2(o.ax)],
          ['Lực kéo (N)', f0(o.F.drive)], ['Cản không khí (N)', f0(o.F.drag)], ['Cản lăn (N)', f0(o.F.roll)],
          ['Trọng lượng (N)', f0(W)], ['Tải cầu trước · sau (N)', `${f0(o.wf.N)} · ${f0(o.wr.N)}`],
          ['Góc chúi (°)', f1(o.th / Sim.RAD)], ['Va chạm tường', o.crashes],
        ];
      }
    },
    csvHead: () => ['t', 'action', 'x_m', 'vx_mps', 'ax_mps2', 'com_y_m', 'pitch_deg', 'throttle', 'brake', 'drive_N', 'drag_N', 'Nf_N', 'Nr_N', 'Fxf_N', 'Fxr_N', 'susp_f_m', 'susp_r_m', 'gravity_mps2', 'surface'],
    csvRow(o, t, action) {
      return [t.toFixed(4), action, o.x.toFixed(4), o.vx.toFixed(3), o.ax.toFixed(3), o.y.toFixed(4), (o.th / Sim.RAD).toFixed(2), o.u.toFixed(2), o.brake.toFixed(2),
        o.F.drive.toFixed(1), o.F.drag.toFixed(1), o.wf.N.toFixed(1), o.wr.N.toFixed(1), o.wf.Fx.toFixed(1), o.wr.Fx.toFixed(1), o.wf.s.toFixed(4), o.wr.s.toFixed(4), Sim.G.toFixed(2), Sim.ENV.ground ? Sim.ENV.surface : 'none'];
    },
    chart: [
      { name: 'Vận tốc (km/h ÷ 10)', color: '#4fc3f7', get: (o) => (o.vx * 3.6) / 10 },
      { name: 'Tải trước (× W)', color: '#ffd54f', get: (o) => o.wf.N / (CAR.m * Sim.G0) },
      { name: 'Tải sau (× W)', color: '#ba68c8', get: (o) => o.wr.N / (CAR.m * Sim.G0) },
    ],
    chartRange: [-1, 3], chartNote: '',
  };
  Sim.CAR = CAR;

  // ===================================================================
  // CON CHÓ – chó cỡ vừa (~30 kg, cao vai ~0,55 m), mặt phẳng dọc
  // Chân: trước = vai – khuỷu – cổ tay – bàn; sau = háng – gối – cổ chân (khớp gót) – bàn.
  // Tư thế bàn chân theo quỹ đạo bước, khớp giải bằng động học ngược 2 khâu.
  // ===================================================================
  const DOG = {
    M: 30, hc: 0.41, // khối lượng (kg), chiều cao tâm thân khi đứng (m)
    S: [0.24, -0.03], Hh: [-0.25, -0.01], // khớp vai / háng trong khung thân (m)
    hum: 0.18, rad: 0.19, pas: 0.075, // xương cánh tay, cẳng tay, bàn tay (m)
    fem: 0.2, tib: 0.22, met: 0.12, // xương đùi, xương chày, bàn chân sau (m)
    xF: 0.26, xH: -0.22, // vị trí bàn chân trung tính
    // mô-men cực đại ước lượng để chuẩn hoá kích hoạt cơ (N·m)
    MMAX: { shoulder: 70, elbow: 60, carpus: 40, hip: 90, stifle: 70, hock: 60 },
  };
  const LEGS = ['RF', 'LF', 'RH', 'LH'];
  const DOG_JOINT_NAMES = { shoulder: 'Vai', elbow: 'Khuỷu', carpus: 'Cổ tay', hip: 'Háng', stifle: 'Gối', hock: 'Cổ chân (gót)' };
  const legJoints = (leg) => (leg[1] === 'F' ? ['shoulder', 'elbow', 'carpus'] : ['hip', 'stifle', 'hock']);
  Sim.DOG = DOG; Sim.DOG_LEGS = LEGS; Sim.dogLegJoints = legJoints;
  // cơ chính (duỗi khớp chịu tải) theo khớp
  Sim.DOG_MUSCLES = {
    shoulder: 'Cơ trên gai / delta', elbow: 'Cơ tam đầu (duỗi khuỷu)', carpus: 'Cơ gấp cổ tay',
    hip: 'Cơ mông giữa', stifle: 'Cơ tứ đầu đùi', hock: 'Cơ bụng chân (gân gót)',
  };

  const GAITS = {
    // dáng đi: chu kỳ (s), tỉ lệ tiếp đất, vận tốc (m/s), độ nâng chân (m), lệch pha từng chân
    walk: { T: 0.85, duty: 0.6, v: 0.7, lift: 0.06, off: { LH: 0, LF: 0.25, RH: 0.5, RF: 0.75 }, bob: 0.008 },
    trot: { T: 0.48, duty: 0.42, v: 1.8, lift: 0.09, off: { LF: 0, RH: 0, RF: 0.5, LH: 0.5 }, bob: 0.018 },
  };
  const rot2 = (v, a) => [Math.cos(a) * v[0] - Math.sin(a) * v[1], Math.sin(a) * v[0] + Math.cos(a) * v[1]];
  const add2 = (a, b) => [a[0] + b[0], a[1] + b[1]];
  // động học ngược 2 khâu: gốc B, đích T, chiều dài a, b, bend = ±1 (hướng gập của khớp giữa)
  function ik2(B, T, a, b, bend) {
    let dx = T[0] - B[0], dy = T[1] - B[1];
    let d = Math.sqrt(dx * dx + dy * dy) || 1e-6;
    const dc = clamp(d, Math.abs(a - b) + 1e-3, a + b - 1e-4);
    const phi = Math.atan2(dy, dx);
    const al = Math.acos(clamp((a * a + dc * dc - b * b) / (2 * a * dc), -1, 1));
    const mid = [B[0] + a * Math.cos(phi + bend * al), B[1] + a * Math.sin(phi + bend * al)];
    const end = [B[0] + dc * Math.cos(phi), B[1] + dc * Math.sin(phi)];
    return [mid, end];
  }
  Sim.dogBodyPt = (P, bx, by) => add2(P.C, rot2([bx, by], P.th));

  // Tư thế chó (toạ độ local: x theo hướng mặt, gốc trên sàn dưới tâm thân; y lên)
  function dogPose(action, phase, t) {
    const P = { legs: {}, sit: 0, mouth: 0, rump: null };
    let hc = DOG.hc, th = 0, look = 0;
    const g = GAITS[action];
    const paw = {}, gam = {}, w = {};
    for (const leg of LEGS) {
      const fore = leg[1] === 'F', x0 = fore ? DOG.xF : DOG.xH;
      const g0 = fore ? 0.14 : 0.32; // góc bàn chân lúc chạm đất (rad)
      if (g) {
        const q = (((phase + g.off[leg]) % 1) + 1) % 1, sweep = g.v * g.T * g.duty;
        if (q < g.duty) {
          const u = q / g.duty;
          paw[leg] = [x0 + sweep * (0.5 - u), 0];
          gam[leg] = g0 - (fore ? 0.5 : 0.35) * sm((u - 0.6) / 0.4); // gót nhấc dần cuối pha đỡ
          w[leg] = sm(u / 0.1) * sm((1 - u) / 0.1);
        } else {
          const u = (q - g.duty) / (1 - g.duty);
          paw[leg] = [x0 + sweep * (-0.5 + sm(u)), g.lift * Math.sin(Math.PI * u)];
          gam[leg] = g0 - (fore ? 1.6 : 0.8) * Math.sin(Math.PI * Math.min(1, u * 1.15)); // gập bàn chân khi bước
          w[leg] = 0;
        }
      } else { paw[leg] = [x0, 0]; gam[leg] = g0; w[leg] = 1; }
    }
    if (g) {
      hc -= g.bob * (0.5 + 0.5 * Math.cos(4 * Math.PI * phase));
      th = 0.02 * Math.sin(2 * Math.PI * phase);
      look = 0.05 * Math.sin(2 * Math.PI * phase);
    }
    if (action === 'stand') look = 0.25 * Math.sin(TAU * phase) * sm(Math.sin(TAU * phase * 0.5) + 0.5);
    let C = [0, hc];
    if (action === 'sit') {
      // đứng -> ngồi -> giữ -> đứng dậy
      const s = sm((phase - 0.1) / 0.15) * (1 - sm((phase - 0.72) / 0.15));
      P.sit = s;
      th = 0.62 * s;
      const hip = [lerp(-0.25, -0.17, s), lerp(DOG.hc - 0.01, 0.12, s)];
      C = add2(hip, rot2([-DOG.Hh[0], -DOG.Hh[1]], th));
      for (const leg of ['RH', 'LH']) {
        paw[leg] = [lerp(DOG.xH, 0.0, s), 0];
        gam[leg] = lerp(0.32, Math.PI / 2 - 0.02, s); // bàn chân sau nằm sát sàn
      }
      for (const leg of ['RF', 'LF']) paw[leg] = [lerp(DOG.xF, 0.3, s), 0];
      P.rump = { p: [hip[0] - 0.04, 0], w: s };
      look = 0.2 * s * Math.sin(TAU * phase * 2);
    }
    P.C = C; P.th = th;
    for (const leg of LEGS) {
      const fore = leg[1] === 'F';
      const base = Sim.dogBodyPt(P, ...(fore ? DOG.S : DOG.Hh));
      const lowLen = fore ? DOG.pas : DOG.met;
      const gm = gam[leg];
      const low = [paw[leg][0] - lowLen * Math.sin(gm), paw[leg][1] + lowLen * Math.cos(gm)]; // cổ tay / cổ chân
      const [mid, lowR] = ik2(base, low, fore ? DOG.hum : DOG.fem, fore ? DOG.rad : DOG.tib, fore ? -1 : 1);
      const pw = [lowR[0] + lowLen * Math.sin(gm), lowR[1] - lowLen * Math.cos(gm)];
      P.legs[leg] = { base, mid, low: lowR, paw: pw, w: w[leg] };
      // điểm tựa trên của khớp gốc (đỉnh xương bả vai / mào chậu) để đo góc khớp
      P.legs[leg].top = Sim.dogBodyPt(P, ...(fore ? [DOG.S[0] - 0.07, 0.16] : [DOG.Hh[0] + 0.09, 0.09]));
    }
    // cổ, đầu
    const pant = action === 'stand' || action === 'trot' ? 0.5 + 0.5 * Math.sin(TAU * t * 3) : 0;
    P.mouth = action === 'stand' || action === 'trot' ? 0.35 + 0.25 * pant : 0.05;
    P.neck0 = Sim.dogBodyPt(P, 0.29, 0.07);
    const na = th + 0.95 + look * 0.6 - 0.4 * P.sit;
    P.atlas = add2(P.neck0, [0.17 * Math.cos(na), 0.17 * Math.sin(na)]);
    P.headAng = th - 0.35 + look - 0.2 * P.sit;
    P.head = add2(P.atlas, rot2([0.07, -0.01], P.headAng));
    // đuôi: vẫy theo nhịp
    const wagF = action === 'stand' ? 2.2 : action === 'sit' ? 1.5 : 1.2;
    const wag = Math.sin(TAU * wagF * t);
    P.tail = [Sim.dogBodyPt(P, -0.33, 0.07)];
    let ta = th + 0.6 + 0.25 * wag - 0.5 * P.sit;
    for (let i = 0; i < 4; i++) {
      ta -= 0.18 - 0.12 * wag * (i / 3);
      P.tail.push(add2(P.tail[i], [-0.075 * Math.cos(ta), 0.075 * Math.sin(ta)]));
    }
    P.wag = wag;
    return P;
  }

  // biến đổi mọi điểm của tư thế: xoay quanh c (rad), nâng dy
  function dogTransform(P, c, rot, dy) {
    const cs = Math.cos(rot), sn = Math.sin(rot);
    const tf = (p) => { const x = p[0] - c[0], y = p[1] - c[1]; return [c[0] + cs * x - sn * y, c[1] + sn * x + cs * y + dy]; };
    P.C = tf(P.C); P.th += rot; P.neck0 = tf(P.neck0); P.atlas = tf(P.atlas); P.head = tf(P.head); P.headAng += rot;
    P.tail = P.tail.map(tf);
    for (const leg of LEGS) { const L = P.legs[leg]; for (const k of ['base', 'mid', 'low', 'paw', 'top']) L[k] = tf(L[k]); }
    if (P.rump) P.rump.p = tf(P.rump.p);
  }

  function dogCOM(P) {
    // tỉ lệ khối lượng gần đúng: thân 70%, đầu – cổ 10%, mỗi chân 4,5%, đuôi 2%
    const legsMid = LEGS.map((l) => [(P.legs[l].base[0] + P.legs[l].low[0]) / 2, (P.legs[l].base[1] + P.legs[l].low[1]) / 2]);
    let x = 0.7 * P.C[0] + 0.1 * P.head[0] + 0.02 * P.tail[2][0], y = 0.7 * P.C[1] + 0.1 * P.head[1] + 0.02 * P.tail[2][1];
    for (const p of legsMid) { x += 0.045 * p[0]; y += 0.045 * p[1]; }
    return [x, y];
  }
  const ang3 = (a, j, b) => { // góc trong tại khớp j (độ)
    const ux = a[0] - j[0], uy = a[1] - j[1], vx = b[0] - j[0], vy = b[1] - j[1];
    return Math.acos(clamp((ux * vx + uy * vy) / ((Math.sqrt(ux * ux + uy * uy) * Math.sqrt(vx * vx + vy * vy)) || 1), -1, 1)) / Sim.RAD;
  };

  Sim.OBJ.dog = {
    name: 'Con chó', box: 3.2,
    actions: { stand: { name: 'Đứng (vẫy đuôi)', T: 4 }, walk: { name: 'Đi bộ', T: GAITS.walk.T }, trot: { name: 'Chạy nước kiệu', T: GAITS.trot.T }, sit: { name: 'Ngồi xuống – đứng dậy', T: 7 } },
    parts: {
      whole: { name: 'Toàn thân' },
      head: { name: 'Đầu – cổ', zoom: 3 },
      trunk: { name: 'Thân – cột sống', zoom: 1.8 },
      fore: { name: 'Chân trước', zoom: 2.2 },
      hind: { name: 'Chân sau', zoom: 2.2 },
      paw: { name: 'Bàn chân (đệm thịt)', zoom: 3.5 },
      tail: { name: 'Đuôi', zoom: 3 },
    },
    create() {
      const act = {}, M = {};
      for (const l of LEGS) { act[l] = {}; M[l] = {}; for (const j of legJoints(l)) { act[l][j] = 0; M[l][j] = 0; } }
      return { px: 0, s: 1, dir: 1, phase: 0, t: 0, air: Sim.newAir(), act, M, grf: {}, slip: 0, P: null, Pw: null, com: [0, 0.4] };
    },
    reset(o) { o.phase = 0; },
    step(o, dt, action) {
      const B = Sim.BOX, A = this.actions[action], g = GAITS[action];
      o.t += dt;
      o.phase += dt / A.T;
      if (action === 'sit' || action === 'stand') o.phase %= 1;
      const supported = Sim.airStep(o.air, dt);
      const P = dogPose(action, o.phase, o.t);
      let com = dogCOM(P);
      // phản lực đất: chia cho các chân đang chạm đất (chân trước gánh ~60% khi đứng)
      const gr = {}, M = Sim.G * DOG.M;
      let sum = 0;
      if (supported) {
        for (const l of LEGS) sum += P.legs[l].w * (l[1] === 'F' ? 1.5 : 1);
        if (P.rump) sum += P.rump.w * 2.5;
      }
      let muReq = 0;
      for (const l of LEGS) {
        const L = P.legs[l];
        const Fy = sum > 1e-6 ? (M * L.w * (l[1] === 'F' ? 1.5 : 1)) / sum : 0;
        const Fx = (Fy * (com[0] - L.paw[0])) / Math.max(0.2, com[1]);
        gr[l] = [Fx, Fy];
        if (Fy > 0.1 * M / 4) muReq = Math.max(muReq, Math.abs(Fx) / Fy);
      }
      gr.rump = P.rump && sum > 1e-6 ? [0, (M * P.rump.w * 2.5) / sum] : [0, 0];
      // tiến lên (bàn chân bám đất; trượt nếu ma sát không đủ)
      const slipF = supported && muReq > Sim.SURF.mu ? Sim.SURF.mu / muReq : 1;
      o.slip = supported ? 1 - slipF : 0;
      if (g && supported) {
        o.px += o.dir * g.v * dt * slipF;
        if (o.px * o.dir > B.halfW - 0.75) o.dir = -o.dir;
      }
      const ds = o.dir - o.s;
      o.s += Math.sign(ds) * Math.min(Math.abs(ds), dt * 4.5);
      if (Math.abs(o.s) < 0.02) o.s = 0.02 * o.dir;
      // lơ lửng / rơi
      if (!supported) {
        dogTransform(P, com, o.air.rot, o.air.h);
        com = [com[0], com[1] + o.air.h];
        let lo = Infinity, hi = -Infinity;
        const chk = (p) => { if (p[1] < lo) lo = p[1]; if (p[1] > hi) hi = p[1]; };
        for (const l of LEGS) { chk(P.legs[l].paw); chk(P.legs[l].mid); }
        chk(P.head); chk(P.tail[4]); chk(P.C);
        Sim.airBounds(o.air, lo - 0.01, hi + 0.08, B.height);
      }
      // mô-men khớp do phản lực đất (bỏ qua khối lượng chân – gần đúng) và kích hoạt cơ (trễ ~60 ms)
      const tau = Math.min(1, dt / 0.06);
      for (const l of LEGS) {
        const L = P.legs[l], F = gr[l], [j0, j1, j2] = legJoints(l);
        const mom = (J) => Math.abs((L.paw[0] - J[0]) * F[1] - (L.paw[1] - J[1]) * F[0]);
        o.M[l][j0] = mom(L.base); o.M[l][j1] = mom(L.mid); o.M[l][j2] = mom(L.low);
        for (const j of [j0, j1, j2]) o.act[l][j] += (Math.min(1, 0.04 + o.M[l][j] / DOG.MMAX[j]) - o.act[l][j]) * tau;
      }
      o.grf = gr; o.P = P; o.com = com; o.supported = supported; o.action = action;
      o.camX = o.px + o.s * com[0];
    },
    // toạ độ thế giới từ local của chó
    toWorld: (o, p) => [o.px + o.s * p[0], p[1]],
    com(o) { return this.toWorld(o, o.com); },
    focus(o, part) {
      const P = o.P, near = o.s >= 0 ? 'R' : 'L';
      if (!P) return [o.px, 0.4];
      const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      let p;
      switch (part) {
        case 'head': p = mid(P.atlas, P.head); break;
        case 'trunk': p = P.C; break;
        case 'fore': { const L = P.legs[near + 'F']; p = mid(L.base, L.paw); break; }
        case 'hind': { const L = P.legs[near + 'H']; p = mid(L.base, L.paw); break; }
        case 'paw': { const L = P.legs[near + 'F']; p = [L.paw[0], L.paw[1] + 0.04]; break; }
        case 'tail': p = P.tail[2]; break;
        default: p = [o.com[0], o.com[1] + 0.05];
      }
      return this.toWorld(o, p);
    },
    jointAngles(o, l) {
      const L = o.P.legs[l], [j0, j1, j2] = legJoints(l);
      return { [j0]: ang3(L.top, L.base, L.mid), [j1]: ang3(L.base, L.mid, L.low), [j2]: ang3(L.mid, L.low, L.paw) };
    },
    rows(o, part) {
      if (!o.P) return [];
      const P = o.P, W = Sim.G * DOG.M, near = o.s >= 0 ? 'R' : 'L', far = near === 'R' ? 'L' : 'R';
      const legRows = (end) => {
        const rows = [['', 'Phải (P)', 'Trái (T)']];
        const aR = this.jointAngles(o, 'R' + end), aL = this.jointAngles(o, 'L' + end);
        for (const j of legJoints('R' + end)) {
          rows.push([`${DOG_JOINT_NAMES[j]}: góc (°)`, f0(aR[j]), f0(aL[j])]);
          rows.push([`${DOG_JOINT_NAMES[j]}: mô-men (N·m)`, f1(o.M['R' + end][j]), f1(o.M['L' + end][j])]);
          rows.push([DOG_MUSCLES_SHORT[j], pct(o.act['R' + end][j]), pct(o.act['L' + end][j])]);
        }
        rows.push(['Phản lực đất (N)', f0(o.grf['R' + end][1]), f0(o.grf['L' + end][1])]);
        return rows;
      };
      switch (part) {
        case 'head': return [
          ['Độ cao đầu (m)', f2(P.head[1])], ['Góc cổ so với thân (°)', f0((Math.atan2(P.atlas[1] - P.neck0[1], P.atlas[0] - P.neck0[0]) - P.th) / Sim.RAD)],
          ['Thở hổn hển (há miệng)', pct(P.mouth)], ['Khối lượng đầu – cổ (kg, ~10%)', f1(0.1 * DOG.M)],
          ['Mô-men giữ đầu ước tính (N·m)', f1(0.1 * DOG.M * Sim.G * Math.abs(P.head[0] - P.neck0[0]) * (o.supported ? 1 : 0))],
        ];
        case 'trunk': return [
          ['Góc thân (°, + ngóc lên)', f1(P.th / Sim.RAD)], ['Độ cao tâm thân (m)', f2(P.C[1])], ['Độ cao trọng tâm (m)', f2(o.com[1])],
          ['Khối lượng thân (kg, ~70%)', f1(0.7 * DOG.M)], ['Đốt sống', '7 cổ · 13 ngực · 7 thắt lưng · 3 cùng'],
        ];
        case 'fore': return legRows('F');
        case 'hind': return legRows('H');
        case 'paw': {
          const rows = [['', 'Phải (P)', 'Trái (T)']];
          for (const e of ['F', 'H']) {
            const nm = e === 'F' ? 'trước' : 'sau';
            rows.push([`Bàn ${nm}: chạm đất`, P.legs['R' + e].w > 0.05 ? 'có' : '—', P.legs['L' + e].w > 0.05 ? 'có' : '—']);
            rows.push([`Bàn ${nm}: phản lực đứng (N)`, f0(o.grf['R' + e][1]), f0(o.grf['L' + e][1])]);
            rows.push([`Bàn ${nm}: lực ngang (N)`, f0(o.grf['R' + e][0]), f0(o.grf['L' + e][0])]);
          }
          rows.push(['μ mặt đất', f2(Sim.SURF.mu), ''], ['Trượt', o.slip > 0.01 ? pct(o.slip) : 'không', '']);
          return rows;
        }
        case 'tail': return [['Góc vẫy (tương đối)', f2(P.wag)], ['Số đốt sống đuôi', '~20'], ['Khối lượng (kg, ~2%)', f2(0.02 * DOG.M)]];
        default: {
          const legsDown = LEGS.filter((l) => P.legs[l].w > 0.05).length;
          let Fy = 0;
          for (const l of LEGS) Fy += o.grf[l][1];
          return [
            ['Khối lượng (kg)', DOG.M], ['Dáng', this.actions[o.action].name], ['Vận tốc (m/s)', f2(GAITS[o.action] && o.supported ? GAITS[o.action].v * (1 - o.slip) : 0)],
            ['Số chân chạm đất', legsDown], ['Tổng phản lực / trọng lượng', W > 0 ? f2((Fy + o.grf.rump[1]) / W) : '—'],
            ['Trọng lượng (N)', f0(W)], ['Độ cao trọng tâm (m)', f2(o.com[1])], ['Bên gần màn hình', near === 'R' ? 'phải' : 'trái'], ['Bên xa', far === 'R' ? 'phải' : 'trái'],
          ];
        }
      }
    },
    csvHead() {
      const h = ['t', 'action', 'x_m', 'com_y_m', 'pitch_deg'];
      for (const l of LEGS) { for (const j of legJoints(l)) h.push(`${l}_${j}_deg`, `${l}_${j}_moment_Nm`); h.push(`${l}_grf_x_N`, `${l}_grf_y_N`); }
      h.push('gravity_mps2', 'surface');
      return h;
    },
    csvRow(o, t, action) {
      const r = [t.toFixed(4), action, o.px.toFixed(4), o.com[1].toFixed(4), (o.P.th / Sim.RAD).toFixed(2)];
      for (const l of LEGS) {
        const a = this.jointAngles(o, l);
        for (const j of legJoints(l)) r.push(a[j].toFixed(2), o.M[l][j].toFixed(2));
        r.push(o.grf[l][0].toFixed(1), o.grf[l][1].toFixed(1));
      }
      r.push(Sim.G.toFixed(2), Sim.ENV.ground ? Sim.ENV.surface : 'none');
      return r;
    },
    chart: [
      { name: 'Chân trước P (× W)', color: '#ffd54f', get: (o) => (o.grf.RF ? o.grf.RF[1] / (DOG.M * Sim.G0) : 0) },
      { name: 'Chân sau P (× W)', color: '#ba68c8', get: (o) => (o.grf.RH ? o.grf.RH[1] / (DOG.M * Sim.G0) : 0) },
    ],
    chartRange: [0, 1], chartNote: '',
  };
  const DOG_MUSCLES_SHORT = { shoulder: 'Cơ vai: kích hoạt', elbow: 'Tam đầu: kích hoạt', carpus: 'Gấp cổ tay: kích hoạt', hip: 'Cơ mông: kích hoạt', stifle: 'Tứ đầu: kích hoạt', hock: 'Bụng chân: kích hoạt' };
  const pct = (x) => (x * 100).toFixed(0) + '%';
})();
