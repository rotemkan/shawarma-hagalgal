// Salads and sauces: just "there is" / "there isn't", no counting.
// Every tap is saved right away in config/toppingsOut; the customer site shows it crossed out.
import { get, ref, set } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js";

// Must be spelled exactly like the option values in the customer site (hagalgal.html).
export const TOPPINGS = ["חומוס", "טחינה", "עמבה", "עגבניה ומלפפון", "מלפפון חמוץ", "כרוב לבן", "כרוב סגול במיונז",
    "בצל סומק", "פטרוזיליה", "חריף", "חריף מאוד", "לימון כבוש"];
// Not always sold: "אין" until it is switched on (saved as false), and then hidden from customers completely.
export const SOMETIMES = ["לימון כבוש"];

export async function setupToppings(db) {
    const box = document.getElementById("toppings"), message = document.getElementById("toppingsMessage");
    const allBtn = document.getElementById("toppingsAll");
    let out;
    try {
        out = (await get(ref(db, "config/toppingsOut"))).val() || {};
    } catch (error) {
        console.error("Error loading toppings:", error);
        message.textContent = "הסלטים לא נטענו, רענן את הדף";
        return;
    }

    const isOut = (name) => (SOMETIMES.includes(name) ? out[name] !== false : !!out[name]);
    const paints = TOPPINGS.map((name) => {
        const button = document.createElement("button"), label = document.createElement("span"), state = document.createElement("b");
        button.type = "button"; button.className = "topping";
        label.textContent = name;
        button.append(label, state);
        const paint = () => {
            state.textContent = isOut(name) ? "אין" : "יש";
            button.classList.toggle("is-out", isOut(name));
        };
        button.addEventListener("click", async () => {
            const before = out[name] ?? null;
            const next = !isOut(name) ? true : SOMETIMES.includes(name) ? false : null;
            out[name] = next;
            paint();
            button.disabled = true;
            try {
                await set(ref(db, `config/toppingsOut/${name}`), next);
                message.textContent = "";
            } catch (error) {
                console.error("Error saving topping:", error);
                out[name] = before;
                paint();
                message.textContent = "השינוי לא נשמר, נסה שוב";
            } finally {
                button.disabled = false;
            }
        });
        box.append(button);
        paint();
        return paint;
    });

    allBtn.hidden = false;
    allBtn.addEventListener("click", async () => {
        try {
            await set(ref(db, "config/toppingsOut"), null);
            out = {};
            paints.forEach((paint) => paint());
            message.textContent = "";
        } catch (error) {
            console.error("Error saving toppings:", error);
            message.textContent = "השינוי לא נשמר, נסה שוב";
        }
    });
}
