/* =====================================================================
 * model.js – Mô hình cơ thể: kích thước đoạn, chuyển động mẫu, động học thuận
 *
 * Hệ tọa độ "local": gốc tại tâm khớp háng, trục f = hướng mặt (phía trước),
 * trục u = hướng lên. Đơn vị: mét, góc tính bằng độ.
 * Quy ước góc khớp (dương):
 *   hip / shoulder: gập (đùi / cánh tay ra trước)
 *   knee: gập (cẳng chân ra sau)      elbow: gập (cẳng tay ra trước)
 *   ankle: gập mu (mũi chân lên)       trunk: nghiêng thân ra trước
 *   neck: gập cổ (cằm về ngực)         lie: xoay cả người (0 = đứng, 90 = nằm ngửa)
 * ===================================================================== */
(function () {
  const Sim = (window.Sim = window.Sim || {});
  Sim.G = 9.81;
  Sim.RAD = Math.PI / 180;

  // ---- Hồ sơ cơ thể theo tuổi (6 tháng → 80 tuổi) ----
  // Bảng [tuổi, giá trị], nội suy tuyến tính. Chiều cao/cân nặng: trung vị tăng trưởng (nam, xấp xỉ WHO/CDC),
  // người lớn khớp với chuẩn 1,75 m. Các số liệu là ước lượng cho mục đích minh họa.
  const lerpTable = (tab, x) => {
    if (x <= tab[0][0]) return tab[0][1];
    for (let i = 1; i < tab.length; i++) {
      if (x <= tab[i][0]) { const [x0, y0] = tab[i - 1], [x1, y1] = tab[i]; return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0); }
    }
    return tab[tab.length - 1][1];
  };
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const AGE = {
    height: [[0.5, 0.68], [1, 0.76], [1.5, 0.82], [2, 0.87], [3, 0.96], [4, 1.03], [5, 1.1], [6, 1.16], [7, 1.22], [8, 1.28], [9, 1.335],
      [10, 1.385], [11, 1.44], [12, 1.495], [13, 1.56], [14, 1.635], [15, 1.69], [16, 1.725], [17, 1.745], [18, 1.75], [50, 1.745],
      [60, 1.73], [70, 1.7], [80, 1.67]],
    mass: [[0.5, 7.9], [1, 10.3], [1.5, 11.5], [2, 12.7], [3, 14.3], [4, 16.3], [5, 18.4], [6, 20.7], [7, 23], [8, 25.6], [9, 28.6],
      [10, 32], [11, 36], [12, 40.5], [13, 45.5], [14, 51], [15, 56], [16, 60.5], [17, 64], [18, 66.5], [20, 69], [30, 70], [45, 73],
      [55, 73], [65, 71], [75, 67], [80, 65]],
    // đầu so với người lớn (trẻ nhỏ đầu ~1/4 chiều cao, người lớn ~1/7,5)
    head: [[0.5, 1.75], [1, 1.65], [2, 1.5], [4, 1.35], [6, 1.25], [8, 1.18], [10, 1.12], [12, 1.08], [15, 1.03], [18, 1]],
    // chiều dài chân so với người lớn (theo tỉ lệ chiều cao)
    leg: [[0.5, 0.78], [1, 0.8], [2, 0.84], [4, 0.9], [6, 0.93], [8, 0.95], [10, 0.97], [12, 0.985], [15, 1]],
    // sức cơ tương đối (sau khi đã chuẩn hóa theo khối lượng × chiều cao): đỉnh ~25–35 tuổi, giảm dần sau 40
    rel: [[0.5, 0.8], [5, 0.9], [10, 0.95], [18, 1], [35, 1], [40, 0.98], [50, 0.9], [60, 0.8], [70, 0.68], [75, 0.62], [80, 0.55]],
    // hệ số chu kỳ bước (trẻ nhỏ bước nhanh, người già chậm)
    tempo: [[0.5, 0.6], [1, 0.62], [2, 0.68], [3, 0.72], [5, 0.78], [7, 0.82], [10, 0.88], [14, 0.95], [18, 1], [60, 1], [65, 1.08],
      [70, 1.15], [75, 1.25], [80, 1.35]],
  };
  // dáng đi trẻ mới biết đi: gập háng/gối, bàn chân phẳng, tay giữ cao, ít đánh tay
  const TODDLER = { amp: { hip: 0.85, knee: 0.7, ankle: 0.4, shoulder: 0.3, elbow: 0.5, flight: 0.3 }, offset: { hip: 8, knee: 8, ankle: 3, elbow: 45 }, trunk: 3 };
  // dáng người già (mức ~75 tuổi): bước ngắn, gối hơi khuỵu, đánh tay ít, lưng khom
  const AGED = { amp: { hip: 0.72, knee: 0.78, ankle: 0.65, shoulder: 0.45, elbow: 0.8, flight: 0.4 }, offset: { hip: 5, knee: 7, ankle: 2, elbow: 10 }, trunk: 11 };
  const PROP_ADULT = { thigh: 0.245, shank: 0.246, footL: 0.152, ankleH: 0.039, upper: 0.186, fore: 0.146, hand: 0.108, trunk: 0.288, neck: 0.05, head: 0.13 };

  Sim.AGE_MIN = 0.5; Sim.AGE_MAX = 80; Sim.AGE_STEP = 0.5;
  Sim.ageLabel = function (age) {
    const y = Math.floor(age), m = Math.round((age - y) * 12);
    if (y === 0) return `${m} tháng`;
    return m ? `${y} tuổi ${m} tháng` : `${y} tuổi`;
  };
  Sim.ageGroup = function (age) {
    return age < 1 ? 'Trẻ sơ sinh' : age < 3 ? 'Trẻ mới biết đi' : age < 12 ? 'Trẻ em' : age < 18 ? 'Thiếu niên' : age < 60 ? 'Người lớn' : 'Người cao tuổi';
  };

  // Tạo hồ sơ cho một độ tuổi
  // prop: tỉ lệ đoạn theo chiều cao; strength: hệ số mô-men cực đại so với người lớn 30 tuổi
  // tempo: hệ số chu kỳ (lớn hơn = chậm hơn); gait/other: biên độ & độ lệch góc khớp (di chuyển / squat)
  Sim.makeProfile = function (age) {
    const H = lerpTable(AGE.height, age), M = lerpTable(AGE.mass, age);
    const hr = lerpTable(AGE.head, age), lf = lerpTable(AGE.leg, age);
    const prop = { ...PROP_ADULT };
    prop.head = PROP_ADULT.head * hr;
    prop.thigh = PROP_ADULT.thigh * lf; prop.shank = PROP_ADULT.shank * lf;
    const af = 1 - (1 - lf) * 0.6; // tay ngắn tương đối nhưng ít hơn chân
    prop.upper *= af; prop.fore *= af; prop.hand *= af;
    // thân lấp phần còn lại để tổng chiều cao ≈ H
    prop.trunk = 1 - prop.ankleH - prop.neck - prop.head - prop.thigh - prop.shank;
    const mhRef = 70 * 1.75 * lerpTable(AGE.rel, 30);
    const strength = (M * H * lerpTable(AGE.rel, age)) / mhRef;

    const t = clamp((3.5 - age) / 2.5, 0, 1); // mức "trẻ mới biết đi"
    const e = clamp((age - 55) / 20, 0, 1.25); // mức lão hóa (1 ≈ 75 tuổi)
    const mix = (useT) => {
      const amp = {}, offset = {};
      for (const j of [...Sim.JOINTS, 'flight']) {
        const tt = useT ? t : 0;
        amp[j] = Math.max(0.2, 1 - tt * (1 - (TODDLER.amp[j] ?? 1)) - e * (1 - (AGED.amp[j] ?? 1)));
        offset[j] = tt * (TODDLER.offset[j] ?? 0) + e * (AGED.offset[j] ?? 0);
      }
      return { amp, offset, trunkAdd: (useT ? t * TODDLER.trunk : 0) + e * AGED.trunk };
    };
    const notes = {};
    if (age < 2) notes.run = 'thực tế trẻ dưới 2 tuổi chưa chạy được';
    return {
      age, name: Sim.ageLabel(age), group: Sim.ageGroup(age), H, M, strength,
      tempo: lerpTable(AGE.tempo, age), headScale: hr, prop, gait: mix(true), other: mix(false), notes,
    };
  };

  Sim.setAge = function (age) {
    const pf = Sim.makeProfile(age);
    Sim.PROFILE = pf;
    Sim.profileId = 'age_' + age;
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

  // ---- Danh mục hành động theo độ tuổi (mã chuyển động trong Sim.MOTIONS) ----
  const ACTION_SETS = [
    { maxAge: 1, keys: ['lie', 'cry', 'feed', 'look', 'wave', 'kick', 'pee', 'poop', 'manual'] }, // trẻ sơ sinh (< 12 tháng)
    { maxAge: Infinity, keys: ['walk', 'run', 'squat', 'manual'] },
  ];
  Sim.actionsFor = (age) => ACTION_SETS.find((g) => age < g.maxAge).keys;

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

  const TAU = 2 * Math.PI;
  const smooth = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  // sóng sin với tần số nguyên trên một chu kỳ (để chuyển động tuần hoàn liền mạch)
  const wave = (p) => (f, ph) => Math.sin(TAU * f * p + ph);
  // tư thế nằm ngửa của trẻ sơ sinh + giá trị mặc định cho mặt / đạo cụ
  const FACE0 = { eyes: 0, mouth: 0, smile: 0, tears: 0, red: 0, suck: 0, sound: 0, ph: 0, brow: 0, grimace: 0 };
  function baby(o) {
    return { trunk: 0, lie: 90, flight: 0, breath: 0, drive: {}, ...o, face: { ...FACE0, ...o.face } };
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
    // ---- Trẻ sơ sinh (6 tháng): nằm ngửa trên thảm ----
    // raw: góc dùng nguyên (không co giãn theo hồ sơ tuổi, không nhân nhịp tempo)
    // dynamic: tính vận tốc / gia tốc khớp cho thành phần quán tính
    lie: {
      name: 'Nằm', period: 6, raw: true, dynamic: true,
      angles(p) {
        const w = wave(p);
        return baby({
          neck: 18 + 3 * w(1, 0.5),
          R: { hip: 48 + 4 * w(1, 0), knee: 72 + 5 * w(1, 0.8), ankle: 12 + 4 * w(2, 0.3), shoulder: 8 + 4 * w(1, 1.2), elbow: 65 + 6 * w(1, 2) },
          L: { hip: 52 + 4 * w(1, 2.4), knee: 68 + 5 * w(1, 3), ankle: 10 + 4 * w(2, 1.5), shoulder: 12 + 4 * w(1, 3.3), elbow: 60 + 6 * w(1, 4) },
          breath: 0.5 - 0.5 * Math.cos(TAU * 4 * p), // ~40 nhịp thở / phút
          face: { eyes: 0.1, smile: 0.2 },
        });
      },
    },
    cry: {
      name: 'Khóc', period: 2.4, raw: true, dynamic: true,
      angles(p) {
        const w = wave(p);
        const q = (p * 2) % 1; // 2 tiếng khóc / chu kỳ: hít vào ngắn rồi gào
        const wail = smooth(0.12, 0.25, q) * (1 - smooth(0.85, 1, q));
        return baby({
          neck: 10 - 8 * wail, // ngửa đầu khi gào
          R: { hip: 60 + 25 * w(4, 0.5), knee: 70 + 35 * w(4, 1.3), ankle: 15 + 12 * w(4, 2), shoulder: 35 + 30 * w(4, 0), elbow: 75 + 30 * w(4, 1) },
          L: { hip: 60 + 25 * w(4, 3.6), knee: 70 + 35 * w(4, 4.4), ankle: 15 + 12 * w(4, 5), shoulder: 35 + 30 * w(4, 2.2), elbow: 75 + 30 * w(4, 3.4) },
          breath: 1 - wail,
          face: { mouth: 0.35 + 0.65 * wail, eyes: 0.9, tears: 1, red: 0.45 + 0.45 * wail, sound: wail, ph: (p * 4) % 1, brow: 1 },
          drive: { abdom: 0.25 + 0.45 * wail, erector: 0.1 }, // thở ra gắng sức khi gào
        });
      },
    },
    feed: {
      name: 'Uống sữa', period: 12, raw: true, dynamic: true,
      angles(p) {
        const w = wave(p);
        const suck = 0.5 + 0.5 * Math.sin(TAU * 18 * p); // ~1,5 lần mút / giây
        const milk = p < 0.92 ? 1 - 0.85 * (p / 0.92) : 0.15 + 0.85 * smooth(0.92, 1, p); // cuối chu kỳ: bình mới
        return baby({
          neck: 24 + 1.5 * suck,
          R: { hip: 55 + 6 * w(2, 0), knee: 75 + 8 * w(2, 1), ankle: 12 + 5 * w(2, 2), shoulder: 88 + 2 * suck, elbow: 62 + 2 * w(18, 1) },
          L: { hip: 50 + 6 * w(2, 2.5), knee: 72 + 8 * w(2, 3.4), ankle: 10 + 5 * w(2, 4), shoulder: 86 + 2 * suck, elbow: 64 + 2 * w(18, 2) },
          breath: 0.5 - 0.5 * Math.cos(TAU * 8 * p),
          face: { mouth: 0.15, eyes: 0.4, suck },
          bottle: milk,
        });
      },
    },
    look: {
      name: 'Nhìn', period: 8, raw: true, dynamic: true,
      angles(p) {
        const w = wave(p), L = Sim.L;
        // đồ chơi treo phía trên di chuyển từ trên chân sang trên đầu, mắt và đầu dõi theo
        const toy = [-L.trunk * 0.6 + L.trunk * 1.1 * Math.sin(TAU * p), Sim.H * 0.55 + 0.03 * Math.sin(TAU * 2 * p)];
        const headX = -(L.trunk + L.neck + 0.55 * L.head);
        const gaze = Math.atan2(toy[0] - headX, toy[1]) / Sim.RAD; // 0 = nhìn thẳng lên trần
        const reach = 0.5 + 0.5 * Math.sin(TAU * p + 0.6);
        return baby({
          neck: Math.max(-20, Math.min(50, 12 + 0.6 * gaze)),
          R: { hip: 55 + 10 * w(4, 0), knee: 70 + 14 * w(4, 0.6), ankle: 12 + 6 * w(4, 1), shoulder: 55 + 25 * reach, elbow: 35 + 10 * w(2, 0.4) },
          L: { hip: 55 + 10 * w(4, 3.1), knee: 70 + 14 * w(4, 3.7), ankle: 12 + 6 * w(4, 4.1), shoulder: 50 + 25 * reach, elbow: 40 + 10 * w(2, 2) },
          breath: 0.5 - 0.5 * Math.cos(TAU * 5 * p),
          face: { eyes: 0, mouth: 0.15, smile: 0.5 },
          toy,
        });
      },
    },
    wave: {
      name: 'Khua tay', period: 2, raw: true, dynamic: true,
      angles(p) {
        const w = wave(p);
        return baby({
          neck: 16 + 3 * w(4, 1),
          R: { hip: 52 + 5 * w(2, 0), knee: 72 + 6 * w(2, 1), ankle: 12 + 4 * w(2, 2), shoulder: 70 + 50 * w(4, 0), elbow: 60 + 40 * w(4, 1.2) },
          L: { hip: 52 + 5 * w(2, 3), knee: 72 + 6 * w(2, 4), ankle: 12 + 4 * w(2, 5), shoulder: 70 + 50 * w(4, 1.8), elbow: 60 + 40 * w(4, 3) },
          breath: 0.5 - 0.5 * Math.cos(TAU * 3 * p),
          face: { mouth: 0.4, smile: 0.9 },
        });
      },
    },
    kick: {
      name: 'Khua chân', period: 2, raw: true, dynamic: true,
      angles(p) {
        const w = wave(p);
        // đạp: háng, gối duỗi cùng lúc, cổ chân gập lòng; hai chân luân phiên
        return baby({
          neck: 18 + 3 * w(4, 0),
          R: { hip: 55 + 30 * w(4, 0), knee: 65 + 50 * w(4, -0.4), ankle: 5 + 15 * w(4, -0.4), shoulder: 25 + 8 * w(4, 1), elbow: 65 + 8 * w(4, 2) },
          L: { hip: 55 + 30 * w(4, Math.PI), knee: 65 + 50 * w(4, Math.PI - 0.4), ankle: 5 + 15 * w(4, Math.PI - 0.4), shoulder: 25 + 8 * w(4, 4), elbow: 65 + 8 * w(4, 5) },
          breath: 0.5 - 0.5 * Math.cos(TAU * 3 * p),
          face: { mouth: 0.3, smile: 0.8 },
        });
      },
    },
    pee: {
      name: 'Đái', period: 10, raw: true, dynamic: true, note: 'cuối chu kỳ thay tã mới',
      angles(p) {
        const w = wave(p);
        const flow = smooth(0.25, 0.32, p) * (1 - smooth(0.52, 0.6, p)); // đang tiểu
        return baby({
          neck: 18 + 2 * w(1, 0),
          R: { hip: 58 + 3 * w(2, 0), knee: 76 + 4 * w(2, 1), ankle: 12, shoulder: 10 + 3 * w(1, 1), elbow: 62 + 4 * w(1, 2) },
          L: { hip: 56 + 3 * w(2, 3), knee: 74 + 4 * w(2, 4), ankle: 10, shoulder: 12 + 3 * w(1, 3), elbow: 60 + 4 * w(1, 4) },
          breath: 0.5 - 0.5 * Math.cos(TAU * 7 * p),
          face: { eyes: 0.25, mouth: 0.1, smile: 0.3 * flow },
          drive: { abdom: 0.15 * flow },
          bladder: 1 - smooth(0.25, 0.58, p) + smooth(0.62, 1, p), // độ đầy bàng quang
          flow,
          wet: smooth(0.25, 0.6, p) * (1 - smooth(0.88, 0.98, p)), // độ ướt của tã
        });
      },
    },
    poop: {
      name: 'Ị đùn', period: 10, raw: true, dynamic: true, note: 'cuối chu kỳ thay tã mới',
      angles(p) {
        const w = wave(p);
        // 3 lần rặn: co gối lên bụng, nín thở, cơ bụng co mạnh (tăng áp lực ổ bụng)
        let strain = 0;
        for (const c of [0.22, 0.37, 0.52]) {
          const x = Math.abs(p - c) / 0.065;
          if (x < 1) strain = Math.max(strain, 0.5 + 0.5 * Math.cos(Math.PI * x));
        }
        return baby({
          neck: 18 + 15 * strain,
          R: { hip: 55 + 45 * strain + 3 * w(2, 0), knee: 75 + 30 * strain, ankle: 12 + 8 * strain, shoulder: 15 + 30 * strain, elbow: 70 + 30 * strain },
          L: { hip: 55 + 45 * strain + 3 * w(2, 2), knee: 75 + 30 * strain, ankle: 12 + 8 * strain, shoulder: 15 + 30 * strain, elbow: 70 + 30 * strain },
          breath: 0.5 - 0.5 * Math.cos(TAU * 6 * p),
          face: { eyes: 0.1 + 0.85 * strain, red: 0.9 * strain, mouth: 0.05, brow: strain, grimace: strain },
          drive: { abdom: 0.85 * strain },
          rectum: 1 - smooth(0.2, 0.6, p) + smooth(0.65, 1, p), // độ đầy trực tràng
          poop: smooth(0.2, 0.6, p) * (1 - smooth(0.88, 0.98, p)),
        });
      },
    },
    manual: {
      name: 'Điều khiển tay', period: 1, locomotion: false, manualInput: true,
      values: {
        trunk: 4, lie: 0, neck: 0,
        R: { hip: 0, knee: 0, ankle: 0, shoulder: 0, elbow: 15 },
        L: { hip: 0, knee: 0, ankle: 0, shoulder: 0, elbow: 15 },
      },
      angles() {
        const v = this.values;
        return { trunk: v.trunk, lie: v.lie, neck: v.neck, R: { ...v.R }, L: { ...v.L }, flight: 0 };
      },
    },
  };

  Sim.MOTIONS.squat.dynamic = true;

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
    trunk: [-20, 80], lie: [0, 90], neck: [-40, 60], hip: [-30, 125], knee: [0, 140], ankle: [-40, 30], shoulder: [-50, 170], elbow: [0, 145],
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
    K.headAngle = tr * 0.35 + (A.neck || 0) * r; // đầu gần như giữ thẳng, cộng góc gập cổ
    K.head = add(K.neck, [Math.sin(K.headAngle) * L.head * 0.55, Math.cos(K.headAngle) * L.head * 0.55]);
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
    }
    // nằm: xoay cả người quanh tâm háng ngược chiều kim đồng hồ (90° = nằm ngửa, mặt hướng lên)
    const lie = (A.lie || 0) * r;
    K.lie = A.lie || 0;
    if (lie) {
      const c = Math.cos(lie), sn = Math.sin(lie);
      const rot = (p) => [c * p[0] - sn * p[1], sn * p[0] + c * p[1]];
      K.shoulder = rot(K.shoulder); K.neck = rot(K.neck); K.head = rot(K.head);
      K.headAngle -= lie;
      for (const s of Sim.SIDES) for (const k in K[s]) K[s][k] = rot(K[s][k]);
    }
    if (A.toy) K.toy = A.toy; // đồ chơi treo (toạ độ sau khi xoay, gốc tại háng)
    return K;
  };

  // Điểm trên đầu theo khung đầu: f = hướng mặt, u = hướng đỉnh đầu (mét, cho người lớn, co giãn theo cỡ đầu)
  Sim.headPoint = function (K, f, u) {
    const ha = K.headAngle, s = Sim.S * (Sim.PROFILE.headScale || 1);
    const c = Math.cos(ha), sn = Math.sin(ha);
    return [K.head[0] + (c * f + sn * u) * s, K.head[1] + (-sn * f + c * u) * s];
  };

  // Điểm thấp nhất (local) -> chiều cao khung chậu để cơ thể chạm sàn
  // đứng: bàn chân; nằm: thêm lưng, sau đầu, tay
  Sim.pelvisHeight = function (K, A) {
    let m = Infinity;
    for (const s of Sim.SIDES) m = Math.min(m, K[s].heel[1], K[s].ball[1]);
    if (A.lie > 0) {
      for (const s of Sim.SIDES) m = Math.min(m, K[s].toe[1], K[s].elbow[1], K[s].wrist[1], K[s].hand[1]);
      for (const t of [0.1, 0.5, 0.95]) m = Math.min(m, Sim.segPoint(K, 'trunk', 'R', t, -0.1)[1]);
      m = Math.min(m, K.head[1] - 0.1 * Sim.S * (Sim.PROFILE.headScale || 1));
    }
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
    if (motion.raw) {
      for (const s of Sim.SIDES) for (const j of Sim.JOINTS) {
        const [lo, hi] = Sim.LIMITS[j];
        A[s][j] = Math.max(lo, Math.min(hi, A[s][j]));
      }
      return A;
    }
    const ref = motionRef(motion);
    const g = motion.locomotion ? pf.gait : pf.other;
    for (const s of Sim.SIDES) for (const j of Sim.JOINTS) {
      const a = g.amp[j], o = g.offset[j];
      const v = ref[s][j] + (A[s][j] - ref[s][j]) * a + o;
      const [lo, hi] = Sim.LIMITS[j];
      A[s][j] = Math.max(lo, Math.min(hi, v));
    }
    A.trunk += g.trunkAdd;
    A.flight = (A.flight || 0) * g.amp.flight * Sim.S;
    return A;
  };
  Sim.period = (motion) => motion.period * (motion.manualInput || motion.raw ? 1 : Sim.PROFILE.tempo);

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

  // ---- Bộ phận để quan sát chi tiết ở màn hình Tham số ----
  // focus: điểm phóng to (toạ độ local), zoom: hệ số phóng to, segs: đoạn được làm nổi,
  // joints: khớp hiển thị, muscles: cơ liên quan, mass: đoạn tính khối lượng, grf: có phản lực đất
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  Sim.PARTS = {
    whole: { name: 'Toàn thân' },
    head: { name: 'Đầu – cổ', bones: 'Hộp sọ, xương hàm dưới, 7 đốt sống cổ (C1–C7)', zoom: 3, segs: ['head'], joints: ['neck'], muscles: [], mass: ['head'],
      focus: (K) => mid(K.head, K.neck) },
    trunk: { name: 'Thân – cột sống', bones: '12 đốt sống ngực, 5 đốt thắt lưng, 12 đôi xương sườn, xương ức', zoom: 1.7, segs: ['trunk'], joints: ['lumbar'],
      muscles: ['erector', 'abdom'], mass: ['trunk'], focus: (K) => mid(K.hip, K.shoulder) },
    pelvis: { name: 'Khung chậu – khớp háng', bones: 'Xương chậu, xương cùng, chỏm xương đùi (khớp chỏm cầu)', zoom: 2.8, segs: [], joints: ['hip'],
      muscles: ['iliopsoas', 'glute', 'rectfem', 'hamstr'], mass: [], focus: (K) => K.hip },
    thigh: { name: 'Đùi', bones: 'Xương đùi – xương dài và khỏe nhất cơ thể', zoom: 2.2, segs: ['thigh'], joints: ['hip', 'knee'],
      muscles: ['iliopsoas', 'glute', 'rectfem', 'vastus', 'hamstr'], mass: ['thigh'], focus: (K, s) => mid(K.hip, K[s].knee) },
    knee: { name: 'Khớp gối', bones: 'Lồi cầu xương đùi, mâm chày, xương bánh chè (khớp bản lề)', zoom: 3.4, segs: [], joints: ['knee'],
      muscles: ['rectfem', 'vastus', 'hamstr', 'gastroc'], mass: [], focus: (K, s) => K[s].knee },
    shank: { name: 'Cẳng chân (ống chân dưới)', bones: 'Xương chày (chịu lực), xương mác', zoom: 2.2, segs: ['shank'], joints: ['knee', 'ankle'],
      muscles: ['gastroc', 'soleus', 'tibant'], mass: ['shank'], focus: (K, s) => mid(K[s].knee, K[s].ankle) },
    ankle: { name: 'Cổ chân', bones: 'Xương sên, mắt cá trong (chày), mắt cá ngoài (mác)', zoom: 3.6, segs: [], joints: ['ankle'],
      muscles: ['gastroc', 'soleus', 'tibant'], mass: [], focus: (K, s) => K[s].ankle },
    foot: { name: 'Bàn chân', bones: 'Xương gót, 7 xương cổ chân, 5 xương bàn, 14 đốt ngón', zoom: 3.2, segs: ['foot'], joints: ['ankle'],
      muscles: ['soleus', 'gastroc', 'tibant'], mass: ['foot'], grf: true, focus: (K, s) => mid(K[s].heel, K[s].toe) },
    shoulder: { name: 'Vai', bones: 'Xương bả vai, xương đòn, chỏm xương cánh tay', zoom: 3, segs: [], joints: ['shoulder'],
      muscles: ['deltA', 'deltP', 'biceps', 'triceps'], mass: [], focus: (K) => K.shoulder },
    upper: { name: 'Cánh tay trên', bones: 'Xương cánh tay', zoom: 2.6, segs: ['upper'], joints: ['shoulder', 'elbow'],
      muscles: ['deltA', 'deltP', 'biceps', 'triceps'], mass: ['upper'], focus: (K, s) => mid(K.shoulder, K[s].elbow) },
    elbow: { name: 'Khuỷu tay', bones: 'Đầu dưới xương cánh tay, đầu trên xương quay và xương trụ', zoom: 3.6, segs: [], joints: ['elbow'],
      muscles: ['biceps', 'triceps'], mass: [], focus: (K, s) => K[s].elbow },
    fore: { name: 'Cẳng tay', bones: 'Xương quay, xương trụ', zoom: 2.8, segs: ['fore'], joints: ['elbow'], muscles: ['biceps', 'triceps'],
      mass: ['fore'], focus: (K, s) => mid(K[s].elbow, K[s].wrist) },
    hand: { name: 'Bàn tay', bones: '8 xương cổ tay, 5 xương bàn tay, 14 đốt ngón', zoom: 4, segs: ['hand'], joints: [], muscles: [],
      mass: ['hand'], focus: (K, s) => mid(K[s].wrist, K[s].hand) },
  };

  Sim.muscleEnds = function (K, m, side) {
    return [Sim.segPoint(K, m.a[0], side, m.a[1], m.a[2]), Sim.segPoint(K, m.b[0], side, m.b[1], m.b[2])];
  };

  Sim.setAge(30);
})();
