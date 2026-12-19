# Sentio Music: project structure (proposed)

```
sentio-music/
├── wrangler.toml              # Cloudflare config: Worker, D1 binding, assets
├── package.json
├── migrations/
│   └── 0001_init.sql          # database schema + starting roles/permissions
├── seed/
│   └── dummy-products.sql     # dummy catalog (phase 2)
├── src/
│   ├── index.ts               # Hono app entry
│   ├── db/                    # query helpers
│   ├── auth/                  # PBKDF2 hashing, sessions, permission middleware
│   ├── routes/
│   │   ├── store/             # home, catalog, product, cart, checkout, order lookup
│   │   └── admin/             # login, dashboard, products, promos, orders, admins, roles, reports
│   ├── services/
│   │   ├── promo.ts           # server-side promo validation
│   │   ├── shipping.ts        # zone-based nationwide rates
│   │   └── storage.ts         # image/proof upload adapter (dummy now, R2 later)
│   └── views/                 # server-rendered page templates
├── public/                    # static files, dummy images, dummy QRIS
└── README.md                  # deploy steps: GitHub -> Cloudflare
```
