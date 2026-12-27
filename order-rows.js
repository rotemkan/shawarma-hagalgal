// One customer order = one row. The database keeps a separate record per dish / fries / can;
// records sent together have the same name, phone and exact order time, so they are shown as one.
// Display only: the records, the stock and the day summary keep working per record.
import { esc } from "./safe.js";

const first = (list) => (list || [])[0] || "";

// entries = [[id, record], ...] -> [{ ids, records }, ...] in the same order
export function groupOrders(entries) {
    const groups = new Map();
    entries.forEach(([id, record]) => {
        const key = record.orderTime ? JSON.stringify([record.name, record.phone, record.orderTime]) : id;
        if (!groups.has(key)) groups.set(key, { ids: [], records: [] });
        groups.get(key).ids.push(id);
        groups.get(key).records.push(record);
    });
    return [...groups.values()];
}

const times = (n) => (n > 1 ? ` <b class="times" dir="ltr">×${n}</b>` : "");

// ["ציפס", "ציפס", "פוטטוס"] -> "ציפס ×2, פוטטוס"
function counted(records, field) {
    const counts = new Map();
    records.forEach((r) => (r[field] || []).filter(Boolean).forEach((v) => counts.set(v, (counts.get(v) || 0) + 1)));
    return [...counts].map(([v, n]) => `<span class="nowrap">${esc(v)}${times(n)}</span>`).join("<br>");
}

const unique = (records, field) => [...new Set(records.map((r) => (r[field] || "").trim()).filter(Boolean))];

// toppings(record) -> safe HTML for the toppings of one dish
export function orderCells({ records }, toppings) {
    // Identical dishes (same toppings, same comment) become one line with ×2
    const dishes = new Map();
    records.filter((r) => first(r.wrapping)).forEach((r) => {
        const key = JSON.stringify([first(r.wrapping), [...(r.options || [])].sort(), (r.dishComments || "").trim()]);
        if (!dishes.has(key)) dishes.set(key, { record: r, n: 0 });
        dishes.get(key).n++;
    });
    const lines = [...dishes.values()].map(({ record, n }) => ({
        name: esc(first(record.wrapping)) + times(n), toppings: toppings(record), comment: esc((record.dishComments || "").trim())
    }));

    const dishCells = lines.length === 0 ? "<td></td><td></td>"
        : lines.length === 1 ? `<td>${lines[0].name}</td><td>${lines[0].toppings}</td>`
        : `<td colspan="2" class="dishes">${lines.map((l) => `<div class="dish"><span>${l.name}</span><span>${l.toppings}${l.comment ? `<br><b class="dish-note">${l.comment}</b>` : ""}</span></div>`).join("")}</td>`;
    // Several dishes: each comment sits next to its own dish, so nobody has to guess which one it is about
    const comments = (lines.length === 1 ? [lines[0].comment] : [])
        .concat(unique(records.filter((r) => !first(r.wrapping)), "dishComments").map(esc)).filter(Boolean).join("<br>");
    const price = records.reduce((sum, r) => sum + (Number(r.price) || 0), 0);

    return `
        <td>${esc(records[0].name)}</td>
        <td>${esc(records[0].phone)}</td>
        ${dishCells}
        <td>${counted(records, "additions")}</td>
        <td>${counted(records, "drinks")}</td>
        <td>${unique(records, "address").map(esc).join("<br>")}</td>
        <td><span style="color: red;font-weight: bold;">${comments}</span></td>
        <td>${price || "N/A"}</td>
        <td>${unique(records, "paymentMethod").map(esc).join("<br>")}</td>
    `;
}
