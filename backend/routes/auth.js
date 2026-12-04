import {Router} from "express";
import bcrypt from "bcryptjs";
import {pool} from "../db.js";
import { logAction } from "../utils/audit.js";
import {createToken} from "../utils/token.js";
import {isUniversityEmail} from "../utils/validation.js";
import {requireAuth} from "../middleware/requireAuth.js";
import { buildProfileUpdates } from "../utils/profileValidation.js";
import { config } from "../config.js";
import { RESEND_COOLDOWN_SECONDS, VERIFY_EMAIL_TTL_HOURS } from "../utils/constants.js";
import { createEmailToken, consumeEmailToken } from "../utils/emailTokens.js";
import { sendMail, verificationEmail } from "../services/mailer.js";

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
        return res.status(400).json({error: "Tüm alanlar zorunludur."});
    }

    if (!isUniversityEmail(email)) {
        return res.status(400).json({
            error: "Sadece @isik.edu.tr veya @isikun.edu.tr adresleriyle kayıt olunabilir.",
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
            return res.status(409).json({error: "Bu e-posta veya öğrenci numarası zaten kayıtlı."});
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
        return res.status(401).json({error: "E-posta veya şifre hatalı."});
    }

    // Şifre doğru ama hesap askıdaysa giriş yok. (Şifre kontrolünden SONRA: yoksa
    // şifreyi bilmeyen biri bu mesajla hesabın askıda olduğunu öğrenebilirdi.)
    if (user.suspended_at) {
        return res.status(403).json({error: "Hesabın askıya alındı. Destek için yöneticiyle iletişime geç."});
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
        return res.status(404).json({error: "Kullanıcı bulunamadı."});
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
    return res.status(409).json({ error: "E-posta adresin zaten doğrulanmış." });
  }
  if (user.last_sent_at && Date.now() - new Date(user.last_sent_at).getTime() < RESEND_COOLDOWN_SECONDS * 1000) {
    return res.status(429).json({ error: "Yeni bir bağlantı istemek için biraz bekle." });
  }

  const emailSent = await sendVerificationEmail(user);
  if (!emailSent) {
    return res.status(503).json({ error: "E-posta şu an gönderilemiyor, lütfen daha sonra tekrar dene." });
  }
  res.json({ message: "Doğrulama bağlantısı e-postana tekrar gönderildi." });
});

export default router;