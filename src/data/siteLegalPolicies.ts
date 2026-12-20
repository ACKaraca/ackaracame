export type LocalizedText = { tr: string; en: string };
export type LegalSection = { heading: LocalizedText; paragraphs: LocalizedText[]; items?: LocalizedText[] };
export type LegalPolicy = { eyebrow: LocalizedText; title: LocalizedText; intro: LocalizedText; updated?: boolean; date?: LocalizedText; sections: LegalSection[] };
export type SiteLegalPageKind = 'privacy' | 'terms';

export const localized = (tr: string, en: string): LocalizedText => ({ tr, en });

export const siteLegalPolicies: Record<SiteLegalPageKind, LegalPolicy> = {
  privacy: {
    eyebrow: localized('Yasal / web sitesi', 'Legal / website'),
    title: localized('Gizlilik politikası', 'Privacy policy'),
    intro: localized('Bu politika, ACKaraca.me üzerinden hangi verilerin neden işlendiğini ve haklarınızı açıklar.', 'This policy explains what data is processed through ACKaraca.me, why it is processed, and your rights.'),
    updated: true,
    sections: [
      {
        heading: localized('Topladığımız bilgiler', 'Information we collect'),
        paragraphs: [localized('Siteyi yalnızca gezdiğinizde doğrudan kimlik bilgisi istemeyiz. İletişim formunu kullandığınızda adınız, e-posta adresiniz, isteğe bağlı şirket ve proje bağlamı ile mesajınız işlenir.', 'We do not ask for direct identity information when you simply browse the site. If you use the contact form, we process your name, email address, optional company and project context, and your message.')],
        items: [
          localized('Güvenlik ve hız sınırlama amacıyla kısa süreli, tek yönlü ağ tanımlayıcıları.', 'Short-lived, one-way network identifiers for security and rate limiting.'),
          localized('Tercih ettiğiniz dil, tema ve hareket ayarları; yalnızca cihazınızdaki yerel depolamada.', 'Your language, theme, and motion preferences, stored only in local storage on your device.'),
          localized('Mesaja yanıt vermek için gönderdiğiniz iletişim ve proje bilgileri.', 'Contact and project information you submit so we can respond to your message.'),
        ],
      },
      {
        heading: localized('Amaç, hukuki dayanak ve saklama', 'Purpose, legal basis, and retention'),
        paragraphs: [
          localized('Bilgiler yalnızca talebinize yanıt vermek, hizmeti kötüye kullanımdan korumak ve gerekli kayıtları tutmak için kullanılır. İletişim verisi rızanıza ve talebiniz üzerine sözleşme öncesi adımlara dayanır; güvenlik işlemleri meşru menfaate dayanır.', 'Information is used only to respond to your request, protect the service from abuse, and retain necessary records. Contact data is processed on the basis of your consent and pre-contractual steps at your request; security processing relies on legitimate interests.'),
          localized('Mesajlar ve yönetim işlem kayıtları en fazla bir yıl saklanır ve bu sürenin sonunda kendiliğinden silinir; mesajınızın daha önce silinmesini isteyebilirsiniz. Güvenlik sayaçları otomatik olarak kısa süre içinde sona erer.', 'Messages and administrative activity records are kept for at most one year and are deleted automatically when that period ends; you may ask for your message to be deleted sooner. Security counters expire automatically after a short period.'),
        ],
      },
      {
        heading: localized('Hizmet sağlayıcılar ve aktarım', 'Service providers and transfers'),
        paragraphs: [localized('Barındırma, kimlik doğrulama, veritabanı, dosya depolama ve sunucusuz işlevler için Google Firebase kullanılabilir. Bu sağlayıcı yalnızca hizmeti sunmak için gerekli veriyi işler ve kendi güvenlik ve veri işleme şartlarına tabidir. Veritabanı ve dosya depolama Google’ın Amerika Birleşik Devletleri’ndeki veri merkezlerinde tutulur.', 'Google Firebase may be used for hosting, authentication, database, file storage, and serverless functions. This provider processes only the data needed to deliver the service and is subject to its own security and data-processing terms. The database and file storage are held in Google data centres in the United States.')],
      },
      {
        heading: localized('Haklarınız', 'Your rights'),
        paragraphs: [localized('Uygulanabilir mevzuata bağlı olarak erişim, düzeltme, silme, kısıtlama, taşınabilirlik ve itiraz haklarına sahip olabilirsiniz. Ayrıca rızanızı ileriye dönük olarak geri çekebilir ve ilgili veri koruma otoritesine şikâyette bulunabilirsiniz.', 'Depending on applicable law, you may have rights of access, correction, deletion, restriction, portability, and objection. You may also withdraw consent for the future and lodge a complaint with the relevant data protection authority.')],
      },
    ],
  },
  terms: {
    eyebrow: localized('Yasal / web sitesi', 'Legal / website'),
    title: localized('Kullanım koşulları', 'Terms of use'),
    intro: localized('Bu koşullar ACKaraca.me portfolyosunun ve herkese açık içeriklerinin kullanımını düzenler.', 'These terms govern use of the ACKaraca.me portfolio and its public content.'),
    updated: true,
    sections: [
      {
        heading: localized('Kapsam', 'Scope'),
        paragraphs: [localized('Site, Ahmet Cem Karaca’nın seçili çalışmalarını ve mesleki yaklaşımını sunan bilgilendirme amaçlı bir portfolyodur. Buradaki hiçbir içerik bağlayıcı teklif, garanti veya mesleki danışmanlık oluşturmaz.', 'The site is an informational portfolio presenting selected work and the professional practice of Ahmet Cem Karaca. Nothing here constitutes a binding offer, warranty, or professional advice.')],
      },
      {
        heading: localized('Fikri mülkiyet', 'Intellectual property'),
        paragraphs: [localized('Aksi belirtilmedikçe metinler, görsel sistem, tasarım ve özgün proje anlatıları hak sahibine aittir. İçeriği kişisel inceleme ve bağlantı paylaşımı için kullanabilirsiniz; ticari çoğaltma, yeniden yayımlama veya yanıltıcı atıf için yazılı izin gerekir.', 'Unless otherwise stated, the text, visual system, design, and original project narratives belong to their rights holder. You may use the content for personal review and link sharing; commercial reproduction, republication, or misleading attribution requires written permission.')],
      },
      {
        heading: localized('Kabul edilebilir kullanım', 'Acceptable use'),
        paragraphs: [localized('Siteye zarar vermeye, yetkisiz alanlara erişmeye, hız sınırlarını aşmaya, kötü amaçlı içerik göndermeye veya başka bir kişinin kimliğine bürünmeye çalışamazsınız. Güvenliği korumak için kötüye kullanım engellenebilir ve gerekli kayıtlar tutulabilir.', 'You may not attempt to harm the site, access restricted areas, evade rate limits, submit malicious content, or impersonate another person. Abuse may be blocked and necessary records retained to protect the service.')],
      },
      {
        heading: localized('Harici bağlantılar ve sorumluluk', 'External links and liability'),
        paragraphs: [localized('Portfolyo, üçüncü taraf proje veya kaynaklara bağlantı verebilir. Bu hizmetlerin içeriği ve kullanılabilirliği kontrolümüz dışında olabilir. Site makul özenle sunulur ancak kesintisiz veya hatasız çalışma garantisi verilmez; kanunun izin verdiği ölçüde dolaylı kayıplardan sorumluluk kabul edilmez.', 'The portfolio may link to third-party projects or resources whose content and availability can be outside our control. The site is provided with reasonable care, but uninterrupted or error-free operation is not guaranteed; liability for indirect loss is excluded to the extent permitted by law.')],
      },
    ],
  },
};
