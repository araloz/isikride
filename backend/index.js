import express from "express";
import bcrypt from "bcryptjs";
import { pool } from "./db.js";
import { createToken, requireAuth } from "./auth.js";

const app = express();
const PORT = process.env.PORT || 4000;

app.use(express.json());

const UNIVERSITY_EMAIL_REGEX =
  /^[a-z0-9._%+-]+@(isik\.edu\.tr|isikun\.edu\.tr)$/i;

app.get("/", (req, res) => {
  res.send("Merhaba, IşıkRide!");
});

app.get("/api/health", async (req, res) => {
  let database = "ok";
  try {
    await pool.query("SELECT 1");
  } catch (err) {
    database = "hata: " + err.message;
  }

  res.json({
    status: database === "ok" ? "ok" : "degraded",
    database,
    time: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
  });
});

app.post("/api/auth/register", async (req, res) => {
  const { fullName, studentNumber, email, password } = req.body;

  if (!fullName || !studentNumber || !email || !password) {
    return res.status(400).json({ error: "Tüm alanlar zorunludur." });
  }

  if (!UNIVERSITY_EMAIL_REGEX.test(email)) {
    return res.status(400).json({
      error:
        "Sadece @isik.edu.tr veya @isikun.edu.tr adresleriyle kayıt olunabilir.",
    });
  }

  if (password.length < 8) {
    return res.status(400).json({ error: "Şifre en az 8 karakter olmalıdır." });
  }

  const passwordHash = await bcrypt.hash(password, 10);

  try {
    const result = await pool.query(
      `INSERT INTO users (full_name, student_id, email, password_hash)
       VALUES ($1, $2, $3, $4)
       RETURNING id, full_name, email, role, created_at`,
      [fullName, studentNumber, email.toLowerCase(), passwordHash],
    );

    res.status(201).json({ message: "Kayıt başarılı.", user: result.rows[0] });
  } catch (err) {
    if (err.code === "23505") {
      return res
        .status(409)
        .json({ error: "Bu e-posta veya öğrenci numarası zaten kayıtlı." });
    }
    throw err;
  }
});

app.post("/api/auth/login", async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: "E-posta ve şifre zorunludur." });
  }

  const result = await pool.query(
    "SELECT id, full_name, email, role, password_hash FROM users WHERE email = $1",
    [email.toLowerCase()],
  );
  const user = result.rows[0];

  const passwordOk = user
    ? await bcrypt.compare(password, user.password_hash)
    : false;

  if (!passwordOk) {
    return res.status(401).json({ error: "E-posta veya şifre hatalı." });
  }

  const token = createToken(user);

  res.json({
    token,
    user: {
      id: user.id,
      fullName: user.full_name,
      email: user.email,
      role: user.role,
    },
  });
});

app.get("/api/auth/me", requireAuth, async (req, res) => {
  const result = await pool.query(
    `SELECT id, full_name, student_id, email, role, avg_rating, created_at
     FROM users WHERE id = $1`,
    [req.user.id],
  );

  const user = result.rows[0];

  if (!user) {
    return res.status(404).json({ error: "Kullanıcı bulunamadı." });
  }

  res.json({ user });
});

app.listen(PORT, () => {
  console.log(`Sunucu çalışıyor: http://localhost:${PORT}`);
});
