
import { houses } from "./data.js";

const STORAGE_KEY = "quiet-shore-bookings-v2";

const mapHouses = document.getElementById("map-houses");
const houseList = document.getElementById("house-list");
const houseDetails = document.getElementById("house-details");
const bookingList = document.getElementById("booking-list");

const guestFilter = document.getElementById("guest-filter");
const priceFilter = document.getElementById("price-filter");
const checkIn = document.getElementById("check-in");
const checkOut = document.getElementById("check-out");
const message = document.getElementById("message");

let selectedId = null;
let bookings = [];

// Работа с датами

function dateString(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

function addDays(value, days) {
    const date = new Date(value + "T12:00:00");
    date.setDate(date.getDate() + days);

    return dateString(date);
}

function formatDate(value) {
    return new Date(value + "T12:00:00")
        .toLocaleDateString("ru-RU");
}

function formatPrice(price) {
    return price.toLocaleString("ru-RU") + " ₽";
}

function showMessage(text) {
    message.textContent = text;
}

function today() {
    return dateString(new Date());
}

// Изначальная занятость двух домов

let initialStart = today();

function getInitialBookings() {
    return houses
        .filter(house => house.occupied)
        .map(house => ({
            houseId: house.id,
            start: initialStart,
            end: addDays(initialStart, 7)
        }));
}

// Начальные значения календаря

function initializeDates() {
    checkIn.min = today();
    checkIn.value = today();

    updateDateLimits();

    checkOut.value = addDays(checkIn.value, 1);
}

function updateDateLimits() {
    if (!checkIn.value) return;

    checkOut.min = addDays(checkIn.value, 1);
    checkOut.max = addDays(checkIn.value, 30);
}

// Проверка периода проживания

function getPeriod() {
    const start = checkIn.value;
    const end = checkOut.value;

    if (!start || !end || start < today()) {
        return null;
    }

    const nights =
        (Date.parse(end) - Date.parse(start))
        / 86400000;

    if (
        !Number.isInteger(nights) ||
        nights < 1 ||
        nights > 30
    ) {
        return null;
    }

    return { start, end, nights };
}

// Пересечение периодов

function overlaps(start1, end1, start2, end2) {
    return start1 < end2 && end1 > start2;
}

// Проверка занятости на выбранные даты

function isOccupied(house) {
    const period = getPeriod();

    if (!period) return false;

    const allBookings = [
        ...getInitialBookings(),
        ...bookings
    ];

    return allBookings.some(booking =>
        booking.houseId === house.id &&
        overlaps(
            period.start,
            period.end,
            booking.start,
            booking.end
        )
    );
}

// Сохранение данных

function saveBookings() {
    try {
        localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify({
                initialStart,
                bookings
            })
        );

        return true;
    } catch {
        return false;
    }
}

function validDate(value) {
    return typeof value === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(value) &&
        Number.isFinite(Date.parse(value)) &&
        addDays(value, 0) === value;
}

function loadBookings() {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);

        if (!saved) {
            if (!saveBookings()) {
                showMessage("Сохранение в браузере недоступно.");
            }

            return;
        }

        const data = JSON.parse(saved);

        if (
            !data ||
            !validDate(data.initialStart) ||
            !Array.isArray(data.bookings)
        ) {
            throw new Error("Неверные данные");
        }

        initialStart = data.initialStart;

        const checked = [];
        const ids = new Set();

        for (const booking of data.bookings) {
            const house = houses.find(
                item => item.id === booking?.houseId
            );

            if (
                !house ||
                typeof booking.id !== "string" ||
                ids.has(booking.id) ||
                !validDate(booking.start) ||
                !validDate(booking.end) ||
                !Number.isInteger(booking.guests) ||
                booking.guests < 1 ||
                booking.guests > house.capacity ||
                !Number.isInteger(booking.nights) ||
                booking.nights < 1 ||
                booking.nights > 30 ||
                booking.nights !==
                    (Date.parse(booking.end) -
                    Date.parse(booking.start)) / 86400000 ||
                booking.total !== house.price * booking.nights
            ) {
                throw new Error("Повреждённая бронь");
            }

            const conflict = [
                ...getInitialBookings(),
                ...checked
            ].some(item =>
                item.houseId === booking.houseId &&
                overlaps(
                    item.start,
                    item.end,
                    booking.start,
                    booking.end
                )
            );

            if (conflict) {
                throw new Error("Пересечение бронирований");
            }

            ids.add(booking.id);
            checked.push(booking);
        }

        bookings = checked;

    } catch {
        bookings = [];
        initialStart = today();

        showMessage(
            "Не удалось загрузить сохранённые бронирования."
        );
    }
}

// Фильтрация по цене и вместимости

function matchesFilters(house) {
    const guests = Number(guestFilter.value);
    const price = Number(priceFilter.value);

    return (
        (guests === 0 || house.capacity >= guests) &&
        (price === 0 || house.price <= price)
    );
}

// Статусы домов

function getState(house) {
    if (!getPeriod()) {
        return {
            className: "filtered-out",
            text: "Укажите даты"
        };
    }

    if (!matchesFilters(house)) {
        return {
            className: "filtered-out",
            text: "Не подходит"
        };
    }

    if (isOccupied(house)) {
        return {
            className: "occupied",
            text: "🔒 Занят"
        };
    }

    if (house.id === selectedId) {
        return {
            className: "selected",
            text: "✓ Выбран"
        };
    }

    return {
        className: "available",
        text: "○ Свободен"
    };
}

// Иллюстрация домика

const cabinHTML = `
    <span class="cabin">
        <span class="cabin-roof"></span>
        <span class="cabin-wall">
            <span class="cabin-window"></span>
            <span class="cabin-door"></span>
        </span>
        <span class="cabin-porch"></span>
    </span>
`;

// Отображение карты и списка

function renderHouses() {
    mapHouses.innerHTML = "";
    houseList.innerHTML = "";

    houses.forEach(house => {
        const state = getState(house);

        const disabled =
            !getPeriod() ||
            !matchesFilters(house) ||
            isOccupied(house);

        const mapButton = document.createElement("button");

        mapButton.type = "button";
        mapButton.className =
            `map-house ${state.className}`;

        mapButton.style.left = `${house.x}%`;
        mapButton.style.top = `${house.y}%`;
        mapButton.disabled = disabled;
        mapButton.dataset.id = house.id;

        mapButton.setAttribute(
            "aria-pressed",
            String(house.id === selectedId)
        );

        mapButton.innerHTML = `
            ${cabinHTML}
            <strong>${house.name}</strong>
            <span class="status">${state.text}</span>
        `;

        mapButton.addEventListener("click", () => {
            selectHouse(house.id, "map");
        });

        mapHouses.appendChild(mapButton);

        const listButton = document.createElement("button");

        listButton.type = "button";
        listButton.className =
            `house-card ${state.className}`;

        listButton.disabled = disabled;
        listButton.dataset.id = house.id;

        listButton.setAttribute(
            "aria-pressed",
            String(house.id === selectedId)
        );

        listButton.innerHTML = `
            <img class="house-photo" src="assets/house-${house.id}.png" alt="Домик ${house.name}">
            <strong>${house.name}</strong>
            <span>До ${house.capacity} гостей</span>
            <span class="status">${state.text}</span>
            <span class="price">
                ${formatPrice(house.price)} / ночь
            </span>
        `;

        listButton.addEventListener("click", () => {
            selectHouse(house.id, "list");
        });

        houseList.appendChild(listButton);
    });

    if (
        getPeriod() &&
        !houses.some(house =>
            matchesFilters(house) && !isOccupied(house)
        )
    ) {
        const notice = document.createElement("p");

        notice.className = "empty-message";
        notice.textContent =
            "Нет свободных домиков по выбранным условиям.";

        houseList.prepend(notice);
    }
}

// Выбор дома

function selectHouse(id, source) {
    const house = houses.find(item => item.id === id);

    if (
        !house ||
        !getPeriod() ||
        isOccupied(house) ||
        !matchesFilters(house)
    ) {
        showMessage("Этот домик недоступен.");
        return;
    }

    selectedId = id;

    showMessage("");
    renderHouses();
    renderDetails();

    const parent = source === "map"
        ? mapHouses
        : houseList;

    parent.querySelector(
        `[data-id="${id}"]`
    )?.focus({ preventScroll: true });

    if (source === "list") {
        houseDetails.scrollIntoView({
            behavior: "smooth",
            block: "center"
        });
    }
}

// Карточка выбранного дома

function renderDetails() {
    const house = houses.find(
        item => item.id === selectedId
    );

    const period = getPeriod();

    if (
        !house ||
        !period ||
        isOccupied(house) ||
        !matchesFilters(house)
    ) {
        houseDetails.innerHTML = `
            <p class="empty-message">
                Выберите даты проживания и свободный
                домик на карте или в списке.
            </p>
        `;

        return;
    }

    houseDetails.innerHTML = `
        <span class="house-icon">🏡</span>

        <h2>${house.name}</h2>

        <p>${house.description}</p>

        <p>Вместимость: до ${house.capacity} гостей</p>

        <p>
            <strong>
                ${formatPrice(house.price)} / ночь
            </strong>
        </p>

        <div class="stay-dates">
            <div>
                <span>Заезд</span>
                <strong>${formatDate(period.start)}</strong>
            </div>

            <div>
                <span>Выезд</span>
                <strong>${formatDate(period.end)}</strong>
            </div>
        </div>

        <form id="booking-form" novalidate>

            <div class="field">
                <label for="guests">
                    Количество гостей
                </label>

                <input
                    type="number"
                    id="guests"
                    min="1"
                    max="${house.capacity}"
                    step="1"
                    value="${Number(guestFilter.value) || 1}"
                    required
                    aria-describedby="guests-error"
                >

                <span class="error"
                      id="guests-error"
                      aria-live="polite"></span>
            </div>

            <div class="field">
                <label for="nights">
                    Количество ночей
                </label>

                <input
                    type="number"
                    id="nights"
                    value="${period.nights}"
                    readonly
                >
            </div>

            <div class="total" aria-live="polite">
                Итоговая стоимость

                <strong id="total-price">
                    ${formatPrice(
                        house.price * period.nights
                    )}
                </strong>
            </div>

            <button
                type="submit"
                class="primary-button"
            >
                Забронировать
            </button>

        </form>
    `;

    document.getElementById("guests")
        .addEventListener("input", validateForm);

    document.getElementById("booking-form")
        .addEventListener("submit", confirmBooking);
}

// Проверка формы

function validateForm() {
    const house = houses.find(
        item => item.id === selectedId
    );

    const period = getPeriod();

    if (
        !house ||
        !period ||
        isOccupied(house) ||
        !matchesFilters(house)
    ) {
        showMessage(
            "Выберите корректные даты и свободный домик."
        );

        return null;
    }

    const input = document.getElementById("guests");
    const guests = Number(input.value);
    const error = document.getElementById("guests-error");

    error.textContent = "";

    if (
        !Number.isInteger(guests) ||
        guests < 1 ||
        guests > house.capacity
    ) {
        error.textContent =
            `Введите целое число от 1 до ${house.capacity}.`;

        input.setAttribute("aria-invalid", "true");

        return null;
    }

    input.removeAttribute("aria-invalid");

    return {
        house,
        guests,
        ...period,
        total: house.price * period.nights
    };
}

// Подтверждение бронирования

function confirmBooking(event) {
    event.preventDefault();

    const result = validateForm();

    if (!result) return;

    const { house, guests, start, end, nights, total } =
        result;

    bookings.push({
        id: "TB-" + Date.now(),
        houseId: house.id,
        guests,
        start,
        end,
        nights,
        total
    });

    const saved = saveBookings();

    selectedId = null;

    renderHouses();
    renderDetails();
    renderBookings();

    showMessage(
        saved
            ? `Домик «${house.name}» успешно забронирован!`
            : "Бронь создана, но сохранение недоступно."
    );

    document.getElementById("my-bookings")
        .scrollIntoView({ behavior: "smooth" });
}

// Мои бронирования

function renderBookings() {
    bookingList.innerHTML = "";

    if (bookings.length === 0) {
        bookingList.innerHTML = `
            <p class="empty-message">
                У вас пока нет бронирований.
            </p>
        `;

        return;
    }

    bookings.forEach(booking => {
        const house = houses.find(
            item => item.id === booking.houseId
        );

        const card = document.createElement("div");
        card.className = "booking-card";


        card.innerHTML = `
            <img class="booking-photo"
                src="assets/house-${house.id}.png"
                alt="Домик ${house.name}">

            <div class="booking-info">
                <h3>${house.name}</h3>

                <p class="booking-number"></p>

                <p>
                    Заезд: ${formatDate(booking.start)}
                </p>

                <p>
                    Выезд: ${formatDate(booking.end)}
                </p>

                <p>
                    Гостей: ${booking.guests} |
                    Ночей: ${booking.nights}
                </p>

                <p>
                    <strong>
                        ${formatPrice(booking.total)}
                    </strong>
                </p>

                <p>✓ Бронирование подтверждено</p>
            </div>

            <button class="cancel-button">
                Отменить бронь
            </button>
        `;

        card.querySelector(".booking-number")
            .textContent = `Бронь № ${booking.id}`;

        card.querySelector("button")
            .addEventListener("click", () => {
                cancelBooking(booking.id);
            });

        bookingList.appendChild(card);
    });
}

// Отмена бронирования

function cancelBooking(id) {
    if (!confirm("Отменить это бронирование?")) {
        return;
    }

    bookings = bookings.filter(
        booking => booking.id !== id
    );

    const saved = saveBookings();

    renderHouses();
    renderDetails();
    renderBookings();

    showMessage(
        saved
            ? "Бронирование отменено."
            : "Бронь отменена, но изменения не сохранены."
    );
}

// Изменение дат и фильтров

function applyFilters() {
    const period = getPeriod();

    const house = houses.find(
        item => item.id === selectedId
    );

    let notice = "";

    if (!period) {
        selectedId = null;

        notice =
            "Укажите корректные даты. Срок проживания — от 1 до 30 ночей.";

    } else if (
        house &&
        (isOccupied(house) || !matchesFilters(house))
    ) {
        selectedId = null;

        notice =
            "Выбранный домик недоступен по новым условиям.";
    }

    if (
        period &&
        !houses.some(item =>
            matchesFilters(item) && !isOccupied(item)
        )
    ) {
        notice =
            "Нет свободных домиков по выбранным условиям.";
    }

    showMessage(notice);

    renderHouses();
    renderDetails();
}

checkIn.addEventListener("change", () => {
    updateDateLimits();

    if (
        checkIn.value &&
        (
            !checkOut.value ||
            checkOut.value <= checkIn.value ||
            checkOut.value > addDays(checkIn.value, 30)
        )
    ) {
        checkOut.value = addDays(checkIn.value, 1);
    }

    applyFilters();
});

checkOut.addEventListener("change", applyFilters);
guestFilter.addEventListener("change", applyFilters);
priceFilter.addEventListener("change", applyFilters);

// Сброс фильтров

document.getElementById("reset-filters")
    .addEventListener("click", () => {
        guestFilter.value = "0";
        priceFilter.value = "0";

        initializeDates();
        applyFilters();
    });

// Сброс учебного демо

document.getElementById("reset-demo")
    .addEventListener("click", () => {
        if (!confirm("Удалить все учебные бронирования?")) {
            return;
        }

        bookings = [];
        selectedId = null;
        initialStart = today();

        guestFilter.value = "0";
        priceFilter.value = "0";

        initializeDates();

        const saved = saveBookings();

        renderHouses();
        renderDetails();
        renderBookings();

        showMessage(
            saved
                ? "Демо возвращено в исходное состояние."
                : "Не удалось сохранить изменения."
        );
    });

// Запуск приложения

initializeDates();
loadBookings();
renderHouses();
renderDetails();
renderBookings();
