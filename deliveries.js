import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
        import { getDatabase, get, ref, set } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js";
        import { requireAdminLogin } from "./auth.js";
        import { esc } from "./safe.js";
        import { groupOrders, orderRows, safeOrders } from "./order-rows.js";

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

        // Nothing below runs until a user (manager or employee) has signed in.
        await requireAdminLogin(app);

        const markedRows = new Map();

        const ordersTable = document.querySelector("#ordersTable tbody");
        const deliveriesRef = ref(db, "Deliveries/");
        const PreviousOrders = ref(db, "PreviousOrders/");

        document.querySelector("#orderDeliveredBtn").addEventListener("click", orderDelivered);

        // The page has already loaded by the time sign-in finishes, so run it directly.
        loadOrders();

        function orderDelivered() {            
            const userResponse = confirm("למחוק את כל ההזמנות המסומנות?");
            
            if (userResponse) {
            const deletePromises = Array.from(markedRows).map((order) => {
                set(ref(db, `Deliveries/${order[0]}`), null);
                set(ref(db, `PreviousOrders/${order[0]}`), order[1]);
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
                await set(ref(db, `PreviousOrders/`), null);
                loadClosingDay();
            }
           
            
        }

        function loadOrders() {
            get(deliveriesRef)
                .then(snapshot => {
                    if (snapshot.exists()) {
                        ordersTable.innerHTML = "";
                        const data = safeOrders(snapshot.val());
                        // One row per customer order, however many items it has
                        groupOrders(Object.entries(data)).forEach((group, index) => {
                            const { ids, records } = group;
                            const rows = orderRows(group, (order) => esc((order.options || []).join(", ")));   // a strip per dish
                            const isMarked = () => ids.some((id) => markedRows.has(id));
                            const mark = () => ids.forEach((id, i) => markedRows.set(id, records[i]));

                            const toggle = () => {
                                if (isMarked()) {
                                    ids.forEach((id) => markedRows.delete(id));
                                    rows.forEach((row) => row.classList.remove("marked"));
                                } else {
                                    mark();
                                    rows.forEach((row) => row.classList.add("marked"));
                                }
                            };

                            if (isMarked()) {
                                mark();
                                rows.forEach((row) => row.classList.add("marked"));
                            }

                            rows.forEach((row) => {
                                row.classList.toggle("order-alt", index % 2 === 1);
                                row.addEventListener("click", toggle);
                                ordersTable.appendChild(row);
                            });
                        });
                    } else {
                        ordersTable.innerHTML = "";
                    }
                })
                .catch(error => {
                    console.error("Error loading orders:", error);
                    ordersTable.innerHTML = '<tr><td colspan="5">שגיאה בטעינת ההזמנות</td></tr>';
                });
        }


        setInterval(loadOrders, 5000);