import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  CalendarClock,
  CircleHelp,
  Lock,
  LogOut,
  Save,
  Shield,
  Trophy,
  UserPlus,
} from "lucide-react";
import "./styles.css";

const BIN_ID = import.meta.env.VITE_JSONBIN_BIN_ID;
const ACCESS_KEY = import.meta.env.VITE_JSONBIN_ACCESS_KEY;
const API_ROOT = "https://api.jsonbin.io/v3/b";
const SESSION_KEY = "quiniela_session";
const LOCAL_DATA_KEY = "quiniela_local_data";

const defaultData = {
  settings: {
    tournamentName: "Quiniela Mundial 2026",
    adminInviteCodeHash:
      "ac9689e2272427085e35b9d3e3e8bed88cb3434828b43b86fc0596cad4c6e270",
    scoring: { exact: 3, sign: 1 },
  },
  users: [
    {
      id: "admin",
      username: "admin",
      passwordHash:
        "ac9689e2272427085e35b9d3e3e8bed88cb3434828b43b86fc0596cad4c6e270",
      role: "admin",
      createdAt: "2026-07-06T00:00:00.000Z",
    },
  ],
  rounds: [
    {
      id: "cuartos",
      label: "4tos de final",
      opensAt: "2026-07-06T18:00:00.000Z",
      closesAt: "2026-07-10T18:00:00.000Z",
    },
    {
      id: "semifinales",
      label: "Semifinales",
      opensAt: "2026-07-10T20:00:00.000Z",
      closesAt: "2026-07-14T18:00:00.000Z",
    },
    {
      id: "final",
      label: "Final",
      opensAt: "2026-07-14T20:00:00.000Z",
      closesAt: "2026-07-18T18:00:00.000Z",
    },
  ],
  matches: [
    {
      id: "qf1",
      roundId: "cuartos",
      homeTeam: "Equipo A",
      awayTeam: "Equipo B",
      kickoffAt: "2026-07-10T19:00:00.000Z",
      homeScore: null,
      awayScore: null,
    },
    {
      id: "qf2",
      roundId: "cuartos",
      homeTeam: "Equipo C",
      awayTeam: "Equipo D",
      kickoffAt: "2026-07-10T22:00:00.000Z",
      homeScore: null,
      awayScore: null,
    },
  ],
  predictions: [],
  updatedAt: new Date().toISOString(),
};

function App() {
  const [data, setData] = useState(null);
  const [user, setUser] = useState(readSession);
  const [view, setView] = useState("quiniela");
  const [selectedRoundId, setSelectedRoundId] = useState("cuartos");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const storage = useMemo(() => createStorage(), []);

  useEffect(() => {
    storage
      .load()
      .then((loaded) => setData(normalizeData(loaded)))
      .catch((error) => setNotice(error.message))
      .finally(() => setLoading(false));
  }, [storage]);

  const currentUser = data?.users.find((entry) => entry.id === user?.id) ?? null;
  const rounds = data?.rounds ?? [];
  const selectedRound = rounds.find((round) => round.id === selectedRoundId) ?? rounds[0];

  async function persist(nextData, message) {
    setSaving(true);
    try {
      const stamped = { ...nextData, updatedAt: new Date().toISOString() };
      await storage.save(stamped);
      setData(stamped);
      setNotice(message);
    } catch (error) {
      setNotice(error.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleLogin(username, password) {
    const passwordHash = await sha256(password);
    const found = data.users.find(
      (entry) => entry.username.toLowerCase() === username.toLowerCase(),
    );
    if (!found || found.passwordHash !== passwordHash) {
      setNotice("Usuario o password incorrectos.");
      return;
    }
    const sessionUser = { id: found.id, username: found.username, role: found.role };
    localStorage.setItem(SESSION_KEY, JSON.stringify(sessionUser));
    setUser(sessionUser);
    setNotice(`Bienvenido, ${found.username}.`);
  }

  async function handleRegister(form) {
    const username = form.username.trim();
    if (data.users.some((entry) => entry.username.toLowerCase() === username.toLowerCase())) {
      setNotice("Ese usuario ya existe.");
      return;
    }
    const role =
      form.adminCode &&
      (await sha256(form.adminCode)) === data.settings.adminInviteCodeHash
        ? "admin"
        : "player";
    const nextUser = {
      id: crypto.randomUUID(),
      username,
      passwordHash: await sha256(form.password),
      role,
      createdAt: new Date().toISOString(),
    };
    await persist({ ...data, users: [...data.users, nextUser] }, "Cuenta creada.");
  }

  function logout() {
    localStorage.removeItem(SESSION_KEY);
    setUser(null);
    setView("quiniela");
  }

  if (loading) {
    return <Splash text="Cargando quiniela..." />;
  }

  if (!data) {
    return <Splash text="No se pudo cargar la quiniela." />;
  }

  return (
    <div>
      <header className="topbar">
        <button className="brandButton" onClick={() => setView("quiniela")}>
          <Trophy size={22} />
          <span>{data.settings.tournamentName}</span>
        </button>
        <nav>
          <button className={view === "quiniela" ? "active" : ""} onClick={() => setView("quiniela")}>
            Quiniela
          </button>
          <button className={view === "ranking" ? "active" : ""} onClick={() => setView("ranking")}>
            Ranking
          </button>
          <button className={view === "help" ? "active" : ""} onClick={() => setView("help")}>
            <CircleHelp size={18} />
            Ayuda
          </button>
          {currentUser?.role === "admin" && (
            <button className={view === "admin" ? "active" : ""} onClick={() => setView("admin")}>
              <Shield size={18} />
              Admin
            </button>
          )}
          {currentUser ? (
            <button onClick={logout}>
              <LogOut size={18} />
              {currentUser.username}
            </button>
          ) : (
            <button className={view === "access" ? "active" : ""} onClick={() => setView("access")}>
              <Lock size={18} />
              Acceso
            </button>
          )}
        </nav>
      </header>

      {notice && (
        <button className="notice" onClick={() => setNotice("")}>
          {notice}
        </button>
      )}

      <main className="layout">
        {view === "access" && (
          <AccessPanel onLogin={handleLogin} onRegister={handleRegister} />
        )}
        {view === "quiniela" && (
          <Quiniela
            data={data}
            user={currentUser}
            selectedRound={selectedRound}
            onRoundChange={setSelectedRoundId}
            onSave={(nextData) => persist(nextData, "Pronosticos guardados.")}
            saving={saving}
          />
        )}
        {view === "ranking" && <Ranking data={data} />}
        {view === "help" && <HelpPanel hasJsonBin={Boolean(BIN_ID && ACCESS_KEY)} />}
        {view === "admin" && currentUser?.role === "admin" && (
          <AdminPanel data={data} onSave={persist} saving={saving} />
        )}
      </main>
    </div>
  );
}

function Splash({ text }) {
  return <div className="splash">{text}</div>;
}

function AccessPanel({ onLogin, onRegister }) {
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ username: "", password: "", adminCode: "" });

  function submit(event) {
    event.preventDefault();
    if (mode === "login") {
      onLogin(form.username, form.password);
    } else {
      onRegister(form);
    }
  }

  return (
    <section className="panel accessPanel">
      <div className="tabs">
        <button className={mode === "login" ? "selected" : ""} onClick={() => setMode("login")}>
          Entrar
        </button>
        <button className={mode === "register" ? "selected" : ""} onClick={() => setMode("register")}>
          <UserPlus size={18} />
          Crear cuenta
        </button>
      </div>
      <form className="stack" onSubmit={submit}>
        <label>
          Usuario
          <input
            value={form.username}
            onChange={(event) => setForm({ ...form, username: event.target.value })}
            required
          />
        </label>
        <label>
          Password
          <input
            type="password"
            value={form.password}
            onChange={(event) => setForm({ ...form, password: event.target.value })}
            required
          />
        </label>
        {mode === "register" && (
          <label>
            Codigo admin opcional
            <input
              value={form.adminCode}
              onChange={(event) => setForm({ ...form, adminCode: event.target.value })}
              placeholder="Solo organizadores"
            />
          </label>
        )}
        <button className="primary" type="submit">
          {mode === "login" ? "Entrar" : "Crear cuenta"}
        </button>
      </form>
    </section>
  );
}

function Quiniela({ data, user, selectedRound, onRoundChange, onSave, saving }) {
  const matches = data.matches.filter((match) => match.roundId === selectedRound?.id);
  const status = selectedRound ? getRoundStatus(selectedRound) : "closed";
  const userPredictions = data.predictions.filter((prediction) => prediction.userId === user?.id);
  const [draft, setDraft] = useState({});

  useEffect(() => {
    const nextDraft = {};
    for (const match of matches) {
      const prediction = userPredictions.find((entry) => entry.matchId === match.id);
      nextDraft[match.id] = {
        homeGoals: prediction?.homeGoals ?? "",
        awayGoals: prediction?.awayGoals ?? "",
      };
    }
    setDraft(nextDraft);
  }, [selectedRound?.id, user?.id, data.updatedAt]);

  function save() {
    if (!user) return;
    const nextPredictions = data.predictions.filter(
      (entry) => !(entry.userId === user.id && matches.some((match) => match.id === entry.matchId)),
    );
    for (const match of matches) {
      const prediction = draft[match.id];
      if (prediction?.homeGoals === "" || prediction?.awayGoals === "") continue;
      nextPredictions.push({
        id: `${user.id}-${match.id}`,
        userId: user.id,
        matchId: match.id,
        homeGoals: Number(prediction.homeGoals),
        awayGoals: Number(prediction.awayGoals),
        points: scorePrediction(prediction, match, data.settings.scoring),
        updatedAt: new Date().toISOString(),
      });
    }
    onSave({ ...data, predictions: nextPredictions });
  }

  return (
    <section className="workbench">
      <aside className="roundRail">
        {data.rounds.map((round) => (
          <button
            key={round.id}
            className={round.id === selectedRound?.id ? "selected" : ""}
            onClick={() => onRoundChange(round.id)}
          >
            <span>{round.label}</span>
            <small>{statusText(getRoundStatus(round), round)}</small>
          </button>
        ))}
      </aside>

      <div className="panel">
        <div className="sectionHead">
          <div>
            <p className="eyebrow">{selectedRound?.label}</p>
            <h1>Pronosticos</h1>
          </div>
          <span className={`badge ${status}`}>{statusText(status, selectedRound)}</span>
        </div>

        {!user && (
          <div className="emptyState">
            Entra con tu usuario para guardar pronosticos.
          </div>
        )}

        <div className="matchList">
          {matches.map((match) => (
            <article className="matchRow" key={match.id}>
              <div>
                <small>{formatDate(match.kickoffAt)}</small>
                <strong>
                  {match.homeTeam} vs {match.awayTeam}
                </strong>
                {match.homeScore !== null && (
                  <span className="result">
                    Resultado: {match.homeScore} - {match.awayScore}
                  </span>
                )}
              </div>
              <div className="scoreBox">
                <input
                  type="number"
                  min="0"
                  value={draft[match.id]?.homeGoals ?? ""}
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      [match.id]: { ...draft[match.id], homeGoals: event.target.value },
                    })
                  }
                  disabled={!user || status !== "open"}
                />
                <span>-</span>
                <input
                  type="number"
                  min="0"
                  value={draft[match.id]?.awayGoals ?? ""}
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      [match.id]: { ...draft[match.id], awayGoals: event.target.value },
                    })
                  }
                  disabled={!user || status !== "open"}
                />
              </div>
            </article>
          ))}
        </div>

        <button className="primary" disabled={!user || status !== "open" || saving} onClick={save}>
          <Save size={18} />
          Guardar quiniela
        </button>
      </div>
    </section>
  );
}

function Ranking({ data }) {
  const rows = data.users
    .filter((user) => user.role !== "admin")
    .map((user) => ({
      user,
      points: data.predictions
        .filter((prediction) => prediction.userId === user.id)
        .reduce((sum, prediction) => sum + Number(prediction.points ?? 0), 0),
    }))
    .sort((a, b) => b.points - a.points || a.user.username.localeCompare(b.user.username));

  return (
    <section className="panel">
      <div className="sectionHead">
        <div>
          <p className="eyebrow">Clasificacion</p>
          <h1>Ranking general</h1>
        </div>
        <Trophy size={38} />
      </div>
      <table>
        <thead>
          <tr>
            <th>Posicion</th>
            <th>Usuario</th>
            <th>Puntos</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={row.user.id}>
              <td>{index + 1}</td>
              <td>{row.user.username}</td>
              <td>{row.points}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function AdminPanel({ data, onSave, saving }) {
  const [draft, setDraft] = useState(data);
  const [matchForm, setMatchForm] = useState({
    roundId: data.rounds[0]?.id ?? "",
    homeTeam: "",
    awayTeam: "",
    kickoffAt: "",
  });

  useEffect(() => setDraft(data), [data.updatedAt]);

  function updateRound(roundId, field, value) {
    setDraft({
      ...draft,
      rounds: draft.rounds.map((round) =>
        round.id === roundId ? { ...round, [field]: fromDatetimeLocal(value) } : round,
      ),
    });
  }

  function addMatch(event) {
    event.preventDefault();
    setDraft({
      ...draft,
      matches: [
        ...draft.matches,
        {
          id: crypto.randomUUID(),
          roundId: matchForm.roundId,
          homeTeam: matchForm.homeTeam,
          awayTeam: matchForm.awayTeam,
          kickoffAt: fromDatetimeLocal(matchForm.kickoffAt),
          homeScore: null,
          awayScore: null,
        },
      ],
    });
    setMatchForm({ ...matchForm, homeTeam: "", awayTeam: "", kickoffAt: "" });
  }

  function updateScore(matchId, field, value) {
    const matches = draft.matches.map((match) =>
      match.id === matchId ? { ...match, [field]: value === "" ? null : Number(value) } : match,
    );
    const predictions = draft.predictions.map((prediction) => {
      const match = matches.find((entry) => entry.id === prediction.matchId);
      return { ...prediction, points: scorePrediction(prediction, match, draft.settings.scoring) };
    });
    setDraft({ ...draft, matches, predictions });
  }

  return (
    <section className="adminLayout">
      <div className="panel">
        <div className="sectionHead">
          <div>
            <p className="eyebrow">Organizacion</p>
            <h1>Admin</h1>
          </div>
          <button className="primary" disabled={saving} onClick={() => onSave(draft, "Cambios publicados.")}>
            <Save size={18} />
            Publicar
          </button>
        </div>

        <h2>Cronometros</h2>
        <div className="cardsGrid">
          {draft.rounds.map((round) => (
            <div className="miniCard" key={round.id}>
              <strong>{round.label}</strong>
              <label>
                Abre
                <input
                  type="datetime-local"
                  value={toDatetimeLocal(round.opensAt)}
                  onChange={(event) => updateRound(round.id, "opensAt", event.target.value)}
                />
              </label>
              <label>
                Cierra
                <input
                  type="datetime-local"
                  value={toDatetimeLocal(round.closesAt)}
                  onChange={(event) => updateRound(round.id, "closesAt", event.target.value)}
                />
              </label>
            </div>
          ))}
        </div>
      </div>

      <div className="panel">
        <h2>Partidos</h2>
        <form className="matchForm" onSubmit={addMatch}>
          <select
            value={matchForm.roundId}
            onChange={(event) => setMatchForm({ ...matchForm, roundId: event.target.value })}
          >
            {draft.rounds.map((round) => (
              <option key={round.id} value={round.id}>
                {round.label}
              </option>
            ))}
          </select>
          <input
            placeholder="Local"
            value={matchForm.homeTeam}
            onChange={(event) => setMatchForm({ ...matchForm, homeTeam: event.target.value })}
            required
          />
          <input
            placeholder="Visitante"
            value={matchForm.awayTeam}
            onChange={(event) => setMatchForm({ ...matchForm, awayTeam: event.target.value })}
            required
          />
          <input
            type="datetime-local"
            value={matchForm.kickoffAt}
            onChange={(event) => setMatchForm({ ...matchForm, kickoffAt: event.target.value })}
            required
          />
          <button type="submit">Agregar</button>
        </form>

        <div className="matchList">
          {draft.matches.map((match) => (
            <article className="matchRow" key={match.id}>
              <div>
                <small>{draft.rounds.find((round) => round.id === match.roundId)?.label}</small>
                <strong>
                  {match.homeTeam} vs {match.awayTeam}
                </strong>
              </div>
              <div className="scoreBox">
                <input
                  type="number"
                  min="0"
                  value={match.homeScore ?? ""}
                  onChange={(event) => updateScore(match.id, "homeScore", event.target.value)}
                />
                <span>-</span>
                <input
                  type="number"
                  min="0"
                  value={match.awayScore ?? ""}
                  onChange={(event) => updateScore(match.id, "awayScore", event.target.value)}
                />
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function HelpPanel({ hasJsonBin }) {
  return (
    <section className="panel help">
      <div className="sectionHead">
        <div>
          <p className="eyebrow">Ayuda</p>
          <h1>Como usar la quiniela</h1>
        </div>
        <CalendarClock size={38} />
      </div>
      <h2>Jugadores</h2>
      <p>Crear cuenta, entrar, elegir la ronda abierta y guardar marcadores antes del cierre.</p>
      <p>Cuando el cronometro vence, la ronda queda bloqueada y ya no se puede modificar.</p>
      <h2>Organizadores</h2>
      <p>Entrar como admin, cargar partidos, ajustar horarios de apertura/cierre y publicar resultados.</p>
      <p>La puntuacion actual es 3 por marcador exacto y 1 por acertar ganador o empate.</p>
      <h2>JSONBin</h2>
      <p>
        Estado actual: {hasJsonBin ? "conectado por variables de entorno" : "modo demo local"}.
      </p>
      <p>
        Para produccion crea un bin con `jsonbin.seed.json`, genera un Access Key con permisos de lectura y actualizacion, y configura `.env` antes de compilar.
      </p>
    </section>
  );
}

function createStorage() {
  const configured = Boolean(BIN_ID && ACCESS_KEY);
  return {
    async load() {
      if (!configured) {
        const local = localStorage.getItem(LOCAL_DATA_KEY);
        return local ? JSON.parse(local) : defaultData;
      }
      const response = await fetch(`${API_ROOT}/${BIN_ID}/latest`, {
        headers: { "X-Access-Key": ACCESS_KEY },
      });
      if (!response.ok) throw new Error("JSONBin no pudo cargar los datos.");
      const payload = await response.json();
      return payload.record ?? payload;
    },
    async save(nextData) {
      if (!configured) {
        localStorage.setItem(LOCAL_DATA_KEY, JSON.stringify(nextData));
        return;
      }
      const response = await fetch(`${API_ROOT}/${BIN_ID}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "X-Access-Key": ACCESS_KEY,
          "X-Bin-Versioning": "true",
        },
        body: JSON.stringify(nextData),
      });
      if (!response.ok) throw new Error("JSONBin no pudo guardar los cambios.");
    },
  };
}

function normalizeData(data) {
  return {
    ...defaultData,
    ...data,
    settings: { ...defaultData.settings, ...data.settings },
    users: data.users ?? [],
    rounds: data.rounds ?? [],
    matches: data.matches ?? [],
    predictions: data.predictions ?? [],
  };
}

function readSession() {
  const raw = localStorage.getItem(SESSION_KEY);
  return raw ? JSON.parse(raw) : null;
}

async function sha256(value) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function getRoundStatus(round) {
  const now = Date.now();
  if (now < new Date(round.opensAt).getTime()) return "waiting";
  if (now > new Date(round.closesAt).getTime()) return "closed";
  return "open";
}

function statusText(status, round) {
  if (!round) return "Sin ronda";
  if (status === "open") return `Abierta hasta ${formatDate(round.closesAt)}`;
  if (status === "waiting") return `Abre ${formatDate(round.opensAt)}`;
  return "Bloqueada";
}

function scorePrediction(prediction, match, scoring) {
  if (!match || match.homeScore === null || match.awayScore === null) return 0;
  const predHome = Number(prediction.homeGoals);
  const predAway = Number(prediction.awayGoals);
  if (predHome === match.homeScore && predAway === match.awayScore) return scoring.exact;
  const predSign = Math.sign(predHome - predAway);
  const realSign = Math.sign(match.homeScore - match.awayScore);
  return predSign === realSign ? scoring.sign : 0;
}

function formatDate(value) {
  return new Intl.DateTimeFormat("es-ES", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));
}

function toDatetimeLocal(value) {
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function fromDatetimeLocal(value) {
  return new Date(value).toISOString();
}

createRoot(document.getElementById("root")).render(<App />);
