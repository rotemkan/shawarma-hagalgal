// "Today's meat" button: which meat is on the spit and what each dish costs with it.
// Saved in config/menu; the customer site reads it when the page opens.
import { get, ref, set } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js";

const MEATS = [["entrecote", "אנטריקוט"], ["veal", "עגל"], ["pargit", "פרגית"]];
const DISHES = [["pita", "פיתה"], ["lafa", "לאפה"], ["tortilla", "זוג טורטיות"], ["tray", "חמגשית"]];
// Used until prices are saved for that meat.
const DEFAULT_PRICES = {
    entrecote: { pita: 44, lafa: 54, tortilla: 35, tray: 49 },
    veal: { pita: 39, lafa: 49, tortilla: 35, tray: 47 },
    pargit: { pita: 39, lafa: 49, tortilla: 35, tray: 47 }
};

export function setupMeatButton(db) {
    const menuRef = ref(db, "config/menu");
    const button = document.getElementById("meatBtn"), dialog = document.getElementById("meatDialog");
    const choices = document.getElementById("meatChoices"), prices = document.getElementById("meatPrices");
    const message = document.getElementById("meatMessage"), save = document.getElementById("meatSave");
    const nameOf = (key) => (MEATS.find(([k]) => k === key) || MEATS[0])[1];
    let menu = { meat: "entrecote", prices: {} }, chosen = "entrecote", loaded = false;

    const showButton = () => { button.textContent = "הבשר היום: " + nameOf(menu.meat); };

    async function load() {
        try {
            const saved = (await get(menuRef)).val() || {};
            menu = { meat: saved.meat || "entrecote", prices: saved.prices || {} };
            loaded = true;
            showButton();
        } catch (error) {
            console.error("Error loading menu:", error);
            button.textContent = "הבשר היום: לא נטען";
        }
    }

    function choose(key) {
        chosen = key;
        message.textContent = "";
        choices.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.key === key));
        const now = { ...DEFAULT_PRICES[key], ...(menu.prices[key] || {}) };
        DISHES.forEach(([dish]) => { prices.querySelector(`[name="${dish}"]`).value = now[dish] ?? ""; });
    }

    MEATS.forEach(([key, label]) => {
        const b = document.createElement("button");
        b.type = "button"; b.className = "btn"; b.dataset.key = key; b.textContent = label;
        b.addEventListener("click", () => choose(key));
        choices.append(b);
    });
    DISHES.forEach(([dish, label]) => {
        const row = document.createElement("label"), input = document.createElement("input");
        input.type = "number"; input.name = dish; input.min = 1; input.max = 500; input.inputMode = "numeric";
        row.append(label, input);
        prices.append(row);
    });

    button.addEventListener("click", async () => {
        await load();
        if (!loaded) return;
        choose(menu.meat);
        dialog.showModal();
    });
    document.getElementById("meatCancel").addEventListener("click", () => dialog.close());
    save.addEventListener("click", async () => {
        const values = {};
        for (const [dish, label] of DISHES) {
            const n = Number(prices.querySelector(`[name="${dish}"]`).value);
            if (!Number.isInteger(n) || n < 1 || n > 500) { message.textContent = "חסר מחיר ל" + label; return; }
            values[dish] = n;
        }
        const next = { meat: chosen, prices: { ...menu.prices, [chosen]: values } };
        save.disabled = true;
        try {
            // Not the whole of config/menu: the meat on the spit is saved there too (spit.js)
            await set(ref(db, `config/menu/prices/${chosen}`), values);
            await set(ref(db, "config/menu/meat"), chosen);
            menu = next;
            showButton();
            dialog.close();
        } catch (error) {
            console.error("Error saving menu:", error);
            message.textContent = "השמירה נכשלה, נסה שוב";
        } finally {
            save.disabled = false;
        }
    });

    load();
}
