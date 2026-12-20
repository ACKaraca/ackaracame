# ACKaraca

Ahmet Cem Karaca'nın mimarlık, ürün tasarımı ve yazılım işlerini gösterdiği
kişisel site. Türkçe ve İngilizce yayın yapar, sayfalar derleme sırasında statik
HTML olarak üretilir. İçerik Firebase'de tutulur ve `/studio` üzerinden yönetilir.

## Nasıl çalışır

Ziyaretçiler Firestore'a hiç bağlanmaz. Yayındaki içerik (`projects`, `journal`,
`siteSettings`) derleme sırasında Firestore'dan okunur, doğrulanır ve
[`src/data/generated-content.json`](src/data/generated-content.json) dosyasına
yazılır. İstemci, prerender ve sitemap aynı dosyayı kullanır. Taslak ve arşiv
içeriği bu dosyaya girmez; derleme bunu ayrıca kontrol eder.

İçeriği yalnızca site sahibi düzenleyebilir. `/studio` girişi şunların hepsini
ister: doğrulanmış e-posta, TOTP ile ikinci adım, `admin: true` claim'i ve
yapılandırılmış sahip e-postasıyla birebir eşleşme. Başka hesapların oluşturulması
ve giriş yapması Cloud Functions tarafında engellenir.

Studio'da bir kayıt kaydedildiğinde canlı site hemen değişmez. Functions bir
yeniden derleme isteği kuyruğa alır, GitHub Actions siteyi yeniden derleyip
yayınlar. Studio, yayın gerçekten bittiğinde bunu gösterir.

Kullanılanlar: React 19, TypeScript, Vite 8, Framer Motion, Three.js, Zod,
Firebase (Hosting, Firestore, Storage, Auth, Functions, App Check).

## Dizin yapısı

```text
src/
  components/   arayüz bileşenleri; corridor/ ana sayfadaki 3B koridor, studio/ yönetim paneli
  context/      dil, tema, içerik ve oturum durumu
  data/         yedek içerik ve üretilmiş snapshot
  domain/       Zod şemaları ve URL doğrulaması
  lib/firebase/ Firebase istemcisi ve yönetici veri katmanı
  pages/        site sayfaları, pafta görünümü ve Studio
functions/      Cloud Functions ve yönetim scriptleri
scripts/        derleme, prerender ve deploy araçları
tests/rules/    Firestore ve Storage kural testleri (emülatör)
```

## Sayfalar

| Yol | İçerik |
| --- | --- |
| `/` | 3B koridor ana sayfa |
| `/classic` | Klasik ana sayfa |
| `/work`, `/work/:slug` | Projeler ve proje sayfaları |
| `/about`, `/contact` | Hakkımda ve iletişim formu |
| `/journal`, `/lab` (ve `/:slug`) | Yazılar ve deneyler |
| `/privacy`, `/terms` | Site gizlilik ve koşullar; uygulamalar için ayrı sayfalar da var |
| `/pafta/:code` | Eski basılı paftalardaki QR bağlantıları |
| `/studio`, `/studio/setup` | Yönetim paneli ve TOTP kaydı |

İngilizce sürüm `/en` önekiyle açılır.

## Yerel geliştirme

Node.js 24 gerekir (en az 24.12; firebase 13 bunu ister). Functions Node.js 22 çalışma zamanında koşar. Rules testleri için Java 21 veya üstü gerekir.

```sh
npm ci
npm ci --prefix functions
cp .env.example .env.local   # Firebase web değerlerini doldurun
npm run dev
```

`.env.local` içindeki Firebase web değerleri gizli değildir, ama doğru projeyi
göstermelidir. Servis hesabı anahtarlarını, Functions secret'larını, App Check
debug token'ını ve yönetici UID/e-postasını commit etmeyin. Emülatörler yalnızca
`VITE_FIREBASE_USE_EMULATORS=true` ile açılır.

## Test ve kontroller

```sh
npm run typecheck
npm run lint
npm test                 # web birim testleri
npm test --prefix functions
npm run test:rules       # Firestore ve Storage kuralları, emülatörle
npm run audit:policy     # bağımlılık güvenlik denetimi
npm run build
```

CI (`quality.yml`) aynı adımları her pull request'te ve `master`'a giden her
push'ta, yayından önce çalıştırır.

`audit:policy`, çalışma zamanı bağımlılıklarında bilinen açık kabul etmez. Tek
istisna, deploy aracı `firebase-tools` içindeki iki orta seviyeli uyarıdır;
istisna [`scripts/dependency-audit-policy.json`](scripts/dependency-audit-policy.json)
dosyasında sahibi ve son inceleme tarihiyle tutulur.

## Firebase kurulumu

İlk kurulum sırası (Identity Platform, tek yönetici hesabı, TOTP, claim) ve tüm
yönetim komutları [`functions/README.md`](functions/README.md) dosyasında.

Güvenlik kuralları ve index tanımları şu dosyalarda yaşar, README'ye kopyalanmaz:

- [`firestore.rules`](firestore.rules)
- [`storage.rules`](storage.rules)
- [`firestore.indexes.json`](firestore.indexes.json)

Ortam değişkenleri için şablonlar: [`.env.example`](.env.example) (web) ve
[`functions/.env.example`](functions/.env.example) (Functions).

## Yayınlama

`master`'a giden her push kendiliğinden yayına girer; PR birleşmesi ile doğrudan
commit arasında fark yoktur ve PR zorunlu değildir.
[`deploy-master.yml`](.github/workflows/deploy-master.yml) önce kalite denetimini
([`quality.yml`](.github/workflows/quality.yml): lint, tip denetimi, testler,
kural testleri, bağımlılık denetimi, derleme) çalıştırır. Denetim geçmezse yayın
başlamaz ve canlı site önceki sürümde kalır. Geçerse site derlenir ve şu komut
çalışır:

```bash
firebase deploy --only firestore:rules,firestore:indexes,storage,functions,hosting --project <proje> --non-interactive
```

Son adım, canlı ana sayfanın o derlemedeki `dist/index.html` ile aynı olduğunu
SHA-256 ile doğrular. Yayınlar tek sırada çalışır; çalışan bir yayın iptal
edilmez. Yalnızca belge değişen push'lar (`docs/` altındaki `.md` dosyaları,
`README.md`, `CLAUDE.md`, `DESIGN.md`, `functions/README.md`) yayın başlatmaz.
İnceleme adımı olmadığı için göndermeden önce değişikliğinizle ilgili kontrolleri
yerelde çalıştırın ve çalışmayı izleyin (`gh run watch`).

Eski bir çalışmayı yeniden çalıştırmak eski commit'i yayınlamaz: commit artık
`master`'ın ucu değilse yeniden çalıştırma yayından önce durur. Eski bir sürüme
dönmek için `git revert` ile yeni bir commit gönderin.

`master` iki ruleset ile korunur: force-push ve dal silme herkese kapalıdır;
dala yalnızca depo yöneticileri yazabilir (doğrudan push ya da PR birleştirme).
Depoya kurulu GitHub App'ler ve yönetici olmayan hesaplar `master`'a yazamaz,
PR açar. Yönetici olarak PR birleştirirken GitHub kuralı aşma onayı ister
(`gh pr merge --admin`).

### Kimlik ve yetkiler

Workflow uzun ömürlü anahtar kullanmaz. GitHub OIDC belirteci Workload Identity
Federation ile bir yayın servis hesabına çevrilir; sağlayıcı yalnızca bu deponun
`refs/heads/master` dalında, `production` ortamını kullanan ve `deploy-master.yml`
dosyasından başlayan işlerin belirteçlerini kabul eder. Yayın kimliği isteyen
başka bir iş akışını devreye alırsanız sağlayıcının koşuluna dosya adını da
ekleyin. Servis hesabının
rolleri `firebase deploy` komutunun gerektirdikleriyle sınırlıdır:

| Rol | Kapsam | Neden |
| --- | --- | --- |
| `roles/firebasehosting.admin` | proje | Hosting sürümü oluşturup yayınlamak, proje bilgisini okumak |
| `roles/firebaserules.admin` | proje | Firestore ve Storage kurallarını yayınlamak |
| `roles/datastore.indexAdmin` | proje | Firestore index'lerini yayınlamak, tetikleyiciler için veritabanı konumunu okumak |
| `roles/cloudfunctions.admin` | proje | 2. nesil fonksiyonları (Cloud Run ve Eventarc dahil) oluşturmak, güncellemek, silmek |
| `roles/cloudscheduler.admin` | proje | Zamanlanmış fonksiyonun Cloud Scheduler işini güncellemek |
| `roles/secretmanager.viewer` | proje | Fonksiyonların kullandığı secret'ların varlığını doğrulamak; değerleri okuyamaz |
| `roles/firebasestorage.viewer` | proje | Storage kuralları için varsayılan bucket adını okumak |
| `roles/serviceusage.serviceUsageConsumer` | proje | Firebase CLI'nin API durumu sorgularında projeyi kota projesi olarak kullanmak |
| Özel rol (`firebaseauth.configs.get`, `firebaseauth.configs.update`) | proje | Giriş öncesi çalışan (blocking) fonksiyonları Authentication'a kaydetmek; kullanıcı verisine erişmez |
| `roles/iam.serviceAccountUser` | Functions çalışma hesabı | Fonksiyonları, zamanlayıcıyı ve tetikleyicileri bu hesapla çalışacak biçimde yayınlamak |
| `roles/iam.serviceAccountUser` | App Engine varsayılan hesabı | Firebase CLI'nin her Functions yayınından önce yaptığı zorunlu ön denetim |
| `roles/iam.serviceAccountUser` | Compute Engine varsayılan hesabı | Fonksiyonları derleyen Cloud Build bu hesapla çalışır; Cloud Functions her güncellemede bunu ister |
| `roles/storage.bucketViewer` | varsayılan bucket | Storage tetikleyicisi için bucket'ın bölgesini okumak |

Yayın hesabı yeni bir secret'a erişim veremez. Bir fonksiyona yeni secret
eklediğinizde ilk yayını yerelden yapın (aşağıdaki yedek yol); sonraki yayınlar
yine kendiliğinden çalışır.

GitHub tarafında `production` ortamı yalnızca `master` dalından kullanılabilir ve
şunları tutar:

- Secret'lar: `FIREBASE_PROJECT_ID`, `ACKARACA_STORAGE_BUCKET`,
  `ACKARACA_ADMIN_EMAIL`, `GCP_WORKLOAD_IDENTITY_PROVIDER`,
  `GCP_DEPLOY_SERVICE_ACCOUNT`
- Variable'lar: `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`,
  `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`,
  `VITE_FIREBASE_APPCHECK_SITE_KEY`, `SITE_REBUILD_PROVIDER`,
  `SITE_REBUILD_WEBHOOK_HOST`

Workflow bu değerlerden web derlemesinin `.env` dosyasını ve Functions'ın
`functions/.env.<proje>` dosyasını üretir; biri eksikse yayın başlamadan durur.
Functions secret'ları (`ANTHROPIC_API_KEY`, `GEMINI_API_KEY` ve diğerleri)
GitHub'a taşınmaz, Secret Manager'da kalır.

### Yedek yol: yerelden yayın

Yalnızca workflow çalışmadığında kullanın. Güncel `master` üzerinde:

```bash
npm ci && npm ci --prefix functions
npm run build
npx firebase deploy --only firestore:rules,firestore:indexes,storage,functions,hosting --project <proje> --non-interactive
```

Bunun için yerelde `.env` ve `functions/.env.<proje>` dosyaları gerekir. Canlı
sitenin her zaman `master` ile aynı olması için başka bir daldan yayınlamayın.

### Studio'dan yeniden derleme

Studio'da kaydedilen içerik için ayrı bir akış tasarlandı:
[`production-deploy.yml`](.github/workflows/production-deploy.yml), Functions'ın
gönderdiği `site-rebuild` olayıyla `npm run deploy:production` çalıştırır. Bu
komut içeriği Firestore'dan alıp siteyi derler, medya erişim listesini önce eski
ve yeni dosyaların birleşimine açar, Firebase kaynaklarını yayınlar ve yalnızca
hepsi başarılı olursa listeyi yeni sürüme daraltır. Bir adım başarısız olursa
eski sitenin görselleri erişilebilir kalır. Aynı `production` ortamını ve aynı
yayın sırasını kullanır.

Bu akış henüz devrede değildir: rebuild isteğini GitHub'a gönderen ayarlar
yapılmadı ve yayın hesabında bu komutun ek olarak istediği yetkiler yok. Workflow
GitHub'da kapalıdır ve kimlik sağlayıcısı bu dosyadan gelen belirteçleri kabul
etmez. Devreye almak için gerekenler:

- `gh workflow enable production-deploy.yml` ve Workload Identity sağlayıcısının
  koşuluna `production-deploy.yml` dosyasının eklenmesi.
- Functions tarafında `SITE_REBUILD_PROVIDER=github`,
  `SITE_REBUILD_WEBHOOK_HOST=api.github.com`, bu depoya `repository_dispatch`
  gönderebilen bir `SITE_REBUILD_WEBHOOK_TOKEN` ve
  `https://api.github.com/repos/<sahip>/<depo>/dispatches` adresi.
- Yayın hesabına sahip kontrolü için `roles/firebaseauth.viewer` ve
  `systemPolicies/owner-access` için dar bir Firestore okuma izni. Geniş Firebase
  Admin yetkisi vermeyin.

Workflow elle revizyon numarası kabul etmez. Revizyon ve istek kimliği yalnızca
sunucudaki kuyruktan gelir.

### Eski production'dan geçiş

Eski sürümden ilk kez geçerken adımların sırası güvenlik açısından önemlidir:

1. Bağımlılıkları kurun, `npm run audit:policy` ve
   `node scripts/verify-public-content.mjs` çalıştırın. Identity Platform'u ve
   e-posta/parola girişini açın, sahip hesabını oluşturup e-postasını doğrulayın.
2. Storage Rules'ın Firestore'u okuyabilmesi için Firebase'de
   [cross-service Rules bağlantısını](https://firebase.google.com/docs/rules/manage-deploy#manage_permissions_for_cross-service_cloud_storage_security_rules)
   açın ve Storage service agent'ında `Firebase Rules Firestore Service Agent`
   rolünün bulunduğunu doğrulayın.
3. Eski `adminLoginGuard` ve HTTP `seedContent` fonksiyonlarını
   `npm run legacy:retire --prefix functions` ile kaldırın. `firebase deploy --force`
   kullanmayın.
4. `npm run bootstrap:plan` çıktısındaki dosya sayısını ve SHA-256 değerini
   inceleyin, ardından revizyon `0` ile yedek içeriği deploy edin. Önce statik
   Hosting, sonra kurallar, index'ler, Storage ve Functions yayınlanır.
5. `/studio/setup` üzerinden TOTP kaydedin ve admin claim'ini verin. Çıkış yapıp
   tekrar girin ve `/studio` erişimini doğrulayın.
6. `npm run legacy:migrate-content --prefix functions` ile dry-run alın, üretilen
   planı inceleyin ve onay değerleriyle `--apply` çalıştırın.
7. Migration'ın kuyruğa aldığı ilk gerçek rebuild'in (revizyon > 0) tamamlanmasını
   bekleyin. Yedek içerikle bootstrap'i bir daha çalıştırmayın.

Her adımın komutları, onay ifadeleri ve kurtarma yolları
[`functions/README.md`](functions/README.md) içinde.

## Eski pafta kayıtları

`paftas` koleksiyonunda `status: "active"` olan eski kayıtlar herkese açık
değildir. Otomatik taşıma yapılmaz. Her kaydı içerik ve medya açısından elle
inceleyin, yayınlanacakları `status: "published"` yapın, sonra index'i ve
Functions'ı deploy edin.

## Lisans

Bu depo kişisel portfolyo içeriğini ve site kaynak kodunu içerir. Yeniden
kullanmadan önce depo sahibinden izin alın.
