# Contributing to SheetToDashboard

Thank you for helping improve SheetToDashboard for freelancers, households, and personal habit trackers!

## Principles
1. **Zero Database, Sheet-Only Permissions:** Keep everything running inside Google Apps Script using only `SpreadsheetApp` (no Google Drive file-scan permissions).
2. **Minimum 3-Column Standard:** Never require more than `Month`, `Category` (or `Client`/`Habit`), and `Amount` (or `Price`/`Count`).
3. **Apps Script Safe `<script>` Rule:** Never use `//` inside inline `<script>` tags in `apps-script/Index.html` (`/* ... */` for comments and `'https:'+'/'+'/'` for URLs).
4. **Fictional Demo Data Only:** Keep all templates free of real client records or country-specific tax assumptions.
