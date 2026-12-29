import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import { getDatabase, get, ref, set } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js";
import { requireAdminLogin } from "./auth.js";
import { esc } from "./safe.js";
import { setupMeatButton } from "./meat.js";
import { toppingsHtml } from "./order-toppings.js";
import { showPrepCount } from "./prep-count.js";
import { groupOrders, orderRows, safeOrders } from "./order-rows.js";
import { setupSpit } from "./spit.js";

const firebaseConfig = {
    apiKey: "AIzaSyDloIOJSWp_5lVtoNBIE5XrdTJgbCpNGjo",
    authDomain: "test-655b0.firebaseapp.com",
    databaseURL: "https://test-655b0-default-rtdb.firebaseio.com",
    projectId: "test-655b0",
    storageBucket: "test-655b0.firebasestorage.app",
    messagingSenderId: "948260428804",
    appId: "1:948260428804:web:78f1ea2db14800c5b42951"
};

const app = initializeApp(firebaseConfig);
const db = getDatabase();

// Nothing below runs until the manager has signed in (employees see a "no permission" message).
await requireAdminLogin(app, { managerOnly: true });

const spit = setupSpit(db);
const markedRows = new Map();
// The orders on screen, exactly as they came from the database (id -> order).
let currentOrders = new Map();

const toggleButton = document.getElementById('shopStatusBtn');
const configRef = ref(db, "config/");
const ordersTable = document.querySelector("#ordersTable tbody");
const previousOrdersTable = document.querySelector("#previousOrdersTable tbody");
const ordersRef = ref(db, "Orders/");
const PreviousOrders = ref(db, "PreviousOrders/");

document.querySelector("#deleteOrdersBtn").addEventListener("click", deleteOrders);
document.querySelector("#inventoryBtn").addEventListener("click", function(){ window.location.href = 'inventory.html';});
document.querySelector("#clearDbBtn").addEventListener("click", clearOrders);
document.querySelector("#sendToDeliveriesBtn").addEventListener("click", sendToDeliveries);
document.querySelector("#shopStatusBtn").addEventListener("click", function(){toggleShopStatus(true);});
document.querySelector("#closeDayBtn").addEventListener("click", loadClosingDay); 
document.querySelector("#backBtn").addEventListener("click", backToOrders);
document.querySelector("#clearPrevOrdersBtn").addEventListener("click", clearPreviousOrders);

// Marks every order on screen. Uses the real orders, not the table text, so nothing (like the order time) is lost.
function addAllOrdersToMap() {
    markedRows.clear();
    currentOrders.forEach((order, id) => markedRows.set(id, [order, "markedDummy"]));
}

function closeDay(){
    // const ordersTable1 = document.querySelector("#ordersTable tbody");
    // const rows = ordersTable1.querySelectorAll("tr");
    // if(rows.size != 0){
    //     var userResponse = confirm("יש הזמנות שלא ניקית מהמסך הראשי. להוסיף אותן למסך הסיכום?");
    //     if(userResponse){
    //         clearOrders();
    //     }
    // }
   
    document.getElementById('customer-orders-page').style.display = 'none';
    document.getElementById('customer-orders-floating-buttons').style.display = 'none';
    document.getElementById('close-day-page').style.display = 'block'
    document.getElementById('close-day-floating-buttons').style.display = 'block';            
}

function backToOrders(){
    document.getElementById('customer-orders-page').style.display = 'block';
    document.getElementById('customer-orders-floating-buttons').style.display = 'block';
    document.getElementById('close-day-page').style.display = 'none'
    document.getElementById('close-day-floating-buttons').style.display = 'none';            
}

function clearOrders() {
    var userResponse = true;
    if(markedRows.size == 0){
        userResponse = confirm("שים לב! פעולה זו תמחק את כל ההזמנות הקיימות. האם אתה בטוח?");
        if(userResponse){
            addAllOrdersToMap();
        }
    }
    else{
        userResponse = confirm("למחוק את כל ההזמנות המסומנות?");
    }
    if (userResponse) {
    const deletePromises = Array.from(markedRows).map((order) => {
        order[1][0].handledTime = getCurrentTime();
        set(ref(db, `Orders/${order[0]}`), null);
        set(ref(db, `PreviousOrders/${order[0]}`), order[1][0]);
    });

    Promise.all(deletePromises)
        .then(() => {
            markedRows.clear();
            loadOrders();
        })
        .catch(error => {
            console.error("Error deleting marked orders:", error);
            alert("An error occurred while deleting marked orders.");
        });
    
    }
}

function deleteOrders() {
    var userResponse = confirm("מחיקת כל ההזמנות המסומנות?");
    if (userResponse) {  
        var deletedOrders = [];        
        const deletePromises = Array.from(markedRows).map((order) => {
            deletedOrders.push(order[1][0]);
            set(ref(db, `Orders/${order[0]}`), null);
        });
        Promise.all(deletePromises)
            .then(() => {
                markedRows.clear();
                loadOrders();
            })
            .catch(error => {
                console.error("Error deleting marked orders:", error);
                alert("An error occurred while deleting marked orders.");
            });
        updateInventory(deletedOrders, true);

    }
}

function sendToDeliveries() {
    var userResponse = confirm("שליחת כל ההזמנות המסומנות למסך משלוחים?");
    if (userResponse) {
        let address = prompt("נא לעדכן כתובת למשלוח");
        let shouldUpdateAddress = true;
        if (address == null || address.trim() == "") {
            const noAddressResponse = confirm("להזין משלוח ללא כתובת");
            if(!noAddressResponse){
                return;
            }
            shouldUpdateAddress = false;
        }
        // Trim the response to a maximum of 35 characters
        address = (address || "").trim(); // Remove extra spaces (null when the prompt was cancelled)
        if (address.length > 35) {
            address = address.substring(0, 35); // Keep only the first 35 characters
        }
        
        
        const deletePromises = Array.from(markedRows).map((order) => {
            if(shouldUpdateAddress){
                order[1][0].address = address;
            }
            order[1][0].handledTime = getCurrentTime();
            set(ref(db, `Orders/${order[0]}`), null);
            set(ref(db, `Deliveries/${order[0]}`), order[1][0]);
        });
        Promise.all(deletePromises)
            .then(() => {
                markedRows.clear();
                loadOrders();
            })
            .catch(error => {
                console.error("Error deleting marked orders:", error);
                alert("An error occurred while deleting marked orders.");
            });
        
    }
}

async function clearPreviousOrders(){
    var userResponse = confirm("שים לב! פעולה זו תמחק את כל ההזמנות השמורות. האם אתה בטוח?");
    if(userResponse){
        await spit.keepCleared().catch((error) => console.error("Error keeping the meat count:", error));
        await set(ref(db, `PreviousOrders/`), null);
        loadClosingDay();
    }
   
    
}

function toggleShopStatus(changeStatus = false) {
    get(configRef)
        .then(snapshot => {
            if (snapshot.exists()) {
                const config = snapshot.val();
                var isShopOpen = config.is_shop_open
                if(changeStatus == true){
                    set(ref(db, "config/is_shop_open"), !config.is_shop_open);
                    isShopOpen = !config.is_shop_open;
                    // "Out of meat" stays from the last time until someone turns it off
                    if (isShopOpen && config.menu?.spit?.out && confirm("הבשר עדיין מסומן כנגמר. להחזיר את המנות לאתר?")) spit.setOut(false);
                }
                if(isShopOpen){
                    toggleButton.textContent = "הדוכן פתוח";
                    toggleButton.style.backgroundColor = "green";
                }
                else{
                    toggleButton.textContent = "הדוכן סגור";
                    toggleButton.style.backgroundColor = "red";
                }
            }
        })
        .catch(error => {
            console.error("Error toggling shop status:", error);
        });
}

class RotatingColorMarker{
    constructor(){
        this.numberOfColors = 2;
        this.index = 0;
        this.markingColors = ["markedGreen", "markedRed"]
    }

    nextColor(){
        if(this.index == (this.numberOfColors -1)){
            this.index = 0;
        }
        else{
            this.index++;
        }
    }

    previousColor(){
        if(this.index == 0){
            this.index = (this.numberOfColors -1);
        }
        else{
            this.index--;
        }
    }

    preserveColor(currentColor){
        let index = this.markingColors.indexOf(currentColor);
        if( index == -1){
            index = 0;
        }
        this.index = index;
    }

    getColor(){
        return this.markingColors[this.index];
    }
}

function getCurrentTime() {
    const now = new Date();
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const seconds = String(now.getSeconds()).padStart(2, '0');
    return `${hours}:${minutes}:${seconds}`;
}


let rcm = new RotatingColorMarker();
function loadOrders() {
    let activeOrdersCount = 0;
    // The salads marked "אין" are only for the wording. If they do not load, the orders still show.
    Promise.all([get(ordersRef), get(ref(db, "config/toppingsOut")).catch(() => null)])
        .then(([snapshot, outSnapshot]) => {
            const saladsOut = Object.entries((outSnapshot && outSnapshot.val()) || {}).filter(([, isOut]) => isOut === true).map(([name]) => name);
            if (snapshot.exists()) {
                ordersTable.innerHTML = "";
                const data = safeOrders(snapshot.val());
                currentOrders = new Map(Object.entries(data));
                var ordersToUpdateInInventory = [];
                Object.entries(data).forEach(([id, order]) => {
                    if(!order.inventoryUpdated){
                        ordersToUpdateInInventory.push(order);
                        order.inventoryUpdated = true;
                        set(ref(db, `Orders/${id}`), order)
                    }
                });
                // One row (and one "active order") per customer order, however many items it has
                const groups = groupOrders(Object.entries(data));
                activeOrdersCount = groups.length;
                groups.forEach((group, index) => {
                    const rows = orderRows(group, (order) => toppingsHtml(order.options, saladsOut));   // a strip per dish
                    const { ids, records } = group;
                    const markOf = () => markedRows.get(ids.find((id) => markedRows.has(id)))?.[1];
                    const mark = (color) => ids.forEach((id, i) => markedRows.set(id, [records[i], color]));
                    const unmark = () => ids.forEach((id) => markedRows.delete(id));

                    const toggle = () => {
                        const color = markOf();
                        if (color) {
                            rcm.preserveColor(color);
                            rows.forEach((row) => row.classList.remove(color));
                            unmark();
                        } else {
                            const next = rcm.getColor();
                            mark(next);
                            rows.forEach((row) => row.classList.add(next));
                            rcm.nextColor();
                        }
                    };

                    const finish = () => {
                        const color = markOf();
                        if (color) {
                            rcm.preserveColor(color);
                            unmark();
                        }
                        const target = records.some((order) => (order.address || "").trim() !== "") ? "Deliveries" : "PreviousOrders";
                        ids.forEach((id, i) => {
                            records[i].handledTime = getCurrentTime();
                            set(ref(db, `Orders/${id}`), null);
                            set(ref(db, `${target}/${id}`), records[i]);
                        });

                        loadOrders();
                    };

                    // An item that arrived a moment after its order was marked belongs to the same row: mark it too
                    const color = markOf();
                    if (color) {
                        mark(color);
                        rows.forEach((row) => row.classList.add(color));
                    }

                    rows.forEach((row) => {
                        row.classList.toggle("order-alt", index % 2 === 1);
                        row.addEventListener("click", toggle);
                        row.addEventListener("dblclick", finish);
                        ordersTable.appendChild(row);
                    });
                });
                if(ordersToUpdateInInventory.length > 0){
                    updateInventory(ordersToUpdateInInventory, false);

                }
            } else {
                currentOrders = new Map();
                ordersTable.innerHTML = "";
            }
            document.getElementById('activeOrdersCount').textContent = activeOrdersCount; 
            showPrepCount([...currentOrders.values()]);
            updateInventory([],false);
        })
        .catch(error => {
            console.error("Error loading orders:", error);
            showPrepCount(null);
            ordersTable.innerHTML = '<tr><td colspan="5">שגיאה בטעינת ההזמנות</td></tr>';
        });
}

function loadClosingDay() {
    closeDay();
    let numberOfOrders = 0;
    let overallHandlingSeconds = 0;
    get(PreviousOrders)
        .then(snapshot => {
            if (snapshot.exists()) {
                previousOrdersTable.innerHTML = "";
                const data = safeOrders(snapshot.val());
                let OverallIncome = 0;
                let timedOrders = 0;
                let shippingSet = new Set();
                Object.entries(data).forEach(([id, order]) => {
                    const row = document.createElement("tr");
                    if(order.address.trim() !== ''){
                        let shippingItemString = order.address + '.' + order.name + '.' + order.phone;
                        shippingSet.add(shippingItemString);
                    }

                    const { formattedDeltaTime } = calculateDeltaTime(order.handledTime, order.orderTime);
                    row.innerHTML = `
                        <td>${esc(order.name)}</td>
                        <td>${esc(order.phone)}</td>
                        <td>${esc(order.wrapping)}</td>
                        <td>${esc((order.options || []).join(", "))}</td>
                        <td>${esc(order.additions)}</td>
                        <td>${esc(order.drinks)}</td>
                        <td>${esc(order.address)}</td>
                        <td>${esc(order.dishComments)}</td>
                        <td>${esc(order.price || "N/A")}</td>
                        <td>${esc(order.paymentMethod)}</td>
                        <td>${esc(order.orderTime)}</td>
                        <td>${esc(order.handledTime)}</td>
                        <td>${formattedDeltaTime}</td>

                    `;
                    OverallIncome += order.price;
                    previousOrdersTable.appendChild(row);
                });

                // Counted per customer order, like on the orders screen. The rows (and the Excel) stay per item.
                groupOrders(Object.entries(data)).forEach(({ records }) => {
                    numberOfOrders++;
                    const { deltaTimeInSeconds } = calculateDeltaTime(records[0].handledTime, records[0].orderTime);
                    if (deltaTimeInSeconds !== null) {
                        overallHandlingSeconds += deltaTimeInSeconds;
                        timedOrders++;
                    }
                });

                const calculateAverageHandlingTime = (overallHandlingSeconds, numberOfOrders) => {
                    const averageDeltaSeconds = overallHandlingSeconds / numberOfOrders;
                    // Convert average seconds to MM:SS
                    const averageMinutes = Math.floor(averageDeltaSeconds / 60);
                    const averageSeconds = Math.round(averageDeltaSeconds % 60); // Round to handle fractions
                    return `${averageMinutes}:${String(averageSeconds).padStart(2, '0')}`;
                };

                const averageOrderHandlingTimeInSeconds = timedOrders ? calculateAverageHandlingTime(overallHandlingSeconds, timedOrders) : "0:00";
                const shippingPrice = 5;
                const totalShippingIncome = (shippingPrice * shippingSet.size)
                document.getElementById('orderCount').textContent = numberOfOrders;
                document.getElementById('totalPrice').textContent = OverallIncome;
                document.getElementById('totalShipmentsIncome').textContent = totalShippingIncome;
                document.getElementById('averageOrderHadnlingTime').textContent = averageOrderHandlingTimeInSeconds;


            } else {
                previousOrdersTable.innerHTML = "";
            }
        })
        .catch(error => {
            console.error("Error loading orders:", error);
            previousOrdersTable.innerHTML = '<tr><td colspan="5">Error loading orders</td></tr>';
        });
}

function exportTableToExcel(filename) {
    // Get the table element
    const table = document.getElementById("previousOrdersTable");

    // Create a workbook and a worksheet
    let wb = XLSX.utils.book_new();
    let ws = XLSX.utils.table_to_sheet(table);
    ws['!rtl'] = true;

    // Add two rows directly under the table
    const range = XLSX.utils.decode_range(ws['!ref']);
    const lastRow = range.e.r + 1; // Next row index

    // Adjust column widths if needed
    ws['!cols'] = Array.from({ length: range.e.c + 1 }, () => ({ width: 15 })); // Adjust width for all columns

  
    const orderCount = parseInt(document.getElementById("orderCount").textContent, 10);
    const overallIncome = parseInt(document.getElementById("totalPrice").textContent, 10);
    const totalShippingIncome = parseInt(document.getElementById("totalShipmentsIncome").textContent, 10);
    const averageOrderHadnlingTime = document.getElementById("averageOrderHadnlingTime").textContent.trim();

    
    ws[XLSX.utils.encode_cell({ r: lastRow, c: 0 })] = { t: "s", v: "כמות הזמנות:" }; // First column
    ws[XLSX.utils.encode_cell({ r: lastRow, c: 1 })] = { t: "n", v: orderCount };    // Second column

    ws[XLSX.utils.encode_cell({ r: lastRow +1, c: 0 })] = { t: "s", v: "סהכ הכנסות:" }; // First column
    ws[XLSX.utils.encode_cell({ r: lastRow +1, c: 1 })] = { t: "n", v: overallIncome };    // Second column

    // Add the second row ("sum2:", 24)
    ws[XLSX.utils.encode_cell({ r: lastRow + 2, c: 0 })] = { t: "s", v: "סהכ הכנסות ממשלוחים:" }; // First column
    ws[XLSX.utils.encode_cell({ r: lastRow + 2, c: 1 })] = { t: "n", v: totalShippingIncome };     // Second column

    ws[XLSX.utils.encode_cell({ r: lastRow + 3, c: 0 })] = { t: "s", v: "זמן טיפול ממוצע במנה:" }; // First column
    ws[XLSX.utils.encode_cell({ r: lastRow + 3, c: 1 })] = { t: "s", v: averageOrderHadnlingTime };     // Second column

    // Update the range to include new rows
    range.e.r += 4;
    ws['!ref'] = XLSX.utils.encode_range(range);

    // Append worksheet to workbook
    XLSX.utils.book_append_sheet(wb, ws, "Sheet1");

    // Export the workbook to a file
    XLSX.writeFile(wb, filename);
}

// Attach the export function to a button
document.getElementById("exportToExcelBtn").addEventListener("click", () => {
    const today = new Date().toISOString().split('T')[0]; // Format: YYYY-MM-DD
    const filename = `סגירת יום-${today}.xlsx`; // Filename with today's date
    exportTableToExcel(filename);
});

function calculateDeltaTime(time1, time2) {
    // Orders saved by an older version may have no order time: show them, just without a duration.
    if (!time1 || !time2) return { deltaTimeInSeconds: null, formattedDeltaTime: "" };
    // Convert HH:MM:SS to total seconds
    const timeToSeconds = (time) => {
        const [hours, minutes, seconds] = time.split(':').map(Number);
        return hours * 3600 + minutes * 60 + seconds;
    };

    const seconds1 = timeToSeconds(time1);
    const seconds2 = timeToSeconds(time2);

    // Calculate the absolute difference in seconds
    const deltaTimeInSeconds = Math.abs(seconds1 - seconds2);

    // Convert delta seconds to minutes and seconds
    const minutes = Math.floor(deltaTimeInSeconds / 60);
    const seconds = deltaTimeInSeconds % 60;

    // Format as MM:SS
    return {
        deltaTimeInSeconds,
        formattedDeltaTime: `${minutes}:${String(seconds).padStart(2, '0')}`,
    };
}

// Which stock line each order value uses up. "tortilla" and "tray" are optional:
// while they are not filled in on the stock page they are not counted.
const STOCK_OF = {
    drinks: { "קולה": "coke", "זירו": "zero", "פיוזטי": "fuzeTea", "ענבים": "grape", "מים": "water", "ספרייט": "sprite", "תות בננה": "schweppes" },
    wrapping: { "בפיתה": "pita", "בלאפה": "lafa", "טורטיות": "tortilla", "חמגשית": "tray" },
    additions: { "ציפס": "fries", "פוטטוס": "potato" }
};
const SHORTAGE_KEYS = ["pita", "lafa", "tortilla", "tray", "potato", "fries", "coke", "zero", "grape", "fuzeTea", "sprite", "schweppes"];

async function updateInventory(orders, deleted) {
    let inventory;
    try {
        inventory = (await get(ref(db, "config/inventory"))).val();
    } catch (error) {
        console.error("Error loading inventory:", error);
    }
    // Without the current stock there is nothing safe to show or save (saving would zero everything).
    const tag = document.getElementById('inventoryTag');
    if (!inventory) {
        tag.textContent = "לא ידוע";
        tag.style.color = "orange";
        return;
    }

    const short = SHORTAGE_KEYS.some((key) => inventory[key] === 0);
    tag.textContent = short ? "קיימים חוסרים" : "תקין";
    tag.style.color = short ? "red" : "green";

    if (orders.length > 0) {
        orders.forEach((order) => {
            for (const [field, keys] of Object.entries(STOCK_OF)) {
                const key = keys[(order[field] || [])[0]];
                if (key && typeof inventory[key] === "number") {
                    inventory[key] = Math.max(0, inventory[key] + (deleted ? 1 : -1));
                }
            }
        });
        set(ref(db, "config/inventory"), inventory);
    }
}


document.getElementById('customer-orders-page').style.display = 'block';
document.getElementById('close-day-page').style.display = 'none';

// The page has already loaded by the time sign-in finishes, so run these directly.
loadOrders();
toggleShopStatus(false);
setupMeatButton(db);

setInterval(loadOrders, 2000);
