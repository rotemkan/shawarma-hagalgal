// "להכנה עכשיו": how many of each item the orders on screen still need.
// An order counts until it leaves the orders screen (cleared, cancelled or sent to deliveries).
const FRYER = [["ציפס", "צ׳יפס"], ["פוטטוס", "פוטטוס"]];
const SPIT = [["טורטיות", "זוג טורטיות"], ["בפיתה", "פיתה"], ["בלאפה", "לאפה"], ["חמגשית", "חמגשית"]];

const count = (orders, field, value) => orders.filter((order) => (order[field] || []).includes(value)).length;

function group(items, orders, field) {
    const box = document.createElement("div");
    box.className = "prep-group prep-" + field;
    items.forEach(([value, label]) => {
        const n = orders ? count(orders, field, value) : "?";
        const item = document.createElement("span"), number = document.createElement("b");
        item.className = "prep-item" + (n === 0 ? " is-zero" : "");
        number.textContent = n;
        item.append(number, label);
        box.append(item);
    });
    return box;
}

// orders = null when they could not be loaded: better a question mark than an old number.
export function showPrepCount(orders) {
    document.getElementById("prepCount").replaceChildren(group(FRYER, orders, "additions"), group(SPIT, orders, "wrapping"));
}
