// Bir yolculuğa koltuk geri verir (istek reddedildi, iptal edildi ya da süresi doldu).
// Yolculuk "full" ise tekrar "active" olur. Transaction içindeki client ile çağrılır.
export async function releaseSeats(client, rideId, seats) {
  await client.query(
    `UPDATE rides
     SET available_seats = available_seats + $2,
         status = CASE WHEN status = 'full' THEN 'active' ELSE status END
     WHERE id = $1`,
    [rideId, seats],
  );
}