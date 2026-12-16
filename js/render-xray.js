/* =====================================================================
 * render-xray.js – Màn hình phải: xương, khớp, cơ dưới dạng X-quang
 * ===================================================================== */
(function () {
  const Sim = window.Sim;
  const capsule = (...a) => Sim.capsule(...a);
  let off = null; // canvas phụ cho bóng mô mềm

  const SPINE_T = [-0.22, -0.1, 0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1.0];
  const SPINE_OFF = [-0.03, -0.028, -0.045, -0.075, -0.085, -0.077, -0.062, -0.042, -0.05, -0.065];
  function spineOff(t) {
    for (let i = 0; i < SPINE_T.length - 1; i++) {
      if (t <= SPINE_T[i + 1]) {
        const u = (t - SPINE_T[i]) / (SPINE_T[i + 1] - SPINE_T[i]);
        const s = u * u * (3 - 2 * u);
        return SPINE_OFF[i] + (SPINE_OFF[i + 1] - SPINE_OFF[i]) * s;
      }
    }
    return SPINE_OFF[SPINE_OFF.length - 1];
  }

  // ---- Khung nhìn X-quang có phóng to vào bộ phận đang chọn ----
  // kp0: px/m ở chế độ toàn cảnh, gy0: toạ độ màn hình của mặt sàn, camX: tâm camera (m)
  // st.xcam = { x, y (m, thế giới), z (hệ số phóng), w (0..1 mức chuyển sang chế độ phóng to) }
  Sim.xrayFrame = function (W, H, st, kp0, gy0, camX) {
    const xc = st.xcam, w = xc.w, cx = W / 2;
    const Fsx = cx + (xc.x - camX) * kp0, Fsy = gy0 - xc.y * kp0;
    const Fx = cx + (Fsx - cx) * w, Fy = H / 2 + (Fsy - H / 2) * w;
    const z = 1 + (xc.z - 1) * w, kp = kp0 * z;
    const ox = W / 2 + (cx - camX * kp0 - Fx) * z, gy = H / 2 + (gy0 - Fy) * z;
    return { kp, z, ox, gy, toScr: (x, y) => [ox + x * kp, gy - y * kp] };
  };
  // nền, lưới 10 cm (thưa hơn khi thu nhỏ), mặt sàn theo môi trường
  Sim.xrayBackground = function (ctx, W, H, F) {
    const bg = ctx.createRadialGradient(W / 2, H * 0.45, 10, W / 2, H * 0.45, Math.max(W, H) * 0.75);
    bg.addColorStop(0, '#0b1d2e'); bg.addColorStop(1, '#010409');
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    let step = 0.1 * F.kp;
    if (step < 7) step *= 5;
    ctx.strokeStyle = 'rgba(90,160,220,0.06)'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = ((F.ox % step) + step) % step; x < W; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
    for (let y = ((F.gy % step) + step) % step; y < H; y += step) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
    ctx.stroke();
    if (F.gy > H + 2) return;
    if (Sim.ENV.ground) {
      ctx.fillStyle = 'rgba(120,200,255,0.05)'; ctx.fillRect(0, F.gy, W, H - F.gy);
      ctx.strokeStyle = 'rgba(120,200,255,0.4)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(0, F.gy); ctx.lineTo(W, F.gy); ctx.stroke();
    } else { // không có mặt đất: chỉ còn vạch mốc y = 0
      ctx.strokeStyle = 'rgba(120,200,255,0.25)'; ctx.setLineDash([6, 8]); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, F.gy); ctx.lineTo(W, F.gy); ctx.stroke(); ctx.setLineDash([]);
    }
  };
  // làm tối vùng ngoài bộ phận đang chọn
  Sim.xrayHighlight = function (ctx, W, H, st) {
    const w = st.xcam.w;
    if (w < 0.01) return;
    const r0 = Math.min(W, H) * 0.22, r1 = Math.max(W, H) * 0.7;
    const g = ctx.createRadialGradient(W / 2, H / 2, r0, W / 2, H / 2, r1);
    g.addColorStop(0, 'rgba(1,4,9,0)'); g.addColorStop(1, `rgba(1,4,9,${0.75 * w})`);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  };

  Sim.renderXray = function (ctx, W, H, st) {
    const D = st.D, Kw = D.Kw;
    const zoom = 1 / Math.max(0.5, Math.min(1, Sim.S)); // phóng to khi người nhỏ (trẻ em)
    const kpStand = Math.min(H / 2.12, W / 1.25) * zoom; // px/m cho vị trí
    const kpLie = Math.min(H / (1.1 * Sim.H), W / (1.6 * Sim.H)); // nằm: người dài theo phương ngang
    const lb = st.lieBlend;
    const kp0 = kpStand + (kpLie - kpStand) * lb;
    const groundY0 = H - 0.06 * kp0 + (H * 0.78 - (H - 0.06 * kp0)) * lb + st.camY * kp0; // camY: theo khi lơ lửng / rơi
    const F = Sim.xrayFrame(W, H, st, kp0, groundY0, st.camX);
    const kp = F.kp, groundY = F.gy, toScr = F.toScr;
    const k = kp * Sim.S; // px/m cho kích thước xương, cơ (theo cỡ người)
    const map = (p) => toScr(st.px + st.s * p[0], p[1]);
    const near = st.s >= 0 ? 'R' : 'L', far = near === 'R' ? 'L' : 'R';
    const SP = (seg, side, t, o) => map(Sim.segPoint(Kw, seg, side, t, o));
    const part = Sim.PARTS[st.part] || Sim.PARTS.whole;

    Sim.xrayBackground(ctx, W, H, F);

    // mô mềm (bóng mờ thân người)
    if (!off || off.width !== ctx.canvas.width || off.height !== ctx.canvas.height) {
      off = document.createElement('canvas');
      off.width = ctx.canvas.width; off.height = ctx.canvas.height;
    }
    const oc = off.getContext('2d');
    oc.setTransform(ctx.getTransform());
    oc.globalCompositeOperation = 'source-over';
    oc.clearRect(0, 0, W, H);
    Sim.drawFigure(oc, Kw, map, kp, near, { A: st.A });
    oc.globalCompositeOperation = 'source-in';
    oc.fillStyle = 'rgba(120,170,230,1)';
    oc.fillRect(0, 0, W, H);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 0.11;
    ctx.drawImage(off, 0, 0);
    ctx.restore();

    // ---- cơ ----
    const drawMuscle = (m, side, act, dim) => {
      const [pa, pb] = Sim.muscleEnds(Kw, m, side);
      const a = map(pa), b = map(pb);
      const len = Math.hypot(pa[0] - pb[0], pa[1] - pb[1]);
      const L0 = st.restLen[m.id] || len;
      const bulge = Math.max(0.6, Math.min(1.7, Math.pow(L0 / len, 1.6)));
      const w = m.w * k * bulge * (0.85 + 0.3 * act);
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
      const nx = -dy / l, ny = dx / l;
      // gân hai đầu chiếm ~12%
      const ta = [a[0] + dx * 0.12, a[1] + dy * 0.12], tb = [a[0] + dx * 0.88, a[1] + dy * 0.88];
      const mx = (ta[0] + tb[0]) / 2, my = (ta[1] + tb[1]) / 2;
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = `rgba(230,220,200,${0.35 * dim})`;
      ctx.lineWidth = Math.max(1, 0.006 * k);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(ta[0], ta[1]); ctx.moveTo(tb[0], tb[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      const hue = 8 + 42 * act, light = 30 + 32 * act, al = (0.22 + 0.6 * act) * dim;
      ctx.fillStyle = `hsla(${hue},100%,${light}%,${al})`;
      if (act > 0.25 && dim > 0.8) { ctx.shadowColor = `hsla(${hue},100%,55%,0.9)`; ctx.shadowBlur = 18 * act; }
      ctx.beginPath();
      ctx.moveTo(ta[0], ta[1]);
      ctx.quadraticCurveTo(mx + nx * w, my + ny * w, tb[0], tb[1]);
      ctx.quadraticCurveTo(mx - nx * w, my - ny * w, ta[0], ta[1]);
      ctx.fill();
      ctx.shadowBlur = 0;
      // sợi cơ
      ctx.strokeStyle = `hsla(${hue},100%,75%,${0.18 * dim})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const f of [-0.5, 0, 0.5]) {
        ctx.moveTo(ta[0], ta[1]);
        ctx.quadraticCurveTo(mx + nx * w * f, my + ny * w * f, tb[0], tb[1]);
      }
      ctx.stroke();
      return { mid: [mx, my], n: [nx, ny], w };
    };

    // ---- xương ----
    const boneFill = (dim) => `rgba(150,195,235,${0.3 * dim})`;
    const bone = (a, b, ra, rb, w, dim) => {
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = boneFill(dim);
      capsule(ctx, a, b, w * k, w * k); ctx.fill();
      ctx.beginPath(); ctx.arc(a[0], a[1], ra * k, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(b[0], b[1], rb * k, 0, Math.PI * 2); ctx.fill();
      // vỏ xương đặc
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
      const nx = (-dy / l) * w * k, ny = (dx / l) * w * k;
      ctx.strokeStyle = `rgba(215,240,255,${0.55 * dim})`;
      ctx.lineWidth = Math.max(1, 0.004 * k);
      ctx.beginPath();
      ctx.moveTo(a[0] + nx + dx * 0.1, a[1] + ny + dy * 0.1); ctx.lineTo(a[0] + nx + dx * 0.9, a[1] + ny + dy * 0.9);
      ctx.moveTo(a[0] - nx + dx * 0.1, a[1] - ny + dy * 0.1); ctx.lineTo(a[0] - nx + dx * 0.9, a[1] - ny + dy * 0.9);
      ctx.stroke();
    };
    const blob = (p, rx, ry, rot, dim, alpha = 0.3) => {
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `rgba(150,195,235,${alpha * dim})`;
      ctx.beginPath(); ctx.ellipse(p[0], p[1], rx * k, ry * k, rot, 0, Math.PI * 2); ctx.fill();
    };
    const polyFill = (pts, dim, alpha = 0.22) => {
      ctx.globalCompositeOperation = 'lighter';
      Sim.smoothPoly(ctx, pts);
      ctx.fillStyle = `rgba(150,195,235,${alpha * dim})`; ctx.fill();
      ctx.strokeStyle = `rgba(215,240,255,${0.45 * dim})`; ctx.lineWidth = Math.max(1, 0.004 * k); ctx.stroke();
    };

    const drawLimbBones = (side, dim) => {
      const S = Kw[side];
      const M = (p) => map(p);
      // chân
      bone(M(Kw.hip), SP('thigh', side, 0.97, -0.004), 0.025, 0.028, 0.013, dim);
      blob(SP('thigh', side, 0.06, -0.03), 0.02, 0.022, 0, dim);
      blob(SP('thigh', side, 0.955, 0.047), 0.016, 0.024, 0, dim, 0.4); // xương bánh chè
      bone(SP('shank', side, 0.04, 0.0), SP('shank', side, 0.99, 0.0), 0.028, 0.018, 0.012, dim);
      bone(SP('shank', side, 0.07, -0.024), SP('shank', side, 1.0, -0.017), 0.009, 0.01, 0.0055, dim);
      blob(M(S.ankle), 0.02, 0.018, 0, dim, 0.35); // xương sên
      bone(SP('foot', side, 0.04, 0.03), SP('foot', side, 0.3, 0.045), 0.026, 0.02, 0.02, dim); // xương gót
      for (const o of [-0.004, 0.004]) bone(SP('foot', side, 0.35, 0.045 + o), SP('foot', side, 0.72, 0.014 + o), 0.01, 0.01, 0.006, dim);
      bone(SP('foot', side, 0.74, 0.013), SP('foot', side, 0.97, 0.013), 0.007, 0.006, 0.004, dim);
      // tay
      bone(M(Kw.shoulder), M(S.elbow), 0.025, 0.02, 0.011, dim);
      bone(SP('fore', side, 0.02, 0.009), SP('fore', side, 1.0, 0.009), 0.009, 0.012, 0.006, dim);
      bone(SP('fore', side, -0.04, -0.012), SP('fore', side, 1.0, -0.006), 0.013, 0.008, 0.006, dim);
      blob(SP('hand', side, 0.12, 0), 0.016, 0.016, 0, dim, 0.35);
      for (const o of [-0.012, -0.004, 0.004, 0.012]) bone(SP('hand', side, 0.22, o * 0.6), SP('hand', side, 0.95 - Math.abs(o) * 8, o), 0.006, 0.005, 0.0035, dim);
    };

    const drawAxial = () => {
      const s = near;
      // khung chậu
      polyFill([SP('trunk', s, 0.8, -0.075), SP('trunk', s, 0.77, 0.0), SP('trunk', s, 0.86, 0.07), SP('trunk', s, 0.95, 0.075),
        SP('trunk', s, 1.04, 0.055), SP('trunk', s, 1.1, 0.0), SP('trunk', s, 1.09, -0.045), SP('trunk', s, 1.0, -0.065), SP('trunk', s, 0.9, -0.085)], 1, 0.2);
      ctx.strokeStyle = 'rgba(215,240,255,0.5)';
      ctx.beginPath(); const hc = map(Kw.hip); ctx.arc(hc[0], hc[1], 0.03 * k, 0, Math.PI * 2); ctx.stroke();
      // xương cùng
      polyFill([SP('trunk', s, 0.93, -0.055), SP('trunk', s, 0.94, -0.085), SP('trunk', s, 1.08, -0.08), SP('trunk', s, 1.06, -0.06)], 1, 0.3);
      // cột sống
      const nV = 24;
      for (let i = 0; i < nV; i++) {
        // 0..4 thắt lưng, 5..16 ngực, 17..23 cổ
        const t = i < 5 ? 0.9 - i * 0.065 : i < 17 ? 0.6 - (i - 5) * 0.05 : -0.02 - (i - 17) * 0.03;
        const size = i < 5 ? 0.046 : i < 17 ? 0.036 - (16 - i) * 0.0005 : 0.024;
        const hgt = i < 5 ? 0.032 : i < 17 ? 0.026 : 0.018;
        const c = SP('trunk', s, t, spineOff(t));
        const c2 = SP('trunk', s, t + 0.01, spineOff(t + 0.01));
        const ang = Math.atan2(c2[1] - c[1], c2[0] - c[0]);
        ctx.save();
        ctx.translate(c[0], c[1]); ctx.rotate(ang);
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = 'rgba(160,205,240,0.38)';
        ctx.beginPath();
        ctx.roundRect(-hgt * k / 2, -size * k / 2, hgt * k * 0.85, size * k, 0.006 * k);
        ctx.fill();
        ctx.restore();
        // gai sau đốt sống
        const sp = SP('trunk', s, t + 0.012, spineOff(t) - size * 0.95);
        ctx.strokeStyle = 'rgba(160,205,240,0.33)'; ctx.lineWidth = Math.max(1, 0.008 * k);
        ctx.beginPath(); ctx.moveTo(c[0], c[1]); ctx.lineTo(sp[0], sp[1]); ctx.stroke();
      }
      // xương sườn
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineWidth = Math.max(1, 0.007 * k);
      for (let i = 0; i < 10; i++) {
        const t = 0.07 + i * 0.045;
        const a = SP('trunk', s, t, spineOff(t) + 0.01);
        const endT = t + 0.13 + i * 0.008;
        const eo = 0.118 - Math.max(0, endT - 0.4) * 0.25;
        const b = SP('trunk', s, endT, eo);
        const c = SP('trunk', s, t - 0.03, 0.06);
        ctx.strokeStyle = `rgba(160,205,240,${0.35 - i * 0.015})`;
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(c[0], c[1], b[0], b[1]); ctx.stroke();
      }
      bone(SP('trunk', s, 0.04, 0.118), SP('trunk', s, 0.42, 0.122), 0.01, 0.008, 0.007, 1); // xương ức
      // xương bả vai + xương đòn
      polyFill([SP('trunk', s, 0.0, -0.04), SP('trunk', s, 0.03, -0.095), SP('trunk', s, 0.33, -0.085), SP('trunk', s, 0.12, -0.045)], 1, 0.22);
      bone(SP('trunk', s, -0.01, 0.0), SP('trunk', s, 0.0, 0.1), 0.008, 0.008, 0.006, 1);
      // hộp sọ
      const hs = Sim.S * (Sim.PROFILE.headScale || 1), kh = k * (Sim.PROFILE.headScale || 1);
      const Hp = (f, u) => map(Sim.headPoint(Kw, f, u));
      const hc2 = Hp(0, 0.01);
      blob(hc2, 0.098 * hs / Sim.S, 0.105 * hs / Sim.S, 0, 1, 0.22);
      ctx.strokeStyle = 'rgba(215,240,255,0.6)'; ctx.lineWidth = Math.max(1.5, 0.007 * k);
      ctx.beginPath(); ctx.ellipse(hc2[0], hc2[1], 0.098 * kh, 0.105 * kh, 0, 0, Math.PI * 2); ctx.stroke();
      polyFill([Hp(0.05, 0.0), Hp(0.1, -0.01), Hp(0.105, -0.06), Hp(0.09, -0.1), Hp(0.05, -0.12), Hp(0.0, -0.1), Hp(-0.02, -0.04)], 1, 0.25);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = 'rgba(1,6,12,0.7)';
      const eye = Hp(0.062, 0.0);
      ctx.beginPath(); ctx.arc(eye[0], eye[1], 0.02 * kh, 0, Math.PI * 2); ctx.fill();
    };

    // bàng quang / trực tràng (chỉ ở hành động Đái / Ị của trẻ sơ sinh)
    const drawOrgans = () => {
      const A = st.A, s = near;
      ctx.globalCompositeOperation = 'lighter';
      if (A.bladder != null) {
        const c = SP('trunk', s, 0.93, 0.055), b = Math.max(0, Math.min(1, A.bladder));
        ctx.fillStyle = 'rgba(255,215,70,0.35)'; ctx.strokeStyle = 'rgba(255,230,120,0.7)'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.ellipse(c[0], c[1], (0.012 + 0.03 * b) * k, (0.01 + 0.024 * b) * k, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        if (A.flow > 0.05) { // nước tiểu chảy qua niệu đạo
          const e = SP('trunk', s, 1.1, 0.05);
          ctx.setLineDash([4, 4]); ctx.lineDashOffset = -st.time * 40;
          ctx.strokeStyle = `rgba(255,220,80,${0.9 * A.flow})`; ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.moveTo(c[0], c[1]); ctx.lineTo(e[0], e[1]); ctx.stroke();
          ctx.setLineDash([]);
        }
      }
      if (A.rectum != null) {
        const c = SP('trunk', s, 0.97, -0.045), b = Math.max(0, Math.min(1, A.rectum));
        ctx.fillStyle = 'rgba(190,120,60,0.4)'; ctx.strokeStyle = 'rgba(220,160,100,0.7)'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.ellipse(c[0], c[1], (0.012 + 0.022 * b) * k, (0.01 + 0.018 * b) * k, 0.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    };

    // thứ tự vẽ: phía xa -> trục -> phía gần
    const labels = [];
    const showLabel = st.detail && st.labels && st.part === 'whole';
    const partMuscle = (id) => part.muscles && part.muscles.includes(id);
    const partJoint = (j) => part.joints && part.joints.includes(j);
    // làm nổi đoạn xương của bộ phận đang chọn (phía gần)
    if (part.segs && part.segs.length) {
      ctx.globalCompositeOperation = 'lighter';
      for (const sg of part.segs) {
        ctx.fillStyle = 'rgba(90,220,255,0.16)'; ctx.shadowColor = 'rgba(90,220,255,0.9)'; ctx.shadowBlur = 20;
        if (sg === 'head') { const c = map(Kw.head); ctx.beginPath(); ctx.arc(c[0], c[1], 0.15 * k * (Sim.PROFILE.headScale || 1), 0, Math.PI * 2); ctx.fill(); }
        else { const [a, b] = Sim.segEnds(Kw, sg, near); capsule(ctx, map(a), map(b), 0.06 * k, 0.05 * k); ctx.fill(); }
        ctx.shadowBlur = 0;
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    for (const m of Sim.MUSCLES) if (!m.central) drawMuscle(m, far, st.act[far][m.id], 0.45);
    drawLimbBones(far, 0.5);
    for (const m of Sim.MUSCLES) if (m.central) {
      const r = drawMuscle(m, near, st.act.C[m.id], 1);
      if (showLabel || partMuscle(m.id)) labels.push({ m, r, side: m.a[2] > 0 ? 1 : -1 });
    }
    drawAxial();
    drawOrgans();
    for (const m of Sim.MUSCLES) if (!m.central) {
      const r = drawMuscle(m, near, st.act[near][m.id], 1);
      if (showLabel || partMuscle(m.id)) labels.push({ m, r, side: m.a[2] > 0 || m.id === 'tibant' ? 1 : -1 });
    }
    drawLimbBones(near, 1);

    ctx.globalCompositeOperation = 'source-over';

    // khớp: vòng màu theo mô-men tải
    const jointPos = (side, j) => {
      const S = Kw[side];
      return j === 'hip' ? map(Kw.hip) : j === 'shoulder' ? map(Kw.shoulder) : map(S[j]);
    };
    for (const side of [far, near]) {
      for (const j of Sim.JOINTS) {
        const p = jointPos(side, j);
        const load = Math.min(1, Math.abs(D.M[side][j]) / Sim.MMAX[j]);
        const hue = 130 - 130 * load;
        const dim = side === near ? 1 : 0.45;
        ctx.strokeStyle = `hsla(${hue},100%,60%,${0.9 * dim})`;
        ctx.lineWidth = 2;
        ctx.shadowColor = `hsla(${hue},100%,60%,1)`; ctx.shadowBlur = side === near ? 8 + 14 * load : 0;
        ctx.beginPath(); ctx.arc(p[0], p[1], (0.018 + 0.012 * load) * k, 0, Math.PI * 2); ctx.stroke();
        ctx.shadowBlur = 0;
        if ((showLabel || partJoint(j)) && side === near) {
          const ang = st.A[side][j];
          ctx.fillStyle = 'rgba(190,255,210,0.9)'; ctx.font = '11px system-ui';
          ctx.fillText(`${Sim.JOINT_NAMES[j]} ${ang.toFixed(0)}°`, p[0] + 0.035 * k, p[1] - 0.012 * k);
        }
      }
    }

    // nhãn cơ
    if (labels.length) {
      ctx.font = '10.5px system-ui';
      for (const { m, r, side } of labels) {
        const act = m.central ? st.act.C[m.id] : st.act[near][m.id];
        const dir = side * (st.s >= 0 ? 1 : -1);
        const tx = r.mid[0] + dir * (r.w + 0.05 * k), ly = r.mid[1];
        ctx.strokeStyle = 'rgba(255,170,120,0.35)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(r.mid[0], r.mid[1]); ctx.lineTo(tx, ly); ctx.stroke();
        ctx.fillStyle = `hsla(${10 + 40 * act},100%,${62 + 20 * act}%,0.95)`;
        ctx.textAlign = dir > 0 ? 'left' : 'right';
        ctx.fillText(`${m.name} ${(act * 100).toFixed(0)}%`, tx + (dir > 0 ? 3 : -3), ly + 3);
      }
      ctx.textAlign = 'left';
    }

    // phản lực đất
    for (const side of ['R', 'L', 'back']) {
      const g = D.grf[side];
      if (g.F[1] < 0.05 * Sim.M * Sim.G0) continue;
      const sc = 0.00042 * (70 / Sim.M) * Sim.S; // độ dài mũi tên theo trọng lượng cơ thể
      const a = map(g.cop), b = map([g.cop[0] + g.F[0] * sc, g.cop[1] + g.F[1] * sc]);
      ctx.strokeStyle = 'rgba(255,220,80,0.9)'; ctx.fillStyle = 'rgba(255,220,80,0.9)'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      ctx.beginPath();
      ctx.moveTo(b[0], b[1]);
      ctx.lineTo(b[0] - 10 * Math.cos(ang - 0.4), b[1] - 10 * Math.sin(ang - 0.4));
      ctx.lineTo(b[0] - 10 * Math.cos(ang + 0.4), b[1] - 10 * Math.sin(ang + 0.4));
      ctx.fill();
      if (showLabel || part.grf) { ctx.font = '11px system-ui'; ctx.fillText(`${(g.F[1]).toFixed(0)} N`, b[0] + 6, b[1]); }
    }
    // trọng tâm
    const c = map(D.com);
    ctx.strokeStyle = 'rgba(255,90,220,0.95)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(c[0], c[1], 7, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(c[0] - 11, c[1]); ctx.lineTo(c[0] + 11, c[1]); ctx.moveTo(c[0], c[1] - 11); ctx.lineTo(c[0], c[1] + 11); ctx.stroke();
    ctx.setLineDash([4, 5]); ctx.strokeStyle = 'rgba(255,90,220,0.35)';
    ctx.beginPath(); ctx.moveTo(c[0], c[1]); ctx.lineTo(c[0], groundY); ctx.stroke(); ctx.setLineDash([]);
    if (showLabel) { ctx.fillStyle = 'rgba(255,140,230,0.9)'; ctx.font = '11px system-ui'; ctx.fillText('Trọng tâm', c[0] + 12, c[1] - 6); }

    // cổ: vòng khớp khi xem Đầu – cổ
    if (partJoint('neck')) {
      const p = map(Kw.neck), load = Math.min(1, Math.abs(D.M.neck || 0) / Sim.MMAX.neck), hue = 130 - 130 * load;
      ctx.strokeStyle = `hsla(${hue},100%,60%,0.9)`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p[0], p[1], (0.018 + 0.012 * load) * k, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(190,255,210,0.9)'; ctx.font = '11px system-ui';
      ctx.fillText(`Cổ ${(st.A.neck || 0).toFixed(0)}°`, p[0] + 0.035 * k, p[1] - 0.012 * k);
    }
    Sim.xrayHighlight(ctx, W, H, st);

    // điểm bấm chọn bộ phận (toạ độ màn hình)
    const anchors = [];
    for (const id in Sim.PARTS) if (Sim.PARTS[id].focus) anchors.push({ id, p: map(Sim.PARTS[id].focus(Kw, near)) });

    if (st.detail) {
      ctx.fillStyle = 'rgba(120,200,255,0.55)'; ctx.font = '11px ui-monospace, monospace';
      ctx.fillText('XR · SAGITTAL · ' + (near === 'R' ? 'NHÌN TỪ BÊN PHẢI' : 'NHÌN TỪ BÊN TRÁI'), 12, 18);
    }
    return anchors;
  };
})();
