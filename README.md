# שותף: אפליקציה לניהול משק בית בדירת שותפים

React Native (Expo) + Neon (Postgres, Neon Auth, Data API), עם שרת Node קטן ופריסה ל-Railway.
כללי העבודה והתחום נמצאים ב-[CLAUDE.md](CLAUDE.md), ולוח הזמנים ב-[docs/plan.md](docs/plan.md).

## מה צריך במחשב
- **Node.js 22.12 ומעלה**: https://nodejs.org (בודקים עם `node -v`).
- באייפון: אפליקציית **Expo Go**.

## הרצה
- **בדפדפן (הכי פשוט):** לוחצים פעמיים על `frontend\run-web.bat`. הוא מתקין הכול, מפעיל את השרת בחלון נפרד ופותח את האפליקציה בכתובת http://localhost:8081, מחוברת ל-Neon.
- **באייפון:**
  ```bash
  cd frontend
  npm install
  npx expo start      # סורקים את קוד ה-QR עם המצלמה, והאפליקציה נפתחת ב-Expo Go
  ```
  בפעם הראשונה מעתיקים את `frontend/.env.example` לקובץ `frontend/.env`.

## בדיקות
```bash
cd frontend && npx tsc --noEmit && npx jest
cd backend && npm run typecheck && npm test && npm run build
```
בדיקות ההרשאות (RLS) וכללי העסק במסד הנתונים: `neon/tests/rls_and_rules_test.sql`. הן מסתיימות ב-`ALL TESTS PASSED`, ומריצים אותן עם `infra/db.mjs` (ראו [infra/README.md](infra/README.md)).

## פריסה לאינטרנט
Railway, עם שתי סביבות: `production` (ענף `main`) ו-`dev` (ענף `dev`). כל המדריך, צעד אחר צעד: [infra/README.md](infra/README.md).

## מבנה הפרויקט
```
frontend/   the Expo app (screens in app/, logic in src/domain/, web server in server/)
backend/    Node server: /health, /api/auth/* (Neon Auth proxy for the web), /api/assistant (AI)
infra/      Neon CLI + Railway CLI setup scripts; README.md = deploy guide (Hebrew)
neon/       migrations and SQL tests (the database source of truth)
supabase/   old reference copy of the schema (not used by the app)
docs/       plan, auth, accessibility, design, AI-usage log
```
