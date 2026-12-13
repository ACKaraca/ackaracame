/** The owner's reminder of how the page works. Rendered only inside the signed-in view. */
export const Guide = () => (
  <>
    <h2>Yeni ünite</h2>
    <ul className="almanca-notes">
      <li><strong>Ünite yükle</strong> ile ünite dosyalarını seç; birden çok dosya birlikte yüklenir. Dosyalar bilgisayarında <code>almanca/site-uniteleri</code> klasöründe.</li>
      <li>Üstteki listeden üniteyi seç ve <strong>Üniteyi başlat</strong>'a bas. Kelimeleri tekrar kartı olur. Her ünite için bir kez yapılır.</li>
      <li>Aynı dosyayı yeniden yüklersen içerik güncellenir. Başlamış bir üniteye sonradan eklenen kelimeler karta dönüşmez.</li>
    </ul>

    <h2>Her gün</h2>
    <ul className="almanca-notes">
      <li><strong>Çalışmayı başlat</strong> sayacı açar, <strong>Durdur</strong> süreyi o günün takvimine yazar. Tek oturum en çok 5 saat sayılır.</li>
      <li>Ünite bitince en alttaki <strong>Üniteyi bitir</strong>'e bas. Ziyaretçilerin gördüğü cilt çubuğu böyle dolar.</li>
    </ul>

    <h2>Fotoğraf kontrolü</h2>
    <ul className="almanca-notes">
      <li>Kitaptaki alıştırma kodunu seç (<code>1·A</code>), <strong>Fotoğraf çek</strong>'e bas. <strong>Sayfa ekle</strong> ile en çok 6 sayfa eklenir.</li>
      <li><strong>Kontrol et</strong> sayfayı cevap anahtarına göre düzeltir. Her hata hata defterine ve tekrar kartlarına yazılır.</li>
      <li>Sonucun altındaki <strong>Ziyaretçilere göster</strong> o yazıyı düzeltmeleriyle herkese açar. İşaretlemediğin hiçbir şey görünmez.</li>
      <li>Eski kontroller ekranın altındaki listede durur.</li>
    </ul>

    <h2>Dinle / dikte</h2>
    <ul className="almanca-notes">
      <li>Sesi seç, <strong>Dinle</strong>'ye bas. Hız 0.75×, 1× ya da 1.25×.</li>
      <li>Dikte sesinde satır görünmez: duyduğunu yaz, <strong>Kontrol et</strong>'e bas. Eksik ve fazla kelimeler işaretlenir. Büyük harf sayılır, noktalama sayılmaz.</li>
    </ul>

    <h2>Konuş</h2>
    <ul className="almanca-notes">
      <li>Görevi seç, düğmeyi <strong>basılı tutarak</strong> konuş, bırakınca gönderilir. Kayıt en çok 60 saniye.</li>
      <li>Söylediğin yazıya dökülür; altında notlar ve düzeltilmiş hâli gelir. Puan verilmez.</li>
      <li><strong>Kaydımı, sonra örneği dinle</strong> ikisini art arda çalar.</li>
    </ul>

    <h2>Kelime tekrarı</h2>
    <ul className="almanca-notes">
      <li>Karta dokun: Almancası artikeli ve çoğuluyla açılır, sesi çalar.</li>
      <li><strong>Bildim</strong> dediğin kart 1 gün, sonra 6 gün, sonra giderek uzayan aralıklarla döner. <strong>Bilemedim</strong> dediğin 10 dakika sonra yeniden gelir.</li>
      <li>Menüdeki sayı bugün bekleyen kartlardır. Fotoğraf kontrolündeki hataların da burada kart olur.</li>
    </ul>

    <h2>Hata defteri</h2>
    <ul className="almanca-notes">
      <li>Bütün hataların burada. Kategoriye göre süzülür: artikel, hal, fiil yeri, çekim, edat, yazım, kelime.</li>
    </ul>

    <h2>Ziyaretçiler ne görür</h2>
    <ul className="almanca-notes">
      <li>Geri sayım, ciltlerin ilerlemesi, çalışma takvimi, gün serisi ve yayımladığın yazılar.</li>
      <li>Kelimelerin, hata defterin, başlamadığın üniteler ve yayımlamadığın yazılar görünmez.</li>
    </ul>

    <h2>Sınırlar</h2>
    <ul className="almanca-notes">
      <li>Fotoğraf kontrolü, konuşma ve seslendirme toplamda saatte 120 kez çalışır.</li>
      <li>Fotoğraflar ve ses kayıtları saklanmaz; yalnız sonuçları kaydedilir.</li>
      <li>Giriş bu cihazda 7 gün açık kalır; sayfa doğrudan sahip ekranıyla açılır. <strong>Çıkış</strong> hemen kapatır. Aynı cihazda Studio da bu süre boyunca giriş istemez.</li>
    </ul>
  </>
);
