from __future__ import annotations

import os
import sqlite3
from datetime import datetime, timezone
from functools import wraps
from pathlib import Path
from zoneinfo import ZoneInfo

from flask import (
    Flask,
    abort,
    flash,
    g,
    redirect,
    render_template,
    request,
    session,
    url_for,
)
from werkzeug.security import check_password_hash, generate_password_hash


BASE_DIR = Path(__file__).resolve().parent
DATABASE = BASE_DIR / "quiniela.sqlite3"
LOCAL_TZ = ZoneInfo(os.environ.get("QUINIELA_TIMEZONE", "Europe/Madrid"))
ROUND_NAMES = [
    ("dieciseisavos", "16vos"),
    ("octavos", "8vos"),
    ("cuartos", "Cuartos"),
    ("semifinales", "Semifinales"),
    ("final", "Final"),
]


def create_app() -> Flask:
    app = Flask(__name__)
    app.config["SECRET_KEY"] = os.environ.get("QUINIELA_SECRET_KEY", "dev-change-me")
    app.config["DATABASE"] = os.environ.get("QUINIELA_DATABASE", str(DATABASE))
    app.jinja_env.filters["datetime_label"] = datetime_label
    app.jinja_env.filters["datetime_input"] = datetime_input
    app.jinja_env.globals["round_status"] = round_status

    @app.before_request
    def load_logged_in_user() -> None:
        user_id = session.get("user_id")
        g.user = None
        if user_id is not None:
            g.user = query_one("select * from users where id = ?", (user_id,))

    @app.teardown_appcontext
    def close_db(error: Exception | None = None) -> None:
        db = g.pop("db", None)
        if db is not None:
            db.close()

    @app.cli.command("init-db")
    def init_db_command() -> None:
        init_db()
        print("Base de datos inicializada.")

    @app.cli.command("create-admin")
    def create_admin_command() -> None:
        username = os.environ.get("ADMIN_USER", "admin")
        password = os.environ.get("ADMIN_PASSWORD")
        if not password:
            raise RuntimeError("Define ADMIN_PASSWORD antes de crear el admin.")
        create_user(username, password, is_admin=True)
        print(f"Admin creado o actualizado: {username}")

    @app.route("/")
    def index():
        rounds = query_all(
            """
            select r.*,
                   count(m.id) as match_count
            from rounds r
            left join matches m on m.round_id = r.id
            group by r.id
            order by r.position
            """
        )
        active_round = current_open_round(rounds)
        leaderboard = query_all(
            """
            select u.username, coalesce(sum(p.points), 0) as points
            from users u
            left join predictions p on p.user_id = u.id
            where u.is_admin = 0
            group by u.id
            order by points desc, u.username asc
            limit 20
            """
        )
        return render_template(
            "index.html",
            rounds=rounds,
            active_round=active_round,
            leaderboard=leaderboard,
            now=utcnow(),
        )

    @app.route("/register", methods=("GET", "POST"))
    def register():
        if request.method == "POST":
            username = request.form["username"].strip()
            password = request.form["password"]
            if not username or not password:
                flash("Usuario y password son obligatorios.", "error")
            elif query_one("select id from users where username = ?", (username,)):
                flash("Ese usuario ya existe.", "error")
            else:
                create_user(username, password)
                flash("Cuenta creada. Ya puedes entrar.", "success")
                return redirect(url_for("login"))
        return render_template("auth.html", mode="register")

    @app.route("/login", methods=("GET", "POST"))
    def login():
        if request.method == "POST":
            username = request.form["username"].strip()
            password = request.form["password"]
            user = query_one("select * from users where username = ?", (username,))
            if user is None or not check_password_hash(user["password_hash"], password):
                flash("Credenciales incorrectas.", "error")
            else:
                session.clear()
                session["user_id"] = user["id"]
                return redirect(url_for("index"))
        return render_template("auth.html", mode="login")

    @app.route("/logout", methods=("POST",))
    def logout():
        session.clear()
        return redirect(url_for("index"))

    @app.route("/round/<slug>", methods=("GET", "POST"))
    @login_required
    def round_predictions(slug: str):
        round_row = query_one("select * from rounds where slug = ?", (slug,))
        if round_row is None:
            abort(404)

        matches = query_all(
            "select * from matches where round_id = ? order by kickoff_at, id",
            (round_row["id"],),
        )
        status = round_status(round_row)
        if request.method == "POST":
            if status != "open":
                flash("Esta ronda no admite cambios ahora mismo.", "error")
                return redirect(url_for("round_predictions", slug=slug))
            save_predictions(g.user["id"], matches, request.form)
            flash("Quiniela guardada.", "success")
            return redirect(url_for("round_predictions", slug=slug))

        predictions = {
            row["match_id"]: row
            for row in query_all(
                "select * from predictions where user_id = ?",
                (g.user["id"],),
            )
        }
        return render_template(
            "round.html",
            round=round_row,
            matches=matches,
            predictions=predictions,
            status=status,
            now=utcnow(),
        )

    @app.route("/admin", methods=("GET", "POST"))
    @admin_required
    def admin():
        if request.method == "POST":
            action = request.form.get("action")
            if action == "round":
                update_round(request.form)
                flash("Ronda actualizada.", "success")
            elif action == "match":
                upsert_match(request.form)
                flash("Partido guardado.", "success")
            elif action == "score":
                update_score(request.form)
                flash("Resultado actualizado y puntos recalculados.", "success")
            return redirect(url_for("admin"))

        rounds = query_all("select * from rounds order by position")
        matches = query_all(
            """
            select m.*, r.label as round_label
            from matches m
            join rounds r on r.id = m.round_id
            order by r.position, m.kickoff_at, m.id
            """
        )
        return render_template("admin.html", rounds=rounds, matches=matches)

    with app.app_context():
        if not Path(app.config["DATABASE"]).exists():
            init_db()

    return app


def get_db() -> sqlite3.Connection:
    if "db" not in g:
        g.db = sqlite3.connect(current_app_database())
        g.db.row_factory = sqlite3.Row
    return g.db


def current_app_database() -> str:
    from flask import current_app

    return current_app.config["DATABASE"]


def query_one(sql: str, params: tuple = ()) -> sqlite3.Row | None:
    return get_db().execute(sql, params).fetchone()


def query_all(sql: str, params: tuple = ()) -> list[sqlite3.Row]:
    return get_db().execute(sql, params).fetchall()


def execute(sql: str, params: tuple = ()) -> None:
    db = get_db()
    db.execute(sql, params)
    db.commit()


def init_db() -> None:
    db = get_db()
    db.executescript(
        """
        create table if not exists users (
            id integer primary key autoincrement,
            username text unique not null,
            password_hash text not null,
            is_admin integer not null default 0,
            created_at text not null
        );

        create table if not exists rounds (
            id integer primary key autoincrement,
            slug text unique not null,
            label text not null,
            position integer not null,
            opens_at text not null,
            closes_at text not null
        );

        create table if not exists matches (
            id integer primary key autoincrement,
            round_id integer not null references rounds(id) on delete cascade,
            home_team text not null,
            away_team text not null,
            kickoff_at text not null,
            home_score integer,
            away_score integer
        );

        create table if not exists predictions (
            id integer primary key autoincrement,
            user_id integer not null references users(id) on delete cascade,
            match_id integer not null references matches(id) on delete cascade,
            home_goals integer not null,
            away_goals integer not null,
            points integer not null default 0,
            updated_at text not null,
            unique(user_id, match_id)
        );
        """
    )
    now = utcnow().isoformat()
    for position, (slug, label) in enumerate(ROUND_NAMES, start=1):
        exists = db.execute("select id from rounds where slug = ?", (slug,)).fetchone()
        if not exists:
            db.execute(
                """
                insert into rounds (slug, label, position, opens_at, closes_at)
                values (?, ?, ?, ?, ?)
                """,
                (slug, label, position, now, now),
            )
    db.commit()


def create_user(username: str, password: str, is_admin: bool = False) -> None:
    db = get_db()
    db.execute(
        """
        insert into users (username, password_hash, is_admin, created_at)
        values (?, ?, ?, ?)
        on conflict(username) do update set
            password_hash = excluded.password_hash,
            is_admin = excluded.is_admin
        """,
        (
            username,
            generate_password_hash(password),
            1 if is_admin else 0,
            utcnow().isoformat(),
        ),
    )
    db.commit()


def login_required(view):
    @wraps(view)
    def wrapped_view(**kwargs):
        if g.user is None:
            return redirect(url_for("login", next=request.path))
        return view(**kwargs)

    return wrapped_view


def admin_required(view):
    @wraps(view)
    def wrapped_view(**kwargs):
        if g.user is None:
            return redirect(url_for("login", next=request.path))
        if not g.user["is_admin"]:
            abort(403)
        return view(**kwargs)

    return wrapped_view


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def parse_datetime(value: str) -> str:
    parsed = datetime.fromisoformat(value)
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=LOCAL_TZ)
    return parsed.astimezone(timezone.utc).isoformat()


def datetime_label(value: str) -> str:
    parsed = datetime.fromisoformat(value).astimezone(LOCAL_TZ)
    return parsed.strftime("%d/%m/%Y %H:%M")


def datetime_input(value: str) -> str:
    parsed = datetime.fromisoformat(value).astimezone(LOCAL_TZ)
    return parsed.strftime("%Y-%m-%dT%H:%M")


def round_status(round_row: sqlite3.Row) -> str:
    now = utcnow()
    opens_at = datetime.fromisoformat(round_row["opens_at"])
    closes_at = datetime.fromisoformat(round_row["closes_at"])
    if now < opens_at:
        return "waiting"
    if now > closes_at:
        return "closed"
    return "open"


def current_open_round(rounds: list[sqlite3.Row]) -> sqlite3.Row | None:
    for round_row in rounds:
        if round_status(round_row) == "open":
            return round_row
    return None


def save_predictions(user_id: int, matches: list[sqlite3.Row], form) -> None:
    db = get_db()
    now = utcnow().isoformat()
    for match in matches:
        home_key = f"home_{match['id']}"
        away_key = f"away_{match['id']}"
        if home_key not in form or away_key not in form:
            continue
        home_goals = int(form[home_key])
        away_goals = int(form[away_key])
        if home_goals < 0 or away_goals < 0:
            raise ValueError("Los goles no pueden ser negativos.")
        db.execute(
            """
            insert into predictions (user_id, match_id, home_goals, away_goals, updated_at)
            values (?, ?, ?, ?, ?)
            on conflict(user_id, match_id) do update set
                home_goals = excluded.home_goals,
                away_goals = excluded.away_goals,
                updated_at = excluded.updated_at
            """,
            (user_id, match["id"], home_goals, away_goals, now),
        )
    db.commit()


def update_round(form) -> None:
    execute(
        """
        update rounds set opens_at = ?, closes_at = ?
        where id = ?
        """,
        (
            parse_datetime(form["opens_at"]),
            parse_datetime(form["closes_at"]),
            int(form["round_id"]),
        ),
    )


def upsert_match(form) -> None:
    db = get_db()
    match_id = form.get("match_id")
    values = (
        int(form["round_id"]),
        form["home_team"].strip(),
        form["away_team"].strip(),
        parse_datetime(form["kickoff_at"]),
    )
    if match_id:
        db.execute(
            """
            update matches
            set round_id = ?, home_team = ?, away_team = ?, kickoff_at = ?
            where id = ?
            """,
            (*values, int(match_id)),
        )
    else:
        db.execute(
            """
            insert into matches (round_id, home_team, away_team, kickoff_at)
            values (?, ?, ?, ?)
            """,
            values,
        )
    db.commit()


def update_score(form) -> None:
    match_id = int(form["match_id"])
    home_score = int(form["home_score"])
    away_score = int(form["away_score"])
    db = get_db()
    db.execute(
        "update matches set home_score = ?, away_score = ? where id = ?",
        (home_score, away_score, match_id),
    )
    predictions = db.execute(
        "select * from predictions where match_id = ?",
        (match_id,),
    ).fetchall()
    for prediction in predictions:
        points = score_prediction(
            prediction["home_goals"],
            prediction["away_goals"],
            home_score,
            away_score,
        )
        db.execute(
            "update predictions set points = ? where id = ?",
            (points, prediction["id"]),
        )
    db.commit()


def score_prediction(pred_home: int, pred_away: int, real_home: int, real_away: int) -> int:
    if pred_home == real_home and pred_away == real_away:
        return 3
    predicted_sign = (pred_home > pred_away) - (pred_home < pred_away)
    real_sign = (real_home > real_away) - (real_home < real_away)
    if predicted_sign == real_sign:
        return 1
    return 0


app = create_app()


if __name__ == "__main__":
    app.run(debug=True)
