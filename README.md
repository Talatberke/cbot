# CBot

Chess.com tahtalarını okuyarak yerel Stockfish analizi ve tamamlanmış maçlar için PGN raporları sunan Chrome uzantısı.

![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Manifest V3](https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4?logo=googlechrome&logoColor=white)
![Stockfish](https://img.shields.io/badge/Stockfish-17.1-333333)
![Version](https://img.shields.io/badge/version-1.0.0-blue)

## İçindekiler

- [Özellikler](#özellikler)
- [Çalışma mantığı](#çalışma-mantığı)
- [Teknolojiler](#teknolojiler)
- [Kurulum ve çalıştırma](#kurulum-ve-çalıştırma)
- [Riskler ve sorumluluk](#riskler-ve-sorumluluk)
- [Lisans ve katkı](#lisans-ve-katkı)

## Özellikler

- Tahta ve hamle listesinden doğrulanabilir konum oluşturma, oyuncu sırasına göre öneri gösterme.
- Seçilebilir analiz derinliği, ana ve alternatif oklar, tahta yönü ve renk ayarı.
- Tamamlanmış maçları yerel depoya kaydetme ve hamle sonuçlarından sınırlı bir tercih modeli oluşturma.
- PGN üzerinden iptal edilebilir analiz, hamle bazında değerlendirme ve JSON/CSV dışa aktarma.
- Ayarların ve öğrenme verisinin Chrome yerel depolamasında tutulması.

## Çalışma mantığı

```mermaid
flowchart TD
  A[Chess.com tahtası ve hamle listesi] --> B[Konumu doğrula]
  B --> C[Arka plan service worker]
  C --> D[Offscreen worker / Stockfish WASM]
  D --> E[Hamleler ve değerlendirmeler]
  E --> F[Yönlendirme okları ve bilgi katmanı]
  G[Tamamlanan maç / PGN] --> H[PGN doğrulama]
  H --> I[Yerel tercih modeli]
  H --> J[İsteğe bağlı motor analizi ve rapor]
  I --> F
```

1. İçerik betiği görünür tahta ve hamlelerden FEN konumunu çıkarır. Konum veya yön doğrulanamazsa öneri çizmez.
2. Arka plan ve offscreen belge, Stockfish'i bir worker içinde UCI komutlarıyla çalıştırır. Sonuçlar yasal hamlelerle karşılaştırılır.
3. Öneriler tahta üzerine çizilir. Tamamlanan maçlar PGN olarak saklanabilir ve yerel tercih modelini günceller.
4. PGN analiz ekranı konumları sırayla değerlendirir ve raporu indirilebilir biçimde sunar.

## Teknolojiler

| Bileşen | Kullanım |
| --- | --- |
| TypeScript / ES2022 | Uzantı kaynak kodu |
| Chrome Extension Manifest V3 | İçerik betiği, depolama, service worker ve offscreen belge |
| chess.js 1.4.0 | Hamle, FEN ve PGN doğrulama |
| Stockfish.js 17.1.0 | Yerel WebAssembly satranç motoru |
| Vite | Derleme |
| Vitest / Playwright | Birim ve tarayıcı testleri |

## Kurulum ve çalıştırma

Node.js ve npm gereklidir. Proje için harici API anahtarı veya `.env` dosyası gerekmez.

```powershell
git clone <REPO_URL> cbot
cd cbot
npm ci
npm run typecheck
npm test
npm run build
```

`<REPO_URL>` yerine GitHub depo adresini yazın. Chrome veya Edge uzantılar sayfasında geliştirici modunu açın, **Paketlenmemiş öğe yükle** seçeneğiyle `dist` klasörünü seçin. Uzantı penceresinden ayarları düzenleyin. Kaynak değişikliklerinden sonra yeniden derleyip uzantıyı yenileyin.

```powershell
npx playwright install chromium
npm run test:browser
npm run package
```

Tarayıcı testleri için Playwright tarayıcısı gerekir. Paketleme betiği Windows PowerShell kullanır ve arşivi `releases/` altında oluşturur.

## Riskler ve sorumluluk

- Chess.com canlı insan maçlarında motor yardımı kullanımı adil oyun kurallarını ihlal edebilir ve hesap yaptırımlarına yol açabilir. Canlı motor yardımını yalnızca izin verilen ortamlarda kullanın. Mevcut kod oturum türlerine göre yardımı engellemez.
- Motor analizi CPU ve bellek tüketir. Yüksek derinlikte zaman aşımı görülebilir. Site arayüzü değişirse tahta okuma başarısız olabilir.
- Maçlar, ayarlar ve tercih modeli tarayıcıda saklanır. Uzantının kaldırılması veya tarayıcı verilerinin temizlenmesi bu verileri silebilir. Gerekli raporları dışa aktarın.
- Motor puanları ve hamle benzerliği kesin sonuç veya hile kanıtı değildir. Yazılımı kullanmadan önce ilgili platformun kurallarını kontrol edin.

## Lisans ve katkı

Proje için ayrı bir lisans belirtilmemiştir. Üçüncü taraf bileşenlerin koşulları `public/THIRD-PARTY-NOTICES.txt` ve `public/` altındaki lisans dosyalarında bulunur. Stockfish GPLv3 kapsamındadır. Dağıtımda ilgili lisans ve karşılık gelen kaynak kodu yükümlülüklerini kontrol edin.

Katkı için bir dal açın, değişikliklere uygun testleri ekleyin, `npm test` ve `npm run typecheck` çalıştırın ve açıklayıcı bir pull request hazırlayın.
