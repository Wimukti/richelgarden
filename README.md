# Richel Garden Inventory (Web)

Inventory management app for **Richel Garden**, covering:

- Organic Ceylon coffee & spices
- Brand divisions: **Richel Garden**, **McFlare**, **Zestora**
- Buyers (suppliers), consumer shops, raw stock, packaging and barcode stickers

Built with **React + TypeScript + Vite** and **Firebase** (Auth, Firestore, Storage).

## 1. Tech stack

- **Frontend**: React 18, React Router, TypeScript, Vite
- **Auth**: Firebase Auth with **Google sign-in**
- **Database**: Firestore
- **Storage**: Firebase Storage for images
- **Barcode**: `@zxing/browser` for camera-based barcode scanning

## 2. Data model (Firestore collections)

All documents include a `createdAt: number` timestamp.

- **`buyers`**
  - `name`, `phone?`, `address?`, `notes?`
- **`customers`**
  - `shopName`, `contactName?`, `district?`, `phone?`, `address?`, `notes?`
- **`rawItems`**
  - `name` (e.g. `"Ceylon Coffee"`), `unit` (`"g" | "kg"`), `stockQuantity`, `brandTag?`, `imageUrl?`
- **`packagingItems`**
  - `name` (e.g. `"Coffee packet 100g"`), `kind` (`"packet" | "bottle" | "tin" | "other"`), `stockQuantity`, `brandTag?`, `imageUrl?`
- **`skus`** (finished products like coffee packets)
  - `name` (e.g. `"McFlare Coffee 100g"`), `brandTag`, `rawItemId`, `packagingItemId`
  - `barcode`, `barcodeStickerStock`, `unitGramsOfRaw`, `stockQuantity`, `imageUrl?`
- **`stockMovements`**
  - `kind`: `"produce_sku"` or `"sale_sku"`
  - `skuId`, `quantity`
  - Optional links: `buyerId?`, `customerId?`
  - `note?`

> In v1 the stock movement logic updates **SKU stock and barcode stickers**. You can later extend the same pattern to also deduct raw items and packaging (e.g. decrease coffee kg and empty packet stock when producing packets).

## 3. Firebase setup

1. Create a Firebase project in the Firebase console.
2. Enable:
   - **Authentication → Sign-in method → Google**
   - **Firestore Database**
   - **Storage**
3. Create a **Web app** in Firebase and copy the config.
4. In the project root, create a `.env` file (Vite uses `VITE_` prefix):

```bash
VITE_FIREBASE_API_KEY=your_key
VITE_FIREBASE_AUTH_DOMAIN=your_domain
VITE_FIREBASE_PROJECT_ID=your_project_id
VITE_FIREBASE_STORAGE_BUCKET=your_bucket
VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
VITE_FIREBASE_APP_ID=your_app_id
```

## 4. Local development

Install dependencies:

```bash
cd richelgarden
npm install
```

Run the dev server:

```bash
npm run dev
```

Then open the printed URL (usually `http://localhost:5173`) on your laptop or mobile (same Wi‑Fi) to use the app.

## 5. How to use the app (workflow)

1. **Sign in** with Google.
2. Go to **Raw stock** and add items like coffee, cinnamon, nutmeg.
3. Go to **Packets & containers** and add empty packets, bottles, tins.
4. Go to **Products** and create SKUs:
   - Choose brand tag (**Richel Garden / McFlare / Zestora**)
   - Set barcode (scan with camera or type)
   - Set grams of raw per packet and initial stock & sticker stock.
5. Add **Buyers** (suppliers) and **Shops** (customers) with contact / district details.
6. Use **Stock moves** to:
   - **Produce packets**: increases SKU stock and reduces barcode sticker stock.
   - **Record sales** to shops: reduces SKU stock and links to a customer.

Everything is designed to be **mobile-first**, so you can comfortably manage stock on your phone while you work. 


