# Google Calendar and Drive

The **Google Calendar and Drive** plugin lets each person sync the plan to a calendar in their own Google account and import photos from their own Drive. Tabi never sees anyone's other calendars or files: it asks for scopes that only cover calendars and files it created itself.

One-time setup, in the Google Cloud project behind your Firebase project (https://console.cloud.google.com, same project id):

1. **APIs and Services > Library:** enable the **Google Calendar API** and the **Google Drive API**.
2. **Google Auth platform** (also called the OAuth consent screen).
   - **Branding:** app name Tabi and your support email.
   - **Audience:** user type External, publishing status **Testing**. Under **Test users** add yourself and the people you travel with (they must be real Google accounts).
   - **Data Access:** **Add or remove scopes**, then add `https://www.googleapis.com/auth/calendar.app.created` and `https://www.googleapis.com/auth/drive.file`.
3. **Clients** (or **APIs and Services > Credentials > Create credentials > OAuth client ID**): create a client of type **Web application**. Under Authorized JavaScript origins add your site address (for example `https://tabi.example.com`) and `http://localhost:5173`. No redirect URI is needed. Copy the **Client ID**, which ends in `.apps.googleusercontent.com`. It is not a secret, and you do not need the client secret.
4. Sign in to Tabi as an admin, open **Account > Plugins and settings**, and paste the client ID into **Google Calendar and Drive**. (Or set `GOOGLE_CLIENT_ID` on the server.) Reload open tabs to pick it up.

Each person then syncs from **Days > Google Calendar**, and imports photos from **Photos > More > From Google Drive**. Google shows an "unverified app" warning to test users: choose Advanced, then continue. To let anyone use it, publish the app in Google Auth platform; Google may ask for verification for the calendar scope.
