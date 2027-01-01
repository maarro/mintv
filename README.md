# Min TV

Enkel IPTV-app för Google TV. Loggar in med Xtream-uppgifter och visar film, serier, livekanaler och tablå.
Byggd med React Native för TV, så att samma kod senare kan byggas för Apple TV.

## Installera
GitHub bygger `MinTV.apk` vid varje ändring på `main`. Den senaste ligger under **Releases**.

## Filer
- `src/xtream.ts`: all kontakt med Xtream-servern
- `src/store.ts`: sparade uppgifter, gillade kanaler och EPG-hämtning
- `src/media.tsx`: startsida, film, serier, detaljsidor och sök
- `src/Login.tsx`, `src/screens.tsx`, `src/Player.tsx`, `src/VodPlayer.tsx`: övriga vyer
- `test/`: låtsasserver och test med fjärrkontroll, körs i en Android TV-emulator vid push till grenen `test`

Inga inloggningsuppgifter ligger i koden. De skrivs in i appen och sparas krypterat på TV:n.

## Utveckla
`npm install`, sedan `npm run web` för snabb titt i webbläsaren eller `npm run android` för en Android TV-emulator.
