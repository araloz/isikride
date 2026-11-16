import express from "express";

const app = express();
const PORT = 4000;

app.use(express.json());

const users = [];
const UNIVERSITY_EMAIL_REGEX =
  /^[a-z0-9._%+-]+@(isik\.edu\.tr|isikun\.edu\.tr)$/i;

app.get("/", (req, res) => {
  res.send("Meraba IşıkRide");
});

app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    message: "IşıkRide API çalışıyor",
    time: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
  });
});

app.post("/api/auth/register", (req, res) => { 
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

  const alreadyExists = users.find((u) => u.email === email.toLowerCase());
  if (alreadyExists) {
    return res
      .status(409)
      .json({ error: "Bu e-posta ile zaten kayıt olunmuş." });
  }

  const newUser = {
    id: users.length + 1,
    fullName,
    studentNumber,
    email: email.toLowerCase(),
    password,
    createdAt: new Date().toISOString(),
  };
  users.push(newUser);

  res.status(201).json({
    message: "Kayıt başarılı.",
    user: {
      id: newUser.id,
      fullName: newUser.fullName,
      email: newUser.email,
    },
  });
});

app.listen(PORT, () => {
  console.log(`Sunucu çalışıyor: http://localhost:${PORT}`);
});
