# Almanca yolculuğu: ünite dosyası

Kitabın her ünitesi siteye tek bir JSON dosyasıyla gelir. Sahip bu dosyayı
`/journal/almanca-yolculugu` sayfasında **Ünite yükle** ile yükler; birden çok dosya
aynı anda seçilebilir. Dosya şemaya uymuyorsa hiçbir şey kaydedilmez ve hatalı alan
gösterilir.

Şemanın kaynağı [`src/domain/learning.ts`](../src/domain/learning.ts) içindeki
`unitSchema`'dır. Örnek dosya: [`almanca-ornek-unite.json`](almanca-ornek-unite.json)
(bir test bu dosyanın şemadan geçtiğini doğrular).

## Dosya

Dosya adı serbesttir; önerilen ad ünite kimliğidir (`c1-u01.json`). UTF-8, tek bir JSON
nesnesi. Tanımlanmayan alan kabul edilmez.

```json
{
  "id": "c1-u01",
  "volume": 1,
  "day": 1,
  "title": "Hallo! Sich vorstellen",
  "words": [
    { "de": "Stadt", "article": "die", "plural": "die Städte", "ipa": "[ʃtat]", "tr": "şehir", "example": "Die Stadt ist groß." }
  ],
  "exercises": [
    { "code": "Ü1", "prompt": "Ergänzen Sie …", "answer": "1. heiße 2. kommst" }
  ],
  "dictation": [{ "text": "Guten Tag, ich heiße Ahmet." }],
  "speaking": [{ "task": "Stellen Sie sich vor …" }],
  "writing": [{ "code": "S1", "task": "Schreiben Sie vier Sätze über sich …" }]
}
```

## Alanlar

| Alan | Tür | Zorunlu | Kural |
| --- | --- | --- | --- |
| `id` | metin | evet | `c<cilt>-u<ünite no>`, ünite no iki haneli: `c1-u01`, `c3-u24` |
| `volume` | sayı | evet | 1–4 |
| `day` | sayı | evet | Ünitenin, cildin kaçıncı gününde çalışıldığı (1'den başlar) |
| `title` | metin | evet | En çok 120 karakter |
| `words` | dizi | hayır | En çok 80 kelime |
| `exercises` | dizi | hayır | En çok 40 alıştırma |
| `dictation` | dizi | hayır | En çok 20 cümle |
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
| `de` | evet | Almanca kelime ya da kalıp, **artikelsiz** (`Stadt`, `heißen`, `Guten Tag`) |
| `article` | hayır | `"der"`, `"die"`, `"das"` ya da `null` (isim olmayanlar) |
| `plural` | hayır | Artikeliyle birlikte çoğul: `die Städte`. Çoğulu yoksa boş bırakılır |
| `ipa` | hayır | Köşeli parantezle: `[ʃtat]` |
| `tr` | evet | Türkçe karşılık; kartın ön yüzünde yalnız bu görünür |
| `example` | hayır | Tek örnek cümle |

Ünite başlatıldığında her kelime kendiliğinden bir tekrar kartı olur. Kartın sesi
`article + de` metninden sitede üretilir; kitap ses dosyası göndermez.

### `exercises[]`

| Alan | Zorunlu | Not |
| --- | --- | --- |
| `code` | evet | Kitapta alıştırmanın yanında basılı kod (`Ü1`, `Ü2` …) |
| `prompt` | evet | Alıştırmanın metni, kitaptaki haliyle |
| `answer` | evet | Cevap anahtarı; fotoğraf kontrolü buna göre düzeltir |

### `dictation[]`

`text`: dikte edilecek cümle (en çok 600 karakter). Ses bu metinden sitede üretilir ve
cihazda saklanır; hız seçimi oynatıcıdadır.

### `speaking[]`

`task`: konuşma görevi. Sahip görevi sesli yanıtlar; geri bildirim kaydın kendisinden gelir.

### `writing[]`

| Alan | Zorunlu | Not |
| --- | --- | --- |
| `code` | evet | Kitaptaki kod (`S1` …) |
| `task` | evet | Yazma görevi. Cevap anahtarı yoktur; serbest yazı olarak düzeltilir |

`exercises` ve `writing` kodları bir ünite içinde birbirinden farklı olmalıdır; fotoğraf
kontrolünde ikisi aynı listeden seçilir.

## Yeniden yükleme

Aynı `id` ile yeniden yüklenen dosya ünitenin içeriğini değiştirir; başlatılma ve
bitirilme durumu korunur. Başlatılmış bir ünitenin kelime kartları yeniden
oluşturulmaz, yani sonradan eklenen kelimeler karta dönüşmez.
