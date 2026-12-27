# הקמת התשתית: Neon ו-Railway

המדריך הזה מקים פעם אחת את כל מה שצריך כדי שהאפליקציה תרוץ באינטרנט:

| סביבה ב-Railway | ענף ב-git | ענף ב-Neon | שירותים |
|---|---|---|---|
| `production` | `main` | `production` (`br-dawn-salad-bd1v0x4q`) | `frontend`, `backend` |
| `dev` | `dev` | `dev` (נוצר מ-production) | `frontend`, `backend` |

- **frontend**: גרסת הווב של האפליקציה (Expo). השרת הקטן `frontend/server/serve.js` מגיש אותה, ומעביר כל בקשה ל-`/api/...` לשרת ה-backend ברשת הפנימית של Railway. כך הדפדפן מדבר רק עם כתובת אחת, ועוגיית ההתחברות נשמרת.
- **backend**: שרת Node קטן (`backend/`). הוא אחראי על ההתחברות בדפדפן (פרוקסי ל-Neon Auth) ועל עוזר ה-AI.
- **Neon**: מסד הנתונים, ההתחברות (Neon Auth) וה-Data API. האפליקציה בטלפון ממשיכה לדבר עם Neon ישירות.

יש שני סקריפטים. כל אחד מגיע בשתי גרסאות: `.bat` ל-Windows (לחיצה כפולה) ו-`.sh` ל-Linux, Mac, Git Bash או WSL (`bash infra/neon-setup.sh`). שתי הגרסאות מריצות את אותו קובץ `.mjs`. **אפשר להריץ כל סקריפט שוב ושוב.** הוא בודק מה כבר קיים ויוצר רק את מה שחסר.

> הסקריפטים מתקינים לבד את Neon CLI (חבילת `neon`, גרסה 9.22.2) ואת Railway CLI (חבילת `@railway/cli`, גרסה 5.91.2) בתוך `infra/node_modules`. לא צריך להתקין אותם מראש.

---

## לפני שמתחילים (פעם אחת)

1. **Node.js 22.12 ומעלה** במחשב: https://nodejs.org. בודקים בחלון פקודה: `node -v`.
2. **חשבונות:** גישה לפרויקט ב-Neon ("השותף 2"), וחשבון Railway. נרשמים ל-Railway עם אותו חשבון GitHub שיש לו גישה לריפו `kerenseror/shutaf-app`.
3. **הקוד ב-GitHub:** המבנה החדש (`frontend/`, `backend/`, `infra/`) צריך להיות בענף `dev` ובענף `main`. הסביבה `dev` ב-Railway בונה מענף `dev`, והסביבה `production` בונה מ-`main`.
   ```bash
   git push origin dev
   # ואז Pull Request מ-dev ל-main באתר GitHub, ו-Merge
   ```
4. 🖱️ **בלוח הבקרה של Railway (ה-CLI לא יכול לעשות את זה):** מחברים את Railway ל-GitHub.
   1. נכנסים ל-https://railway.com ומתחברים.
   2. למעלה מימין: התמונה שלכם ← **Account Settings** ← **Integrations**.
   3. ליד **GitHub** לוחצים **Connect** (או **Configure**).
   4. בחלון של GitHub בוחרים את החשבון `kerenseror`, ומסמנים את הריפו `shutaf-app` (או "All repositories"). לוחצים **Install** / **Save**.

   בלי השלב הזה הסקריפט ייצור שירותים ריקים, ותצטרכו לחבר אותם לריפו ידנית (שלב 3 למטה).

---

## שלב 1: Neon

לוחצים פעמיים על `infra\neon-setup.bat` (או ב-Linux: `bash infra/neon-setup.sh`).

מה קורה:
1. **התחברות:** אם עוד לא התחברתם, נפתח דפדפן. מתחברים ל-Neon וחוזרים לחלון השחור.
2. **ענף `dev`:** אם הוא לא קיים, הסקריפט יוצר אותו כעותק של production (כולל הנתונים שיש שם היום).
3. **Neon Auth ו-Data API בענף dev:** אם הם כבויים, הסקריפט מדליק אותם. ב-dev הוא גם מאפשר כניסה מ-localhost.
4. **הכתובות:** מודפסות כתובות ה-Auth וה-Data API של שני הענפים, ונשמרות לקובץ `infra/neon-urls.local.json` (בלי סיסמאות; הקובץ לא נכנס ל-git). הסקריפט של Railway קורא אותו.
5. **מיגרציות בענף dev:** הקבצים ב-`neon/migrations/` רצים לפי הסדר. ענף שהועתק מ-production כבר כולל את `init` ואת `hardening`, אז הם רק נרשמים כמבוצעים ולא רצים שוב. הרישום נשמר בטבלה `shutaf_private.schema_migrations`.
6. **בדיקות:** `neon/tests/rls_and_rules_test.sql` רץ על dev. בסוף צריך להופיע **ALL TESTS PASSED** בירוק. הבדיקה לא משאירה שינויים במסד.
7. **מחרוזות החיבור:** בסוף הסקריפט שואל אם להציג את שתי מחרוזות ה-`DATABASE_URL`. **אלה סודות.** עונים `y` רק כשאתם מוכנים להעתיק אותן ישר ל-Railway (בשלב 2), לא לצ'אט ולא לקובץ.

> 🖱️ **אם הופיע "no Neon Auth URL for dev" או "no Data API URL":** ב-https://console.neon.tech בוחרים את הפרויקט "השותף 2" ← בוחרים למעלה את הענף **dev** ← בתפריט **Auth** לוחצים **Enable**, ובתפריט **Data API** לוחצים **Enable** (ספק התחברות: Neon Auth). אחר כך מריצים שוב את `neon-setup`.

---

## שלב 2: Railway

לוחצים פעמיים על `infra\railway-setup.bat` (או `bash infra/railway-setup.sh`).

מה קורה, ומה הוא שואל:
1. **התחברות** ל-Railway בדפדפן, אם צריך.
2. **פרויקט `shutaf`:** נוצר אם הוא לא קיים. אם Railway שואל באיזה Workspace, בוחרים את שלכם.
3. **עוזר AI:** "Set up the AI assistant now?" ברירת המחדל היא **לא** (`n`). אז האפליקציה משתמשת בעוזר הבסיסי, בחינם. אפשר להוסיף מפתח בהמשך (ראו "הפעלת עוזר ה-AI" למטה).
4. **סביבת production:** השירותים `backend` ו-`frontend` נוצרים מהריפו (ענף `main`). אחר כך נקבעים לכל שירות התיקייה (`/backend`, `/frontend`), הענף וקובץ ההגדרות (`/backend/railway.json`, `/frontend/railway.json`).
5. **משתנים של production** (הטבלה המלאה למטה). הסקריפט מבקש להדביק את `DATABASE_URL` של production. הטקסט לא מוצג על המסך. לוחצים Enter כדי לדלג (הוא נדרש רק לעוזר ה-AI).
6. **סביבת dev:** נוצרת כהעתק של production. אחר כך מוחלפים בה הענף (`dev`) והכתובות של ענף ה-dev ב-Neon. כאן מדביקים את `DATABASE_URL` של **dev**. אם מדלגים, הסקריפט מוחק מ-dev את ה-`DATABASE_URL` שהועתק מ-production, כדי ש-dev לא יגע במסד של production.
7. **כתובות ציבוריות:** לכל שירות בכל סביבה נוצרת כתובת `https://….up.railway.app`.
8. **Neon Auth:** הסקריפט מציע להוסיף את כתובות ה-frontend לרשימת הדומיינים המורשים ב-Neon Auth. עונים `Y`. בלי זה ההתחברות מהאתר תיכשל.
9. **סיכום:** הכתובות, ורשימה צהובה של מה שנשאר לעשות ידנית, אם יש כזה.

---

## שלב 3: 🖱️ בלוח הבקרה של Railway (בדיקה, ותיקון אם צריך)

ה-CLI לא תמיד מצליח לקבוע את הענף, את תיקיית השורש ואת קובץ ההגדרות. אם הסיכום הצהוב הזכיר משהו מאלה, או סתם כדי לוודא, בודקים כך:

1. נכנסים ל-https://railway.com/dashboard ← הפרויקט **shutaf**.
2. למעלה משמאל בוחרים סביבה: **production** (אחר כך חוזרים על הכול עם **dev**).
3. לוחצים על הריבוע של השירות **backend** ← לשונית **Settings**:
   - **Source** ← **Source Repo**: `kerenseror/shutaf-app`. אם כתוב "Connect Repo", לוחצים ובוחרים אותו.
   - **Source** ← **Branch connected to production**: `main` (ובסביבת dev: `dev`).
   - **Source** ← **Root Directory**: `/backend`.
   - **Config-as-code** ← **Railway Config File**: `/backend/railway.json` (חייבים את הנתיב המלא, כי הקובץ לא "עוקב" אחרי תיקיית השורש).
   - **Networking** ← **Public Networking**: צריכה להופיע כתובת `….up.railway.app` עם פורט `8080`. אם אין כתובת, לוחצים **Generate Domain** ומקלידים `8080`.
4. אותו דבר לשירות **frontend**, עם `/frontend`, `/frontend/railway.json` ופורט `3000`.
5. לשונית **Variables** של כל שירות: משווים לטבלה למטה.
6. אם בראש המסך מופיע פס סגול **Apply changes** / **Deploy**, לוחצים עליו.
7. **פריסה:** כל `git push` לענף `main` פורס ל-production, וכל push ל-`dev` פורס ל-dev. כדי לפרוס עכשיו: על כל שירות ← לשונית **Deployments** ← **Deploy** (או ⋮ ← **Redeploy**).

> המשתנים `EXPO_PUBLIC_*` של ה-frontend נקראים **בזמן הבנייה**. אחרי שמשנים אחד מהם צריך **Redeploy** ל-frontend.

---

## שלב 4: בדיקה

1. פותחים את כתובת ה-backend עם `/health` בסוף, למשל `https://backend-production-xxxx.up.railway.app/health`. צריך לראות `{"ok":true,"env":"production","commit":"…"}`.
2. פותחים את כתובת ה-frontend, נרשמים או מתחברים. אמורים להגיע למסך יצירה או הצטרפות לדירה, ולהישאר מחוברים גם אחרי רענון הדף.
3. חוזרים על הבדיקה בסביבת dev. שימו לב: dev עובד מול ענף dev ב-Neon, ולכן משתמש שנרשם ב-dev לא קיים ב-production.

---

## איפה שמים סודות

**סודות נשמרים רק במשתני Railway של השירות `backend`.** לא ב-git, לא ב-`.env` שנכנס ל-git, לא בצ'אט ולא באפליקציה.

| סוד | איפה | למה |
|---|---|---|
| `DATABASE_URL` | Railway ← backend ← Variables (ערך שונה ב-production וב-dev) | עוזר ה-AI: בדיקת חברות בדירה, נתוני הדירה, מגבלת קצב |
| `ANTHROPIC_API_KEY` או `NEON_AI_GATEWAY_TOKEN` | Railway ← backend ← Variables | הקריאה ל-Claude |

כל השאר (כתובות Neon Auth ו-Data API, `EXPO_PUBLIC_*`) **ציבורי**, ומותר שיהיה באפליקציה.

## המשתנים בכל סביבה

`${{…}}` הם "משתני הפניה" של Railway: Railway ממלא אותם לבד, בכל סביבה לפי השירותים שלה. אל תחליפו אותם בערכים.

**backend**

| משתנה | production | dev |
|---|---|---|
| `PORT` | `8080` | `8080` |
| `NEON_AUTH_URL` | `https://ep-jolly-frost-bdz1du53.neonauth.c-8.us-east-2.aws.neon.tech/neondb/auth` | כתובת ה-Auth של ענף dev (מ-`neon-setup`) |
| `AUTH_ORIGIN` | `https://${{frontend.RAILWAY_PUBLIC_DOMAIN}}` | אותו דבר |
| `CORS_ORIGINS` | `https://${{frontend.RAILWAY_PUBLIC_DOMAIN}}` | אותו דבר |
| `DATABASE_URL` 🔒 | של production | של dev |
| `ANTHROPIC_API_KEY` 🔒 (רשות) | | |
| `NEON_AI_GATEWAY_BASE_URL` + `NEON_AI_GATEWAY_TOKEN` 🔒 (רשות, במקום Anthropic) | | |
| `AI_CHAT_MODEL`, `AI_CHAT_MAX_PER_MINUTE`, `APP_TIME_ZONE` (רשות) | ברירות מחדל: `claude-sonnet-4-6`, `8`, `Asia/Jerusalem` | |

Railway מוסיף לבד את `RAILWAY_ENVIRONMENT_NAME` ואת `RAILWAY_GIT_COMMIT_SHA`. ה-backend מציג אותם ב-`/health`.

**frontend**

| משתנה | production | dev |
|---|---|---|
| `PORT` | `3000` | `3000` |
| `BACKEND_URL` | `http://${{backend.RAILWAY_PRIVATE_DOMAIN}}:${{backend.PORT}}` | אותו דבר |
| `EXPO_PUBLIC_NEON_AUTH_URL` | כתובת ה-Auth של production (כמו למעלה) | של dev |
| `EXPO_PUBLIC_NEON_DATA_API_URL` | `https://ep-jolly-frost-bdz1du53.apirest.c-8.us-east-2.aws.neon.tech/neondb/rest/v1` | של dev |
| `EXPO_PUBLIC_API_URL` | `https://${{backend.RAILWAY_PUBLIC_DOMAIN}}` | אותו דבר |
| `EXPO_PUBLIC_AI_ASSISTANT` | ריק = עוזר בסיסי; `on` = עוזר AI | |

## הפעלת עוזר ה-AI (רשות, עולה כסף)

1. ב-backend של הסביבה מוסיפים `DATABASE_URL`, ואחד מאלה: `ANTHROPIC_API_KEY`, או `NEON_AI_GATEWAY_BASE_URL` + `NEON_AI_GATEWAY_TOKEN`. אפשר להריץ שוב את `railway-setup` ולענות `y` על שאלת ה-AI.
2. ב-frontend של אותה סביבה מוסיפים `EXPO_PUBLIC_AI_ASSISTANT=on`, ואז **Redeploy**.
3. בדיקה: במסך העוזר שואלים "כמה אני חייב?". אם מופיעה ההודעה שהעוזר לא מחובר, ה-backend מחזיר `503 not_configured`: חסר מפתח או `DATABASE_URL`.

באפליקציה בטלפון, עוזר ה-AI עובד רק כשבקובץ `frontend/.env` (או בהגדרות של EAS) מוגדרים גם `EXPO_PUBLIC_API_URL=https://<כתובת ה-backend>` וגם `EXPO_PUBLIC_AI_ASSISTANT=on`.

## תקלות נפוצות

| מה רואים | מה עושים |
|---|---|
| ההתחברות באתר נכשלת עם "invalid origin" או "untrusted" | כתובת ה-frontend לא מורשית ב-Neon Auth. מריצים `infra\neon-setup.bat --trust production https://<frontend>` (או `dev`), או ב-Neon Console ← הענף ← **Auth** ← **Domains** ← **Add domain** |
| `502` או `bad_gateway` בכתובות `/api/...` | ה-backend לא רץ, או ש-`BACKEND_URL` שגוי. בודקים ב-Railway את ה-Deployments ואת הלוגים של backend |
| `503 BACKEND_URL is not set` | חסר `BACKEND_URL` ב-frontend |
| מתחברים, ואחרי רענון חוזרים למסך הכניסה | העוגייה לא נשמרה. בודקים שנכנסים לכתובת ה-frontend (לא ל-backend) ושהיא מתחילה ב-`https://` |
| שינוי ב-`EXPO_PUBLIC_*` לא משפיע | צריך **Redeploy** ל-frontend (הערכים נכנסים בזמן הבנייה) |
| `neon-setup` נכשל במיגרציה | הקובץ שנכשל לא נרשם ולא השאיר שינויים. מתקנים אותו ומריצים שוב |

## הרצה ידנית של חלקים

```bash
cd infra && npm install
DATABASE_URL='postgresql://…' node db.mjs migrate test   # מיגרציות + בדיקות על ענף כלשהו
node neon-setup.mjs --trust dev https://frontend-dev-xxxx.up.railway.app
```
