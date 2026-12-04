# Maatoshree Admin (React)

React + Vite admin app for **Maatoshree Land Developers**: plot layout dashboard and gallery.

## Quick start

```bash
npm install
cp .env.example .env        # only if you have no .env yet; fill in the Firebase values
npm run dev                 # http://localhost:5173
npm run build               # production build -> dist/
firebase use --add          # once: pick the Firebase project
npm run deploy              # build + firebase deploy --only hosting
```

`firebase.json` deploys to the hosting site `maatoshree-admin`. Create that site first (`firebase hosting:sites:create maatoshree-admin`) or put your own site name there.

## Environment (`.env`)

`.env.example` lists every variable. `src/config/env.js` is the only file that reads `import.meta.env`.

| Variable | Purpose |
|---|---|
| `VITE_FIREBASE_*` | Firebase web-app config |
| `VITE_APP_NAME` | App name shown in the browser tab and header |
| `VITE_COLLECTION_USERS` | Firestore collection for user accounts (currently `dera_user`, the existing data) |
| `VITE_DEFAULT_MAP_ID` | Map opened first on the Layout Dashboard |
| `VITE_ALLOWED_MAP_IDS` | Maps listed in "Select Map" (empty = all maps) |
| `VITE_SEED_*` | Optional first-run creation of admin / guest users (off by default) |

Restart the dev server after editing `.env`.

## First run

If the users collection is empty, the login page offers **Create the first admin**. There is no registration or user management screen; add or change other accounts in the Firebase console. If login shows "Firestore refused access", allow the users collection, `maps` and `gallery` in your Firestore rules.

## Folder structure

```
src/
├─ config/        env.js · firebase.js · constants.js
├─ context/       AuthContext · ToastContext
├─ routes/        AppRoutes (lazy-loaded pages) · guards
├─ services/      authService · mapService · galleryService
├─ models/        user · plot
├─ utils/         format · plot
├─ hooks/         useSubscription · useDebouncedValue · useMediaQuery
├─ components/    brand/ · ui/ · layout/
├─ features/      auth · overview · account · plots · gallery
└─ styles/        global.css · plots.css
```

## Colours

Brand tokens are at the top of `src/styles/global.css`: navy `#07203e`, orange `#f97c05`, grey `#808285`.

## Security notes

Users are rows in the users collection with **plain-text passwords**, checked by the client. Anyone who can read that collection can read every password, and the `VITE_*` values are public in the browser bundle. Moving to Firebase Authentication plus Firestore security rules is the proper fix; it needs a data migration.
