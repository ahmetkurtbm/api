# api

Bir web sitesinin backend'i. Yalnızca [gate](https://github.com/ahmetkurtbm/gate)'ten gelen imzalı istekleri kabul eder;
giriş ve oturum işini [auth](https://github.com/ahmetkurtbm/gatehub) ile gate yapar, api verinin kendisiyle ilgilenir.

```
ziyaretçi → gate (oturum, yetki, hız sınırı) → api → PostgreSQL
```

Notlar ve duyurular örnektir: yeni bir projede bunların yerine kendi tablolarını ve adreslerini koy.

## Adresler

| Adres | Kim | İş |
|---|---|---|
| `GET /api/me` | giriş yapan | Kendi bilgileri |
| `GET, POST /api/notes` | giriş yapan | Kendi notlarını listele, ekle |
| `GET, PATCH, DELETE /api/notes/:id` | giriş yapan | Kendi notunu oku, değiştir, sil |
| `GET /api/public/announcements` | herkes | Duyurular |
| `POST /api/admin/announcements` | yönetici | Duyuru ekle |
| `DELETE /api/admin/announcements/:id` | yönetici | Duyuru sil |
| `GET /health` | herkes, gate'siz | Ayakta mı? (monitor için) |

Listeler `?limit=20&before=<nextCursor>` ile sayfalanır. Hatalar hep aynı biçimdedir:
`{ "error": "…", "requestId": "…" }`, geçersiz bilgide ayrıca `fields`.

## Nerede ne var

| Dosya | İş |
|---|---|
| `lib/route.ts` | Her API'nin geçtiği yer: ayarlar → imza → yetki → iş; hata cevabı ve kayıt |
| `lib/identity.ts` | gate'in imzasını doğrular, kullanıcıyı çıkarır |
| `lib/input.ts` | Gelen bilgiyi doğrular, sayfalama |
| `lib/db.ts` | Veritabanı bağlantısı |
| `lib/notes.ts`, `lib/announcements.ts` | Örneklerin kuralları ve SQL'i |
| `app/api/**/route.ts` | Adresler |
| `db/migrations` | Veritabanı şeması |

## Yeni API eklemek

1. Tablo gerekiyorsa `db/migrations/002_….sql` ekle. Yayındaki migration dosyasını değiştirme, yenisini yaz.
2. SQL'i `lib/` altında bir dosyaya koy. Kişiye ait veride her sorguya `owner_id` ekle.
3. `app/api/<ad>/route.ts` dosyasını `route("user", …)` ile yaz. `route` kullanmayan bir adres testte yakalanır.

`/api/public` ve `/api/admin` dışındaki adresler gate'te giriş ister. Başka bir kural gerekiyorsa gate'teki `lib/rules.ts` de değişmeli.

## Kurulum

```bash
npm install
npm run dev   # http://localhost:3000/api/me, ayar yoksa demo modu
```

Demo modunda veritabanı geçicidir ve istekler demo yöneticisi adına çalışır. Canlıda (Vercel production) açılmaz: ayar eksikse api 503 döner.

| Ayar | Değer |
|---|---|
| `DATABASE_URL` | PostgreSQL adresi. Vercel'de Neon bağlanınca kendiliğinden gelir |
| `SIGNING_SECRET` | gate'teki ile aynı değer |
| `OTEL_EXPORTER_OTLP_ENDPOINT`, `OTEL_EXPORTER_OTLP_HEADERS` | İstek ölçümlerini Grafana'ya gönderir; `monitor` oradan okur (isteğe bağlı, `auth` ile aynı değerler) |

Canlı yayında bekleyen migration'lar derlemenin sonunda uygulanır. Kendi veritabanında elle uygulamak için `npm run db:setup`.

## Bilinmesi gerekenler

- web'in sunucusu api'yi doğrudan çağırabilir: `x-gate-identity` başlığını aynı `SIGNING_SECRET` ile, `iss: "web"`, `aud: "api"` ve en çok 60 saniye ömürle imzalar.
- Hız sınırı gate'tedir. Kişi başına kayıt sınırı yoktur; herkese açık bir projede eklenmeli.
- İstek gövdesi en çok 64 KB olabilir. Büyük dosyalar buradan geçmemeli, doğrudan depolamaya yüklenmeli.
- auth'ta silinen kullanıcının kayıtları burada kendiliğinden silinmez.
