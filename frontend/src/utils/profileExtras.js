// Profil fotoğrafı.
//
// Backend'deki users tablosunda fotoğraf alanı YOK (hakkımda, tercihler, araç ve telefon
// artık backend'de: PATCH /api/auth/me). Bu yüzden fotoğraf şimdilik sadece bu tarayıcıda
// (localStorage) kullanıcı id'sine göre saklanıyor; başka cihazda ya da diğer
// kullanıcılara görünmez. Backend'e önerilen: users.photo_url + yükleme ucu.

const PHOTO_SIZE = 256; // px — fotoğraf bu boyuta küçültülüp saklanır

function storageKey(userId) {
  return `isikride_photo_${userId}`;
}

export function loadPhoto(userId) {
  try {
    return localStorage.getItem(storageKey(userId));
  } catch {
    return null;
  }
}

// Kaydedebildiyse true döner (tarayıcı alanı doluysa false). photo null → siler.
export function savePhoto(userId, photo) {
  try {
    if (photo) localStorage.setItem(storageKey(userId), photo);
    else localStorage.removeItem(storageKey(userId));
    return true;
  } catch {
    return false;
  }
}

// Seçilen resmi kare kırpıp 256x256 JPEG'e küçültür → data URL.
export function resizePhoto(file) {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new Error("not-image"));
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const side = Math.min(img.width, img.height);
      const canvas = document.createElement("canvas");
      canvas.width = PHOTO_SIZE;
      canvas.height = PHOTO_SIZE;
      canvas
        .getContext("2d")
        .drawImage(
          img,
          (img.width - side) / 2,
          (img.height - side) / 2,
          side,
          side,
          0,
          0,
          PHOTO_SIZE,
          PHOTO_SIZE
        );
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("bad-image"));
    };
    img.src = url;
  });
}
