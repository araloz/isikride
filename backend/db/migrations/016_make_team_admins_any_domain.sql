-- 015 sadece @isik.edu.tr adreslerini kapsıyordu; öğrenci hesapları @isikun.edu.tr ile de
-- açılabildiği için iki uzantıyı da kapsayacak şekilde tekrar uygulanır (büyük/küçük harf fark etmez).
UPDATE users
SET role = 'admin'
WHERE lower(split_part(email, '@', 1)) IN ('22comp1039', '22soft1005')
  AND lower(split_part(email, '@', 2)) IN ('isik.edu.tr', 'isikun.edu.tr');
