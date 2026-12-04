// Yolculuk durum makinesi: hangi işlem hangi durumdan hangi duruma götürür.
//
//   active/full ── start ──▶ in_progress ── finish ──▶ done
//   active/full ── cancel ─▶ cancelled
//
// timestampColumn: geçiş anının yazılacağı sütun (kod içinden geliyor, kullanıcıdan DEĞİL).
export const RIDE_TRANSITIONS = {
  start: {
    from: ["active", "full"],
    to: "in_progress",
    timestampColumn: "started_at",
    message: "Yolculuk başladı. İyi yolculuklar!",
  },
  finish: {
    from: ["in_progress"],
    to: "done",
    timestampColumn: "finished_at",
    message: "Yolculuk tamamlandı.",
  },
  cancel: {
    from: ["active", "full"],
    to: "cancelled",
    timestampColumn: "cancelled_at",
    message: "Yolculuk iptal edildi.",
  },
};

// Hata mesajlarında göstermek için Türkçe durum adları.
export const RIDE_STATUS_LABELS = {
  active: "aktif",
  full: "dolu",
  in_progress: "yolda",
  done: "tamamlandı",
  cancelled: "iptal edildi",
};