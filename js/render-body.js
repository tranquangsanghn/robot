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

  // Vẽ thân người theo tư thế Kw (khung local, y từ sàn), map: local -> màn hình, k: px/m
  Sim.drawFigure = function (ctx, Kw, map, k, near, opts = {}) {
    const far = near === 'R' ? 'L' : 'R';
    const alpha = opts.alpha ?? 1;
    ctx.save();
    ctx.globalAlpha = alpha;
    const kHead = k * Sim.S * (Sim.PROFILE.headScale || 1); // kích thước đầu
    k *= Sim.S; // độ dày chi theo cỡ người
    const P = (p) => map(p);
    const seg = (side, s, t, off) => P(Sim.segPoint(Kw, s, side, t, off));

    const limbArm = (side, f) => {
      const S = Kw[side];
      ctx.fillStyle = shade(COL.skin, f);
      capsule(ctx, P(S.elbow), P(S.wrist), 0.034 * k, 0.026 * k); ctx.fill();
      capsule(ctx, P(S.wrist), P(S.hand), 0.026 * k, 0.02 * k); ctx.fill();
      ctx.fillStyle = shade(COL.shirt, f);
      capsule(ctx, P(Kw.shoulder), P(S.elbow), 0.048 * k, 0.037 * k); ctx.fill();
    };
    const limbLeg = (side, f) => {
      const S = Kw[side];
      ctx.fillStyle = shade(COL.pants, f);
      capsule(ctx, P(S.knee), P(S.ankle), 0.052 * k, 0.036 * k); ctx.fill();
      capsule(ctx, P(Kw.hip), P(S.knee), 0.075 * k, 0.054 * k); ctx.fill();
      // giày
      const up = (t, off) => seg(side, 'foot', t, off);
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
    ctx.fillStyle = COL.shirt;
    smoothPoly(ctx, [T(-0.04, 0.06), T(0.25, 0.125), T(0.62, 0.095), T(0.8, 0.1), T(0.85, -0.11), T(0.55, -0.095), T(0.15, -0.115), T(-0.04, -0.07)]);
    ctx.fill();
    ctx.fillStyle = COL.pants;
    smoothPoly(ctx, [T(0.76, 0.105), T(0.98, 0.11), T(1.12, 0.03), T(1.1, -0.09), T(0.95, -0.125), T(0.78, -0.11)]);
    ctx.fill();
    // cổ + đầu
    ctx.fillStyle = shade(COL.skin, 0.92);
    capsule(ctx, P(Kw.shoulder), P(Kw.neck), 0.04 * k, 0.038 * k); ctx.fill();
    const hc = P(Kw.head);
    const fwd = map([Kw.head[0] + 1, Kw.head[1]])[0] > hc[0] ? 1 : -1;
    ctx.fillStyle = COL.skin;
    ctx.beginPath(); ctx.ellipse(hc[0], hc[1], 0.095 * kHead, 0.115 * kHead, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(hc[0] + fwd * 0.09 * kHead, hc[1] + 0.005 * kHead, 0.022 * kHead, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = COL.hair;
    ctx.beginPath(); ctx.ellipse(hc[0] - fwd * 0.012 * kHead, hc[1] - 0.04 * kHead, 0.1 * kHead, 0.085 * kHead, 0, Math.PI, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(hc[0] - fwd * 0.06 * kHead, hc[1] - 0.01 * kHead, 0.045 * kHead, 0.07 * kHead, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#222';
    ctx.beginPath(); ctx.arc(hc[0] + fwd * 0.055 * kHead, hc[1] - 0.012 * kHead, 0.009 * kHead, 0, Math.PI * 2); ctx.fill();

    // phía gần
    limbLeg(near, 1.05);
    limbArm(near, 1.05);
    ctx.restore();
  };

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

    // dấu chân
    const mapX = (x) => cx + x * k0;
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
    Sim.drawFigure(ctx, st.D.Kw, map, k0, st.s >= 0 ? 'R' : 'L');

    // cạnh trước của hộp (kính)
    ctx.strokeStyle = 'rgba(140,200,255,0.5)'; ctx.lineWidth = 1.5;
    poly([proj(-hw, 0, fq), proj(hw, 0, fq), proj(hw, ht, fq), proj(-hw, ht, fq)], 'rgba(120,180,240,0.04)', 'rgba(140,200,255,0.45)');
    for (const [x, y] of [[-hw, ht], [hw, ht]]) {
      const a = proj(x, y, bq), b = proj(x, y, fq);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    }

    // thông tin (chỉ ở chế độ Detail)
    if (!st.detail) return;
    ctx.fillStyle = 'rgba(220,235,250,0.85)'; ctx.font = '12px system-ui';
    ctx.fillText(`${st.motionName}  ·  t = ${st.time.toFixed(1)} s  ·  pha ${(st.phase % 1 * 100).toFixed(0)}%`, 12, 20);
    if (st.speedMS != null) ctx.fillText(`vận tốc ≈ ${st.speedMS.toFixed(2)} m/s`, 12, 38);
    if (st.note) { ctx.fillStyle = 'rgba(255,200,120,0.9)'; ctx.fillText(`* ${st.note}`, 12, st.speedMS != null ? 56 : 38); }
  };
})();
