/* =====================================================================
 * main.js – Vòng lặp mô phỏng, điều khiển, ghi dữ liệu
 * ===================================================================== */
(function () {
  const Sim = window.Sim, UI = Sim.UI;
  const $ = (id) => document.getElementById(id);

  const st = {
    mode: 'walk', phase: 0, time: 0, speed: 1, paused: false, labels: true, detail: false,
    px: -1.5, s: 1, dir: 1, camX: -1.5,
    anchor: null, footprints: [], hist: [],
    act: { R: {}, L: {}, C: {} },
    recording: false, rec: [],
    lastPx: -1.5, speedMS: 0,
    lieBlend: 0, // 0 = đứng, 1 = nằm (làm mượt, dùng để phóng to camera hai màn hình)
  };
  for (const m of Sim.MUSCLES) { st.act.R[m.id] = 0; st.act.L[m.id] = 0; st.act.C[m.id] = 0; }

  // áp dụng hồ sơ cơ thể: kích thước, sức cơ, chiều dài nghỉ của cơ, chuỗi Fourier chậu
  function applyAge(age) {
    Sim.setAge(age);
    Sim.applyProfileDynamics();
    st.restLen = {}; // chiều dài nghỉ của cơ (tư thế đứng thẳng)
    const z = { hip: 0, knee: 0, ankle: 0, shoulder: 0, elbow: 0 };
    const K = Sim.forwardKinematics({ trunk: 0, R: { ...z }, L: { ...z } });
    for (const m of Sim.MUSCLES) {
      const [a, b] = Sim.muscleEnds(K, m, 'R');
      st.restLen[m.id] = Math.hypot(a[0] - b[0], a[1] - b[1]);
    }
    for (const k of ['walk', 'run', 'squat']) Sim.prepareMotion(Sim.MOTIONS[k]);
    st.anchor = null; st.hist = []; st.footprints = [];
    const pf = Sim.PROFILE;
    $('footerModel').textContent = `${pf.name} (${pf.group.toLowerCase()}): ${pf.H.toFixed(2).replace('.', ',')} m / ${pf.M.toFixed(1).replace('.', ',')} kg, sức cơ ${Math.round(pf.strength * 100)}% người lớn 30 tuổi`;
  }
  // ô chọn tuổi: 6 tháng → 80 tuổi, mỗi mức cách 6 tháng, nhóm theo giai đoạn
  {
    const sel = $('ageSel');
    let group = null, og = null;
    for (let a = Sim.AGE_MIN; a <= Sim.AGE_MAX + 1e-9; a += Sim.AGE_STEP) {
      const g = Sim.ageGroup(a);
      if (g !== group) { group = g; og = document.createElement('optgroup'); og.label = g; sel.append(og); }
      const o = document.createElement('option');
      o.value = a; o.textContent = Sim.ageLabel(a);
      og.append(o);
    }
    sel.value = 30;
    sel.addEventListener('change', () => { applyAge(+sel.value); buildActions(); });
  }
  applyAge(30);

  // ---- danh mục hành động theo tuổi ----
  const motion = () => Sim.MOTIONS[st.mode];
  function setMode(key) {
    st.mode = key;
    $('modeSel').value = key;
    st.phase = 0; st.anchor = null; st.hist = [];
    if (!motion().locomotion) { st.px = Math.max(-2, Math.min(2, st.px)); }
    $('manualCard').hidden = st.mode !== 'manual';
  }
  function buildActions() {
    const keys = Sim.actionsFor(Sim.PROFILE.age), sel = $('modeSel');
    sel.innerHTML = '';
    const og = document.createElement('optgroup');
    og.label = Sim.PROFILE.group;
    for (const k of keys) {
      const o = document.createElement('option');
      o.value = k; o.textContent = Sim.MOTIONS[k].name;
      og.append(o);
    }
    sel.append(og);
    setMode(keys.includes(st.mode) ? st.mode : keys[0]);
  }
  $('modeSel').addEventListener('change', (e) => setMode(e.target.value));
  buildActions();

  // ---- điều khiển ----
  $('speed').addEventListener('input', (e) => { st.speed = +e.target.value; $('speedVal').textContent = st.speed.toFixed(2) + '×'; });
  $('pauseBtn').addEventListener('click', () => {
    st.paused = !st.paused;
    $('pauseBtn').textContent = st.paused ? '▶ Tiếp tục' : '⏸ Tạm dừng';
  });
  // một nút Simple ⇄ Detail: Simple chỉ hiện hai màn hình, Detail hiện đủ thông số, nhãn, biểu đồ
  $('viewBtn').addEventListener('click', () => {
    st.detail = !st.detail;
    $('viewBtn').textContent = st.detail ? 'Detail' : 'Simple';
    $('viewBtn').classList.toggle('on', st.detail);
    document.body.classList.toggle('simple', !st.detail);
  });
  $('labels').addEventListener('change', (e) => (st.labels = e.target.checked));
  $('recBtn').addEventListener('click', () => {
    st.recording = !st.recording;
    if (st.recording) st.rec = [];
    $('recBtn').classList.toggle('rec', st.recording);
    $('recBtn').textContent = st.recording ? '■ Dừng ghi' : '● Ghi dữ liệu';
    $('csvBtn').disabled = st.recording || st.rec.length === 0;
  });
  $('csvBtn').addEventListener('click', downloadCSV);
  window.addEventListener('keydown', (e) => { if (e.code === 'Space' && e.target === document.body) { e.preventDefault(); $('pauseBtn').click(); } });

  const jointCells = UI.buildJointTable($('jointTable'));
  const muscleBars = UI.buildMuscleBars($('muscleBars'));
  UI.buildManual($('manualSliders'), Sim.MOTIONS.manual.values);

  // ---- một bước mô phỏng ----
  function step(dt) {
    const mo = motion();
    const rate = st.speed / Sim.period(mo); // chu kỳ / giây
    if (!st.paused) { st.phase += dt * rate; st.time += dt; }
    const h = 0.004; // bước pha cho đạo hàm số
    const E0 = Sim.evaluate(mo, st.phase);
    const Em = Sim.evaluate(mo, st.phase - h), Ep = Sim.evaluate(mo, st.phase + h);
    const dtp = mo.locomotion || mo.dynamic ? h / rate : 0;
    // gia tốc đứng của chậu (Fourier, mượt) + chia tải theo lịch tiếp đất
    const ydd = dtp > 0 && mo.pyAcc ? mo.pyAcc(st.phase, rate) : 0;
    const share = mo.stance ? { R: Sim.stanceWeight(mo.stance, st.phase), L: Sim.stanceWeight(mo.stance, st.phase + 0.5) } : null;
    let Ftot = null;
    if (mo.grfBW) {
      const fR = mo.grfBW(st.phase), fL = mo.grfBW(st.phase + 0.5);
      Ftot = (fR + fL) * Sim.M * Sim.G;
      share.R = fR; share.L = fL;
    }
    const D = Sim.dynamics(E0, Em, Ep, dtp, ydd, share, Ftot);

    // tiến lên: bàn chân đang chịu lực không trượt
    if (mo.locomotion && !st.paused) {
      const side = D.Kw.R.heel[1] + D.Kw.R.ball[1] < D.Kw.L.heel[1] + D.Kw.L.ball[1] ? 'R' : 'L'; // chân thấp nhất = chân trụ
      const rel = st.s * D.grf[side].cop[0];
      if (st.anchor && st.anchor.side === side) st.px += st.anchor.rel - rel;
      else if (st.anchor) st.footprints.push({ x: st.px + rel, side, age: 0 });
      st.anchor = { side, rel };
      // quay đầu khi chạm vách hộp
      const lim = Sim.BOX.halfW - 0.75;
      if (st.px * st.dir > lim) st.dir = -st.dir;
    }
    if (!st.paused) {
      const ds = st.dir - st.s;
      st.s += Math.sign(ds) * Math.min(Math.abs(ds), dt * 5.5);
      if (Math.abs(st.s) < 0.02) st.s = 0.02 * st.dir;
    }
    for (const f of st.footprints) f.age += dt;
    st.footprints = st.footprints.filter((f) => f.age < 6);
    if (dt > 0) {
      const v = Math.abs(st.px - st.lastPx) / dt;
      st.speedMS += (v - st.speedMS) * Math.min(1, dt * 2);
    }
    st.lastPx = st.px;
    st.camX += (st.px + st.s * D.com[0] - st.camX) * Math.min(1, dt * 4);
    st.lieBlend += ((E0.A.lie >= 45 ? 1 : 0) - st.lieBlend) * Math.min(1, dt * 3);

    // kích hoạt cơ (có trễ kích hoạt ~ 60 ms)
    const tau = Math.min(1, dt / 0.06);
    for (const m of Sim.MUSCLES) {
      if (m.central) st.act.C[m.id] += (Sim.muscleTarget(m, D, 'R') - st.act.C[m.id]) * tau;
      else for (const s of Sim.SIDES) st.act[s][m.id] += (Sim.muscleTarget(m, D, s) - st.act[s][m.id]) * tau;
    }

    if (!st.paused) {
      st.hist.push({ t: st.time, hip: E0.A.R.hip, knee: E0.A.R.knee, ankle: E0.A.R.ankle, gR: D.grf.R.load, gL: D.grf.L.load });
      while (st.hist.length && st.time - st.hist[0].t > 5) st.hist.shift();
      if (st.recording) record(E0.A, D);
    }
    return { A: E0.A, D };
  }

  // ---- ghi dữ liệu -> CSV (dùng cho huấn luyện / điều khiển robot) ----
  function record(A, D) {
    const row = [st.time.toFixed(4), (st.phase % 1).toFixed(4), st.mode, Sim.profileId, st.px.toFixed(4), D.com[1].toFixed(4), A.trunk.toFixed(2)];
    for (const s of Sim.SIDES) for (const j of Sim.JOINTS) row.push(A[s][j].toFixed(2), D.M[s][j].toFixed(2));
    row.push(D.M.lumbar.toFixed(2));
    for (const s of Sim.SIDES) row.push(D.grf[s].F[0].toFixed(1), D.grf[s].F[1].toFixed(1), D.grf[s].cop[0].toFixed(4));
    for (const m of Sim.MUSCLES) {
      if (m.central) row.push(st.act.C[m.id].toFixed(3));
      else row.push(st.act.R[m.id].toFixed(3), st.act.L[m.id].toFixed(3));
    }
    row.push((A.lie || 0).toFixed(2), (A.neck || 0).toFixed(2), D.grf.back.F[1].toFixed(1));
    st.rec.push(row.join(','));
  }
  function downloadCSV() {
    const head = ['t', 'phase', 'mode', 'model', 'pelvis_x', 'com_y', 'trunk_deg'];
    for (const s of Sim.SIDES) for (const j of Sim.JOINTS) head.push(`${s}_${j}_deg`, `${s}_${j}_moment_Nm`);
    head.push('lumbar_moment_Nm');
    for (const s of Sim.SIDES) head.push(`${s}_grf_x_N`, `${s}_grf_y_N`, `${s}_cop_x`);
    for (const m of Sim.MUSCLES) {
      if (m.central) head.push(`act_${m.id}`);
      else head.push(`act_R_${m.id}`, `act_L_${m.id}`);
    }
    head.push('body_lie_deg', 'neck_deg', 'back_grf_y_N');
    const csv = head.join(',') + '\n' + st.rec.join('\n');
    // dự phòng khi trình duyệt chặn tải file (vd. khung nhúng): chép vào clipboard
    if (navigator.clipboard) navigator.clipboard.writeText(csv).then(() => {
      $('csvBtn').textContent = '✓ Đã tải / chép CSV';
      setTimeout(() => ($('csvBtn').textContent = '⬇ CSV'), 2500);
    }).catch(() => {});
    const blob = new Blob([csv], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `robot_${Sim.profileId}_${st.mode}_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  // ---- vòng lặp ----
  const bodyCv = $('bodyCanvas'), xrayCv = $('xrayCanvas');
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const { A, D } = step(dt);
    const view = { ...st, D, A, motionName: `${Sim.PROFILE.name} · ${motion().name}`, note: motion().note || Sim.PROFILE.notes[st.mode] || '', speedMS: motion().locomotion ? st.speedMS : null };

    const b = UI.fit(bodyCv);
    Sim.renderBody(b.ctx, b.W, b.H, view);
    const x = UI.fit(xrayCv);
    Sim.renderXray(x.ctx, x.W, x.H, view);

    if (st.detail) { // thẻ số liệu chỉ hiện (và chỉ cần vẽ) ở chế độ Detail
      UI.lineChart($('angleChart'), st.hist, [
        { name: 'Háng', color: '#4fc3f7', get: (h) => h.hip },
        { name: 'Gối', color: '#ff8a50', get: (h) => h.knee },
        { name: 'Cổ chân', color: '#9ccc65', get: (h) => h.ankle },
      ], [-40, 120], 4);
      UI.lineChart($('grfChart'), st.hist, [
        { name: 'Chân phải', color: '#ffd54f', get: (h) => h.gR },
        { name: 'Chân trái', color: '#ba68c8', get: (h) => h.gL },
      ], [0, 2], 4);
      UI.updateJointTable(jointCells, A, D);
      UI.updateMuscleBars(muscleBars, st.act);
    }
    $('bodyInfo').textContent = st.recording ? `đang ghi · ${st.rec.length} mẫu` : '';
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  Sim.state = st; // để gỡ lỗi trong console
})();
