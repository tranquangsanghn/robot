/* =====================================================================
 * env.js – Môi trường trong hộp: trọng lực, mặt đất (bề mặt), không khí
 *
 * Hộp là một phòng thí nghiệm độc lập "ngoài không gian": mặc định đặt
 * trọng lực + mặt đất của Trái Đất, có thể tắt / đổi từng tác động.
 * Chỉ tính toán, không đụng DOM.
 * ===================================================================== */
(function () {
  const Sim = window.Sim;
  Sim.G0 = 9.81; // trọng trường chuẩn Trái Đất (m/s²): mốc cho "× trọng lượng" và chuẩn hoá

  // gia tốc trọng trường bề mặt (m/s², NASA planetary fact sheet) và mật độ khí quyển bề mặt (kg/m³, gần đúng)
  Sim.GRAVITY = {
    earth: { name: 'Trái Đất', g: 9.81, rho: 1.225 },
    moon: { name: 'Mặt Trăng', g: 1.62, rho: 0 },
    mars: { name: 'Sao Hỏa', g: 3.71, rho: 0.02 },
    venus: { name: 'Sao Kim', g: 8.87, rho: 65 },
    jupiter: { name: 'Sao Mộc', g: 24.79, rho: 0.16 },
  };

  // Bề mặt (giá trị gần đúng theo bảng ma sát / cản lăn phổ thông):
  //  mu: hệ số ma sát nghỉ đế giày / lốp / bàn chân với mặt
  //  e: hệ số phục hồi khi bóng nảy (nhân với hệ số của bóng)
  //  crr: hệ số cản lăn (lốp xe, bóng)
  //  sink: độ lún của bàn chân / bánh xe (m)
  Sim.SURFACES = {
    concrete: { name: 'Bê tông', mu: 0.8, e: 0.85, crr: 0.012, sink: 0, color: ['#2f3846', '#465264'], line: 'rgba(160,190,220,0.12)' },
    wood: { name: 'Sàn gỗ', mu: 0.5, e: 0.9, crr: 0.01, sink: 0, color: ['#4a3826', '#6e5438'], line: 'rgba(30,18,8,0.35)' },
    grass: { name: 'Cỏ', mu: 0.55, e: 0.6, crr: 0.06, sink: 0.01, color: ['#2a4d25', '#3f7436'], line: 'rgba(120,200,110,0.15)' },
    sand: { name: 'Cát', mu: 0.6, e: 0.3, crr: 0.25, sink: 0.03, color: ['#7d6942', '#a88f5c'], line: 'rgba(255,230,170,0.12)' },
    ice: { name: 'Băng', mu: 0.05, e: 0.75, crr: 0.01, sink: 0, color: ['#557a96', '#a5cde4'], line: 'rgba(255,255,255,0.25)' },
    rubber: { name: 'Đệm cao su', mu: 0.9, e: 0.97, crr: 0.03, sink: 0.02, color: ['#3a2a40', '#5a4066'], line: 'rgba(230,180,255,0.12)' },
  };

  // hộp thí nghiệm (m): nửa bề rộng (đổi theo model), chiều cao, độ sâu phối cảnh của tường sau / mặt trước
  Sim.BOX = { halfW: 3.2, height: 2.6, back: 0.7, front: 1.32 };

  Sim.ENV = { gravity: true, planet: 'earth', ground: true, surface: 'concrete', air: true };
  Sim.setEnv = function (o) {
    Object.assign(Sim.ENV, o || {});
    const E = Sim.ENV, pl = Sim.GRAVITY[E.planet];
    Sim.G = E.gravity ? pl.g : 0; // trọng trường hiện tại trong hộp
    Sim.SURF = Sim.SURFACES[E.surface];
    Sim.RHO = E.air ? (pl.rho || 0) : 0; // mật độ không khí trong hộp
  };
  Sim.setEnv();

  // ---- Trạng thái "lơ lửng" dùng chung cho người / chó ----
  // h: độ cao thêm so với tư thế đứng trên sàn (m), vh: vận tốc đứng, rot / w: góc xoay (rad) quanh trọng tâm
  Sim.newAir = () => ({ h: 0, vh: 0, rot: 0, w: 0, supported: true });

  // Bước thời gian; trả về true nếu cơ thể đang đứng trên sàn (tư thế động học bình thường)
  Sim.airStep = function (air, dt) {
    const g = Sim.G, ground = Sim.ENV.ground;
    if (ground && g > 0 && air.h <= 1e-3 && air.vh <= 0 && Math.abs(air.rot) < 0.03) {
      air.h = 0; air.vh = 0; air.rot = 0; air.w = 0;
      return (air.supported = true);
    }
    // vừa mất trọng lực khi đang đứng: lực đạp nhẹ của chân làm cơ thể rời sàn và xoay chậm
    if (air.supported && g === 0 && ground) { air.vh = 0.12; air.w = 0.12; }
    air.supported = false;
    air.vh -= g * dt;
    air.h += air.vh * dt;
    if (g > 0) { air.rot *= Math.exp(-2.5 * dt); air.w = 0; } // gần đúng: cơ thể tự lấy lại tư thế đứng khi rơi
    else air.rot += air.w * dt;
    return false;
  };

  // Giới hạn trong hộp sau khi đã biết khung bao (minY, maxY) của tư thế (toạ độ thế giới)
  // - chạm sàn: đẩy lên; chạm trần: bật lại; không có sàn và rơi hết khỏi hộp: đặt lại sát trần
  Sim.airBounds = function (air, minY, maxY, ceiling) {
    const g = Sim.G;
    if (air.supported) return;
    if (Sim.ENV.ground && minY < 0) {
      air.h -= minY;
      if (air.vh < 0) air.vh = g > 0 ? 0 : -0.5 * air.vh;
    }
    if (maxY > ceiling) {
      air.h -= maxY - ceiling;
      if (air.vh > 0) air.vh = -0.5 * air.vh;
    }
    if (!Sim.ENV.ground && maxY < -0.4) {
      air.h += ceiling - 0.05 - maxY;
      air.vh = 0;
      air.respawns = (air.respawns || 0) + 1;
    }
  };
})();
