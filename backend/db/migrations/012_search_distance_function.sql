-- Arama için iki koordinat arasındaki YAKLAŞIK mesafe (km).
-- Şehir ölçeğinde (birkaç on km) Haversine'e çok yakın sonuç verir ama çok daha basit:
-- enlem farkı × 111,32 km, boylam farkı da enleme göre küçültülür (kutuplara doğru daralır).
CREATE FUNCTION approx_distance_km(lat1 NUMERIC, lng1 NUMERIC, lat2 NUMERIC, lng2 NUMERIC)
RETURNS DOUBLE PRECISION
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT 111.32 * sqrt(
    power(lat2 - lat1, 2) +
    power((lng2 - lng1) * cos(radians((lat1 + lat2) / 2)), 2)
  )
$$;
