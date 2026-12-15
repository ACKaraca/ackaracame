# Almanca yolculuğu: kullanım rehberi

Sayfa: https://ackaraca.me/journal/almanca-yolculugu

## 1. Sayfaya gitmek

- **3D site:** Koridorda "Almanca yolculuğu" kapısı var. Sağ üstteki **Index**'ten de seçebilirsin.
- **Klasik site:** Her sayfanın en altındaki "Gezin" sütununda **Almanca yolculuğu** bağlantısı var.

## 2. Sahip olarak giriş

1. Sayfanın en altındaki **Sahip girişi** düğmesine bas.
2. Studio'daki e-posta ve şifreni gir, ardından doğrulayıcı uygulamandaki 6 haneli kodu yaz.
3. Giriş o cihazda 7 gün açık kalır ve sayfa doğrudan sahip görünümüyle açılır. **Çıkış** ile ziyaretçi görünümüne dönersin. Aynı cihazda Studio da bu süre boyunca giriş istemez.

## 3. İlk ünite: "Henüz ünite yok"

Site dersi kendisi oluşturmaz. Kitabın her ünitesini sen bir JSON dosyası olarak yüklersin.

1. **Ünite yükle**'ye bas ve dosyayı seç. Birden çok dosyayı aynı anda seçebilirsin.
2. Denemek için repodaki hazır örneği yükle: [`docs/almanca-ornek-unite.json`](almanca-ornek-unite.json). Bu dosya kitabın 1. ünitesinin kısaltılmış hâli.
3. Dosya kurala uymuyorsa hiçbir şey kaydedilmez. Ekranda hangi alanın hatalı olduğu yazar.

### Ünite dosyasını hazırlamak

Her ünite için kitabın ünite sayfası ile cevap anahtarından tek bir dosya çıkarılır:

| Kitapta | Dosyada |
| --- | --- |
| Ünite başlığı, "Tag N" | `title`, `day` |
| Kelimeler | `words` (Almancası artikelsiz, Türkçesi, artikel, çoğul) |
| Alıştırmalar (`1·A`, `1·B` …) ve cevap anahtarındaki satırları | `exercises` (`code`, `prompt`, `answer`) |
| Dinleme metinleri ("Ses 1.2" …); dikteyse `"dictation": true` | `audio` |
| Yazma görevleri (`1·K` …) | `writing` |
| Konuşma maddeleri | `speaking` |

Uyulması gereken iki kural var:

- **Kimlik:** `id` alanı `c<cilt>-u<iki haneli ünite no>` biçiminde olur: `c1-u01`, `c3-u24`. Dosya adı olarak da bunu kullan (`c1-u01.json`).
- **Gün ile ünite numarası:** Her 7. gün tekrar günüdür ve o gün ünite yoktur. Bu yüzden `day` 7'nin katı olamaz. Ünite numarası `day − ⌊day / 7⌋` ile hesaplanır. Örnek: `day: 8` → `c1-u07`.

Bu dosyaları elle yazmak zahmetli. Ünite ve cevap anahtarı sayfalarını Claude'a verip "bunu `docs/almanca-unite-semasi.md` şemasına göre JSON'a çevir" demek en hızlısı.

Bütün alanlar ve sınırlar: [`docs/almanca-unite-semasi.md`](almanca-unite-semasi.md).

## 4. Günlük çalışma

1. Üstteki listeden üniteyi seç ve **Üniteyi başlat**'a bas. Ünitedeki her kelime bir tekrar kartı olur. Bu adım her ünite için bir kez yapılır.
2. **Çalışmayı başlat** ile sayacı aç. **Durdur** dediğinde süre o günün takvimine yazılır (tek oturum en çok 300 dakika sayılır).
3. Menüden çalışacağın bölümü seç:
   - **Fotoğraf kontrolü:** Alıştırma kodunu seç (`1·A` gibi), defter sayfanın fotoğrafını çek; en çok 6 sayfa. Claude, cevap anahtarına göre düzeltir. Hatalar kategorileriyle hata defterine ve tekrar kartlarına yazılır. Yazılarından birini ziyaretçilere göstermek istersen sonuç ekranında **Ziyaretçilere göster**'i işaretle.
   - **Dinle / dikte:** Ünitenin sesleri satır satır seslendirilir; hızı seçebilirsin. Dikte seslerinde satır görünmez: duyduğunu yazarsın, farklar işaretlenir.
   - **Konuş:** Düğmeyi **basılı tut**, konuş, bırak. Gemini kaydı dinleyip geri bildirim verir; puan yok. Önce kendi kaydın, sonra doğru örnek çalar.
   - **Sohbet:** Lena ile sesli pratik. Türkçe açıklar, Almancayı Almanca söyler; iki dili karıştırarak konuşabilirsin. **Basılı tut, konuş** ya da **Açık mikrofon** seç (hoparlörle açık mikrofonda kulaklık tak). Bir sohbet en çok 10 dakika sürer. **Sohbeti bitir** özeti, tekrar edilecekleri, dökümü ve ses kaydını kaydeder; eski sohbetler listeden açılır.
   - **Kelime tekrarı:** Kartın önünde Türkçesi görünür. Dokununca Almancası artikeli ve çoğuluyla açılır. **Bildim** ya da **Bilemedim** de; kart buna göre tekrar zamanına alınır. Menüdeki sayı, bugün sırası gelen kart sayısı.
   - **Hata defteri:** Bütün hatalar, kategoriye göre süzülebilir.
4. Ünite bitince en alttaki **Üniteyi bitir**'e bas. Ziyaretçi yüzündeki cilt ilerleme çubuğu böyle dolar.

## 5. Ziyaretçiler ne görür

Ziyaretçiler şunları görür: sınava geri sayım, ciltlerin ünite ünite ilerlemesi, çalışma takvimi ve gün serisi, bir de **Ziyaretçilere göster** dediğin yazılar (düzeltmeleriyle) ve sohbetlerin tarihi, süresi ve bir iki cümlelik notu. Bir sohbetin notunu gizlemek için o sohbette **Ziyaretçilere göster** işaretini kaldır.

Kelimelerin, hata defterin, başlamadığın üniteler, yayımlamadığın yazılar, sohbet dökümleri ve ses kayıtları dışarı çıkmaz.

## 6. Bilmen gerekenler

- **Yeniden yükleme:** Aynı `id` ile tekrar yüklenen dosya ünitenin içeriğini günceller; başlatılma ve bitirilme durumu korunur. Ancak başlamış bir üniteye sonradan eklenen kelimeler karta dönüşmez.
- **Kayıtlar:** Fotoğraflar ve **Konuş** kayıtları saklanmaz; yalnız sonuçları kaydedilir. Sohbet kayıtları Storage'da saklanır ve yalnız sana açıktır (10 dakikası yaklaşık 2 MB). Seslendirilen satırlar o cihazda önbelleğe alınır.
- **Sınır:** Yapay zekâ çağrıları (fotoğraf kontrolü, konuşma, seslendirme, sohbet) saatte 120, günde 500 ile sınırlı.
- **Yerelde deneme:** `npm run dev` çalıştırıp http://localhost:3000/journal/almanca-yolculugu?sahip adresini aç. Veriler yalnız tarayıcında kalır, canlı veritabanına yazılmaz.
