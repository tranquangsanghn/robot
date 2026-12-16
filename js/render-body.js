/* =====================================================================
 * render-body.js – Màn hình trái: người di chuyển trong một chiếc hộp
 * ===================================================================== */
(function () {
  const Sim = window.Sim;
  Sim.BOX = { halfW: 3.2, height: 2.6, back: 0.7, front: 1.32 };

  function capsule(ctx, a, b, ra, rb) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const l = Math.hypot(dx, dy) || 1e-6;
    const nx = -dy / l, ny = dx / l;
    const ang = Math.atan2(dy, dx);
    ctx.beginPath();
    ctx.moveTo(a[0] + nx * ra, a[1] + ny * ra);
    ctx.lineTo(b[0] + nx * rb, b[1] + ny * rb);
    ctx.arc(b[0], b[1], rb, ang + Math.PI / 2, ang - Math.PI / 2, true);
    ctx.lineTo(a[0] - nx * ra, a[1] - ny * ra);
    ctx.arc(a[0], a[1], ra, ang - Math.PI / 2, ang + Math.PI / 2, true);
    ctx.closePath();
  }
  Sim.capsule = capsule;

  function smoothPoly(ctx, pts) {
    const n = pts.length;
    ctx.beginPath();
    const mid = (i) => [(pts[i][0] + pts[(i + 1) % n][0]) / 2, (pts[i][1] + pts[(i + 1) % n][1]) / 2];
    let m = mid(n - 1);
    ctx.moveTo(m[0], m[1]);
    for (let i = 0; i < n; i++) {
      m = mid(i);
      ctx.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1]);
    }
    ctx.closePath();
  }
  Sim.smoothPoly = smoothPoly;

  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(Math.min(255, v * f)));
    return `rgb(${c[0]},${c[1]},${c[2]})`;
  }

  const COL = { skin: '#e2ad8c', shirt: '#3b7bd8', pants: '#2b3d58', shoe: '#1f2329', sole: '#d9d9d9', hair: '#2a1d16' };
  const BABY = { skin: '#f1c3a3', onesie: '#8fcbef', diaper: '#f4f1ea', hair: '#7a5538' };
  const lerp2 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

  // Vẽ thân người theo tư thế Kw (khung local, y từ sàn), map: local -> màn hình, k: px/m
  // opts.A: góc / trạng thái hành động (mặt, tã, nhịp thở) – có thì vẽ biểu cảm
  Sim.drawFigure = function (ctx, Kw, map, k, near, opts = {}) {
    const far = near === 'R' ? 'L' : 'R';
    const alpha = opts.alpha ?? 1;
    const A = opts.A || {};
    const baby = Sim.PROFILE.age < 1;
    ctx.save();
    ctx.globalAlpha = alpha;
    const kHead = k * Sim.S * (Sim.PROFILE.headScale || 1); // kích thước đầu
    k *= Sim.S; // độ dày chi theo cỡ người
    const P = (p) => map(p);
    const seg = (side, s, t, off) => P(Sim.segPoint(Kw, s, side, t, off));
    const Hp = (f, u) => P(Sim.headPoint(Kw, f, u)); // điểm trên đầu theo khung mặt
    const fat = baby ? 1.25 : 1; // tay chân bụ bẫm

    const limbArm = (side, f) => {
      const S = Kw[side];
      ctx.fillStyle = shade(baby ? BABY.skin : COL.skin, f);
      capsule(ctx, P(S.elbow), P(S.wrist), 0.034 * k * fat, 0.026 * k * fat); ctx.fill();
      capsule(ctx, P(S.wrist), P(S.hand), 0.026 * k * fat, 0.02 * k * fat); ctx.fill();
      if (baby) {
        capsule(ctx, P(Kw.shoulder), P(S.elbow), 0.048 * k * fat, 0.037 * k * fat); ctx.fill();
        ctx.fillStyle = shade(BABY.onesie, f); // tay áo ngắn
        capsule(ctx, P(Kw.shoulder), P(lerp2(Kw.shoulder, S.elbow, 0.45)), 0.056 * k * fat, 0.05 * k * fat); ctx.fill();
        return;
      }
      ctx.fillStyle = shade(COL.shirt, f);
      capsule(ctx, P(Kw.shoulder), P(S.elbow), 0.048 * k, 0.037 * k); ctx.fill();
    };
    const limbLeg = (side, f) => {
      const S = Kw[side];
      const up = (t, off) => seg(side, 'foot', t, off);
      if (baby) {
        ctx.fillStyle = shade(BABY.skin, f);
        capsule(ctx, P(S.knee), P(S.ankle), 0.052 * k * fat, 0.036 * k * fat); ctx.fill();
        capsule(ctx, P(Kw.hip), P(S.knee), 0.075 * k * fat, 0.054 * k * fat); ctx.fill();
        // bàn chân trần
        smoothPoly(ctx, [up(-0.02, 0.01), up(0.02, 0.075), up(0.4, 0.08), up(0.8, 0.055), up(1.02, 0.025), up(0.96, -0.008), up(0.4, -0.012)]);
        ctx.fill();
        // tã phủ gốc đùi
        ctx.fillStyle = shade(BABY.diaper, f);
        capsule(ctx, P(Kw.hip), P(lerp2(Kw.hip, S.knee, 0.32)), 0.1 * k * fat, 0.085 * k * fat); ctx.fill();
        return;
      }
      ctx.fillStyle = shade(COL.pants, f);
      capsule(ctx, P(S.knee), P(S.ankle), 0.052 * k, 0.036 * k); ctx.fill();
      capsule(ctx, P(Kw.hip), P(S.knee), 0.075 * k, 0.054 * k); ctx.fill();
      // giày
      ctx.fillStyle = shade(COL.shoe, f);
      smoothPoly(ctx, [up(-0.02, 0.0), up(0.0, 0.07), up(0.35, 0.085), up(0.75, 0.045), up(1.03, 0.012), up(0.98, -0.01), up(0.4, -0.012)]);
      ctx.fill();
      ctx.strokeStyle = shade(COL.sole, f * 0.8);
      ctx.lineWidth = Math.max(1, 0.012 * k);
      ctx.beginPath();
      const a = up(0.0, -0.006), b = up(0.98, -0.006);
      ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    };

    // phía xa (tối hơn) vẽ trước
    limbArm(far, 0.62);
    limbLeg(far, 0.62);

    // thân
    const T = (t, off) => seg(near, 'trunk', t, off);
    if (baby) {
      const br = 1 + 0.07 * (A.breath || 0); // ngực / bụng phồng theo nhịp thở
      ctx.fillStyle = BABY.onesie;
      smoothPoly(ctx, [T(-0.04, 0.07), T(0.25, 0.13 * br), T(0.6, 0.135 * br), T(0.8, 0.12), T(0.85, -0.115), T(0.55, -0.1), T(0.15, -0.115), T(-0.04, -0.075)]);
      ctx.fill();
      const poop = A.poop || 0;
      ctx.fillStyle = BABY.diaper;
      smoothPoly(ctx, [T(0.74, 0.125), T(0.98, 0.13), T(1.14, 0.04), T(1.12, -0.1 - 0.03 * poop), T(0.95, -0.14 - 0.05 * poop), T(0.76, -0.12)]);
      ctx.fill();
    } else {
      ctx.fillStyle = COL.shirt;
      smoothPoly(ctx, [T(-0.04, 0.06), T(0.25, 0.125), T(0.62, 0.095), T(0.8, 0.1), T(0.85, -0.11), T(0.55, -0.095), T(0.15, -0.115), T(-0.04, -0.07)]);
      ctx.fill();
      ctx.fillStyle = COL.pants;
      smoothPoly(ctx, [T(0.76, 0.105), T(0.98, 0.11), T(1.12, 0.03), T(1.1, -0.09), T(0.95, -0.125), T(0.78, -0.11)]);
      ctx.fill();
    }
    // cổ + đầu (vẽ theo khung mặt để xoay được khi nằm / gập cổ)
    const skin = baby ? BABY.skin : COL.skin;
    ctx.fillStyle = shade(skin, 0.92);
    capsule(ctx, P(Kw.shoulder), P(Kw.neck), 0.04 * k * fat, 0.038 * k * fat); ctx.fill();
    const hc = Hp(0, 0), hf = Hp(0.1, 0);
    const rot = Math.atan2(hf[1] - hc[1], hf[0] - hc[0]);
    const ell = (p, rx, ry, fill) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.ellipse(p[0], p[1], rx * kHead, ry * kHead, rot, 0, Math.PI * 2); ctx.fill(); };
    const arcPts = (cf, cu, rf, ru, a0, a1) => {
      const pts = [];
      for (let i = 0; i <= 12; i++) { const t = a0 + ((a1 - a0) * i) / 12; pts.push(Hp(cf + rf * Math.cos(t), cu + ru * Math.sin(t))); }
      return pts;
    };
    const fillPts = (pts, fill) => {
      ctx.fillStyle = fill; ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
      for (const q of pts) ctx.lineTo(q[0], q[1]);
      ctx.closePath(); ctx.fill();
    };
    if (!baby) {
      ell(hc, 0.095, 0.115, COL.skin);
      ell(Hp(0.09, -0.005), 0.022, 0.022, COL.skin);
      fillPts(arcPts(-0.012, 0.04, 0.1, 0.085, 0, Math.PI), COL.hair);
      ell(Hp(-0.06, 0.01), 0.045, 0.07, COL.hair);
      ell(Hp(0.055, 0.012), 0.009, 0.009, '#222');
    } else {
      drawBabyFace(ctx, Hp, hc, ell, arcPts, fillPts, kHead, A.face, Kw.toy ? P(Kw.toy) : null);
    }

    // phía gần
    limbLeg(near, 1.05);
    // vết ướt / bẩn trên tã (vẽ sau chân gần để không bị che)
    if (baby && A.wet > 0.01) {
      const c = T(1.0, 0.05);
      ctx.fillStyle = `rgba(240,195,40,${0.75 * A.wet})`;
      ctx.beginPath(); ctx.ellipse(c[0], c[1], (0.03 + 0.05 * A.wet) * k, (0.025 + 0.04 * A.wet) * k, 0, 0, Math.PI * 2); ctx.fill();
    }
    if (baby && A.poop > 0.01) {
      const c = T(1.02, -0.1);
      ctx.fillStyle = `rgba(140,95,40,${0.8 * A.poop})`;
      ctx.beginPath(); ctx.ellipse(c[0], c[1], (0.02 + 0.045 * A.poop) * k, (0.02 + 0.035 * A.poop) * k, 0, 0, Math.PI * 2); ctx.fill();
    }
    limbArm(near, 1.05);
    ctx.restore();
  };

  // Đầu & mặt em bé: mắt mở / nhắm, miệng (khóc, cười, mút), nước mắt, đỏ mặt, sóng âm khi khóc
  function drawBabyFace(ctx, Hp, hc, ell, arcPts, fillPts, kh, F, gaze) {
    F = F || {};
    ell(hc, 0.1, 0.105, BABY.skin);
    if (F.red > 0.01) ell(hc, 0.1, 0.105, `rgba(255,70,60,${0.28 * F.red})`); // đỏ mặt khi khóc / rặn
    ell(Hp(-0.012, -0.005), 0.022, 0.03, shade(BABY.skin, 0.88)); // tai
    fillPts(arcPts(-0.02, 0.045, 0.088, 0.065, 0.2 * Math.PI, Math.PI), 'rgba(122,85,56,0.75)'); // tóc tơ
    ell(Hp(0.103, -0.022), 0.014, 0.013, shade(BABY.skin, 0.97)); // mũi
    ell(Hp(0.06, -0.045), 0.024, 0.02, `rgba(255,120,120,${0.22 + 0.3 * (F.red || 0)})`); // má
    // mắt
    const eye = Hp(0.068, 0.005);
    const lw = Math.max(1, 0.006 * kh);
    ctx.strokeStyle = '#3a2418'; ctx.lineCap = 'round';
    if ((F.eyes || 0) > 0.5) {
      const a = Hp(0.05, 0.005 - 0.004 * F.eyes), b = Hp(0.084, 0.003), c = Hp(0.067, -0.004 * F.eyes);
      ctx.lineWidth = lw * 1.2;
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(c[0], c[1], b[0], b[1]); ctx.stroke();
    } else {
      const r = 0.013 * (1 - 0.6 * (F.eyes || 0));
      ell(eye, 0.013, r, '#fff');
      // con ngươi nhìn về phía đồ chơi (nếu có)
      let px = eye[0], py = eye[1];
      const fw = Hp(0.1, 0);
      let dx = fw[0] - hc[0], dy = fw[1] - hc[1];
      if (gaze) { dx = gaze[0] - eye[0]; dy = gaze[1] - eye[1]; }
      const l = Math.sqrt(dx * dx + dy * dy) || 1;
      px += (dx / l) * 0.004 * kh; py += (dy / l) * 0.004 * kh;
      ctx.fillStyle = '#2b1a12';
      ctx.beginPath(); ctx.arc(px, py, 0.009 * kh, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(px - 0.003 * kh, py - 0.003 * kh, 0.0025 * kh, 0, Math.PI * 2); ctx.fill();
    }
    if (F.brow > 0.01) { // lông mày chau
      const a = Hp(0.05, 0.03), b = Hp(0.082, 0.022 - 0.01 * F.brow);
      ctx.lineWidth = lw; ctx.strokeStyle = `rgba(90,60,40,${0.4 + 0.5 * F.brow})`;
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    }
    // miệng
    const m = Hp(0.088, -0.062);
    if (F.grimace > 0.3) { // mím môi khi rặn
      const a = Hp(0.07, -0.06), b = Hp(0.1, -0.064);
      ctx.lineWidth = lw * 1.3; ctx.strokeStyle = '#8a3b33';
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    } else if ((F.mouth || 0) > 0.2 || F.suck > 0) {
      const o = Math.max(F.mouth || 0, 0.15 + 0.1 * (F.suck || 0));
      ell(m, 0.01 + 0.012 * o, 0.006 + 0.022 * o, '#6b2424');
      if (o > 0.5) ell(Hp(0.088, -0.062 - 0.012 * o), 0.008 + 0.006 * o, 0.004 + 0.004 * o, '#d9696b'); // lưỡi
    } else {
      const a = Hp(0.072, -0.058), b = Hp(0.1, -0.058), c = Hp(0.086, -0.058 - 0.012 * (F.smile || 0));
      ctx.lineWidth = lw; ctx.strokeStyle = '#8a3b33';
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(c[0], c[1], b[0], b[1]); ctx.stroke();
    }
    // nước mắt rơi theo trọng lực (xuống dưới màn hình)
    if (F.tears > 0.01) {
      for (let i = 0; i < 2; i++) {
        const t = ((F.ph || 0) + i * 0.5) % 1;
        ctx.fillStyle = `rgba(150,210,255,${0.85 * (1 - t) * F.tears})`;
        ctx.beginPath(); ctx.ellipse(eye[0] - 0.01 * kh, eye[1] + (0.01 + 0.07 * t) * kh, 0.006 * kh, 0.009 * kh, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
    // sóng âm khi khóc
    if (F.sound > 0.05) {
      const fw = Hp(0.2, -0.062), dir = Math.atan2(fw[1] - m[1], fw[0] - m[0]);
      ctx.lineWidth = lw;
      for (let i = 0; i < 3; i++) {
        const t = ((F.ph || 0) + i / 3) % 1;
        ctx.strokeStyle = `rgba(255,240,200,${0.7 * (1 - t) * F.sound})`;
        ctx.beginPath(); ctx.arc(m[0], m[1], (0.04 + 0.12 * t) * kh, dir - 0.55, dir + 0.55); ctx.stroke();
      }
    }
    ctx.lineCap = 'butt';
  }

  // Đạo cụ quanh em bé: bình sữa, đồ chơi treo (chỉ vẽ ở màn hình Model)
  function drawProps(ctx, Kw, A, map, k) {
    if (A.bottle != null) {
      // núm ở miệng, thân bình hướng về phía hai bàn tay
      const mouth = Sim.headPoint(Kw, 0.1, -0.062);
      const hand = lerp2(lerp2(Kw.R.wrist, Kw.R.hand, 0.4), lerp2(Kw.L.wrist, Kw.L.hand, 0.4), 0.5);
      let dx = hand[0] - mouth[0], dy = hand[1] - mouth[1];
      const l = Math.sqrt(dx * dx + dy * dy) || 1;
      dx /= l; dy /= l;
      const at = (d) => [mouth[0] + dx * d, mouth[1] + dy * d];
      const nip = 0.025, len = 0.13, rad = 0.028; // kích thước bình sữa thật (m)
      ctx.fillStyle = '#e8b27a';
      capsule(ctx, map(at(0)), map(at(nip)), 0.006 * k, 0.011 * k); ctx.fill();
      ctx.fillStyle = '#ff8fb1';
      capsule(ctx, map(at(nip)), map(at(nip + 0.018)), rad * 1.05 * k, rad * 1.05 * k); ctx.fill();
      // sữa đọng ở phía núm (bình dốc ngược)
      const mEnd = nip + 0.018 + len * Math.max(0.02, A.bottle);
      ctx.fillStyle = '#fffaf0';
      capsule(ctx, map(at(nip + 0.018)), map(at(mEnd)), rad * 0.9 * k, rad * 0.9 * k); ctx.fill();
      ctx.fillStyle = 'rgba(215,235,255,0.25)'; ctx.strokeStyle = 'rgba(230,245,255,0.8)'; ctx.lineWidth = Math.max(1, 0.004 * k);
      capsule(ctx, map(at(nip + 0.018)), map(at(nip + 0.018 + len)), rad * k, rad * k); ctx.fill(); ctx.stroke();
    }
    if (Kw.toy) {
      const t = Kw.toy, c = map(t), top = map([t[0], t[1] + 0.8]);
      ctx.strokeStyle = 'rgba(220,230,240,0.6)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(top[0], top[1]); ctx.lineTo(c[0], c[1]); ctx.stroke();
      const r = 0.035 * k, colors = ['#ff6b6b', '#ffd93d', '#6bcB77', '#4d96ff'];
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = colors[i];
        ctx.beginPath(); ctx.moveTo(c[0], c[1]); ctx.arc(c[0], c[1], r, (i * Math.PI) / 2 + t[0] * 20, ((i + 1) * Math.PI) / 2 + t[0] * 20); ctx.fill();
      }
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(c[0], c[1], r, 0, Math.PI * 2); ctx.stroke();
    }
  }

  Sim.renderBody = function (ctx, W, H, st) {
    const B = Sim.BOX;
    const k0 = Math.min((W * 0.86) / (2 * B.halfW), (H * 0.62) / B.height);
    const yh = H * 0.34;
    const Y0 = H * 0.8;
    const D = (Y0 - yh) / k0; // chiều cao camera (m)
    const cx = W / 2;
    const proj = (x, y, q) => [cx + x * k0 * q, yh + D * k0 * q - y * k0 * q];

    // nền
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#1a2230'); bg.addColorStop(1, '#0e131b');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

    // camera phóng to quanh người khi nằm (người nằm rất thấp, nhất là em bé)
    const mapX = (x) => cx + x * k0;
    const fx = mapX(st.px + st.s * st.D.com[0]);
    const zoom = 1 + (Math.min(5, 3.4 / Sim.H) - 1) * st.lieBlend;
    ctx.save();
    if (zoom > 1.001) {
      ctx.translate(fx + (cx - fx) * st.lieBlend, Y0 + (H * 0.66 - Y0) * st.lieBlend);
      ctx.scale(zoom, zoom);
      ctx.translate(-fx, -Y0);
    }

    const bq = B.back, fq = B.front, hw = B.halfW, ht = B.height;
    const poly = (pts, fill, stroke) => {
      ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.stroke(); }
    };
    // sàn
    const fl = [proj(-hw, 0, bq), proj(hw, 0, bq), proj(hw, 0, fq), proj(-hw, 0, fq)];
    const fg = ctx.createLinearGradient(0, fl[0][1], 0, fl[2][1]);
    fg.addColorStop(0, '#2a3342'); fg.addColorStop(1, '#3a4556');
    poly(fl, fg);
    // lưới sàn
    ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(160,190,220,0.12)';
    for (let x = -3; x <= 3.001; x += 0.5) {
      const a = proj(x, 0, bq), b = proj(x, 0, fq);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    }
    for (let i = 0; i <= 6; i++) {
      const q = bq + ((fq - bq) * i) / 6;
      const a = proj(-hw, 0, q), b = proj(hw, 0, q);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    }
    // tường sau + hai bên
    poly([proj(-hw, 0, bq), proj(hw, 0, bq), proj(hw, ht, bq), proj(-hw, ht, bq)], 'rgba(60,80,105,0.35)', 'rgba(120,170,220,0.35)');
    poly([proj(-hw, 0, bq), proj(-hw, ht, bq), proj(-hw, ht, fq), proj(-hw, 0, fq)], 'rgba(70,95,125,0.22)', 'rgba(120,170,220,0.3)');
    poly([proj(hw, 0, bq), proj(hw, ht, bq), proj(hw, ht, fq), proj(hw, 0, fq)], 'rgba(70,95,125,0.22)', 'rgba(120,170,220,0.3)');
    // thước đo trên tường sau
    ctx.fillStyle = 'rgba(180,210,240,0.45)'; ctx.font = '10px system-ui';
    for (let y = 0.5; y <= 2.01; y += 0.5) {
      const a = proj(-hw, y, bq), b = proj(-hw + 0.15, y, bq);
      ctx.strokeStyle = 'rgba(180,210,240,0.35)';
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      ctx.fillText(y.toFixed(1) + ' m', b[0] + 3, b[1] + 3);
    }

    // thảm khi nằm
    if (st.lieBlend > 0.01) {
      const xc = st.px + st.s * st.D.com[0], x0 = xc - 0.75 * Sim.H, x1 = xc + 0.75 * Sim.H;
      poly([proj(x0, 0, 0.9), proj(x1, 0, 0.9), proj(x1, 0, 1.1), proj(x0, 0, 1.1)], `rgba(240,160,190,${0.55 * st.lieBlend})`, `rgba(255,210,225,${0.7 * st.lieBlend})`);
    }

    // dấu chân
    for (const fp of st.footprints) {
      const a = Math.max(0, 1 - fp.age / 6);
      ctx.fillStyle = `rgba(150,200,255,${0.25 * a})`;
      ctx.beginPath(); ctx.ellipse(mapX(fp.x), Y0 + (fp.side === 'R' ? 4 : -4), 0.09 * k0, 0.022 * k0, 0, 0, Math.PI * 2); ctx.fill();
    }

    // bóng
    const comX = mapX(st.px + st.s * st.D.com[0]);
    const sh = ctx.createRadialGradient(comX, Y0, 2, comX, Y0, 0.4 * k0);
    sh.addColorStop(0, 'rgba(0,0,0,0.45)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sh;
    ctx.beginPath(); ctx.ellipse(comX, Y0, 0.4 * k0, 0.07 * k0, 0, 0, Math.PI * 2); ctx.fill();

    const map = (p) => [cx + (st.px + st.s * p[0]) * k0, Y0 - p[1] * k0];
    Sim.drawFigure(ctx, st.D.Kw, map, k0, st.s >= 0 ? 'R' : 'L', { A: st.A });
    drawProps(ctx, st.D.Kw, st.A, map, k0);

    // cạnh trước của hộp (kính)
    ctx.strokeStyle = 'rgba(140,200,255,0.5)'; ctx.lineWidth = 1.5;
    poly([proj(-hw, 0, fq), proj(hw, 0, fq), proj(hw, ht, fq), proj(-hw, ht, fq)], 'rgba(120,180,240,0.04)', 'rgba(140,200,255,0.45)');
    for (const [x, y] of [[-hw, ht], [hw, ht]]) {
      const a = proj(x, y, bq), b = proj(x, y, fq);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    }
    ctx.restore();

    // thông tin (chỉ ở chế độ Detail)
    if (!st.detail) return;
    ctx.fillStyle = 'rgba(220,235,250,0.85)'; ctx.font = '12px system-ui';
    ctx.fillText(`${st.motionName}  ·  t = ${st.time.toFixed(1)} s  ·  pha ${(st.phase % 1 * 100).toFixed(0)}%`, 12, 20);
    if (st.speedMS != null) ctx.fillText(`vận tốc ≈ ${st.speedMS.toFixed(2)} m/s`, 12, 38);
    if (st.note) { ctx.fillStyle = 'rgba(255,200,120,0.9)'; ctx.fillText(`* ${st.note}`, 12, st.speedMS != null ? 56 : 38); }
  };
})();
