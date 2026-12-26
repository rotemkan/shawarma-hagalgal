// How the toppings of an order are written on the orders screen. Display only: the saved order never changes.
// Took almost everything -> "הכול חוץ מ: ...". Took only some -> the plain list, as always.
import { esc } from "./safe.js";
import { SOMETIMES, TOPPINGS } from "./toppings.js";

const HOT = ["חריף", "חריף מאוד"];
const REGULAR = TOPPINGS.filter((t) => !HOT.includes(t) && !SOMETIMES.includes(t));
const MAX_MISSING = 3;   // more than this missing: the plain list is easier

// out = toppings marked "אין" on the stock page: the customer could not pick them, so they are not "missing".
export function toppingsHtml(options, out = []) {
    const chosen = options || [];
    const missing = REGULAR.filter((t) => !chosen.includes(t) && !out.includes(t));
    const taken = REGULAR.filter((t) => chosen.includes(t));
    if (missing.length > MAX_MISSING || taken.length <= missing.length) return `<b>${esc(chosen.join(", "))}</b>`;

    // Hot is always spelled out, and so is anything that is not a regular topping (preserved lemon, for example).
    const hot = HOT.filter((t) => chosen.includes(t));
    const extra = chosen.filter((t) => !REGULAR.includes(t) && !HOT.includes(t));
    return `<b>הכול${missing.length ? ` <span class="top-no">חוץ מ: ${esc(missing.join(", "))}</span>` : ""}</b>`
        + (extra.length ? `<br><b>+ ${esc(extra.join(", "))}</b>` : "")
        + `<br><b class="${hot.length ? "top-hot" : "top-mild"}">${hot.length ? "עם " + esc(hot.join(" + ")) : "בלי חריף"}</b>`;
}
