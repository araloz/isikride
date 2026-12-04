// Her hata cevabında makine tarafından okunabilir bir "code" olsun:
//   { "error": "Yeterli boş koltuk kalmadı.", "code": "SEATS_UNAVAILABLE" }
// Frontend Türkçe mesaja değil koda bakarak karar verir (ve isterse mesajı başka dile çevirir).
//
// Route'lar önemli hatalara kendi kodunu koyar. Kod koymayı unuttuğu hatalara bu ara katman,
// HTTP durum koduna göre genel bir kod ekler — böylece hiçbir hata kodsuz kalmaz.

const DEFAULT_CODES = {
  400: "VALIDATION_ERROR",
  401: "AUTH_REQUIRED",
  403: "FORBIDDEN",
  404: "NOT_FOUND",
  409: "CONFLICT",
  429: "TOO_MANY_REQUESTS",
  500: "INTERNAL_ERROR",
  503: "SERVICE_UNAVAILABLE",
};

export function addErrorCodes(req, res, next) {
  const originalJson = res.json.bind(res);

  // res.json'u "sarıyoruz": önce gövdeye bakıp gerekirse code ekliyor, sonra asıl res.json'u çağırıyoruz.
  res.json = (body) => {
    if (body && typeof body === "object" && body.error && !body.code) {
      body = { ...body, code: DEFAULT_CODES[res.statusCode] || "ERROR" };
    }
    return originalJson(body);
  };

  next();
}
