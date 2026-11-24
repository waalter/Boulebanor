# Bubbla

Lokal läsare för iMessage/SMS på Windows. Öppna `sms.db` från en iPhone-backup — allt parsas i webbläsaren och lämnar aldrig din dator.

## Windows (utan Mac)

1. Installera **Apple Devices** (eller iTunes) och ta en **lokal, okrypterad** backup av iPhone.
2. Gå till:
   - `%USERPROFILE%\Apple\MobileSync\Backup\<enhets-id>\`
   - eller äldre: `%APPDATA%\Apple Computer\MobileSync\Backup\<enhets-id>\`
3. Öppna filen `3d0d7e5fb2ce288813306e4d4636395e047a3d28` i Bubbla (det är `sms.db` utan filändelse).

## Kom igång

```bash
npm install
npm run dev
```

## Begränsningar

- Ingen live-iMessage på Windows (Apples protokoll). För chatt i realtid: Beeper, eller en Mac-brygga.
- Krypterade backuper går inte att läsa här.
- Bifogor (bilder/video) visas inte ännu — bara text.
