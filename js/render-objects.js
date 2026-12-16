/* =====================================================================
 * render-objects.js – Vẽ Quả bóng, Con chó, Xe ô tô
 *  - Sim.drawObjectModel: hình trong hộp (màn hình Model)
 *  - Sim.renderXrayObject: X-quang / sơ đồ lực (màn hình Tham số)
 * Chỉ vẽ, không đổi trạng thái mô phỏng.
 * ===================================================================== */
(function () {
  const Sim = window.Sim;
  const capsule = (...a) => Sim.capsule(...a);
  const TAU = 2 * Math.PI;

  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(Math.min(255, v * f)));
    return `rgb(${c[0]},${c[1]},${c[2]})`;
  }
  // mũi tên từ a đến b (toạ độ màn hình)
  function arrow(ctx, a, b, color, lw = 2.5) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    if (dx * dx + dy * dy < 4) return;
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    const ang = Math.atan2(dy, dx), hl = 6 + lw * 1.6;
    ctx.beginPath();
    ctx.moveTo(b[0], b[1]);
    ctx.lineTo(b[0] - hl * Math.cos(ang - 0.42), b[1] - hl * Math.sin(ang - 0.42));
    ctx.lineTo(b[0] - hl * Math.cos(ang + 0.42), b[1] - hl * Math.sin(ang + 0.42));
    ctx.fill();
  }
  Sim.arrow = arrow;
  const label = (ctx, text, p, color, dx = 6, dy = -4) => { ctx.fillStyle = color; ctx.font = '11px system-ui'; ctx.fillText(text, p[0] + dx, p[1] + dy); };

  // ================================================================
  // QUẢ BÓNG
  // ================================================================
  function ballGraphic(ctx, c, R, ang) {
    const gr = ctx.createRadialGradient(c[0] - R * 0.35, c[1] - R * 0.35, R * 0.1, c[0], c[1], R);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#c9cfd6');
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.arc(c[0], c[1], R, 0, TAU); ctx.fill();
    // mảng ngũ giác xoay theo góc quay (màn hình: y xuống nên đảo dấu)
    ctx.save();
    ctx.beginPath(); ctx.arc(c[0], c[1], R, 0, TAU); ctx.clip();
    ctx.fillStyle = '#20252c';
    const pent = (x, y, s, a0) => {
      ctx.beginPath();
      for (let i = 0; i < 5; i++) { const a = a0 + (i * TAU) / 5; ctx[i ? 'lineTo' : 'moveTo'](x + s * Math.cos(a), y + s * Math.sin(a)); }
      ctx.closePath(); ctx.fill();
    };
    pent(c[0], c[1], R * 0.3, -ang);
    for (let i = 0; i < 5; i++) {
      const a = -ang + (i * TAU) / 5 + Math.PI / 5;
      pent(c[0] + Math.cos(a) * R * 0.86, c[1] + Math.sin(a) * R * 0.86, R * 0.3, a + Math.PI);
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(40,45,55,0.6)'; ctx.lineWidth = Math.max(1, R * 0.05);
    ctx.beginPath(); ctx.arc(c[0], c[1], R, 0, TAU); ctx.stroke();
  }

  // ================================================================
  // XE Ô TÔ – hình dạng thân xe (x theo trục xe, y = độ cao so với mặt đường khi đứng yên)
  // ================================================================
  const CAR_Y0 = 0.53; // độ cao trọng tâm khi đứng yên
  const PROF = [[-2.05, 0.32], [-2.06, 0.8], [-1.98, 0.98], [-1.62, 1.42], [-0.05, 1.46], [0.68, 1.02], [1.58, 0.88], [1.75, 0.66], [1.74, 0.34], [1.3, 0.3],
    [1.0, 0.62], [0.7, 0.3], [-1.15, 0.3], [-1.45, 0.62], [-1.75, 0.3]];
  const WIN = [[[-1.86, 1.02], [-1.52, 1.37], [-0.86, 1.39], [-0.86, 1.02]], [[-0.76, 1.02], [-0.76, 1.39], [-0.1, 1.41], [0.55, 1.02]]];
  const carPt = (o, x, yg) => Sim.carPoint(o, x, yg - CAR_Y0);
  function wheelGraphic(ctx, c, R, phi, xray, alpha = 1) {
    if (!xray) {
      ctx.fillStyle = '#16181c'; ctx.beginPath(); ctx.arc(c[0], c[1], R, 0, TAU); ctx.fill();
      ctx.fillStyle = '#aeb6bf'; ctx.beginPath(); ctx.arc(c[0], c[1], R * 0.58, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#5d646d';
    } else {
      ctx.strokeStyle = `rgba(215,240,255,${0.8 * alpha})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(c[0], c[1], R, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.arc(c[0], c[1], R * 0.58, 0, TAU); ctx.stroke();
      ctx.fillStyle = `rgba(150,195,235,${0.18 * alpha})`; ctx.beginPath(); ctx.arc(c[0], c[1], R, 0, TAU); ctx.fill();
      ctx.strokeStyle = `rgba(215,240,255,${0.7 * alpha})`;
    }
    ctx.lineWidth = Math.max(1.5, R * 0.1);
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = phi + (i * TAU) / 5;
      ctx.moveTo(c[0] + Math.cos(a) * R * 0.12, c[1] + Math.sin(a) * R * 0.12);
      ctx.lineTo(c[0] + Math.cos(a) * R * 0.55, c[1] + Math.sin(a) * R * 0.55);
    }
    ctx.stroke();
  }
  function polyPath(ctx, pts) {
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
  }

  // ================================================================
  // CON CHÓ – hình dáng (khung thân: x về phía đầu, y lên, gốc tại tâm thân)
  // ================================================================
  const DOG_BODY = [[0.34, 0.1], [0.2, 0.145], [0.0, 0.115], [-0.2, 0.125], [-0.33, 0.1], [-0.38, 0.0], [-0.31, -0.1], [-0.16, -0.075], [0.05, -0.12],
    [0.22, -0.165], [0.36, -0.07], [0.39, 0.04]];
  const DOG_COL = { fur: '#c98f4e', dark: '#8a5a2b', nose: '#1d1612', collar: '#d33b3b', tongue: '#e8737c' };
  function drawDogFigure(ctx, o, toScr, k, opts = {}) {
    const P = o.P, D = Sim.OBJ.dog;
    const M = (p) => toScr(...D.toWorld(o, p));
    const near = o.s >= 0 ? 'R' : 'L', far = near === 'R' ? 'L' : 'R';
    const fill = (f) => (opts.mono ? opts.mono : shade(DOG_COL.fur, f));
    const leg = (l, f) => {
      const L = P.legs[l], hind = l[1] === 'H';
      ctx.fillStyle = fill(f);
      capsule(ctx, M(L.base), M(L.mid), (hind ? 0.065 : 0.048) * k, (hind ? 0.034 : 0.03) * k); ctx.fill();
      capsule(ctx, M(L.mid), M(L.low), (hind ? 0.03 : 0.028) * k, 0.019 * k); ctx.fill();
      capsule(ctx, M(L.low), M(L.paw), 0.019 * k, 0.022 * k); ctx.fill();
      ctx.fillStyle = opts.mono || shade(DOG_COL.dark, f);
      const p = M(L.paw);
      ctx.beginPath(); ctx.ellipse(p[0], p[1] - 0.01 * k, 0.034 * k, 0.018 * k, 0, 0, TAU); ctx.fill();
    };
    leg(far + 'F', 0.62); leg(far + 'H', 0.62);
    // đuôi
    ctx.fillStyle = fill(0.95);
    for (let i = 0; i < 4; i++) { capsule(ctx, M(P.tail[i]), M(P.tail[i + 1]), (0.026 - i * 0.004) * k, (0.022 - i * 0.004) * k); ctx.fill(); }
    // thân
    Sim.smoothPoly(ctx, DOG_BODY.map(([x, y]) => M(Sim.dogBodyPt(P, x, y))));
    ctx.fillStyle = fill(1); ctx.fill();
    // cổ + vòng cổ
    capsule(ctx, M(P.neck0), M(P.atlas), 0.075 * k, 0.05 * k); ctx.fill();
    if (!opts.mono) {
      const a = M(P.neck0), b = M(P.atlas), c = [a[0] + (b[0] - a[0]) * 0.6, a[1] + (b[1] - a[1]) * 0.6];
      ctx.strokeStyle = DOG_COL.collar; ctx.lineWidth = 0.022 * k;
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0]) + Math.PI / 2;
      ctx.beginPath(); ctx.moveTo(c[0] + Math.cos(ang) * 0.055 * k, c[1] + Math.sin(ang) * 0.055 * k); ctx.lineTo(c[0] - Math.cos(ang) * 0.055 * k, c[1] - Math.sin(ang) * 0.055 * k); ctx.stroke();
    }
    // đầu (khung đầu: f về mõm, u lên)
    const hp = (f, u) => { const c = Math.cos(P.headAng), s = Math.sin(P.headAng); return M([P.head[0] + c * f - s * u, P.head[1] + s * f + c * u]); };
    const sx = o.s >= 0 ? 1 : -1;
    const rotS = -P.headAng * sx; // góc xoay trên màn hình
    const hc = hp(0, 0);
    ctx.fillStyle = fill(1.02);
    ctx.beginPath(); ctx.ellipse(hc[0], hc[1], 0.08 * k, 0.065 * k, rotS, 0, TAU); ctx.fill();
    capsule(ctx, hp(0.04, -0.01), hp(0.155, -0.03), 0.04 * k, 0.027 * k); ctx.fill();
    // hàm dưới mở khi thở hổn hển
    const mo = P.mouth;
    capsule(ctx, hp(0.03, -0.04), hp(0.13, -0.05 - 0.04 * mo), 0.022 * k, 0.017 * k); ctx.fill();
    if (opts.mono) return;
    if (mo > 0.3) { ctx.fillStyle = DOG_COL.tongue; capsule(ctx, hp(0.08, -0.045), hp(0.12, -0.07 - 0.05 * mo), 0.013 * k, 0.012 * k); ctx.fill(); }
    ctx.fillStyle = DOG_COL.nose; const ns = hp(0.168, -0.022); ctx.beginPath(); ctx.arc(ns[0], ns[1], 0.017 * k, 0, TAU); ctx.fill();
    const ey = hp(0.045, 0.022); ctx.beginPath(); ctx.arc(ey[0], ey[1], 0.011 * k, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ey[0] + 0.003 * k * sx, ey[1] - 0.003 * k, 0.0035 * k, 0, TAU); ctx.fill();
    // tai cụp
    ctx.fillStyle = shade(DOG_COL.dark, 1.05);
    const ea = hp(-0.025, 0.035), eb = hp(-0.04, -0.05);
    capsule(ctx, ea, eb, 0.028 * k, 0.034 * k); ctx.fill();
    leg(near + 'H', 1.05); leg(near + 'F', 1.05);
  }

  // ================================================================
  // Màn hình Model
  // ================================================================
  Sim.drawObjectModel = function (ctx, st, map, k0) {
    const o = st.obj;
    if (st.model === 'ball') {
      const c = map([o.x, o.y]);
      ballGraphic(ctx, c, Sim.BALL.r * k0, o.ang);
    } else if (st.model === 'car') {
      const P = (x, yg) => map(carPt(o, x, yg));
      // thân xe
      polyPath(ctx, PROF.map(([x, y]) => P(x, y)));
      const bg = ctx.createLinearGradient(0, P(0, 1.45)[1], 0, P(0, 0.3)[1]);
      bg.addColorStop(0, '#e2554f'); bg.addColorStop(1, '#8e2622');
      ctx.fillStyle = bg; ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = 'rgba(160,205,235,0.85)';
      for (const w of WIN) { polyPath(ctx, w.map(([x, y]) => P(x, y))); ctx.fill(); }
      // đường gân, tay nắm cửa, cản
      ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); const d0 = P(-0.81, 1.0), d1 = P(-0.81, 0.36); ctx.moveTo(d0[0], d0[1]); ctx.lineTo(d1[0], d1[1]);
      const d2 = P(0.62, 0.98), d3 = P(0.6, 0.4); ctx.moveTo(d2[0], d2[1]); ctx.lineTo(d3[0], d3[1]); ctx.stroke();
      ctx.fillStyle = '#2a2d33';
      polyPath(ctx, [P(1.74, 0.34), P(1.76, 0.52), P(1.5, 0.52), P(1.5, 0.34)]); ctx.fill();
      polyPath(ctx, [P(-2.06, 0.32), P(-2.07, 0.52), P(-1.8, 0.52), P(-1.8, 0.32)]); ctx.fill();
      // đèn: pha trước, hậu (sáng khi phanh), đèn lùi
      ctx.fillStyle = '#fff6c8'; polyPath(ctx, [P(1.72, 0.66), P(1.6, 0.8), P(1.45, 0.8), P(1.5, 0.66)]); ctx.fill();
      const braking = o.brake > 0 && Math.abs(o.vx) > 0.05;
      ctx.fillStyle = braking ? '#ff2a2a' : '#8a1d1d';
      if (braking) { ctx.shadowColor = '#ff2a2a'; ctx.shadowBlur = 16; }
      polyPath(ctx, [P(-2.06, 0.8), P(-2.0, 0.96), P(-1.9, 0.96), P(-1.93, 0.8)]); ctx.fill();
      ctx.shadowBlur = 0;
      if (o.u < 0) { ctx.fillStyle = '#ffffff'; ctx.shadowColor = '#fff'; ctx.shadowBlur = 12; polyPath(ctx, [P(-2.06, 0.62), P(-2.06, 0.72), P(-1.98, 0.72), P(-1.98, 0.62)]); ctx.fill(); ctx.shadowBlur = 0; }
      // hốc bánh + bánh
      for (const W of [o.wf, o.wr]) wheelGraphic(ctx, map(W.c), Sim.CAR.r * k0, W.phi, false);
      // khói lốp khi trượt / quay khan
      for (const W of [o.wf, o.wr]) if (W.slip && W.contact) {
        const c = map([W.c[0], 0.05]);
        ctx.fillStyle = 'rgba(220,220,220,0.25)';
        for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(c[0] - Math.sign(o.vx || 1) * (8 + i * 9), c[1] - i * 5, 6 + i * 4, 0, TAU); ctx.fill(); }
      }
    } else if (st.model === 'dog' && o.P) {
      drawDogFigure(ctx, o, (x, y) => map([x, y]), k0);
      if (o.slip > 0.05 && o.supported) { // vệt trượt
        ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 1.5;
        for (const l of Sim.DOG_LEGS) if (o.P.legs[l].w > 0.3) {
          const p = map(Sim.OBJ.dog.toWorld(o, o.P.legs[l].paw));
          ctx.beginPath(); ctx.moveTo(p[0] - 14, p[1] + 2); ctx.lineTo(p[0] + 14, p[1] + 2); ctx.stroke();
        }
      }
    }
  };

  // ================================================================
  // Màn hình Tham số
  // ================================================================
  Sim.renderXrayObject = function (ctx, W, H, st) {
    const o = st.obj, B = Sim.BOX, part = st.part;
    const showText = st.detail || part !== 'whole';
    const anchors = [];
    let F;
    if (st.model === 'ball') {
      const kp0 = Math.min((W * 0.92) / (2 * B.halfW), (H * 0.82) / B.height);
      F = Sim.xrayFrame(W, H, st, kp0, H * 0.92, 0);
    } else if (st.model === 'car') {
      const kp0 = Math.min(W / 5.6, H / 2.3);
      F = Sim.xrayFrame(W, H, st, kp0, H - 0.14 * kp0 + st.camY * kp0, st.camX);
    } else {
      const kp0 = Math.min(H / 1.05, W / 2.1);
      F = Sim.xrayFrame(W, H, st, kp0, H - 0.08 * kp0 + st.camY * kp0, st.camX);
    }
    const { toScr, kp } = F;
    const map = (p) => toScr(p[0], p[1]);
    Sim.xrayBackground(ctx, W, H, F);
    ctx.lineCap = 'round';

    if (st.model === 'ball') {
      const R = Sim.BALL.r, m = Sim.BALL.m;
      // vách hộp
      ctx.strokeStyle = 'rgba(120,200,255,0.3)'; ctx.lineWidth = 1.5;
      const a = toScr(-B.halfW, 0), b = toScr(B.halfW, B.height);
      ctx.strokeRect(a[0], b[1], b[0] - a[0], a[1] - b[1]);
      // vết quỹ đạo
      const tr = o.trail, n = tr.length / 2;
      for (let i = 0; i < n; i += 2) {
        const p = toScr(tr[2 * i], tr[2 * i + 1]);
        ctx.fillStyle = `rgba(120,220,255,${0.08 + 0.5 * (i / n)})`;
        ctx.beginPath(); ctx.arc(p[0], p[1], 1.8, 0, TAU); ctx.fill();
      }
      const c = toScr(o.x, o.y), Rp = Math.max(4, R * kp);
      // mặt cắt bóng: vỏ, ruột, vạch quay
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(150,195,235,0.25)'; ctx.beginPath(); ctx.arc(c[0], c[1], Rp, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(215,240,255,0.9)'; ctx.lineWidth = Math.max(1.5, Rp * 0.08); ctx.beginPath(); ctx.arc(c[0], c[1], Rp, 0, TAU); ctx.stroke();
      ctx.strokeStyle = 'rgba(215,240,255,0.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(c[0], c[1], Rp * 0.86, 0, TAU); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,200,120,0.85)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(c[0], c[1]); ctx.lineTo(c[0] + Math.cos(-o.ang) * Rp, c[1] + Math.sin(-o.ang) * Rp); ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
      // vector: vận tốc, trọng lực, phản lực, ma sát, cản không khí (độ dài theo trọng lượng trên Trái Đất)
      const fs = 0.45 / (m * Sim.G0); // m / N
      const vec = (p0, fx, fy, col, name, maxL = 1.4) => {
        const L = Math.sqrt(fx * fx + fy * fy) * fs;
        if (L < 0.03) return;
        const kk = L > maxL ? maxL / L : 1;
        const p1 = toScr(p0[0] + fx * fs * kk, p0[1] + fy * fs * kk);
        arrow(ctx, toScr(p0[0], p0[1]), p1, col, 2.5);
        if (showText) label(ctx, name, p1, col);
      };
      if (Sim.G > 0) vec([o.x, o.y], 0, -m * Sim.G, 'rgba(255,90,220,0.95)', `P = ${(m * Sim.G).toFixed(1)} N`);
      if (o.contact) {
        vec([o.x, o.y - R], 0, o.F.N, 'rgba(255,220,80,0.95)', `N = ${o.F.N.toFixed(1)} N`);
        if (Math.abs(o.F.fr) > 0.02) vec([o.x, o.y - R], o.F.fr, 0, 'rgba(120,255,140,0.95)', `ma sát ${o.F.fr.toFixed(2)} N`);
      }
      vec([o.x, o.y], o.F.drag[0], o.F.drag[1], 'rgba(110,160,255,0.95)', 'cản không khí');
      const vs = 0.12; // m / (m/s)
      const v1 = toScr(o.x + o.vx * vs, o.y + o.vy * vs);
      if (o.vx * o.vx + o.vy * o.vy > 0.01) { arrow(ctx, c, v1, 'rgba(90,230,255,0.9)', 2); if (showText) label(ctx, 'v', v1, 'rgba(90,230,255,0.9)'); }
      anchors.push({ id: 'motion', p: c }, { id: 'contact', p: toScr(o.x, Math.max(0, o.y - R)) });
    } else if (st.model === 'car') {
      drawCarXray(ctx, o, toScr, kp, st, showText, anchors);
    } else if (st.model === 'dog' && o.P) {
      drawDogXray(ctx, o, toScr, kp, st, showText, anchors);
    }
    // trọng tâm
    const cm = map(Sim.OBJ[st.model].com(o));
    ctx.strokeStyle = 'rgba(255,90,220,0.95)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(cm[0], cm[1], 7, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cm[0] - 11, cm[1]); ctx.lineTo(cm[0] + 11, cm[1]); ctx.moveTo(cm[0], cm[1] - 11); ctx.lineTo(cm[0], cm[1] + 11); ctx.stroke();
    Sim.xrayHighlight(ctx, W, H, st);
    if (st.detail) {
      ctx.fillStyle = 'rgba(120,200,255,0.55)'; ctx.font = '11px ui-monospace, monospace';
      ctx.fillText(`XR · ${Sim.OBJ[st.model].name.toUpperCase()} · g = ${Sim.G.toFixed(2)} m/s²`, 12, 18);
    }
    return anchors;
  };

  function drawCarXray(ctx, o, toScr, kp, st, showText, anchors) {
    const C = Sim.CAR, P = (x, yg) => toScr(...carPt(o, x, yg)), m = C.m;
    const hl = (id) => (st.part === id ? 1 : st.part === 'whole' ? 0.75 : 0.35);
    ctx.globalCompositeOperation = 'lighter';
    // thân xe
    polyPath(ctx, PROF.map(([x, y]) => P(x, y)));
    ctx.fillStyle = `rgba(150,195,235,${0.1 * hl('body')})`; ctx.fill();
    ctx.strokeStyle = `rgba(160,215,255,${0.75 * hl('body')})`; ctx.lineWidth = 1.6; ctx.stroke();
    for (const w of WIN) { polyPath(ctx, w.map(([x, y]) => P(x, y))); ctx.strokeStyle = `rgba(160,215,255,${0.35 * hl('body')})`; ctx.stroke(); }
    // sàn xe, ghế
    ctx.strokeStyle = `rgba(160,215,255,${0.4 * hl('body')})`; ctx.lineWidth = 2;
    ctx.beginPath(); let a = P(-1.75, 0.36), b = P(0.75, 0.36); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    for (const sx of [-1.35, -0.35]) { polyPath(ctx, [P(sx, 0.4), P(sx + 0.45, 0.4), P(sx + 0.45, 0.55), P(sx + 0.08, 0.6), P(sx - 0.05, 1.15), P(sx - 0.15, 1.12)]); ctx.stroke(); }
    // động cơ + hộp số + bán trục (dẫn động cầu trước)
    const ea = hl('engine');
    polyPath(ctx, [P(0.85, 0.42), P(1.5, 0.42), P(1.5, 0.84), P(0.85, 0.84)]);
    ctx.fillStyle = `rgba(255,170,90,${(0.12 + 0.35 * Math.abs(o.u)) * ea})`; ctx.fill();
    ctx.strokeStyle = `rgba(255,200,140,${0.8 * ea})`; ctx.lineWidth = 1.5; ctx.stroke();
    for (let i = 0; i < 4; i++) { const c = P(0.95 + i * 0.15, 0.72); ctx.beginPath(); ctx.arc(c[0], c[1], 0.045 * kp, 0, TAU); ctx.stroke(); } // xi-lanh
    ctx.beginPath(); a = P(1.0, 0.45); b = toScr(...o.wf.c); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineWidth = 3; ctx.stroke();
    // hệ treo: lò xo (màu theo tải), giảm chấn
    for (const [Wh, front, id] of [[o.wf, true, 'suspF'], [o.wr, false, 'suspR']]) {
      const top = toScr(...Sim.carPoint(o, front ? C.a : -C.b, -C.dz)), bot = toScr(...Wh.c);
      const share = (m * Sim.G0 * (front ? C.b : C.a)) / (C.a + C.b);
      const load = Math.min(1, Wh.N / (1.8 * share));
      const hue = 130 - 130 * load, al = hl(id);
      ctx.strokeStyle = `hsla(${hue},100%,60%,${0.95 * al})`; ctx.lineWidth = 2;
      const nz = 8, dx = bot[0] - top[0], dy = bot[1] - top[1], L = Math.sqrt(dx * dx + dy * dy) || 1, nx = -dy / L, ny = dx / L, wz = 0.07 * kp;
      ctx.beginPath(); ctx.moveTo(top[0], top[1]);
      for (let i = 1; i < nz * 2; i++) { const t = i / (nz * 2), s = i % 2 ? 1 : -1; ctx.lineTo(top[0] + dx * t + nx * wz * s, top[1] + dy * t + ny * wz * s); }
      ctx.lineTo(bot[0], bot[1]); ctx.stroke();
      ctx.strokeStyle = `rgba(215,240,255,${0.6 * al})`; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(top[0] + dx * 0.15, top[1] + dy * 0.15); ctx.lineTo(top[0] + dx * 0.6, top[1] + dy * 0.6); ctx.stroke();
      anchors.push({ id, p: [(top[0] + bot[0]) / 2, (top[1] + bot[1]) / 2] });
    }
    // bánh xe
    for (const [Wh, id] of [[o.wf, 'wheelF'], [o.wr, 'wheelR']]) {
      wheelGraphic(ctx, toScr(...Wh.c), C.r * kp, Wh.phi, true, hl(id));
      anchors.push({ id, p: toScr(...Wh.c) });
    }
    ctx.globalCompositeOperation = 'source-over';
    // lực: phản lực đường (vàng), lực dọc (xanh lá: kéo / đỏ: phanh), cản gió (xanh dương), trọng lực (hồng)
    const fs = 1.0 / (m * Sim.G0); // m / N: trọng lượng xe trên Trái Đất = 1 m
    for (const Wh of [o.wf, o.wr]) {
      if (!Wh.contact) continue;
      const g0 = [Wh.c[0], 0];
      const p1 = toScr(g0[0], Wh.N * fs * 1.6);
      arrow(ctx, toScr(...g0), p1, 'rgba(255,220,80,0.95)', 3);
      if (showText) label(ctx, `${Wh.N.toFixed(0)} N`, p1, 'rgba(255,220,80,0.95)');
      if (Math.abs(Wh.Fx) > 5) {
        const col = Wh.Fx * Math.sign(o.vx || o.u || 1) > 0 ? 'rgba(120,255,140,0.95)' : 'rgba(255,110,90,0.95)';
        const p2 = toScr(g0[0] + Wh.Fx * fs * 1.6, 0.02);
        arrow(ctx, toScr(g0[0], 0.02), p2, col, 3);
        if (showText) label(ctx, `${Wh.Fx.toFixed(0)} N`, p2, col, 4, 14);
      }
      if (Wh.slip) { ctx.fillStyle = 'rgba(255,150,60,0.9)'; const p = toScr(...g0); for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(p[0] + (Math.random() - 0.5) * 20, p[1] - Math.random() * 8, 1.5, 0, TAU); ctx.fill(); } }
    }
    if (Sim.G > 0) { const c = toScr(o.x, o.y), p1 = toScr(o.x, o.y - m * Sim.G * fs * 1.6); arrow(ctx, c, p1, 'rgba(255,90,220,0.85)', 2.5); if (showText) label(ctx, `P = ${(m * Sim.G).toFixed(0)} N`, p1, 'rgba(255,90,220,0.9)'); }
    if (Math.abs(o.F.drag) > 2) {
      const nose = Sim.carPoint(o, o.vx > 0 ? C.front : -C.rear, 0.2), p1 = [nose[0] - o.F.drag * fs * 6, nose[1]];
      arrow(ctx, toScr(...nose), toScr(...p1), 'rgba(110,160,255,0.95)', 2.5);
      if (showText) label(ctx, `cản gió ${Math.abs(o.F.drag).toFixed(0)} N (×6)`, toScr(...p1), 'rgba(110,160,255,0.95)');
    }
    if (Math.abs(o.vx) > 0.05) {
      const r0 = Sim.carPoint(o, -0.4, 1.1), p1 = [r0[0] + o.vx * 0.25, r0[1]];
      arrow(ctx, toScr(...r0), toScr(...p1), 'rgba(90,230,255,0.9)', 2);
      if (showText) label(ctx, `${(o.vx * 3.6).toFixed(1)} km/h`, toScr(...p1), 'rgba(90,230,255,0.9)');
    }
    anchors.push({ id: 'body', p: toScr(...Sim.carPoint(o, -0.6, 0.6)) }, { id: 'engine', p: toScr(...Sim.carPoint(o, 1.15, 0.1)) });
  }

  function drawDogXray(ctx, o, toScr, kp, st, showText, anchors) {
    const P = o.P, D = Sim.OBJ.dog, DOG = Sim.DOG;
    const M = (p) => toScr(...D.toWorld(o, p));
    const BP = (x, y) => M(Sim.dogBodyPt(P, x, y));
    const near = o.s >= 0 ? 'R' : 'L', far = near === 'R' ? 'L' : 'R';
    const k = kp;
    // bóng mô mềm
    ctx.save(); ctx.globalAlpha = 0.11;
    drawDogFigure(ctx, o, toScr, k, { mono: 'rgb(120,170,230)' });
    ctx.restore();
    ctx.globalCompositeOperation = 'lighter';
    const boneCol = (dim) => `rgba(150,195,235,${0.3 * dim})`;
    const bone = (a, b, w, dim) => {
      ctx.fillStyle = boneCol(dim); capsule(ctx, a, b, w * k, w * k); ctx.fill();
      ctx.strokeStyle = `rgba(215,240,255,${0.5 * dim})`; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(a[0], a[1], w * 1.5 * k, 0, TAU); ctx.stroke();
    };
    const muscle = (a, b, off, w, act, dim) => {
      const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.sqrt(dx * dx + dy * dy) || 1, nx = -dy / L * off * k, ny = dx / L * off * k;
      const ta = [a[0] + dx * 0.15 + nx, a[1] + dy * 0.15 + ny], tb = [a[0] + dx * 0.85 + nx, a[1] + dy * 0.85 + ny];
      const mx = (ta[0] + tb[0]) / 2, my = (ta[1] + tb[1]) / 2, ww = w * k * (0.85 + 0.3 * act);
      const hue = 8 + 42 * act;
      ctx.fillStyle = `hsla(${hue},100%,${30 + 32 * act}%,${(0.22 + 0.6 * act) * dim})`;
      if (act > 0.25 && dim > 0.8) { ctx.shadowColor = `hsla(${hue},100%,55%,0.9)`; ctx.shadowBlur = 14 * act; }
      ctx.beginPath(); ctx.moveTo(ta[0], ta[1]);
      ctx.quadraticCurveTo(mx + (-dy / L) * ww, my + (dx / L) * ww, tb[0], tb[1]);
      ctx.quadraticCurveTo(mx - (-dy / L) * ww, my - (dx / L) * ww, ta[0], ta[1]);
      ctx.fill(); ctx.shadowBlur = 0;
      return [mx, my];
    };
    const drawLeg = (l, dim) => {
      const L = P.legs[l], [j0, j1, j2] = Sim.dogLegJoints(l), hind = l[1] === 'H';
      const pts = [M(L.top), M(L.base), M(L.mid), M(L.low), M(L.paw)];
      const sgn = o.s >= 0 ? 1 : -1;
      const mids = [
        muscle(pts[0], pts[1], (hind ? 0.03 : -0.02) * sgn, hind ? 0.045 : 0.035, o.act[l][j0], dim),
        muscle(pts[1], pts[2], (hind ? 0.03 : -0.03) * sgn, hind ? 0.04 : 0.03, o.act[l][j1], dim),
        muscle(pts[2], pts[3], (hind ? -0.025 : 0.02) * sgn, 0.022, o.act[l][j2], dim),
      ];
      if (hind) bone(pts[0], pts[1], 0.018, dim); // xương chậu (cánh chậu)
      else { ctx.fillStyle = boneCol(dim * 0.8); Sim.smoothPoly(ctx, [pts[0], BP(DOG.S[0] - 0.12, 0.14), pts[1], BP(DOG.S[0] + 0.02, 0.1)]); ctx.fill(); } // xương bả vai
      bone(pts[1], pts[2], hind ? 0.012 : 0.011, dim);
      bone(pts[2], pts[3], 0.009, dim);
      bone(pts[3], pts[4], 0.007, dim);
      for (let i = -1; i <= 1; i++) { const p = pts[4]; ctx.fillStyle = boneCol(dim); ctx.beginPath(); ctx.arc(p[0] + i * 0.012 * k * sgn + 0.012 * k * sgn, p[1] - 0.006 * k, 0.007 * k, 0, TAU); ctx.fill(); }
      return mids;
    };
    drawLeg(far + 'H', 0.45); drawLeg(far + 'F', 0.45);
    // cột sống: cổ -> ngực -> thắt lưng -> cùng -> đuôi
    const spine = [];
    const nk = 7;
    for (let i = 0; i < nk; i++) { const t = i / nk; spine.push([P.atlas[0] + (P.neck0[0] - P.atlas[0]) * t, P.atlas[1] + (P.neck0[1] - P.atlas[1]) * t, 0.014]); }
    for (let i = 0; i <= 20; i++) { const bx = 0.29 - i * 0.031, by = 0.075 + 0.025 * Math.sin((i / 20) * Math.PI); const p = Sim.dogBodyPt(P, bx, by); spine.push([p[0], p[1], 0.017]); }
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const a = P.tail[i], b = P.tail[i + 1], t = j / 3; spine.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 0.011 - i * 0.002]); }
    ctx.fillStyle = 'rgba(160,205,240,0.38)';
    for (const [x, y, r] of spine) { const p = M([x, y]); ctx.beginPath(); ctx.arc(p[0], p[1], r * k, 0, TAU); ctx.fill(); }
    // xương sườn
    ctx.lineWidth = Math.max(1, 0.006 * k);
    for (let i = 0; i < 11; i++) {
      const bx = 0.25 - i * 0.032;
      const a = BP(bx, 0.07), c = BP(bx + 0.06, -0.02), b = BP(bx + 0.03 - i * 0.004, -0.15 + i * 0.008);
      ctx.strokeStyle = `rgba(160,205,240,${0.35 - i * 0.015})`;
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(c[0], c[1], b[0], b[1]); ctx.stroke();
    }
    // hộp sọ + hàm
    const hp = (f, u) => { const c = Math.cos(P.headAng), s = Math.sin(P.headAng); return M([P.head[0] + c * f - s * u, P.head[1] + s * f + c * u]); };
    ctx.fillStyle = 'rgba(150,195,235,0.22)'; ctx.strokeStyle = 'rgba(215,240,255,0.6)'; ctx.lineWidth = 1.5;
    Sim.smoothPoly(ctx, [hp(-0.06, 0.0), hp(-0.03, 0.05), hp(0.05, 0.045), hp(0.17, -0.005), hp(0.17, -0.035), hp(0.05, -0.03), hp(-0.04, -0.04)]); ctx.fill(); ctx.stroke();
    const j0 = hp(-0.02, -0.04), j1 = hp(0.15, -0.045 - 0.04 * P.mouth);
    ctx.beginPath(); ctx.moveTo(j0[0], j0[1]); ctx.lineTo(j1[0], j1[1]); ctx.lineWidth = 3; ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(1,6,12,0.7)'; const ey = hp(0.04, 0.02); ctx.beginPath(); ctx.arc(ey[0], ey[1], 0.016 * k, 0, TAU); ctx.fill();
    ctx.globalCompositeOperation = 'lighter';
    const nearMids = [drawLeg(near + 'H', 1), drawLeg(near + 'F', 1)];
    ctx.globalCompositeOperation = 'source-over';
    // khớp: vòng màu theo mô-men tải
    for (const [side, dim] of [[far, 0.45], [near, 1]]) for (const e of ['F', 'H']) {
      const l = side + e, L = P.legs[l], js = Sim.dogLegJoints(l), pts = [L.base, L.mid, L.low];
      const ang = D.jointAngles(o, l);
      for (let i = 0; i < 3; i++) {
        const load = Math.min(1, o.M[l][js[i]] / DOG.MMAX[js[i]]), hue = 130 - 130 * load, p = M(pts[i]);
        ctx.strokeStyle = `hsla(${hue},100%,60%,${0.9 * dim})`; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(p[0], p[1], (0.016 + 0.01 * load) * k, 0, TAU); ctx.stroke();
        if (showText && dim === 1 && (st.part === 'whole' || st.part === (e === 'F' ? 'fore' : 'hind'))) {
          ctx.fillStyle = 'rgba(190,255,210,0.9)'; ctx.font = '11px system-ui';
          ctx.fillText(`${{ shoulder: 'Vai', elbow: 'Khuỷu', carpus: 'Cổ tay', hip: 'Háng', stifle: 'Gối', hock: 'Gót' }[js[i]]} ${ang[js[i]].toFixed(0)}°`, p[0] + 0.03 * k, p[1] - 0.01 * k);
        }
      }
    }
    // nhãn cơ của chân đang xem
    if (showText && (st.part === 'fore' || st.part === 'hind')) {
      const e = st.part === 'fore' ? 'F' : 'H', mids = nearMids[e === 'H' ? 0 : 1], js = Sim.dogLegJoints(near + e);
      ctx.font = '10.5px system-ui';
      for (let i = 0; i < 3; i++) {
        const act = o.act[near + e][js[i]];
        ctx.fillStyle = `hsla(${10 + 40 * act},100%,${62 + 20 * act}%,0.95)`;
        ctx.textAlign = 'right';
        ctx.fillText(`${Sim.DOG_MUSCLES[js[i]]} ${(act * 100).toFixed(0)}%`, mids[i][0] - 0.05 * k, mids[i][1] + 3);
      }
      ctx.textAlign = 'left';
    }
    // phản lực đất
    const fs = 0.5 / (DOG.M * Sim.G0);
    for (const l of [...Sim.DOG_LEGS, 'rump']) {
      const F = o.grf[l];
      if (!F || F[1] < 0.03 * DOG.M * Sim.G0) continue;
      const base = l === 'rump' ? P.rump.p : P.legs[l].paw;
      const w0 = D.toWorld(o, [base[0], 0]);
      const p1 = toScr(w0[0] + o.s * F[0] * fs, F[1] * fs);
      arrow(ctx, toScr(w0[0], 0), p1, 'rgba(255,220,80,0.9)', 2.5);
      if (showText && st.part !== 'whole') label(ctx, `${F[1].toFixed(0)} N`, p1, 'rgba(255,220,80,0.9)');
    }
    // điểm chọn bộ phận
    for (const id of ['head', 'trunk', 'fore', 'hind', 'paw', 'tail']) anchors.push({ id, p: toScr(...D.focus(o, id)) });
  }
})();
