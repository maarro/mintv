# Min TV

Enkel IPTV-app för Google TV. Loggar in med Xtream-uppgifter och visar livekanaler, tablå och de kanaler du gillar.
Byggd med React Native för TV, så att samma kod senare kan byggas för Apple TV.

## Installera
GitHub bygger `MinTV.apk` vid varje ändring på `main`. Den senaste ligger under **Releases**.

## Filer
- `src/xtream.ts`: all kontakt med Xtream-servern
- `src/store.ts`: sparade uppgifter, gillade kanaler och EPG-hämtning
- `src/Login.tsx`, `src/screens.tsx`, `src/Player.tsx`: vyerna

Inga inloggningsuppgifter ligger i koden. De skrivs in i appen och sparas krypterat på TV:n.

## Utveckla
`npm install`, sedan `npm run web` för snabb titt i webbläsaren eller `npm run android` för en Android TV-emulator.
