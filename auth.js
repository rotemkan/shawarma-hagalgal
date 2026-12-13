// Email + password login for the admin pages (Firebase Authentication, email/password provider).
// Roles: the user whose UID is MANAGER_UID is the manager and gets every page.
// Any other user in the project is an employee: deliveries.html works, the other pages show "no permission".
// Since every user counts at least as an employee, self sign-up must stay disabled:
//   Firebase console -> Authentication -> Settings -> User actions -> "Enable create (sign-up)" unchecked.
// Users are added, disabled or deleted in Authentication -> Users.
// The database rules (database.rules.json) enforce the same roles; this file only decides what the pages show.
import {
    getAuth,
    onAuthStateChanged,
    signInWithEmailAndPassword,
    signOut
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";

// Not a secret: it only names which user is the manager. Must match the UID in database.rules.json.
const MANAGER_UID = "q40JBdOaKbgoafLpL3YdgbH10er2";

const ERROR_MESSAGES = {
    // With email enumeration protection (the default) this also means "no such user in this project".
    "auth/invalid-credential": "אימייל או סיסמה שגויים",
    "auth/invalid-email": "כתובת האימייל לא תקינה",
    "auth/wrong-password": "אימייל או סיסמה שגויים",
    "auth/user-not-found": "אימייל או סיסמה שגויים",
    "auth/user-disabled": "המשתמש הזה הושבת",
    "auth/too-many-requests": "יותר מדי ניסיונות. נסה שוב בעוד כמה דקות",
    "auth/network-request-failed": "אין חיבור לאינטרנט",
    "auth/operation-not-allowed": "כניסה עם סיסמה לא הופעלה בקונסול"
};

// Resolves once an allowed user is signed in. Until then the page shows only the login screen,
// so callers should `await` this before reading or writing the database.
// With managerOnly, an employee sees a "no permission" message instead and the promise never resolves.
export function requireAdminLogin(app, { managerOnly = false } = {}) {
    const auth = getAuth(app);
    return new Promise((resolve) => {
        let resolved = false;
        onAuthStateChanged(auth, (user) => {
            if (user && !resolved && managerOnly && user.uid !== MANAGER_UID) {
                showNoPermission();
                addLogoutButton(auth);
            } else if (user && !resolved) {
                resolved = true;
                hideLoginScreen();
                addLogoutButton(auth);
                resolve(user);
            } else if (!user && resolved) {
                // Signed out (here or in another tab): start over.
                window.location.reload();
            } else if (!user) {
                showLoginScreen(auth);
            }
        });
    });
}

const STYLE = `
#admin-login {
    position: fixed; top: 0; right: 0; bottom: 0; left: 0; z-index: 100000;
    display: flex; align-items: center; justify-content: center;
    background: #f4f4f4; font-family: Arial, sans-serif; direction: rtl;
}
/* border-box: the padding is inside the width, so the box is never wider than the screen. */
#admin-login form, #admin-login .message {
    box-sizing: border-box; width: 320px; max-width: calc(100% - 24px);
    background: #fff; padding: 32px 28px; border-radius: 12px;
    box-shadow: 0 4px 20px rgba(0,0,0,0.12);
    display: flex; flex-direction: column; gap: 14px; text-align: center;
}
/* While the login or "no permission" screen is up, the page behind it is hidden. Otherwise a wide
   table behind it (e.g. on deliveries.html) makes some phones shift the screen sideways. */
html.admin-covered body > *:not(#admin-login) { display: none !important; }
#admin-login h2 { margin: 0 0 6px; }
#admin-login input {
    width: 100%; box-sizing: border-box;
    font-size: 18px; padding: 10px 12px; border: 1px solid #bbb; border-radius: 8px; text-align: center;
}
#admin-login button {
    font-size: 18px; padding: 10px; margin: 0; border: none; border-radius: 8px;
    background: #2e7d32; color: #fff; cursor: pointer;
}
#admin-login button:disabled { opacity: 0.6; cursor: default; }
#admin-login .error { color: #c62828; min-height: 1.2em; font-size: 15px; }
/* A bar in the normal page flow, above the page content, so it never covers the page's own buttons.
   Right-aligned (the start of these RTL pages), so it stays in view when a wide table makes the page scroll sideways. */
#admin-logout-bar { direction: rtl; text-align: right; padding: 12px 12px 0; }
/* Two ids, so it beats both the pages' own "button" rules and "#admin-login button". */
#admin-logout-bar #admin-logout, #admin-login #admin-logout {
    padding: 6px 14px; margin: 0; font-size: 14px; border: 1px solid #999; border-radius: 6px;
    background: #fff; color: #333; cursor: pointer;
}
#admin-logout-bar #admin-logout:hover, #admin-login #admin-logout:hover { background: #eee; }
`;

function injectStyle() {
    if (document.getElementById("admin-login-style")) return;
    const style = document.createElement("style");
    style.id = "admin-login-style";
    style.textContent = STYLE;
    document.head.appendChild(style);
}

function showLoginScreen(auth) {
    const existing = document.getElementById("admin-login");
    if (existing?.querySelector("form")) return;
    existing?.remove(); // e.g. the "no permission" screen, after signing out
    injectStyle();
    document.documentElement.classList.add("admin-covered");

    const screen = document.createElement("div");
    screen.id = "admin-login";
    screen.innerHTML = `
        <form>
            <h2>כניסה לניהול</h2>
            <input type="email" name="email" autocomplete="username" placeholder="אימייל" dir="ltr" required>
            <input type="password" name="password" autocomplete="current-password" placeholder="סיסמה" dir="ltr" required>
            <button type="submit">כניסה</button>
            <div class="error"></div>
        </form>`;
    document.body.appendChild(screen);

    const form = screen.querySelector("form");
    const emailInput = form.elements.email;
    const passwordInput = form.elements.password;
    const button = screen.querySelector("button");
    emailInput.focus();

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        showError("");
        button.disabled = true;
        try {
            await signInWithEmailAndPassword(auth, emailInput.value.trim(), passwordInput.value);
            // onAuthStateChanged takes it from here.
        } catch (e) {
            showError(ERROR_MESSAGES[e.code] || "הכניסה נכשלה");
            passwordInput.select();
        } finally {
            button.disabled = false;
        }
    });
}

function showError(message) {
    const error = document.querySelector("#admin-login .error");
    if (error) error.textContent = message;
}

function hideLoginScreen() {
    document.getElementById("admin-login")?.remove();
    document.documentElement.classList.remove("admin-covered");
}

// Covers the page for a signed-in user who is not allowed on it.
function showNoPermission() {
    hideLoginScreen();
    injectStyle();
    document.documentElement.classList.add("admin-covered");
    const screen = document.createElement("div");
    screen.id = "admin-login";
    screen.innerHTML = `<div class="message"><h2>אין לך הרשאה לדף הזה</h2></div>`;
    document.body.appendChild(screen);
}

// On a covered page (the "no permission" screen) the button goes inside that screen's box;
// otherwise it goes in a bar at the top of the page.
function addLogoutButton(auth) {
    document.getElementById("admin-logout-bar")?.remove();
    document.getElementById("admin-logout")?.remove();
    injectStyle();
    const button = document.createElement("button");
    button.id = "admin-logout";
    button.type = "button";
    button.textContent = "יציאה";
    button.addEventListener("click", () => signOut(auth));

    const box = document.querySelector("#admin-login .message");
    if (box) {
        box.appendChild(button);
    } else {
        const bar = document.createElement("div");
        bar.id = "admin-logout-bar";
        bar.appendChild(button);
        document.body.prepend(bar);
    }
}
