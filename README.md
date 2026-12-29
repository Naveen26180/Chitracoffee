# Chitra Coffee Bar — iOS & Android Operations App

A cross-platform **React + Vite + Tailwind + Capacitor + PWA** application for Chitra Coffee Bar daily operations, MQTS milk calculations, Franchise Bill Inward (`Subtotal ÷ Rate`), Bulk Weight → Packet Check (`75g` Tea / `285g` Sugar), and Two-Tier Inventory tracking.

## 1. Run Locally (Web Preview)
```bash
npm install
npm run dev
```

## 2. Use Immediately on iOS & Android (PWA — Zero App Store Setup)
1. Deploy the project to **Vercel** or **Netlify** (just connect the folder or drag-and-drop `dist/` after running `npm run build`).
2. **On iPhone (iOS):** Open the link in **Safari** → tap **Share** → **Add to Home Screen**.
3. **On Android:** Open the link in **Chrome** → tap the menu (`⋮`) → **Install App / Add to Home Screen**.
4. Works offline with `localStorage` persistence and mobile safe-area bottom navigation.

## 3. Build Native Android (.apk) & iOS (.ipa) Apps with Capacitor
```bash
npm install
npm run build

# Android (requires Android Studio)
npx cap add android
npm run android

# iOS (requires macOS + Xcode)
npx cap add ios
npm run ios
```
