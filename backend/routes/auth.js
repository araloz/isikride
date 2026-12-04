import {Router} from "express";
import bcrypt from "bcryptjs";
import {pool} from "../db.js";
import { logAction } from "../utils/audit.js";
import {createToken} from "../utils/token.js";
import {isUniversityEmail} from "../utils/validation.js";
import {requireAuth} from "../middleware/requireAuth.js";
import { buildProfileUpdates } from "../utils/profileValidation.js";

const router = Router();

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
             RETURNING id, full_name, email, role, created_at`,
            [fullName, studentNumber, email.toLowerCase(), passwordHash],
        );
        res.status(201).json({message: "Kayıt başarılı.", user: result.rows[0]});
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
        `SELECT id, full_name, student_id, email, role, avg_rating, created_at,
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
     RETURNING id, full_name, student_id, email, role, avg_rating, created_at,
               phone_number, bio, preferences, car_model, car_color, car_plate`,
    [req.user.id, ...values],
  );

  res.json({ message: "Profilin güncellendi.", user: updated.rows[0] });
});

export default router;