import { localized as l } from '../data/siteLegalPolicies';
import type { LegalPolicy } from './LegalPage';

export type AppDataPageKind =
  | 'wheretogo-account-delete' | 'dua-account-delete' | 'hypcas-account-delete' | 'tilery-account-delete'
  | 'tilery-privacy';

// Google Play requires each page to name the app and the developer. Every statement here follows the app's code:
// recheck it when the app's data handling changes.
const date = l('Son güncelleme: 30 Aralık 2026', 'Last updated: 30 December 2026');

const identity = (app: string, id: string) => l(
  `Uygulama: ${app} (${id}). Geliştirici: ACKARACA (Ahmet Cem Karaca).`,
  `App: ${app} (${id}). Developer: ACKARACA (Ahmet Cem Karaca).`,
);

const response = l(
  'Talebinizi en geç 30 gün içinde sonuçlandırır ve size e-posta ile bilgi veririz.',
  'We complete your request within 30 days and confirm by email.',
);

export const appDataPolicies: Record<AppDataPageKind, LegalPolicy> = {
  'wheretogo-account-delete': {
    eyebrow: l('WhereToGo / hesap ve veri', 'WhereToGo / account and data'),
    title: l('WhereToGo hesap silme', 'WhereToGo account deletion'),
    intro: identity('WhereToGo', 'com.ack.wheretogo'),
    date,
    sections: [
      {
        heading: l('Silme talebi nasıl gönderilir?', 'How to request deletion'),
        paragraphs: [
          l('WhereToGo hesabınızda kayıtlı e-posta adresinden (e-posta veya Google ile giriş) bu sayfadaki iletişim adresine “WhereToGo hesap silme” konulu bir mesaj gönderin. Uygulamanın yüklü olması gerekmez.', 'From the email address registered to your WhereToGo account (email or Google sign-in), send a message with the subject “WhereToGo account deletion” to the contact address on this page. You do not need to have the app installed.'),
          l('Misafir olarak kullandıysanız e-posta adresiniz kayıtlı değildir: mesajınıza takma adınızı, varsa oturum kodunu ve kullandığınız tarihi yazın.', 'If you used the app as a guest we hold no email address: include your nickname, the session code if you have it, and the date you used the app.'),
          response,
        ],
      },
      {
        heading: l('Silinen veriler', 'Data that is deleted'),
        paragraphs: [l('Hesabınız ve ona bağlı şu veriler silinir:', 'Your account and the following data linked to it are deleted:')],
        items: [
          l('Giriş hesabı: kullanıcı kimliği, e-posta ve Google ile giriş bağlantısı.', 'Sign-in account: user ID, email, and the Google sign-in link.'),
          l('Profil: takma ad, ayarlar ve bildirim belirteci.', 'Profile: nickname, settings, and notification token.'),
          l('Oturumlar, kaydırma tercihleri ve eşleşmeler.', 'Sessions, swipe choices, and matches.'),
        ],
      },
      {
        heading: l('Saklanan veriler', 'Data that is kept'),
        paragraphs: [l('Satın alma ve abonelik kayıtları; vergi, muhasebe, dolandırıcılık önleme ve uyuşmazlık çözümü için yasal olarak gereken süre boyunca saklanır, sonra silinir. Hesabı silmek Google Play aboneliğini iptal etmez; aboneliğinizi Google Play → Ödemeler ve abonelikler bölümünden ayrıca iptal edin.', 'Purchase and subscription records are kept for as long as tax, accounting, fraud-prevention, and dispute rules require, then deleted. Deleting your account does not cancel a Google Play subscription; cancel it separately in Google Play → Payments & subscriptions.')],
      },
      {
        heading: l('Hesabı silmeden veri silme', 'Deleting data without closing the account'),
        paragraphs: [l('Hesabınızı kapatmadan yalnızca eşleşme ve oturum geçmişinizin silinmesini isteyebilirsiniz; bunu mesajınızda belirtin.', 'You can ask us to delete only your match and session history while keeping the account; say so in your message.')],
      },
    ],
  },
  'dua-account-delete': {
    eyebrow: l('DuaAPP / hesap ve veri', 'DuaAPP / account and data'),
    title: l('DuaAPP hesap silme', 'DuaAPP account deletion'),
    intro: identity('DuaAPP', 'com.ack.duaapp'),
    date,
    sections: [
      {
        heading: l('Uygulamadan silme', 'Delete in the app'),
        paragraphs: [l('DuaAPP’te Ayarlar → Hesap → “Hesabımı Sil” yolunu izleyip onaylayın. Silme hemen başlar ve geri alınamaz.', 'In DuaAPP, go to Settings → Account → “Delete My Account” and confirm. Deletion starts immediately and cannot be undone.')],
      },
      {
        heading: l('Uygulama olmadan silme', 'Delete without the app'),
        paragraphs: [l('Hesabınızda kayıtlı e-posta adresinden bu sayfadaki iletişim adresine “DuaAPP hesap silme” konulu bir mesaj gönderin.', 'From the email address registered to your account, send a message with the subject “DuaAPP account deletion” to the contact address on this page.'), response],
      },
      {
        heading: l('Silinen veriler', 'Data that is deleted'),
        paragraphs: [l('Hesabınızla birlikte şu veriler kalıcı olarak silinir:', 'Together with your account, this data is permanently deleted:')],
        items: [
          l('Giriş hesabı ve profil (e-posta, görünen ad, profil fotoğrafı).', 'Sign-in account and profile (email, display name, profile photo).'),
          l('Rüya günlüğü, favoriler, sayaç geçmişi, kayıtlı dualar ve sohbet kayıtları.', 'Dream journal, favourites, counter history, saved prayers, and chat records.'),
          l('Topluluk gönderileri, yorumlar, takip ve engelleme kayıtları ile yüklediğiniz dosyalar.', 'Community posts, comments, follow and block records, and files you uploaded.'),
        ],
      },
      {
        heading: l('Saklanan veriler', 'Data that is kept'),
        paragraphs: [l('Silmenin yapıldığını gösterebilmek için kullanıcı kimliğinizin geri döndürülemez özeti (SHA-256) ile talep ve tamamlanma zamanı saklanır. Satın alma kayıtları Google Play’de kalır; hesabı silmek aboneliği iptal etmez, Google Play → Ödemeler ve abonelikler bölümünden iptal edin. Yedeklerden ve hata kayıtlarından silinme ek süre alabilir.', 'To show that the deletion happened we keep a one-way hash (SHA-256) of your user ID with the request and completion times. Purchase records remain in Google Play; deleting the account does not cancel a subscription, so cancel it in Google Play → Payments & subscriptions. Removal from backups and error logs may take longer.')],
      },
    ],
  },
  'hypcas-account-delete': {
    eyebrow: l('HypCas / veri', 'HypCas / data'),
    title: l('HypCas veri silme', 'HypCas data deletion'),
    intro: identity('HypCas', 'com.ack.hypcas'),
    date,
    sections: [
      {
        heading: l('Hesap yoktur', 'There are no accounts'),
        paragraphs: [l('HypCas’ta hesap, üyelik veya giriş yoktur; silinmesi gereken bir kullanıcı hesabı oluşturulmaz.', 'HypCas has no accounts, sign-up, or login, so no user account is created that would need deleting.')],
      },
      {
        heading: l('Cihazdaki verileri silme', 'Delete the data on your device'),
        paragraphs: [l('Oyun ilerlemesi, HypCoin bakiyesi, skorlar ve ayarlar cihazınızda durur. Android Ayarlar → Uygulamalar → HypCas → Depolama → “Verileri temizle” ile ya da uygulamayı kaldırarak silin. Google yedekleme açıksa yedeği Google hesabınızın yedekleme ayarlarından yönetin. Silinen ilerleme ve HypCoin geri getirilemeyebilir.', 'Game progress, HypCoin balance, scores, and settings are stored on your device. Delete them in Android Settings → Apps → HypCas → Storage → “Clear data”, or uninstall the app. If Google backup is on, manage the backup in your Google account’s backup settings. Deleted progress and HypCoin may not be recoverable.')],
      },
      {
        heading: l('Satın alma kayıtlarını silme', 'Delete purchase records'),
        paragraphs: [
          l('Satın alma doğrulaması için RevenueCat’te anonim bir kimlik ve satın alma geçmişi tutulur. Silinmesini istemek için bu sayfadaki iletişim adresine “HypCas veri silme” konulu bir mesaj gönderin ve Google Play sipariş numaranızı ekleyin.', 'To verify purchases, RevenueCat holds an anonymous ID and purchase history. To have them deleted, send a message with the subject “HypCas data deletion” to the contact address on this page and include your Google Play order ID.'),
          l('Google Play’in kendi ödeme kayıtları Google’ın politikasına tabidir. Yasal olarak saklanması gereken işlem kayıtları gerekli süre sonunda silinir.', 'Google Play’s own payment records are governed by Google’s policy. Transaction records we must keep by law are deleted after the required period.'),
          response,
        ],
      },
    ],
  },
  'tilery-account-delete': {
    eyebrow: l('Tilery / veri', 'Tilery / data'),
    title: l('Tilery veri silme', 'Tilery data deletion'),
    intro: identity('Tilery', 'com.ackaraca.tilery'),
    date,
    sections: [
      {
        heading: l('Hesap yoktur', 'There are no accounts'),
        paragraphs: [l('Tilery’de hesap veya giriş yoktur ve geliştiricinin sunucusunda size ait veri tutulmaz.', 'Tilery has no accounts or login, and no data about you is held on a developer server.')],
      },
      {
        heading: l('Verileri silme', 'Delete your data'),
        paragraphs: [l('Kutucuk yerleşimi ve ayarlar cihazınızda durur. Android Ayarlar → Uygulamalar → Tilery → Depolama → “Verileri temizle” ile ya da uygulamayı kaldırarak hepsini silin. İzinleri aynı ekrandan veya Android’in özel uygulama erişimi bölümünden geri alabilirsiniz. Google yedekleme açıksa yedeği Google hesabınızın yedekleme ayarlarından yönetin.', 'Your tile layout and settings are stored on your device. Delete everything in Android Settings → Apps → Tilery → Storage → “Clear data”, or uninstall the app. You can revoke permissions on the same screen or under Android’s special app access. If Google backup is on, manage the backup in your Google account’s backup settings.')],
      },
      {
        heading: l('Soru ve talepler', 'Questions and requests'),
        paragraphs: [l('Verilerinizle ilgili sorular için bu sayfadaki iletişim adresine “Tilery” konulu bir mesaj gönderebilirsiniz.', 'For questions about your data, send a message with the subject “Tilery” to the contact address on this page.')],
      },
    ],
  },
  'tilery-privacy': {
    eyebrow: l('Tilery / yasal', 'Tilery / legal'),
    title: l('Tilery gizlilik politikası', 'Tilery privacy policy'),
    intro: identity('Tilery', 'com.ackaraca.tilery'),
    date,
    sections: [
      {
        heading: l('Özet', 'Summary'),
        paragraphs: [l('Tilery bir Android ana ekran uygulamasıdır. Hesap, reklam ve kullanım analizi yoktur. Aşağıdaki veriler cihazınızda işlenir; geliştiriciye gönderilmez ve satılmaz.', 'Tilery is an Android home screen app. It has no accounts, ads, or usage analytics. The data below is processed on your device; it is not sent to the developer and is not sold.')],
      },
      {
        heading: l('Cihazda işlenen veriler', 'Data processed on the device'),
        paragraphs: [l('İsteğe bağlı izinler yalnızca ilgili özelliği açtığınızda istenir ve dilediğiniz zaman geri alınabilir.', 'Optional permissions are requested only when you turn on the related feature and can be revoked at any time.')],
        items: [
          l('Kurulu uygulama listesi, kutucuk yerleşimi ve ayarlar: ana ekranı göstermek için.', 'Installed app list, tile layout, and settings: to show the home screen.'),
          l('Bildirim erişimi (isteğe bağlı): canlı kutucuklarda bildirim başlığı ve metni; yalnızca bellekte tutulur, diske veya günlüğe yazılmaz.', 'Notification access (optional): notification titles and text on live tiles; held in memory only, never written to disk or logs.'),
          l('Kişiler ve takvim (isteğe bağlı): kişi ve ajanda kutucukları ile aramada göstermek için okunur.', 'Contacts and calendar (optional): read to show them on people and agenda tiles and in search.'),
          l('Konum (isteğe bağlı): konum ve hava durumu kutucukları için. Adresi bulmak için Android’in coğrafi kodlama hizmeti kullanılabilir.', 'Location (optional): for the place and weather tiles. Android’s geocoding service may be used to find the address.'),
          l('Uygulama kullanım süresi (isteğe bağlı): kutucuk altında günlük kullanımı göstermek için.', 'App usage time (optional): to show today’s use under tiles.'),
          l('Biyometri: kilitli klasörler için doğrulamayı Android yapar; Tilery parmak izi veya yüz verisi görmez.', 'Biometrics: Android performs the check for locked folders; Tilery never sees fingerprint or face data.'),
        ],
      },
      {
        heading: l('Cihazdan çıkan veriler', 'Data that leaves the device'),
        paragraphs: [
          l('Hava durumu kutucuğunu eklerseniz yuvarlanmış koordinatlarınız veya yazdığınız yer adı, tahmin almak için HTTPS ile Open-Meteo’ya (open-meteo.com) gönderilir; her internet isteğinde olduğu gibi IP adresiniz de görünür. Uygulama listesinden web’de arama yaparsanız arama sözcüğü tarayıcınızda Google’da açılır. Başka bir launcher’ın ekran görüntüsünden içe aktarma özelliği bu Google Play sürümünde kapalıdır.', 'If you add the weather tile, rounded coordinates or the place name you typed are sent over HTTPS to Open-Meteo (open-meteo.com) to get the forecast; as with any internet request, your IP address is visible to it. If you search the web from the app list, your query opens on Google in your browser. Importing from another launcher’s screenshot is turned off in this Google Play version.'),
          l('Android yedekleme açıksa yerleşim ve ayarlar Google hesabınıza yedeklenebilir; bu yedeği biz görmeyiz.', 'If Android backup is on, your layout and settings may be backed up to your Google account; we do not see that backup.'),
        ],
      },
      {
        heading: l('Saklama, silme ve haklar', 'Retention, deletion, and your rights'),
        paragraphs: [l('Veriler siz silene veya uygulamayı kaldırana kadar cihazınızda kalır. Silme adımları ackaraca.me/tilery/account-delete adresindedir. KVKK ve GDPR kapsamındaki talepleriniz için bu sayfadaki iletişim adresine yazın.', 'Data stays on your device until you delete it or uninstall the app. Deletion steps are at ackaraca.me/tilery/account-delete. For requests under KVKK or GDPR, write to the contact address on this page.')],
      },
      {
        heading: l('Çocuklar ve değişiklikler', 'Children and changes'),
        paragraphs: [l('Tilery 13 yaşın altındaki çocuklara yönelik değildir. Politika değişirse güncel metin bu adreste yayımlanır.', 'Tilery is not directed at children under 13. If this policy changes, the current text is published at this address.')],
      },
    ],
  },
};
