# Universal Website Development Engine

Private software for building independent customer websites. Current version builds **static and catalogue websites**, and **dynamic websites** with their own server, database, owner sign-in, enquiry inbox and basic content editing.

## Start

```powershell
cd D:\Universal-Website-Engine; npm run dashboard
```

Open http://127.0.0.1:4300 — Create New Website → Generate → Run quality check → Preview → Approve → Create delivery ZIP.

For a dynamic website choose **Website type: Dynamic** in the wizard. Try its admin area on this computer (temporary database and account):

```powershell
cd D:\Universal-Website-Engine; npm run uwe -- preview CLIENT-0003
```

First time on a new computer: install Node.js 24+ and run `npm ci`. Chrome or Edge is needed for quality checks.

See `PROJECT_STATUS.md` for what works and `documentation/` for details.
