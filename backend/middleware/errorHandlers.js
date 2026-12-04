export function notFound(req, res) {
  res.status(404).json({ error: "Böyle bir adres yok.", code: "ROUTE_NOT_FOUND" });
}

export function errorHandler(err, req, res, next) {
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Gönderilen veri geçerli JSON değil.", code: "INVALID_JSON" });
  }

  console.error("Beklenmeyen hata:", err);
  res.status(500).json({ error: "Sunucuda beklenmeyen bir hata oluştu.", code: "INTERNAL_ERROR" });
}