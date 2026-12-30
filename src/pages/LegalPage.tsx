import { ArrowLeft, ExternalLink, Mail, ShieldCheck } from 'lucide-react';
import { Link } from 'wouter';
import { useAppPreferences } from '../context/AppPreferences';
import { useContent } from '../context/Content';
import { useDocumentMeta } from '../hooks/useDocumentMeta';
import { useLocaleHref } from '../hooks/useLocaleHref';
import {
  localized,
  siteLegalPolicies,
  type LegalPolicy,
  type LocalizedText,
  type SiteLegalPageKind,
} from '../data/siteLegalPolicies';
import { productPolicies } from './legalProductPolicies';
import type { AppDataPageKind } from './appDataPolicies';

export type { LegalPolicy };
export type LegalPageKind = SiteLegalPageKind | 'account-deletion' | 'wheretogo-privacy' | 'wheretogo-terms' | 'wheretogo-csam' | 'dua-news' | 'wheretogo-news'
  | AppDataPageKind
  | 'hypcas-privacy' | 'hypcas-terms' | 'dua-privacy' | 'dua-terms' | 'drawordie-privacy' | 'drawordie-terms';

export const policies: Record<LegalPageKind, LegalPolicy> = {
  ...productPolicies,
  ...siteLegalPolicies,
  'account-deletion': {
    eyebrow: localized('Hesap ve veri', 'Account and data'),
    title: localized('Hesap silme talebi', 'Account deletion request'),
    intro: localized('ACKARACA ürünlerinden birindeki hesabınızı ve ilişkili verilerinizi silmek için aşağıdaki doğrulanabilir yolu kullanın.', 'Use the verifiable process below to delete your account and associated data from an ACKARACA product.'),
    updated: false,
    sections: [
      {
        heading: localized('Nasıl talep edilir?', 'How to request deletion'),
        paragraphs: [localized('Üründe “Ayarlar → Hesap → Hesabı sil” seçeneği varsa en hızlı yol budur. Bu seçenek görünmüyorsa hesabınızda kayıtlı e-posta adresinden aşağıdaki iletişim adresine “Hesap silme” konulu bir mesaj gönderin ve kullandığınız ürünün adını belirtin.', 'If the product offers “Settings → Account → Delete account”, that is the fastest route. If the option is unavailable, email the address below from the email registered to your account with the subject “Account deletion” and include the product name.')],
      },
      {
        heading: localized('Doğrulama ve sonuç', 'Verification and outcome'),
        paragraphs: [localized('Başka bir kişinin verisini silmemek için hesap sahipliğini doğrulamamız gerekebilir. Doğrulama tamamlandıktan sonra hesap ve ürüne doğrudan bağlı içerik silinir veya geri döndürülemez biçimde anonimleştirilir. Yasal yükümlülük, dolandırıcılık önleme veya uyuşmazlık çözümü için tutulması gereken sınırlı kayıtlar, gerekli süre sonunda silinir.', 'We may need to verify account ownership to avoid deleting another person’s data. Once verification is complete, the account and directly associated product content are deleted or irreversibly anonymised. Limited records required for legal obligations, fraud prevention, or dispute resolution are deleted after the necessary retention period.')],
      },
    ],
  },
  'wheretogo-privacy': {
    eyebrow: localized('WhereToGo / yasal', 'WhereToGo / legal'),
    title: localized('WhereToGo gizlilik politikası', 'WhereToGo privacy policy'),
    intro: localized('Bu politika, iki kişinin birlikte yer keşfetmesini sağlayan WhereToGo uygulamasında konum, hesap, oturum ve tercih verilerinin nasıl işlendiğini açıklar.', 'This policy explains how location, account, session, and preference data is processed in WhereToGo, an app for two people to discover places together.'),
    date: localized('Son güncelleme: 15 Ekim 2026', 'Last updated: 15 October 2026'),
    sections: [
      {
        heading: localized('İşlenen veriler', 'Data we process'),
        paragraphs: [localized('WhereToGo, yalnızca etkinleştirdiğiniz özellikler için gerekli veriyi işler. Konum izni verdiğinizde yaklaşık veya hassas konumunuz, yakındaki yerleri göstermek ve harita sonucunu bağlama oturtmak için kullanılabilir. Konum iznini cihaz ayarlarından geri çekebilirsiniz.', 'WhereToGo processes only the data needed for features you choose to use. If you grant location permission, your approximate or precise location may be used to show nearby places and contextualise map results. You can withdraw location permission in your device settings.')],
        items: [
          localized('Hesap açtığınızda kullanıcı kimliği, e-posta ve sınırlı profil bilgileri.', 'User ID, email, and limited profile information when you create an account.'),
          localized('İki kişilik gerçek zamanlı oturum kodu, katılımcı durumu ve bağlantı zamanı.', 'Two-person real-time session code, participant state, and connection time.'),
          localized('Kaydırma tercihleri, atlanan veya beğenilen yerler ve karşılıklı eşleşmeler.', 'Swipe preferences, skipped or liked places, and mutual matches.'),
          localized('Hata ayıklama, kötüye kullanım önleme ve hizmet güvenliği için sınırlı teknik kayıtlar; Firebase Analytics kullanım olayları ve Firebase Crashlytics çökme raporları.', 'Limited technical records for troubleshooting, abuse prevention, and service security; Firebase Analytics usage events and Firebase Crashlytics crash reports.'),
          localized('Reklam: ücretsiz sürümde Google AdMob; kaydırma ve eşleşme ekranlarında banner reklam, uygulamaya geri dönüşte (önceden yüklenmiş reklam 4 saatten eskiyse gösterilmez) uygulama açılış reklamı. Reklam SDK’sı reklam kimliği, IP adresi, cihaz modeli ve işletim sistemi, reklam etkileşimleri ve tanılama verilerini Google’a iletebilir. Reklam isteklerine konumunuz veya eşleşme/tercih verileriniz eklenmez; Google yaklaşık konumu IP adresinden çıkarabilir. Reklam kimliğinizi cihaz ayarlarından silebilir veya reklam kişiselleştirmeyi kapatabilirsiniz.', 'Advertising: Google AdMob in the free version; banner ads on the swipe and match screens and an app-open ad when you return to the app (a preloaded ad older than 4 hours is not shown). The ad SDK may send the advertising ID, IP address, device model and OS, ad interactions, and diagnostics to Google. Your location and match or preference data are not added to ad requests; Google may infer approximate location from your IP address. You can delete your advertising ID or turn off ad personalisation in your device settings.'),
        ],
      },
      {
        heading: localized('Kullanım amaçları', 'How the data is used'),
        paragraphs: [localized('Veri; yakındaki yerleri sunmak, iki katılımcının oturumunu eşitlemek, karşılıklı eşleşmeyi hesaplamak, seçilen yeri harita uygulamasında açmak, hesabı güvenli tutmak ve teknik sorunları çözmek için kullanılır. Hassas konum veya tercih verisi reklam amacıyla satılmaz.', 'Data is used to present nearby places, synchronise a two-person session, calculate mutual matches, open a selected place in a maps app, secure the account, and resolve technical issues. Precise location and preference data is not sold for advertising.')],
      },
      {
        heading: localized('Sağlayıcılar ve paylaşım', 'Providers and sharing'),
        paragraphs: [localized('Firebase kimlik doğrulama, gerçek zamanlı oturum, veri saklama, analiz, çökme raporlama, bildirim ve uygulama doğrulama (App Check) katmanlarını; Google AdMob reklamları; Google Places veya ilgili harita sağlayıcısı yer sonuçlarını ve harita yönlendirmesini destekleyebilir. Bir oturumdaki seçimler yalnızca oturumun çalışması için diğer katılımcının sonucu ile karşılaştırılır; tek taraflı tercihler karşı tarafa açık biçimde gösterilmez. Hukuken zorunlu olmadıkça kişisel veri üçüncü taraflara satılmaz.', 'Firebase may support authentication, real-time sessions, data storage, analytics, crash reporting, notifications, and app verification (App Check); Google AdMob serves ads; Google Places or the relevant map provider may support place results and map directions. Choices in a session are compared with the other participant only to operate matching; one-sided preferences are not shown openly to the other participant. Personal data is not sold to third parties unless disclosure is legally required.')],
      },
      {
        heading: localized('Saklama, silme ve haklar', 'Retention, deletion, and your rights'),
        paragraphs: [localized('Geçici oturum verisi hizmet için gerekli olduğu süreyle sınırlı tutulur. Hesap, favori veya eşleşme kayıtları siz silene, hesabınızı kapatana veya artık gerekli olmayana kadar saklanabilir. Hesap silme bağlantısını veya aşağıdaki iletişim adresini kullanarak erişim, düzeltme ya da silme talebinde bulunabilirsiniz.', 'Temporary session data is limited to the period needed to operate the service. Account, favourite, or match records may remain until you delete them, close your account, or they are no longer necessary. Use the account-deletion link or the contact address below to request access, correction, or deletion.')],
      },
      {
        heading: localized('Çocuklar ve güvenlik', 'Children and safety'),
        paragraphs: [localized('WhereToGo çocuklara yönelik bir hizmet değildir. Çocukların cinsel istismarı veya sömürüsüyle ilgili içerik ve davranışlara karşı sıfır tolerans uygulanır; ayrıntılı güvenlik standardı kalıcı CSAM politikasında yer alır.', 'WhereToGo is not directed to children. It applies zero tolerance to content and conduct involving child sexual abuse or exploitation; the permanent CSAM policy contains the detailed safety standard.')],
      },
    ],
  },
  'wheretogo-terms': {
    eyebrow: localized('WhereToGo / yasal', 'WhereToGo / legal'),
    title: localized('WhereToGo kullanım koşulları', 'WhereToGo terms of use'),
    intro: localized('Bu koşullar; konum keşfi, iki kişilik oturum, kaydırma ve karşılıklı eşleşme özelliklerini kullanırken geçerli sınırları açıklar.', 'These terms explain the boundaries that apply when using location discovery, two-person sessions, swiping, and mutual-match features.'),
    date: localized('Son güncelleme: 15 Ekim 2026', 'Last updated: 15 October 2026'),
    sections: [
      {
        heading: localized('Hizmet ve hesap', 'Service and account'),
        paragraphs: [localized('WhereToGo, iki kişinin yer önerilerini ayrı ayrı değerlendirmesine ve ortak beğenileri bulmasına yardımcı olan bir keşif aracıdır. Hesap veya oturum bilgilerinizin doğruluğundan ve giriş bilgilerinizin güvenliğinden siz sorumlusunuz. Başka bir kişinin hesabını, oturum kodunu veya kimliğini izinsiz kullanamazsınız.', 'WhereToGo is a discovery tool that helps two people evaluate place suggestions independently and find mutual likes. You are responsible for accurate account or session information and for protecting your credentials. You may not use another person’s account, session code, or identity without permission.')],
      },
      {
        heading: localized('Güvenli ve kabul edilebilir kullanım', 'Safe and acceptable use'),
        paragraphs: [localized('Uygulamayı araç kullanırken veya dikkatinizin gerçek çevreden ayrılmasının tehlike yaratacağı bir anda kullanmayın. Trafik işaretleri, erişim kısıtları, mülk kuralları ve yerel mevzuat her zaman uygulamadaki yönlendirmeden önce gelir. Taciz, kimliğe bürünme, otomatik veri toplama, güvenlik aşma veya yasa dışı amaçlarla kullanım yasaktır.', 'Do not use the app while driving or whenever distraction from your physical surroundings could create danger. Traffic signs, access restrictions, property rules, and local law always take priority over in-app guidance. Harassment, impersonation, automated scraping, security bypass, and unlawful use are prohibited.')],
      },
      {
        heading: localized('Yer ve rota bilgilerinin doğruluğu', 'Accuracy of place and route information'),
        paragraphs: [localized('Yer adları, çalışma saatleri, mesafe, uygunluk, rota ve trafik bilgileri üçüncü taraf kaynaklardan gelebilir ve gecikebilir ya da hatalı olabilir. Bir yere gitmeden önce koşulları bağımsız olarak doğrulayın. WhereToGo acil durum, güvenlik veya profesyonel navigasyon hizmeti değildir.', 'Place names, opening hours, distance, availability, route, and traffic information may come from third-party sources and can be delayed or inaccurate. Verify conditions independently before travelling. WhereToGo is not an emergency, safety, or professional navigation service.')],
      },
      {
        heading: localized('Fikri mülkiyet ve üçüncü taraflar', 'Intellectual property and third parties'),
        paragraphs: [localized('Uygulama arayüzü ve özgün içeriği, uygulanabilir fikri mülkiyet haklarıyla korunur. Harita, yer verisi ve harici uygulama bağlantıları ilgili sağlayıcının şartlarına tabidir. Üçüncü taraf hizmetlerinin kesintisi veya içeriği kontrolümüz dışında olabilir.', 'The app interface and original content are protected by applicable intellectual-property rights. Maps, place data, and external-app links are subject to the relevant provider’s terms. Third-party service availability and content may be outside our control.'), localized('Ücretsiz sürümde Google AdMob reklamları (banner ve uygulama açılış reklamı) gösterilir; reklam içerikleri reklam verenlere aittir ve kontrolümüz dışındadır. Reklam işleme ayrıntıları gizlilik politikasındadır.', 'The free version shows Google AdMob ads (banner and app-open); ad content belongs to advertisers and is outside our control. Ad-processing details are in the privacy policy.')],
      },
      {
        heading: localized('Kullanılabilirlik, askıya alma ve sorumluluk', 'Availability, suspension, and liability'),
        paragraphs: [localized('Hizmet “olduğu gibi” ve “mevcut olduğu ölçüde” sunulur; sürekli, eksiksiz veya hatasız olacağı garanti edilmez. Güvenlik, kötüye kullanım, bakım veya yasal gereklilik nedeniyle erişim sınırlandırılabilir. Kanunun izin verdiği ölçüde, yer veya rota verisine güvenilmesinden doğan dolaylı kayıplar için sorumluluk kabul edilmez; kanunen sınırlandırılamayan sorumluluklar saklıdır.', 'The service is provided “as is” and “as available” without a guarantee that it will be continuous, complete, or error-free. Access may be restricted for security, abuse, maintenance, or legal reasons. To the extent permitted by law, liability is excluded for indirect loss arising from reliance on place or route data; liability that cannot legally be limited remains unaffected.')],
      },
    ],
  },
  'wheretogo-csam': {
    eyebrow: localized('WhereToGo / güvenlik', 'WhereToGo / safety'),
    title: localized('Çocuk güvenliği standartları', 'Child safety standards'),
    intro: localized('WhereToGo, çocukların cinsel istismarı ve sömürüsüyle ilgili içerik ve davranışlara karşı sıfır tolerans uygular.', 'WhereToGo applies zero tolerance to content and conduct involving child sexual abuse or exploitation.'),
    updated: true,
    sections: [
      {
        heading: localized('Yasaklanan içerik ve davranış', 'Prohibited content and conduct'),
        paragraphs: [localized('Çocukların cinsel istismarını tasvir eden, teşvik eden, talep eden, dağıtan veya kolaylaştıran her türlü içerik ve davranış kesinlikle yasaktır. Reşit olmayan kişileri hedefleyen grooming, cinsel tehdit, sextortion ve insan ticareti de bu kapsamdadır.', 'Any content or conduct depicting, promoting, requesting, distributing, or facilitating child sexual abuse is strictly prohibited. This includes grooming, sexual threats, sextortion, and trafficking targeting minors.')],
      },
      {
        heading: localized('Uygulama ve bildirim', 'Enforcement and reporting'),
        paragraphs: [localized('Şüpheli hesap veya içerikler engellenebilir, korunması gereken kanıtlar güvenli biçimde muhafaza edilebilir ve hukuken gerekli olduğunda yetkili makamlara bildirim yapılabilir. Acil tehlike varsa önce yerel acil yardım birimlerine başvurun; ürün içi raporlama imkânı yoksa aşağıdaki adrese ayrıntı gönderin.', 'Suspected accounts or content may be blocked, evidence that must be preserved may be secured, and reports may be made to competent authorities where legally required. If someone is in immediate danger, contact local emergency services first; if in-product reporting is unavailable, send details to the address below.')],
      },
    ],
  },
  'dua-news': {
    eyebrow: localized('DuaAPP / duyurular', 'DuaAPP / notices'),
    title: localized('DuaAPP güncellemeleri', 'DuaAPP updates'),
    intro: localized('Önemli hizmet, güvenlik ve politika duyuruları bu kalıcı adreste yayımlanır.', 'Important service, security, and policy notices are published at this permanent address.'),
    updated: false,
    sections: [{ heading: localized('Güncel durum', 'Current status'), paragraphs: [localized('Şu anda yayımlanmış aktif bir hizmet duyurusu bulunmuyor.', 'There is currently no active public service notice.')] }],
  },
  'wheretogo-news': {
    eyebrow: localized('WhereToGo / duyurular', 'WhereToGo / notices'),
    title: localized('WhereToGo güncellemeleri', 'WhereToGo updates'),
    intro: localized('Önemli hizmet, güvenlik ve politika duyuruları bu kalıcı adreste yayımlanır.', 'Important service, security, and policy notices are published at this permanent address.'),
    updated: false,
    sections: [{ heading: localized('Güncel durum', 'Current status'), paragraphs: [localized('Şu anda yayımlanmış aktif bir hizmet duyurusu bulunmuyor.', 'There is currently no active public service notice.')] }],
  },
};

export default function LegalPage({ kind }: { kind: LegalPageKind }) {
  const { locale } = useAppPreferences();
  const { settings } = useContent();
  const localeHref = useLocaleHref();
  const policy = policies[kind];
  const value = (text: LocalizedText) => text[locale];
  const pathByKind: Record<LegalPageKind, string> = {
    privacy: '/privacy', terms: '/terms', 'account-deletion': '/account-delete',
    'wheretogo-privacy': '/wheretogo/privacy', 'wheretogo-terms': '/wheretogo/terms',
    'wheretogo-csam': '/wheretogo/csam', 'dua-news': '/dua/news', 'wheretogo-news': '/wheretogo/news',
    'hypcas-privacy': '/hypcas/privacy', 'hypcas-terms': '/hypcas/terms',
    'dua-privacy': '/dua/privacy', 'dua-terms': '/dua/terms',
    'drawordie-privacy': '/drawordie/privacy', 'drawordie-terms': '/drawordie/terms',
    'wheretogo-account-delete': '/wheretogo/account-delete', 'dua-account-delete': '/dua/account-delete',
    'hypcas-account-delete': '/hypcas/account-delete', 'tilery-account-delete': '/tilery/account-delete',
    'tilery-privacy': '/tilery/privacy',
  };

  useDocumentMeta({
    title: `${value(policy.title)} — ACKaraca`,
    description: value(policy.intro),
    path: pathByKind[kind],
    locale,
    noIndex: kind.endsWith('news') || kind === 'account-deletion',
  });

  return (
    <main id="main-content" tabIndex={-1} className="page legal-page">
      <header className="legal-hero shell">
        <Link href={localeHref('/')} className="legal-back"><ArrowLeft aria-hidden="true" />{locale === 'tr' ? 'Portfolyoya dön' : 'Back to portfolio'}</Link>
        <span className="eyebrow">{value(policy.eyebrow)}</span>
        <h1>{value(policy.title)}</h1>
        <p>{value(policy.intro)}</p>
        {policy.date ? <small>{value(policy.date)}</small> : policy.updated ? <small>{locale === 'tr' ? 'Son güncelleme: 4 Ağustos 2026' : 'Last updated: 4 August 2026'}</small> : null}
      </header>

      <div className="shell legal-layout">
        <aside>
          <ShieldCheck aria-hidden="true" />
          <span>{locale === 'tr' ? 'İletişim' : 'Contact'}</span>
          <a href={`mailto:${settings.contactEmail}`}><Mail aria-hidden="true" />{settings.contactEmail}</a>
          {kind === 'account-deletion' ? <a href={`mailto:${settings.contactEmail}?subject=${encodeURIComponent('Account deletion')}`}>{locale === 'tr' ? 'Talebi başlat' : 'Start request'}<ExternalLink aria-hidden="true" /></a> : null}
        </aside>
        <article className="legal-copy">
          {policy.sections.map((section, index) => (
            <section key={value(section.heading)} id={`section-${index + 1}`}>
              <span>0{index + 1}</span>
              <h2>{value(section.heading)}</h2>
              {section.paragraphs.map((paragraph) => <p key={value(paragraph)}>{value(paragraph)}</p>)}
              {section.items ? <ul>{section.items.map((item) => <li key={value(item)}>{value(item)}</li>)}</ul> : null}
            </section>
          ))}
        </article>
      </div>
    </main>
  );
}
