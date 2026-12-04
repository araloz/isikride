import i18n from "../i18n/index.js";

// Backend'deki rides.status değerleri (002_create_rides.sql ile AYNI olmalı):
// active, full, in_progress, done, cancelled

// Yolculuğun ekranda nasıl görüneceğini tek yerden belirler.
// tone: "" (mavi), "success" (yeşil), "error" (kırmızı), "muted" (gri)
// label seçili dilde gelir.
export function getRideStatusInfo(ride) {
  const t = i18n.t.bind(i18n);
  const departed = new Date(ride.departureTime) <= new Date();

  switch (ride.status) {
    case "cancelled":
      return { label: t("status.cancelled"), tone: "error", open: false };
    case "done":
      return { label: t("status.done"), tone: "muted", open: false };
    case "in_progress":
      return { label: t("status.inProgress"), tone: "success", open: false };
    case "full":
      return { label: t("status.full"), tone: "error", open: false };
    default:
      if (departed) return { label: t("status.departed"), tone: "muted", open: false };
      if (ride.availableSeats <= 0) return { label: t("status.full"), tone: "error", open: false };
      return { label: t("status.seatsLeft", { count: ride.availableSeats }), tone: "", open: true };
  }
}
