# Backup and restore

Your library lives only in the browser you use it in (IndexedDB). Nothing is sent anywhere. That makes it private, but it also means the data can be lost if you clear this site's data, use a private window, or the browser frees space. A backup file is your safety net.

## Make a backup

1. Open **Settings**.
2. Under **Back up your library**, choose **Export backup**.
3. Your browser saves `book-library-backup-YYYY-MM-DD.json`. Keep it somewhere safe, such as a cloud drive.

Settings shows when you last exported. The file includes every book, note, quote, reading history entry and uploaded cover image, plus your theme and default shelf view.

## Restore a backup

1. Open **Settings**, then **Choose backup file** under **Restore from a backup**.
2. The app checks the whole file before changing anything. If something is wrong, it says what and changes nothing.
3. A preview shows when the backup was made and what is in it.
4. Pick a mode:
   - **Merge** (default) keeps your current library and adds only books it doesn't already have. A book counts as already here when it has the same internal id (the same book exported earlier) or the same ISBN. Skipped books are listed.
   - **Replace** deletes the library in this browser and restores the backup exactly. You must type `REPLACE` to confirm, and the dialog offers to export your current library first.
5. The import runs as a single database transaction: either all of it is saved or none of it is.

## Moving to another browser or device

Export on the old one, open the app on the new one, and restore with **Merge** (or **Replace** if the new one is empty or should match exactly).

## Clear all data

**Settings → Clear all data** deletes every book, note, quote, history entry and cover. Type `DELETE` to confirm. Your theme and view settings stay. The dialog offers to export a backup first.

## Keeping data from being cleared

**Settings → Storage** shows how much space the library uses. **Ask the browser to keep it** requests persistent storage, so the browser won't clear it automatically when space runs low. Browsers may say no; regular backups are still the reliable protection.

## File format (version 1)

```json
{
  "app": "personal-book-library",
  "formatVersion": 1,
  "exportedAt": "2026-12-13T12:00:00.000Z",
  "data": {
    "books": [ /* Book rows, as stored */ ],
    "notes": [ /* BookNote rows */ ],
    "activity": [ /* ReadingActivity rows */ ],
    "covers": [ { "id": "…", "bookId": "…", "mimeType": "image/jpeg", "data": "<base64>", "createdAt": "…" } ],
    "settings": { "theme": "system", "defaultView": "grid" }
  }
}
```

Validation (`src/domain/backup.ts`, Zod) checks every field, limits sizes, strips unknown fields, and checks that ids and ISBNs are unique and that every note, history entry and cover belongs to a book in the file. A file from a newer app version is refused with a message to update. If the format changes, `formatVersion` goes up and older files get an upgrade step.
