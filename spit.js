// The meat on the spit: how much is left (an estimate) and the "out of meat" button.
// Saved in config/menu/spit (the database rules already let only the manager write under config/menu).
// The customer site listens to config/menu/spit/out and stops selling dishes at once.
// The estimate only warns. Nothing closes by itself.
import { get, ref, set } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js";
import { safeOrders } from "./order-rows.js";

const DISHES = [["pita", "בפיתה", "פיתה"], ["lafa", "בלאפה", "לאפה"], ["tortilla", "טורטיות", "זוג טורטיות"], ["tray", "חמגשית", "חמגשית"]];
// Raw meat that each dish takes off the spit (grams, cooking loss and waste included), changed in the dialog.
// Fitted to the closing files of Nov-Dec 2026: a spit of about 17 kg per evening.
const DEFAULT_GRAMS = { pita: 300, lafa: 420, tortilla: 260, tray: 460 };
const STALE = 14 * 60 * 60 * 1000;   // yesterday's weight says nothing about today
const PLACES = ["Orders", "Deliveries", "PreviousOrders"];

const $ = (id) => document.getElementById(id);
const countDishes = (records) => Object.fromEntries(DISHES.map(([key, value]) => [key, records.filter((r) => (r.wrapping || [])[0] === value).length]));
const newSince = (spit) => ([id]) => id > (spit.since || "") || !!(spit.waiting && spit.waiting[id]);

export function estimate(spit, entries) {
    const sold = countDishes(entries.filter(newSince(spit)).map(([, order]) => order));
    const grams = { ...DEFAULT_GRAMS, ...spit.grams };
    const total = spit.kg * 1000;
    const used = DISHES.reduce((sum, [key]) => sum + (sold[key] + ((spit.cleared || {})[key] || 0)) * grams[key], 0);
    const left = Math.max(0, total - used), pitas = Math.floor(left / grams.pita), share = left / total;
    // Evenings differ from each other, so the warnings come early
    const level = pitas <= 5 || share <= 0.08 ? "stop" : pitas <= 12 || share <= 0.2 ? "low" : "ok";
    return { left, pitas, share, level };
}

export function setupSpit(db) {
    if (!$("spit")) return { setOut() {}, async keepCleared() {} };   // an older copy of the page, right after an update
    const spitRef = ref(db, "config/menu/spit"), dialog = $("spitDialog"), message = $("spitMessage");
    const number = (name) => Number(dialog.querySelector(`[name="${name}"]`).value);
    let spit = {};

    const loadSpit = async () => { spit = (await get(spitRef)).val() || {}; };
    async function loadOrders() {
        const all = await Promise.all(PLACES.map((place) => get(ref(db, place + "/"))));
        return all.map((s) => Object.entries(safeOrders(s.val())));
    }

    function show(entries) {
        const box = $("spit"), known = spit.kg > 0 && Date.now() - spit.setAt < STALE;
        const now = known ? estimate(spit, entries) : null;
        box.dataset.level = spit.out ? "out" : now ? now.level : "none";
        $("spitBar").hidden = !now || !!spit.out;
        if (now) $("spitFill").style.width = Math.round(now.share * 100) + "%";
        const about = now ? `נשארו בערך ${now.pitas} פיתות (${Math.round(now.share * 100)}%)` : "";
        $("spitText").textContent = spit.out ? "הבשר נגמר. באתר אפשר להזמין רק צ׳יפס, פוטטוס ושתייה"
            : !now ? "כמה בשר יש היום? כותבים משקל ומקבלים התראה לפני שנגמר"
            : now.level === "stop" ? "הבשר כמעט נגמר, מומלץ לסגור. " + about
            : now.level === "low" ? "הבשר עומד להיגמר. " + about : about;
        $("spitOut").textContent = spit.out ? "יש שוב בשר" : "נגמר הבשר";
        $("spitOut").className = "btn " + (spit.out ? "btn-success" : "btn-danger");
        $("spitEdit").textContent = now ? "עדכון משקל" : "כמה בשר יש?";
    }

    async function refresh() {
        try {
            await loadSpit();
            show(spit.kg ? [...new Map((await loadOrders()).flat())] : []);
        } catch (error) {
            console.error("Error loading the meat status:", error);
            $("spit").dataset.level = "none";
            $("spitBar").hidden = true;
            $("spitText").textContent = "מצב הבשר לא נטען, מנסה שוב";
        }
    }

    async function setOut(out) {
        try {
            await set(ref(db, "config/menu/spit/out"), out);
        } catch (error) {
            console.error("Error saving the meat status:", error);
            alert("השמירה נכשלה, נסה שוב. האתר לא השתנה.");
        }
        return refresh();
    }

    function preview() {
        const pitas = Math.floor(number("kg") * 1000 / number("pita"));
        $("spitPreview").textContent = pitas > 0 && Number.isFinite(pitas) ? `מספיק בערך ל־${pitas} פיתות` : "";
    }

    $("spitOut").addEventListener("click", () => {
        if (confirm(spit.out ? "להחזיר את המנות עם הבשר לאתר?" : "נגמר הבשר? הלקוחות לא יוכלו להזמין פיתה, לאפה, טורטיות וחמגשית.")) setOut(!spit.out);
    });
    $("spitEdit").addEventListener("click", () => {
        const values = { ...DEFAULT_GRAMS, ...spit.grams, kg: "" };
        Object.entries(values).forEach(([name, value]) => { dialog.querySelector(`[name="${name}"]`).value = value; });
        message.textContent = "";
        preview();
        dialog.showModal();
    });
    dialog.addEventListener("input", () => { message.textContent = ""; preview(); });
    $("spitCancel").addEventListener("click", () => dialog.close());
    $("spitSave").addEventListener("click", async () => {
        const kg = number("kg");
        if (!(kg > 0 && kg <= 200)) { message.textContent = "צריך לכתוב כמה קילו בשר יש"; return; }
        const bad = DISHES.find(([key]) => !(number(key) >= 10 && number(key) <= 1000));
        if (bad) { message.textContent = "חסרה כמות בשר ל" + bad[2]; return; }
        $("spitSave").disabled = true;
        try {
            // From here on: every new order, and the ones still waiting to be cut
            const [waiting, ...done] = await loadOrders();
            const ids = [waiting, ...done].flat().map(([id]) => id);
            await set(spitRef, {
                kg, grams: Object.fromEntries(DISHES.map(([key]) => [key, number(key)])), setAt: Date.now(), out: false,
                since: ids.reduce((max, id) => (id > max ? id : max), ""), waiting: Object.fromEntries(waiting.map(([id]) => [id, true]))
            });
            dialog.close();
            await refresh();
        } catch (error) {
            console.error("Error saving the meat weight:", error);
            message.textContent = "השמירה נכשלה, נסה שוב";
        } finally {
            $("spitSave").disabled = false;
        }
    });

    refresh();
    setInterval(refresh, 10000);
    return {
        setOut,
        // Called before the closed orders are deleted, so the meat they used is not "given back"
        async keepCleared() {
            await loadSpit();
            if (!spit.kg) return;
            const closed = Object.entries(safeOrders((await get(ref(db, "PreviousOrders/"))).val())).filter(newSince(spit)).map(([, order]) => order);
            const now = countDishes(closed), before = spit.cleared || {};
            await set(ref(db, "config/menu/spit/cleared"), Object.fromEntries(DISHES.map(([key]) => [key, now[key] + (before[key] || 0)])));
        }
    };
}
