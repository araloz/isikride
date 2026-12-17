# IşıkRide

**Işık Üniversitesi öğrencilerine özel kampüs yolculuk paylaşım uygulaması.**

Arabası olan öğrenci boş koltuğunu ilan eder, aynı yöne giden öğrenciler koltuk ister; sürücü onaylar, birlikte yola çıkarlar. Uygulamaya sadece `@isik.edu.tr` ve `@isikun.edu.tr` adresleriyle doğrulanmış öğrenciler katılabilir.

🔗 **Canlı:** https://isikride.onrender.com

> COMP/SOFT 4902/4912 Bitirme Projesi — Işık Üniversitesi
> Fatma Rabia Özden (22SOFT1005) · Aral Özokçular (22COMP1039)

---

## İçindekiler

- [Özellikler](#özellikler)
- [Teknolojiler](#teknolojiler)
- [Mimari](#mimari)
- [Kurulum (kendi bilgisayarında çalıştırma)](#kurulum-kendi-bilgisayarında-çalıştırma)
- [Demo hesapları](#demo-hesapları)
- [Testler](#testler)
- [Canlıya alma (Render)](#canlıya-alma-render)
- [Klasör yapısı](#klasör-yapısı)
- [Önemli kurallar](#önemli-kurallar)

---

## Özellikler

| | |
|---|---|
| 🎓 **Sadece Işık öğrencileri** | Okul e-postasına gelen 6 haneli kodla kayıt; doğrulanmamış hesap ilan veremez, koltuk isteyemez. |
| 🔎 **Yolculuk arama** | Kalkış/varış noktasına yakınlık (ara duraklar dahil), tarih, saat aralığı, koltuk sayısı ve sürücü puanına göre filtre; harita üzerinde gösterim. |
| 🚗 **İlan verme** | Kalkış, varış, en fazla 5 ara durak, kalkış zamanı, koltuk sayısı ve not. |
| 💺 **Koltuk isteği** | Yolcu istek atar, koltuk ayrılır; sürücü 30 dakika içinde onaylamazsa istek kendiliğinden düşer ve koltuk geri açılır. |
| 💬 **Anlık mesajlaşma** | Sürücü ile yolcu arasında WebSocket ile anlık sohbet, okundu bilgisi, okunmamış mesaj sayısı. |
| 📍 **Canlı takip** | Sürücünün konumu yolculara ve yöneticiye canlı gösterilir; kalan mesafe, tahmini varış, "rotadan saptı", "uzun süre durdu", "sinyal yok" uyarıları. |
| ⭐ **Değerlendirme** | Yolculuk bitince sürücü ile yolcular birbirini 1–5 yıldız ve etiketlerle puanlar. |
| 🚩 **Güvenlik bildirimi** | Yolculuktaki bir sorunu ya da kişiyi yöneticiye bildirme. |
| 🛡️ **Yönetici paneli** | Tıklanabilir özet sayılar, bildirimleri kapatma, kullanıcı arama ve askıya alma, yolculuk ve istek listeleri, canlı harita, işlem kayıtları (audit log). |
| 🌍 **11 dil** | Türkçe, İngilizce, Arapça, Farsça, Azerbaycanca, Almanca, Fransızca, İspanyolca, Rusça, Çince, Japonca (Arapça ve Farsça sağdan sola). |
| 🔐 **Güvenlik ve KVKK** | Şifreler bcrypt ile saklanır; e-posta, öğrenci numarası ve telefon başkalarına gösterilmez; plaka ve canlı konum sadece yolculuğa katılanlara açıktır. |

## Teknolojiler

| Katman | Kullanılan |
|---|---|
| Frontend | React 19, Vite, React Router, react-i18next, Leaflet (react-leaflet), Socket.IO istemcisi |
| Backend | Node.js 22, Express 5, Socket.IO, JWT (jsonwebtoken), bcryptjs |
| Veritabanı | PostgreSQL 16 (kendi SQL migration dosyalarımız) |
| Harita ve rota | OpenStreetMap, OSRM (rota ve varış tahmini) |
| E-posta | EmailJS / Gmail API / Brevo (canlı), Mailpit (geliştirme) |
| Test | Node'un kendi test aracı (`node:test`) + supertest |
| Yayın | Render (backend: Node, frontend: Docker + nginx, veritabanı: PostgreSQL) |

## Mimari

```
 Tarayıcı (React)
     │  /api/...  (REST, JSON)        /socket.io  (WebSocket: sohbet, canlı konum)
     ▼                                       ▼
 ┌──────────────────────────── nginx (canlıda) / Vite (geliştirmede) ─────────┐
 └──────────────────────────────────────┬─────────────────────────────────────┘
                                        ▼
                      Express + Socket.IO (backend, tek port)
                        │            │               │
                        ▼            ▼               ▼
                   PostgreSQL     OSRM (rota)    Mail servisi
```

- Frontend, isteklerini aynı adresteki `/api` ve `/socket.io` yollarına gönderir. Geliştirmede Vite, canlıda nginx bunları backend'e iletir; bu yüzden CORS ayarı gerekmez.
- Her istekte kullanıcının güncel durumu (askıda mı, rolü ne, şifresi değişti mi) veritabanından okunur. Bir hesap askıya alınınca elindeki oturum da hemen geçersiz olur.
- Koltuk ayırma işlemleri veritabanı kilidiyle (`SELECT ... FOR UPDATE`) yapılır; aynı anda gelen iki istek son koltuğu ikisine birden veremez.
- Arka planda çalışan bir görev (timeout worker) her 15 saniyede süresi dolan koltuk isteklerini iptal eder.

## Kurulum (kendi bilgisayarında çalıştırma)

### Gerekenler

- [Node.js](https://nodejs.org) **22.9 veya üstü** (`node -v` ile kontrol et)
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (PostgreSQL ve Mailpit için)
- Git

### 1. Projeyi indir

```bash
git clone https://github.com/araloz/isikride.git
cd isikride
```

### 2. Veritabanını ve sahte mail kutusunu başlat

Docker Desktop açıkken:

```bash
docker compose up -d
```

Bu komut iki şey açar:
- **PostgreSQL** → `localhost:5433` (kullanıcı `isikride`, şifre `isikride_dev`)
- **Mailpit** → uygulamanın gönderdiği mailleri (kayıt kodu, şifre sıfırlama) **http://localhost:8025** adresinde görürsün. Gerçek mail gönderilmez.

### 3. Backend

```bash
cd backend
npm install
cp .env.example .env          # Windows: copy .env.example .env
```

`.env` dosyasını açıp `JWT_SECRET` satırına rastgele uzun bir yazı koy. Üretmek için:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Diğer ayarlar geliştirme için hazır. Her ayarın açıklaması `.env.example` içinde.

```bash
npm run migrate   # tabloları kurar (db/migrations içindeki dosyalar sırayla)
npm run seed      # isteğe bağlı: demo kullanıcıları ve yolculukları ekler
npm run dev       # sunucu: http://localhost:4000  (dosya değişince kendini yeniden başlatır)
```

Çalıştığını görmek için: http://localhost:4000/api/health

### 4. Frontend

Yeni bir terminalde:

```bash
cd frontend
npm install
npm run dev       # http://localhost:5173
```

Tarayıcıda **http://localhost:5173** adresini aç. Kayıt olurken gelen kodu Mailpit'te (http://localhost:8025) görebilir ya da aşağıdaki demo hesaplarıyla giriş yapabilirsin.

## Demo hesapları

`npm run seed` komutu (backend klasöründe) sunum ve deneme için hazır veri ekler. **Bütün hesapların şifresi: `demo1234`**

| Hesap | Rol | Ne görürsün |
|---|---|---|
| `demo.admin@isik.edu.tr` | Yönetici | Yönetici paneli: açık bir şikâyet, yolda bir yolculuk, kayıtlar |
| `demo.ahmet@isik.edu.tr` | Sürücü | Onay bekleyen bir koltuk isteği, mesajlaşma, 4.5 puan |
| `demo.zeynep@isik.edu.tr` | Sürücü | Dolu bir ilan |
| `demo.mert@isik.edu.tr` | Sürücü | Şu an yolda olan bir yolculuk (canlı takip) |
| `demo.elif@isik.edu.tr` | Yolcu | Onaylanmış yolculuk ve okunmamış bir mesaj |
| `demo.can@isik.edu.tr` | Yolcu | Yoldaki yolculuğu canlı izleme |
| `demo.deniz@isik.edu.tr` | Yolcu | Onaylanmış yolculuk |
| `demo.ece@isik.edu.tr` | Yolcu | Bekleyen istek, puanlanmayı bekleyen sürücü |

- Betik tekrar çalıştırılabilir: önce eski demo verisini silip yeniden kurar, gerçek kullanıcılara dokunmaz.
- Bekleyen istekler 30 dakika sonra zaman aşımıyla düşer; **sunumdan hemen önce bir kez daha çalıştır.**
- Güvenlik için bu bilgisayardaki veritabanı dışında (ör. canlı) sadece `npm run seed -- --yes` ile çalışır.

## Testler

Backend'de **81 otomatik test** var: kayıt ve giriş, ilan, koltuk isteği, zaman aşımı, değerlendirme, şikâyet, sohbet, yönetici paneli ve canlı takip kuralları.

```bash
cd backend
npm test
```

```
▶ Koltuk isteği gönderme
  ✔ yolcu istek atınca koltuk ayrılır, istek 'bekliyor' olur ve 30 dk içinde cevap beklenir
  ✔ sürücü kendi ilanına istek atamaz
  ✔ aynı anda gelen iki istek son koltuğu ikisine birden veremez
  ...
ℹ tests 81
ℹ pass 81
ℹ fail 0
```

- Docker'daki PostgreSQL açık olmalı.
- Testler kendi veritabanını (`isikride_test`) her çalıştırmada sıfırdan kurar; asıl veriye ve canlı siteye dokunmaz.
- Mailler gerçekten gönderilmez, testin içindeki sahte bir sunucu yakalar (kayıt kodunu oradan okur).
- Test dosyaları: `backend/test/*.test.js`.

## Canlıya alma (Render)

Proje kökündeki [`render.yaml`](render.yaml) dosyası üç servisi tanımlar:

| Servis | Ne | Not |
|---|---|---|
| `isikride-db` | PostgreSQL | Render'ın ücretsiz veritabanı |
| `isikride-api` | Backend (Node) | Açılışta önce `db/migrate.js` (yeni tablolar), sonra sunucu |
| `isikride` | Frontend (Docker + nginx) | `/api` ve `/socket.io` isteklerini backend'e iletir |

1. Render'da **New → Blueprint** ile bu repoyu seç; servisler `render.yaml`'a göre kurulur.
2. `isikride-api` servisinin **Environment** bölümünde mail ayarlarını gir (EmailJS en kolayı; açıklamalar `render.yaml` ve `backend/.env.example` içinde).
3. Her iki serviste de **Auto-Deploy** açık olmalı; açık değilse her push'tan sonra **Manual Deploy → Deploy latest commit** yapılır.

> Ücretsiz planda backend 15 dakika kullanılmazsa uyur; ilk istek ~1 dakika sürebilir.

## Klasör yapısı

```
isikride/
├── docker-compose.yml        PostgreSQL + Mailpit (geliştirme)
├── render.yaml               Render'a yayın tanımı
├── backend/
│   ├── index.js              Sunucuyu başlatır (HTTP + WebSocket + zaman aşımı görevi)
│   ├── app.js                Express uygulaması ve adresler
│   ├── config.js             .env ayarları
│   ├── routes/               API adresleri: auth, rides, bookings, reviews, flags, chats, tracking, users, admin
│   ├── services/             Mail, rota (OSRM), sohbet kuralları
│   ├── realtime/socket.js    Socket.IO: anlık mesaj ve canlı konum
│   ├── workers/              Süresi dolan koltuk isteklerini iptal eden görev
│   ├── middleware/           Giriş, e-posta doğrulama ve yönetici kontrolleri
│   ├── utils/                Doğrulama, koltuk, coğrafya, sabitler
│   ├── db/
│   │   ├── migrations/       Veritabanı tabloları (001 → 016)
│   │   ├── migrate.js        npm run migrate
│   │   └── seed.js           npm run seed (demo verisi)
│   └── test/                 Otomatik testler (npm test)
└── frontend/
    ├── Dockerfile            Build + nginx (canlı)
    ├── nginx.conf.template   /api ve /socket.io yönlendirmesi
    └── src/
        ├── pages/            Ekranlar (giriş, arama, ilan ver, yolculuk detayı, sohbet, profil, yönetici...)
        ├── components/       Ortak parçalar (harita, yolculuk kartı, koltuk isteği kutusu...)
        ├── api/              Backend'e istek atan fonksiyonlar
        ├── realtime/         Socket.IO bağlantısı
        ├── i18n/locales/     11 dilin metinleri
        └── styles/           Tema ve sayfa stilleri
```

## Önemli kurallar

| Kural | Değer |
|---|---|
| Kayıt kodu geçerlilik süresi | 10 dakika, en fazla 5 yanlış deneme |
| Sürücünün isteğe cevap süresi | 30 dakika (kalkışa daha az varsa kalkış saatine kadar) |
| Yolculuğu başlatma | Kalkış saatinin ±10 dakikası içinde (en erken 10 dk önce, en geç 10 dk sonra) |
| Koltuk sayısı | 1–7 |
| Ara durak | En fazla 5 |
| Sohbet | Yolculuk bittikten sonra 24 saat daha açık; saniyede en fazla 1 mesaj |
| Canlı konum | En sık 5 saniyede bir; rotadan 500 m uzaklaşınca "rotadan saptı", 5 dk 100 m içinde kalınca "uzun süre durdu", 2 dk konum gelmezse "sinyal yok" |
| Şifre | En az 8 karakter; sıfırlama bağlantısı 30 dakika geçerli ve tek kullanımlık |

Bütün sabitler: [`backend/utils/constants.js`](backend/utils/constants.js)
