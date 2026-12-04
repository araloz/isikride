import {Router} from "express";
import bcrypt from "bcryptjs";
import {pool} from "../db.js";
import { logAction } from "../utils/audit.js";
import {createToken} from "../utils/token.js";
import {isUniversityEmail} from "../utils/validation.js";
import {requireAuth} from "../middleware/requireAuth.js";
import { buildProfileUpdates } from "../utils/profileValidation.js";
import { config } from "../config.js";
import {
  MIN_PASSWORD_LENGTH,
  RESEND_COOLDOWN_SECONDS,
  RESET_PASSWORD_TTL_MINUTES,
  VERIFY_EMAIL_TTL_HOURS,
} from "../utils/constants.js";
import { createEmailToken, consumeEmailToken } from "../utils/emailTokens.js";
import { passwordChangedEmail, resetPasswordEmail, sendMail, verificationEmail } from "../services/mailer.js";

const router = Router();

// Doğrulama kodu üretip maille gönderir. Mail gönderildiyse true.
async function sendVerificationEmail(user) {
  const token = await createEmailToken(pool, user.id, "verify_email", VERIFY_EMAIL_TTL_HOURS * 60);
  const link = `${config.apiUrl}/api/auth/verify-email?token=${token}`;
  return sendMail({ to: user.email, ...verificationEmail(user.full_name, link) });
}

// Bağlantıya tarayıcıda tıklanınca gösterilecek basit sayfa.
function resultPage(title, message) {
  return `<!doctype html><html lang="tr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title></head>
<body style="font-family:system-ui,sans-serif;max-width:420px;margin:15vh auto;padding:0 16px;text-align:center">
<h1 style="color:#16315b">${title}</h1><p>${message}</p>
<p><a href="${config.appUrl}/login">IşıkRide'a dön</a></p></body></html>`;
}

router.post("/register", async (req, res) => {
    const {fullName, studentNumber, email, password} = req.body;

    if (!fullName || !studentNumber || !email || !password) {
        return res.status(400).json({error: "Tüm alanlar zorunludur.", code: "MISSING_FIELDS"});
    }

    if (!isUniversityEmail(email)) {
        return res.status(400).json({
            error: "Sadece @isik.edu.tr veya @isikun.edu.tr adresleriyle kayıt olunabilir.", code: "EMAIL_DOMAIN_NOT_ALLOWED",
        });
    }

    if (password.length < 8) {
        return res.status(400).json({error: "Şifre en az 8 karakter olmalıdır."});
    }

    const passwordHash = await bcrypt.hash(password, 10);

    try {
        const result = await pool.query(
            `INSERT INTO users (full_name, student_id, email, password_hash)
             VALUES ($1, $2, $3, $4)
             RETURNING id, full_name, email, role, email_verified, created_at`,
            [fullName, studentNumber, email.toLowerCase(), passwordHash],
        );
        const user = result.rows[0];

        // Doğrulama maili. Gönderilemese bile kayıt başarılı (sonra tekrar istenebilir).
        const emailSent = await sendVerificationEmail(user);

        res.status(201).json({
            message: emailSent
                ? "Kayıt başarılı. E-posta adresine bir doğrulama bağlantısı gönderdik."
                : "Kayıt başarılı, ancak doğrulama e-postası gönderilemedi. Daha sonra tekrar isteyebilirsin.",
            user,
            emailSent,
        });
    }catch(err){
        if(err.code === "23505") {
            return res.status(409).json({error: "Bu e-posta veya öğrenci numarası zaten kayıtlı.", code: "ACCOUNT_EXISTS"});
        }
        throw err;
    }
});

router.post("/login", async (req, res) => {
    const {email, password} = req.body;

    if (!email || !password) {
        return res.status(400).json({error: "E-posta ve şifre zorunludur."});
    }

    const result = await pool.query(
                "SELECT id, full_name, email, role, password_hash, suspended_at FROM users WHERE email = $1",
        [email.toLowerCase()],
    );
    const user = result.rows[0];

    const passwordOk = user ? await bcrypt.compare(password, user.password_hash) : false;

    if (!passwordOk) {
        await logAction(pool, {
            userId: user?.id ?? null,
            action: "auth.login_failed",
            details: { email: email.toLowerCase() },
            req,
        });
        return res.status(401).json({error: "E-posta veya şifre hatalı.", code: "INVALID_CREDENTIALS"});
    }

    // Şifre doğru ama hesap askıdaysa giriş yok. (Şifre kontrolünden SONRA: yoksa
    // şifreyi bilmeyen biri bu mesajla hesabın askıda olduğunu öğrenebilirdi.)
    if (user.suspended_at) {
        return res.status(403).json({error: "Hesabın askıya alındı. Destek için yöneticiyle iletişime geç.", code: "ACCOUNT_SUSPENDED"});
    }

    const token = createToken(user);

    res.json({
        token,
        user: {
            id: user.id,
            fullName: user.full_name,
            email: user.email,
            role: user.role
        }
    });
});

router.get("/me", requireAuth, async (req, res) => {
    const result = await pool.query(
        `SELECT id, full_name, student_id, email, email_verified, role, avg_rating, created_at,
            phone_number, bio, preferences, car_model, car_color, car_plate
        FROM users WHERE id = $1`,
        [req.user.id]
    );
    const user = result.rows[0];
    
    if (!user) {
        return res.status(404).json({error: "Kullanıcı bulunamadı.", code: "USER_NOT_FOUND"});
    }

    res.json({user});
});

// PATCH /api/auth/me → kendi profilimi güncelle
// body (hepsi isteğe bağlı): { fullName, phoneNumber, bio, preferences, carModel, carColor, carPlate }
router.patch("/me", requireAuth, async (req, res) => {
  const result = buildProfileUpdates(req.body);
  if (result.error) {
    return res.status(400).json({ error: result.error });
  }

  // { car_model: "Clio", car_plate: "34 ABC 123" } →
  //   "car_model = $2, car_plate = $3"  ve  değerler ["Clio", "34 ABC 123"]
  // Sütun adları kullanıcıdan değil buildProfileUpdates'ten geliyor (sabit liste), bu yüzden güvenli.
  const columns = Object.keys(result.updates);
  const values = Object.values(result.updates);
  const setClause = columns.map((column, i) => `${column} = $${i + 2}`).join(", ");

  const updated = await pool.query(
    `UPDATE users SET ${setClause}
     WHERE id = $1
     RETURNING id, full_name, student_id, email, email_verified, role, avg_rating, created_at,
               phone_number, bio, preferences, car_model, car_color, car_plate`,
    [req.user.id, ...values],
  );

  res.json({ message: "Profilin güncellendi.", user: updated.rows[0] });
});

// GET /api/auth/verify-email?token=... → maildeki bağlantı (tarayıcıda açılır, HTML döner)
router.get("/verify-email", async (req, res) => {
  const userId = await consumeEmailToken(pool, req.query.token, "verify_email");
  if (!userId) {
    return res
      .status(400)
      .send(resultPage("Bağlantı geçersiz", "Bu doğrulama bağlantısı geçersiz, kullanılmış ya da süresi dolmuş. Uygulamadan yeni bir bağlantı isteyebilirsin."));
  }

  await pool.query("UPDATE users SET email_verified = true WHERE id = $1", [userId]);
  await logAction(pool, { userId, action: "user.email_verified", req });

  res.send(resultPage("E-posta doğrulandı ✓", "Işık Üniversitesi e-posta adresin doğrulandı. Artık IşıkRide'ı kullanabilirsin."));
});

// POST /api/auth/resend-verification → doğrulama mailini tekrar gönder
router.post("/resend-verification", requireAuth, async (req, res) => {
  const result = await pool.query(
    `SELECT u.id, u.full_name, u.email, u.email_verified,
            (SELECT max(created_at) FROM email_tokens t
               WHERE t.user_id = u.id AND t.purpose = 'verify_email') AS last_sent_at
     FROM users u WHERE u.id = $1`,
    [req.user.id],
  );
  const user = result.rows[0];

  if (user.email_verified) {
    return res.status(409).json({ error: "E-posta adresin zaten doğrulanmış.", code: "EMAIL_ALREADY_VERIFIED" });
  }
  if (user.last_sent_at && Date.now() - new Date(user.last_sent_at).getTime() < RESEND_COOLDOWN_SECONDS * 1000) {
    return res.status(429).json({ error: "Yeni bir bağlantı istemek için biraz bekle.", code: "RESEND_TOO_SOON" });
  }

  const emailSent = await sendVerificationEmail(user);
  if (!emailSent) {
    return res.status(503).json({ error: "E-posta şu an gönderilemiyor, lütfen daha sonra tekrar dene.", code: "EMAIL_SEND_FAILED" });
  }
  res.json({ message: "Doğrulama bağlantısı e-postana tekrar gönderildi." });
});

// ---------- Şifremi unuttum ----------

// Maildeki kod sadece bu karakterlerden oluşur (base64url). Sayfaya koymadan önce kontrol
// ediyoruz: biri bağlantıya kod yerine HTML/JS yazıp bizim sayfamızda çalıştıramasın (XSS).
const TOKEN_FORMAT = /^[A-Za-z0-9_-]{20,100}$/;

// POST /api/auth/forgot-password → sıfırlama bağlantısı gönder
// body: { email }
router.post("/forgot-password", async (req, res) => {
  const { email } = req.body;
  if (typeof email !== "string" || email.trim() === "") {
    return res.status(400).json({ error: "E-posta zorunludur." });
  }

  // Kayıtlı olsun olmasın HEP AYNI cevap: kimin sistemde olduğu öğrenilemesin.
  const answer = { message: "Bu e-posta kayıtlıysa şifre sıfırlama bağlantısı gönderdik." };

  const result = await pool.query(
    `SELECT u.id, u.full_name, u.email, u.suspended_at,
            (SELECT max(created_at) FROM email_tokens t
               WHERE t.user_id = u.id AND t.purpose = 'reset_password') AS last_sent_at
     FROM users u WHERE u.email = $1`,
    [email.trim().toLowerCase()],
  );
  const user = result.rows[0];

  const recentlySent =
    user?.last_sent_at && Date.now() - new Date(user.last_sent_at).getTime() < RESEND_COOLDOWN_SECONDS * 1000;

  if (user && !user.suspended_at && !recentlySent) {
    const token = await createEmailToken(pool, user.id, "reset_password", RESET_PASSWORD_TTL_MINUTES);
    const link = `${config.apiUrl}/api/auth/reset-password?token=${token}`;
    // await YOK: mail gönderimini beklersek cevap süresi "bu e-posta kayıtlı" diye ele verir.
    sendMail({ to: user.email, ...resetPasswordEmail(user.full_name, link) });
    await logAction(pool, { userId: user.id, action: "auth.password_reset_requested", req });
  }

  res.json(answer);
});

// GET /api/auth/reset-password?token=... → maildeki bağlantı: yeni şifre formu (HTML)
// (Frontend kendi ekranını yaparsa doğrudan aşağıdaki POST adresini kullanabilir.)
router.get("/reset-password", (req, res) => {
  const token = req.query.token;
  if (typeof token !== "string" || !TOKEN_FORMAT.test(token)) {
    return res.status(400).send(resultPage("Bağlantı geçersiz", "Bu şifre sıfırlama bağlantısı geçersiz."));
  }

  res.send(`<!doctype html><html lang="tr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Şifre sıfırlama</title></head>
<body style="font-family:system-ui,sans-serif;max-width:380px;margin:12vh auto;padding:0 16px">
<h1 style="color:#16315b">Yeni şifre belirle</h1>
<form id="f">
  <p><input id="p1" type="password" placeholder="Yeni şifre (en az ${MIN_PASSWORD_LENGTH} karakter)" style="width:100%;padding:10px" required></p>
  <p><input id="p2" type="password" placeholder="Yeni şifre (tekrar)" style="width:100%;padding:10px" required></p>
  <p><button style="width:100%;padding:10px;background:#1d5bc6;color:#fff;border:0;border-radius:8px">Şifremi değiştir</button></p>
</form>
<p id="msg"></p>
<script>
  document.getElementById("f").addEventListener("submit", async (e) => {
    e.preventDefault();
    const msg = document.getElementById("msg");
    const p1 = document.getElementById("p1").value, p2 = document.getElementById("p2").value;
    if (p1 !== p2) { msg.textContent = "Şifreler aynı değil."; return; }
    const r = await fetch("/api/auth/reset-password", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: "${token}", newPassword: p1 }),
    });
    const data = await r.json();
    msg.textContent = data.message || data.error;
    if (r.ok) document.getElementById("f").remove();
  });
</script>
</body></html>`);
});

// POST /api/auth/reset-password → yeni şifreyi kaydet
// body: { token, newPassword }
router.post("/reset-password", async (req, res) => {
  const { token, newPassword } = req.body;

  if (typeof newPassword !== "string" || newPassword.length < MIN_PASSWORD_LENGTH) {
    return res.status(400).json({ error: `Şifre en az ${MIN_PASSWORD_LENGTH} karakter olmalıdır.` });
  }

  const userId = await consumeEmailToken(pool, token, "reset_password");
  if (!userId) {
    return res.status(400).json({ error: "Bağlantı geçersiz, kullanılmış ya da süresi dolmuş. Yeni bir bağlantı iste.", code: "INVALID_OR_EXPIRED_TOKEN" });
  }

  const passwordHash = await bcrypt.hash(newPassword, 10);
  // Maildeki bağlantıyı açabildiğine göre e-posta da onun: doğrulanmış sayılır.
  const result = await pool.query(
    `UPDATE users
     SET password_hash = $2, password_changed_at = now(), email_verified = true
     WHERE id = $1
     RETURNING full_name, email`,
    [userId, passwordHash],
  );

  await logAction(pool, { userId, action: "auth.password_reset", req });
  // Güvenlik bildirimi: şifre değişti (sahibi değilse fark etsin).
  sendMail({ to: result.rows[0].email, ...passwordChangedEmail(result.rows[0].full_name) });

  res.json({ message: "Şifren değiştirildi. Yeni şifrenle giriş yapabilirsin." });
});

export default router;