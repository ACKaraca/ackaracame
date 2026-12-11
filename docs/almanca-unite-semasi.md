# Almanca yolculuğu: ünite dosyası

Kitabın her ünitesi siteye tek bir JSON dosyasıyla gelir. Sahip bu dosyayı
`/journal/almanca-yolculugu` sayfasında **Ünite yükle** ile yükler; birden çok dosya
aynı anda seçilebilir. Dosya şemaya uymuyorsa hiçbir şey kaydedilmez ve hatalı alan
gösterilir.

Şemanın kaynağı [`src/domain/learning.ts`](../src/domain/learning.ts) içindeki
`unitSchema`'dır. Örnek dosya: [`almanca-ornek-unite.json`](almanca-ornek-unite.json);
kitabın 1. ünitesinden kısaltılmıştır ve bir test şemadan geçtiğini doğrular.

## Kitaptan dosyaya

Kitap siyah beyaz basılır; ünite ve cevap anahtarı ayrı dosyalardır
(`kitap/cilt1/unite-01.html`, `kitap/cilt1/cevap-01.html`). Site bu HTML dosyalarını
okumaz; her ünite için ikisinden tek bir JSON çıkarılır.

| Kitapta | JSON alanı |
| --- | --- |
| `unite-NN.html` başlığı, "Tag N" | `title`, `day` |
| 2 Kelimeler | `words[]` |
| 4 Alıştırmalar ve 5 Okuma soruları (`N·A`, `N·B` …) | `exercises[].code`, `exercises[].prompt` |
| `cevap-NN.html` içinde aynı kodun satırı | `exercises[].answer` |
| 6 Dinleme başlıkları ("Ses N.1 · …") | `audio[].code`, `audio[].title` |
| Sesin metni: dikte için `cevap-NN.html`, diğerleri için ünitenin kendi tablosu | `audio[].lines` |
| 7 Yazma görevleri (aynı harf sırası sürer: `N·K`, `N·L`) | `writing[]` |
| 8 Konuşma maddeleri | `speaking[]` |

Kitapla birlikte ses dosyası gelmez. Site her satırı sahibin **Dinle** dokunuşuyla
seslendirir ve üretilen sesi o cihazda saklar.

## Dosya

Dosya adı serbesttir; önerilen ad ünite kimliğidir (`c1-u01.json`). UTF-8, tek bir JSON
nesnesi. Tanımlanmayan alan kabul edilmez.

```json
{
  "id": "c1-u01",
  "volume": 1,
  "day": 1,
  "title": "Hallo! Ich bin …",
  "words": [
    { "de": "Stadt", "article": "die", "plural": "die Städte", "ipa": "[ʃtat]", "tr": "şehir", "example": "" }
  ],
  "exercises": [
    { "code": "1·A", "prompt": "sein fiilinin doğru biçimini yaz. 1 Ich ___ Emre. …", "answer": "1 bin · 2 bist · …" }
  ],
  "audio": [
    { "code": "Ses 1.2", "title": "Sayılar 0–20", "lines": ["null, eins, zwei, drei, vier, fünf"] },
    { "code": "Ses 1.3", "title": "Dikte", "dictation": true, "lines": ["Hallo, ich bin Anna.", "Wie heißt du?"] }
  ],
  "speaking": [{ "task": "Tanışma, samimi: A diyaloğunu ezberden oyna …" }],
  "writing": [{ "code": "1·K", "task": "Stell dich vor. Kendini tanıt (6–8 cümle) …" }]
}
```

## Alanlar

| Alan | Tür | Zorunlu | Kural |
| --- | --- | --- | --- |
| `id` | metin | evet | `c<cilt>-u<ünite no>`, ünite no iki haneli: `c1-u01`, `c3-u24` |
| `volume` | sayı | evet | 1–4 |
| `day` | sayı | evet | Ünitenin, cildin kaçıncı gününde çalışıldığı (kitaptaki "Tag N") |
| `title` | metin | evet | En çok 120 karakter |
| `words` | dizi | hayır | En çok 80 kelime |
| `exercises` | dizi | hayır | En çok 40 alıştırma |
| `audio` | dizi | hayır | En çok 12 ses |
| `speaking` | dizi | hayır | En çok 10 görev |
| `writing` | dizi | hayır | En çok 10 görev |

Verilmeyen dizi boş sayılır.

### Cilt, gün ve ünite numarası

Her 7. gün tekrar günüdür ve ünitesi yoktur. Bu yüzden `day` 7'nin katı olamaz ve
ünite numarası günden türetilir: `ünite no = day − ⌊day / 7⌋`. Dosyadaki `id` bu
numarayla uyuşmazsa dosya reddedilir.

| Cilt | Düzey | Tarihler | Gün | Ünite |
| --- | --- | --- | --- | --- |
| 1 | A1–A2 | 8–28 Aralık 2026 | 21 | 18 (`c1-u01` … `c1-u18`) |
| 2 | B1 | 29 Aralık 2026 – 18 Ocak 2027 | 21 | 18 |
| 3 | B2 | 19 Ocak – 15 Şubat 2027 | 28 | 24 |
| 4 | C1 | 16 Şubat – 15 Mart 2027 | 28 | 24 |

Örnek: cilt 1'de `day: 6` → `c1-u06`, `day: 7` yok, `day: 8` → `c1-u07`, `day: 20` → `c1-u18`.

### `words[]`

| Alan | Zorunlu | Not |
| --- | --- | --- |
| `de` | evet | Almanca kelime ya da kalıp, **artikelsiz** (`Stadt`, `heißen`, `Auf Wiedersehen!`) |
| `article` | hayır | `"der"`, `"die"`, `"das"` ya da `null` (isim olmayanlar) |
| `plural` | hayır | Çoğulun tam hali, artikeliyle. Kitap yalnız eki basar: `die Frau, -en` → `die Frauen`, `die Stadt, Städte` → `die Städte`. Çoğulu yoksa boş |
| `ipa` | hayır | Kitaptaki köşeli parantezle: `[ʃtat]`. Türkçe harfli okunuş alınmaz |
| `tr` | evet | Türkçe karşılık; kartın ön yüzünde yalnız bu görünür |
| `example` | hayır | Tek örnek cümle. Kitabın kelime listesinde yoktur; ünitenin okuma ya da dikte metninden alınabilir |

Bir ünitede 80'den çok kelime varsa (1. ünitede 95) sayılar gibi sıralı listeler
karta alınmaz; onlar `audio` altında dinlenir.

Ünite başlatıldığında her kelime kendiliğinden bir tekrar kartı olur. Kartın sesi
`article + de` metninden sitede üretilir.

### `exercises[]`

| Alan | Zorunlu | Not |
| --- | --- | --- |
| `code` | evet | Kitapta alıştırmanın başında basılı kod: `1·A`, `1·B` … (ünite no, orta nokta `·`, harf) |
| `prompt` | evet | Yönerge ve maddeler tek metinde; boşluklar `___` ile, maddeler numarasıyla |
| `answer` | evet | `cevap-NN.html` içindeki satır, olduğu gibi. Fotoğraf kontrolü buna göre düzeltir |

Kutuya yazma, eşleştirme gibi alıştırmalarda da cevap satırı aynen alınır.

### `audio[]`

| Alan | Zorunlu | Not |
| --- | --- | --- |
| `code` | evet | Kitaptaki ses etiketi: `Ses 1.1`, `Ses 1.3` |
| `title` | evet | Etiketin yanındaki ad: `Dikte`, `Sayılar 0–20` |
| `lines` | evet | Seslendirilecek satırlar, sırayla; 1–60 satır, satır başına en çok 600 karakter. Yalnız Almanca metin |
| `dictation` | hayır | `true` ise satır gösterilmez; sahip duyduğunu yazar ve fark işaretlenir. Varsayılan `false` |

Dikte dışındaki seslerde satır ekranda görünür ve yanında dinlenir. Her satır tek
seferde seslendirilir; uzun bir dinleme metni cümle ya da konuşma sırası başına bir
satıra bölünür. Ses kodları ünite içinde birbirinden farklı olmalıdır.

### `speaking[]`

`task`: konuşma bölümündeki bir madde. Sahip görevi sesli yanıtlar; geri bildirim
kaydın kendisinden gelir.

### `writing[]`

| Alan | Zorunlu | Not |
| --- | --- | --- |
| `code` | evet | Kitaptaki kod (`1·K`, `1·L`) |
| `task` | evet | Yazma görevi. Cevap anahtarındaki örnek metin alınmaz; yazı serbest metin olarak düzeltilir |

`exercises` ve `writing` kodları bir ünite içinde birbirinden farklı olmalıdır; fotoğraf
kontrolünde ikisi aynı listeden seçilir.

## Yeniden yükleme

Aynı `id` ile yeniden yüklenen dosya ünitenin içeriğini değiştirir; başlatılma ve
bitirilme durumu korunur. Başlatılmış bir ünitenin kelime kartları yeniden
oluşturulmaz, yani sonradan eklenen kelimeler karta dönüşmez.
