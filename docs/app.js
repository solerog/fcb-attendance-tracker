const supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_ANON_KEY
);

const state = {
    user: null,
    initialized: false,

    homeTeamId: null,
    currentSeasonId: null,

    people: [],
    seats: [],

    upcomingMatches: [],
    calendarMatches: [],
    pastMatches: [],
    attendanceStats: [],
    ticketStats: [],

    calendarVisible: 5,
    pastVisible: 2,

    homeOnly: false,
    statsAllSeasons: false,
    statsShowAllPeople: false
};

let attendanceChartInstance = null;

const loginScreen = document.getElementById("login-screen");
const appScreen = document.getElementById("app-screen");

const loginForm = document.getElementById("login-form");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const loginError = document.getElementById("login-error");
const loginButton = document.getElementById("login-button");

const logoutButton = document.getElementById("logout-button");
const userEmail = document.getElementById("user-email");

const upcomingMatchesContainer =
    document.getElementById("upcoming-matches");

const upcomingCount =
    document.getElementById("upcoming-count");

const calendarMatchesContainer =
    document.getElementById("calendar-matches");

const calendarLoadMoreButton =
    document.getElementById("calendar-load-more");

const calendarCount =
    document.getElementById("calendar-count");

const homeOnlyToggle =
    document.getElementById("home-only-toggle");

const statsSummary =
    document.getElementById("stats-summary");

const statsSeasonToggle =
    document.getElementById("stats-season-toggle");

const statsLoadMoreButton =
    document.getElementById("stats-load-more");

const personHistorySelect =
    document.getElementById("person-history-select");

const personHistoryList =
    document.getElementById("person-history-list");

const pastMatchesContainer =
    document.getElementById("past-matches");

const pastLoadMoreButton =
    document.getElementById("past-load-more");


initializeAuth();


async function initializeAuth() {
    console.log("Inicialitzant autenticació");

    const {
        data: { session },
        error,
    } = await supabaseClient.auth.getSession();

    if (error) {
        console.error("Error obtenint sessió:", error);
        showLogin();
        return;
    }

    if (session?.user) {
        console.log(
            "Sessió existent:",
            session.user.email
        );

        state.user = session.user;

        await showApp();
    } else {
        showLogin();
    }

    supabaseClient.auth.onAuthStateChange(
        async (event, session) => {
            console.log(
                "Auth state changed:",
                event
            );

            if (
                event === "SIGNED_IN" &&
                session?.user
            ) {
                state.user = session.user;

                if (!state.initialized) {
                    await showApp();
                }
            }

            if (event === "SIGNED_OUT") {
                state.user = null;
                state.initialized = false;

                showLogin();
            }
        }
    );
}


async function handleLogin(event) {
    event.preventDefault();

    loginError.hidden = true;

    loginButton.disabled = true;
    loginButton.textContent =
        "Iniciant sessió...";

    const email = emailInput.value.trim();
    const password = passwordInput.value;

    try {
        const {
            data,
            error,
        } = await supabaseClient.auth.signInWithPassword({
            email,
            password,
        });

        if (error) {
            throw error;
        }

        if (!data.user) {
            throw new Error(
                "No s'ha pogut iniciar sessió."
            );
        }

        state.user = data.user;

        await showApp();
    } catch (error) {
        console.error(
            "Error iniciant sessió:",
            error
        );

        loginError.textContent =
            error.message ||
            "No s'ha pogut iniciar sessió.";

        loginError.hidden = false;
    } finally {
        loginButton.disabled = false;
        loginButton.textContent =
            "Iniciar sessió";
    }
}


async function handleLogout() {
    await supabaseClient.auth.signOut();
}


function showLogin() {
    console.log(
        "Mostrant pantalla de login"
    );

    state.user = null;
    state.initialized = false;

    appScreen.classList.add("hidden");
    loginScreen.classList.remove("hidden");

    passwordInput.value = "";
}


async function showApp() {
    console.log(
        "Mostrant aplicació"
    );

    if (!state.user) {
        showLogin();
        return;
    }

    loginScreen.classList.add("hidden");
    appScreen.classList.remove("hidden");

    userEmail.textContent =
        state.user.email ?? "";

    if (!state.initialized) {
        state.initialized = true;

        await initializeApp();
    }
}


async function initializeApp() {
    console.log(
        "Inicialitzant dades de l'aplicació"
    );

    try {
        await loadInitialData();

        renderUpcomingMatches();
        renderCalendarMatches();
        renderPastMatches();
        renderStats();

        await attachUpcomingAttendance();
    } catch (error) {
        console.error(
            "Error carregant l'aplicació:",
            error
        );

        upcomingMatchesContainer.innerHTML =
            renderErrorState(
                "No s'han pogut carregar les dades."
            );
    }
}


async function loadInitialData() {
    const [
        settingsResponse,
        peopleResponse,
        seatsResponse,
        upcomingResponse,
        calendarResponse,
        pastResponse,
        statsResponse,
        ticketStatsResponse,
    ] = await Promise.all([
        supabaseClient
            .from("settings")
            .select("*"),

        supabaseClient
            .from("people")
            .select("*")
            .order("id"),

        supabaseClient
            .from("seat_details")
            .select("*")
            .order("id"),

        supabaseClient
            .from("match_details")
            .select("*")
            .gte("date", new Date().toISOString())
            .or(
                "tickets_open.eq.true,tickets_requested.eq.true"
            )
            .order("date"),

        supabaseClient
            .from("match_details")
            .select("*")
            .gte("date", new Date().toISOString())
            .eq("tickets_open", false)
            .eq("tickets_requested", false)
            .order("date"),

        supabaseClient
            .from("match_details")
            .select("*")
            .lt("date", new Date().toISOString())
            .eq("tickets_requested", true)
            .order("date", {
                ascending: false,
            }),

        supabaseClient
            .from("attendance_stats")
            .select("*"),

        supabaseClient
            .from("match_ticket_stats")
            .select("*"),
    ]);

    const responses = [
        settingsResponse,
        peopleResponse,
        seatsResponse,
        upcomingResponse,
        calendarResponse,
        pastResponse,
        statsResponse,
        ticketStatsResponse
    ];

    for (const response of responses) {
        if (response.error) {
            throw response.error;
        }
    }

    state.people =
        peopleResponse.data ?? [];

    state.seats =
        seatsResponse.data ?? [];

    const settings =
        settingsResponse.data ?? [];

    if (settings.length > 0) {
        state.homeTeamId =
            settings[0].home_team_id;

        state.currentSeasonId =
            settings[0].season_id;
    }

    state.upcomingMatches =
        upcomingResponse.data ?? [];

    state.calendarMatches =
        calendarResponse.data ?? [];

    state.pastMatches =
        pastResponse.data ?? [];

    state.attendanceStats =
        statsResponse.data ?? [];

    state.ticketStats =
        ticketStatsResponse.data ?? [];
}


async function attachUpcomingAttendance() {
    const matchIds = state.upcomingMatches.map(m => m.id);
    if (matchIds.length === 0) return;

    const { data, error } = await supabaseClient
        .from("attendance")
        .select("*")
        .in("match_id", matchIds);

    if (error) {
        console.error("Error carregant assistències:", error);
        return;
    }

    const rowsByMatch = new Map();
    for (const item of data ?? []) {
        if (!rowsByMatch.has(item.match_id)) {
            rowsByMatch.set(item.match_id, []);
        }
        rowsByMatch.get(item.match_id).push(item);
    }

    for (const match of state.upcomingMatches) {
        renderMatchAttendance(
            match.id,
            rowsByMatch.get(match.id) ?? [],
            match.tickets_requested === true
        );
    }
}

async function loadMatchAttendance(matchId) {
    const { data, error } = await supabaseClient
        .from("attendance")
        .select("*")
        .eq("match_id", matchId);

    if (error) {
        console.error(error);
        return;
    }

    const match = state.upcomingMatches.find(m => m.id === matchId);
    const isLocked = match ? match.tickets_requested === true : false;

    renderMatchAttendance(matchId, data ?? [], isLocked);
}


function renderMatchAttendance(
    matchId,
    attendanceRows,
    isLocked
) {
    const container = document.querySelector(
        `[data-attendance-match="${matchId}"]`
    );

    if (!container) return;

    const attendanceBySeat = new Map(
        attendanceRows.map(item => [item.seat_id, item.person_id])
    );

    // 1. Generem els selectors dels seients
    const allAssignedPersons = new Set(
        Array.from(attendanceBySeat.values())
            .filter(id => id !== null && id !== undefined)
            .map(Number)
    );

    const selectorsHtml = state.seats
        .map(seat => {
            const currentSeatPersonId = attendanceBySeat.get(seat.id);
            const otherSeatsAssigned = new Set(allAssignedPersons);
            if (currentSeatPersonId) {
                otherSeatsAssigned.delete(Number(currentSeatPersonId));
            }

            return renderSeatSelector(
                matchId,
                seat,
                currentSeatPersonId,
                isLocked,
                otherSeatsAssigned
            );
        })
        .join("");

    // 2. Generem les dades d'ubicació (si n'hi ha)
    const rowsWithLocation = attendanceRows.filter(r => r.boca || r.porta || r.fila || r.seient);
    let locationHtml = "";

    if (rowsWithLocation.length > 0) {
        const first = rowsWithLocation[0];
        const acces = first.acces ? `Accés ${first.acces}` : "";
        const porta = first.porta ? `Porta ${first.porta}` : "";
        const boca = first.boca ? `Boca ${first.boca}` : "";
        const fila = first.fila ? `Fila ${first.fila}` : "";

        const seients = rowsWithLocation
            .map(r => r.seient)
            .filter(Boolean)
            .sort((a, b) => Number(a) - Number(b))
            .join(", ");

        const commonParts = [acces, porta, boca, fila].filter(Boolean).join(" · ");
        const seatsPart = seients ? `Seients ${seients}` : "";

        locationHtml = `
            <div class="ticket-location-compact">
                <span class="location-icon">📍</span>
                <span class="location-text">
                    ${escapeHtml(commonParts)}${commonParts && seatsPart ? " · " : ""}<strong>${escapeHtml(seatsPart)}</strong>
                </span>
            </div>
        `;
    }

    // Inserim primer els desplegables i a sota la informació de les localitats
    container.innerHTML = `
        ${selectorsHtml}
        ${locationHtml}
    `;

    container
        .querySelectorAll("select[data-seat-id]")
        .forEach(select => {
            select.addEventListener("change", handleAttendanceChange);
        });
}


function renderSeatSelector(
    matchId,
    seat,
    personId,
    isLocked,
    selectedPersonIdsInOtherSeats = new Set()
) {
    const options = [
        `
        <option value="">
            No assignat
        </option>
        `,
        ...state.people.map(person => {
            const isSelected = Number(personId) === Number(person.id);
            const isAlreadyTaken = !isSelected && selectedPersonIdsInOtherSeats.has(Number(person.id));

            return `
                <option
                    value="${person.id}"
                    ${isSelected ? "selected" : ""}
                    ${isAlreadyTaken ? "disabled" : ""}
                >
                    ${escapeHtml(`${person.name} ${person.first_surname || person.surname || ""}`)}${person.description ? escapeHtml(` (${person.description})`) : ""}${isAlreadyTaken ? " (Ja assignat/da)" : ""}
                </option>
            `;
        }),
    ].join("");

    return `
        <div class="seat-assignment">
            <label>
                Seient ${seat.id} (${seat.owner_name})
            </label>

            <select
                data-match-id="${matchId}"
                data-seat-id="${seat.id}"
                ${isLocked ? "disabled" : ""}
            >
                ${options}
            </select>
        </div>
    `;
}


async function handleAttendanceChange(
    event
) {
    const select = event.target;

    const matchId =
        Number(
            select.dataset.matchId
        );

    const seatId =
        Number(
            select.dataset.seatId
        );

    const personId =
        select.value
            ? Number(select.value)
            : null;

    select.disabled = true;

    try {
        if (personId === null) {
            const { error } =
                await supabaseClient
                    .from("attendance")
                    .delete()
                    .eq(
                        "match_id",
                        matchId
                    )
                    .eq(
                        "seat_id",
                        seatId
                    );

            if (error) {
                throw error;
            }
        } else {
            const { error } =
                await supabaseClient
                    .from("attendance")
                    .upsert(
                        {
                            match_id: matchId,
                            seat_id: seatId,
                            person_id: personId,
                        },
                        {
                            onConflict:
                                "match_id,seat_id",
                        }
                    );

            if (error) {
                throw error;
            }
        }

        await loadMatchAttendance(
            matchId
        );

        await refreshStats();
    } catch (error) {
        console.error(
            "Error actualitzant assistència:",
            error
        );

        alert(
            error.message ||
            "No s'ha pogut actualitzar l'assistència."
        );

        await loadMatchAttendance(
            matchId
        );
    } finally {
        select.disabled = false;
    }
}


function renderUpcomingMatches() {
    const matches =
        state.upcomingMatches;

    upcomingCount.textContent =
        `${matches.length} partits`;

    if (matches.length === 0) {
        upcomingMatchesContainer.innerHTML =
            renderEmptyState(
                "No hi ha cap partit proper amb entrades obertes o demanades."
            );

        return;
    }

    upcomingMatchesContainer.innerHTML =
        matches
            .map(renderUpcomingMatch)
            .join("");

    document.querySelectorAll(".edit-match-button").forEach((button) => {
        button.addEventListener("click", () => {
            const matchCard = button.closest(".match-card");

            if (!matchCard) {
                console.error("No s'ha trobat el contenidor del partit");
                return;
            }

            matchCard.querySelectorAll("select").forEach((select) => {
                select.disabled = false;
            });

            button.classList.add("hidden");
        });
    });
}


function renderUpcomingMatch(match) {
    const isHome =
        match.home_team_id ===
        state.homeTeamId;

    const competitionName =
        match.competition_shortname ??
        match.competition_name ??
        "";

    const isRequested = match.tickets_requested === true;
    const isLocked = isRequested;
    const deadlineFormatted = formatDeadline(match.request_deadline);

    let statusText = "Sense entrades obertes";
    let statusClass = "";

    if (isRequested) {
        statusText = "✅ Entrades demanades";
        statusClass = "is-requested";
    } else if (match.tickets_open) {
        statusText = deadlineFormatted
            ? `⏳ Entrades obertes fins el ${deadlineFormatted} h`
            : "⏳ Entrades obertes";
        statusClass = "is-open";
    }

    return `
        <article class="match-card match-card--visual">

            <div class="match-card-header">

                <div class="competition-info">

                    ${renderImage(
        match.competition_emblem,
        competitionName,
        "competition-emblem"
    )}

                    <span class="competition">
                        ${escapeHtml(
        competitionName
    )}
                    </span>

                </div>

                <span class="location-badge ${isHome
            ? "home"
            : "away"
        }">
                    ${isHome
            ? "🏠 Casa"
            : "✈️ Fora"
        }
                </span>

            </div>


            <div class="match-showcase">

                <div class="team">

                    ${renderImage(
            match.home_team_crest,
            match.home_team_name,
            "team-crest"
        )}

                    <span>
                        ${escapeHtml(
            match.home_team_shortname ??
            match.home_team_name
        )}
                    </span>

                </div>


                <div class="match-kickoff">

                    <time
                        datetime="${escapeHtml(
            match.date
        )}"
                    >
                        <strong>
                            ${formatMatchWeekday(
            match.date
        )}
                        </strong>
                        <strong>
                            ${formatMatchDay(
            match.date
        )}
                        </strong>

                        <span>
                            ${formatMatchTime(
            match.date
        )}
                        </span>

                    </time>

                </div>


                <div class="team">

                    ${renderImage(
            match.away_team_crest,
            match.away_team_name,
            "team-crest"
        )}

                    <span>
                        ${escapeHtml(
            match.away_team_shortname ??
            match.away_team_name
        )}
                    </span>

                </div>

            </div>


            <div class="match-card-footer">

                <div class="ticket-status ${statusClass}">
                    ${escapeHtml(statusText)}
                </div>

                <button
                    type="button"
                    class="edit-match-button ${isLocked ? "" : "hidden"}"
                    data-match-id="${match.id}"
                >
                    ✏️ Editar
                </button>

            </div>


            <div
                class="attendance-section attendance-selectors"
                data-attendance-match="${match.id}"
            >

                <div class="loading">
                    Carregant assistència...
                </div>

            </div>

        </article>
    `;
}


function renderCalendarMatches() {
    let matches =
        [...state.calendarMatches];

    if (state.homeOnly) {
        matches = matches.filter(
            match =>
                match.home_team_id ===
                state.homeTeamId
        );
    }

    calendarCount.textContent =
        `${matches.length} partits`;

    const visibleMatches =
        matches.slice(
            0,
            state.calendarVisible
        );

    if (visibleMatches.length === 0) {
        calendarMatchesContainer.innerHTML =
            renderEmptyState(
                "No hi ha cap partit disponible."
            );

        calendarLoadMoreButton.hidden = true;

        return;
    }

    calendarMatchesContainer.innerHTML =
        visibleMatches
            .map(renderCalendarMatch)
            .join("");

    calendarLoadMoreButton.hidden =
        visibleMatches.length >=
        matches.length;
}


function renderCalendarMatch(match) {
    const isHome =
        match.home_team_id ===
        state.homeTeamId;

    return `
        <article class="match-row ${isHome
            ? "home-match"
            : "away-match"
        }">

            <div class="match-row-date">
                <strong>
                    ${formatMatchWeekday(match.date)}
                    ${formatMatchDay(match.date)}
                </strong>

                ${match.status === "TIMED"
            ? `<span>${formatMatchTime(match.date)}</span>`
            : ""
        }
            </div>


            <div class="match-row-teams">

                <div class="match-row-team">

                    <img
                        src="${match.home_team_crest || ""}"
                        alt="${match.home_team_name}"
                        class="match-row-crest"
                    >

                    <span>
                        ${match.home_team_shortname || match.home_team_name}
                    </span>
                </div>

                <div class="match-row-separator">-</div>

                <div class="match-row-team">

                    <img
                        src="${match.away_team_crest || ""}"
                        alt="${match.away_team_name}"
                        class="match-row-crest"
                    >

                    <span>
                        ${match.away_team_shortname || match.away_team_name}
                    </span>
                </div>
            </div>

            <div class="match-row-info">

                <div class="match-row-competition">

                    ${match.competition_emblem
            ? `
                            <img
                                src="${match.competition_emblem}"
                                alt=""
                                class="competition-emblem"
                            >
                        `
            : ""
        }

                    <span>
                        ${match.competition_shortname || match.competition_name}
                    </span>

                </div>

                <span class="home-away-badge ${isHome ? "is-home" : "is-away"}">
                    ${isHome ? "🏠 Casa" : "✈️ Fora"}
                </span>

            </div>

        </article>
    `;
}


function renderPastMatches() {
    const matches =
        state.pastMatches;

    const visibleMatches =
        matches.slice(
            0,
            state.pastVisible
        );

    if (visibleMatches.length === 0) {
        pastMatchesContainer.innerHTML =
            renderEmptyState(
                "Encara no hi ha partits anteriors."
            );

        pastLoadMoreButton.hidden = true;

        return;
    }

    pastMatchesContainer.innerHTML =
        visibleMatches
            .map(renderPastMatchCard)
            .join("");

    pastLoadMoreButton.hidden =
        visibleMatches.length >=
        matches.length;

    document.querySelectorAll(".toggle-past-edit-btn").forEach((button) => {
        button.addEventListener("click", async () => {
            const matchId = Number(button.dataset.matchId);
            const drawer = document.querySelector(`[data-past-drawer="${matchId}"]`);
            if (!drawer) return;

            const isOpening = drawer.classList.contains("hidden");
            drawer.classList.toggle("hidden");
            button.textContent = isOpening ? "✖ Tancar" : "✏️ Modificar";

            if (isOpening) {
                await loadMatchAttendance(matchId);
            }
        });
    });
}


function renderPastMatchCard(match) {
    const isHome =
        match.home_team_id ===
        state.homeTeamId;

    const competitionName =
        match.competition_shortname ??
        match.competition_name ??
        "";

    return `
        <div class="match-row-past-wrapper ${isHome ? "home-match" : "away-match"}">
            <article class="match-row">
                <div class="match-row-date">
                    <strong>
                        ${formatMatchWeekday(match.date)}
                        ${formatMatchDay(match.date)}
                    </strong>
                    <span>${formatMatchTime(match.date)}</span>
                </div>

                <div class="match-row-teams">
                    <div class="match-row-team">
                        <img
                            src="${match.home_team_crest || ""}"
                            alt="${match.home_team_name}"
                            class="match-row-crest"
                        >
                        <span>${match.home_team_shortname || match.home_team_name}</span>
                    </div>

                    <div class="match-row-separator">-</div>

                    <div class="match-row-team">
                        <img
                            src="${match.away_team_crest || ""}"
                            alt="${match.away_team_name}"
                            class="match-row-crest"
                        >
                        <span>${match.away_team_shortname || match.away_team_name}</span>
                    </div>
                </div>

                <div class="match-row-info">
                    <div class="match-row-competition">
                        ${match.competition_emblem
            ? `<img src="${match.competition_emblem}" alt="" class="competition-emblem">`
            : ""
        }
                        <span>${competitionName}</span>
                    </div>

                    <div class="past-actions-col">
                        <button
                            type="button"
                            class="edit-match-button toggle-past-edit-btn"
                            data-match-id="${match.id}"
                        >
                            ✏️ Modificar
                        </button>
                    </div>
                </div>
            </article>

            <div class="past-attendance-drawer hidden" data-past-drawer="${match.id}">
                <div
                    class="attendance-section attendance-selectors"
                    data-attendance-match="${match.id}"
                >
                    <div class="loading">
                        Carregant assistència...
                    </div>
                </div>
            </div>
        </div>
    `;
}


function renderStats() {
    let availableMatches = 0;
    let requestedMatches = 0;
    let requestedPercentage = 0;
    let attendedMatches = 0;
    let attendedPercentage = 0;

    if (state.statsAllSeasons) {
        availableMatches = state.ticketStats.reduce((sum, row) => sum + Number(row.available_matches || 0), 0);
        requestedMatches = state.ticketStats.reduce((sum, row) => sum + Number(row.requested_matches || 0), 0);
        attendedMatches = state.ticketStats.reduce((sum, row) => sum + Number(row.attended_matches || 0), 0);

        requestedPercentage = availableMatches > 0 ? Math.round((requestedMatches / availableMatches) * 1000) / 10 : 0;
        attendedPercentage = availableMatches > 0 ? Math.round((attendedMatches / availableMatches) * 1000) / 10 : 0;
    } else {
        const currentSeasonStat = state.ticketStats.find(row => row.season_id === state.currentSeasonId);
        if (currentSeasonStat) {
            availableMatches = Number(currentSeasonStat.available_matches || 0);
            requestedMatches = Number(currentSeasonStat.requested_matches || 0);
            requestedPercentage = Number(currentSeasonStat.requested_percentage || 0);
            attendedMatches = Number(currentSeasonStat.attended_matches || 0);
            attendedPercentage = Number(currentSeasonStat.attended_percentage || 0);
        }
    }

    const statsByPerson = new Map();
    state.attendanceStats.forEach(item => {
        if (state.statsAllSeasons || item.season_id === state.currentSeasonId || !item.season_id) {
            const current = statsByPerson.get(Number(item.person_id)) || 0;
            statsByPerson.set(Number(item.person_id), current + Number(item.matches_attended || 0));
        }
    });

    const peopleWithStats = state.people.map(person => ({
        id: Number(person.id),
        name: `${person.name} ${person.first_surname || person.surname || ""}`.trim(),
        attended: statsByPerson.get(Number(person.id)) || 0
    }));

    let basePeople = state.statsShowAllPeople
        ? peopleWithStats
        : peopleWithStats.filter(p => [1, 2, 3, 4].includes(p.id));

    basePeople = basePeople.filter(p => p.attended > 0);
    basePeople.sort((a, b) => b.attended - a.attended || a.name.localeCompare(b.name));

    statsSummary.innerHTML = `
        ${renderStatCard(
        state.statsAllSeasons ? "Partits disponibles (Totes)" : "Partits disponibles (Actual)",
        availableMatches
    )}
        ${renderStatCard(
        "Entrades demanades",
        `${requestedMatches} (${requestedPercentage}%)`
    )}
        ${renderStatCard(
        "Partits assistits",
        `${attendedMatches} (${attendedPercentage}%)`
    )}
    `;

    if (statsLoadMoreButton) {
        if (state.statsShowAllPeople || peopleWithStats.length <= 4) {
            statsLoadMoreButton.hidden = true;
        } else {
            statsLoadMoreButton.hidden = false;
            statsLoadMoreButton.textContent = "Carregar-ne més";
        }
    }

    // El percentatge del tooltip del gràfic es calcula sobre els partits assistits reals
    renderAttendanceChart(basePeople, attendedMatches);
    populatePersonHistorySelect();
}


function populatePersonHistorySelect() {
    const select = document.getElementById("person-history-select");
    if (!select) return;

    const currentVal = select.value;

    const options = [
        '<option value="">Selecciona una persona</option>',
        ...state.people.map(p => `
            <option value="${p.id}" ${Number(currentVal) === Number(p.id) ? "selected" : ""}>
                ${escapeHtml(`${p.name} ${p.first_surname || p.surname || ""}`.trim())}
            </option>
        `)
    ].join("");

    select.innerHTML = options;
}


async function loadPersonMatchHistory(personId) {
    if (!personId || !personHistoryList) {
        personHistoryList.innerHTML = '<p class="empty-history-text">Tria un assistent per veure el seu historial de partits.</p>';
        return;
    }

    personHistoryList.innerHTML = '<div class="loading">Cercant partits...</div>';

    try {
        let query = supabaseClient
            .from("attendance")
            .select("seat_id, matches:match_id (id, date, away_team_id, season_id, teams:away_team_id (name, shortname))")
            .eq("person_id", personId);

        const { data, error } = await query;
        if (error) throw error;

        let records = (data || []).filter(item => item.matches !== null);

        if (!state.statsAllSeasons) {
            records = records.filter(item => item.matches.season_id === state.currentSeasonId);
        }

        records.sort((a, b) => new Date(b.matches.date) - new Date(a.matches.date));

        if (records.length === 0) {
            personHistoryList.innerHTML = '<p class="empty-history-text">Aquesta persona no té cap assistència registrada en aquest període.</p>';
            return;
        }

        personHistoryList.innerHTML = records.map(item => {
            const m = item.matches;
            const rival = m.teams?.shortname || m.teams?.name || "Rival";
            const dateStr = formatDate(m.date);

            const seat = state.seats.find(s => Number(s.id) === Number(item.seat_id));
            const seatLabel = seat?.owner_name ? `Seient ${seat.owner_name}` : `Seient ${item.seat_id}`;

            return `
                <div class="history-item-row">
                    <div class="history-item-info">
                        <span class="history-item-date">📅 ${dateStr}</span>
                        <span class="history-item-rival">vs ${escapeHtml(rival)}</span>
                    </div>
                    <span class="history-seat-badge">${escapeHtml(seatLabel)}</span>
                </div>
            `;
        }).join("");

    } catch (err) {
        console.error("Error carregant historial de la persona:", err);
        personHistoryList.innerHTML = '<div class="error-state">No s\'ha pogut carregar l\'historial.</div>';
    }
}


function renderAttendanceChart(sortedPeople, totalMatches) {
    const canvas = document.getElementById("attendance-chart");
    if (!canvas || typeof Chart === "undefined") return;

    const labels = sortedPeople.map(p => p.name);
    const dataValues = sortedPeople.map(p => p.attended);

    if (attendanceChartInstance) {
        attendanceChartInstance.destroy();
    }

    const ctx = canvas.getContext("2d");

    const primaryBarColor = "rgba(37, 99, 235, 0.85)";
    const hoverBarColor = "rgba(165, 0, 68, 0.9)";

    attendanceChartInstance = new Chart(ctx, {
        type: "bar",
        data: {
            labels: labels,
            datasets: [
                {
                    label: "Assistències",
                    data: dataValues,
                    backgroundColor: primaryBarColor,
                    hoverBackgroundColor: hoverBarColor,
                    borderRadius: 8,
                    borderSkipped: false,
                    maxBarThickness: 45,
                },
            ],
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: false,
                },
                tooltip: {
                    backgroundColor: "#111827",
                    titleColor: "#f8fafc",
                    bodyColor: "#93c5fd",
                    borderColor: "#34425b",
                    borderWidth: 1,
                    padding: 10,
                    callbacks: {
                        label: function (context) {
                            const val = context.raw || 0;
                            const pct = totalMatches > 0 ? Math.round((val / totalMatches) * 100) : 0;
                            return ` Assistències: ${val} (${pct}% dels partits jugats)`;
                        },
                    },
                },
            },
            scales: {
                x: {
                    grid: {
                        display: false,
                    },
                    ticks: {
                        color: "#a8b3c5",
                        font: {
                            family: "Inter, sans-serif",
                            weight: "600",
                            size: 11,
                        },
                    },
                },
                y: {
                    beginAtZero: true,
                    suggestedMax: Math.max(...dataValues, 4),
                    grid: {
                        color: "rgba(255, 255, 255, 0.05)",
                    },
                    ticks: {
                        stepSize: 1,
                        color: "#718096",
                        font: {
                            family: "Inter, sans-serif",
                            size: 11,
                        },
                    },
                },
            },
        },
    });
}


function renderStatCard(
    label,
    value
) {
    return `
        <div class="stat-card">

            <span class="stat-label">
                ${escapeHtml(label)}
            </span>

            <strong>
                ${escapeHtml(
        String(value)
    )}
            </strong>

        </div>
    `;
}


async function refreshStats() {
    const [attendanceRes, ticketStatsRes] = await Promise.all([
        supabaseClient.from("attendance_stats").select("*"),
        supabaseClient.from("match_ticket_stats").select("*"),
    ]);

    if (attendanceRes.error || ticketStatsRes.error) {
        console.error(
            "Error actualitzant estadístiques:",
            attendanceRes.error || ticketStatsRes.error
        );
        return;
    }

    state.attendanceStats = attendanceRes.data ?? [];
    state.ticketStats = ticketStatsRes.data ?? [];

    renderStats();
}


function renderImage(
    src,
    alt,
    className
) {
    if (!src) {
        return `
            <span
                class="${className} image-placeholder"
                aria-hidden="true"
            ></span>
        `;
    }

    return `
        <img
            class="${className}"
            src="${escapeHtml(src)}"
            alt="${escapeHtml(
        alt ?? ""
    )}"
            loading="lazy"
        >
    `;
}

function formatMatchWeekday(date) {
    return new Intl.DateTimeFormat(
        "ca-ES",
        {
            weekday: "long",
        }
    )
        .format(
            new Date(date)
        )
        .replace(",", "");
}


function formatMatchDay(date) {
    return new Intl.DateTimeFormat(
        "ca-ES",
        {
            day: "2-digit",
            month: "2-digit",
            year: "2-digit",
        }
    )
        .format(
            new Date(date)
        )
        .replace(",", "");
}


function formatMatchTime(date) {
    return new Intl.DateTimeFormat(
        "ca-ES",
        {
            hour: "2-digit",
            minute: "2-digit",
            hourCycle: "h23",
        }
    ).format(
        new Date(date)
    );
}


function formatDate(date) {
    return new Intl.DateTimeFormat(
        "ca-ES",
        {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
        }
    ).format(
        new Date(date)
    );
}

function formatDeadline(isoString) {
    if (!isoString) return null;
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return null;
    return new Intl.DateTimeFormat("ca-ES", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23"
    }).format(d).replace(",", "");
}


function getInitials(
    name,
    surname
) {
    return (
        `${name?.[0] ?? ""}${surname?.[0] ?? ""}`
    ).toUpperCase();
}


function renderEmptyState(message) {
    return `
        <div class="empty-state">
            ${escapeHtml(message)}
        </div>
    `;
}


function renderErrorState(message) {
    return `
        <div class="error-state">
            ${escapeHtml(message)}
        </div>
    `;
}


function escapeHtml(value) {
    const element =
        document.createElement("div");

    element.textContent =
        value ?? "";

    return element.innerHTML;
}

/*
=========================================
EVENT LISTENERS
=========================================
*/

loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    await handleLogin(event);
});


logoutButton.addEventListener(
    "click",
    handleLogout
);


homeOnlyToggle.addEventListener(
    "change",
    event => {
        state.homeOnly =
            event.target.checked;

        state.calendarVisible = 5;

        renderCalendarMatches();
    }
);


calendarLoadMoreButton.addEventListener(
    "click",
    () => {
        state.calendarVisible += 5;

        renderCalendarMatches();
    }
);


pastLoadMoreButton.addEventListener(
    "click",
    () => {
        state.pastVisible += 2;

        renderPastMatches();
    }
);

if (statsSeasonToggle) {
    statsSeasonToggle.addEventListener("change", (e) => {
        state.statsAllSeasons = e.target.checked;

        renderStats();

        const selectedPersonId = personHistorySelect?.value
            ? Number(personHistorySelect.value)
            : null;

        if (selectedPersonId) {
            loadPersonMatchHistory(selectedPersonId);
        }
    });
}

if (statsLoadMoreButton) {
    statsLoadMoreButton.addEventListener("click", () => {
        state.statsShowAllPeople = true;
        renderStats();
    });
}

if (personHistorySelect) {
    personHistorySelect.addEventListener("change", (e) => {
        const personId = e.target.value ? Number(e.target.value) : null;
        loadPersonMatchHistory(personId);
    });
}