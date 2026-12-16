/* =====================================================================
 * main.js – Vòng lặp mô phỏng, chọn model / tuổi / hành động / môi trường / bộ phận,
 *           ghi dữ liệu, xuất CSV
 * ===================================================================== */
(function () {
  const Sim = window.Sim, UI = Sim.UI;
  const $ = (id) => document.getElementById(id);

  const st = {
    model: 'human', obj: null, objAction: null,
    mode: 'walk', phase: 0, time: 0, speed: 1, paused: false, labels: true, detail: false,
    px: -1.5, s: 1, dir: 1, camX: -1.5, camY: 0, // camY: dịch camera Tham số theo chiều đứng khi vật lơ lửng / rơi
    anchor: null, footprints: [], hist: [],
    act: { R: {}, L: {}, C: {} },
    recording: false, rec: [], recModel: 'human',
    lastPx: -1.5, speedMS: 0,
    lieBlend: 0, // 0 = đứng, 1 = nằm (làm mượt, dùng để phóng to camera hai màn hình)
    air: Sim.newAir(), slip: 0, // lơ lửng / rơi; mức trượt chân (0..1)
    part: 'whole', // bộ phận đang quan sát ở màn hình Tham số
    xcam: { x: 0, y: 1, dx: 0, dy: 0, z: 1, w: 0 }, // camera phóng to bộ phận (xem Sim.xrayFrame)
    anchors: [], // điểm bấm chọn bộ phận trên màn hình Tham số
  };
  for (const m of Sim.MUSCLES) { st.act.R[m.id] = 0; st.act.L[m.id] = 0; st.act.C[m.id] = 0; }
  const isHuman = () => st.model === 'human';
  const OBJ = () => Sim.OBJ[st.model];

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
    updateFooter();
  }
  function updateFooter() {
    const pf = Sim.PROFILE, E = Sim.ENV;
    const env = ` Môi trường hộp: g = ${Sim.G.toFixed(2).replace('.', ',')} m/s² (${E.gravity ? Sim.GRAVITY[E.planet].name : 'không trọng lực'}), ${E.ground ? 'mặt ' + Sim.SURF.name.toLowerCase() + ' (μ ≈ ' + Sim.SURF.mu + ')' : 'không có mặt đất'}, ${Sim.RHO > 0 ? 'có không khí' : 'chân không'}.`;
    const txt = {
      human: `Model: ${pf.name} (${pf.group.toLowerCase()}): ${pf.H.toFixed(2).replace('.', ',')} m / ${pf.M.toFixed(1).replace('.', ',')} kg, sức cơ ${Math.round(pf.strength * 100)}% người lớn 30 tuổi; tỉ lệ đoạn thân theo Winter. Góc khớp lấy từ đường cong dáng đi tham chiếu; mô-men khớp tính bằng tĩnh học + quán tính gần đúng, phản lực đất hướng về trọng tâm. Khi lơ lửng / rơi tự do không có tải trọng lực, chỉ còn mô-men quán tính.`,
      ball: 'Model: bóng đá cỡ 5 (0,43 kg, bán kính 11 cm). Va chạm theo hệ số phục hồi (bóng × mặt sàn), ma sát Coulomb làm bóng lăn, cản lăn, cản không khí ~ v².',
      car: 'Model: xe con dẫn động cầu trước 1150 kg, mô hình nửa xe 2 bậc tự do (lên xuống + chúi), hệ treo lò xo – giảm chấn, lực kéo / phanh giới hạn bởi μ·N, cản lăn, cản gió ½ρC_dAv².',
      dog: 'Model: chó cỡ vừa ~30 kg. Bàn chân theo quỹ đạo bước (đi: tuần tự 4 nhịp, nước kiệu: chéo cặp), khớp giải bằng động học ngược 2 khâu; phản lực chia cho chân chạm đất (chân trước ~60%); mô-men khớp chỉ tính từ phản lực đất.',
    }[st.model];
    $('footerModel').textContent = txt + env + ' Đây là mô hình giáo dục, gần đúng.';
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

  // ---- danh mục hành động (người: theo tuổi; model khác: theo model) ----
  const motion = () => Sim.MOTIONS[st.mode];
  function setMode(key) {
    $('modeSel').value = key;
    if (!isHuman()) {
      st.objAction = key;
      OBJ().reset(st.obj, key);
      st.hist = [];
      return;
    }
    st.mode = key;
    st.phase = 0; st.anchor = null; st.hist = [];
    if (!motion().locomotion) { st.px = Math.max(-2, Math.min(2, st.px)); }
    $('manualCard').hidden = st.mode !== 'manual';
  }
  function buildActions() {
    const sel = $('modeSel');
    sel.innerHTML = '';
    const og = document.createElement('optgroup');
    let keys, name, cur;
    if (isHuman()) { keys = Sim.actionsFor(Sim.PROFILE.age); og.label = Sim.PROFILE.group; name = (k) => Sim.MOTIONS[k].name; cur = st.mode; }
    else { const M = OBJ(); keys = Object.keys(M.actions); og.label = M.name; name = (k) => M.actions[k].name; cur = st.objAction; }
    for (const k of keys) {
      const o = document.createElement('option');
      o.value = k; o.textContent = name(k);
      og.append(o);
    }
    sel.append(og);
    setMode(keys.includes(cur) ? cur : keys[0]);
  }
  $('modeSel').addEventListener('change', (e) => setMode(e.target.value));

  // ---- bộ phận quan sát ----
  function buildParts() {
    const sel = $('partSel'), parts = isHuman() ? Sim.PARTS : OBJ().parts;
    sel.innerHTML = '';
    for (const id in parts) {
      const o = document.createElement('option');
      o.value = id; o.textContent = parts[id].name;
      sel.append(o);
    }
    setPart('whole');
  }
  function setPart(id) {
    st.part = id;
    $('partSel').value = id;
  }
  $('partSel').addEventListener('change', (e) => setPart(e.target.value));
  // bấm lên màn hình Tham số để chọn bộ phận gần nhất (bấm chỗ trống: về toàn thân)
  // offsetX/Y đã tính ngược phép xoay 3D của khối
  $('xrayCanvas').addEventListener('click', (e) => {
    const x = e.offsetX, y = e.offsetY;
    let best = null, bd = 60 * 60;
    for (const a of st.anchors) {
      const d = (a.p[0] - x) * (a.p[0] - x) + (a.p[1] - y) * (a.p[1] - y);
      if (d < bd) { bd = d; best = a.id; }
    }
    setPart(best && best !== st.part ? best : 'whole');
  });

  // ---- model trong hộp ----
  function setModel(key) {
    if (st.recording) $('recBtn').click();
    st.model = key;
    $('modelSel').value = key;
    Sim.BOX.halfW = isHuman() ? 3.2 : OBJ().box;
    document.body.classList.toggle('model-obj', !isHuman());
    $('ageWrap').hidden = !isHuman();
    $('manualCard').hidden = !isHuman() || st.mode !== 'manual';
    if (!isHuman()) {
      st.obj = OBJ().create();
      st.objAction = Object.keys(OBJ().actions)[0];
      $('objChartTitle').textContent = `Biểu đồ: ${OBJ().chart.map((c) => c.name).join(', ')}`;
      st.camX = 0;
    } else {
      st.px = -1.5; st.camX = -1.5; st.anchor = null; st.air = Sim.newAir();
    }
    st.camY = 0;
    st.hist = []; st.time = 0;
    st.xcam.w = 0;
    buildActions();
    buildParts();
    updateFooter();
  }
  $('modelSel').addEventListener('change', (e) => setModel(e.target.value));

  // ---- môi trường trong hộp: trọng lực, mặt đất, không khí ----
  {
    const pl = $('planetSel'), sf = $('surfSel');
    for (const k in Sim.GRAVITY) { const o = document.createElement('option'); o.value = k; o.textContent = `${Sim.GRAVITY[k].name} (${Sim.GRAVITY[k].g} m/s²)`; pl.append(o); }
    for (const k in Sim.SURFACES) { const o = document.createElement('option'); o.value = k; o.textContent = Sim.SURFACES[k].name; sf.append(o); }
    const apply = () => {
      Sim.setEnv({ gravity: $('gravOn').checked, planet: pl.value, ground: $('groundOn').checked, surface: sf.value, air: $('airOn').checked });
      pl.disabled = !$('gravOn').checked; sf.disabled = !$('groundOn').checked;
      updateFooter();
    };
    for (const id of ['gravOn', 'groundOn', 'airOn', 'planetSel', 'surfSel']) $(id).addEventListener('change', apply);
    pl.value = Sim.ENV.planet; sf.value = Sim.ENV.surface;
    apply();
  }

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
  // ---- hai khối lập phương 3D: xoay bằng chuột; thu nhỏ / phóng to (15% ⇄ 85% diện tích) ----
  const scene3d = Sim.createScene3D($('bodyCanvas')); // null nếu trình duyệt không có WebGL
  UI.cube(document.querySelector('#bodyPanel .stage'), scene3d ? scene3d.setOrbit : null);
  UI.cube(document.querySelector('#xrayPanel .stage'));
  let big = null; // null: chia đôi · 'bodyPanel' / 'xrayPanel': khối đang phóng to
  function setLayout(b) {
    big = b;
    const m = document.querySelector('main');
    m.classList.toggle('big-body', b === 'bodyPanel');
    m.classList.toggle('big-xray', b === 'xrayPanel');
    for (const p of ['bodyPanel', 'xrayPanel']) {
      const el = $(p), state = !b ? '' : b === p ? 'big' : 'small';
      el.classList.toggle('small', state === 'small');
      el.querySelector('[data-win=min]').textContent = state === 'small' ? '⧉' : '−';
      el.querySelector('[data-win=min]').title = state === 'small' ? 'Khôi phục (chia đôi)' : 'Thu nhỏ (15% diện tích)';
      el.querySelector('[data-win=max]').textContent = state === 'big' ? '⧉' : '□';
      el.querySelector('[data-win=max]').title = state === 'big' ? 'Khôi phục (chia đôi)' : 'Phóng to (85% diện tích)';
    }
  }
  for (const p of ['bodyPanel', 'xrayPanel']) {
    const other = p === 'bodyPanel' ? 'xrayPanel' : 'bodyPanel';
    $(p).querySelector('[data-win=min]').addEventListener('click', () => setLayout(big === other ? null : other));
    $(p).querySelector('[data-win=max]').addEventListener('click', () => setLayout(big === p ? null : p));
  }
  $('labels').addEventListener('change', (e) => (st.labels = e.target.checked));
  $('recBtn').addEventListener('click', () => {
    st.recording = !st.recording;
    if (st.recording) { st.rec = []; st.recModel = st.model; }
    $('recBtn').classList.toggle('rec', st.recording);
    $('recBtn').textContent = st.recording ? '■ Dừng ghi' : '● Ghi dữ liệu';
    $('csvBtn').disabled = st.recording || st.rec.length === 0;
  });
  $('csvBtn').addEventListener('click', downloadCSV);
  window.addEventListener('keydown', (e) => { if (e.code === 'Space' && e.target === document.body) { e.preventDefault(); $('pauseBtn').click(); } });

  const jointCells = UI.buildJointTable($('jointTable'));
  const muscleBars = UI.buildMuscleBars($('muscleBars'));
  UI.buildManual($('manualSliders'), Sim.MOTIONS.manual.values);

  // quay đầu mượt khi đổi hướng (st.s: +1 nhìn phải, −1 nhìn trái)
  function turn(o, dt, rate) {
    const ds = o.dir - o.s;
    o.s += Math.sign(ds) * Math.min(Math.abs(ds), dt * rate);
    if (Math.abs(o.s) < 0.02) o.s = 0.02 * o.dir;
  }

  // ---- một bước mô phỏng: người ----
  function stepHuman(dt) {
    const mo = motion();
    const rate = st.speed / Sim.period(mo); // chu kỳ / giây
    if (!st.paused) { st.phase += dt * rate; st.time += dt; }
    const h = 0.004; // bước pha cho đạo hàm số
    const E0 = Sim.evaluate(mo, st.phase);
    const Em = Sim.evaluate(mo, st.phase - h), Ep = Sim.evaluate(mo, st.phase + h);
    const dtp = mo.locomotion || mo.dynamic ? h / rate : 0;
    // đứng trên sàn hay lơ lửng / rơi (môi trường hộp)
    const supported = Sim.airStep(st.air, st.paused ? 0 : dt);
    // gia tốc đứng của chậu (Fourier, mượt) + chia tải theo lịch tiếp đất
    const ydd = dtp > 0 && mo.pyAcc ? mo.pyAcc(st.phase, rate) : 0;
    const share = mo.stance ? { R: Sim.stanceWeight(mo.stance, st.phase), L: Sim.stanceWeight(mo.stance, st.phase + 0.5) } : null;
    let Ftot = null;
    if (mo.grfBW) {
      const fR = mo.grfBW(st.phase), fL = mo.grfBW(st.phase + 0.5);
      Ftot = (fR + fL) * Sim.M * Sim.G;
      share.R = fR; share.L = fL;
    }
    const D = Sim.dynamics(E0, Em, Ep, dtp, ydd, share, Ftot, !supported);

    // tiến lên: bàn chân đang chịu lực không trượt (trừ khi ma sát mặt đất không đủ)
    if (mo.locomotion && !st.paused && supported) {
      const side = D.Kw.R.heel[1] + D.Kw.R.ball[1] < D.Kw.L.heel[1] + D.Kw.L.ball[1] ? 'R' : 'L'; // chân thấp nhất = chân trụ
      const g = D.grf[side];
      const muReq = g.F[1] > 1 ? Math.abs(g.F[0]) / g.F[1] : 0;
      const slipF = muReq > Sim.SURF.mu ? Sim.SURF.mu / muReq : 1;
      st.slip += (1 - slipF - st.slip) * Math.min(1, dt * 8);
      const rel = st.s * g.cop[0];
      if (st.anchor && st.anchor.side === side) st.px += (st.anchor.rel - rel) * slipF;
      else if (st.anchor) st.footprints.push({ x: st.px + rel, side, age: 0 });
      st.anchor = { side, rel };
      // quay đầu khi chạm vách hộp
      const lim = Sim.BOX.halfW - 0.75;
      if (st.px * st.dir > lim) st.dir = -st.dir;
    } else if (!supported) { st.anchor = null; st.slip = 0; }
    if (!st.paused) turn(st, dt, 5.5);
    // lơ lửng / rơi: xoay quanh trọng tâm, nâng lên; giữ trong hộp
    if (!supported) {
      D.Kw = Sim.transformPose(D.Kw, D.com, st.air.rot, st.air.h);
      D.com = [D.com[0], D.com[1] + st.air.h];
      const [lo, hi] = Sim.poseBoundsY(D.Kw);
      if (!st.paused) Sim.airBounds(st.air, lo, hi, Sim.BOX.height);
    }
    for (const f of st.footprints) f.age += dt;
    st.footprints = st.footprints.filter((f) => f.age < 6);
    if (dt > 0) {
      const v = Math.abs(st.px - st.lastPx) / dt;
      st.speedMS += (v - st.speedMS) * Math.min(1, dt * 2);
    }
    st.lastPx = st.px;
    st.camX += (st.px + st.s * D.com[0] - st.camX) * Math.min(1, dt * 4);
    st.camY = st.air.supported ? st.camY * Math.max(0, 1 - dt * 6) : st.air.h;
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

  // ---- một bước mô phỏng: bóng / chó / xe ----
  function stepObj(dt) {
    const M = OBJ(), o = st.obj;
    if (!st.paused) {
      const h = dt * st.speed;
      M.step(o, h, st.objAction);
      st.time += h;
      const v = M.chart.map((c) => c.get(o));
      st.hist.push({ t: st.time, v });
      while (st.hist.length && st.time - st.hist[0].t > 5) st.hist.shift();
      if (st.recording) st.rec.push(M.csvRow(o, st.time, st.objAction).join(','));
    }
    // camera Tham số: bóng nhìn cả hộp; xe, chó bám theo (không trễ để vật luôn ở giữa khung)
    st.camX = st.model === 'ball' ? 0 : st.model === 'car' ? o.x : o.camX;
    const ex = st.model === 'car' ? o.y - 0.53 : st.model === 'dog' ? o.air.h : 0; // độ lệch đứng so với khi đứng trên sàn
    st.camY = Math.sign(ex) * Math.max(0, Math.abs(ex) - (st.model === 'car' ? 0.5 : 0));
  }

  // ---- camera phóng to bộ phận (độ lệch so với trọng tâm được làm mượt để không trễ khi vật chạy) ----
  function updateXcam(dt, D) {
    const xc = st.xcam;
    let com, focus = null, zoom = 1;
    if (isHuman()) {
      com = [st.px + st.s * D.com[0], D.com[1]];
      const pt = Sim.PARTS[st.part];
      if (pt && pt.focus) { const p = pt.focus(D.Kw, st.s >= 0 ? 'R' : 'L'); focus = [st.px + st.s * p[0], p[1]]; zoom = pt.zoom; }
    } else {
      const M = OBJ();
      com = M.com(st.obj);
      if (st.part !== 'whole') { focus = M.focus(st.obj, st.part); zoom = M.parts[st.part].zoom; }
    }
    const tw = focus ? 1 : 0;
    if (focus) {
      const tdx = focus[0] - com[0], tdy = focus[1] - com[1];
      if (xc.w < 0.02) { xc.dx = tdx; xc.dy = tdy; xc.z = zoom; }
      const r = Math.min(1, dt * 7);
      xc.dx += (tdx - xc.dx) * r; xc.dy += (tdy - xc.dy) * r; xc.z += (zoom - xc.z) * r;
    }
    xc.x = com[0] + xc.dx; xc.y = com[1] + xc.dy;
    xc.w += (tw - xc.w) * Math.min(1, dt * 5);
    if (xc.w < 0.005) xc.w = 0;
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
    row.push((D.M.neck || 0).toFixed(2), Sim.G.toFixed(2), Sim.ENV.ground ? Sim.ENV.surface : 'none', st.air.h.toFixed(4), st.slip.toFixed(3));
    st.rec.push(row.join(','));
  }
  function humanHead() {
    const head = ['t', 'phase', 'mode', 'model', 'pelvis_x', 'com_y', 'trunk_deg'];
    for (const s of Sim.SIDES) for (const j of Sim.JOINTS) head.push(`${s}_${j}_deg`, `${s}_${j}_moment_Nm`);
    head.push('lumbar_moment_Nm');
    for (const s of Sim.SIDES) head.push(`${s}_grf_x_N`, `${s}_grf_y_N`, `${s}_cop_x`);
    for (const m of Sim.MUSCLES) {
      if (m.central) head.push(`act_${m.id}`);
      else head.push(`act_R_${m.id}`, `act_L_${m.id}`);
    }
    head.push('body_lie_deg', 'neck_deg', 'back_grf_y_N');
    head.push('neck_moment_Nm', 'gravity_mps2', 'surface', 'airborne_m', 'foot_slip');
    return head;
  }
  function downloadCSV() {
    const head = st.recModel === 'human' ? humanHead() : Sim.OBJ[st.recModel].csvHead();
    const csv = head.join(',') + '\n' + st.rec.join('\n');
    // dự phòng khi trình duyệt chặn tải file (vd. khung nhúng): chép vào clipboard
    if (navigator.clipboard) navigator.clipboard.writeText(csv).then(() => {
      $('csvBtn').textContent = '✓ Đã tải / chép CSV';
      setTimeout(() => ($('csvBtn').textContent = '⬇ CSV'), 2500);
    }).catch(() => {});
    const blob = new Blob([csv], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = st.recModel === 'human' ? `robot_${Sim.profileId}_${st.mode}_${Date.now()}.csv` : `robot_${st.recModel}_${st.objAction}_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  // ---- vòng lặp ----
  const bodyCv = $('bodyCanvas'), hudCv = $('bodyHud'), xrayCv = $('xrayCanvas'), partCard = $('partCard');
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    let view;
    if (isHuman()) {
      const { A, D } = stepHuman(dt);
      updateXcam(dt, D);
      view = { ...st, D, A, motionName: `${Sim.PROFILE.name} · ${motion().name}`, note: motion().note || Sim.PROFILE.notes[st.mode] || '', speedMS: motion().locomotion && st.air.supported ? st.speedMS : null };
    } else {
      stepObj(dt);
      updateXcam(dt, null);
      view = { ...st, motionName: `${OBJ().name} · ${OBJ().actions[st.objAction].name}`, note: '', speedMS: null };
    }

    if (scene3d) scene3d.render(view, bodyCv.clientWidth, bodyCv.clientHeight);
    const b = UI.fit(hudCv);
    Sim.renderBodyHUD(b.ctx, b.W, b.H, view, !scene3d);
    const x = UI.fit(xrayCv);
    st.anchors = isHuman() ? Sim.renderXray(x.ctx, x.W, x.H, view) : Sim.renderXrayObject(x.ctx, x.W, x.H, view);

    // thẻ số liệu của bộ phận đang chọn (model khác người: ở chế độ Detail hiện cả khi xem toàn bộ)
    const showCard = st.part !== 'whole' || (st.detail && !isHuman());
    partCard.hidden = !showCard;
    if (showCard) {
      if (isHuman()) { const pt = Sim.PARTS[st.part]; UI.partCard(partCard, pt.name, pt.bones, UI.humanPartRows(view, st.part)); }
      else { const M = OBJ(); UI.partCard(partCard, M.parts[st.part].name, '', M.rows(st.obj, st.part)); }
    }

    if (st.detail) { // thẻ số liệu chỉ hiện (và chỉ cần vẽ) ở chế độ Detail
      if (isHuman()) {
        UI.lineChart($('angleChart'), st.hist, [
          { name: 'Háng', color: '#4fc3f7', get: (h) => h.hip },
          { name: 'Gối', color: '#ff8a50', get: (h) => h.knee },
          { name: 'Cổ chân', color: '#9ccc65', get: (h) => h.ankle },
        ], [-40, 120], 4);
        UI.lineChart($('grfChart'), st.hist, [
          { name: 'Chân phải', color: '#ffd54f', get: (h) => h.gR },
          { name: 'Chân trái', color: '#ba68c8', get: (h) => h.gL },
        ], [0, 2], 4);
        UI.updateJointTable(jointCells, view.A, view.D);
        UI.updateMuscleBars(muscleBars, st.act);
      } else {
        const M = OBJ();
        UI.lineChart($('objChart'), st.hist, M.chart.map((c, i) => ({ name: c.name, color: c.color, get: (h) => h.v[i] })), M.chartRange, 4);
      }
    }
    $('bodyInfo').textContent = st.recording ? `đang ghi · ${st.rec.length} mẫu` : '';
    requestAnimationFrame(frame);
  }

  setModel('human');
  requestAnimationFrame(frame);

  Sim.state = st; // để gỡ lỗi trong console
})();
