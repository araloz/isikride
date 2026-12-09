-- Proje ekibinin iki hesabını yönetici (admin) yapar.
-- Render her açılışta migration'ları çalıştırdığı için canlı veritabanında da uygulanır.
-- Hesap o an yoksa (henüz kayıt olunmamışsa) hiçbir şey değişmez.
UPDATE users
SET role = 'admin'
WHERE lower(email) IN ('22comp1039@isik.edu.tr', '22soft1005@isik.edu.tr');
